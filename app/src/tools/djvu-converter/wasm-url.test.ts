import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOY_JB2_DJVU } from './fixtures';
import { convertDjvu } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);
const bytes = readFileSync(require.resolve('djvu-rs').replace(/djvu_rs\.js$/, 'scalar/djvu_rs_bg.wasm'));

afterEach(() => {
  vi.unstubAllGlobals();
});

// Found in the browser: the package finds its own wasm with new URL(..., import.meta.url), which the development server
// turned into ".../deps/undefined" (404), so the engine never started. The tool now hands the address over itself; this
// checks that an address (not only bytes) is understood. The bundling itself can only be seen in a browser.
describe('djvu-converter with the engine given as an address', () => {
  it('fetches the wasm from that address and converts', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string | URL) => {
      asked.push(String(url));
      return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/wasm' } });
    });
    const out = await convertDjvu(new File([BOY_JB2_DJVU as BlobPart], 'boy.djvu'), { output: 'pdf', dpi: 72, wasm: 'https://virki.test/djvu_rs_bg.wasm' });
    expect(out.name).toBe('boy.pdf');
    expect(asked).toContain('https://virki.test/djvu_rs_bg.wasm');
  });
});
