// PostScript and EPS to PDF or PNG pictures with Ghostscript compiled to WebAssembly (ghostscript-wasm-esm, the engine
// the PDF compressor already uses). Runs with -dSAFER, in Ghostscript's own in-memory file system.
import { zipSync } from 'fflate';
import { type GsJob, type GsResult, runGhostscript } from './gs-core';
import { runInWorker } from './worker-client';

export type PostscriptOutput = 'pdf' | 'png';

export class UnreadablePostscriptError extends Error {
  constructor(cause: unknown) {
    super('unreadable postscript', { cause });
    this.name = 'UnreadablePostscriptError';
  }
}

export interface ConvertPostscriptOptions {
  output: PostscriptOutput;
  /** Resolution for PNG pages. */
  dpi?: number;
  /** Where the engine (gs.wasm) is served from. */
  wasm: string;
  /** Cancel stops Ghostscript for real: the worker it runs in is terminated. */
  signal?: AbortSignal;
  /** How the job is run; by default in a Web Worker (or, where there are none, right here). */
  run?: (job: GsJob) => Promise<GsResult>;
}

/** The command line, without file names. EPS is cropped to its bounding box so a small logo does not sit on a full page. */
export function ghostscriptArgs(isEps: boolean, { output, dpi = 150 }: Pick<ConvertPostscriptOptions, 'output' | 'dpi'>, input: string): string[] {
  return [
    '-dNOPAUSE',
    '-dBATCH',
    '-dSAFER',
    '-dQUIET',
    ...(isEps ? ['-dEPSCrop'] : []),
    ...(output === 'pdf' ? ['-sDEVICE=pdfwrite'] : ['-sDEVICE=png16m', `-r${Math.round(dpi)}`, '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4']),
    output === 'pdf' ? '-sOutputFile=out.pdf' : '-sOutputFile=out-%03d.png',
    input,
  ];
}

const PAGE_FILE = /^out(-(\d+)\.png|\.pdf)$/;

/** The output files in page order: by their number, not as text (page 1000 must come after page 101). */
export function orderedPages(names: string[]): string[] {
  return names
    .filter((name) => PAGE_FILE.test(name))
    .sort((a, b) => Number(PAGE_FILE.exec(a)![2] ?? 0) - Number(PAGE_FILE.exec(b)![2] ?? 0));
}

const absolute = (url: string) => new URL(url, globalThis.location?.href ?? 'http://localhost/').href;

export async function convertPostscript(file: File, options: ConvertPostscriptOptions): Promise<File> {
  const { output, wasm, signal } = options;
  const isEps = /\.eps[fi]?$/i.test(file.name);
  const inputName = isEps ? 'in.eps' : 'in.ps';
  const base = file.name.replace(/\.[^.]+$/, '');
  const job: GsJob = { wasm: absolute(wasm), args: ghostscriptArgs(isEps, options, inputName), inputName, input: new Uint8Array(await file.arrayBuffer()) };
  const run = options.run ?? ((j: GsJob) => (typeof Worker === 'undefined'
    ? runGhostscript(j)
    : runInWorker(() => new Worker(new URL('./gs.worker.ts', import.meta.url), { type: 'module' }), j, { signal })));
  let result: GsResult;
  try {
    result = await run(job);
  }
  catch (error) {
    if (signal?.aborted || (error as Error)?.name === 'AbortError' || (error as Error)?.name === 'TimeoutError') {
      throw error;
    }
    throw new UnreadablePostscriptError(error);
  }
  const names = orderedPages(result.files.map((f) => f.name));
  if (result.code !== 0 || names.length === 0) {
    throw new UnreadablePostscriptError(new Error(`ghostscript exit code ${result.code}`));
  }
  const read = (name: string) => result.files.find((f) => f.name === name)!.bytes;
  if (output === 'pdf') {
    return new File([read('out.pdf') as BlobPart], `${base}.pdf`, { type: 'application/pdf' });
  }
  if (names.length === 1) {
    return new File([read(names[0]) as BlobPart], `${base}.png`, { type: 'image/png' });
  }
  const zip = Object.fromEntries(names.map((name, i) => [`${base}-${String(i + 1).padStart(String(names.length).length, '0')}.png`, read(name)]));
  return new File([zipSync(zip) as BlobPart], `${base}-pages.zip`, { type: 'application/zip' });
}
