/** How the build talks about what is wrong. */
import { relative } from 'node:path';

export interface Problem {
  readonly level: 'error' | 'warning';
  /** Path as a person would look for it. */
  readonly file: string;
  readonly text: string;
}

/** Paths inside the current folder are shown short. */
function shortPath(path: string): string {
  const short = relative(process.cwd(), path);
  return short.startsWith('..') ? path : short;
}

export const about = (level: Problem['level'], path: string, ...texts: readonly string[]): readonly Problem[] =>
  texts.map((text) => ({ level, file: shortPath(path), text }));

export const isError = ({ level }: Problem): boolean => level === 'error';

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const codeOf = (error: unknown): unknown => (error instanceof Error && 'code' in error ? error.code : null);

/** True when a file or folder is simply not there, as opposed to one that cannot be read. */
export const isMissing = (error: unknown): boolean => ['ENOENT', 'ENOTDIR'].includes(String(codeOf(error)));

/** Why a file cannot be read, in plain words where the system has a code. */
export function whyUnreadable(error: unknown): string {
  const code = codeOf(error);
  if (isMissing(error)) return 'The file is missing.';
  if (code === 'EISDIR') return 'This is a folder, but a file is needed here.';
  if (code === 'EACCES' || code === 'EPERM') return 'There is no permission to read this file.';
  return `This file cannot be read. ${messageOf(error)}.`;
}
