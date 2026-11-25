/**
 * @popilot/world-data: the state « avant » of every tool of the demo world, its schemas, the live
 * scenarios and the cross-checks. The ground truth (`./truth`) is a separate entry point, for the
 * tests and the evals only: never import it in an app, never send it to the model.
 */
import { backoffice } from './backoffice.ts';
import type { WorldData } from './coherence.ts';
import { feedback } from './feedback.ts';
import { inbox } from './inbox.ts';
import { jalon } from './jalon.ts';
import { popilot } from './popilot.ts';
import { scenarios } from './scenarios.ts';
import { support } from './support.ts';

export { analytics } from './analytics.ts';
export { backoffice, JALON_BASE } from './backoffice.ts';
export { checkWorld, type WorldData } from './coherence.ts';
export * from './common.ts';
export { feedback } from './feedback.ts';
export { inbox } from './inbox.ts';
export { jalon } from './jalon.ts';
export { popilot } from './popilot.ts';
export { arrivalText, scenario, scenarios } from './scenarios.ts';
export { support } from './support.ts';

/** The « today » of the demo: every date of the world is in its calendar (the apps shift them if they want). */
export const DEMO_TODAY = '2026-11-27';

/** The whole world « avant » (without the analytics, read on their own), for the cross-checks. */
export const world: WorldData = { backoffice, support, inbox, feedback, jalon, popilot, scenarios };
