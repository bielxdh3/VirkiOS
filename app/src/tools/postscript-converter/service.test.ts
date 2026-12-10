// @vitest-environment jsdom
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GsJob, runGhostscript } from './gs-core';
import { UnreadablePostscriptError, convertPostscript, ghostscriptArgs } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);
const bytes = readFileSync(require.resolve('ghostscript-wasm-esm').replace(/gs\.mjs$/, 'gs.wasm'));
// The engine loads its wasm with fetch; serve the file from disk.
const wasm = 'https://virki.test/gs.wasm';
const serveWasm = async () => new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/wasm' } });

// The Ghostscript build only supports browsers and picks its environment when a module is created, which happens
// synchronously at the start of runGhostscript. It also takes Node's `process` for Node (which it cannot run in), so
// hide `process` for that moment only (jsdom provides `window`).
const nodeProcess = globalThis.process;
const runHidingProcess = (job: GsJob) => {
  vi.stubGlobal('process', undefined);
  try {
    return runGhostscript(job);
  }
  finally {
    vi.stubGlobal('process', nodeProcess);
  }
};
const convert = (file: File, options: Omit<Parameters<typeof convertPostscript>[1], 'run'>) => convertPostscript(file, { ...options, run: runHidingProcess });
beforeEach(() => {
  vi.stubGlobal('fetch', serveWasm);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const PS = '%!PS\n/Helvetica findfont 24 scalefont setfont 50 100 moveto (Hello) show showpage\n';
const PS_TWO_PAGES = '%!PS\n/Helvetica findfont 24 scalefont setfont 50 100 moveto (One) show showpage\n50 100 moveto (Two) show showpage\n';
const EPS = '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 50\n0 0 1 setrgbcolor 0 0 100 50 rectfill\nshowpage\n';

const pngSize = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

describe('ghostscriptArgs', () => {
  it('crops EPS to its bounding box and keeps the run safe', () => {
    expect(ghostscriptArgs(true, { output: 'png', dpi: 72 }, 'in.eps')).toEqual(expect.arrayContaining(['-dSAFER', '-dEPSCrop', '-r72', 'in.eps']));
    expect(ghostscriptArgs(false, { output: 'pdf' }, 'in.ps')).not.toContain('-dEPSCrop');
  });
});

describe('convertPostscript', () => {
  it('turns a PostScript page into a one-page PDF', async () => {
    const out = await convert(new File([PS], 'hello.ps'), { output: 'pdf', wasm });
    expect(out.name).toBe('hello.pdf');
    const pdf = await PDFDocument.load(await out.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
  }, 60000);

  it('draws an EPS as a PNG cropped to its bounding box', async () => {
    const out = await convert(new File([EPS], 'logo.eps'), { output: 'png', dpi: 72, wasm });
    expect(out.name).toBe('logo.png');
    const png = new Uint8Array(await out.arrayBuffer());
    expect(pngSize(png)).toEqual({ width: 100, height: 50 });
  }, 60000);

  it('zips the pictures of a many-page file', async () => {
    const out = await convert(new File([PS_TWO_PAGES], 'two.ps'), { output: 'png', dpi: 72, wasm });
    expect(out.name).toBe('two-pages.zip');
    expect(Object.keys(unzipSync(new Uint8Array(await out.arrayBuffer())))).toEqual(['two-1.png', 'two-2.png']);
  }, 60000);

  it('refuses a file that is not PostScript', async () => {
    await expect(convert(new File(['this is not postscript )))'], 'x.ps'), { output: 'pdf', wasm })).rejects.toBeInstanceOf(UnreadablePostscriptError);
  }, 60000);
});
