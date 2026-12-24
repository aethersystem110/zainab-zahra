import { defineConfig } from 'vite';
import { basePath, readSite } from './plugins/data.ts';
import { pages } from './plugins/pages.ts';

const root = import.meta.dirname;

export default defineConfig({
  root,
  base: basePath(readSite(root)),
  // Every address is a real page, so a wrong one must not quietly show the first page.
  appType: 'mpa',
  plugins: [pages()],
  build: {
    target: 'es2022',
    // The plain page is for browsers that are too old for the painted one, so the style sheet has to suit them.
    cssTarget: ['chrome88', 'firefox78', 'safari14', 'ios14'],
    // One style sheet and one script: fewer requests than any split of a site this small.
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
