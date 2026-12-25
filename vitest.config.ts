import { defineConfig } from 'vitest/config';

// Its own file, so that the tests run before "npm run art" has made any pictures.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Some tests send hundreds of made-up visitors through the site. On a small computer, such as the one that
    // publishes it, that takes several seconds, and a slow computer is no reason not to publish.
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      // The rest of src needs a browser and is tested there, by "npm run e2e".
      include: [
        'src/core/**/*.ts',
        'src/app/{actions,exchange,hand,pace,page,pointing,scene,state,tick,wheeling,wishes,words}.ts',
        'src/render/{again,bitmap,flow,noise,store,trail}.ts',
        'plugins/**/*.ts',
        'scripts/lib/**/*.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
