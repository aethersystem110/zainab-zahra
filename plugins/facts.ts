/**
 * The sentences about a painting. The pages and the interface both use them, so nothing here
 * may import from Node or touch the page.
 */
import type { Site, WorkFile } from '../src/core/types.ts';

/** What the sentences draw on. A Work and a WorkFile both fit. */
export type FactSource = Pick<
  WorkFile,
  'title' | 'detailOf' | 'date' | 'place' | 'medium' | 'size' | 'standIn' | 'description'
>;

/** A sentence in which some of the words are a link. */
export interface LinkedSentence {
  readonly before: string;
  readonly link: string;
  readonly url: string;
  readonly after: string;
}

export interface ContactLink {
  readonly label: string;
  readonly text: string;
  readonly url: string;
}

const filled = (text: string | null | undefined): text is string => Boolean(text?.trim());

const sentence = (text: string): string => {
  const words = text.trim();
  const start = words.charAt(0).toUpperCase() + words.slice(1);
  return /[.!?]$/.test(start) ? start : `${start}.`;
};

/** Whole millimetres, and one decimal for very small details. */
const millimetres = (n: number): string => String(n >= 20 ? Math.round(n) : Math.round(n * 10) / 10);

/** Width by height, as the picture is seen: "310 by 254 mm". */
export const sizeText = (size: { readonly width: number; readonly height: number }): string =>
  `${millimetres(size.width)} by ${millimetres(size.height)} mm`;

/** What is known about a painting, as sentences, in the order in which it is told. */
export interface Facts {
  /** Which painting it is a part of, and who painted that. */
  readonly what: readonly string[];
  /** Place and date. */
  readonly origin: string;
  /** Size and medium. */
  readonly matter: readonly string[];
}

const detail = ({ title, detailOf }: FactSource): string | undefined =>
  detailOf && (detailOf === title ? 'Detail' : `Detail of ${detailOf}`);

const sentences = (...texts: readonly (string | undefined)[]): readonly string[] => texts.filter(filled).map(sentence);

export const factsOf = (work: FactSource): Facts => ({
  what: sentences(detail(work), work.standIn?.painter),
  origin: sentence([work.place, work.date].filter(filled).join(', ')),
  matter: sentences(work.size && sizeText(work.size), work.medium),
});

export const factsLine = (work: FactSource): string => {
  const { what, origin, matter } = factsOf(work);
  return [...what, origin, ...matter].join(' ');
};

export const plain = ({ before, link, after }: LinkedSentence): string => before + link + after;

/** Null for her own paintings. The museum's number matters only to someone who has come closer. */
export const standInSentence = (work: FactSource, numbered = true): LinkedSentence | null => {
  if (!work.standIn) return null;
  const { museum, accession, url } = work.standIn;
  const name = museum.replace(/^the\s+/i, '');
  return { before: 'A stand-in from the ', link: numbered ? `${name}, ${accession}` : name, url, after: '.' };
};

/** For the browser's tab. A museum painting must never pass for one of hers. */
export const titleOf = (work: FactSource, name: string): string =>
  work.standIn ? `${work.title}, a stand-in on ${name}’s site` : `${work.title} by ${name}`;

/** For whoever cannot see it. The people in the rest of a painting have no place in the words about a detail. */
export const altText = ({ title, description }: FactSource): string =>
  filled(description) ? sentences(title, description).join(' ') : title;

/**
 * What a screen reader says when a painting comes to the front: as much as the page shows of it, from the deck or
 * opened. That one is not hers comes right after the title.
 */
export const spokenText = (work: FactSource, opened: boolean): string => {
  const source = standInSentence(work, opened);
  const seen = sentences(work.title, source ? plain(source) : undefined, work.description);
  return [...seen, opened ? factsLine(work) : factsOf(work).origin].join(' ');
};

/** Accepts "name", "@name" and the address of the profile. */
const instagramName = (value: string): string =>
  value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');

/** One entry for each way to reach her that is filled in. */
export const contactLinks = (contact: Site['contact']): readonly ContactLink[] => {
  const email = filled(contact.email) ? contact.email.trim() : null;
  const instagram = filled(contact.instagram) ? instagramName(contact.instagram) : null;
  return [
    ...(email ? [{ label: 'Email', text: email, url: `mailto:${email}` }] : []),
    ...(instagram
      ? [{ label: 'Instagram', text: instagram, url: `https://www.instagram.com/${instagram}/` }]
      : []),
  ];
};
