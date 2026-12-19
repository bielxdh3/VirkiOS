import { isAbsolute, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { STANDALONE_LOCALE } from '../src/virki/download/standalone';

// Vite aliases node:fs while bundling browser tests; this build-only plugin always needs the real Node implementation.
const { existsSync, readdirSync, readFileSync, writeFileSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');

type OutputEntry = {
  type: 'chunk' | 'asset';
  code?: string;
  source?: string | Uint8Array;
  imports?: string[];
  dynamicImports?: string[];
  isEntry?: boolean;
  fileName?: string;
  facadeModuleId?: string | null;
  viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> };
};
type Bundle = Record<string, OutputEntry>;

export interface ClosureResult {
  files: string[];
  bytes: number;
  packable: boolean;
  reason?: { type: 'runtimeAsset'; asset: string } | { type: 'serverService' };
}

export interface ClosureOptions {
  /** Whether to follow the dynamic import of `file`. Default: always. */
  followDynamic?: (file: string) => boolean;
  /** Files already provided elsewhere (the shared core): not walked and not counted. */
  exclude?: ReadonlySet<string>;
}

export interface DownloadManifest {
  /** `entry` is the app's entry chunk: the standalone page imports it. */
  core: { files: string[]; bytes: number; entry: string };
  tools: Record<string, { files: string[]; bytes: number; packable: boolean; reason?: { type: 'runtimeAsset'; asset: string } | { type: 'serverService' } }>;
  /** Extra files per locale (core excluded): a standalone page ships these so its UI is not English. */
  locales: Record<string, { files: string[]; bytes: number }>;
  /** Bundle chunks are modules; JS assets emitted for `?url` imports must be embedded as runtime assets instead. */
  moduleFiles: string[];
  /** Size in bytes of every file listed above: lets the UI add up the UNION of files without double counting. */
  sizes: Record<string, number>;
}

// Locales the standalone page needs (it opens in pt, see src/plugins/i18n.plugin.ts).
const STANDALONE_LOCALES = [STANDALONE_LOCALE];

/**
 * Chunks holding the messages of `locale`: i18n.plugin turns `import.meta.glob('.../locales/*.yml')` into
 * `"../../locales/pt.yml":()=>...import(`./virtual_intlify-i18n-3-x.js`)`, one entry per base file and per tool.
 * Returns bundle file names (empty when the locale has no files).
 */
export function localeChunks(bundle: Bundle, locale: string): string[] {
  const quote = '["\'`]';
  const pattern = new RegExp(
    `${quote}[^"'\`]*/locales/${locale}\\.yml${quote}\\s*:\\s*\\(\\)\\s*=>[^,]*?import\\(\\s*${quote}\\./([^"'\`]+\\.js)${quote}`,
    'g',
  );
  const found = new Set<string>();
  for (const [file, entry] of Object.entries(bundle)) {
    if (entry.type !== 'chunk' || !entry.code?.includes(`/locales/${locale}.yml`)) continue;
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : '';
    for (const match of entry.code.matchAll(pattern)) {
      if (bundle[dir + match[1]]) found.add(dir + match[1]);
    }
  }
  return [...found];
}

// Large external models stay outside standalone HTML. Other build outputs can be inlined as data URLs.
const BINARY_EXT = /\.(onnx|traineddata|traineddata\.gz)$/i;

// Web Workers are emitted as assets and are started from Blob URLs by the standalone bootstrap.
const WORKER_FILE = /\.mjs$|(^|\/)[^/]*(?:\.worker|worker)[-.][^/]*$/i;

function sizeOf(entry: OutputEntry): number {
  const content = entry.type === 'chunk' ? entry.code : entry.source;
  if (typeof content === 'string') return Buffer.byteLength(content);
  return content?.length ?? 0;
}

/** Size of each of `files` that exists in the bundle. */
export function fileSizes(bundle: Bundle, files: Iterable<string>): Record<string, number> {
  const sizes: Record<string, number> = {};
  for (const file of files) if (bundle[file]) sizes[file] = sizeOf(bundle[file]);
  return sizes;
}

function unpackableReason(file: string): ClosureResult['reason'] {
  if (!WORKER_FILE.test(file) && BINARY_EXT.test(file)) return { type: 'runtimeAsset', asset: file.split('/').pop() ?? file };
  return undefined;
}

/** Every file (chunks, CSS, assets) reachable from `entryFileName` through static and dynamic imports. */
export function toolClosure(bundle: Bundle, entryFileName: string, options: ClosureOptions = {}): ClosureResult {
  const { followDynamic = () => true, exclude } = options;
  const seen = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file) || exclude?.has(file)) return;
    const entry = bundle[file];
    if (!entry) return;
    seen.add(file);
    if (entry.type !== 'chunk') return;
    for (const imp of entry.imports ?? []) walk(imp);
    for (const imp of entry.dynamicImports ?? []) if (followDynamic(imp)) walk(imp);
    for (const css of entry.viteMetadata?.importedCss ?? []) walk(css);
    for (const asset of entry.viteMetadata?.importedAssets ?? []) walk(asset);
  };
  walk(entryFileName);

  const files = [...seen];
  const bytes = files.reduce((sum, f) => sum + sizeOf(bundle[f]), 0);
  if (files.some((file) => bundle[file].type === 'chunk' && /api\/v1\//.test(bundle[file].code ?? ''))) {
    return { files, bytes, packable: false, reason: { type: 'serverService' } };
  }
  const blocker = files.map(unpackableReason).find(Boolean);
  return blocker ? { files, bytes, packable: false, reason: blocker } : { files, bytes, packable: true };
}

// Dynamic imports the app awaits at startup (top-level await in tools/index.ts): they ship with the core.
const STARTUP_NAMES = ['tools-settings', 'VueMarkdown'];
const startupPattern = (names: string[]) => new RegExp(`(^|/)(${names.join('|')})-[\\w-]+\\.js$`);
const STARTUP_DYNAMIC = startupPattern(STARTUP_NAMES);

/** Expected startup chunks that no file in the bundle matches (a rename would silently shrink the core). */
export function missingStartupChunks(bundle: Bundle): string[] {
  const files = Object.keys(bundle);
  return STARTUP_NAMES.filter((name) => !files.some((f) => startupPattern([name]).test(f)));
}

interface ToolSource {
  facade: string;
  engine?: string;
}

/** Tool route -> facade and optional engine, read from src/tools/<dir>/index.ts. */
function readToolSources(toolsDir: string): Map<string, ToolSource> {
  const map = new Map<string, ToolSource>();
  for (const dir of readdirSync(toolsDir)) {
    const indexFile = resolve(toolsDir, dir, 'index.ts');
    if (!existsSync(indexFile)) continue;
    const src = readFileSync(indexFile, 'utf8');
    const path = src.match(/\bpath:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const component = src.match(/component:\s*\(\)\s*=>\s*import\(\s*['"`]\.\/([^'"`]+)['"`]\s*\)/)?.[1];
    const id = src.match(/\bdefineVkTool\s*\(\s*\{[\s\S]*?\bid:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const engine = src.match(/\bengine:\s*['"`]([^'"`]+)['"`]/)?.[1];
    if (path && component) map.set(path, { facade: `/src/tools/${dir}/${component}`, engine });
    else if (id) map.set(`/${id}`, { facade: `/src/tools/${dir}/index.ts`, engine });
  }
  return map;
}

function publicAssetReferences(bundle: Bundle, files: string[]): Set<string> {
  const references = new Set<string>();
  const pattern = /(["'`])((?:\.{1,2}\/|\/)?(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:wasm|m?js|json|bin|data|mem|pb|onnx|traineddata(?:\.gz)?|woff2?|ttf|otf|png|jpe?g|svg|bcmap|gz))\1/gi;
  for (const file of files) {
    const entry = bundle[file];
    const code = entry.type === 'chunk'
      ? entry.code ?? ''
      : typeof entry.source === 'string'
        ? entry.source
        : entry.source
          ? new TextDecoder().decode(entry.source)
          : '';
    for (const match of code.matchAll(pattern)) {
      const reference = match[2];
      // Relative JavaScript specifiers are already represented in Rollup's import graph. Only root-relative
      // JavaScript URLs can be public runtime assets, such as the age wasm_exec.js loader.
      if (/\.m?js$/i.test(reference) && !reference.startsWith('/')) continue;
      const path = reference.replace(/^\/+/, '').replace(/^\.\//, '');
      if (!path.split('/').includes('..')) references.add(path);
    }
  }
  return references;
}

function engineAssetUrls(): Map<string, string> {
  const source = readFileSync(resolve(import.meta.dirname, '../src/virki/kit/engines.ts'), 'utf8');
  const urls = new Map<string, string>();
  const pattern = /^\s*([\w-]+):\s*\{\s*url:\s*['"`]([^'"`]+)['"`]/gm;
  for (const match of source.matchAll(pattern)) urls.set(match[1], match[2]);
  return urls;
}

export function virkiDownloadManifest(toolsDir = resolve(import.meta.dirname, '../src/tools')): Plugin {
  return {
    name: 'virki:download-manifest',
    enforce: 'post',
    apply: 'build',
    writeBundle(outputOptions, rawBundle) {
      const outputDir = outputOptions.dir;
      if (!outputDir) {
        throw new Error('virki:download-manifest: Vite did not provide the final output directory');
      }
      const bundle = rawBundle as unknown as Bundle;
      const entryFile = Object.keys(bundle).find((f) => bundle[f].type === 'chunk' && bundle[f].isEntry);
      if (!entryFile) throw new Error('virki:download-manifest: no entry chunk in the bundle');

      const missing = missingStartupChunks(bundle);
      if (missing.length) {
        throw new Error(`virki:download-manifest: startup chunk(s) not found in the bundle: ${missing.join(', ')}. Update STARTUP_NAMES.`);
      }

      const core = toolClosure(bundle, entryFile, { followDynamic: (f) => STARTUP_DYNAMIC.test(f) });
      const coreFiles = new Set(core.files);

      const byFacade = new Map<string, string>();
      for (const [file, entry] of Object.entries(bundle)) {
        if (entry.type === 'chunk' && entry.facadeModuleId) byFacade.set(entry.facadeModuleId.replaceAll('\\', '/'), file);
      }
      const facadeFor = (srcPath: string) => [...byFacade].find(([id]) => id.endsWith(srcPath))?.[1];
      const engineUrls = engineAssetUrls();

      const tools: DownloadManifest['tools'] = {};
      for (const [path, toolSource] of readToolSources(toolsDir)) {
        const chunkFile = facadeFor(toolSource.facade);
        if (!chunkFile) {
          this.warn(`virki:download-manifest: no chunk found for tool ${path} (${toolSource.facade})`);
          continue;
        }
        const closure = toolClosure(bundle, chunkFile, { exclude: coreFiles });
        const files = [...closure.files];
        let bytes = closure.bytes;
        let missingRuntimeAsset: string | undefined;
        const publicAssets = publicAssetReferences(bundle, closure.files);
        if (toolSource.engine) {
          const engineUrl = engineUrls.get(toolSource.engine);
          const path = engineUrl?.split(/[?#]/)[0].replace(/^\/+/, '');
          if (path && /\.[A-Za-z0-9]{2,8}$/.test(path)) publicAssets.add(path);
        }
        for (const file of publicAssets) {
          if (files.includes(file)) continue;
          const assetPath = resolve(outputDir, file);
          const relativePath = relative(resolve(outputDir), assetPath);
          if (isAbsolute(relativePath) || relativePath.startsWith('..')) continue;
          if (!existsSync(assetPath)) {
            missingRuntimeAsset ??= file.split('/').pop() ?? file;
            continue;
          }
          const source = readFileSync(assetPath);
          bundle[file] = { type: 'asset', source };
          files.push(file);
          bytes += source.length;
        }
        const reason = closure.reason ?? (missingRuntimeAsset ? { type: 'runtimeAsset' as const, asset: missingRuntimeAsset } : undefined);
        const packable = closure.packable && !missingRuntimeAsset;
        tools[path] = packable ? { files, bytes, packable } : { files, bytes, packable, reason };
      }

      const locales: DownloadManifest['locales'] = {};
      for (const locale of STANDALONE_LOCALES) {
        const chunks = localeChunks(bundle, locale);
        if (!chunks.length) throw new Error(`virki:download-manifest: no message chunk found for locale "${locale}"`);
        const files = new Set<string>();
        for (const chunk of chunks) for (const f of toolClosure(bundle, chunk, { exclude: coreFiles }).files) files.add(f);
        locales[locale] = { files: [...files], bytes: [...files].reduce((sum, f) => sum + sizeOf(bundle[f]), 0) };
      }

      const listed = new Set<string>([...core.files, ...Object.values(tools).flatMap((t) => t.files), ...Object.values(locales).flatMap((l) => l.files)]);
      const moduleFiles = [...listed].filter((file) => bundle[file]?.type === 'chunk');
      const manifest: DownloadManifest = { core: { files: core.files, bytes: core.bytes, entry: entryFile }, tools, locales, moduleFiles, sizes: fileSizes(bundle, listed) };
      const missingOutputFiles = [...new Set([...listed, entryFile])].filter((file) => !existsSync(resolve(outputDir, file)));
      if (missingOutputFiles.length) {
        throw new Error(`virki:download-manifest: final Vite output is missing manifest file(s): ${missingOutputFiles.join(', ')}`);
      }
      // Write after Rollup/Rolldown has flushed its final assets so this manifest cannot point at a stale bundle graph.
      writeFileSync(resolve(outputDir, 'virki-download.json'), JSON.stringify(manifest));
    },
  };
}
