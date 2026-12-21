// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetToasts, useToasts } from '../../virki/kit/toasts';
import { i18nPlugin, setup } from '../../virki/templates/parts/test-utils';
import CFileUpload from './c-file-upload.vue';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const stubClipboard = (clipboard: unknown) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
const restoreClipboard = () => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  }
  else {
    Reflect.deleteProperty(navigator, 'clipboard');
  }
};

const pasteFileOnPage = async (file: File) => {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files: [file], items: [], types: ['Files'], getData: () => '' } });
  document.body.dispatchEvent(event);
  await flushPromises();
  return event;
};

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
