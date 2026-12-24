/** Runs the real Vite on a small copy of the project: build, dev server and preview. */
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, createServer, preview, type InlineConfig } from 'vite';
import { pages } from '../../plugins/pages.ts';
import { manifest, site } from './pages.fixture.ts';

const PROJECT = join(import.meta.dirname, '../..');
const BASE = '/zainab-zahra/';
/** Large enough that Vite keeps it as a file of its own. */
const SHEET = Buffer.alloc(6000, 7);

const roots: string[] = [];

const makeProject = async (changes: { readonly manifest?: string | null; readonly site?: string } = {}): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'pages-test-'));
  roots.push(root);
  const folders = ['content', 'src/generated', 'src/styles', 'assets', 'public/fonts'];
  await Promise.all(folders.map((folder) => mkdir(join(root, folder), { recursive: true })));
  const works = changes.manifest === undefined ? JSON.stringify(manifest) : changes.manifest;
  await Promise.all([
    cp(join(PROJECT, 'index.html'), join(root, 'index.html')),
    writeFile(join(root, 'content/site.json'), changes.site ?? JSON.stringify(site)),
    works === null ? null : writeFile(join(root, 'src/generated/manifest.json'), works),
    writeFile(join(root, 'src/styles/fallback.css'), 'body { color: var(--ink); }'),
    writeFile(join(root, 'src/styles/app.css'), 'canvas { display: block; }'),
    writeFile(join(root, 'src/main.ts'), "import './styles/app.css';\nimport sheet from '../assets/words.png';\nconsole.info(sheet);\n"),
    writeFile(join(root, 'assets/words.png'), SHEET),
    writeFile(join(root, 'public/fonts/savate.woff2'), 'a font'),
  ]);
  return root;
};

const settings = (root: string, atOnce: readonly string[] = []): InlineConfig => ({
  configFile: false,
  root,
  base: BASE,
  appType: 'mpa',
  logLevel: 'silent',
  plugins: [pages(atOnce)],
  build: { target: 'es2022', cssCodeSplit: false, modulePreload: { polyfill: false } },
});

afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

describe('vite build', () => {
  let root = '';
  const read = (file: string): Promise<string> => readFile(join(root, 'dist', file), 'utf8');

  beforeAll(async () => {
    root = await makeProject();
    await build(settings(root, ['assets/words.png']));
  }, 30_000);

  it('writes a page for every address', async () => {
    const files = await readdir(join(root, 'dist'), { recursive: true });
    expect(files).toEqual(
      expect.arrayContaining([
        'index.html',
        'about/index.html',
        'work/tiger-hunt/index.html',
        'work/dark-water/index.html',
        'work/night-garden/index.html',
        '404.html',
        '.nojekyll',
        'fonts/savate.woff2',
      ]),
    );
  });

  it('fills every mark of the template', async () => {
    const all = await Promise.all(['index.html', 'about/index.html', 'work/dark-water/index.html', '404.html'].map(read));
    for (const html of all) expect(html).not.toMatch(/\{\{|<!--(head|body)-->/);
  });

  it('tells the page and the code what the page is about', async () => {
    expect(await read('work/dark-water/index.html')).toContain(
      '<body data-route="work" data-slug="dark-water" style="--page:#33211b;--name:#d9a043;--ink:#f3e2c2">',
    );
    expect(await read('index.html')).toContain('<body data-route="deck" data-slug="" style="--page:#8f8db4;');
  });

  it('gives the whole document the colours of the page, for the very first paint', async () => {
    expect(await read('work/dark-water/index.html')).toContain(
      '<html lang="en" style="--page:#33211b;--name:#d9a043;--ink:#f3e2c2">',
    );
  });

  it('loads one script and one style sheet, both with a name that changes with their content', async () => {
    const html = await read('work/dark-water/index.html');
    const scripts = [...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map((found) => found[1]!);
    const styles = [...html.matchAll(/<link rel="stylesheet"[^>]* href="([^"]+)"/g)].map((found) => found[1]!);
    expect([scripts.length, styles.length]).toEqual([1, 1]);
    for (const address of [...scripts, ...styles]) {
      expect(address).toMatch(/^\/zainab-zahra\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/);
      await expect(read(address.slice(BASE.length))).resolves.not.toBe('');
    }
  });

  it('begins at once with the listed files, under the name they have in the finished site', async () => {
    const html = await read('index.html');
    const found = /window\.early = new Map\(\["\/zainab-zahra\/(assets\/words-[\w-]{8}\.png)"/.exec(html);
    expect(found).not.toBeNull();
    expect(await readFile(join(root, 'dist', found![1]!))).toEqual(SHEET);
  });

  it('keeps the page for wrong addresses free of code', async () => {
    const html = await read('404.html');
    expect(html).toContain('data-route="missing"');
    expect(html).not.toMatch(/<script|<canvas|words-/);
    expect(html).toContain('<link rel="stylesheet"');
  });
});

describe('vite build, when something is missing', () => {
  it('names the command that makes the pictures', async () => {
    const root = await makeProject({ manifest: null });
    await expect(build(settings(root))).rejects.toThrow(/manifest\.json is missing\. Run "npm run art" first/);
  });

  it('names a work that has no pictures yet', async () => {
    const order = [...site.order, 'new-painting'];
    const root = await makeProject({ site: JSON.stringify({ ...site, order }) });
    await expect(build(settings(root))).rejects.toThrow(/names "new-painting", which has no pictures yet/);
  });

  it('says what is wrong in site.json', async () => {
    const root = await makeProject({ site: JSON.stringify({ ...site, listed: 'no' }) });
    await expect(build(settings(root))).rejects.toThrow(/site\.json has to be corrected:\s+"listed" must be true or false/);
  });

  it('says where a comma is wrong', async () => {
    const root = await makeProject({ site: '{ "url": "https://example.com/", }' });
    await expect(build(settings(root))).rejects.toThrow(/site\.json is not valid JSON/);
  });

  it('refuses to begin with a file that no code uses', async () => {
    const root = await makeProject();
    await expect(build(settings(root, ['assets/other.png']))).rejects.toThrow(/lists "assets\/other\.png" to be loaded at once/);
  });
});

/** Runs a server on a free port and hands over a way to ask it for pages. */
const asked = async <T>(origin: string, address: string, read: (answer: Response) => Promise<T>): Promise<T> =>
  read(await fetch(`${origin}${address}`, { headers: { accept: 'text/html' }, redirect: 'manual' }));

const statusAndText = async (answer: Response): Promise<{ status: number; html: string }> => ({
  status: answer.status,
  html: await answer.text(),
});

describe('the dev server', () => {
  let origin = '';
  let close = async (): Promise<void> => {};

  beforeAll(async () => {
    const root = await makeProject();
    const server = await createServer({
      ...settings(root, ['assets/words.png']),
      server: { host: '127.0.0.1', port: 0, watch: null },
    });
    await server.listen();
    close = () => server.close();
    const address = server.httpServer?.address();
    if (typeof address !== 'object' || address === null) throw new Error('The dev server has no address.');
    origin = `http://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(() => close());

  it('opens the page of a work directly', async () => {
    const { status, html } = await asked(origin, `${BASE}work/dark-water/`, statusAndText);
    expect(status).toBe(200);
    expect(html).toContain('data-slug="dark-water"');
    expect(html).toContain('src="/zainab-zahra/src/main.ts"');
    expect(html).toContain('window.early = new Map(["/zainab-zahra/assets/words.png",');
    expect(html).not.toContain('/zainab-zahra/zainab-zahra/');
  });

  it('opens the first page and the page about her', async () => {
    expect((await asked(origin, BASE, statusAndText)).html).toContain('data-route="deck"');
    expect((await asked(origin, `${BASE}about/`, statusAndText)).html).toContain('data-route="about"');
  });

  it('answers a wrong address with 404', async () => {
    const { status, html } = await asked(origin, `${BASE}work/no-such-painting/`, statusAndText);
    expect(status).toBe(404);
    expect(html).toContain('There is no page at this address.');
  });
});

describe('the preview of the finished site', () => {
  let origin = '';
  let close = async (): Promise<void> => {};

  beforeAll(async () => {
    const root = await makeProject();
    await build(settings(root));
    const server = await preview({ ...settings(root), preview: { host: '127.0.0.1', port: 0 } });
    close = () => server.close();
    const address = server.httpServer.address();
    if (typeof address !== 'object' || address === null) throw new Error('The preview has no address.');
    origin = `http://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(() => close());

  it('shows the finished pages', async () => {
    const { status, html } = await asked(origin, `${BASE}work/tiger-hunt/`, statusAndText);
    expect(status).toBe(200);
    expect(html).toContain('data-slug="tiger-hunt"');
  });

  it('answers a wrong address with 404.html, as GitHub Pages does', async () => {
    const { status, html } = await asked(origin, `${BASE}nothing/here/`, statusAndText);
    expect(status).toBe(404);
    expect(html).toContain('There is no page at this address.');
  });

  it('answers the address of a folder without a page with 404.html too', async () => {
    const { status, html } = await asked(origin, `${BASE}work/`, statusAndText);
    expect(status).toBe(404);
    expect(html).toContain('There is no page at this address.');
  });

  it('sends an address without its last slash on, as GitHub Pages does', async () => {
    const answer = await asked(origin, `${BASE}work/tiger-hunt?plain`, async ({ status, headers }) => ({
      status,
      location: headers.get('location'),
    }));
    expect(answer).toEqual({ status: 302, location: `${BASE}work/tiger-hunt/?plain` });
  });
});
