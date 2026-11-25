import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// One worker: the Mac has 2 cores and is shared (AGENTS.md). Runs from the package
// (`pnpm --filter @popilot/world-data test`) or from the root (`vitest run --config packages/world-data/vitest.config.ts`).
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    maxWorkers: 1,
  },
});
