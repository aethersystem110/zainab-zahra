import { describe, expect, it } from 'vitest';
import { altText, contactLinks, factsLine, factsOf, plain, spokenText, standInSentence, titleOf } from '../../plugins/facts.ts';
import { detail, hers, standIn } from './pages.fixture.ts';

describe('factsOf', () => {
  it('names the whole painting first when only a part is shown', () => {
    expect(factsOf(detail).what).toEqual(['Detail of Royal women celebrating Diwali.']);
  });

  it('does not repeat the title when the painting is only cut at its sides', () => {
    expect(factsOf({ ...standIn, detailOf: standIn.title }).what).toEqual(['Detail.']);
  });

  it('names the painter as the museum does', () => {
    const work = { ...detail, standIn: { ...detail.standIn!, painter: 'Attributed to Bishandas' } };
    expect(factsOf(work).what).toEqual(['Detail of Royal women celebrating Diwali.', 'Attributed to Bishandas.']);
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

describe('factsLine', () => {
  it('says where, when, how large and with what', () => {
    expect(factsLine(standIn)).toBe(
      'Kota, India, about 1830 to 1840. 310 by 254 mm. Opaque watercolour, ink and gold on paper.',
    );
  });

  it('leaves out what is not known and still starts every sentence with a capital', () => {
    expect(factsLine(detail)).toBe('Detail of Royal women celebrating Diwali. About 1760. 41 by 8.5 mm.');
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

describe('standInSentence', () => {
  const whole = (work: Parameters<typeof standInSentence>[0]): string | null => {
    const s = standInSentence(work);
    return s && plain(s);
  };

  it('names the museum and the number, and links to the museum', () => {
    expect(whole(standIn)).toBe('A stand-in from the Cleveland Museum of Art, 1991.168.');
    expect(standInSentence(standIn)?.url).toBe('https://clevelandart.org/art/1991.168');
  });

  it('does not write the article twice', () => {
    expect(whole(detail)).toBe('A stand-in from the Metropolitan Museum of Art, 30.95.174.14.');
  });

  it('leaves out the number for someone who has not come closer', () => {
    expect(plain(standInSentence(standIn, false)!)).toBe('A stand-in from the Cleveland Museum of Art.');
  });

  it('is absent for her own paintings', () => {
    expect(standInSentence(hers)).toBeNull();
  });
});

describe('titleOf', () => {
  it('names her as the painter only of her own works', () => {
    expect(titleOf(hers, 'Zainab Zahra')).toBe(`${hers.title} by Zainab Zahra`);
    expect(titleOf(standIn, 'Zainab Zahra')).toBe(`${standIn.title}, a stand-in on Zainab Zahra’s site`);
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
      'Tiger hunt of Ram Singh II. A stand-in from the Cleveland Museum of Art. Kota, India, about 1830 to 1840.',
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
