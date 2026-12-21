// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetToasts, useToasts } from '../../virki/kit/toasts';
import { i18nPlugin, setup } from '../../virki/templates/parts/test-utils';
import DropZone from '@/virki/templates/parts/DropZone.vue';
import CFileUpload from './c-file-upload.vue';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const stubClipboard = (clipboard: unknown) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
type ClipboardReadItem = { types: string[]; getType: (type: string) => Promise<Blob> };
const restoreClipboard = () => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  }
  else {
    Reflect.deleteProperty(navigator, 'clipboard');
  }
};

const pasteOn = async (el: Element, payload: { files?: File[]; text?: string } = {}) => {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      files: payload.files ?? [],
      items: [],
      types: [...(payload.files?.length ? ['Files'] : []), ...(payload.text ? ['text/plain'] : [])],
      getData: (type: string) => type === 'text/plain' ? payload.text ?? '' : '',
    },
  });
  el.dispatchEvent(event);
  await flushPromises();
  return event;
};

const pasteFileOnPage = (file: File) => pasteOn(document.body, { files: [file] });

const dropFileOn = async (el: Element, file: File) => {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files: [file] } });
  el.dispatchEvent(event);
  await flushPromises();
  return event;
};

const cButtonStub = {
  props: ['disabled'],
  emits: ['click'],
  template: '<button type="button" @click="!disabled && $emit(\'click\', $event)"><slot /></button>',
};

beforeEach(() => {
  setup();
  resetToasts();
  stubClipboard({ readText: vi.fn<Clipboard['readText']>() });
});
afterEach(() => {
  resetToasts();
  restoreClipboard();
});

describe('CFileUpload clipboard support', () => {
  it('does not prevent paste into an editable field in its slot', () => {
    const wrapper = mount(CFileUpload, {
      global: { plugins: [i18nPlugin()] },
      slots: { default: '<textarea data-test="editor"></textarea>' },
    });
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { files: [], items: [], types: ['text/plain'], getData: () => 'text' } });
    wrapper.get('textarea').element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(wrapper.emitted('fileUpload')).toBeUndefined();
    wrapper.unmount();
  });

  it('shows the shared clipboard button when readText is available', async () => {
    const wrapper = mount(CFileUpload, { global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } } });
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-test="clipboard-paste"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('hides the clipboard button when the browser exposes no clipboard read API', async () => {
    stubClipboard({});
    const wrapper = mount(CFileUpload, { global: { plugins: [i18nPlugin()], stubs: { 'c-button': cButtonStub } } });
    await wrapper.vm.$nextTick();

    expect(wrapper.find('[data-test="clipboard-paste"]').exists()).toBe(false);
    expect(wrapper.find('[data-clipboard-drop-zone] button').exists()).toBe(true);
    wrapper.unmount();
  });

  it('emits accepted pasted files through the existing fileUpload event', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: '.pdf' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    const event = await pasteFileOnPage(new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' }));
    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toBeInstanceOf(File);
    expect(event.defaultPrevented).toBe(true);
    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(false);
    expect(useToasts().toasts.value[0]?.label).toContain('a.pdf');
    wrapper.unmount();
  });

  it('ignores plain text for a PDF-only upload and omits it from mixed paste payloads', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: '.pdf' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    const textEvent = await pasteOn(wrapper.element, { text: 'clipboard notes' });
    expect(textEvent.defaultPrevented).toBe(false);
    expect(wrapper.emitted('fileUpload')).toBeUndefined();
    expect(useToasts().toasts.value).toHaveLength(0);

    const mixedEvent = await pasteOn(wrapper.element, {
      files: [new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' })],
      text: 'clipboard notes',
    });
    expect(mixedEvent.defaultPrevented).toBe(true);
    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'a.pdf' });
    expect(useToasts().toasts.value.some(toast => toast.tone === 'warn')).toBe(false);
    wrapper.unmount();
  });

  it('does not create a text file from the clipboard button for a PDF-only upload', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>().mockResolvedValue('clipboard notes') });
    const wrapper = mount(CFileUpload, {
      props: { accept: '.pdf' },
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': cButtonStub } },
    });
    await wrapper.vm.$nextTick();
    await wrapper.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();

    expect(wrapper.emitted('fileUpload')).toBeUndefined();
    expect(useToasts().toasts.value.some(toast => toast.label.includes('pasted.txt'))).toBe(false);
    wrapper.unmount();
  });

  it('uploads only the highest-fidelity accepted representation from each clipboard item', async () => {
    const textBlob = new Blob(['copied table'], { type: 'text/plain' });
    const imageBlob = new Blob(['image bytes'], { type: 'image/png' });
    const getType = vi.fn<ClipboardReadItem['getType']>().mockImplementation(async type => type === 'text/plain' ? textBlob : imageBlob);
    const read = vi.fn<() => Promise<ClipboardReadItem[]>>().mockResolvedValue([{ types: ['text/plain', 'image/png'], getType }]);
    stubClipboard({ read });
    const wrapper = mount(CFileUpload, {
      props: { accept: 'image/*,.txt', multiple: true },
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': cButtonStub } },
    });
    await wrapper.vm.$nextTick();

    await wrapper.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();

    const uploaded = (wrapper.emitted('filesUpload')?.[0]?.[0] as File[] | undefined) ?? [];
    expect(uploaded).toHaveLength(1);
    expect(uploaded[0]).toMatchObject({ name: 'pasted.png', type: 'image/png' });
    wrapper.unmount();
  });

  it('accepts an empty-MIME video through the existing drag-and-drop path', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: 'video/*' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    await dropFileOn(wrapper.element, new File(['video'], 'film.mp4'));
    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'film.mp4', type: '' });
    wrapper.unmount();
  });

  it('preserves the image preview when a pasted file is rejected', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: 'image/*' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    await dropFileOn(wrapper.element, new File(['image bytes'], 'preview.png', { type: 'image/png' }));
    await vi.waitFor(() => expect(wrapper.get('img').attributes('src')).toContain('data:image/png;base64,'));
    const preview = wrapper.get('img').attributes('src');

    await pasteFileOnPage(new File(['document'], 'unsupported.pdf', { type: 'application/pdf' }));

    expect(wrapper.get('img').attributes('src')).toBe(preview);
    wrapper.unmount();
  });

  it('accepts an empty-MIME audio through the existing drag-and-drop path', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: 'audio/*' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    await dropFileOn(wrapper.element, new File(['audio bytes'], 'track.mp3'));

    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'track.mp3', type: '' });
    wrapper.unmount();
  });

  it('matches the standard video/3gpp2 MIME for empty-MIME .3g2 files', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: 'video/3gpp2' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    await dropFileOn(wrapper.element, new File(['video'], 'film.3g2'));
    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'film.3g2', type: '' });
    wrapper.unmount();
  });

  it('accepts dropped files when the upload accepts any MIME type', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: '*/*' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    await dropFileOn(wrapper.element, new File(['document'], 'document.pdf', { type: 'application/pdf' }));

    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'document.pdf', type: 'application/pdf' });
    wrapper.unmount();
  });

  it('does not let a DropZone intercept paste targeted to this upload', async () => {
    const dropZone = mount(DropZone, {
      props: { accept: { mime: ['application/pdf'], ext: ['.pdf'] } },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()] },
    });
    const wrapper = mount(CFileUpload, {
      props: { accept: '.txt' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    const event = await pasteOn(wrapper.element, { text: 'clipboard text' });

    expect(event.defaultPrevented).toBe(true);
    expect(wrapper.emitted('fileUpload')?.[0]?.[0]).toMatchObject({ name: 'pasted.txt' });
    expect(dropZone.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value.some(toast => toast.tone === 'warn')).toBe(false);
    wrapper.unmount();
    dropZone.unmount();
  });

  it('does not open the file picker when the clipboard button is clicked during a pending read', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>(() => new Promise<string>(() => {})) });
    const wrapper = mount(CFileUpload, {
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': cButtonStub } },
    });
    await wrapper.vm.$nextTick();
    const inputClick = vi.spyOn(wrapper.get('input[type="file"]').element as HTMLInputElement, 'click').mockImplementation(() => {});
    const button = wrapper.get('[data-test="clipboard-paste"]');
    await button.trigger('click');
    expect(button.attributes('aria-busy')).toBe('true');

    button.element.parentElement?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(inputClick).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('rejects clipboard files outside the shared accept attribute', async () => {
    const wrapper = mount(CFileUpload, {
      props: { accept: '.pdf' },
      attachTo: document.body,
      global: { plugins: [i18nPlugin()], stubs: { 'c-button': true } },
    });
    const event = await pasteFileOnPage(new File(['image'], 'foto.png', { type: 'image/png' }));
    expect(wrapper.emitted('fileUpload')).toBeUndefined();
    expect(useToasts().toasts.value.map(item => item.label).join(' ')).toContain('foto.png');
    expect(event.defaultPrevented).toBe(true);
    wrapper.unmount();
  });

  it('localizes its default upload prompts and paste instruction in Portuguese', () => {
    const wrapper = mount(CFileUpload, { props: { pasteImage: true }, global: { plugins: [i18nPlugin()] } });
    const text = wrapper.text().replace(/\s+/g, ' ');

    expect(text).toContain('Arraste e solte arquivos aqui ou clique para selecionar');
    expect(text).toContain('ou');
    expect(text).toContain('Selecionar arquivos');
    expect(text).toContain('Cole uma imagem da área de transferência');
    expect(text).not.toContain('Browse files');
    expect(text).not.toContain('Paste an image from clipboard');

    wrapper.unmount();
  });
});
