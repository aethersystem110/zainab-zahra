import { defineConfig } from 'vitest/config';

// Its own file, so that the tests run before "npm run art" has made any pictures.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts', 'plugins/**/*.ts', 'scripts/lib/**/*.ts'],
      reporter: ['text', 'html'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
