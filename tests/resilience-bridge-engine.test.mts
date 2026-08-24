import assert from 'node:assert/strict';
import test from 'node:test';
import { RECOVERY_SCENARIOS } from '../src/resilience-bridge/data';
import { rankScenarios, scoreScenario } from '../src/resilience-bridge/engine';

test('hard-constraint breaches make a scenario ineligible', () => {
  const hold = RECOVERY_SCENARIOS.find((scenario) => scenario.id === 'wait-and-protect');
  assert.ok(hold);
  assert.equal(scoreScenario(hold), 0);
});

test('ranked scenarios put eligible options before blocked options', () => {
  const ranked = rankScenarios(RECOVERY_SCENARIOS);
  const firstBlocked = ranked.findIndex((scenario) => !scenario.eligible);
  const lastEligible = ranked.findLastIndex((scenario) => scenario.eligible);
  assert.ok(firstBlocked > lastEligible);
  assert.ok(ranked[0]?.score);
});

test('inventory bridge is a high-scoring feasible recovery path', () => {
  const ranked = rankScenarios(RECOVERY_SCENARIOS);
  const bridge = ranked.find((scenario) => scenario.id === 'inventory-bridge');
  assert.ok(bridge);
  assert.equal(bridge.eligible, true);
  assert.ok(bridge.score >= 70);
});
