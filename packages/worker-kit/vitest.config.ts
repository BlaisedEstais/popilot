import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// One worker: the Mac has 2 cores and is shared (AGENTS.md). Runs from the package
// (`pnpm --filter @popilot/worker-kit test`), or with every package's tests (`pnpm -r test`).
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    maxWorkers: 1,
  },
});
