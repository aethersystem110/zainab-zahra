/** Lets the two local servers answer addresses the way GitHub Pages does. */
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import type { PreviewServer, ViteDevServer } from 'vite';

export interface Answer {
  readonly found: boolean;
  readonly html: string;
}

/** The path a browser asks for as a page, without what follows "?". Null for pictures, code and the like. */
export const pageAddress = (request: Pick<IncomingMessage, 'method' | 'url' | 'headers'>): string | null => {
  const { method, url = '/', headers } = request;
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (!/text\/html|\*\/\*/.test(headers.accept ?? '*/*')) return null;
  const path = url.replace(/[?#].*$/, '');
  return ['', '.html'].includes(extname(path)) ? path : null;
};

const send = (response: ServerResponse, { found, html }: Answer): void => {
  response.statusCode = found ? 200 : 404;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'no-cache');
  response.end(html);
};

/** Development: every page is made anew from the files as they are now. */
export const answerPages = (
  { middlewares }: ViteDevServer,
  make: (address: string, originalUrl: string | undefined) => Promise<Answer>,
): void => {
  middlewares.use((request, response, next) => {
    const address = pageAddress(request);
    if (address === null) return next();
    make(address, request.originalUrl).then((answer) => send(response, answer), next);
  });
};

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** "/work/tiger-hunt?plain" with its slash: "/work/tiger-hunt/?plain". */
const withSlash = (address: string): string => address.replace(/(?=[?#]|$)/, '/');

/** Preview of dist: a folder without its slash is sent on, and a wrong address gets 404.html. */
export const answerLikeGitHub = ({ middlewares }: PreviewServer, dist: string): void => {
  middlewares.use((request, response, next) => {
    const address = pageAddress(request);
    if (address === null) return next();
    const file = join(dist, address);
    if (isFolder(file) && !address.endsWith('/')) {
      response.statusCode = 302;
      response.setHeader('Location', withSlash(request.originalUrl ?? address));
      return response.end();
    }
    if (existsSync(address.endsWith('/') ? join(file, 'index.html') : file)) return next();
    readFile(join(dist, '404.html'), 'utf8').then((html) => send(response, { found: false, html }), next);
  });
};
