import { pandocArgs, outputFormat } from './args';
import { detectInputFormat } from './formats';
import type { PandocRunner } from './runner';

export { PandocError, UnknownFormatError };
export interface PandocOptions {
  /** `auto` takes it from the file's extension. */
  from: string;
  to: string;
  standalone: boolean;
  noWrap: boolean;
}

/** pandoc ran and refused the file or the formats; `details` is what it printed. */
class PandocError extends Error {
  name = 'PandocError';
}

/** The input format is not known: `auto` and an extension pandoc has no format for. */
class UnknownFormatError extends Error {
  name = 'UnknownFormatError';
}

const safeExtension = (name: string) => (/\.[a-z0-9]{1,8}$/i.exec(name)?.[0] ?? '').toLowerCase();

export async function convertWithPandoc(file: File, options: PandocOptions, run: PandocRunner, signal?: AbortSignal): Promise<File> {
  const from = options.from === 'auto' ? detectInputFormat(file.name) : options.from;
  const format = outputFormat(options.to);
  if (!from || !format) {
    throw new UnknownFormatError(file.name);
  }
  // Plain names in the engine's folder: the user's file name may hold characters a command line must not see.
  const inputName = `input${safeExtension(file.name)}`;
  const outputName = `output${format.extension}`;
  const args = pandocArgs({ from, to: options.to, standalone: options.standalone, noWrap: options.noWrap, inputName, outputName });
  const result = await run({ args, input: { name: inputName, bytes: new Uint8Array(await file.arrayBuffer()) }, outputName }, signal);
  if (result.code !== 0 || !result.output) {
    throw new PandocError(result.stderr || `pandoc exit code ${result.code}`);
  }
  const name = `${file.name.replace(/\.[^.]+$/, '')}${format.extension}`;
  return new File([new Uint8Array(result.output)], name, { type: format.mime });
}
