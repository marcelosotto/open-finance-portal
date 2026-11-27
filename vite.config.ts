/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O portal só fala com o BFF, pelo próprio endereço: /v1 é repassado (spec 001, clarificações).
const bff = process.env.BFF_URL ?? 'http://localhost:8090';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true, proxy: { '/v1': bff } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/testes/preparacao.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/logica/**/*.ts'],
      exclude: ['src/logica/**/*.test.ts'],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
