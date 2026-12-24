/** Makes a real page for the deck, for every work, for the text about her and for wrong addresses. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin, ResolvedConfig, Rolldown } from 'vite';
import { readPageData } from './data.ts';
import { pageAt, pagesOf } from './page-list.ts';
import { local } from './picture.ts';
import { renderPage } from './render.ts';
import { answerPages, answerLikeGitHub } from './serve.ts';

/** Files that the painted version needs at once on every page, by their path from the project folder. */
export const AT_ONCE: readonly string[] = ['assets/words.webp'];

const TEMPLATE = 'index.html';

/** The name a file has in dist, with its hash. */
const builtName = (bundle: Rolldown.OutputBundle, file: string): string => {
  const found = Object.values(bundle).find(
    (output) => output.type === 'asset' && output.originalFileNames.includes(file),
  );
  if (found) return found.fileName;
  throw new Error(
    `plugins/pages.ts lists "${file}" to be loaded at once, but no such file is in the finished site. ` +
      'Either no code imports it, or it is so small that it was built into the code.',
  );
};

const shellIn = (bundle: Rolldown.OutputBundle): string => {
  const shell = bundle[TEMPLATE];
  if (shell?.type !== 'asset') throw new Error(`Vite did not hand over ${TEMPLATE}, so the pages cannot be made.`);
  return typeof shell.source === 'string' ? shell.source : new TextDecoder().decode(shell.source);
};

export const pages = (atOnce: readonly string[] = AT_ONCE): Plugin => {
  let config: ResolvedConfig;

  const finishedPages = (bundle: Rolldown.OutputBundle): ReadonlyMap<string, string> => {
    const data = readPageData(config.root);
    const shell = shellIn(bundle);
    const early = atOnce.map((file) => local(data.base, builtName(bundle, file)));
    return new Map(pagesOf(data).map((page) => [page.file, renderPage(shell, page, data, early)]));
  };

  return {
    name: 'pages',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved;
    },
    buildStart() {
      // Says at once what is missing, not after the whole site has been built.
      if (config.command === 'build') readPageData(config.root);
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const finished = finishedPages(bundle);
        delete bundle[TEMPLATE];
        for (const [fileName, source] of finished) this.emitFile({ type: 'asset', fileName, source });
        // Without it GitHub would leave out files whose names start with an underscore.
        this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
      },
    },
    configureServer(server) {
      return () =>
        answerPages(server, async (address, originalUrl) => {
          const data = readPageData(config.root);
          const page = pageAt(address, data);
          const template = await readFile(join(config.root, TEMPLATE), 'utf8');
          const shell = await server.transformIndexHtml(`/${TEMPLATE}`, template, originalUrl);
          const early = atOnce.map((file) => local(data.base, file));
          return { found: page.route !== 'missing', html: renderPage(shell, page, data, early) };
        });
    },
    configurePreviewServer(server) {
      return () => answerLikeGitHub(server, join(config.root, config.build.outDir));
    },
  };
};
