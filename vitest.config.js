import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { root: '.', include: ['tests/unit/**/*.test.js', 'tests/sql/**/*.test.js'], testTimeout: 120_000, hookTimeout: 240_000 },
});
