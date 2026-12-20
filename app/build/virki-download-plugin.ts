import { dirname, isAbsolute, relative, resolve } from 'node:path';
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
  modules?: Record<string, unknown>;
  viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> };
};
type Bundle = Record<string, OutputEntry>;

export interface ClosureResult {
  files: string[];
  bytes: number;
  packable: boolean;
  reason?: { type: 'runtimeAsset'; asset: string } | { type: 'serverService' } | { type: 'internet' };
}

export interface ClosureOptions {
  /** Whether to follow the dynamic import of `file`. Default: always. */
  followDynamic?: (file: string) => boolean;
  /** Files already provided elsewhere (the shared core): not walked and not counted. */
  exclude?: ReadonlySet<string>;
  /** Whether to classify API routes in the closure as server-backed. Default: true. */
  detectServerService?: boolean;
}

export interface DownloadManifest {
  /** `entry` is the app's entry chunk: the standalone page imports it. */
  core: { files: string[]; bytes: number; entry: string };
  tools: Record<string, { files: string[]; bytes: number; packable: boolean; reason?: { type: 'runtimeAsset'; asset: string } | { type: 'serverService' } | { type: 'internet' } }>;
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
  const { followDynamic = () => true, exclude, detectServerService = true } = options;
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
  if (detectServerService && files.some((file) => bundle[file].type === 'chunk' && /api\/v1\//.test(bundle[file].code ?? ''))) {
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
  sourceId: string;
  pageSource?: string;
  engine?: string;
  requiresInternet?: boolean;
}

/** Tool route -> source module and page component, read from src/tools/<dir>/index.ts. */
function readToolSources(toolsDir: string): Map<string, ToolSource> {
  const map = new Map<string, ToolSource>();
  for (const dir of readdirSync(toolsDir)) {
    const indexFile = resolve(toolsDir, dir, 'index.ts');
    if (!existsSync(indexFile)) continue;
    const src = readFileSync(indexFile, 'utf8');
    const path = src.match(/\bpath:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const component = src.match(/component:\s*\(\)\s*=>\s*import\(\s*['"`]\.\/([^'"`]+)['"`]\s*\)/)?.[1];
    const id = src.match(/\bdefine(?:Vk|Net)Tool\s*\(\s*\{[\s\S]*?\bid:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const template = src.match(/\btemplate:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const engine = src.match(/\bengine:\s*['"`]([^'"`]+)['"`]/)?.[1];
    const requiresInternet = /\brequiresInternet\s*:/.test(src) || /\bdefineNetTool\s*\(/.test(src);
    if (path && component) {
      map.set(path, { facade: `/src/tools/${dir}/${component}`, sourceId: resolve(toolsDir, dir, component), engine, requiresInternet });
    }
    else if (id) {
      const templateName = template ? `${template[0].toUpperCase()}${template.slice(1)}` : undefined;
      map.set(`/${id}`, {
        facade: `/src/tools/${dir}/index.ts`,
        sourceId: indexFile,
        pageSource: component
          ? resolve(toolsDir, dir, component)
          : templateName
            ? resolve(toolsDir, '../virki/templates', `Template${templateName}.vue`)
            : undefined,
        engine,
        requiresInternet,
      });
    }
  }
  return map;
}

function referencesFromCode(code: string): Set<string> {
  const references = new Set<string>();
  const pattern = /(["'`])((?:\.{1,2}\/|\/)?(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:wasm|m?js|json|bin|data|mem|pb|onnx|traineddata(?:\.gz)?|woff2?|ttf|otf|png|jpe?g|svg|bcmap|gz)(?:[?#][^"'`\s]*)?)\1/gi;
  for (const match of code.matchAll(pattern)) {
    const reference = match[2];
    // Public runtime assets have a root-relative URL. Bare names such as
    // "application/vnd.apache.thrift.json" are MIME types, not files.
    if (!reference.startsWith('/')) continue;
    const path = reference.split(/[?#]/, 1)[0].replace(/^\/+/, '');
    if (!path.split('/').includes('..')) references.add(path);
  }
  return references;
}

interface ModuleInfoForDownload {
  code?: string | null;
  importedIds?: string[];
  dynamicallyImportedIds?: string[];
}

function normalizedModuleId(id: string): string {
  return id.replaceAll('\\', '/').split('?')[0];
}

function moduleChunkResolver(bundle: Bundle): (moduleId: string) => string[] {
  const exactChunksByModule = new Map<string, Set<string>>();
  const fallbackChunksByModule = new Map<string, Set<string>>();
  const add = (index: Map<string, Set<string>>, id: string, file: string) => {
    let files = index.get(id);
    if (!files) {
      files = new Set<string>();
      index.set(id, files);
    }
    files.add(file);
  };
  const addModule = (id: string, file: string) => {
    const exact = id.replaceAll('\\', '/');
    if (!exact) return;
    const normalized = normalizedModuleId(exact);

    // Preserve query variants first: Vite can emit a separate ?url wrapper for each transformed module.
    // Keep every matching chunk because one source module can appear in more than one output chunk.
    for (const [index, moduleId] of [[exactChunksByModule, exact], [fallbackChunksByModule, normalized]] as const) {
      add(index, moduleId, file);
      // Index path suffixes too, preserving matching if checkout roots differ.
      for (let slash = moduleId.indexOf('/'); slash !== -1; slash = moduleId.indexOf('/', slash + 1)) {
        const suffix = moduleId.slice(slash);
        add(index, suffix, file);
        add(index, suffix.slice(1), file);
      }
    }
  };

  for (const [file, entry] of Object.entries(bundle)) {
    if (entry.type !== 'chunk') continue;
    if (entry.facadeModuleId) addModule(entry.facadeModuleId, file);
    for (const id of Object.keys(entry.modules ?? {})) addModule(id, file);
  }

  return moduleId => {
    const exact = moduleId.replaceAll('\\', '/');
    const exactMatches = exactChunksByModule.get(exact);
    if (exactMatches?.size) return [...exactMatches];
    return [...(fallbackChunksByModule.get(normalizedModuleId(exact)) ?? [])];
  };
}

function toolModuleGraph(
  getModuleInfo: (id: string) => ModuleInfoForDownload | null,
  roots: string[],
  toolsDir: string,
  toolDir: string,
): { ids: string[]; implementationCodes: string[]; assetReferenceCodes: Map<string, string> } {
  const ids = new Set<string>();
  const implementationCodes = new Set<string>();
  const assetReferenceCodes = new Map<string, string>();
  const seenPageIds = new Set<string>();
  const seenImplementationIds = new Set<string>();
  const moduleInfoCache = new Map<string, ModuleInfoForDownload | null>();
  const normalizedToolsDir = toolsDir.replaceAll('\\', '/').replace(/\/$/, '');
  const normalizedToolDir = toolDir.replaceAll('\\', '/').replace(/\/$/, '');
  const isUnrelatedToolModule = (id: string) => {
    const normalized = normalizedModuleId(id);
    if (!normalized.startsWith(`${normalizedToolsDir}/`)) return false;
    const pathWithinTools = normalized.slice(normalizedToolsDir.length + 1);
    const firstSegment = pathWithinTools.split('/')[0];
    if (pathWithinTools === 'index.ts' || pathWithinTools === 'tools.store.ts') return true;
    if (!pathWithinTools.includes('/')) return false;
    return !normalized.startsWith(`${normalizedToolDir}/`) && !firstSegment.startsWith('_');
  };
  const pending = roots.map((id, index) => ({ id, implementation: index === 0 }));
  while (pending.length) {
    const next = pending.pop();
    const id = next?.id;
    if (!id || !next) continue;
    const seen = next.implementation ? seenImplementationIds : seenPageIds;
    if (seen.has(id)) continue;
    seen.add(id);
    ids.add(id);
    let info = moduleInfoCache.get(id);
    if (!moduleInfoCache.has(id)) {
      info = getModuleInfo(id);
      moduleInfoCache.set(id, info);
    }
    if (!info) continue;
    if (info.code) {
      const normalizedId = normalizedModuleId(id);
      assetReferenceCodes.set(normalizedId, info.code);
      if (next.implementation && normalizedId.startsWith(`${normalizedToolsDir}/`)) implementationCodes.add(info.code);
    }
    // defineVkTool selects one page template at runtime. The caller adds that page explicitly;
    // following this shared factory would incorrectly include all seven templates for every tool.
    if (/\/virki\/kit\/define-vk-tool\.ts$|\/virki\/templates\/index\.ts$/.test(normalizedModuleId(id))) continue;
    // The shared i18n plugin imports every tool locale. Standalone locale chunks are tracked
    // separately, so traversing its app-wide graph would pull unrelated routes into each tool.
    if (/\/plugins\/i18n\.plugin\.ts$/.test(normalizedModuleId(id))) continue;
    // A shared page or helper can reach the global tools registry; sibling tool modules are not part of this closure.
    const allowedImports = (ids: string[]) => ids.filter(id => !isUnrelatedToolModule(id));
    pending.push(...allowedImports(info.importedIds ?? []).map(id => ({ id, implementation: next.implementation })));
    pending.push(...allowedImports(info.dynamicallyImportedIds ?? []).map(id => ({ id, implementation: next.implementation })));
  }
  return { ids: [...ids], implementationCodes: [...implementationCodes], assetReferenceCodes };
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
      const bundle: Bundle = { ...(rawBundle as unknown as Bundle) };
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
      const facadeFor = (srcPath: string) => [...byFacade].find(([id]) => normalizedModuleId(id).endsWith(srcPath))?.[1];
      const chunkForModule = moduleChunkResolver(bundle);
      const engineUrls = engineAssetUrls();
      const sourceToolsDir = resolve(toolsDir).replaceAll('\\', '/');

      const tools: DownloadManifest['tools'] = {};
      for (const [path, toolSource] of readToolSources(toolsDir)) {
        const getModuleInfo = typeof this.getModuleInfo === 'function' ? (id: string) => this.getModuleInfo(id) : () => null;
        const graph = toolModuleGraph(
          getModuleInfo,
          [toolSource.sourceId, ...(toolSource.pageSource ? [toolSource.pageSource] : [])],
          sourceToolsDir,
          dirname(toolSource.sourceId),
        );
        const chunkFiles = new Set<string>();
        const sourceChunk = facadeFor(toolSource.facade);
        if (sourceChunk) chunkFiles.add(sourceChunk);
        else {
          for (const file of chunkForModule(toolSource.sourceId)) chunkFiles.add(file);
        }
        for (const id of graph.ids) {
          for (const file of chunkForModule(id)) chunkFiles.add(file);
        }
        if (!chunkFiles.size) {
          this.warn(`virki:download-manifest: no chunk found for tool ${path} (${toolSource.facade})`);
          continue;
        }
        const files = new Set<string>();
        const usesServerService = graph.implementationCodes.some((code) => /api\/v1\//.test(code));
        const requiresInternet = toolSource.requiresInternet || graph.implementationCodes.some((code) => /\brequiresInternet\s*:/.test(code));
        let reason: ClosureResult['reason'] = usesServerService ? { type: 'serverService' } : undefined;
        let packable = !reason;
        for (const chunkFile of chunkFiles) {
          // Module reachability above is tool-specific; chunk dynamicImports can union unrelated routes after chunk sharing.
          const closure = toolClosure(bundle, chunkFile, {
            exclude: coreFiles,
            detectServerService: false,
            followDynamic: file => chunkFiles.has(file),
          });
          for (const file of closure.files) files.add(file);
          if (!closure.packable) {
            packable = false;
            reason ??= closure.reason;
          }
        }
        let missingRuntimeAsset: string | undefined;
        const publicAssets = new Set<string>();
        // Read the Vite module graph: emitted shared chunks can contain unrelated siblings' runtime URLs.
        for (const [id, code] of graph.assetReferenceCodes) {
          if (/\/virki\/kit\/engines\.ts$/.test(id)) continue;
          for (const file of referencesFromCode(code)) publicAssets.add(file);
        }
        if (toolSource.engine) {
          const engineUrl = engineUrls.get(toolSource.engine);
          const path = engineUrl?.split(/[?#]/)[0].replace(/^\/+/, '');
          if (path && /\.[A-Za-z0-9]{2,8}$/.test(path)) publicAssets.add(path);
        }
        for (const file of publicAssets) {
          if (files.has(file)) continue;
          const runtimeReason = unpackableReason(file);
          if (runtimeReason) {
            packable = false;
            reason ??= runtimeReason;
          }
          const assetPath = resolve(outputDir, file);
          const relativePath = relative(resolve(outputDir), assetPath);
          if (isAbsolute(relativePath) || relativePath.startsWith('..')) continue;
          if (!existsSync(assetPath)) {
            missingRuntimeAsset ??= file.split('/').pop() ?? file;
            continue;
          }
          const source = readFileSync(assetPath);
          bundle[file] = { type: 'asset', source };
          files.add(file);
        }
        reason ??= missingRuntimeAsset ? { type: 'runtimeAsset', asset: missingRuntimeAsset } : undefined;
        packable &&= !missingRuntimeAsset;
        if (requiresInternet) {
          packable = false;
          reason ??= { type: 'internet' };
        }
        const toolFiles = [...files];
        const bytes = toolFiles.reduce((sum, file) => sum + sizeOf(bundle[file]), 0);
        tools[path] = packable ? { files: toolFiles, bytes, packable } : { files: toolFiles, bytes, packable, reason };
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
