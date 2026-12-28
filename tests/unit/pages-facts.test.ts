import { describe, expect, it } from 'vitest';
import {
  aboutText, altText, asLabel, contactLinks, factsLine, factsOf, lengthsOf, plain, spokenText, standInSentence, titleOf, together,
} from '../../plugins/facts.ts';
import { detail, hers, site, standIn } from './pages.fixture.ts';

describe('factsOf', () => {
  it('says first that only a part is shown, how large that is, and which painting it belongs to', () => {
    expect(factsOf(detail).what).toEqual(['Detail, 41 by 8.5 mm, of Royal women celebrating Diwali.']);
    expect(factsOf({ ...detail, size: undefined }).what).toEqual(['Detail of Royal women celebrating Diwali.']);
  });

  it('does not give the size of a part as the size of the painting', () => {
    expect(factsOf({ ...detail, medium: 'Gold on paper' }).matter).toEqual(['Gold on paper.']);
  });

  it('does not repeat the title when the painting is only cut at its sides', () => {
    expect(factsOf({ ...standIn, detailOf: standIn.title }).what).toEqual(['Detail, 310 by 254 mm.']);
  });

  it('names the painter as the museum does', () => {
    const work = { ...detail, standIn: { ...detail.standIn!, painter: 'Attributed to Bishandas' } };
    expect(factsOf(work).what).toEqual(['Detail, 41 by 8.5 mm, of Royal women celebrating Diwali.', 'Attributed to Bishandas.']);
    expect(factsLine(work)).toContain('Diwali. Attributed to Bishandas. About 1760.');
  });

  it('keeps place and date apart from size and material', () => {
    expect(factsOf(standIn)).toEqual({
      what: [],
      origin: 'Kota, India, about 1830 to 1840.',
      matter: ['310 by 254 mm.', 'Opaque watercolour, ink and gold on paper.'],
    });
  });
});

describe('a painting that is described in her own words', () => {
  const hersToo = { title: 'retrograde', date: '2026', medium: 'gouache and watercolour on wasli', dimensions: '8.5” x 6.5”', size: { width: 165, height: 216 } };

  it('gives size and material as she wrote them, and no millimetres', () => {
    expect(factsOf(hersToo)).toEqual({ what: [], origin: '2026.', matter: ['8.5” x 6.5”, gouache and watercolour on wasli.'] });
    expect(factsLine(hersToo)).toBe('2026. 8.5” x 6.5”, gouache and watercolour on wasli.');
    expect(factsOf({ ...hersToo, medium: undefined }).matter).toEqual(['8.5” x 6.5”.']);
  });

  it('keeps its title as she writes it wherever it stands', () => {
    expect(titleOf(hersToo, 'Zainab Zahra')).toBe('retrograde by Zainab Zahra');
    expect(altText({ ...hersToo, description: 'Pale beams meet at a post.' })).toBe('retrograde. Pale beams meet at a post.');
    expect(spokenText(hersToo, false)).toBe('retrograde. 2026.');
    expect(altText({ ...hersToo, title: '4pm', description: 'Light falls.' })).toMatch(/^4pm\. /);
  });

  it('is a label without a full stop, and only the last one goes', () => {
    expect(asLabel(factsOf(hersToo).matter)).toBe('8.5” x 6.5”, gouache and watercolour on wasli');
    expect(asLabel(factsOf(hers).matter)).toBe('120 by 180 mm. Gouache on wasli');
    expect(asLabel([])).toBe('');
  });

  it('has a size that does not break at the end of a line', () => {
    expect(together('14.9” x 10.5”, gouache on wasli')).toBe('14.9”\u00a0x\u00a010.5”, gouache on wasli');
  });
});

describe('factsLine', () => {
  it('says where, when, how large and with what', () => {
    expect(factsLine(standIn)).toBe(
      'Kota, India, about 1830 to 1840. 310 by 254 mm. Opaque watercolour, ink and gold on paper.',
    );
  });

  it('leaves out what is not known and still starts every sentence with a capital', () => {
    expect(factsLine(detail)).toBe('Detail, 41 by 8.5 mm, of Royal women celebrating Diwali. About 1760.');
  });

  it('does not double a full stop that is already there', () => {
    expect(factsLine(hers)).toBe('Lahore, 2026. 120 by 180 mm. Gouache on wasli.');
  });

  it('works with nothing but a title and a date', () => {
    expect(factsLine({ title: 'Untitled', date: '2026' })).toBe('2026.');
  });

  it('skips fields that hold only spaces', () => {
    expect(factsLine({ title: 'Untitled', date: '2026', place: ' ', medium: '' })).toBe('2026.');
  });
});

describe('together', () => {
  it('keeps sizes and dates from breaking at the end of a line', () => {
    expect(together('India, about 1600. 63 by 140 mm. Gold.')).toBe('India, about\u00a01600. 63\u00a0by\u00a0140\u00a0mm. Gold.');
    expect(together('2000 by 3000 pixels')).toBe('2000\u00a0by\u00a03000\u00a0pixels');
    expect(together('A story about her')).toBe('A story about her');
  });
});

describe('standInSentence', () => {
  const whole = (...asked: Parameters<typeof standInSentence>): string | null => {
    const s = standInSentence(...asked);
    return s && plain(s);
  };

  it('says that it is not her work, names the museum and the number, and links to the museum', () => {
    expect(whole(standIn)).toBe('Not her work. Cleveland Museum of Art, 1991.168.');
    expect(standInSentence(standIn)?.url).toBe('https://clevelandart.org/art/1991.168');
  });

  it('writes the museum without its article in front of a number', () => {
    expect(whole(detail)).toBe('Not her work. Metropolitan Museum of Art, 30.95.174.14.');
  });

  it('leaves out the number in the deck, but says there when only a part is shown', () => {
    expect(whole(standIn, false)).toBe('Not her work. From the Cleveland Museum of Art.');
    expect(whole(detail, false)).toBe('Not her work. A detail from the Metropolitan Museum of Art.');
  });

  it('has more to say in a low window, which shows no other facts, when only a part is shown', () => {
    expect(standInSentence(detail)?.brief).toBe('A detail from the ');
    expect(standInSentence(standIn)?.brief).toBe('');
    expect(standInSentence(detail, false)?.brief).toBe('');
  });

  it('is absent for her own paintings', () => {
    expect(standInSentence(hers)).toBeNull();
  });
});

describe('lengthsOf', () => {
  it('counts what the caption of an opened painting says', () => {
    expect(lengthsOf(detail)).toEqual({
      title: 'Dark water'.length,
      facts: ['Detail, 41 by 8.5 mm, of Royal women celebrating Diwali. About 1760.'.length, 0],
      note: 0,
      whose: 'Not her work. Metropolitan Museum of Art, 30.95.174.14.'.length,
      brief: 'Not her work. A detail from the Metropolitan Museum of Art, 30.95.174.14.'.length,
    });
    expect(lengthsOf(hers)).toEqual({
      title: hers.title.length,
      facts: ['Lahore, 2026.'.length, '120 by 180 mm. Gouache on wasli.'.length],
      note: 'I painted this from memory.'.length,
      whose: 0,
      brief: 0,
    });
  });
});

describe('titleOf', () => {
  it('names her as the painter only of her own works', () => {
    expect(titleOf(hers, 'Zainab Zahra')).toBe(`${hers.title} by Zainab Zahra`);
    expect(titleOf(standIn, 'Zainab Zahra')).toBe(`${standIn.title}, a museum painting on Zainab Zahra’s site`);
  });
});

describe('altText', () => {
  it('is the title, and never names people who are only in the rest of the painting', () => {
    expect(altText(standIn)).toBe('Tiger hunt of Ram Singh II');
    expect(altText(detail)).toBe('Dark water');
  });

  it('goes on with what can be seen', () => {
    expect(altText({ ...detail, description: 'boats lie on a black lake' })).toBe('Dark water. Boats lie on a black lake.');
    expect(altText({ ...detail, description: ' ' })).toBe('Dark water');
  });
});

describe('spokenText', () => {
  it('says right after the title that a painting is not hers', () => {
    expect(spokenText(standIn, false)).toBe(
      'Tiger hunt of Ram Singh II. Not her work. From the Cleveland Museum of Art. Kota, India, about 1830 to 1840.',
    );
  });

  it('tells what can be seen before the facts, and all of the facts only of an opened painting', () => {
    const work = { ...hers, title: 'Night garden', description: 'Moths sit on white flowers.' };
    expect(spokenText(work, false)).toBe('Night garden. Moths sit on white flowers. Lahore, 2026.');
    expect(spokenText(work, true)).toBe(
      'Night garden. Moths sit on white flowers. Lahore, 2026. 120 by 180 mm. Gouache on wasli.',
    );
    expect(spokenText(standIn, true)).toContain('Museum of Art, 1991.168. Kota');
  });
});

describe('aboutText', () => {
  const told = (...works: Parameters<typeof aboutText>[1]): readonly string[] => aboutText(site, works);

  it('ends with whose the paintings are, while none of them is hers', () => {
    expect(told(standIn, detail)).toEqual([
      ...site.about,
      'None of the paintings shown here is hers yet. They belong to the Cleveland Museum of Art and the Metropolitan Museum of Art, and stay until her own work is photographed.',
    ]);
  });

  it('points at the ones that are not hers when she has added some of her own', () => {
    expect(told(standIn, hers).at(-1)).toBe(
      'The paintings marked “Not her work” belong to the Cleveland Museum of Art, and stay until more of her own work is photographed.',
    );
  });

  it('says nothing about museums when all of them are hers', () => {
    expect(told(hers)).toEqual(site.about);
  });

  it('names every museum once', () => {
    const third = { ...standIn, standIn: { ...standIn.standIn!, museum: 'Walters Art Museum' } };
    expect(told(standIn, standIn, detail, third).at(-1)).toContain(
      'to the Cleveland Museum of Art, the Metropolitan Museum of Art and the Walters Art Museum, and stay',
    );
  });
});

describe('contactLinks', () => {
  it('is empty while nothing is set', () => {
    expect(contactLinks({ email: null, instagram: null })).toEqual([]);
    expect(contactLinks({ email: ' ', instagram: '' })).toEqual([]);
  });

  it('makes an e-mail link', () => {
    expect(contactLinks({ email: 'hello@example.com', instagram: null })).toEqual([
      { label: 'Email', text: 'hello@example.com', url: 'mailto:hello@example.com' },
    ]);
  });

  it.each(['zainab.paints', '@zainab.paints', 'https://www.instagram.com/zainab.paints/?hl=en', 'instagram.com/zainab.paints'])(
    'understands the Instagram account written as %s',
    (instagram) => {
      expect(contactLinks({ email: null, instagram })).toEqual([
        { label: 'Instagram', text: 'zainab.paints', url: 'https://www.instagram.com/zainab.paints/' },
      ]);
    },
  );
});
