import { defineConfig } from '@playwright/test';

// Ponta a ponta contra o BFF de verdade no compose do back-office, com os dublês dos módulos (constituição IX).
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.PORTAL_URL ?? 'http://localhost:5173',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
});
