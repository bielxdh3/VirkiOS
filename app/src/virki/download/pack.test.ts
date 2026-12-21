// @vitest-environment jsdom
import { unzipSync, strFromU8 } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classicWorkerWithCore, workerAssetURL } from '../kit/ffmpeg-assets';
import { FileSizeLimitError, packMany, packTool, patchPreloadHelper, rewriteImports, slimFonts, slugFor } from './pack';

const { runInNewContext } = globalThis.process.getBuiltinModule('node:vm') as typeof import('node:vm');

const HELPER =
  'var e=function(e,t){return new URL(e,t).href},a=function(a,o,s){let c=Promise.resolve();if(o&&o.length>0){function l(e){let t=new Event(`vite:preloadError`,{cancelable:!0});throw e}c=o.map(x=>{let r=document.createElement(`link`);r.rel=`modulepreload`})}return c.then(()=>a().catch(l))};export{a as t};';

describe('rewriteImports', () => {
  const files = ['assets/x-abc.js', 'assets/deep/y-def.js'];

  it('rewrites relative, parent and absolute specifiers to vk: names', () => {
    expect(rewriteImports('import a from"./x-abc.js";import b from"../x-abc.js";import c from"/assets/x-abc.js";', files)).toBe(
      'import a from"vk:x-abc.js";import b from"vk:x-abc.js";import c from"vk:x-abc.js";',
    );
  });

  it('rewrites dynamic imports in quotes and backticks', () => {
    expect(rewriteImports('import("./x-abc.js");import(`./y-def.js`);import(\'./x-abc.js\')', files)).toBe(
      'import("vk:x-abc.js");import(`vk:y-def.js`);import(\'vk:x-abc.js\')',
    );
  });

  it('leaves specifiers of files outside the pack and other strings alone', () => {
    const code = 'import("./other-1.js");const s="x-abc.js is here";const t="./x-abc.json";';
    expect(rewriteImports(code, files)).toBe(code);
  });

  it('does not touch template literals with expressions', () => {
    const code = 'import(`./locales/${l}.js`)';
    expect(rewriteImports(code, ['assets/x.js'])).toBe(code);
  });
});

describe('patchPreloadHelper', () => {
  it('switches the dependency branch off in the helper', () => {
    const patched = patchPreloadHelper(HELPER, 'preload-helper.js');
    expect(patched).toContain('if(false){');
    expect(patched).not.toContain('o.length>0');
  });

  it('leaves chunks that are not the helper untouched', () => {
    const code = 'if(x&&x.length>0){go()}';
    expect(patchPreloadHelper(code)).toBe(code);
  });

  it('does not mistake code that only listens for vite:preloadError for the helper', () => {
    const code = 'addEventListener("vite:preloadError",e=>{location.reload()});const l=document.createElement("link");l.rel="modulepreload";';
    expect(patchPreloadHelper(code)).toBe(code);
  });

  it('patches the branch before the marker, not a similar one in unrelated code', () => {
    const code = `if(q&&q.length>0){other()}${HELPER}`;
    expect(patchPreloadHelper(code).startsWith('if(q&&q.length>0){other()}')).toBe(true);
    expect(patchPreloadHelper(code)).toContain('if(false){');
  });

  it('throws a clear error when the helper no longer matches', () => {
    expect(() => patchPreloadHelper('a=new Event(`vite:preloadError`);b=`modulepreload`;', 'p.js')).toThrow(/preload helper in p\.js/);
  });
});

describe('slimFonts', () => {
  it('keeps every referenced WOFF2 face and drops alternate font formats', () => {
    const css =
      '@font-face{font-family:A;src:url(a-cyrillic-400.woff2) format("woff2")}' +
      '/* latin */@font-face{font-family:A;src:url(a.woff2) format("woff2"),url(a.woff) format("woff"),url(a.ttf) format("truetype")}';
    expect(slimFonts(css)).toBe('@font-face{font-family:A;src:url(a-cyrillic-400.woff2) format("woff2")}/* latin */@font-face{font-family:A;src:url(a.woff2) format("woff2")}');
  });
});

describe('slugFor', () => {
  it('makes unique file-safe names', () => {
    const used = new Set<string>();
    expect(slugFor('/json-prettify', used)).toBe('json-prettify');
    expect(slugFor('/json-prettify', used)).toBe('json-prettify-2');
    expect(slugFor('/a/b c', used)).toBe('a-b-c');
  });
});

// A tiny app: core = entry + vue + css (+ a font); /a and /b share nothing but the core; pt messages are extra.
const code: Record<string, string> = {
  'assets/index-A.js': 'import{v}from"./vue-B.js";import("./a-1.js");const CORE_ENTRY=v;',
  'assets/vue-B.js': 'export const v=1;const CORE_VUE=import.meta.url;',
  'assets/pt-C.js': 'export default {pt:1};//PT',
  'assets/a-1.js': 'import{v}from"./vue-B.js";const TOOL_A=v;',
  'assets/b-1.js': 'import{v}from"./vue-B.js";const TOOL_B=v;',
  'assets/preload-helper-H.js': HELPER,
  'assets/core.css': '@font-face{font-family:F;src:url(f.woff2) format("woff2"),url(f.ttf) format("truetype")}body{color:red}',
  'assets/a.css': '.a{color:blue}',
  'assets/s1-1.js': 'import{v}from"./vue-B.js";import("./shared-S.js");const TOOL_S1=v;',
  'assets/s2-1.js': 'import{v}from"./vue-B.js";import("./shared-S.js");const TOOL_S2=v;',
  'assets/shared-S.js': 'export const s=2;const SHARED_CHUNK=1;',
  'assets/shared.css': '.shared{color:green}',
  'assets/f.woff2': 'FONTDATA',
  'assets/f.ttf': 'TTFDATA',
  'assets/worker-tool.js': 'new Worker(new URL("inline.worker.mjs", import.meta.url), { type: "module" });',
  'assets/inline.worker.mjs': 'self.postMessage("worker ready");',
  'assets/ffmpeg-worker.js': 'let e=`https://unpkg.com/@ffmpeg/core@0.12.9/dist/umd/ffmpeg-core.js`;self.onmessage=()=>{};',
  'assets/ffmpeg-core-test.js': 'export default function createFFmpegCore(){return true}',
  'assets/ffmpeg-core-test.wasm': '\u0000asm\u0001\u0000\u0000\u0000',
  'assets/worker-wasm.mjs': 'fetch(new URL("sample.wasm", import.meta.url)); self.postMessage("worker ready");',
  'assets/wasm-tool.js': 'fetch(new URL("sample.wasm", import.meta.url));',
  'assets/worker-wasm-tool.js': 'new Worker(new URL("worker-wasm.mjs", import.meta.url), { type: "module" });',
  'assets/pdf-worker-url.js': 'export default new URL(`pdf.worker-test.mjs`, import.meta.url).href;',
  'assets/pdf.worker-test.mjs': 'export const workerReady = true;',
  'assets/age-url-wrapper.js': 'export default new URL(`../age-wasm/wasm_exec.js`, import.meta.url).href;',
  'assets/url-worker-tool.js': 'const workerSource="/assets/browser-image-compression.js";new Worker(workerSource);',
  'assets/browser-image-compression.js': 'self.onmessage=()=>self.postMessage("image worker ready");',
  'age-wasm/wasm_exec.js': 'globalThis.Go = function () {}',
  'assets/sample.wasm': '\u0000asm\u0001\u0000\u0000\u0000',
  'assets/config.json': '{"locale":"pt"}',
};

const manifest = {
  core: { files: ['assets/index-A.js', 'assets/vue-B.js', 'assets/preload-helper-H.js', 'assets/core.css', 'assets/f.woff2', 'assets/f.ttf'], bytes: 1, entry: 'assets/index-A.js' },
  tools: {
    '/a': { files: ['assets/a-1.js', 'assets/a.css'], bytes: 1, packable: true },
    '/b': { files: ['assets/b-1.js'], bytes: 1, packable: true },
    '/s1': { files: ['assets/s1-1.js', 'assets/shared-S.js', 'assets/shared.css'], bytes: 1, packable: true },
    '/s2': { files: ['assets/s2-1.js', 'assets/shared-S.js', 'assets/shared.css'], bytes: 1, packable: true },
    '/worker': { files: ['assets/worker-tool.js', 'assets/inline.worker.mjs'], bytes: 1, packable: true },
    '/ffmpeg': { files: ['assets/ffmpeg-worker.js', 'assets/ffmpeg-core-test.js', 'assets/ffmpeg-core-test.wasm'], bytes: 1, packable: true },
    '/worker-wasm': { files: ['assets/worker-wasm-tool.js', 'assets/worker-wasm.mjs', 'assets/sample.wasm'], bytes: 1, packable: true },
    '/pdf-worker-url': { files: ['assets/pdf-worker-url.js', 'assets/pdf.worker-test.mjs'], bytes: 1, packable: true },
    '/age-url-wrapper': { files: ['assets/age-url-wrapper.js', 'age-wasm/wasm_exec.js'], bytes: 1, packable: true },
    '/url-worker': { files: ['assets/url-worker-tool.js', 'assets/browser-image-compression.js'], bytes: 1, packable: true },
    '/wasm': { files: ['assets/wasm-tool.js', 'assets/sample.wasm'], bytes: 1, packable: true },
    '/json': { files: ['assets/json-tool.js', 'assets/config.json'], bytes: 1, packable: true },
    '/server': { files: [], bytes: 1, packable: false, reason: { type: 'serverService' } },
    '/internet': { files: [], bytes: 1, packable: false, reason: { type: 'internet' } },
  },
  locales: { pt: { files: ['assets/pt-C.js'], bytes: 1 } },
  moduleFiles: Object.keys(code).filter((file) => file.endsWith('.js') && ![
    'assets/browser-image-compression.js', 'age-wasm/wasm_exec.js', 'assets/ffmpeg-worker.js', 'assets/ffmpeg-core-test.js',
  ].includes(file)),
};

function installFetch(overrides: Record<string, () => Response> = {}) {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(async (url: string) => {
    const file = String(url).replace(/^.*\/(?=virki-download\.json$|assets\/|age-wasm\/)/, '');
    if (overrides[file]) {
      return overrides[file]();
    }
    if (file === 'virki-download.json') {
      return new Response(JSON.stringify(manifest));
    }
    if (file in code) {
      const type = /\.m?js$/i.test(file) ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.json') ? 'application/json' : 'font/woff2';
      return new Response(code[file], { headers: { 'content-type': type } });
    }
    return new Response('<html>spa</html>', { headers: { 'content-type': 'text/html' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

const bytesOf = (blob: Blob) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
const textOf = async (blob: Blob) => strFromU8(await bytesOf(blob));
const decodeModule = (dataUrl: string) => atob(dataUrl.split(',')[1]);
const importMapOf = (html: string) => JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)![1]).imports as Record<string, string>;

function runAssetBootstrap(html: string, workerClass?: unknown) {
  const script = html.match(/<script data-virki-assets>([\s\S]*?)<\/script>/)?.[1];
  if (!script) {
    throw new Error('standalone asset bootstrap is missing');
  }
  const blobs: Blob[] = [];
  const revoked: string[] = [];
  class CapturedURL extends URL {
    static createObjectURL(blob: Blob) {
      blobs.push(blob);
      return `blob:asset-${blobs.length - 1}`;
    }

    static revokeObjectURL(url: string) {
      revoked.push(url);
    }
  }
  class FakeWorker {
    constructor(public url: string | URL, public options?: WorkerOptions) {}
  }
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
    if (url.startsWith('data:')) {
      const [metadata, encoded] = url.split(',');
      const bytes = Uint8Array.from(atob(encoded), (value) => value.charCodeAt(0));
      return new Response(bytes, { headers: { 'content-type': metadata.slice(5).split(';')[0] } });
    }
    return new Response(url);
  });
  const location = { href: 'file:///virki-standalone/tool.html' };
  const window = { Worker: workerClass ?? FakeWorker, fetch, location };
  runInNewContext(script, { window, URL: CapturedURL, Blob, Uint8Array, TextDecoder, TextEncoder, atob, btoa, location, Request });
  return { blobs, fetch, revoked, window, URLConstructor: CapturedURL };
}

describe('packTool', () => {
  it('builds one html with core, tool, locale, css and the standalone route', async () => {
    installFetch();
    const progress = vi.fn<(done: number, total: number) => void>();
    const blob = await packTool('/a', progress);
    expect(blob.type).toContain('text/html');
    const html = await textOf(blob);

    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('window.__VIRKI_STANDALONE__="/a"');
    expect(html).toContain('import "vk:index-A.js"');
    const map = importMapOf(html);
    expect(Object.keys(map).sort()).toEqual(['vk:a-1.js', 'vk:index-A.js', 'vk:preload-helper-H.js', 'vk:pt-C.js', 'vk:vue-B.js']);
    expect(Object.values(map).every((u) => u.startsWith('data:text/javascript;base64,'))).toBe(true);
    // imports rewritten, import.meta.url faked, preload helper patched
    expect(decodeModule(map['vk:index-A.js'])).toContain('from"vk:vue-B.js"');
    expect(decodeModule(map['vk:index-A.js'])).toContain('import("vk:a-1.js")');
    expect(decodeModule(map['vk:vue-B.js'])).toContain('file:///virki-standalone/assets/vue-B.js');
    expect(decodeModule(map['vk:vue-B.js'])).not.toContain('import.meta.url');
    expect(decodeModule(map['vk:preload-helper-H.js'])).toContain('if(false){');
    expect(html).not.toContain('b-1.js');
    // css: core and tool, font inlined as woff2 only
    expect(html).toContain('.a{color:blue}');
    expect(html).toContain('body{color:red}');
    expect(html).toContain('url(data:font/woff2;base64,' + btoa('FONTDATA') + ')');
    expect(html).not.toContain(btoa('TTFDATA'));
    expect(html).not.toMatch(/<link|<base|src="\.\/assets/);
  });

  it('reports progress up to the total (css, the font it uses, and every js file)', async () => {
    const fetchMock = installFetch();
    const progress = vi.fn<(done: number, total: number) => void>();
    await packTool('/a', progress);
    // css 2 + font 1 (the ttf is not needed) + js 5 + the final step
    expect(progress).toHaveBeenLastCalledWith(9, 9);
    const dones = progress.mock.calls.map(([d]) => d);
    expect(dones).toEqual([...dones].sort((x, y) => x - y));
    expect(progress.mock.calls.every(([, total]) => total === 9)).toBe(true);
    expect(fetchMock.mock.calls.map(([u]) => String(u)).some((u) => u.endsWith('f.ttf'))).toBe(false);
  });

  it('throws the manifest reason for a tool that cannot be a file, before fetching any file', async () => {
    const fetchMock = installFetch();
    await expect(packTool('/server', vi.fn())).rejects.toThrow('This tool needs a server service.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('starts a module worker from a Blob URL when the HTML is opened from disk', async () => {
    installFetch();
    const html = await textOf(await packTool('/worker', vi.fn()));
    const { blobs, revoked, window } = runAssetBootstrap(html);
    const WorkerConstructor = window.Worker as unknown as new (url: string | URL, options: WorkerOptions) => { url: string | URL; options?: WorkerOptions };
    const worker = new WorkerConstructor(new URL('inline.worker.mjs', 'file:///virki-standalone/assets/worker-tool.js'), { type: 'module' });

    expect(worker.url).toBe('blob:asset-0');
    expect(worker.options).toEqual({ type: 'module' });
    expect(revoked).toEqual(['blob:asset-0']);
    expect(blobs[0].type).toBe('text/javascript');
    expect(await blobs[0].text()).toBe('self.postMessage("worker ready");');
  });

  it('preserves FFmpeg core bytes until the classic worker can embed them', async () => {
    installFetch();
    const html = await textOf(await packTool('/ffmpeg', vi.fn()));
    const workerKey = 'file:///virki-standalone/assets/ffmpeg-worker.js';
    const coreKey = 'file:///virki-standalone/assets/ffmpeg-core-test.js';
    const wasmKey = 'file:///virki-standalone/assets/ffmpeg-core-test.wasm';
    const { blobs, window, URLConstructor } = runAssetBootstrap(html);
    const assets = (window as unknown as { __VIRKI_ASSETS__: Record<string, string> }).__VIRKI_ASSETS__;
    const workerUrl = assets[workerKey];
    const workerSource = decodeModule(workerUrl);

    expect(html).not.toContain('unpkg.com/@ffmpeg/core');
    expect(workerSource).not.toContain('unpkg.com/@ffmpeg/core');
    expect(workerSource).not.toMatch(/https?:\/\/[^\s`"']*(?:ffmpeg-core|@ffmpeg\/core)/i);
    expect(assets[coreKey]).toMatch(/^data:text\/javascript;base64,/);
    expect(assets[wasmKey]).toMatch(/^data:application\/wasm;base64,/);
    expect(blobs).toHaveLength(0);
    expect(atob(assets[coreKey].split(',')[1])).toBe(code['assets/ffmpeg-core-test.js']);
    expect([...Uint8Array.from(atob(assets[wasmKey].split(',')[1]), (character) => character.charCodeAt(0))])
      .toEqual([0, 97, 115, 109, 1, 0, 0, 0]);
    expect(workerSource).toContain(assets[coreKey]);

    vi.stubGlobal('URL', URLConstructor);
    const core = workerAssetURL(assets[coreKey]);
    const wasm = workerAssetURL(assets[wasmKey]);
    const worker = workerAssetURL(workerUrl);
    const combinedWorker = classicWorkerWithCore(core, worker);
    try {
      expect(core.blob).toBeDefined();
      expect(wasm.blob).toBeDefined();
      expect(worker.blob).toBeDefined();
      expect(combinedWorker.blob).toBeDefined();
      expect(await combinedWorker.blob!.text()).toBe(`${code['assets/ffmpeg-core-test.js']}\n${workerSource}`);
    }
    finally {
      core.release();
      wasm.release();
      combinedWorker.release();
    }
  });

  it('revokes an embedded worker URL when the Worker constructor throws', async () => {
    installFetch();
    const html = await textOf(await packTool('/worker', vi.fn()));
    class ThrowingWorker {
      constructor() {
        throw new Error('worker construction failed');
      }
    }
    const { revoked, window } = runAssetBootstrap(html, ThrowingWorker);
    const WorkerConstructor = window.Worker as unknown as new (url: string | URL, options: WorkerOptions) => Worker;

    expect(() => new WorkerConstructor(new URL('inline.worker.mjs', 'file:///virki-standalone/assets/worker-tool.js'), { type: 'module' }))
      .toThrow('worker construction failed');
    expect(revoked).toEqual(['blob:asset-0']);
  });

  it('resolves a JavaScript asset imported with ?url for a classic worker', async () => {
    installFetch();
    const html = await textOf(await packTool('/url-worker', vi.fn()));
    const imports = importMapOf(html);
    expect(imports).toHaveProperty('vk:url-worker-tool.js');
    const module = decodeModule(imports['vk:url-worker-tool.js']);
    expect(module).toContain('window.__VIRKI_ASSETS__');
    expect(module).not.toContain('"/assets/browser-image-compression.js"');

    const { blobs, window } = runAssetBootstrap(html);
    const assetUrls = (window as unknown as { __VIRKI_ASSETS__: Record<string, string> }).__VIRKI_ASSETS__;
    const dataUrl = assetUrls['file:///virki-standalone/assets/browser-image-compression.js'];
    expect(dataUrl).toMatch(/^data:text\/javascript;base64,/);
    const WorkerConstructor = window.Worker as unknown as new (url: string | URL, options?: WorkerOptions) => { url: string | URL };
    const worker = new WorkerConstructor(dataUrl);

    expect(worker.url).toBe('blob:asset-0');
    expect(await blobs[0].text()).toBe(code['assets/browser-image-compression.js']);
  });

  it('provides a data URL for a PDF worker ?url wrapper so its fake worker can import from file URLs', async () => {
    installFetch();
    const html = await textOf(await packTool('/pdf-worker-url', vi.fn()));
    const wrapper = decodeModule(importMapOf(html)['vk:pdf-worker-url.js']);
    const workerKey = 'file:///virki-standalone/assets/pdf.worker-test.mjs';
    const { window } = runAssetBootstrap(html);
    const assets = (window as unknown as { __VIRKI_ASSETS__: Record<string, string> }).__VIRKI_ASSETS__;
    const workerUrl = assets[workerKey];

    expect(wrapper).toContain(`window.__VIRKI_ASSETS__["${workerKey}"]`);
    expect(workerUrl).toMatch(/^data:text\/javascript;base64,/);
    expect(atob(workerUrl.split(',')[1])).toBe(code['assets/pdf.worker-test.mjs']);
  });

  it('rewrites parent-relative ?url assets used by Vite wrappers', async () => {
    installFetch();
    const html = await textOf(await packTool('/age-url-wrapper', vi.fn()));
    const wrapper = decodeModule(importMapOf(html)['vk:age-url-wrapper.js']);
    const assetKey = 'file:///virki-standalone/age-wasm/wasm_exec.js';
    const { window } = runAssetBootstrap(html);
    const assets = (window as unknown as { __VIRKI_ASSETS__: Record<string, string> }).__VIRKI_ASSETS__;
    const assetUrl = assets[assetKey];

    expect(wrapper).toContain(`window.__VIRKI_ASSETS__["${assetKey}"]`);
    expect(wrapper).not.toContain('../age-wasm/wasm_exec.js');
    expect(assetUrl).toMatch(/^data:text\/javascript;base64,/);
    expect(atob(assetUrl.split(',')[1])).toBe(code['age-wasm/wasm_exec.js']);
  });

  it('inlines runtime assets used from inside a module worker', async () => {
    installFetch();
    const html = await textOf(await packTool('/worker-wasm', vi.fn()));
    const wasmUrl = `data:application/wasm;base64,${btoa(code['assets/sample.wasm'])}`;
    expect(html.split(wasmUrl)).toHaveLength(2);
    const { blobs, window } = runAssetBootstrap(html);
    const WorkerConstructor = window.Worker as unknown as new (url: string | URL, options: WorkerOptions) => { url: string | URL };
    new WorkerConstructor(new URL('worker-wasm.mjs', 'file:///virki-standalone/assets/worker-wasm-tool.js'), { type: 'module' });

    expect(blobs).toHaveLength(1);
    expect(await blobs[0].text()).toContain('data:application/wasm;base64,');
    expect(blobs[0].type).toBe('text/javascript');
  });

  it('embeds WASM bytes and redirects file URL fetches to application/wasm data URLs', async () => {
    installFetch();
    const html = await textOf(await packTool('/wasm', vi.fn()));
    const module = decodeModule(importMapOf(html)['vk:wasm-tool.js']);
    expect(module).toContain('window.__VIRKI_ASSETS__');
    expect(module).not.toContain('data:application/wasm;base64,');
    expect(html.split(`data:application/wasm;base64,${btoa(code['assets/sample.wasm'])}`)).toHaveLength(2);
    const { blobs, fetch, window } = runAssetBootstrap(html);
    const response = await window.fetch('file:///virki-standalone/assets/sample.wasm');

    expect(blobs).toHaveLength(0);
    expect(response.headers.get('content-type')).toContain('application/wasm');
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([0, 97, 115, 109, 1, 0, 0, 0]);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^data:application\/wasm;base64,/), undefined);
  });

  it('keeps runtime asset names used as object keys valid while rewriting URL values', async () => {
    const original = code['assets/wasm-tool.js'];
    code['assets/wasm-tool.js'] = 'const labels={"sample.wasm":"engine"};fetch(new URL("sample.wasm",import.meta.url));';
    installFetch();
    try {
      const html = await textOf(await packTool('/wasm', vi.fn()));
      const module = decodeModule(importMapOf(html)['vk:wasm-tool.js']);

      expect(module).toContain('{"sample.wasm":"engine"}');
      expect(module).toContain('window.__VIRKI_ASSETS__');
    }
    finally {
      code['assets/wasm-tool.js'] = original;
    }
  });

  it('preserves import.meta.url fallback assignments in packed modules', async () => {
    const original = code['assets/wasm-tool.js'];
    code['assets/wasm-tool.js'] = 'if(import.meta.url===undefined&&(import.meta.url="https://localhost"))throw new Error("unreachable");export const moduleUrl=import.meta.url;';
    installFetch();
    try {
      const html = await textOf(await packTool('/wasm', vi.fn()));
      const module = await import(importMapOf(html)['vk:wasm-tool.js']);

      expect(module.moduleUrl).toBe('file:///virki-standalone/assets/wasm-tool.js');
    }
    finally {
      code['assets/wasm-tool.js'] = original;
    }
  });

  it('serves an embedded JSON runtime asset without making a file URL request', async () => {
    code['assets/json-tool.js'] = 'fetch(new URL("config.json", import.meta.url));';
    installFetch();
    const html = await textOf(await packTool('/json', vi.fn()));
    const { fetch, window } = runAssetBootstrap(html);

    const response = await window.fetch('file:///virki-standalone/assets/config.json');

    expect(await response.json()).toEqual({ locale: 'pt' });
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^data:application\/json;base64,/), undefined);
  });

  it('refuses a pack above the hard file-size limit before fetching its assets', async () => {
    const originalBytes = manifest.core.bytes;
    manifest.core.bytes = 121 * 1024 * 1024 + 1;
    const fetchMock = installFetch();
    try {
      await expect(packTool('/a', vi.fn())).rejects.toThrow(/160 MB/);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
    finally {
      manifest.core.bytes = originalBytes;
    }
  });

  it('packs a runtime asset at its estimated size without duplicating its payload', async () => {
    const runtimeAssetManifest = {
      ...manifest,
      core: {
        files: ['assets/index-A.js', 'assets/vue-B.js', 'assets/preload-helper-H.js', 'assets/sample.wasm'],
        bytes: 42 * 1024 * 1024,
        entry: 'assets/index-A.js',
      },
      tools: { ...manifest.tools, '/a': { files: ['assets/a-1.js'], bytes: 1, packable: true } },
      locales: { pt: { files: ['assets/pt-C.js'], bytes: 1 } },
      moduleFiles: ['assets/index-A.js', 'assets/vue-B.js', 'assets/preload-helper-H.js', 'assets/a-1.js', 'assets/pt-C.js'],
      sizes: {
        'assets/index-A.js': 1,
        'assets/vue-B.js': 1,
        'assets/preload-helper-H.js': 1,
        'assets/a-1.js': 1,
        'assets/pt-C.js': 1,
        'assets/sample.wasm': 42 * 1024 * 1024,
      },
    };
    const fetchMock = installFetch({ 'virki-download.json': () => new Response(JSON.stringify(runtimeAssetManifest)) });

    const file = await packTool('/a', vi.fn());
    expect(file.type).toContain('text/html');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('assets/sample.wasm'))).toBe(true);
  });

  it('uses a typed error when the finished standalone file exceeds the size limit', async () => {
    const NativeBlob = Blob;
    class OversizedBlob extends NativeBlob {
      override get size() {
        return 160 * 1024 * 1024 + 1;
      }
    }
    vi.stubGlobal('Blob', OversizedBlob);
    installFetch();

    await expect(packTool('/a', vi.fn())).rejects.toBeInstanceOf(FileSizeLimitError);
  });

  it('throws for a tool missing from the manifest', async () => {
    installFetch();
    await expect(packTool('/nope', vi.fn())).rejects.toThrow('/nope');
  });

  it('rejects an html response served in place of a chunk', async () => {
    installFetch({ 'assets/a-1.js': () => new Response('<html>', { headers: { 'content-type': 'text/html' } }) });
    await expect(packTool('/a', vi.fn())).rejects.toThrow('Unexpected HTML response for assets/a-1.js');
  });

  it('fails the pack when the preload helper pattern is gone', async () => {
    code['assets/preload-helper-H.js'] = 'x=new Event(`vite:preloadError`);y=`modulepreload`;';
    installFetch();
    try {
      await expect(packTool('/a', vi.fn())).rejects.toThrow(/preload helper/);
    } finally {
      code['assets/preload-helper-H.js'] = HELPER;
    }
  });

  it('fails the pack when no chunk is the preload helper', async () => {
    code['assets/preload-helper-H.js'] = 'export const t=1;';
    installFetch();
    try {
      await expect(packTool('/a', vi.fn())).rejects.toThrow(/preload helper: found 0/);
    } finally {
      code['assets/preload-helper-H.js'] = HELPER;
    }
  });

  it('stops on abort', async () => {
    installFetch();
    const controller = new AbortController();
    controller.abort();
    await expect(packTool('/a', vi.fn(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('packMany', () => {
  it('checks the compressed ZIP size instead of rejecting it with the standalone HTML estimate', async () => {
    const originalBytes = manifest.core.bytes;
    manifest.core.bytes = 100 * 1024 * 1024 + 1;
    installFetch();

    try {
      const zip = await packMany(['/a', '/b'], vi.fn());

      expect(zip.type).toContain('application/zip');
      expect(zip.size).toBeLessThan(128 * 1024 * 1024);
    }
    finally {
      manifest.core.bytes = originalBytes;
    }
  });

  it('uses a typed error when the finished ZIP exceeds the hard size limit', async () => {
    const NativeBlob = Blob;
    class OversizedBlob extends NativeBlob {
      override get size() {
        return 160 * 1024 * 1024 + 1;
      }
    }
    vi.stubGlobal('Blob', OversizedBlob);
    installFetch();

    await expect(packMany(['/a', '/b'], vi.fn())).rejects.toBeInstanceOf(FileSizeLimitError);
  });

  it('zips virki-core.js once plus one html per tool, with no core file repeated', async () => {
    installFetch();
    const progress = vi.fn<(done: number, total: number) => void>();
    const blob = await packMany(['/a', '/b'], progress);
    expect(blob.type).toBe('application/zip');
    const zip = unzipSync(await bytesOf(blob));
    expect(Object.keys(zip).sort()).toEqual(['a.html', 'b.html', 'virki-core.js']);

    const core = strFromU8(zip['virki-core.js']);
    const a = strFromU8(zip['a.html']);
    const b = strFromU8(zip['b.html']);

    // the core modules (and the locale) live in virki-core.js only
    for (const name of ['vk:index-A.js', 'vk:vue-B.js', 'vk:preload-helper-H.js', 'vk:pt-C.js']) {
      expect(core.split(`"${name}":`)).toHaveLength(2);
      expect(a).not.toContain(`"${name}":`);
      expect(b).not.toContain(`"${name}":`);
    }
    expect(core).toContain('body{color:red}');
    expect(a).not.toContain('body{color:red}');
    expect(core).toContain('data:font/woff2;base64,' + btoa('FONTDATA'));

    // each page: core script first, then only its own chunks and css
    expect(a.indexOf('src="virki-core.js"')).toBeGreaterThan(-1);
    expect(a.indexOf('src="virki-core.js"')).toBeLessThan(a.indexOf('.a{color:blue}'));
    expect(a).toContain('"vk:a-1.js":');
    expect(a).not.toContain('b-1.js');
    expect(b).toContain('"vk:b-1.js":');
    expect(b).not.toContain('a-1.js');
    expect(a).toContain('"path":"/a"');
    expect(a).toContain('"entry":"vk:index-A.js"');
    expect(a).toContain('.a{color:blue}');
    expect(b).not.toContain('.a{color:blue}');
    expect(progress).toHaveBeenLastCalledWith(10, 10); // css 2 + font 1 + js 6 (core 4 + a + b) + the final step
  });

  it('stores a non-core file used by two tools once, in virki-shared.js', async () => {
    installFetch();
    const zip = unzipSync(await bytesOf(await packMany(['/s1', '/s2'], vi.fn())));
    expect(Object.keys(zip).sort()).toEqual(['s1.html', 's2.html', 'virki-core.js', 'virki-shared.js']);
    const shared = strFromU8(zip['virki-shared.js']);
    const [s1, s2] = [strFromU8(zip['s1.html']), strFromU8(zip['s2.html'])];
    expect(shared.split('"vk:shared-S.js":')).toHaveLength(2);
    expect(shared).toContain('.shared{color:green}');
    for (const html of [s1, s2]) {
      expect(html).not.toContain('"vk:shared-S.js":');
      expect(html).not.toContain('.shared{color:green}');
      expect(html).toContain('"shared":["vk:shared-S.js"]');
      expect(html).toContain('"sharedCss":["assets/shared.css"]');
      expect(html.indexOf('src="virki-shared.js"')).toBeGreaterThan(html.indexOf('src="virki-core.js"'));
    }
    expect(s1).toContain('"vk:s1-1.js":');
    expect(s1).not.toContain('s2-1.js');
    expect(strFromU8(zip['virki-core.js'])).not.toContain('shared-S');
  });

  it('does not create virki-shared.js when the tools share nothing, nor load it in their pages', async () => {
    installFetch();
    const zip = unzipSync(await bytesOf(await packMany(['/a', '/b'], vi.fn())));
    expect(zip['virki-shared.js']).toBeUndefined();
    expect(strFromU8(zip['a.html'])).not.toContain('virki-shared.js');
  });

  it('reports the last step only when the zip is ready', async () => {
    installFetch();
    const progress = vi.fn<(done: number, total: number) => void>();
    await packMany(['/a', '/b'], progress);
    const calls = progress.mock.calls;
    expect(calls[calls.length - 2][0]).toBeLessThan(calls[calls.length - 2][1]);
    expect(calls[calls.length - 1]).toEqual([10, 10]);
  });

  it('virki-core.js is a classic script that exposes virkiBoot and builds the import map before the module script', async () => {
    installFetch();
    const zip = unzipSync(await bytesOf(await packMany(['/a', '/b'], vi.fn())));
    const core = strFromU8(zip['virki-core.js']);
    expect(core).not.toMatch(/^\s*(import|export)\b/m);
    expect(core.indexOf("map.type = 'importmap'")).toBeLessThan(core.indexOf("run.type = 'module'"));
    expect(core).toContain('window.virkiBoot');
    // evaluates cleanly (no network, no real DOM needed) and registers the boot function
    const element = () => ({});
    const result = runInNewContext(`${core};typeof window.virkiBoot`, {
      window: { fetch: vi.fn<() => Promise<Response>>(async () => new Response()) },
      document: { createElement: element, head: { appendChild: element }, body: { appendChild: element } },
    });
    expect(result).toBe('function');
  });

  it('names zip entries and rejects unpackable tools with their reasons', async () => {
    installFetch();
    await expect(packMany(['/a', '/server'], vi.fn())).rejects.toThrow('This tool needs a server service.');
    await expect(packTool('/internet', vi.fn())).rejects.toThrow('This tool needs an internet connection.');
  });
});
