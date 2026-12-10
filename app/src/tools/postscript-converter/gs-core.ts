// The part that really runs Ghostscript. It is used inside a Web Worker (gs.worker.ts) so a PostScript file that never
// ends cannot freeze the page, and directly where there are no workers (the tests).
import createGSModule from 'ghostscript-wasm-esm';

export interface GsJob {
  /** Where the engine (gs.wasm) is served from, as an absolute address. */
  wasm: string;
  args: string[];
  inputName: string;
  input: Uint8Array;
}

export interface GsResult {
  code: number;
  files: { name: string; bytes: Uint8Array }[];
}

const OUTPUT_FILE = /^out(-\d+\.png|\.pdf)$/;

export async function runGhostscript(job: GsJob, log?: (line: string) => void): Promise<GsResult> {
  const module = await createGSModule({
    locateFile: (name: string) => (name.endsWith('.wasm') ? job.wasm : name),
    print: (text: string) => log?.(text),
    printErr: (text: string) => log?.(text),
  } as Parameters<typeof createGSModule>[0]);
  module.FS.writeFile(job.inputName, job.input);
  const code = module.callMain(job.args);
  const names = (module.FS.readdir('/') as string[]).filter((name) => OUTPUT_FILE.test(name));
  return { code, files: names.map((name) => ({ name, bytes: module.FS.readFile(name) as Uint8Array })) };
}
