import { describe, expect, it } from 'vitest';
import { toolClosure } from './virki-download-plugin';

type Bundle = Parameters<typeof toolClosure>[0];

const chunk = (code: string, extra: Record<string, unknown> = {}) =>
  ({ type: 'chunk', code, imports: [], dynamicImports: [], viteMetadata: undefined, ...extra }) as unknown as Bundle[string];
const asset = (source: string | Uint8Array) => ({ type: 'asset', source }) as unknown as Bundle[string];

describe('toolClosure', () => {
  it('follows static and dynamic imports recursively and sums bytes', () => {
    const bundle: Bundle = {
      'a.js': chunk('aaaa', { imports: ['b.js'] }),
      'b.js': chunk('bb', { dynamicImports: ['c.js'] }),
      'c.js': chunk('c'),
      'other.js': chunk('zzzzzz'),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.files.sort()).toEqual(['a.js', 'b.js', 'c.js']);
    expect(r.bytes).toBe(7);
    expect(r.packable).toBe(true);
  });

  it('includes imported CSS and assets', () => {
    const bundle: Bundle = {
      'a.js': chunk('aa', { viteMetadata: { importedCss: new Set(['a.css']), importedAssets: new Set(['font.woff2']) } }),
      'a.css': asset('body{}'),
      'font.woff2': asset(new Uint8Array(10)),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.files.sort()).toEqual(['a.css', 'a.js', 'font.woff2']);
    expect(r.bytes).toBe(2 + 6 + 10);
    expect(r.packable).toBe(true);
  });

  it('marks a closure with a .wasm asset as not packable', () => {
    const bundle: Bundle = {
      'a.js': chunk('aa', { viteMetadata: { importedCss: new Set(), importedAssets: new Set(['x.wasm']) } }),
      'x.wasm': asset(new Uint8Array(4)),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.packable).toBe(false);
    expect(r.reason).toContain('WebAssembly');
  });

  it('terminates on import cycles', () => {
    const bundle: Bundle = {
      'a.js': chunk('a', { imports: ['b.js'] }),
      'b.js': chunk('b', { dynamicImports: ['a.js'] }),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.files.sort()).toEqual(['a.js', 'b.js']);
    expect(r.bytes).toBe(2);
  });
});
