import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { 'npm:@supabase/supabase-js@2': '@supabase/supabase-js', 'npm:@anthropic-ai/sdk': '/tests/unit/stubs/anthropic.js' } },
  test: { root: '.', include: ['tests/unit/**/*.test.js', 'tests/sql/**/*.test.js', 'tests/servidor/**/*.test.js', 'tests/campanha/**/*.test.js'], testTimeout: 120_000, hookTimeout: 240_000 },
});
