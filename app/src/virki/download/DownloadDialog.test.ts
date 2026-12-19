// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import buttonSource from './DownloadButton.vue?raw';
import DownloadButton from './DownloadButton.vue';
import DownloadDialog from './DownloadDialog.vue';
import { formatSize, resetDownloadManifest, summarize } from './summary';
import { translate } from '@/plugins/i18n.plugin';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';

const manifest = {
  core: { files: [], bytes: 5 * 1024 * 1024, entry: 'a.js' },
  tools: {
    '/a': { files: [], bytes: 1024 * 1024, packable: true },
    '/b': { files: [], bytes: 512 * 1024, packable: true },
    '/wasm': { files: [], bytes: 2 * 1024 * 1024, packable: false, reason: 'Usa WebAssembly (.wasm) carregado por URL.' },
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

beforeEach(() => {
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
    expect(s.fileBytes).toBe((5 + 1 + 1 + 0.5) * 1024 * 1024);
  });

  it('counts a file shared by two tools once', () => {
    const s = summarize(sharedManifest, [{ path: '/a' }, { path: '/b' }]);
    expect(s.offlineBytes).toBe((5 + 1 + 1 + 2) * MB);
    expect(s.fileBytes).toBe((5 + 1 + 1 + 1 + 2) * MB);
  });

  it('formats sizes in pt-BR', () => {
    expect(formatSize(7.5 * 1024 * 1024)).toBe('7,5 MB');
    expect(formatSize(512 * 1024)).toBe('512,0 KB');
  });
});

describe('DownloadDialog', () => {
  it('shows estimated sizes of both options', async () => {
    const w = await mountDialog([{ path: '/a' }, { path: '/b' }]);
    expect(w.get('[data-test=option-offline]').text()).toContain('aprox.');
    expect(w.get('[data-test=option-offline]').text()).toContain('6,5 MB');
    expect(w.get('[data-test=option-file]').text()).toContain('7,5 MB');
    expect(w.text()).toContain('Usar offline neste navegador');
    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeUndefined();
  });

  it('disables the file option with the manifest reason for an unpackable tool', async () => {
    const w = await mountDialog([{ path: '/wasm' }]);
    expect(w.get('[data-test=file-button]').attributes('disabled')).toBeDefined();
    expect(w.get('[data-test=file-reason]').text()).toBe('Usa WebAssembly (.wasm) carregado por URL.');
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
    await flushPromises();

    const message = w.get('[data-test=failure]').text();
    expect(message).toBe(translate('virkiDownload.errors.buildFailed'));
    expect(message).not.toContain('Could not download');
    expect(message).not.toContain('assets/missing.js');
  });

  it('provides the friendly file error in Portuguese and English', () => {
    const errorText = (locale: unknown) => (locale as { virkiDownload: { errors: { buildFailed: string } } }).virkiDownload.errors.buildFailed;
    expect(errorText(pt)).toBe('Não foi possível preparar o arquivo. Verifique sua conexão e tente novamente.');
    expect(errorText(en)).toBe('Could not prepare the file. Check your connection and try again.');
  });

  it('says how many tools stay out of the file', async () => {
    const w = await mountDialog([{ path: '/a' }, { path: '/wasm' }]);
    expect(w.get('[data-test=excluded]').text()).toBe('1 ferramenta fica de fora (precisam do portal)');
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
