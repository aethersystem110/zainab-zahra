/** Building blocks for checking JSON written by hand. A check answers in plain sentences, or not at all. */
import { isHex } from './colour.ts';

export type Check = (value: unknown, name: string) => readonly string[];

/** One check for every field of T: a field added to the contract does not compile until it is checked here. */
export type FieldChecks<T> = { readonly [Field in keyof Required<T>]: Check };

export type OptionalField<T> = { [Field in keyof T]-?: undefined extends T[Field] ? Field : never }[keyof T];

/** Names of nested fields are joined with spaces, list items are counted from 1: "pigments 2 hex". */
const inside = (name: string, part: string | number): string => (name === '' ? String(part) : `${name} ${part}`);

const quote = (value: unknown): string => {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
};

const must = (name: string, wish: string, value: unknown): readonly string[] => [
  `"${name}" must be ${wish}, not ${quote(value)}.`,
];

export const text: Check = (value, name) => {
  if (typeof value !== 'string') return must(name, 'text in quotes', value);
  return value.trim() === '' ? [`"${name}" is empty.`] : [];
};

export const yesOrNo: Check = (value, name) => (typeof value === 'boolean' ? [] : must(name, 'true or false', value));

export const colour: Check = (value, name) => (isHex(value) ? [] : must(name, 'a colour such as "#1b2a1c"', value));

export const numberFrom =
  (low: number, high: number): Check =>
  (value, name) =>
    typeof value === 'number' && value >= low && value <= high
      ? []
      : must(name, `a number from ${low} to ${high}`, value);

export const oneOf =
  (...allowed: readonly string[]): Check =>
  (value, name) =>
    typeof value === 'string' && allowed.includes(value) ? [] : must(name, allowed.map(quote).join(' or '), value);

export const matching =
  (pattern: RegExp, wish: string): Check =>
  (value, name) =>
    typeof value === 'string' && pattern.test(value) ? [] : must(name, wish, value);

export const orNull =
  (check: Check): Check =>
  (value, name) =>
    value === null ? [] : check(value, name);

/** A browser forgives "https:/example.org", the apps that fetch a shared link do not. */
const isWebAddress = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('https://') && URL.canParse(value);

export const webAddress: Check = (value, name) =>
  isWebAddress(value) ? [] : must(name, 'a web address that starts with https://', value);

/** An address that others are put behind. */
export const folderAddress: Check = (value, name) =>
  isWebAddress(value) && /^[^\s?#]+\/$/.test(value)
    ? []
    : must(name, 'a web address that starts with https:// and ends with a slash', value);

export const listOf =
  (check: Check, least: number, most: number): Check =>
  (value, name) => {
    if (!Array.isArray(value)) return must(name, 'a list in square brackets', value);
    const size = least === most ? `${least}` : `${least} to ${most}`;
    const count = value.length < least || value.length > most
      ? [`"${name}" needs ${size} entries and has ${value.length}.`]
      : [];
    return [...count, ...value.flatMap((item: unknown, i) => check(item, inside(name, i + 1)))];
  };

/** Asks both, so that no problem hides another. The second one keeps quiet about parts that the first one refuses. */
export const both =
  (shape: Check, sense: Check): Check =>
  (value, name) => [...shape(value, name), ...sense(value, name)];

export const record =
  <T extends object>(fields: FieldChecks<T>, optional: readonly OptionalField<T>[] = []): Check =>
  (value, name) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      return must(name === '' ? 'the whole file' : name, 'a group of fields in curly brackets', value);
    const known = Object.entries<Check>(fields);
    const mayMiss: readonly PropertyKey[] = optional;
    const given = new Map<string, unknown>(Object.entries(value));
    const problems = known.flatMap(([field, check]) => {
      if (given.has(field)) return check(given.get(field), inside(name, field));
      return mayMiss.includes(field) ? [] : [`"${inside(name, field)}" is missing.`];
    });
    const names = known.map(([field]) => field);
    const strangers = [...given.keys()].filter((field) => !names.includes(field));
    return [
      ...problems,
      ...strangers.map((field) => `"${inside(name, field)}" is not a field this file knows. Known here: ${names.join(', ')}.`),
    ];
  };
