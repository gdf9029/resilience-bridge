import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getStyleForProvider } from '@/config/basemap-styles';
import { setTrustedHtml, trustedHtml } from '@/utils/dom-utils';
import {
  DISRUPTIONS,
  RECOVERY_SCENARIOS,
  SHIPMENTS,
  type Disruption,
  type Shipment,
} from './data';
import { rankScenarios, type RankedScenario } from './engine';
import './styles.css';

type PanelTab = 'plan' | 'evidence' | 'audit';
type AgentState = 'idle' | 'running' | 'ready' | 'approved';

interface AuditEntry {
  time: string;
  actor: string;
  title: string;
  detail: string;
  tone: 'system' | 'agent' | 'human';
}

const appRoot = document.getElementById('resilience-app');
if (!appRoot) throw new Error('Missing #resilience-app');
const root: HTMLElement = appRoot;

const rankedScenarios = rankScenarios(RECOVERY_SCENARIOS);
const firstRankedScenario = rankedScenarios[0];
if (!firstRankedScenario) throw new Error('No recovery scenarios configured');
const defaultRecommended: RankedScenario = rankedScenarios.find((scenario) => scenario.id === 'inventory-bridge') ?? firstRankedScenario;

let selectedShipmentId = 'RB-2047';
let selectedScenarioId = defaultRecommended.id;
let selectedTab: PanelTab = 'plan';
let agentState: AgentState = 'idle';
let shipmentQuery = '';
let map: MapLibreMap | null = null;
let reviewDialog: HTMLDialogElement | null = null;
let toastTimer: number | null = null;

const auditEntries: AuditEntry[] = [
  {
    time: '12:04:18',
    actor: 'Disruption Sensing Agent',
    title: 'Incident created',
    detail: 'Correlated seven independent signals; confidence crossed the 85% escalation threshold.',
    tone: 'agent',
  },
  {
    time: '12:04:26',
    actor: 'Impact Graph',
    title: 'Two shipments linked',
    detail: 'Matched route geometry, Jebel Ali transshipment calls, batch criticality, and destination inventory.',
    tone: 'system',
  },
];

function money(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function nowTime(): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
}

function selectedShipment(): Shipment {
  return SHIPMENTS.find((shipment) => shipment.id === selectedShipmentId) ?? SHIPMENTS[0]!;
}

function selectedDisruption(): Disruption | null {
  const shipment = selectedShipment();
  return DISRUPTIONS.find((disruption) => disruption.id === shipment.disruptionId) ?? null;
}

function selectedScenario(): RankedScenario {
  return rankedScenarios.find((scenario) => scenario.id === selectedScenarioId) ?? defaultRecommended;
}

function renderShell(): void {
  setTrustedHtml(root, trustedHtml(`
    <div class="rb-app">
      <header class="rb-header">
        <div class="rb-brand" aria-label="Resilience Bridge home">
          <span class="rb-brand-mark" aria-hidden="true"></span>
          <span class="rb-brand-name">RESILIENCE</span>
          <span class="rb-brand-slash">/</span>
          <span class="rb-brand-bridge">BRIDGE</span>
          <span class="rb-live"><span></span> LIVE</span>
        </div>
        <div class="rb-context">
          <span class="rb-exercise">SIMULATED EXERCISE</span>
          <span>Pharma cold chain</span>
          <span>India → East Africa</span>
        </div>
        <nav class="rb-header-actions" aria-label="Command center actions">
          <button class="rb-text-button" data-action="open-audit">Audit log <span class="rb-count" id="audit-count">2</span></button>
          <button class="rb-text-button" data-action="export-brief">Export brief</button>
          <div class="rb-user">NR</div>
        </nav>
      </header>

      <main class="rb-workspace">
        <aside class="rb-shipments" aria-label="Shipment worklist">
          <div class="rb-section-heading">
            <div>
              <span class="rb-eyebrow">NETWORK</span>
              <h1>Shipment risk</h1>
            </div>
            <span class="rb-critical-count">2 critical</span>
          </div>
          <label class="rb-search">
            <span>Find</span>
            <input id="shipment-search" type="search" placeholder="Shipment, product, destination" autocomplete="off" />
          </label>
          <div class="rb-filter-row" role="group" aria-label="Shipment filters">
            <button class="is-active">Impacted <span>3</span></button>
            <button>All <span>4</span></button>
          </div>
          <div class="rb-shipment-list" id="shipment-list"></div>
          <section class="rb-health">
            <div class="rb-health-head"><span>Data health</span><span class="rb-health-ok">12 / 13 live</span></div>
            <div class="rb-health-grid">
              <span>AIS</span><b>18s</b><span>Weather</span><b>3m</b><span>Advisories</span><b>4m</b>
            </div>
          </section>
        </aside>

        <section class="rb-map-region" aria-label="Supply chain network map">
          <div id="resilience-map" class="rb-map"></div>
          <div class="rb-map-title">
            <span class="rb-eyebrow">GLOBAL OPERATIONS</span>
            <strong id="map-title">4 active shipments · 3 disruptions</strong>
          </div>
          <div class="rb-map-tools" role="group" aria-label="Map controls">
            <button data-map-action="fit">Fit route</button>
            <button data-map-action="network" class="is-active">Network</button>
            <button data-map-action="risks">Risks</button>
          </div>
          <section class="rb-signal-card" id="signal-card"></section>
          <div class="rb-map-legend" aria-label="Map legend">
            <span><i class="rb-legend-route"></i> Active route</span>
            <span><i class="rb-legend-alt"></i> Proposed route</span>
            <span><i class="rb-legend-risk"></i> Disruption</span>
          </div>
          <div class="rb-attribution">© OpenFreeMap · © OpenStreetMap contributors</div>
        </section>

        <aside class="rb-command" aria-label="Incident command panel">
          <div class="rb-command-head">
            <div>
              <span class="rb-eyebrow">INCIDENT COMMAND</span>
              <h2 id="incident-title">Hormuz access degradation</h2>
            </div>
            <span class="rb-confidence" id="confidence-badge">91% confidence</span>
          </div>
          <div class="rb-tabs" role="tablist" aria-label="Incident details">
            <button role="tab" data-tab="plan" class="is-active">Action plan</button>
            <button role="tab" data-tab="evidence">Evidence <span>7</span></button>
            <button role="tab" data-tab="audit">Audit <span id="tab-audit-count">2</span></button>
          </div>
          <div class="rb-command-body" id="command-body"></div>
          <div class="rb-command-footer" id="command-footer"></div>
        </aside>
      </main>
      <div class="rb-toast" id="rb-toast" role="status" aria-live="polite"></div>
      <dialog class="rb-review-dialog" id="review-dialog"></dialog>
    </div>
  `, 'Static Resilience Bridge application shell; all interpolated content is authored in this module'));

  reviewDialog = document.getElementById('review-dialog') as HTMLDialogElement | null;
  wireShellEvents();
  renderAll();
}

function wireShellEvents(): void {
  document.getElementById('shipment-search')?.addEventListener('input', (event) => {
    shipmentQuery = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
    renderShipmentList();
  });

  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedTab = button.dataset.tab as PanelTab;
      document.querySelectorAll('[data-tab]').forEach((tab) => tab.classList.toggle('is-active', tab === button));
      renderCommandBody();
      renderCommandFooter();
    });
  });

  document.querySelector('[data-action="open-audit"]')?.addEventListener('click', () => {
    selectedTab = 'audit';
    document.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.tab === 'audit');
    });
    renderCommandBody();
    renderCommandFooter();
  });

  document.querySelector('[data-action="export-brief"]')?.addEventListener('click', () => {
    showToast('Decision brief prepared · simulated export');
  });

  document.querySelectorAll<HTMLElement>('[data-map-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.mapAction;
      if (action === 'fit') fitSelectedRoute();
      if (action === 'network' || action === 'risks') {
        document.querySelectorAll('[data-map-action="network"], [data-map-action="risks"]').forEach((item) => {
          item.classList.toggle('is-active', item === button);
        });
        setRiskVisibility(action === 'risks');
      }
    });
  });
}

function renderAll(): void {
  renderShipmentList();
  renderSignalCard();
  renderCommandBody();
  renderCommandFooter();
  updateHeaderBadges();
  updateMapForSelection();
}

function renderShipmentList(): void {
  const list = document.getElementById('shipment-list');
  if (!list) return;

  const filtered = SHIPMENTS.filter((shipment) => {
    if (!shipmentQuery) return true;
    return [shipment.reference, shipment.product, shipment.destination, shipment.batch]
      .join(' ')
      .toLowerCase()
      .includes(shipmentQuery);
  });

  setTrustedHtml(list, trustedHtml(filtered.map((shipment) => `
    <button class="rb-shipment ${shipment.id === selectedShipmentId ? 'is-selected' : ''}" data-shipment-id="${shipment.id}">
      <span class="rb-shipment-status rb-shipment-status--${shipment.status}"></span>
      <span class="rb-shipment-main">
        <span class="rb-shipment-ref">${shipment.reference}</span>
        <strong>${shipment.product}</strong>
        <span>${shipment.origin} → ${shipment.destination}</span>
      </span>
      <span class="rb-shipment-risk">
        <b>${shipment.routeRisk}</b>
        <span>risk</span>
      </span>
    </button>
  `).join('') || '<div class="rb-empty">No shipments match this search.</div>', 'Shipment list uses fixed local demonstration fixtures'));

  list.querySelectorAll<HTMLElement>('[data-shipment-id]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedShipmentId = button.dataset.shipmentId ?? selectedShipmentId;
      agentState = 'idle';
      selectedTab = 'plan';
      selectedScenarioId = defaultRecommended.id;
      document.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
        tab.classList.toggle('is-active', tab.dataset.tab === 'plan');
      });
      renderAll();
      fitSelectedRoute();
    });
  });
}

function renderSignalCard(): void {
  const card = document.getElementById('signal-card');
  if (!card) return;
  const disruption = selectedDisruption();
  const shipment = selectedShipment();

  if (!disruption) {
    setTrustedHtml(card, trustedHtml(`
      <div class="rb-signal-row"><span class="rb-severity-dot rb-severity-dot--normal"></span><span>Route nominal</span></div>
      <strong>${shipment.reference}</strong>
      <p>No active disruption is linked to this shipment.</p>
    `, 'Fixed nominal shipment status content'));
    return;
  }

  setTrustedHtml(card, trustedHtml(`
    <div class="rb-signal-row">
      <span class="rb-severity-dot rb-severity-dot--${disruption.severity}"></span>
      <span>${disruption.severity.toUpperCase()} · ${disruption.updatedMinutesAgo}m ago</span>
    </div>
    <strong>${disruption.title}</strong>
    <p>${disruption.affectedShipmentIds.length} shipments exposed · ${disruption.sourceCount} corroborating sources</p>
    <button data-action="inspect-signal">Inspect decision</button>
  `, 'Fixed disruption signal fixture content'));
  card.querySelector('[data-action="inspect-signal"]')?.addEventListener('click', () => {
    selectedTab = 'evidence';
    document.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.tab === 'evidence');
    });
    renderCommandBody();
    renderCommandFooter();
  });
}

function renderCommandBody(): void {
  const body = document.getElementById('command-body');
  if (!body) return;
  if (selectedTab === 'evidence') renderEvidence(body);
  else if (selectedTab === 'audit') renderAudit(body);
  else renderPlan(body);
}

function renderPlan(body: HTMLElement): void {
  const shipment = selectedShipment();
  const disruption = selectedDisruption();

  if (!disruption) {
    setTrustedHtml(body, trustedHtml(`
      <section class="rb-nominal-state">
        <span class="rb-state-label rb-state-label--ok">No intervention</span>
        <h3>${shipment.product}</h3>
        <p>The shipment remains inside route, time, temperature, and compliance guardrails.</p>
      </section>
      ${shipmentSnapshot(shipment)}
    `, 'Fixed nominal action plan fixture content'));
    return;
  }

  const stateCopy = agentState === 'running'
    ? '<span class="rb-agent-pulse"></span> Scenario agent evaluating 4 responses'
    : agentState === 'ready'
      ? 'Recommendation ready · hard constraints applied'
      : agentState === 'approved'
        ? 'Action plan approved · execution handoff created'
        : 'Decision window: 2h 18m before cold-chain reserve risk';

  setTrustedHtml(body, trustedHtml(`
    <section class="rb-decision-window rb-decision-window--${agentState}">
      <span class="rb-state-label">${stateCopy}</span>
      <div class="rb-decision-metrics">
        <div><span>Current ETA</span><strong>${shipment.currentEta}</strong><small>+9 days</small></div>
        <div><span>Buffer</span><strong>${shipment.bufferHours}h</strong><small>${shipment.temperatureRange}</small></div>
        <div><span>At risk</span><strong>${money(shipment.valueUsd)}</strong><small>${shipment.quantity}</small></div>
      </div>
    </section>
    ${shipmentSnapshot(shipment)}
    ${agentState === 'idle' || agentState === 'running' ? renderAgentReadiness(agentState) : renderScenarioComparison()}
  `, 'Fixed scenario planning fixtures and controlled application state'));

  wirePlanEvents(body);
}

function shipmentSnapshot(shipment: Shipment): string {
  return `
    <section class="rb-card rb-shipment-detail">
      <div class="rb-card-heading"><span>Impacted shipment</span><span class="rb-status-pill rb-status-pill--${shipment.status}">${shipment.statusLabel}</span></div>
      <h3>${shipment.product}</h3>
      <p>${shipment.reference} · Batch ${shipment.batch}</p>
      <div class="rb-detail-grid">
        <span>Carrier</span><b>${shipment.carrier}</b>
        <span>Asset</span><b>${shipment.vessel}</b>
        <span>Container</span><b>${shipment.container}</b>
        <span>Telemetry</span><b class="rb-positive">${shipment.temperatureNow} · stable</b>
      </div>
    </section>
  `;
}

function renderAgentReadiness(state: AgentState): string {
  const isRunning = state === 'running';
  return `
    <section class="rb-card rb-agent-card">
      <div class="rb-card-heading"><span>Scenario Planning Agent</span><span class="rb-agent-badge">CORE AGENT</span></div>
      <p>Compare route, inventory, and airfreight responses against cost, ETA, risk, carbon, cold-chain, and policy guardrails.</p>
      <ul class="rb-check-list">
        <li class="${isRunning ? 'is-done' : ''}"><span></span>Resolve affected batch and downstream stock</li>
        <li class="${isRunning ? 'is-done' : ''}"><span></span>Generate feasible multimodal alternatives</li>
        <li><span></span>Rank options and prepare human approval</li>
      </ul>
      <button class="rb-primary-button" data-action="run-agent" ${isRunning ? 'disabled' : ''}>
        ${isRunning ? 'Evaluating scenarios…' : 'Run scenario agent'}
      </button>
    </section>
  `;
}

function renderScenarioComparison(): string {
  const selected = selectedScenario();
  const cards = rankedScenarios.map((scenario) => {
    const recommended = scenario.id === defaultRecommended.id;
    const selectedClass = scenario.id === selectedScenarioId ? 'is-selected' : '';
    const blockedClass = scenario.eligible ? '' : 'is-blocked';
    return `
      <button class="rb-scenario ${selectedClass} ${blockedClass}" data-scenario-id="${scenario.id}">
        <span class="rb-scenario-radio"></span>
        <span class="rb-scenario-copy">
          <span class="rb-scenario-title">${scenario.name}${recommended ? '<em>Recommended</em>' : ''}</span>
          <span>${scenario.summary}</span>
          <span class="rb-scenario-metrics">
            <b>${scenario.etaDeltaDays > 0 ? '+' : ''}${scenario.etaDeltaDays.toFixed(1)}d</b>
            <b>${money(scenario.addedCostUsd)}</b>
            <b>Risk ${scenario.residualRisk}</b>
            <b>${scenario.serviceLevelPct}% service</b>
          </span>
          ${scenario.hardConstraintBreaches.length > 0
            ? `<span class="rb-constraint">Blocked: ${scenario.hardConstraintBreaches[0]}</span>`
            : ''}
        </span>
        <span class="rb-score">${scenario.eligible ? scenario.score : '—'}<small>score</small></span>
      </button>
    `;
  }).join('');

  return `
    <section class="rb-scenario-section">
      <div class="rb-scenario-section-head">
        <div><span class="rb-eyebrow">AGENT RECOMMENDATION</span><h3>Choose a recovery plan</h3></div>
        <span class="rb-ranked">4 scenarios ranked</span>
      </div>
      <div class="rb-scenario-list">${cards}</div>
      <section class="rb-reasoning">
        <div class="rb-card-heading"><span>Why this option</span><span>Score ${selected.score}/100</span></div>
        <ul>
          ${selected.actions.map((action) => `<li>${action}</li>`).join('')}
        </ul>
        <div class="rb-guardrails">
          <span><b>Cold chain</b> ${selected.temperatureBufferHours}h reserve</span>
          <span><b>Policy</b> ${selected.eligible ? 'Inside approval threshold' : 'Human exception required'}</span>
          <span><b>Carbon</b> +${selected.emissionsDeltaPct}%</span>
        </div>
      </section>
    </section>
  `;
}

function wirePlanEvents(body: HTMLElement): void {
  body.querySelector('[data-action="run-agent"]')?.addEventListener('click', () => {
    runScenarioAgent();
  });

  body.querySelectorAll<HTMLElement>('[data-scenario-id]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedScenarioId = button.dataset.scenarioId ?? selectedScenarioId;
      renderCommandBody();
      renderCommandFooter();
      updateMapForSelection();
    });
  });
}

function renderEvidence(body: HTMLElement): void {
  const disruption = selectedDisruption();
  if (!disruption) {
    setTrustedHtml(body, trustedHtml('<div class="rb-empty-state"><strong>No active evidence bundle</strong><p>This route has no linked disruption.</p></div>', 'Fixed empty evidence state'));
    return;
  }

  setTrustedHtml(body, trustedHtml(`
    <section class="rb-evidence-summary">
      <span class="rb-state-label rb-state-label--critical">${disruption.severity.toUpperCase()} · ${disruption.confidence}% confidence</span>
      <h3>${disruption.title}</h3>
      <p>Evidence is corroborated across maritime movement, carrier notices, security alerts, and port operations.</p>
    </section>
    <div class="rb-evidence-list">
      ${disruption.evidence.map((item, index) => `
        <article class="rb-evidence-item">
          <div><span>S${index + 1}</span></div>
          <section><strong>${item}</strong><p>${index === 0 ? 'AIS anomaly detector' : index === 1 ? 'Carrier operations bulletin' : 'Maritime security feed'} · ${disruption.updatedMinutesAgo + index * 3}m ago</p></section>
          <b>${Math.max(72, disruption.confidence - index * 6)}%</b>
        </article>
      `).join('')}
    </div>
    <section class="rb-card rb-source-policy">
      <div class="rb-card-heading"><span>Escalation policy</span><span>Passed</span></div>
      <p>At least three independent sources, confidence ≥ 80%, and one directly affected shipment are required before autonomous scenario generation.</p>
    </section>
  `, 'Fixed evidence bundle content for simulated disruption'));
}

function renderAudit(body: HTMLElement): void {
  setTrustedHtml(body, trustedHtml(`
    <section class="rb-audit-head">
      <span class="rb-eyebrow">IMMUTABLE DECISION TRAIL</span>
      <h3>Incident RB-INC-0824-04</h3>
      <p>Every signal, model output, policy decision, and human action is timestamped with its source.</p>
    </section>
    <div class="rb-audit-list">
      ${[...auditEntries].reverse().map((entry) => `
        <article class="rb-audit-entry rb-audit-entry--${entry.tone}">
          <span class="rb-audit-node"></span>
          <div class="rb-audit-time">${entry.time}</div>
          <section><strong>${entry.title}</strong><span>${entry.actor}</span><p>${entry.detail}</p></section>
        </article>
      `).join('')}
    </div>
  `, 'Fixed audit events and controlled local interaction state'));
}

function renderCommandFooter(): void {
  const footer = document.getElementById('command-footer');
  if (!footer) return;

  if (selectedTab !== 'plan' || !selectedDisruption()) {
    setTrustedHtml(footer, trustedHtml(`
      <span class="rb-footer-note">Incident RB-INC-0824-04 · simulated data</span>
      <button class="rb-secondary-button" data-action="back-to-plan">Back to action plan</button>
    `, 'Fixed non-plan footer state'));
    footer.querySelector('[data-action="back-to-plan"]')?.addEventListener('click', () => {
      selectedTab = 'plan';
      document.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
        tab.classList.toggle('is-active', tab.dataset.tab === 'plan');
      });
      renderCommandBody();
      renderCommandFooter();
    });
    return;
  }

  if (agentState === 'approved') {
    setTrustedHtml(footer, trustedHtml(`
      <div class="rb-approved-footer"><span class="rb-approved-mark">APPROVED</span><span>Execution handoff sent at ${nowTime()}</span></div>
      <button class="rb-secondary-button" data-action="view-audit">View audit trail</button>
    `, 'Controlled approved workflow state'));
    footer.querySelector('[data-action="view-audit"]')?.addEventListener('click', () => {
      selectedTab = 'audit';
      document.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === 'audit'));
      renderCommandBody();
      renderCommandFooter();
    });
    return;
  }

  if (agentState !== 'ready') {
    setTrustedHtml(footer, trustedHtml('<span class="rb-footer-note">Run the agent to unlock human approval.</span><button class="rb-primary-button" disabled>Approve action plan</button>', 'Fixed disabled approval state'));
    return;
  }

  const scenario = selectedScenario();
  const blocked = !scenario.eligible;
  setTrustedHtml(footer, trustedHtml(`
    <div class="rb-footer-selection"><span>Selected</span><strong>${scenario.name}</strong><small>${money(scenario.addedCostUsd)} · ${scenario.etaDeltaDays.toFixed(1)} days</small></div>
    <button class="rb-secondary-button" data-action="request-revision">Request revision</button>
    <button class="rb-primary-button" data-action="approve" ${blocked ? 'disabled' : ''}>Approve action plan</button>
  `, 'Fixed scenario selection and policy-derived approval state'));
  footer.querySelector('[data-action="request-revision"]')?.addEventListener('click', () => showToast('Revision note added for the planning agent'));
  footer.querySelector('[data-action="approve"]')?.addEventListener('click', () => openApprovalReview());
}

function runScenarioAgent(): void {
  agentState = 'running';
  renderCommandBody();
  renderCommandFooter();

  window.setTimeout(() => {
    agentState = 'ready';
    auditEntries.push({
      time: nowTime(),
      actor: 'Scenario Planning Agent',
      title: 'Four recovery options ranked',
      detail: 'Two feasible options passed cost, cold-chain, compliance, and service guardrails. Inventory bridge + Colombo ranked first.',
      tone: 'agent',
    });
    updateHeaderBadges();
    renderCommandBody();
    renderCommandFooter();
    updateMapForSelection();
    showToast('Recommendation ready for human approval');
  }, 1400);
}

function openApprovalReview(): void {
  if (!reviewDialog) return;
  const scenario = selectedScenario();
  setTrustedHtml(reviewDialog, trustedHtml(`
    <form method="dialog" class="rb-review">
      <div class="rb-review-head">
        <div><span class="rb-eyebrow">HUMAN-IN-THE-LOOP</span><h2>Approve recovery plan</h2></div>
        <button value="cancel" aria-label="Close review">Close</button>
      </div>
      <p>You are authorizing a simulated execution handoff for <strong>${selectedShipment().reference}</strong>.</p>
      <section class="rb-review-plan">
        <strong>${scenario.name}</strong><span>${scenario.summary}</span>
        <div><b>${money(scenario.addedCostUsd)}</b><span>Added cost</span><b>${scenario.serviceLevelPct}%</b><span>Service level</span><b>${scenario.residualRisk}</b><span>Residual risk</span></div>
      </section>
      <label class="rb-review-check"><input id="policy-check" type="checkbox" /> I reviewed cost, cold-chain, and compliance guardrails.</label>
      <label class="rb-review-note">Decision note <textarea id="decision-note" rows="3">Approved to protect patient availability while avoiding the Hormuz exposure.</textarea></label>
      <div class="rb-review-actions">
        <button value="cancel" class="rb-secondary-button">Cancel</button>
        <button type="button" class="rb-primary-button" data-action="confirm-approval" disabled>Confirm approval</button>
      </div>
    </form>
  `, 'Fixed approval review using controlled scenario fixtures'));

  const checkbox = reviewDialog.querySelector<HTMLInputElement>('#policy-check');
  const confirm = reviewDialog.querySelector<HTMLButtonElement>('[data-action="confirm-approval"]');
  checkbox?.addEventListener('change', () => {
    if (confirm) confirm.disabled = !checkbox.checked;
  });
  confirm?.addEventListener('click', () => {
    const note = reviewDialog?.querySelector<HTMLTextAreaElement>('#decision-note')?.value.trim() || 'Approved within policy guardrails.';
    approveScenario(note);
    reviewDialog?.close();
  });
  reviewDialog.showModal();
}

function approveScenario(note: string): void {
  const scenario = selectedScenario();
  agentState = 'approved';
  auditEntries.push({
    time: nowTime(),
    actor: 'Nandini Rao · Logistics Planner',
    title: `${scenario.name} approved`,
    detail: note,
    tone: 'human',
  });
  auditEntries.push({
    time: nowTime(),
    actor: 'Rerouting & Logistics Agent',
    title: 'Execution handoff created',
    detail: 'Carrier change, inventory transfer, revised ETA, and partner notification tasks were staged in the simulated TMS handoff.',
    tone: 'agent',
  });
  updateHeaderBadges();
  renderCommandBody();
  renderCommandFooter();
  showToast('Plan approved · execution handoff staged');
}

function updateHeaderBadges(): void {
  const count = String(auditEntries.length);
  const badge = document.getElementById('audit-count');
  const tabBadge = document.getElementById('tab-audit-count');
  if (badge) badge.textContent = count;
  if (tabBadge) tabBadge.textContent = count;

  const disruption = selectedDisruption();
  const title = document.getElementById('incident-title');
  const confidence = document.getElementById('confidence-badge');
  if (title) title.textContent = disruption?.title ?? 'Route operating normally';
  if (confidence) {
    confidence.textContent = disruption ? `${disruption.confidence}% confidence` : 'No active incident';
    confidence.classList.toggle('is-nominal', !disruption);
  }
}

function showToast(message: string): void {
  const toast = document.getElementById('rb-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

async function initMap(): Promise<void> {
  const basemapStyle = await getStyleForProvider('carto', 'dark-matter');
  map = new maplibregl.Map({
    container: 'resilience-map',
    style: basemapStyle,
    center: [50, 12],
    zoom: 2.45,
    minZoom: 1.4,
    maxZoom: 8,
    renderWorldCopies: false,
    attributionControl: false,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');
  map.on('load', () => {
    addMapSourcesAndLayers();
    updateMapForSelection();
  });
}

function lineFeature(coordinates: Array<[number, number]>, id: string): GeoJSON.Feature<GeoJSON.LineString> {
  return { type: 'Feature', properties: { id }, geometry: { type: 'LineString', coordinates } };
}

function addMapSourcesAndLayers(): void {
  if (!map) return;
  map.addSource('rb-network', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: SHIPMENTS.map((shipment) => lineFeature(shipment.route, shipment.id)) },
  });
  map.addLayer({
    id: 'rb-network-lines',
    type: 'line',
    source: 'rb-network',
    paint: { 'line-color': '#51605a', 'line-width': 1.2, 'line-opacity': 0.6, 'line-dasharray': [2, 2] },
  });

  map.addSource('rb-active-route', { type: 'geojson', data: lineFeature(selectedShipment().route, selectedShipmentId) });
  map.addLayer({
    id: 'rb-active-route-line',
    type: 'line',
    source: 'rb-active-route',
    paint: { 'line-color': '#f4f4f0', 'line-width': 3, 'line-opacity': 0.95 },
  });

  map.addSource('rb-proposed-route', { type: 'geojson', data: lineFeature([], 'proposed') });
  map.addLayer({
    id: 'rb-proposed-route-line',
    type: 'line',
    source: 'rb-proposed-route',
    paint: { 'line-color': '#42f59e', 'line-width': 3.2, 'line-opacity': 0.95, 'line-dasharray': [1.2, 1.2] },
  });

  map.addSource('rb-route-points', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });
  map.addLayer({
    id: 'rb-route-points-layer',
    type: 'circle',
    source: 'rb-route-points',
    paint: {
      'circle-color': ['match', ['get', 'kind'], 'origin', '#42f59e', 'destination', '#f4f4f0', '#8a9a93'],
      'circle-radius': ['match', ['get', 'kind'], 'waypoint', 3, 5],
      'circle-stroke-color': '#090b0a',
      'circle-stroke-width': 1.5,
    },
  });

  map.addSource('rb-disruptions', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: DISRUPTIONS.map((disruption) => ({
        type: 'Feature',
        properties: { id: disruption.id, severity: disruption.severity, title: disruption.title },
        geometry: { type: 'Point', coordinates: disruption.coordinates },
      })),
    },
  });
  map.addLayer({
    id: 'rb-disruption-halo',
    type: 'circle',
    source: 'rb-disruptions',
    paint: {
      'circle-color': ['match', ['get', 'severity'], 'critical', '#ff4545', 'high', '#ff8b36', '#ffd34d'],
      'circle-radius': 13,
      'circle-opacity': 0.16,
      'circle-stroke-color': ['match', ['get', 'severity'], 'critical', '#ff4545', 'high', '#ff8b36', '#ffd34d'],
      'circle-stroke-width': 1,
    },
  });
  map.addLayer({
    id: 'rb-disruption-core',
    type: 'circle',
    source: 'rb-disruptions',
    paint: {
      'circle-color': ['match', ['get', 'severity'], 'critical', '#ff4545', 'high', '#ff8b36', '#ffd34d'],
      'circle-radius': 4.5,
      'circle-stroke-color': '#160a0a',
      'circle-stroke-width': 1,
    },
  });
}

function setRiskVisibility(showOnlyRisks: boolean): void {
  if (!map?.getLayer('rb-network-lines')) return;
  map.setLayoutProperty('rb-network-lines', 'visibility', showOnlyRisks ? 'none' : 'visible');
  map.setLayoutProperty('rb-active-route-line', 'visibility', showOnlyRisks ? 'none' : 'visible');
  map.setLayoutProperty('rb-route-points-layer', 'visibility', showOnlyRisks ? 'none' : 'visible');
}

function updateMapForSelection(): void {
  if (!map?.isStyleLoaded()) return;
  const shipment = selectedShipment();
  const scenario = selectedScenario();
  const activeSource = map.getSource('rb-active-route') as GeoJSONSource | undefined;
  const proposedSource = map.getSource('rb-proposed-route') as GeoJSONSource | undefined;
  const pointsSource = map.getSource('rb-route-points') as GeoJSONSource | undefined;
  activeSource?.setData(lineFeature(shipment.route, shipment.id));
  proposedSource?.setData(lineFeature(agentState === 'ready' || agentState === 'approved' ? scenario.route : [], scenario.id));
  pointsSource?.setData({
    type: 'FeatureCollection',
    features: shipment.route.map((coordinates, index) => ({
      type: 'Feature',
      properties: { kind: index === 0 ? 'origin' : index === shipment.route.length - 1 ? 'destination' : 'waypoint' },
      geometry: { type: 'Point', coordinates },
    })),
  });
}

function fitSelectedRoute(): void {
  if (!map) return;
  const shipment = selectedShipment();
  const scenario = selectedScenario();
  const coordinates = [...shipment.route, ...((agentState === 'ready' || agentState === 'approved') ? scenario.route : [])];
  if (coordinates.length === 0) return;
  const first = coordinates[0];
  if (!first) return;
  const bounds = new maplibregl.LngLatBounds(first, first);
  coordinates.slice(1).forEach((coordinate) => bounds.extend(coordinate));
  map.fitBounds(bounds, { padding: { top: 90, right: 120, bottom: 90, left: 120 }, duration: 700, maxZoom: 4.5 });
}

renderShell();
void initMap();
