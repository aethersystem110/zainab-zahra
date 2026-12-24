/** Turns content/ into the pictures and the manifest that the browser loads. */
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildArt } from './lib/build.ts';
import type { BuildReport } from './lib/build.ts';
import { isError, messageOf } from './lib/problems.ts';
import type { Problem } from './lib/problems.ts';

const PROJECT = join(import.meta.dirname, '..');
const HELP = `node scripts/build-art.ts [--content folder] [--out folder] [--force]

  --content  holds site.json and works/. Default: content
  --out      gets public/art, src/generated/manifest.json and .cache/art.json. Default: the project
  --force    makes every picture again, also the ones whose painting did not change`;

function readOptions() {
  try {
    return parseArgs({
      options: {
        content: { type: 'string', default: join(PROJECT, 'content') },
        out: { type: 'string', default: PROJECT },
        force: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    }).values;
  } catch (error) {
    console.error(`${messageOf(error)}\n\n${HELP}`);
    process.exitCode = 1;
    return null;
  }
}

/** Every file once, with all there is to say about it below. */
function byFile(problems: readonly Problem[]): string {
  const files = [...new Set(problems.map(({ file }) => file))];
  const textsOf = (name: string): readonly string[] =>
    problems.filter(({ file }) => file === name).map(({ text }) => `    ${text.replaceAll('\n', '\n    ')}`);
  return files.flatMap((file) => [`  ${file}`, ...textsOf(file)]).join('\n');
}

function printProblems({ problems }: BuildReport): void {
  const errors = problems.filter(isError);
  const warnings = problems.filter((problem) => !isError(problem));
  if (warnings.length > 0) console.warn(`Worth a look:\n${byFile(warnings)}\n`);
  if (errors.length > 0) console.error(`No pictures were written. Please fix:\n${byFile(errors)}\n`);
}

function printSummary({ made, kept, removed, chosen }: BuildReport, seconds: number): void {
  const names = made.length > 0 && kept.length > 0 ? ` (${made.join(', ')})` : '';
  const all = made.length + kept.length;
  const works = all === 1 ? '1 work' : `${all} works`;
  console.log(`${works}: ${made.length} made${names}, ${kept.length} unchanged, ${seconds.toFixed(1)} s.`);
  if (removed.length > 0) console.log(`Removed the pictures of works that are gone: ${removed.join(', ')}.`);
  if (chosen.length > 0)
    console.log(`Colours and letters chosen from the painting: ${chosen.join(', ')}. To see others: node scripts/suggest.ts ${chosen[0]}`);
}

/** A full disk or a locked folder needs one line. Anything else is a fault in this script, so its trace is shown. */
function printStop(error: unknown): void {
  const isFromSystem = error instanceof Error && 'syscall' in error;
  console.error('The build stopped before it was done. Run it again when this is solved:\n ', isFromSystem ? error.message : error);
  process.exitCode = 1;
}

async function run(content: string, out: string, force: boolean): Promise<void> {
  const started = performance.now();
  const report = await buildArt({ content: resolve(content), out: resolve(out), assets: join(PROJECT, 'assets'), force });
  printProblems(report);
  if (report.ok) printSummary(report, (performance.now() - started) / 1000);
  else process.exitCode = 1;
}

const options = readOptions();
if (options?.help) console.log(HELP);
else if (options) await run(options.content, options.out, options.force).catch(printStop);
