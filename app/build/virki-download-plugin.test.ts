const { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } = globalThis.process.getBuiltinModule('node:fs');
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileSizes, localeChunks, missingStartupChunks, toolClosure, virkiDownloadManifest } from './virki-download-plugin';

type Bundle = Parameters<typeof toolClosure>[0];

const chunk = (code: string, extra: Record<string, unknown> = {}) =>
  ({ type: 'chunk', code, imports: [], dynamicImports: [], viteMetadata: undefined, ...extra }) as unknown as Bundle[string];
const asset = (source: string | Uint8Array) => ({ type: 'asset', source }) as unknown as Bundle[string];

function moduleId(path: string) {
  return resolve(path).replaceAll('\\', '/');
}

function outputFixture(root: string, omit?: string) {
  const toolsDir = join(root, 'tools');
  mkdirSync(join(toolsDir, 'sample'), { recursive: true });
  writeFileSync(
    join(toolsDir, 'sample', 'index.ts'),
    "export const tool = defineTool({ path: '/sample', component: () => import('./sample.vue') });",
  );
  mkdirSync(join(toolsDir, 'pdf-to-epub'), { recursive: true });
  writeFileSync(join(toolsDir, 'pdf-to-epub', 'index.ts'), "export const tool = defineVkTool({ id: 'pdf-to-epub', template: 'arquivos' });");
  mkdirSync(join(toolsDir, 'image-compress'), { recursive: true });
  writeFileSync(join(toolsDir, 'image-compress', 'index.ts'), "export const tool = defineVkTool({ id: 'image-compress', template: 'arquivos' });");
  mkdirSync(join(toolsDir, 'network-tool'), { recursive: true });
  writeFileSync(join(toolsDir, 'network-tool', 'index.ts'), "export const tool = defineNetTool({ id: 'network-tool', template: 'texto' });");
  mkdirSync(join(toolsDir, 'internet-config-tool'), { recursive: true });
  writeFileSync(join(toolsDir, 'internet-config-tool', 'index.ts'), "export const tool = defineVkTool({ id: 'internet-config-tool', template: 'texto', requiresInternet: true });");
  const toolModules = ['pdf-to-epub', 'pandoc-converter', 'image-compress', 'network-tool', 'internet-config-tool'].map((name) => moduleId(join(toolsDir, name, 'index.ts')));
  const templateModule = moduleId(resolve(toolsDir, '../virki/templates/TemplateArquivos.vue'));
  const textTemplateModule = moduleId(resolve(toolsDir, '../virki/templates/TemplateTexto.vue'));
  mkdirSync(join(toolsDir, 'pandoc-converter'), { recursive: true });
  writeFileSync(join(toolsDir, 'pandoc-converter', 'index.ts'), "export const tool = defineVkTool({ id: 'pandoc-converter', engine: 'pandoc' });");
  mkdirSync(join(toolsDir, 'ping'), { recursive: true });
  writeFileSync(join(toolsDir, 'ping', 'index.ts'), "export const tool = defineTool({ path: '/ping', component: () => import('./ping.vue') });");

  const bundle: Bundle = {
    'assets/index.js': chunk('entry', {
      isEntry: true,
      dynamicImports: ['assets/tools-settings-a.js', 'assets/VueMarkdown-b.js'],
      modules: Object.fromEntries(toolModules.map((id) => [id, {}])),
    }),
    'assets/tools-settings-a.js': chunk('settings'),
    'assets/VueMarkdown-b.js': chunk('markdown'),
    'assets/i18n.js': chunk(
      'const m={"../../locales/pt.yml":()=>a(()=>import("./virtual_intlify-i18n-pt.js").then(e=>e.default),[],import.meta.url)};',
    ),
    'assets/virtual_intlify-i18n-pt.js': chunk('locale'),
    'assets/sample.js': chunk('const wasm="/age-wasm/age.wasm?url";const worker="/age-wasm/wasm_exec.js?url";const library="/assets/library.js";const mime="application/vnd.apache.thrift.json";', {
      facadeModuleId: '/repo/src/tools/sample/sample.vue',
      viteMetadata: { importedCss: new Set(), importedAssets: new Set(['assets/library.js', 'assets/worker.mjs']) },
    }),
    'assets/template-arquivos.js': chunk('export default function TemplateArquivos() {}', { modules: { [templateModule]: {} } }),
    'assets/template-texto.js': chunk('export default function TemplateTexto() {}', { modules: { [textTemplateModule]: {} } }),
    'assets/ping.js': chunk('fetch("/api/v1/ping")', {
      facadeModuleId: '/repo/src/tools/ping/ping.vue',
    }),
    'assets/worker.mjs': asset('self.onmessage=()=>{}'),
    'assets/library.js': asset('self.onmessage=()=>{}'),
  };
  const outputDir = join(root, 'dist');
  for (const [file, entry] of Object.entries(bundle)) {
    if (file === omit) continue;
    const path = resolve(outputDir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, entry.type === 'chunk' ? entry.code ?? '' : entry.source ?? '');
  }
  for (const [file, content] of [['age-wasm/age.wasm', new Uint8Array([0, 97, 115, 109])], ['age-wasm/wasm_exec.js', 'globalThis.Go = function () {};']] as const) {
    const path = resolve(outputDir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  const imageWorker = resolve(outputDir, 'assets/browser-image-compression.js');
  mkdirSync(dirname(imageWorker), { recursive: true });
  writeFileSync(imageWorker, 'self.onmessage=()=>{}');
  return { outputDir, toolsDir, bundle };
}

function pluginContext(toolsDir: string) {
  const sample = moduleId(join(toolsDir, 'sample', 'sample.vue'));
  const index = moduleId(join(toolsDir, 'image-compress', 'index.ts'));
  const service = moduleId(join(toolsDir, 'image-compress', 'service.ts'));
  const ping = moduleId(join(toolsDir, 'ping', 'ping.vue'));
  return {
    getModuleInfo(id: string) {
      const normalized = moduleId(id);
      if (normalized === sample) {
        return {
          code: 'const wasm="/age-wasm/age.wasm?url";const worker="/age-wasm/wasm_exec.js?url";const library="/assets/library.js";const mime="application/vnd.apache.thrift.json";',
          importedIds: [],
          dynamicallyImportedIds: [],
        };
      }
      if (normalized === ping) {
        return { code: 'fetch("/api/v1/ping")', importedIds: [], dynamicallyImportedIds: [] };
      }
      if (normalized === index) {
        return { code: "defineVkTool({ id: 'image-compress', template: 'arquivos' });", importedIds: [service], dynamicallyImportedIds: [] };
      }
      if (normalized === service) {
        return { code: 'new Worker("/assets/browser-image-compression.js");', importedIds: [], dynamicallyImportedIds: [] };
      }
      return null;
    },
  };
}

function writeBundleHandler(plugin: ReturnType<typeof virkiDownloadManifest>) {
  const hook = plugin.writeBundle;
  return typeof hook === 'function' ? hook : hook?.handler;
}

describe('virkiDownloadManifest final output', () => {
  it('includes PDF to EPUB declared via defineVkTool as packable', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-epub-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pdf-to-epub']?.packable).toBe(true);
      expect(manifest.tools['/pdf-to-epub']?.files).toContain('assets/template-arquivos.js');
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('includes the selected PDF.js ?url wrapper when the worker module is emitted in multiple chunks', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-pdf-worker-url-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const pdfIndex = moduleId(join(toolsDir, 'pdf-to-epub', 'index.ts'));
      const pdfService = moduleId(join(toolsDir, 'pdf-to-epub', 'service.ts'));
      const pdfWorkerUrl = `${moduleId(join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.mjs'))}?url`;
      const pdfWorkerAlternateUrl = `${pdfWorkerUrl}&used`;
      const workerWrapper = 'assets/pdf.worker-hEmrubJl.js';
      const alternateWorkerWrapper = 'assets/pdf.worker-C6aWjhkr.js';
      const workerAsset = 'assets/pdf.worker-BgryrOlp.mjs';

      bundle['assets/pdf-to-epub-service.js'] = chunk('import("./pdf.worker-hEmrubJl.js")', {
        dynamicImports: [workerWrapper],
        modules: { [pdfService]: {} },
      });
      bundle[alternateWorkerWrapper] = chunk('export default new URL("pdf.worker-BgryrOlp.mjs", import.meta.url).href', {
        modules: { [pdfWorkerAlternateUrl]: {} },
        viteMetadata: { importedCss: new Set(), importedAssets: new Set([workerAsset]) },
      });
      bundle[workerWrapper] = chunk('export default new URL("pdf.worker-BgryrOlp.mjs", import.meta.url).href', {
        modules: { [pdfWorkerUrl]: {} },
        viteMetadata: { importedCss: new Set(), importedAssets: new Set([workerAsset]) },
      });
      bundle[workerAsset] = asset('self.onmessage=()=>{}');
      for (const file of [
        'assets/pdf-to-epub-service.js',
        alternateWorkerWrapper,
        workerWrapper,
        workerAsset,
      ]) {
        const entry = bundle[file];
        if (!entry) throw new Error(`Missing fixture entry ${file}`);
        const path = resolve(outputDir, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, entry.type === 'chunk' ? entry.code ?? '' : entry.source ?? '');
      }

      const context = pluginContext(toolsDir);
      const getModuleInfo = context.getModuleInfo;
      context.getModuleInfo = (id: string) => {
        const normalized = id.replaceAll('\\', '/');
        if (normalized === pdfIndex) {
          return { code: 'pdf tool', importedIds: [pdfService], dynamicallyImportedIds: [] };
        }
        if (normalized === pdfService) {
          return { code: 'pdf service', importedIds: [], dynamicallyImportedIds: [pdfWorkerUrl] };
        }
        if (normalized === pdfWorkerUrl || normalized === pdfWorkerAlternateUrl) {
          return { code: 'PDF.js worker URL wrapper', importedIds: [], dynamicallyImportedIds: [] };
        }
        return getModuleInfo(id);
      };

      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(context as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pdf-to-epub']?.files).toContain(workerWrapper);
      expect(manifest.tools['/pdf-to-epub']?.files).toContain(workerAsset);
      expect(manifest.moduleFiles).toContain(workerWrapper);
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps shared template registry and engine assets out of the selected tool closure', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-unrelated-dynamic-tool-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const template = bundle['assets/template-arquivos.js'];
      if (template.type !== 'chunk') throw new Error('Expected the file template chunk');
      template.code = 'const unrelatedAsset="/keybindings.json";export default function TemplateArquivos() {}';
      const pdfIndex = moduleId(join(toolsDir, 'pdf-to-epub', 'index.ts'));
      const templateModule = moduleId(resolve(toolsDir, '../virki/templates/TemplateArquivos.vue'));
      const pdfWorkerModule = moduleId(join(toolsDir, 'pdf-to-epub', 'pdf.worker.mjs'));
      const ocrModule = moduleId(join(toolsDir, 'ocr-image', 'ocr-image.vue'));
      const toolsIndexModule = moduleId(join(toolsDir, 'index.ts'));
      const enginesModule = moduleId(resolve(toolsDir, '../virki/kit/engines.ts'));

      // The shared template reaches the global registry, whose eager glob includes sibling tool modules.
      template.dynamicImports = ['assets/ocr-image.js', 'assets/pdf.worker-pdf-to-epub.mjs'];
      bundle['assets/ocr-image.js'] = chunk('const data="assets/eng.traineddata.gz";', {
        modules: { [ocrModule]: {} },
        viteMetadata: { importedCss: new Set(), importedAssets: new Set(['assets/eng.traineddata.gz']) },
      });
      bundle['assets/pdf.worker-pdf-to-epub.mjs'] = chunk('self.onmessage=()=>{}', { modules: { [pdfWorkerModule]: {} } });
      bundle['assets/eng.traineddata.gz'] = asset(new Uint8Array([1, 2, 3]));
      writeFileSync(join(outputDir, 'assets', 'ocr-image.js'), 'const data="assets/eng.traineddata.gz";');
      writeFileSync(join(outputDir, 'assets', 'pdf.worker-pdf-to-epub.mjs'), 'self.onmessage=()=>{}');
      writeFileSync(join(outputDir, 'assets', 'eng.traineddata.gz'), new Uint8Array([1, 2, 3]));

      const context = pluginContext(toolsDir);
      const getModuleInfo = context.getModuleInfo;
      context.getModuleInfo = (id: string) => {
        const normalized = moduleId(id);
        if (normalized === pdfIndex) {
          return { code: 'pdf tool', importedIds: [], dynamicallyImportedIds: [pdfWorkerModule] };
        }
        if (normalized === templateModule) {
          return { code: 'shared template', importedIds: [enginesModule], dynamicallyImportedIds: [toolsIndexModule] };
        }
        if (normalized === pdfWorkerModule) {
          return { code: 'pdf worker', importedIds: [], dynamicallyImportedIds: [] };
        }
        if (normalized === enginesModule) {
          return {
            code: 'const engines={tesseract:"/wasm/tesseract/",libreoffice:"/wasm/libreoffice/soffice.wasm.gz"};',
            importedIds: [],
            dynamicallyImportedIds: [],
          };
        }
        if (normalized === toolsIndexModule) {
          return { code: 'global tools registry', importedIds: [ocrModule], dynamicallyImportedIds: [] };
        }
        if (normalized === ocrModule) {
          return { code: 'const unrelatedAsset="/keybindings.json";sibling OCR tool', importedIds: [], dynamicallyImportedIds: [] };
        }
        return getModuleInfo(id);
      };
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(context as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pdf-to-epub'].packable).toBe(true);
      expect(manifest.tools['/pdf-to-epub'].reason).toBeUndefined();
      expect(manifest.tools['/pdf-to-epub'].files).toContain('assets/pdf.worker-pdf-to-epub.mjs');
      expect(manifest.tools['/pdf-to-epub'].files).not.toContain('assets/ocr-image.js');
      expect(manifest.tools['/pdf-to-epub'].files).not.toContain('assets/eng.traineddata.gz');
      expect(manifest.tools['/pdf-to-epub'].files).not.toContain('wasm/libreoffice/soffice.wasm.gz');
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('includes internet-dependent native tools and gives each an internet reason', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-internet-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/network-tool']).toMatchObject({ packable: false, reason: { type: 'internet' } });
      expect(manifest.tools['/internet-config-tool']).toMatchObject({ packable: false, reason: { type: 'internet' } });
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not classify a tool as server-backed from an unrelated shared template chunk', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-shared-api-route-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const template = moduleId(resolve(toolsDir, '../virki/templates/TemplateArquivos.vue'));
      bundle['assets/template-arquivos.js'].code = 'fetch("/api/v1/stats/tool-open")';
      const context = pluginContext(toolsDir);
      const getModuleInfo = context.getModuleInfo;
      context.getModuleInfo = (id: string) => {
        if (moduleId(id) === template) {
          return { code: 'fetch("/api/v1/stats/tool-open")', importedIds: [], dynamicallyImportedIds: [] };
        }
        return getModuleInfo(id);
      };
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(context as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pdf-to-epub'].packable).toBe(true);
      expect(manifest.tools['/pdf-to-epub'].reason).toBeUndefined();
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not include the app-wide locale graph in a tool closure', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-shared-locales-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const pdfIndex = moduleId(join(toolsDir, 'pdf-to-epub', 'index.ts'));
      const i18nPlugin = moduleId(resolve(toolsDir, '../plugins/i18n.plugin.ts'));
      const sharedToolLocale = moduleId(join(toolsDir, 'another-tool', 'locales', 'pt.yml'));
      const localeChunk = 'assets/shared-tool-locale.js';
      bundle[localeChunk] = chunk('const serverRoute = "/api/v1/private/";', { modules: { [sharedToolLocale]: {} } });
      writeFileSync(join(outputDir, localeChunk), bundle[localeChunk].code ?? '');

      const context = pluginContext(toolsDir);
      const getModuleInfo = context.getModuleInfo;
      context.getModuleInfo = (id: string) => {
        const normalized = moduleId(id);
        if (normalized === pdfIndex) {
          return { code: 'defineVkTool({ id: "pdf-to-epub" });', importedIds: [i18nPlugin], dynamicallyImportedIds: [] };
        }
        if (normalized === i18nPlugin) {
          return { code: 'import.meta.glob("../tools/*/locales/*.yml");', importedIds: [], dynamicallyImportedIds: [sharedToolLocale] };
        }
        if (normalized === sharedToolLocale) {
          return { code: 'const serverRoute = "/api/v1/private/";', importedIds: [], dynamicallyImportedIds: [] };
        }
        return getModuleInfo(id);
      };

      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(context as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pdf-to-epub'].packable).toBe(true);
      expect(manifest.tools['/pdf-to-epub'].reason).toBeUndefined();
      expect(manifest.tools['/pdf-to-epub'].files).not.toContain(localeChunk);
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  it('writes the manifest after Vite output files exist', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-final-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const plugin = virkiDownloadManifest(toolsDir);
      const handler = writeBundleHandler(plugin);
      expect(handler).toBeTypeOf('function');
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/sample'].files).toContain('assets/worker.mjs');
      expect(manifest.moduleFiles).toContain('assets/sample.js');
      expect(manifest.moduleFiles).not.toContain('assets/worker.mjs');
      expect(manifest.moduleFiles).not.toContain('assets/library.js');
      expect(manifest.tools['/sample'].files).toContain('age-wasm/age.wasm');
      expect(manifest.tools['/sample'].files).toContain('age-wasm/wasm_exec.js');
      expect(manifest.sizes['age-wasm/age.wasm']).toBe(4);
      expect(manifest.tools['/sample'].packable).toBe(true);
      expect(manifest.tools['/image-compress'].files).toContain('assets/browser-image-compression.js');
      expect(manifest.tools['/image-compress'].packable).toBe(true);
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('adds runtime assets without mutating Rolldown output bundle', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-readonly-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      expect(handler).toBeTypeOf('function');
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, Object.freeze(bundle) as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/sample'].files).toContain('age-wasm/age.wasm');
      expect(manifest.tools['/image-compress'].files).toContain('assets/browser-image-compression.js');
      expect(Object.keys(bundle)).not.toContain('age-wasm/age.wasm');
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('indexes chunk modules once while resolving tool module graphs', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-module-index-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const indexFile = moduleId(join(toolsDir, 'image-compress', 'index.ts'));
      const serviceFile = moduleId(join(toolsDir, 'image-compress', 'service.ts'));
      const graphFiles = Array.from({ length: 32 }, (_, index) =>
        moduleId(join(toolsDir, 'image-compress', `module-${index}.ts`)),
      );
      const indexChunk = bundle['assets/index.js'];
      const modules = { ...(indexChunk.modules ?? {}), ...Object.fromEntries(graphFiles.map(file => [file, {}])) };
      let moduleKeyEnumerations = 0;
      indexChunk.modules = new Proxy(modules, {
        ownKeys(target) {
          moduleKeyEnumerations += 1;
          return Reflect.ownKeys(target);
        },
      });

      const context = pluginContext(toolsDir);
      const getModuleInfo = context.getModuleInfo;
      context.getModuleInfo = (id: string) => {
        const normalized = moduleId(id);
        if (normalized === indexFile) {
          return { code: 'tool entry', importedIds: [serviceFile], dynamicallyImportedIds: [] };
        }
        if (normalized === serviceFile) {
          return { code: 'tool service', importedIds: graphFiles, dynamicallyImportedIds: [] };
        }
        if (graphFiles.includes(normalized)) {
          return { code: `module ${normalized}`, importedIds: [], dynamicallyImportedIds: [] };
        }
        return getModuleInfo(id);
      };

      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(context as never, { dir: outputDir } as never, bundle as never);

      expect(moduleKeyEnumerations).toBe(1);
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('leaves Docker-only engines un-packable with a specific runtime asset reason', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-engine-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/pandoc-converter'].packable).toBe(false);
      expect(manifest.tools['/pandoc-converter'].reason).toEqual({ type: 'runtimeAsset', asset: 'pandoc.wasm' });
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('marks a server-backed tool un-packable in the generated manifest', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-server-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root);
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never);

      const manifest = JSON.parse(readFileSync(join(outputDir, 'virki-download.json'), 'utf8'));
      expect(manifest.tools['/ping'].packable).toBe(false);
      expect(manifest.tools['/ping'].reason).toEqual({ type: 'serverService' });
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails the build if a file in the final manifest is absent from disk', () => {
    const root = mkdtempSync(join(tmpdir(), 'virki-download-missing-'));
    try {
      const { outputDir, toolsDir, bundle } = outputFixture(root, 'assets/worker.mjs');
      const handler = writeBundleHandler(virkiDownloadManifest(toolsDir));
      expect(handler).toBeTypeOf('function');
      expect(() => handler?.call(pluginContext(toolsDir) as never, { dir: outputDir } as never, bundle as never)).toThrow('assets/worker.mjs');
    }
    finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('fileSizes', () => {
  it('measures each listed file and skips unknown ones', () => {
    const bundle: Bundle = { 'a.js': chunk('12345'), 'b.png': asset(new Uint8Array(7)) };
    expect(fileSizes(bundle, ['a.js', 'b.png', 'gone.js'])).toEqual({ 'a.js': 5, 'b.png': 7 });
  });
});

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

  it('keeps a closure with a .wasm asset packable', () => {
    const bundle: Bundle = {
      'a.js': chunk('aa', { viteMetadata: { importedCss: new Set(), importedAssets: new Set(['x.wasm']) } }),
      'x.wasm': asset(new Uint8Array(4)),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.packable).toBe(true);
    expect(r.reason).toBeUndefined();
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

describe('toolClosure unpackable detection', () => {
  const withAsset = (name: string) => ({
    'a.js': chunk('aa', { viteMetadata: { importedCss: new Set(), importedAssets: new Set([name]) } }),
    [name]: asset(new Uint8Array(4)),
  });

  it.each(['assets/pdf.worker-abc.mjs', 'assets/foo.mjs', 'assets/editor.worker-1a2b.js', 'assets/ts.worker.js'])(
    'keeps worker asset %s packable',
    (name) => {
      const r = toolClosure(withAsset(name), 'a.js');
      expect(r.packable).toBe(true);
      expect(r.reason).toBeUndefined();
    },
  );

  it('keeps a worker chunk reached through a dynamic import packable', () => {
    const bundle: Bundle = {
      'a.js': chunk('a', { dynamicImports: ['assets/json.worker-x.js'] }),
      'assets/json.worker-x.js': chunk('w'),
    };
    const r = toolClosure(bundle, 'a.js');
    expect(r.packable).toBe(true);
    expect(r.reason).toBeUndefined();
  });

  it('keeps WebAssembly assets packable when the wasm file is in the closure', () => {
    const r = toolClosure(withAsset('x.wasm'), 'a.js');
    expect(r.packable).toBe(true);
    expect(r.reason).toBeUndefined();
  });

  it('marks .traineddata.gz as a binary file', () => {
    const r = toolClosure(withAsset('assets/eng.traineddata.gz'), 'a.js');
    expect(r.packable).toBe(false);
    expect(r.reason).toEqual({ type: 'runtimeAsset', asset: 'eng.traineddata.gz' });
  });

  it('marks .onnx as a binary file', () => {
    const r = toolClosure(withAsset('m.onnx'), 'a.js');
    expect(r.packable).toBe(false);
    expect(r.reason).toEqual({ type: 'runtimeAsset', asset: 'm.onnx' });
  });

  it('marks server API routes with a localized server service reason', () => {
    const r = toolClosure({ 'ping.js': chunk('fetch("/api/v1/ping")') }, 'ping.js');
    expect(r.packable).toBe(false);
    expect(r.reason).toEqual({ type: 'serverService' });
  });
});

describe('toolClosure options', () => {
  it('exclude skips and does not count shared files', () => {
    const bundle: Bundle = {
      'a.js': chunk('aa', { imports: ['core.js'] }),
      'core.js': chunk('cccccc', { imports: ['deep.js'] }),
      'deep.js': chunk('d'),
    };
    const r = toolClosure(bundle, 'a.js', { exclude: new Set(['core.js']) });
    expect(r.files).toEqual(['a.js']);
    expect(r.bytes).toBe(2);
  });

  it('followDynamic can skip dynamic imports', () => {
    const bundle: Bundle = {
      'a.js': chunk('a', { dynamicImports: ['keep.js', 'drop.js'] }),
      'keep.js': chunk('k'),
      'drop.js': chunk('d'),
    };
    const r = toolClosure(bundle, 'a.js', { followDynamic: (f) => f === 'keep.js' });
    expect(r.files.sort()).toEqual(['a.js', 'keep.js']);
  });
});

describe('missingStartupChunks', () => {
  it('reports expected startup chunks that are absent', () => {
    const bundle: Bundle = { 'assets/tools-settings-abc.js': chunk('x') };
    expect(missingStartupChunks(bundle)).toEqual(['VueMarkdown']);
  });

  it('returns nothing when all are present', () => {
    const bundle: Bundle = { 'assets/tools-settings-abc.js': chunk('x'), 'assets/VueMarkdown-d1.js': chunk('y') };
    expect(missingStartupChunks(bundle)).toEqual([]);
  });
});


describe('localeChunks', () => {
  const globMap =
    'const m={"../../locales/de.yml":()=>a(()=>import(`./virtual_intlify-i18n-1-AAA.js`).then(e=>e.default),[],import.meta.url),' +
    '"../../locales/pt.yml":()=>a(()=>import(`./virtual_intlify-i18n-3-BBB.js`).then(e=>e.default),[],import.meta.url),' +
    '"../tools/security-checklist/locales/pt.yml":()=>a(()=>import(`./virtual_intlify-i18n-13-CCC.js`).then(e=>e.default),[],import.meta.url),' +
    '"../tools/x/locales/pt-BR.yml":()=>a(()=>import(`./virtual_intlify-i18n-14-DDD.js`).then(e=>e.default),[],import.meta.url)};';
  const bundle = (): Bundle => ({
    'assets/i18n.plugin-x.js': chunk(globMap),
    'assets/virtual_intlify-i18n-1-AAA.js': chunk('de'),
    'assets/virtual_intlify-i18n-3-BBB.js': chunk('pt'),
    'assets/virtual_intlify-i18n-13-CCC.js': chunk('pt tool'),
    'assets/virtual_intlify-i18n-14-DDD.js': chunk('pt-BR tool'),
  });

  it('finds the base and per-tool chunks of one locale only', () => {
    expect(localeChunks(bundle(), 'pt').sort()).toEqual([
      'assets/virtual_intlify-i18n-13-CCC.js',
      'assets/virtual_intlify-i18n-3-BBB.js',
    ]);
  });

  it('returns nothing for a locale without files', () => {
    expect(localeChunks(bundle(), 'ja')).toEqual([]);
  });

  it('ignores a match whose chunk is not in the bundle', () => {
    const b = bundle();
    delete b['assets/virtual_intlify-i18n-3-BBB.js'];
    expect(localeChunks(b, 'pt')).toEqual(['assets/virtual_intlify-i18n-13-CCC.js']);
  });
});
