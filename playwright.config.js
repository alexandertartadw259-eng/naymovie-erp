import { defineConfig, devices } from '@playwright/test';

const PORTA = process.env.E2E_PORTA || 5174;   // outra porta: rodar duas pastas do projeto ao mesmo tempo

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:' + PORTA + '/', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite --mode e2e --port ' + PORTA + ' --strictPort', url: 'http://localhost:' + PORTA + '/', reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /shell\.spec\.js/ },
  ],
});
