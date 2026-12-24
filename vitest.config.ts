import { defineConfig } from 'vitest/config';

// Its own file, so that the tests run before "npm run art" has made any pictures.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The rest of src needs a browser and is tested there, by "npm run e2e".
      include: [
        'src/core/**/*.ts',
        'src/app/{actions,hand,pace,page,pointing,scene,state,tick,wheeling,wishes,words}.ts',
        'src/render/{again,bitmap,flow,noise,store,trail}.ts',
        'plugins/**/*.ts',
        'scripts/lib/**/*.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
