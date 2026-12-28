/**
 * The sentences about a painting. The pages and the interface both use them, so nothing here
 * may import from Node or touch the page.
 */
import type { Lengths } from '../src/core/layout.ts';
import type { Site, WorkFile } from '../src/core/types.ts';

/** What the sentences draw on. A Work and a WorkFile both fit. */
export type FactSource = Pick<
  WorkFile,
  'title' | 'detailOf' | 'date' | 'place' | 'medium' | 'dimensions' | 'size' | 'standIn' | 'description'
>;

/** A sentence in which some of the words are a link. */
export interface LinkedSentence {
  readonly before: string;
  /** Follows on `before` in a low window, where the lines that say the same have no room. */
  readonly brief: string;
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

/** For words that are shown: keeps "310 by 254 mm", "8.5” x 6.5”" and "about 1760" in one piece when the line ends. */
export const together = (text: string): string =>
  text.replace(/\d[\d.]* by \d[\d.]* (mm|pixels)|\d[\d.]*[”"]? x \d[\d.]*|\babout (?=\d)/g, (words) => words.replaceAll(' ', '\u00a0'));

/** What is known about a painting, as sentences, in the order in which it is told. */
export interface Facts {
  /** Which painting it is a part of, and who painted that. */
  readonly what: readonly string[];
  /** Place and date. */
  readonly origin: string;
  /** Size and medium. The size of a part goes with `what`, or it would pass for that of the painting. */
  readonly matter: readonly string[];
}

const detail = ({ title, detailOf, size }: FactSource): string | undefined => {
  if (!detailOf) return undefined;
  const part = size ? `Detail, ${sizeText(size)}` : 'Detail';
  if (detailOf === title) return part;
  return `${part}${size ? ',' : ''} of ${detailOf}`;
};

const sentences = (...texts: readonly (string | undefined)[]): readonly string[] => texts.filter(filled).map(sentence);

/** A title is written as she writes it, also at the start of a sentence: "retrograde", not "Retrograde". */
const titled = (title: string): string => (/[.!?]$/.test(title.trim()) ? title.trim() : `${title.trim()}.`);

/** Size and material. In her own words they are one sentence, so that nothing in them changes. */
const matterOf = ({ size, dimensions, detailOf, medium }: FactSource): readonly string[] =>
  filled(dimensions)
    ? sentences([dimensions.trim(), medium?.trim()].filter(filled).join(', '))
    : sentences(size && !detailOf ? sizeText(size) : undefined, medium);

export const factsOf = (work: FactSource): Facts => ({
  what: sentences(detail(work), work.standIn?.painter),
  origin: sentence([work.place, work.date].filter(filled).join(', ')),
  matter: matterOf(work),
});

/** The same as a label beside the painting, which ends without a full stop: her words end where she ends them. */
export const asLabel = (sentencesOfOne: readonly string[]): string => sentencesOfOne.join(' ').replace(/\.$/, '');

export const factsLine = (work: FactSource): string => {
  const { what, origin, matter } = factsOf(work);
  return [...what, origin, ...matter].join(' ');
};

export const plain = ({ before, link, after }: LinkedSentence): string => before + link + after;

const withoutThe = (museum: string): string => museum.replace(/^the\s+/i, '');

/**
 * Null for her own paintings. Her name stands around them in large letters, so it says first that they are not hers.
 * The deck shows no other facts on a phone, so there it also says when only a part is shown. The number at the museum
 * matters only to someone who has come closer, and has to fit on one line of a phone.
 */
export const standInSentence = (work: FactSource, opened = true): LinkedSentence | null => {
  if (!work.standIn) return null;
  const { museum, accession, url } = work.standIn;
  const name = withoutThe(museum);
  const part = 'A detail from the ';
  if (opened) return { before: 'Not her work. ', brief: work.detailOf ? part : '', link: `${name}, ${accession}`, url, after: '.' };
  return { before: `Not her work. ${work.detailOf ? part : 'From the '}`, brief: '', link: name, url, after: '.' };
};

/** "a, b and c" */
const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** The text about her. While museum paintings are shown it ends with whose they are. */
export const aboutText = ({ about }: Pick<Site, 'about'>, works: readonly FactSource[]): readonly string[] => {
  const museums = works.flatMap(({ standIn }) => (standIn ? [`the ${withoutThe(standIn.museum)}`] : []));
  if (museums.length === 0) return about;
  const to = listed([...new Set(museums)]);
  return [
    ...about,
    museums.length === works.length
      ? `None of the paintings shown here is hers yet. They belong to ${to}, and stay until her own work is photographed.`
      : `The paintings marked “Not her work” belong to ${to}, and stay until more of her own work is photographed.`,
  ];
};

/** For the browser's tab and for shared links. A museum painting must never pass for one of hers. */
export const titleOf = (work: FactSource, name: string): string =>
  work.standIn ? `${work.title}, a museum painting on ${name}’s site` : `${work.title} by ${name}`;

/** How much the caption of an opened painting says. The layout keeps room for it. */
export const lengthsOf = (work: FactSource & Pick<WorkFile, 'note'>): Lengths => {
  const { what, origin, matter } = factsOf(work);
  const source = standInSentence(work);
  const whose = source ? plain(source).length : 0;
  return {
    title: work.title.length,
    facts: [[...what, origin].join(' ').length, matter.join(' ').length],
    note: work.note?.length ?? 0,
    whose,
    brief: whose + (source?.brief.length ?? 0),
  };
};

/** For whoever cannot see it. The people in the rest of a painting have no place in the words about a detail. */
export const altText = ({ title, description }: FactSource): string =>
  filled(description) ? [titled(title), ...sentences(description)].join(' ') : title;

/**
 * What a screen reader says when a painting comes to the front: as much as the page shows of it, from the deck or
 * opened. That one is not hers comes right after the title.
 */
export const spokenText = (work: FactSource, opened: boolean): string => {
  const source = standInSentence(work, opened);
  const seen = sentences(source ? plain(source) : undefined, work.description);
  return [titled(work.title), ...seen, opened ? factsLine(work) : factsOf(work).origin].join(' ');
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
