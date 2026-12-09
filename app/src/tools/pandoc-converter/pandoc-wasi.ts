// Runs the official pandoc.wasm (https://github.com/jgm/pandoc/releases, a WASI command) over in-memory files.
// The WASI side is @bjorn3/browser_wasi_shim (MIT or Apache-2.0).
import { ConsoleStdout, File as WasiFile, OpenFile, PreopenDirectory, WASI } from '@bjorn3/browser_wasi_shim';

export interface PandocRun {
  /** pandoc's exit code (0 = it worked). */
  code: number;
  stderr: string;
  /** The bytes pandoc wrote to the output file, when it wrote one. */
  output: Uint8Array | null;
}

/** One pandoc command. The module is compiled once by the caller and instantiated again for every command. */
export async function runPandocModule(module: WebAssembly.Module, args: string[], input: { name: string; bytes: Uint8Array }, outputName: string): Promise<PandocRun> {
  const stderr: string[] = [];
  const files = new Map<string, WasiFile>([[input.name, new WasiFile(input.bytes)]]);
  const root = new PreopenDirectory('/', files);
  const wasi = new WASI(['pandoc', ...args], [], [
    new OpenFile(new WasiFile(new Uint8Array())),
    ConsoleStdout.lineBuffered(() => {}),
    ConsoleStdout.lineBuffered((line) => stderr.push(line)),
    root,
    // Without `debug: false` the shim writes every system call to the console.
  ], { debug: false });
  const instance = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: wasi.wasiImport });
  const code = wasi.start(instance as unknown as { exports: { memory: WebAssembly.Memory; _start: () => unknown } });
  const out = root.dir.contents.get(outputName);
  return { code, stderr: stderr.join('\n'), output: out instanceof WasiFile ? out.data : null };
}
