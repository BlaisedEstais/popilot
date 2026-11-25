/**
 * @popilot/popilot-api : the contract between POpilot's screens (`apps/popilot`) and its Worker
 * (`apps/popilot/worker`). The schemas of the views and actions (`views.ts`), the copilot of the V2
 * (`copilot.ts`), the live journal (`live.ts`), the routes (`routes.ts`), the client's interface (`client.ts`). Implementations:
 * `@popilot/popilot-api/http` (production) and `@popilot/popilot-api/demo` (the demo dataset).
 * README: what each screen reads, what the orchestration implements.
 */
export * from './claude-code.ts';
export * from './client.ts';
export * from './common.ts';
export * from './copilot.ts';
export * from './live.ts';
export * from './priorities.ts';
export * from './routes.ts';
export * from './views.ts';
