import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    exclude: ['node_modules/**', 'dist/**'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Measured at the end of the migration (92 / 75 / 96 / 93 %); `npm run test:e2e:cov` fails below.
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/database/**'],
      thresholds: { statements: 90, branches: 73, functions: 94, lines: 91 },
    },
    // The e2e suite needs the throwaway database: `npm run db:test:up`.
    env: {
      NODE_ENV: 'test',
      DB_HOST: process.env.TEST_DB_HOST ?? 'localhost',
      DB_PORT: process.env.TEST_DB_PORT ?? '5433',
      DB_USERNAME: process.env.TEST_DB_USERNAME ?? 'test',
      DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? 'test',
      DB_SSL: 'false',
      JWT_SECRET: 'e2e-only-secret-that-is-at-least-32-bytes-long',
      THROTTLE_LIMIT: '100000',
      THROTTLE_STRICT_LIMIT: '100000',
      // Tests run the scheduled jobs directly.
      SCHEDULER_ENABLED: 'false',
    },
  },
});
