import { strToU8, zip } from 'fflate';
import { appBaseUrl } from '@/utils/base-url';
import { estimateManifestPackedSize, MAX_FILE_BYTES, type DownloadManifest, type DownloadReason } from './summary';
import { STANDALONE_HTML_LANG, STANDALONE_LOCALE } from './standalone';

// "Baixar arquivo": builds, in the browser, a `.html` (one tool) or a `.zip` (several) that opens from
// disk with no server. The app's chunks are fetched from this same origin, their imports between chunks
// are rewritten to bare `vk:<file>` names, and an import map points each name at a `data:` URL: that is
// the one module source a page opened over file:// is allowed to load. CSS is inlined (fonts as data URIs).
// The page opens in "standalone" mode (hash routing, no sidebar, no service worker), see standalone.ts.

type Progress = (done: number, total: number) => void;

const CORE_SCRIPT = 'virki-core.js';
// Non-core files used by two or more tools of a zip live here once instead of in every tool page.
const SHARED_SCRIPT = 'virki-shared.js';

const MIME: Record<string, string> = {
  js: 'text/javascript',
  mjs: 'text/javascript',
  wasm: 'application/wasm',
  json: 'application/json',
  pdf: 'application/pdf',
  gz: 'application/gzip',
  bin: 'application/octet-stream',
  data: 'application/octet-stream',
  bcmap: 'application/octet-stream',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
};

const yieldToEventLoop = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

const baseName = (file: string) => file.slice(file.lastIndexOf('/') + 1);
const isJs = (file: string) => /\.js$/i.test(file);
const isCss = (file: string) => /\.css$/i.test(file);
const isWorkerFile = (file: string) => /\.mjs$|(^|\/)[^/]*(?:\.worker|worker)[-.][^/]*$/i.test(file);
export class FileSizeLimitError extends Error {
  constructor(message = `The downloaded file exceeds the ${MAX_FILE_BYTES / 1024 / 1024} MB limit`) {
    super(message);
    this.name = 'FileSizeLimitError';
  }
}

/** JSON that is safe inside an inline <script>. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

interface EmbeddedAssets {
  urls: Record<string, string>;
  workers: Record<string, string>;
  workerAssetKeys: Record<string, string>;
}

function expectedFileSize(manifest: DownloadManifest, paths: string[]): number {
  const files = new Set([
    ...manifest.core.files,
    ...(manifest.locales?.[STANDALONE_LOCALE]?.files ?? []),
    ...paths.flatMap((path) => manifest.tools[path].files),
  ]);
  const fallbackBytes = manifest.core.bytes + (manifest.locales?.[STANDALONE_LOCALE]?.bytes ?? 0) + paths.reduce((total, path) => total + manifest.tools[path].bytes, 0);
  return estimateManifestPackedSize(manifest, files, fallbackBytes);
}

function assetReferences(file: string): string[] {
  const name = baseName(file);
  return [...new Set([file, `./${file}`, `../${file}`, `/${file}`, name, `./${name}`, `../${name}`, `/${name}`])];
}

function replaceAssetValues(code: string, reference: string, expression: string): string {
  for (const quoted of [JSON.stringify(reference), `'${reference}'`, `\`${reference}\``]) {
    code = code.replaceAll(quoted, (match, offset: number, source: string) => {
      let next = offset + match.length;
      while (/\s/.test(source[next] ?? '')) {
        next++;
      }
      // Keep object property names as strings; only URL values become lookups.
      return source[next] === ':' ? match : expression;
    });
  }
  return code;
}

function runtimeAssetReferences(code: string, assets: Map<string, string>): string {
  for (const file of assets.keys()) {
    if (file.startsWith('file:')) {
      continue;
    }
    const key = new URL(file, 'file:///virki-standalone/').href;
    const expression = `window.__VIRKI_ASSETS__[${JSON.stringify(key)}]`;
    for (const reference of assetReferences(file)) {
      code = replaceAssetValues(code, reference, expression);
    }
  }
  return code;
}

function workerAssetReferences(code: string, assets: Map<string, string>, workers: Set<string>, assetKeys: Record<string, string>): string {
  const tokenForAsset = (key: string) => {
    let token = Object.entries(assetKeys).find(([, assetKey]) => assetKey === key)?.[0];
    if (!token) {
      let index = Object.keys(assetKeys).length;
      token = `__VIRKI_WORKER_ASSET_${index}__`;
      while (code.includes(token) || assetKeys[token] !== undefined) {
        token = `__VIRKI_WORKER_ASSET_${++index}__`;
      }
      assetKeys[token] = key;
    }
    return token;
  };

  for (const file of assets.keys()) {
    if (file.startsWith('file:') || workers.has(file)) {
      continue;
    }
    const key = new URL(file, 'file:///virki-standalone/').href;
    const token = tokenForAsset(key);
    for (const reference of assetReferences(file)) {
      code = code.replaceAll(JSON.stringify(reference), JSON.stringify(token));
    }
  }

  // ffmpeg.wasm's worker has an unpkg default even when the app passes a local coreURL. Replace the fallback too so a
  // copied worker cannot reach the network if its load config is absent or changes shape.
  if (/https:\/\/unpkg\.com\/@ffmpeg\/core@[^/`"']+\/dist\/umd\/ffmpeg-core\.js/.test(code)) {
    const coreFile = [...assets.keys()].find((file) => /(?:^|\/)ffmpeg-core(?:-[^/]+)?\.js$/i.test(file));
    if (!coreFile) {
      throw new Error('The standalone FFmpeg worker needs its embedded ffmpeg-core.js asset');
    }
    const token = tokenForAsset(new URL(coreFile, 'file:///virki-standalone/').href);
    code = code.replace(/([`"'])https:\/\/unpkg\.com\/@ffmpeg\/core@[^/`"']+\/dist\/umd\/ffmpeg-core\.js\1/g, JSON.stringify(token));
  }
  return code;
}

function assetBootstrapScript(assets: EmbeddedAssets): string {
  return `(function () {
  var urls = ${scriptJson(assets.urls)};
  var workers = ${scriptJson(assets.workers)};
  var workerAssetKeys = ${scriptJson(assets.workerAssetKeys)};
  function workerAssetBlobURL(dataURL) {
    var comma = dataURL.indexOf(',');
    if (comma < 0) return dataURL;
    var metadata = dataURL.slice(5, comma);
    var payload = dataURL.slice(comma + 1);
    var mimeType = metadata.split(';')[0] || 'text/plain;charset=US-ASCII';
    var chunks = [];
    if (metadata.split(';').indexOf('base64') >= 0) {
      var chunkSize = 0x100000;
      for (var offset = 0; offset < payload.length; offset += chunkSize) {
        var binary = atob(payload.slice(offset, offset + chunkSize));
        var buffer = new ArrayBuffer(binary.length);
        var bytes = new Uint8Array(buffer);
        for (var index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        chunks.push(buffer);
      }
    } else {
      chunks.push(decodeURIComponent(payload));
    }
    return URL.createObjectURL(new Blob(chunks, { type: mimeType }));
  }
  for (var assetUrl in urls) {
    if (assetUrl.indexOf('file:///virki-standalone/') === 0 && /(?:^|\\/)ffmpeg-core(?:-[^/]+)?\\.(?:js|wasm)$/i.test(assetUrl) && urls[assetUrl].startsWith('data:')) {
      urls[assetUrl] = workerAssetBlobURL(urls[assetUrl]);
    }
  }
  function workerDataUrl(source) {
    var bytes = new TextEncoder().encode(source);
    var binary = '';
    for (var offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000));
    }
    return 'data:text/javascript;base64,' + btoa(binary);
  }
  for (var workerUrl in workers) {
    var source = workers[workerUrl];
    for (var token in workerAssetKeys) {
      var assetUrl = urls[workerAssetKeys[token]];
      if (assetUrl) source = source.replaceAll(JSON.stringify(token), JSON.stringify(assetUrl));
    }
    urls[workerUrl] = workerDataUrl(source);
  }
  window.__VIRKI_ASSETS__ = urls;
  var originalFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      var requestUrl = new URL(input instanceof Request ? input.url : input, window.location.href).href;
      if (urls[requestUrl]) {
        return originalFetch(urls[requestUrl], init);
      }
    } catch (e) {}
    return originalFetch(input, init);
  };
  if (window.Worker) {
    var OriginalWorker = window.Worker;
    window.Worker = function (input, options) {
      var workerUrl = new URL(input, window.location.href).href;
      var source = workers[workerUrl];
      if (source === undefined && workerUrl.startsWith('data:')) {
        var comma = workerUrl.indexOf(',');
        var payload = workerUrl.slice(comma + 1);
        source = workerUrl.slice(0, comma).endsWith(';base64')
          ? new TextDecoder().decode(Uint8Array.from(atob(payload), function (character) { return character.charCodeAt(0); }))
          : decodeURIComponent(payload);
      }
      if (source !== undefined) {
        for (var token in workerAssetKeys) {
          var assetUrl = urls[workerAssetKeys[token]];
          if (assetUrl) source = source.replaceAll(JSON.stringify(token), JSON.stringify(assetUrl));
        }
        var blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        try {
          return new OriginalWorker(blobUrl, options);
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      }
      return new OriginalWorker(input, options);
    };
  }
})();
`;
}

function reasonText(reason: DownloadReason | undefined): string {
  if (reason?.type === 'runtimeAsset') {
    return `This tool uses a large model (${reason.asset}) that must be loaded separately.`;
  }
  return reason?.type === 'internet' ? 'This tool needs an internet connection.' : 'This tool needs a server service.';
}

/**
 * Every inter-chunk specifier (`"./x-abc.js"`, `"../x-abc.js"`, `"/assets/x-abc.js"`, `import("./x-abc.js")`,
 * in quotes or backticks) that names one of `files` becomes `vk:x-abc.js`. Anything else is left alone.
 */
export function rewriteImports(code: string, files: string[]): string {
  const names = new Set(files.map(baseName));
  return code.replace(/(["'`])((?:\.{0,2}\/|[\w.@-]+\/)*)([\w.@-]+\.js)\1/g, (match, quote: string, _dir: string, name: string) =>
    names.has(name) ? `${quote}vk:${name}${quote}` : match,
  );
}

/**
 * Vite's preload helper resolves each dependency against `import.meta.url`, injects `<link>` tags and
 * fails the import when they do not load: none of that makes sense inside a single file, where every chunk
 * is already in the import map and every stylesheet is inlined. Its `if(deps&&deps.length>0){` branch is
 * switched off. The helper is minified, so the pattern is checked: a helper that no longer matches stops
 * the packing with a clear error instead of producing a page that loops on `vite:preloadError`.
 */
export function patchPreloadHelper(code: string, file = 'chunk'): string {
  // The helper is the one place that creates the event (the app only listens for it).
  const marker = code.search(/new Event\(\s*["'`]vite:preloadError["'`]/);
  if (marker === -1) {
    return code;
  }
  const pattern = /if\((\w+)&&\1\.length>0\)\{/g;
  let last: RegExpExecArray | undefined;
  for (let match = pattern.exec(code); match && match.index < marker; match = pattern.exec(code)) {
    last = match;
  }
  if (!last) {
    throw new Error(`Could not adapt Vite's preload helper in ${file}: its code changed, update patchPreloadHelper.`);
  }
  return code.slice(0, last.index) + 'if(false){' + code.slice(last.index + last[0].length);
}

// Keep every referenced woff2 subset so the size estimate matches the standalone CSS, and remove legacy formats.
export function slimFonts(css: string): string {
  return css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    const woff2 = block.match(/url\(\s*["']?([^)"']+\.woff2)["']?\s*\)\s*format\(["']woff2["']\)/);
    return woff2 ? block.replace(/src:[^;}]*/, () => `src:url(${woff2[1]}) format("woff2")`) : '';
  });
}

const CSS_URL = /url\(\s*(["']?)([^)"']+)\1\s*\)/g;
const isInlineUrl = (url: string) => /^(data:|#|https?:|about:)/i.test(url);

function cssUrls(css: string): string[] {
  return [...css.matchAll(CSS_URL)].map((m) => m[2]).filter((url) => !isInlineUrl(url));
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  }
  return btoa(binary);
}

const dataUrl = (mime: string, bytes: Uint8Array) => `data:${mime};base64,${toBase64(bytes)}`;

/** The slug used for a tool's file name inside the zip: `/json-prettify` -> `json-prettify`. */
export function slugFor(path: string, used: Set<string>): string {
  const base = path.replace(/^\/+|\/+$/g, '').replace(/[^\w.-]+/g, '-') || 'ferramenta';
  let slug = base;
  for (let n = 2; used.has(slug); n += 1) {
    slug = `${base}-${n}`;
  }
  used.add(slug);
  return slug;
}

interface Group {
  imports: Record<string, string>;
  css: string;
}

interface Shared {
  /** `vk:` name -> data URL. */
  imports: Record<string, string>;
  /** css file -> inlined css. */
  css: Record<string, string>;
}

interface ToolBuilt {
  path: string;
  /** Files only this tool uses. */
  group: Group;
  /** Names (`vk:...`) and css files of the shared storage this tool needs. */
  sharedImports: string[];
  sharedCss: string[];
}

interface Built {
  /** Bare name of the app's entry chunk in the import map. */
  entry: string;
  core: Group;
  shared: Shared;
  tools: ToolBuilt[];
  assets: EmbeddedAssets;
  /** Reports the last step; call it only once the output blob is ready. */
  finish: () => void;
}

/** One run: fetches, transforms and caches every file once, however many tools share it. */
class Packer {
  private readonly root = new URL(appBaseUrl, location.origin);

  constructor(
    private readonly signal: AbortSignal | undefined,
    private readonly onProgress: Progress,
  ) {}

  private checkAborted() {
    if (this.signal?.aborted) {
      throw abortError();
    }
  }

  // Nothing is cached: every file is processed once per run, and its raw bytes are released right away.
  private async fetchBytes(url: URL, label: string): Promise<Uint8Array> {
    this.checkAborted();
    const res = await fetch(url.href, { signal: this.signal });
    if (!res.ok) {
      throw new Error(`Could not download ${label} (${res.status})`);
    }
    // A missing file behind the SPA fallback answers 200 with index.html; never pack that as code.
    if ((res.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) {
      throw new Error(`Unexpected HTML response for ${label}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  private async loadManifest(): Promise<DownloadManifest> {
    this.checkAborted();
    const res = await fetch(new URL('virki-download.json', this.root).href, { signal: this.signal });
    if (!res.ok) {
      throw new Error(`Could not load the download manifest (${res.status})`);
    }
    return (await res.json()) as DownloadManifest;
  }

  async build(paths: string[], format: 'html' | 'zip' = 'html'): Promise<Built> {
    const manifest = await this.loadManifest();

    for (const path of paths) {
      const tool = manifest.tools[path];
      if (!tool) {
        throw new Error(`Tool ${path} is not in the download manifest`);
      }
      if (!tool.packable) {
        throw new Error(reasonText(tool.reason));
      }
    }
    const estimate = expectedFileSize(manifest, paths);
    if (format === 'html' && estimate > MAX_FILE_BYTES) {
      throw new FileSizeLimitError(`The downloaded file would exceed the ${MAX_FILE_BYTES / 1024 / 1024} MB limit`);
    }

    // Core (+ the locale messages) is shared by every page; each tool adds only what the core lacks.
    const coreFiles = new Set([...manifest.core.files, ...(manifest.locales?.[STANDALONE_LOCALE]?.files ?? [])]);
    const toolFiles = new Map(paths.map((path) => [path, manifest.tools[path].files.filter((f) => !coreFiles.has(f))]));
    // A non-core file that two or more of these tools use is stored once, in the shared script.
    const uses = new Map<string, number>();
    for (const files of toolFiles.values()) {
      for (const file of new Set(files)) {
        uses.set(file, (uses.get(file) ?? 0) + 1);
      }
    }
    const isShared = (file: string) => (uses.get(file) ?? 0) > 1;
    const everything = new Set([...coreFiles, ...[...toolFiles.values()].flat()]);
    const moduleFiles = new Set(manifest.moduleFiles ?? [...everything].filter((file) => isJs(file) && !isWorkerFile(file)));
    const workerFiles = new Set([...everything].filter((file) => !moduleFiles.has(file) && isWorkerFile(file)));
    const jsFiles = [...everything].filter((file) => moduleFiles.has(file) && isJs(file) && !workerFiles.has(file));
    const cssFiles = [...everything].filter(isCss);

    // CSS first: the fonts it really uses decide how many files this run has to fetch.
    const cssText = new Map<string, string>();
    const decoder = new TextDecoder();
    for (const file of cssFiles) {
      const bytes = await this.fetchBytes(new URL(file, this.root), file);
      cssText.set(file, slimFonts(decoder.decode(bytes)));
    }
    const assetUrls = new Map<string, URL>();
    for (const [file, css] of cssText) {
      for (const url of cssUrls(css)) {
        const resolved = new URL(url.split(/[?#]/)[0], new URL(file, this.root));
        assetUrls.set(resolved.href, resolved);
      }
    }
const runtimeFiles = [...everything].filter((file) => {
      if (isCss(file) || (moduleFiles.has(file) && !workerFiles.has(file)) || assetUrls.has(new URL(file, this.root).href)) {
        return false;
      }
      // Alternate font formats are trimmed from CSS above, so do not fetch or embed their unused files.
      if (/\.(?:woff|ttf|otf)$/i.test(file) && !assetUrls.has(new URL(file, this.root).href)) {
        return false;
      }
      return true;
    });
    const total = cssFiles.length + assetUrls.size + runtimeFiles.length + jsFiles.length + 1;
    let done = cssFiles.length;
    this.onProgress(done, total);
    await yieldToEventLoop();

    const runtimeUrls = new Map<string, string>();
    const rawWorkerSources = new Map<string, string>();
    for (const file of runtimeFiles) {
      const bytes = await this.fetchBytes(new URL(file, this.root), file);
      const key = new URL(file, 'file:///virki-standalone/').href;
      if (workerFiles.has(file)) {
        rawWorkerSources.set(key, decoder.decode(bytes));
      }
      else {
        runtimeUrls.set(file, dataUrl(MIME[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream', bytes));
        runtimeUrls.set(key, runtimeUrls.get(file)!);
      }
      this.onProgress((done += 1), total);
      await yieldToEventLoop();
    }
    const runtimeMap = new Map<string, string>();
    for (const file of runtimeFiles) {
      runtimeMap.set(file, runtimeUrls.get(file) ?? '');
    }
    const workerAssetKeys: Record<string, string> = {};
    const workerSources = Object.fromEntries(
      [...rawWorkerSources].map(([key, source]) => [key, workerAssetReferences(source, runtimeMap, workerFiles, workerAssetKeys)]),
    );

    const assetData = new Map<string, string>();
    for (const [href, url] of assetUrls) {
      const bytes = await this.fetchBytes(url, url.pathname.split('/').pop() ?? href);
      assetData.set(href, dataUrl(MIME[url.pathname.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream', bytes));
      this.onProgress((done += 1), total);
      await yieldToEventLoop();
    }

    const inlinedCss = new Map<string, string>();
    for (const [file, css] of cssText) {
      const base = new URL(file, this.root);
      inlinedCss.set(
        file,
        css
          .replace(CSS_URL, (match, _quote: string, url: string) => {
            if (isInlineUrl(url)) {
              return match;
            }
            return `url(${assetData.get(new URL(url.split(/[?#]/)[0], base).href)})`;
          })
          // never let a stray </style end the block
          .replace(/<\/style/gi, '<\\/style'),
      );
    }
    assetData.clear();
    cssText.clear();

    const modules = new Map<string, string>(); // file -> data URL
    const decoderJs = new TextDecoder();
    let helpersPatched = 0;
    for (const file of jsFiles) {
      const bytes = await this.fetchBytes(new URL(file, this.root), file);
      const { code, helper } = transformChunk(decoderJs.decode(bytes), file, jsFiles, runtimeMap);
      helpersPatched += helper ? 1 : 0;
      modules.set(file, dataUrl('text/javascript', strToU8(code)));
      this.onProgress((done += 1), total);
      await yieldToEventLoop();
    }

    // The entry is always packed, so exactly one chunk must be Vite's preload helper: a helper that was not
    // adapted would make the page reload itself forever on vite:preloadError.
    if (helpersPatched !== 1) {
      throw new Error(`Could not adapt Vite's preload helper: found ${helpersPatched} helper chunks, expected 1. Update patchPreloadHelper.`);
    }

    const group = (files: Iterable<string>): Group => {
      const list = [...files];
      return {
        imports: Object.fromEntries(list.filter(isJs).map((f) => [`vk:${baseName(f)}`, modules.get(f) as string])),
        css: list
          .filter(isCss)
          .map((f) => inlinedCss.get(f))
          .join('\n'),
      };
    };
    const sharedFiles = [...uses.keys()].filter(isShared);

    return {
      entry: `vk:${baseName(manifest.core.entry)}`,
      core: group(coreFiles),
      shared: {
        imports: group(sharedFiles.filter(isJs)).imports,
        css: Object.fromEntries(sharedFiles.filter(isCss).map((f) => [f, inlinedCss.get(f) as string])),
      },
      tools: paths.map((path) => {
        const files = toolFiles.get(path) ?? [];
        return {
          path,
          group: group(files.filter((f) => !isShared(f))),
          sharedImports: files.filter((f) => isShared(f) && isJs(f)).map((f) => `vk:${baseName(f)}`),
          sharedCss: files.filter((f) => isShared(f) && isCss(f)),
        };
      }),
      assets: {
        urls: Object.fromEntries([...runtimeUrls].filter(([key]) => key.startsWith('file:'))),
        workers: workerSources,
        workerAssetKeys,
      },
      finish: () => this.onProgress(total, total),
    };
  }
}

/** Rewrites one chunk so it runs from a data: URL inside the standalone page. */
function transformChunk(code: string, file: string, files: string[], assets: Map<string, string>): { code: string; helper: boolean } {
  const imported = runtimeAssetReferences(rewriteImports(code, files), assets);
  const rewritten = patchPreloadHelper(imported, file);
  const moduleUrl = JSON.stringify(`file:///virki-standalone/${file}`);
  // import.meta.url of a data: module is itself a data: URL, which cannot be the base of `new URL(rel, base)`.
  // A harmless fake file: base keeps that call working; anything that truly fetches through it can only fail.
  return {
    code: rewritten.replace(/import\.meta\.url/g, (match, offset: number, source: string) =>
      /^\s*=(?!=|>)/.test(source.slice(offset + match.length)) ? match : moduleUrl,
    ),
    helper: rewritten !== imported,
  };
}

// <head> of the standalone pages: the app shell's dark-mode bootstrap, minus everything network-dependent.
const SHELL_HEAD = `<meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#f1f5f9" />
    <title>Virki OS</title>
    <style>html{color-scheme:light}html.dark{color-scheme:dark}html,body{background-color:#f1f5f9}html.dark,html.dark body{background-color:#0e0f14}</style>
    <script>
      (function () {
        try {
          var mode = localStorage.getItem('vueuse-color-scheme') || 'dark';
          if (mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.documentElement.classList.add('dark');
            document.querySelector('meta[name="theme-color"]').setAttribute('content', '#0E0F14');
          }
        } catch (e) {}
      })();
    </script>`;

function toolHtml(path: string, entry: string, group: Group, assets: EmbeddedAssets): string {
  return `<!DOCTYPE html>
<html lang="${STANDALONE_HTML_LANG}">
  <head>
    ${SHELL_HEAD}
    <style>${group.css}</style>
    <script data-virki-assets>${assetBootstrapScript(assets)}</script>
    <script>window.__VIRKI_STANDALONE__=${scriptJson(path)}</script>
    <script type="importmap">${scriptJson({ imports: group.imports })}</script>
  </head>
  <body>
    <div id="app"></div>
    <script type="module">import ${scriptJson(entry)};</script>
  </body>
</html>
`;
}

// Classic script (works over file://) shared by every page of a zip. It registers the core modules and the
// core CSS, and exposes virkiBoot(), which a page calls with its own chunks: that builds the ONE import map
// of the page (core + shared files the tool needs + tool; a document may only have one in every browser we
// support) and then starts the app. Inserting the import map from script is allowed as long as it happens
// before the first module script is added, which is exactly the order here. virki-shared.js, when a page
// loads it, fills window.virkiShared before virkiBoot runs.
function coreScript(group: Group, assets: EmbeddedAssets): string {
  return `(function () {
  var imports = ${JSON.stringify(group.imports)};
  var shared = (window.virkiShared = { imports: {}, css: {} });
  var style = document.createElement('style');
  style.textContent = ${JSON.stringify(group.css)};
  document.head.appendChild(style);
  window.virkiBoot = function (tool) {
    window.__VIRKI_STANDALONE__ = tool.path;
    var all = {};
    for (var key in imports) all[key] = imports[key];
    (tool.shared || []).forEach(function (name) { all[name] = shared.imports[name]; });
    for (var own in tool.imports) all[own] = tool.imports[own];
    (tool.sharedCss || []).forEach(function (file) {
      var sheet = document.createElement('style');
      sheet.textContent = shared.css[file];
      document.head.appendChild(sheet);
    });
    var map = document.createElement('script');
    map.type = 'importmap';
    map.textContent = JSON.stringify({ imports: all });
    document.head.appendChild(map);
    var run = document.createElement('script');
    run.type = 'module';
    run.textContent = 'import ' + JSON.stringify(tool.entry) + ';';
    document.body.appendChild(run);
  };
})();
${assetBootstrapScript(assets)}`;
}

// Classic script with every non-core file that two or more tools of the zip use, loaded once per page.
function sharedScript(shared: Shared): string {
  return `(function () {
  var shared = window.virkiShared;
  var imports = ${JSON.stringify(shared.imports)};
  var css = ${JSON.stringify(shared.css)};
  for (var key in imports) shared.imports[key] = imports[key];
  for (var file in css) shared.css[file] = css[file];
})();
`;
}

function zippedToolHtml(tool: ToolBuilt, entry: string): string {
  const usesShared = tool.sharedImports.length > 0 || tool.sharedCss.length > 0;
  return `<!DOCTYPE html>
<html lang="${STANDALONE_HTML_LANG}">
  <head>
    ${SHELL_HEAD}
    <script src="${CORE_SCRIPT}"></script>${usesShared ? `\n    <script src="${SHARED_SCRIPT}"></script>` : ''}
    <style>${tool.group.css}</style>
  </head>
  <body>
    <div id="app"></div>
    <script>
      if (window.virkiBoot) {
        window.virkiBoot(${scriptJson({ path: tool.path, entry, imports: tool.group.imports, shared: tool.sharedImports, sharedCss: tool.sharedCss })});
      } else {
        document.body.textContent = 'Esta página precisa do arquivo ${CORE_SCRIPT} na mesma pasta.';
      }
    </script>
  </body>
</html>
`;
}

export async function packTool(path: string, onProgress: Progress, signal?: AbortSignal): Promise<Blob> {
  const packer = new Packer(signal, onProgress);
  const built = await packer.build([path]);
  const [tool] = built.tools;
  const group: Group = {
    imports: { ...built.core.imports, ...tool.group.imports },
    css: [built.core.css, tool.group.css].filter(Boolean).join('\n'),
  };
  const blob = new Blob([toolHtml(path, built.entry, group, built.assets)], { type: 'text/html;charset=utf-8' });
  if (blob.size > MAX_FILE_BYTES) {
    throw new FileSizeLimitError();
  }
  built.finish();
  return blob;
}

// fflate's async zip compresses off the main thread (workers), so the page stays responsive.
const zipAsync = (files: Record<string, Uint8Array>) =>
  new Promise<Uint8Array>((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data)));
  });

export async function packMany(paths: string[], onProgress: Progress, signal?: AbortSignal): Promise<Blob> {
  const packer = new Packer(signal, onProgress);
  const built = await packer.build(paths, 'zip');
  const used = new Set<string>();
  const files: Record<string, Uint8Array> = { [CORE_SCRIPT]: strToU8(coreScript(built.core, built.assets)) };
  if (Object.keys(built.shared.imports).length > 0 || Object.keys(built.shared.css).length > 0) {
    files[SHARED_SCRIPT] = strToU8(sharedScript(built.shared));
  }
  for (const tool of built.tools) {
    files[`${slugFor(tool.path, used)}.html`] = strToU8(zippedToolHtml(tool, built.entry));
  }
  const blob = new Blob([(await zipAsync(files)) as BlobPart], { type: 'application/zip' });
  if (blob.size > MAX_FILE_BYTES) {
    throw new FileSizeLimitError();
  }
  built.finish();
  return blob;
}
