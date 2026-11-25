import { defineConfig } from 'vitest/config';

// One worker: the Mac has 2 cores and is shared (AGENTS.md).
// V1 tests, then the V2 Workers' logic (run on Node's SQLite: docs/v2/architecture.md § « Tests »).
// A V2 package with tests needing another environment (React, the DOM) runs them with its own
// `test` script, through `pnpm -r test`.
export default defineConfig({
  test: {
    include: [
      'tests/unit/**/*.test.ts',
      'packages/platform/test/**/*.test.ts',
      'apps/*/worker/test/**/*.test.ts',
    ],
    environment: 'node',
    maxWorkers: 1,
    restoreMocks: true,
  },
});
