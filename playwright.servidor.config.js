import { defineConfig, devices } from '@playwright/test';

// Roteiros de validação contra o banco de verdade no navegador (vite --mode servidor: PGlite + migrations + RLS).
export default defineConfig({
  testDir: 'tests/servidor-e2e',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5175/', trace: 'retain-on-failure', ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx vite --mode servidor --port 5175 --strictPort', url: 'http://localhost:5175/', reuseExistingServer: true, timeout: 90_000 },
});
