import { OUTPUT_FORMATS } from './formats';
import type { OutputFormat } from './formats';

export interface PandocJob {
  from: string;
  to: string;
  standalone: boolean;
  /** Long lines stay on one line (what most editors want) instead of breaking at 72 characters. */
  noWrap: boolean;
  inputName: string;
  outputName: string;
}

export const outputFormat = (id: string): OutputFormat | undefined => OUTPUT_FORMATS.find((f) => f.id === id);

/** The command line: the files are in the engine's own folder, and pandoc writes the result to `outputName`. */
export function pandocArgs(job: PandocJob): string[] {
  const format = outputFormat(job.to);
  return [
    '--from', job.from,
    '--to', job.to,
    ...(job.standalone && !format?.alwaysStandalone ? ['--standalone'] : []),
    ...(job.noWrap && !format?.binary ? ['--wrap=none'] : []),
    '--output', job.outputName,
    job.inputName,
  ];
}
