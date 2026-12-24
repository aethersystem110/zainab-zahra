import { describe, expect, it } from 'vitest';
import { el, escapeHtml } from '../../plugins/html.ts';

describe('escapeHtml', () => {
  it('makes every sign that means something in HTML harmless', () => {
    expect(escapeHtml('<b title="a">&amp;</b>')).toBe('&lt;b title=&quot;a&quot;&gt;&amp;amp;&lt;/b&gt;');
  });

  it('leaves other writing alone, apostrophes and Urdu too', () => {
    expect(escapeHtml("Zainab's زینب زہرا, 1991.168")).toBe("Zainab's زینب زہرا, 1991.168");
  });
});

describe('el', () => {
  it('escapes attribute values', () => {
    expect(el('img', { alt: 'a "quoted" <title>' })).toBe('<img alt="a &quot;quoted&quot; &lt;title&gt;">');
  });

  it('leaves out what is null, undefined or false, and writes true as a bare name', () => {
    expect(el('link', { crossorigin: true, media: null, type: undefined, disabled: false, width: 0 })).toBe(
      '<link crossorigin width="0">',
    );
  });

  it('closes an element only when it has content', () => {
    expect(el('p', {}, '')).toBe('<p></p>');
    expect(el('p', { class: 'facts' }, '2026.')).toBe('<p class="facts">2026.</p>');
  });
});
