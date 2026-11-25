/** The ground truth of a live scenario (tests and evals only, never the Worker nor the model). */
import { type ScenarioTruth, truth } from '@popilot/world-data/truth';

export function truthOf(id: string): ScenarioTruth {
  const t = truth.scenarios.scenarios.find((s) => s.scenarioId === id);
  if (!t) throw new Error(`Pas de vérité terrain pour ${id}`);
  return t;
}
