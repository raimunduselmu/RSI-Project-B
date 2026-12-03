import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Nilai palsu khusus tes: CI (GitHub Actions) tidak punya file .env.
    env: { JWT_SECRET: 'test-only-secret-bukan-untuk-produksi' },
  },
});
