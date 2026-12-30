import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  use: { channel: 'msedge', baseURL: 'http://localhost:1430', viewport: { width: 1280, height: 820 }, colorScheme: 'dark', locale: 'fr-FR' },
  webServer: { command: 'npx vite', url: 'http://localhost:1430', reuseExistingServer: true },
});
