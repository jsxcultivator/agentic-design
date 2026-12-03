import { defineConfig } from 'vitest/config';

// End-to-end agent workflows. They drive the real engine, renderer and (for UI) a real Chrome.
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/e2e/**/*.test.ts'],
    testTimeout: 180_000,
    hookTimeout: 180_000,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    fileParallelism: false,
  },
});
