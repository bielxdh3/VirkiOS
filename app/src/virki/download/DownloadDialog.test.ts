// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import { FileSizeLimitError, packMany, packTool } from './pack';
import buttonSource from './DownloadButton.vue?raw';
import DownloadButton from './DownloadButton.vue';
import DownloadDialog from './DownloadDialog.vue';
import { estimatePackedSize, formatSize, resetDownloadManifest, summarize } from './summary';
import { i18nPlugin, loadLocaleMessages, translate } from '@/plugins/i18n.plugin';

vi.mock('./pack', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./pack')>();
  return {
    ...actual,
    packTool: vi.fn<typeof packTool>(actual.packTool),
    packMany: vi.fn<typeof packMany>(actual.packMany),
  };
});

const manifest = {
  core: { files: [], bytes: 5 * 1024 * 1024, entry: 'a.js' },
  tools: {
    '/a': { files: [], bytes: 1024 * 1024, packable: true },
    '/b': { files: [], bytes: 512 * 1024, packable: true },
    '/wasm': { files: [], bytes: 2 * 1024 * 1024, packable: false, reason: { type: 'runtimeAsset' as const, asset: 'sample.onnx' } },
  },
  locales: { pt: { files: [], bytes: 1024 * 1024 } },
};

const MB = 1024 * 1024;
// Same tools, but with per-file sizes: /a and /b share s.js, which must be counted once.

const sharedManifest = {
  core: { files: ['core.js'], bytes: 5 * MB, entry: 'core.js' },
  tools: {
    '/a': { files: ['a.js', 's.js'], bytes: 3 * MB, packable: true },
    '/b': { files: ['b.js', 's.js'], bytes: 3 * MB, packable: true },
  },
  locales: { pt: { files: ['pt.js'], bytes: MB } },
  sizes: { 'core.js': 5 * MB, 'a.js': MB, 'b.js': MB, 's.js': 2 * MB, 'pt.js': MB },
};

const stubs = {
  Modal: { props: ['show'], template: '<div v-if="show"><slot /></div>' },
  Card: { props: ['title'], template: '<div><h2>{{ title }}</h2><slot /><slot name="footer" /></div>' },
  Button: { template: '<button v-bind="$attrs"><slot /></button>' },
  Progress: { props: ['percentage'], template: '<div data-test="bar">{{ percentage }}</div>' },
};

async function useLocale(locale: 'pt' | 'en') {
  const app = createApp({}).use(i18nPlugin);
  await loadLocaleMessages(locale);
  (app.config.globalProperties.$i18n as { locale: string }).locale = locale;
}

beforeEach(async () => {
  await useLocale('pt');
  localStorage.clear();
  resetDownloadManifest();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(manifest))));
  vi.stubGlobal('caches', {});
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
});

const mountDialog = async (tools: { path: string; externalUrl?: string }[], title = 'Baixar X') => {
  const w = mount(DownloadDialog, { props: { show: true, title, tools, zipName: 'x.zip' }, global: { stubs } });
  await flushPromises();
  return w;
};

describe('summarize', () => {
  it('counts native packable tools and sums sizes from the manifest', () => {
    const s = summarize(manifest, [{ path: '/a' }, { path: '/b' }, { path: '/wasm' }, { path: '/sub', externalUrl: 'https://x' }]);
    expect(s.native).toEqual(['/a', '/b', '/wasm']);
    expect(s.packable).toEqual(['/a', '/b']);
    expect(s.excluded).toBe(1);
    expect(s.offlineBytes).toBe((5 + 1 + 0.5 + 2) * 1024 * 1024);
    expect(s.fileBytes).toBe(estimatePackedSize((5 + 1 + 1 + 0.5) * 1024 * 1024));
  });

  it('omits alternate font formats removed from the standalone CSS size estimate', () => {
    const fontManifest = {
      core: { files: ['core.js', 'fallback.ttf', 'font.woff2'], bytes: 1, entry: 'core.js' },
      tools: { '/a': { files: [], bytes: 0, packable: true } },
      sizes: { 'core.js': 1000, 'fallback.ttf': 3000, 'font.woff2': 2000 },
    };
    const s = summarize(fontManifest, [{ path: '/a' }]);
    expect(s.offlineBytes).toBe(6000);
    expect(s.fileBytes).toBe(estimatePackedSize(3000));
  });

  it('counts a file shared by two tools once', () => {
    const s = summarize(sharedManifest, [{ path: '/a' }, { path: '/b' }]);
    expect(s.offlineBytes).toBe((5 + 1 + 1 + 2) * MB);
    expect(s.fileBytes).toBe(estimatePackedSize((5 + 1 + 1 + 1 + 2) * MB));
  });

  it('keeps a specific exclusion reason for each tool', () => {
    const s = summarize(manifest, [{ path: '/a' }, { path: '/wasm' }]);
    expect(s.excludedReasons).toHaveLength(1);
    expect(s.excludedReasons[0].path).toBe('/wasm');
    expect(s.excludedReasons[0].reason).toContain('sample.onnx');
  });

  it('localizes a server-only tool reason for Portuguese and English', async () => {
    const app = createApp({}).use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as { locale: string };
    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    expect(summarize({ ...manifest, tools: { ...manifest.tools, '/wasm': { ...manifest.tools['/wasm'], reason: { type: 'serverService' as const } } } }, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('Esta ferramenta precisa de um serviço do servidor.');
    i18n.locale = 'en';
    expect(summarize({ ...manifest, tools: { ...manifest.tools, '/wasm': { ...manifest.tools['/wasm'], reason: { type: 'serverService' as const } } } }, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('This tool needs a server service.');
  });

  it('localizes an internet-dependent tool reason for Portuguese and English', async () => {
    const app = createApp({}).use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as { locale: string };
    const internetManifest = {
      ...manifest,
      tools: { ...manifest.tools, '/wasm': { ...manifest.tools['/wasm'], reason: { type: 'internet' } } },
    } as unknown as Parameters<typeof summarize>[0];

    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    expect(summarize(internetManifest, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('Esta ferramenta precisa de acesso \u00e0 internet.');
    i18n.locale = 'en';
    expect(summarize(internetManifest, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('This tool needs an internet connection.');
  });

  it('warns above 50 MB, allows estimates through 160 MB, and rejects larger files', () => {
    const warning = { ...sharedManifest, sizes: { ...sharedManifest.sizes, 'core.js': 60 * MB } };
    const supportedAbove128 = { ...sharedManifest, sizes: { ...sharedManifest.sizes, 'core.js': Math.ceil(96.6 * MB) } };
    const tooLarge = { ...sharedManifest, sizes: { ...sharedManifest.sizes, 'core.js': 121 * MB } };
    expect(summarize(warning, [{ path: '/a' }])).toMatchObject({ fileWarning: true, fileTooLarge: false });
    const supportedSummary = summarize(supportedAbove128, [{ path: '/a' }]);
    expect(supportedSummary).toMatchObject({ fileWarning: true, fileTooLarge: false });
    expect(supportedSummary.fileBytes).toBeGreaterThan(128 * MB);
    expect(supportedSummary.fileBytes).toBeLessThan(160 * MB);
    const summary = summarize(tooLarge, [{ path: '/a' }]);
    expect(summary).toMatchObject({ fileWarning: true, fileTooLarge: true });
    expect(summary.fileBytes).toBeGreaterThan(160 * MB);
  });

  it('does not apply the standalone HTML hard cap estimate to a ZIP selection', () => {
    const zipManifest = {
      ...manifest,
      core: { ...manifest.core, bytes: 100 * MB },
    };
    const summary = summarize(zipManifest, [{ path: '/a' }, { path: '/b' }]);

    expect(summary.fileBytes).toBeGreaterThan(128 * MB);
    expect(summary.fileWarning).toBe(true);
    expect(summary.fileTooLarge).toBe(false);
  });

  it('does not count a shared runtime asset payload twice', () => {
    const runtimeAssetManifest = {
      core: { files: ['assets/index.js', 'assets/preload.js', 'assets/engine.wasm'], bytes: 42 * MB, entry: 'assets/index.js' },
      tools: { '/a': { files: [], bytes: 0, packable: true } },
      locales: { pt: { files: [], bytes: 0 } },
      moduleFiles: ['assets/index.js', 'assets/preload.js'],
      sizes: { 'assets/index.js': 1024, 'assets/preload.js': 1024, 'assets/engine.wasm': 42 * MB },
    };

    expect(summarize(runtimeAssetManifest, [{ path: '/a' }])).toMatchObject({ fileWarning: true, fileTooLarge: false });
  });

  it('formats sizes in the language of the app', async () => {
    expect(formatSize(7.5 * MB)).toBe('7,5 MB');
    expect(formatSize(512 * 1024)).toBe('512,0 KB');
    await useLocale('en');
    expect(formatSize(7.5 * MB)).toBe('7.5 MB');
    expect(formatSize(512 * 1024)).toBe('512.0 KB');
  });

  it('does not call a file missing from the build a large model', async () => {
    const missing = {
      ...manifest,
      tools: { ...manifest.tools, '/wasm': { ...manifest.tools['/wasm'], reason: { type: 'missingAsset' as const, asset: 'pandoc.wasm' } } },
    };
    expect(summarize(missing, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('Um arquivo que esta ferramenta usa (pandoc.wasm) não vai junto no download.');
    await useLocale('en');
    expect(summarize(missing, [{ path: '/wasm' }]).excludedReasons[0].reason)
      .toBe('A file this tool needs (pandoc.wasm) is not part of the download.');
  });
});

describe('DownloadDialog', () => {
  it('follows the app language, sizes included, even after it is already open', async () => {
    const w = await mountDialog([{ path: '/a' }]);
    expect(w.text()).toContain('Tamanho aprox.: 6,0 MB.');
    await useLocale('en');
    await flushPromises();
    expect(w.text()).toContain('Approx. size: 6.0 MB.');
    expect(w.get('[data-test=file-button]').text()).toBe('Download file');
    expect(w.get('[data-test=close]').text()).toBe('Close');
    expect(w.text()).not.toMatch(/Baixar arquivo|Tamanho|Fechar|navegador/);
  });

  it('shows estimated sizes of both options', async () => {
    const w = await mountDialog([{ path: '/a' }, { path: '/b' }]);
    expect(w.get('[data-test=option-offline]').text()).toContain('aprox.');
    expect(w.get('[data-test=option-offline]').text()).toContain('6,5 MB');
    expect(w.get('[data-test=option-file]').text()).toContain(formatSize(estimatePackedSize(7.5 * MB)));
    expect(w.text()).toContain('Usar offline neste navegador');
    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeUndefined();
  });

  it('keeps a ZIP enabled when its pre-compression estimate exceeds the hard limit', async () => {
    const zipManifest = {
      ...manifest,
      core: { ...manifest.core, bytes: 100 * MB },
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(zipManifest))));

    const w = await mountDialog([{ path: '/a' }, { path: '/b' }]);

    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeUndefined();
    expect(w.find('[data-test=file-too-large]').exists()).toBe(false);
    expect(w.get('[data-test=option-file]').text()).toContain(translate('virkiDownload.size.zipEstimate'));
  });

  it('disables the file option with the manifest reason for an unpackable tool', async () => {
    const w = await mountDialog([{ path: '/wasm' }]);
    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeDefined();
    expect(w.get('[data-test=file-reason]').text()).toContain('sample.onnx');
    expect(w.get('[data-test=offline-button]').attributes('disabled')).toBeUndefined();
  });

  it('shows a friendly localized message when a file asset is missing', async () => {
    const missingAssetManifest = {
      core: { files: [], bytes: 0, entry: 'assets/index.js' },
      tools: { '/a': { files: ['assets/missing.js'], bytes: 0, packable: true } },
      locales: { pt: { files: [], bytes: 0 } },
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      String(url).endsWith('virki-download.json')
        ? new Response(JSON.stringify(missingAssetManifest))
        : new Response(null, { status: 404 }),
    ));

    const w = await mountDialog([{ path: '/a' }]);
    await w.get('[data-test=file-button]').trigger('click');
    await vi.waitFor(() => expect(w.find('[data-test=failure]').exists()).toBe(true));
    await flushPromises();

    const message = w.get('[data-test=failure]').text();
    expect(message).toBe(translate('virkiDownload.errors.buildFailed'));
    expect(message).not.toContain('Could not download');
    expect(message).not.toContain('assets/missing.js');
    expect(w.get('[data-test=failure]').attributes('role')).toBe('alert');
  });

  it('shows a localized size-limit message when the final file exceeds the cap', async () => {
    const app = createApp({}).use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as { locale: string };
    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    vi.mocked(packTool).mockRejectedValueOnce(new FileSizeLimitError());

    const w = await mountDialog([{ path: '/a' }]);
    await w.get('[data-test=file-button]').trigger('click');
    await vi.waitFor(() => expect(w.find('[data-test=failure]').exists()).toBe(true));
    expect(w.get('[data-test=failure]').text()).toBe(translate('virkiDownload.size.tooLarge'));
    expect(w.get('[data-test=failure]').text()).toBe('O arquivo ultrapassa o limite de 160 MB.');

    await loadLocaleMessages('en');
    i18n.locale = 'en';
    vi.mocked(packTool).mockRejectedValueOnce(new FileSizeLimitError());
    const englishDialog = await mountDialog([{ path: '/a' }]);
    await englishDialog.get('[data-test=file-button]').trigger('click');
    await vi.waitFor(() => expect(englishDialog.find('[data-test=failure]').exists()).toBe(true));
    expect(englishDialog.get('[data-test=failure]').text()).toBe('The file exceeds the 160 MB limit.');
  });

  it('provides the friendly file error in Portuguese and English', async () => {
    const app = createApp({}).use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as { locale: string };
    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    expect(translate('virkiDownload.errors.buildFailed')).toBe('Não foi possível preparar o arquivo. Verifique sua conexão e tente novamente.');
    i18n.locale = 'en';
    expect(translate('virkiDownload.errors.buildFailed')).toBe('Could not prepare the file. Check your connection and try again.');
  });

  it('shows the specific reason for a tool left out of the file', async () => {
    const w = await mountDialog([{ path: '/a' }, { path: '/wasm' }]);
    expect(w.get('[data-test=file-reason]').text()).toContain('sample.onnx');
    expect(w.get('[data-test=file-reason]').text()).not.toContain('Nenhuma destas ferramentas');
  });

  it('shows the size warning and disables a file above the hard cap', async () => {
    const tooLarge = {
      ...sharedManifest,
      sizes: { ...sharedManifest.sizes, 'core.js': 121 * MB },
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(tooLarge))));
    const w = await mountDialog([{ path: '/a' }]);
    expect(w.find('[data-test=file-size-warning]').exists()).toBe(true);
    expect(w.get('[data-test=file-too-large]').text()).toContain('160 MB');
    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeDefined();
  });

  it('disables offline with a reason when the browser cannot store it', async () => {
    vi.stubGlobal('caches', undefined);
    const w = await mountDialog([{ path: '/a' }]);
    expect(w.get('[data-test=offline-button]').attributes('disabled')).toBeDefined();
    expect(w.get('[data-test=offline-reason]').text()).toBe('Seu navegador não permite guardar offline aqui.');
  });

  it('shows "Disponível offline" when every tool is saved', async () => {
    localStorage.setItem('virkiOffline', JSON.stringify(['/a', '/b']));
    const w = await mountDialog([{ path: '/a' }, { path: '/b' }]);
    expect(w.get('[data-test=saved]').text()).toBe('Disponível offline');
  });

  it('loads the manifest only once across dialogs', async () => {
    await mountDialog([{ path: '/a' }]);
    await mountDialog([{ path: '/b' }]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('DownloadButton', () => {
  it('writes its own texts in the app language', async () => {
    await useLocale('en');
    localStorage.setItem('virkiOffline', JSON.stringify(['/a']));
    const saved = mount(DownloadButton, { props: { label: 'Download A', tools: [{ path: '/a' }], zipName: 'a.zip' }, global: { stubs } });
    const subApp = mount(DownloadButton, { props: { label: 'Download Foo', tools: [{ path: '/foo', externalUrl: 'https://foo' }], zipName: 'foo.zip' }, global: { stubs } });
    expect(saved.get('[data-test=offline-badge]').text()).toBe('Available offline');
    expect(subApp.get('[data-test=download-button]').text()).toBe('Available once it has its own screen');
    expect(translate('virkiDownload.button.tool', { name: 'PDF to EPUB' })).toBe('Download PDF to EPUB');
  });

  it('is disabled with the sub-app text when every tool is external', () => {
    const w = mount(DownloadButton, { props: { label: 'Baixar Foo', tools: [{ path: '/foo', externalUrl: 'https://foo' }], zipName: 'foo.zip' }, global: { stubs } });
    const button = w.get('[data-test=download-button]');
    expect(button.text()).toBe('Disponível quando tiver tela própria');
    expect(button.attributes('disabled')).toBeDefined();
  });

  it('shows the label, opens the dialog and does not fetch the manifest before that', async () => {
    const w = mount(DownloadButton, { props: { label: 'Baixar JSON prettify', tools: [{ path: '/a' }], zipName: 'a.zip' }, global: { stubs } });
    expect(w.get('[data-test=download-button]').text()).toBe('Baixar JSON prettify');
    expect(fetch).not.toHaveBeenCalled();
    await w.get('[data-test=download-button]').trigger('click');
    await flushPromises();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(w.text()).toContain('Baixar arquivo');
  });

  it('shows "Disponível offline" when all its tools are saved', () => {
    localStorage.setItem('virkiOffline', JSON.stringify(['/a']));
    const w = mount(DownloadButton, { props: { label: 'Baixar A', tools: [{ path: '/a' }], zipName: 'a.zip' }, global: { stubs } });
    expect(w.get('[data-test=offline-badge]').text()).toBe('Disponível offline');
  });
});

describe('DownloadButton style', () => {
  // `inherit` cannot be one part of the `font` shorthand: the browser drops the whole line and the button turns Arial.
  it('takes the page font with a declaration the browser accepts', () => {
    expect(buttonSource).not.toMatch(/font: [^;]+ inherit;/);
    expect(buttonSource).toMatch(/\.download-button \{[^}]*font-family: inherit;/);
  });
});
