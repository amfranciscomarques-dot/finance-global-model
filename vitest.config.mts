import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // Node-only tests don't touch CSS; skip the project's Tailwind PostCSS config.
  css: { postcss: { plugins: [] } },
  resolve: {
    // Mirror the "@/*" -> "src/*" alias from tsconfig.json.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    globalSetup: ['./src/test/global-setup.ts'],
    // Copy a migrated temporary schema BEFORE importing the Prisma singleton.
    setupFiles: ['./src/test/setup-db.ts'],
    // Keep resource use predictable; each file has its own isolated database.
    fileParallelism: false,
    testTimeout: 30_000,
    include: ['src/**/*.{test,spec}.ts'],
  },
});
