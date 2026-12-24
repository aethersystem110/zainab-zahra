import wordsUrl from '../assets/words.webp';
import sheet from '../assets/words.json';
import siteFile from '../content/site.json';
import manifestFile from './generated/manifest.json';
import './styles/app.css';
import { setLive } from './app/live.ts';
import type { Machine } from './app/machine.ts';
import { listenToPrinter } from './app/paper.ts';
import { startApp } from './app/start.ts';
import { cardsFor } from './core/cards.ts';
import type { Manifest, Site } from './core/types.ts';
import type { WordSheet } from './core/name.ts';

/** In less than this, for instance when someone enlarges the page four times, the plain page reads better. See index.html. */
const room = matchMedia('(min-width: 300px) and (min-height: 270px)');

let machine: Machine | null = null;

/** The page underneath is complete without the painted version. */
const giveUp = (why: unknown): void => {
  room.onchange = null;
  setLive(false);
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

const followRoom = (): void => {
  setLive(room.matches, machine !== null && machine.state().mode !== 'deck');
  if (room.matches && !machine) machine = start();
};

if (document.documentElement.hasAttribute('data-paintable')) {
  room.onchange = followRoom;
  followRoom();
  // after a failure nothing follows the room any more, and the plain page stays
  listenToPrinter(() => machine?.state() ?? null, () => { if (room.onchange) followRoom(); });
}
