/** Runs the small script at the top of index.html in a made-up browser. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameOf, hasRoom, type Frame } from '../../src/core/layout.ts';

const PROJECT = join(import.meta.dirname, '../..');
const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync(join(PROJECT, 'index.html'), 'utf8'))?.[1] ?? '';

interface Browser {
  readonly address?: string;
  readonly canPaint?: boolean;
  readonly hasRoom?: boolean;
}

class ScriptElement {}

const NAMES = ['window', 'document', 'location', 'matchMedia', 'addEventListener', 'setTimeout', 'HTMLScriptElement'];

const visit = ({ address = '', canPaint = true, hasRoom = true }: Browser = {}) => {
  const marks = new Set<string>();
  const ui: { firstChild: object | null } = { firstChild: null };
  const waiting: { error?: (event: { readonly target: object }) => void; time?: () => void } = {};
  const window = {};
  const document = {
    documentElement: {
      classList: {
        toggle: (name: string, on: boolean) => (on ? marks.add(name) : marks.delete(name)),
        remove: (name: string) => marks.delete(name),
      },
      setAttribute: (name: string) => marks.add(name),
    },
    createElement: () => ({ getContext: () => (canPaint ? {} : null) }),
    getElementById: () => ui,
  };
  new Function(...NAMES, script)(
    window,
    document,
    { search: address },
    () => ({ matches: hasRoom }),
    (_type: string, listener: typeof waiting.error) => Object.assign(waiting, { error: listener }),
    (listener: () => void) => Object.assign(waiting, { time: listener }),
    ScriptElement,
  );
  return {
    marks: () => [...marks],
    started: () => Object.assign(ui, { firstChild: {} }),
    failed: (target: object = window) => waiting.error?.({ target }),
    waited: () => waiting.time?.(),
  };
};

describe('the script that decides between the plain and the painted page', () => {
  it('makes room for the painted page where a browser can paint', () => {
    expect(visit().marks()).toEqual(['data-paintable', 'live']);
  });

  it('leaves the plain page alone without WebGL 2, and when ?plain asks for it', () => {
    expect(visit({ canPaint: false }).marks()).toEqual([]);
    expect(visit({ address: '?plain' }).marks()).toEqual([]);
  });

  it('shows the plain page in a tiny window, and lets the painted one start when the window grows', () => {
    expect(visit({ hasRoom: false }).marks()).toEqual(['data-paintable']);
  });

  it('means nearly the same windows as the code that starts the painted page, and leaves none of them out', () => {
    const [, w, h] = /\(min-width: (\d+)px\) and \(min-height: (\d+)px\)/.exec(script)!.map(Number) as [number, number, number];
    const roomy = (from: number, to: number, size: (n: number) => Frame): readonly number[] =>
      Array.from({ length: to - from }, (_, i) => from + i).filter((n) => hasRoom(size(n)));
    const narrowest = Math.min(...[480, 568, 640, 740, 900].flatMap((vh) => roomy(200, 400, (vw) => frameOf(vw, vh))));
    const lowest = Math.min(...[568, 640, 844, 1000, 1400, 1920].flatMap((vw) => roomy(200, 400, (vh) => frameOf(vw, vh))));
    expect(narrowest - w).toBeGreaterThanOrEqual(0);
    expect(narrowest - w).toBeLessThan(6);
    expect(lowest - h).toBeGreaterThanOrEqual(0);
    expect(lowest - h).toBeLessThan(6);
  });

  it.each([
    ['stops before anything is painted', undefined],
    ['does not arrive', new ScriptElement()],
  ])('brings the plain page back when the code %s', (_why, target) => {
    const page = visit();
    page.failed(target);
    expect(page.marks()).toEqual(['data-paintable']);
  });

  it('brings the plain page back when the code takes too long', () => {
    const page = visit();
    page.waited();
    expect(page.marks()).toEqual(['data-paintable']);
  });

  it('changes nothing when only a picture fails, or once the painted page has started', () => {
    const page = visit();
    page.failed({ picture: true });
    expect(page.marks()).toContain('live');
    page.started();
    page.failed();
    page.waited();
    expect(page.marks()).toContain('live');
  });
});
