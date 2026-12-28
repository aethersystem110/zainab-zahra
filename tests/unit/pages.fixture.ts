import type { Manifest, Site, Work } from '../../src/core/types.ts';

/** Three made-up works: a stand-in, a detail of a stand-in, and a painting of her own. */

const files = (slug: string): Work['files'] => ({
  card: `art/${slug}/card.webp`,
  small: `art/${slug}/small.webp`,
  letters: `art/${slug}/letters.webp`,
  full: `art/${slug}/full.webp`,
  og: `art/${slug}/og.jpg`,
});

const letters: Work['letters'] = {
  zoom: 6,
  left: { u: 0.5, v: 0.5, w: 0.2, h: 0.15 },
  right: { u: 0.5, v: 0.5, w: 0.2, h: 0.15 },
};

export const standIn: Work = {
  slug: 'tiger-hunt',
  title: 'Tiger hunt of Ram Singh II',
  kind: 'miniature',
  date: 'about 1830 to 1840',
  place: 'Kota, India',
  medium: 'opaque watercolour, ink and gold on paper',
  size: { width: 310, height: 254 },
  standIn: {
    museum: 'Cleveland Museum of Art',
    accession: '1991.168',
    url: 'https://clevelandart.org/art/1991.168',
    licence: 'CC0',
  },
  colours: { page: '#8f8db4', paint: '#6f6ba6', name: '#e0a04a', ink: '#15131f' },
  pigments: [{ name: 'Lilac', hex: '#8f8db4' }],
  aspect: 254 / 310,
  files: files('tiger-hunt'),
  cardPixels: [1200, 983],
  smallPixels: [600, 900],
  fullPixels: [3400, 2786],
  letters,
  seed: 'AAAA',
};

export const detail: Work = {
  ...standIn,
  slug: 'dark-water',
  title: 'Dark water',
  detailOf: 'Royal women celebrating Diwali',
  kind: 'abstract',
  date: 'about 1760',
  place: undefined,
  size: { width: 41.3, height: 8.46 },
  medium: undefined,
  standIn: {
    museum: 'The Metropolitan Museum of Art',
    accession: '30.95.174.14',
    url: 'https://www.metmuseum.org/art/collection/search/451286',
    licence: 'CC0',
  },
  colours: { page: '#33211b', paint: '#7a4a34', name: '#d9a043', ink: '#f3e2c2' },
  aspect: 1.5,
  files: files('dark-water'),
  cardPixels: [800, 1200],
  smallPixels: [600, 900],
  fullPixels: [2000, 3000],
};

export const hers: Work = {
  slug: 'night-garden',
  title: 'Night garden & "moths" <2>',
  kind: 'miniature',
  date: '2026',
  place: 'Lahore',
  medium: 'Gouache on wasli.',
  size: { width: 120, height: 180 },
  note: 'I painted this from memory.',
  colours: { page: '#7cbdb6', paint: '#3f918a', name: '#c98f4e', ink: '#15302e' },
  pigments: [],
  aspect: 1.5,
  files: files('night-garden'),
  cardPixels: [800, 1200],
  smallPixels: [600, 900],
  fullPixels: [2000, 3000],
  letters,
  seed: 'AAAA',
};

export const site: Site = {
  url: 'https://example.github.io/zainab-zahra/',
  name: 'Zainab Zahra',
  nameUrdu: 'زینب زہرا',
  description: 'Zainab Zahra paints Mughal miniatures and abstracts.',
  listed: false,
  contact: { email: null, instagram: null },
  about: ['Zainab Zahra paints.', 'A second paragraph with <b>signs</b>.'],
  order: ['tiger-hunt', 'dark-water', 'night-garden'],
};

export const manifest: Manifest = { works: [standIn, detail, hers] };
