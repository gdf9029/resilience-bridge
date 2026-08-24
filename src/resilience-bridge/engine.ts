import type { RecoveryScenario } from './data';

export interface RankedScenario extends RecoveryScenario {
  eligible: boolean;
  score: number;
  rank: number;
}

const COST_REFERENCE_USD = 250_000;

export function scoreScenario(scenario: RecoveryScenario): number {
  if (scenario.hardConstraintBreaches.length > 0) return 0;

  const timeScore = Math.max(0, 100 - scenario.etaDeltaDays * 12);
  const costScore = Math.max(0, 100 - (scenario.addedCostUsd / COST_REFERENCE_USD) * 100);
  const riskScore = Math.max(0, 100 - scenario.residualRisk);
  const emissionsScore = Math.max(0, 100 - scenario.emissionsDeltaPct);

  return Math.round(
    scenario.serviceLevelPct * 0.35
      + riskScore * 0.3
      + timeScore * 0.2
      + costScore * 0.1
      + emissionsScore * 0.05,
  );
}

export function rankScenarios(scenarios: readonly RecoveryScenario[]): RankedScenario[] {
  return scenarios
    .map((scenario) => ({
      ...scenario,
      eligible: scenario.hardConstraintBreaches.length === 0,
      score: scoreScenario(scenario),
      rank: 0,
    }))
    .sort((left, right) => {
      if (left.eligible !== right.eligible) return left.eligible ? -1 : 1;
      return right.score - left.score;
    })
    .map((scenario, index) => ({ ...scenario, rank: index + 1 }));
}
