// Runs one Ghostscript job off the page. The page can terminate this worker at any time (Cancel, or a time limit).
import { type GsJob, runGhostscript } from './gs-core';

// The Ghostscript build picks "web" or "worker" from `window` or `importScripts`, and a module worker has neither.
(self as unknown as { window?: unknown }).window ??= self;

self.onmessage = async ({ data }: MessageEvent<GsJob>) => {
  try {
    const result = await runGhostscript(data);
    const transfer = result.files.map((f) => f.bytes.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ ok: true, result }, transfer);
  }
  catch (error) {
    (self as unknown as Worker).postMessage({ ok: false, error: String(error) });
  }
};
