import wordsUrl from '../assets/words.webp';
import sheet from '../assets/words.json';
import siteFile from '../content/site.json';
import manifestFile from './generated/manifest.json';
import './styles/app.css';
import { isLive, setLive } from './app/live.ts';
import type { Machine } from './app/machine.ts';
import { listenToPrinter } from './app/paper.ts';
import { goOnInPlain } from './app/plain.ts';
import { startApp } from './app/start.ts';
import { watchRoom } from './app/window.ts';
import { cardsFor } from './core/cards.ts';
import type { Manifest, Site } from './core/types.ts';
import type { WordSheet } from './core/name.ts';

/** False in a browser that cannot show the painted page. Nothing brings it back after a failure. */
let paintable = document.documentElement.hasAttribute('data-paintable');
/** In a small window, or with very large text, the plain page reads better. index.html guesses the same early on. */
let roomy = false;
let machine: Machine | null = null;

/** The page underneath is complete without the painted version. */
const showPlain = (): void => {
  const wasPainted = isLive();
  setLive(false);
  if (wasPainted && machine) goOnInPlain(machine.state());
};

const giveUp = (why: unknown): void => {
  paintable = false;
  showPlain();
  console.warn('The painted version could not start, so the plain page is shown.', why);
};

const start = (): Machine | null => {
  try {
    const made = startApp({
      site: siteFile as unknown as Site,
      works: cardsFor((manifestFile as unknown as Manifest).works, Math.min(screen.width, screen.height) * devicePixelRatio),
      sheet: sheet as unknown as WordSheet,
      wordsUrl,
      base: import.meta.env.BASE_URL,
      onFailure: giveUp,
    });
    // for the browser tests, which ask what lies in front and whether anything still moves
    Object.assign(window, { deck: { state: made.state, frames: made.frames } });
    return made;
  } catch (why) {
    giveUp(why);
    return null;
  }
};

const showBest = (): void => {
  if (!paintable) return;
  if (!roomy) return showPlain();
  setLive(true, machine !== null && machine.state().mode !== 'deck');
  machine ??= start();
};

if (paintable) {
  watchRoom((now) => {
    roomy = now;
    if (roomy !== isLive() || !machine) showBest();
  });
  listenToPrinter(() => machine?.state() ?? null, showBest);
}
