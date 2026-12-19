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
});
