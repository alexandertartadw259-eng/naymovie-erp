import { defineConfig, devices } from '@playwright/test';

// Roteiros de validação contra o banco de verdade no navegador (vite --mode servidor: PGlite + migrations + RLS).
const PORTA = process.env.SERVIDOR_PORTA || 5175;
export default defineConfig({
  testDir: 'tests/servidor-e2e',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORTA}/`, trace: 'retain-on-failure', ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
  webServer: { command: `npx vite --mode servidor --port ${PORTA} --strictPort`, url: `http://localhost:${PORTA}/`, reuseExistingServer: true, timeout: 90_000 },
});
