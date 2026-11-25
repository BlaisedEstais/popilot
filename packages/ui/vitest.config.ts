import { defineConfig } from 'vitest/config';

// One worker: the Mac has 2 cores and is shared (AGENTS.md).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    maxWorkers: 1,
  },
});
