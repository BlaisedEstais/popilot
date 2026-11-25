/**
 * Bloc « Arbitrer » : the pure scoring engine (facts, inputs with provenance, RICE, weighted
 * score, MoSCoW capacity check, rankings, explanations, photos and diffs). The same functions run
 * on the server (API, evals) and in the browser (instant re-ranking with the sliders).
 */
export * from './explain.ts';
export * from './facts.ts';
export * from './figures.ts';
export * from './format.ts';
export * from './items.ts';
export * from './moscow.ts';
export * from './ranking.ts';
export * from './rice.ts';
export * from './snapshot.ts';
export * from './weighted.ts';
