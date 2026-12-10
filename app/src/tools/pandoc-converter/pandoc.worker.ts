// The Worker that holds the compiled pandoc, so a conversion never freezes the page and a second one skips the compile.
import { loadEngine } from '@/virki/kit/engines';
import { runPandocModule } from './pandoc-wasi';
import type { PandocRun } from './pandoc-wasi';

export interface WorkerRequest {
  id: number;
  args: string[];
  input: { name: string; bytes: Uint8Array };
  outputName: string;
}

export type WorkerReply = { id: number; ok: true; run: PandocRun } | { id: number; ok: false; error: string };

let compiled: Promise<WebAssembly.Module> | undefined;

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    compiled ??= loadEngine('pandoc').then((bytes) => WebAssembly.compile(bytes as BufferSource));
    const run = await runPandocModule(await compiled, data.args, data.input, data.outputName);
    const reply: WorkerReply = { id: data.id, ok: true, run };
    (self as unknown as Worker).postMessage(reply, run.output ? [run.output.buffer] : []);
  }
  catch (error) {
    // A failed compile must not be remembered: the next try loads again.
    compiled = undefined;
    const reply: WorkerReply = { id: data.id, ok: false, error: error instanceof Error ? error.message : String(error) };
    (self as unknown as Worker).postMessage(reply);
  }
};
