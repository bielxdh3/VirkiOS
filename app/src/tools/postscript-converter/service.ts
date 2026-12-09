// PostScript and EPS to PDF or PNG pictures with Ghostscript compiled to WebAssembly (ghostscript-wasm-esm, the engine
// the PDF compressor already uses). Runs with -dSAFER, in Ghostscript's own in-memory file system.
import createGSModule from 'ghostscript-wasm-esm';
import { zipSync } from 'fflate';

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
  /** Receives Ghostscript's own messages. */
  log?: (line: string) => void;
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

export async function convertPostscript(file: File, options: ConvertPostscriptOptions): Promise<File> {
  const { output, wasm, log } = options;
  const isEps = /\.eps[fi]?$/i.test(file.name);
  const input = isEps ? 'in.eps' : 'in.ps';
  const base = file.name.replace(/\.[^.]+$/, '');
  const module = await createGSModule({
    locateFile: (name: string) => (name.endsWith('.wasm') ? wasm : name),
    print: (text: string) => log?.(text),
    printErr: (text: string) => log?.(text),
  } as Parameters<typeof createGSModule>[0]);
  module.FS.writeFile(input, new Uint8Array(await file.arrayBuffer()));
  let code: number;
  try {
    code = module.callMain(ghostscriptArgs(isEps, options, input));
  }
  catch (error) {
    throw new UnreadablePostscriptError(error);
  }
  const written = (module.FS.readdir('/') as string[]).filter((name) => /^out(-\d+\.png|\.pdf)$/.test(name)).sort();
  if (code !== 0 || written.length === 0) {
    throw new UnreadablePostscriptError(new Error(`ghostscript exit code ${code}`));
  }
  const read = (name: string) => module.FS.readFile(name) as Uint8Array;
  if (output === 'pdf') {
    return new File([read('out.pdf') as BlobPart], `${base}.pdf`, { type: 'application/pdf' });
  }
  if (written.length === 1) {
    return new File([read(written[0]) as BlobPart], `${base}.png`, { type: 'image/png' });
  }
  const zip = Object.fromEntries(written.map((name, i) => [`${base}-${String(i + 1).padStart(String(written.length).length, '0')}.png`, read(name)]));
  return new File([zipSync(zip) as BlobPart], `${base}-pages.zip`, { type: 'application/zip' });
}
