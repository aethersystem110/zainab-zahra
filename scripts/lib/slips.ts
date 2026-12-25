/** The usual slips in a JSON file that somebody types by hand, each with a word on what to do about it. */

interface Slip {
  readonly at: number;
  readonly said: string;
}

/** A text in quotes, or what there is of it before the line ends. */
const TEXT = /"(?:[^"\\\n]|\\.)*("?)/g;

/** The file with every text as a row of quotes, or of ~ when it has no end. So nothing in a text is taken for a slip. */
const bareOf = (json: string): string =>
  json.replace(TEXT, (text: string, end: string) => (end ? '"' : '~').repeat(text.length));

const lineAt = (json: string, at: number): number => json.slice(0, at).split('\n').length;

/** The last bracket that is still open. */
const openIn = (bare: string): string | undefined =>
  [...bare].reduce((open, c) => ('{['.includes(c) ? open + c : '}]'.includes(c) ? open.slice(0, -1) : open), '').at(-1);

/** Two things in a row with nothing between them. */
function unjoined(json: string, bare: string): readonly Slip[] {
  const match = /([{,]\s*)?("+|[\w}\]]+)\s+("+|[{[])/.exec(bare);
  if (!match) return [];
  const [all, before = '', one = '', other = ''] = match;
  const [at, next] = [match.index + before.length, match.index + all.length - other.length];
  const isName = before !== '' && one.startsWith('"') && openIn(bare.slice(0, at)) === '{';
  const said = isName
    ? `A colon is missing after ${json.slice(at, at + one.length)} in line ${lineAt(json, at)}.`
    : `A comma is missing before ${json.slice(next, next + other.length)} in line ${lineAt(json, next)}.`;
  return [{ at, said }];
}

function slipsIn(json: string, bare: string): readonly Slip[] {
  const first = (pattern: RegExp, say: (found: string, line: number) => string): readonly Slip[] => {
    const match = pattern.exec(bare);
    return match ? [{ at: match.index, said: say(match[1] ?? '', lineAt(json, match.index)) }] : [];
  };
  return [
    ...first(/(['‘’“”„‟«»])/, (quote, line) => `Line ${line} has the quote ${quote} where only " works.`),
    ...first(/~/, (_, line) =>
      `The text that starts in line ${line} has no " at its end. A text cannot go on in the next line.`),
    ...first(/,(?=\s*([}\]]|$))/, (end, line) =>
      `Take away the comma in line ${line}, ${end ? `because only ${end} follows` : 'because nothing follows'}.`),
    ...first(/(?<![\w.])(?!(?:true|false|null)\b)([\p{L}_][^,:}\]\n"]*)/u, (words, line) =>
      `Line ${line} has words without quotes: ${words.trim()}.`),
    ...unjoined(json, bare),
  ];
}

/** What to do about the first slip in a file that is not valid JSON, or null when it is none of the usual ones. */
export function slipIn(json: string): string | null {
  if (json.startsWith('{\\rtf')) return 'This is a formatted text. Save it as plain text, in TextEdit with Format, Make Plain Text.';
  if (json.trim() === '') return 'The file is empty.';
  const bare = bareOf(json);
  const [slip] = slipsIn(json, bare).toSorted((one, two) => one.at - two.at);
  if (slip) return slip.said;
  const open = openIn(bare);
  return open ? `The closing ${open === '{' ? '}' : ']'} is missing at the end.` : null;
}
