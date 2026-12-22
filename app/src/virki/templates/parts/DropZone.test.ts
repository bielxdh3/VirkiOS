// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetToasts, useToasts } from '../../kit/toasts';
import DropZone from './DropZone.vue';
import { i18nPlugin, setup } from './test-utils';

const pdf = (name = 'a.pdf') => new File(['%PDF-1.7 x'], name, { type: 'application/pdf' });
const accept = { mime: ['application/pdf'], ext: ['.pdf'], magic: [new Uint8Array([0x25, 0x50, 0x44, 0x46])] };
type ClipboardReadItem = { types: string[]; getType: (type: string) => Promise<Blob> };

const mountIt = (props: Record<string, unknown> = {}) =>
  mount(DropZone, { props: { accept, ...props }, attachTo: document.body, global: { plugins: [i18nPlugin()] } });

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

const pasteOn = async (el: Element, payload: { files?: File[]; items?: File[]; text?: string } = {}) => {
  const items = (payload.items ?? []).map(file => ({ kind: 'file', type: file.type, getAsFile: () => file }));
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      files: payload.files ?? [],
      items,
      types: [...((payload.files?.length || items.length) ? ['Files'] : []), ...(payload.text ? ['text/plain'] : [])],
      getData: (type: string) => type === 'text/plain' ? payload.text ?? '' : '',
    },
  });
  el.dispatchEvent(event);
  await flushPromises();
  return event;
};

const dropOn = async (el: Element, files: File[]) => {
  const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown };
  event.dataTransfer = { files, types: ['Files'] };
  el.dispatchEvent(event);
  await flushPromises();
  return event;
};

beforeEach(() => {
  setup();
  resetToasts();
  stubClipboard(undefined);
});
afterEach(() => {
  resetToasts();
  restoreClipboard();
});

describe('DropZone', () => {
  it('emits the accepted files from the input and clears it', async () => {
    const w = mountIt();
    const input = w.get('[data-test="file-input"]');
    Object.defineProperty(input.element, 'files', { value: [pdf()], configurable: true });
    await input.trigger('change');
    await flushPromises();
    expect(w.emitted('files')?.[0]).toEqual([[expect.any(File)]]);
    w.unmount();
  });

  it('refuses a wrong type with a notice and does not emit it', async () => {
    const w = mountIt();
    await dropOn(w.get('button').element, [new File(['x'], 'foto.png', { type: 'image/png' })]);
    expect(w.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value[0].label).toContain('foto.png');
    w.unmount();
  });

  it('accepts a video with no declared MIME on drop and rejects an unrelated blank-MIME file', async () => {
    const videoAccept = { mime: ['video/*'], ext: [] };
    const video = new File(['video'], 'film.mp4');
    const videoZone = mountIt({ accept: videoAccept });
    await dropOn(videoZone.get('.vk-drop').element, [video]);
    expect(videoZone.emitted('files')?.[0]?.[0]).toEqual([video]);
    videoZone.unmount();

    const wrongZone = mountIt({ accept: videoAccept });
    await dropOn(wrongZone.get('.vk-drop').element, [new File(['text'], 'notes.txt')]);
    expect(wrongZone.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value[0]?.label).toContain('notes.txt');
    wrongZone.unmount();
  });

  it('refuses a PNG renamed to .pdf (magic bytes)', async () => {
    const w = mountIt();
    await dropOn(w.get('button').element, [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'falso.pdf', { type: 'application/pdf' })]);
    expect(w.emitted('files')).toBeUndefined();
    w.unmount();
  });

  it('keeps only one file when multiple is false', async () => {
    const w = mountIt({ multiple: false });
    await dropOn(w.get('button').element, [pdf('um.pdf'), pdf('dois.pdf')]);
    const sent = (w.emitted('files') ?? [[[]]])[0][0] as File[];
    expect(sent.map((f) => f.name)).toEqual(['um.pdf']);
    w.unmount();
  });

  it('a file dropped outside the zone does not make the browser navigate', () => {
    const w = mountIt();
    const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown };
    event.dataTransfer = { types: ['Files'] };
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    w.unmount();
  });

  it('does not block dropping text into a field elsewhere on the page', () => {
    const w = mountIt();
    const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown };
    event.dataTransfer = { types: ['text/plain'] };
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    w.unmount();
  });

  it('caps the number of files with maxFiles and says so', async () => {
    const w = mountIt({ limits: { maxFiles: 1 } });
    await dropOn(w.get('button').element, [pdf('um.pdf'), pdf('dois.pdf')]);
    expect(((w.emitted('files') ?? [[[]]])[0][0] as File[]).length).toBe(1);
    expect(useToasts().toasts.value.some((t) => t.label.includes('1'))).toBe(true);
    w.unmount();
  });

  it('accepts files pasted on a page with one dropzone', async () => {
    const w = mountIt();
    const event = await pasteOn(document.body, { files: [pdf()] });
    expect(w.emitted('files')?.[0]).toEqual([[expect.any(File)]]);
    expect(event.defaultPrevented).toBe(true);
    expect(useToasts().toasts.value[0].label.toLowerCase()).toContain('transferência');
    w.unmount();
  });

  it('ignores plain text for a PDF-only tool and omits text from mixed paste payloads', async () => {
    const w = mountIt();
    const textEvent = await pasteOn(document.body, { text: 'clipboard notes' });
    expect(textEvent.defaultPrevented).toBe(false);
    expect(w.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value).toHaveLength(0);

    const mixedEvent = await pasteOn(document.body, { files: [pdf()], text: 'clipboard notes' });
    expect(mixedEvent.defaultPrevented).toBe(true);
    expect((w.emitted('files')?.[0]?.[0] as File[] | undefined)?.map(file => file.name)).toEqual(['a.pdf']);
    expect(useToasts().toasts.value.some(toast => toast.tone === 'warn')).toBe(false);
    w.unmount();
  });

  it('does not create a text file from the clipboard button for a PDF-only tool', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>().mockResolvedValue('clipboard notes') });
    const w = mountIt();
    await flushPromises();
    await w.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();

    expect(w.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value.some(toast => toast.label.includes('pasted.txt'))).toBe(false);
    w.unmount();
  });

  it('routes page paste only to the dropzone containing the paste target', async () => {
    const first = mountIt();
    const second = mountIt();
    const event = await pasteOn(second.get('.vk-drop').element, { files: [pdf()] });

    expect(event.defaultPrevented).toBe(true);
    expect(first.emitted('files')).toBeUndefined();
    expect(second.emitted('files')?.[0]).toEqual([[expect.any(File)]]);
    first.unmount();
    second.unmount();
  });

  it('accepts an image exposed as a clipboard item', async () => {
    const image = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'image.png', { type: 'image/png' });
    const w = mountIt({ accept: { mime: ['image/*'], ext: ['.png'] } });
    await pasteOn(document.body, { items: [image] });
    expect((w.emitted('files')?.[0]?.[0] as File[] | undefined)?.map(file => file.name)).toEqual(['image.png']);
    w.unmount();
  });

  it('reads an image from the clipboard button', async () => {
    const blob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    const getType = vi.fn<ClipboardReadItem['getType']>().mockResolvedValue(blob);
    const read = vi.fn<() => Promise<ClipboardReadItem[]>>().mockResolvedValue([{ types: ['image/png'], getType }]);
    stubClipboard({ read });
    const w = mountIt({ accept: { mime: ['image/*'], ext: ['.png'] } });
    await flushPromises();
    await w.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();
    const pasted = (w.emitted('files')?.[0]?.[0] as File[] | undefined)?.[0];
    expect(read).toHaveBeenCalledOnce();
    expect(pasted).toBeInstanceOf(File);
    expect(pasted?.type).toBe('image/png');
    expect(w.find('[aria-live="polite"]').text()).toBe('');
    expect(useToasts().toasts.value[0]?.label.toLowerCase()).toContain('transferência');
    w.unmount();
  });

  it('uses only the highest-fidelity accepted representation from each clipboard item', async () => {
    const textBlob = new Blob(['copied table'], { type: 'text/plain' });
    const imageBlob = new Blob(['image bytes'], { type: 'image/png' });
    const getType = vi.fn<ClipboardReadItem['getType']>().mockImplementation(async type => type === 'text/plain' ? textBlob : imageBlob);
    const read = vi.fn<() => Promise<ClipboardReadItem[]>>().mockResolvedValue([{ types: ['text/plain', 'image/png'], getType }]);
    stubClipboard({ read });
    const w = mountIt({ accept: { mime: ['image/*', 'text/plain'], ext: ['.png', '.txt'] } });

    await flushPromises();
    await w.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();

    const pasted = (w.emitted('files')?.[0]?.[0] as File[] | undefined) ?? [];
    expect(pasted).toHaveLength(1);
    expect(pasted[0]).toMatchObject({ name: 'pasted.png', type: 'image/png' });
    w.unmount();
  });

  it('keeps the 3G2 extension for video/3gpp2 clipboard data', async () => {
    const blob = new Blob(['video'], { type: 'video/3gpp2' });
    const getType = vi.fn<ClipboardReadItem['getType']>().mockResolvedValue(blob);
    const read = vi.fn<() => Promise<ClipboardReadItem[]>>().mockResolvedValue([{ types: ['video/3gpp2'], getType }]);
    stubClipboard({ read });
    const w = mountIt({ accept: { mime: ['video/*'], ext: [] } });
    await flushPromises();
    await w.get('[data-test="clipboard-paste"]').trigger('click');
    await flushPromises();

    const pasted = (w.emitted('files')?.[0]?.[0] as File[] | undefined)?.[0];
    expect(pasted?.name).toBe('pasted.3g2');
    expect(pasted?.type).toBe('video/3gpp2');
    w.unmount();
  });

  it('does not open the file picker when the clipboard button is clicked during a pending read', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>(() => new Promise<string>(() => {})) });
    const w = mountIt();
    await flushPromises();
    const inputClick = vi.spyOn(w.get('[data-test="file-input"]').element as HTMLInputElement, 'click').mockImplementation(() => {});
    const button = w.get('[data-test="clipboard-paste"]');
    await button.trigger('click');
    expect(button.attributes('disabled')).toBeDefined();

    button.element.parentElement?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(inputClick).not.toHaveBeenCalled();
    w.unmount();
  });

  it('turns pasted text into a file when the tool accepts text', async () => {
    const w = mountIt({ accept: { mime: ['text/plain'], ext: ['.txt'] } });
    await pasteOn(document.body, { text: 'clipboard text' });
    const sent = (w.emitted('files')?.[0]?.[0] as File[] | undefined)?.[0];
    expect(sent?.name).toBe('pasted.txt');
    expect(sent?.size).toBe(14);
    w.unmount();
  });

  it('keeps both pasted files and compatible text from a mixed clipboard', async () => {
    const w = mountIt({ accept: { mime: ['application/pdf', 'text/plain'], ext: ['.pdf', '.txt'] } });
    await pasteOn(document.body, { files: [pdf()], text: 'notes' });
    expect((w.emitted('files')?.[0]?.[0] as File[] | undefined)?.map(file => file.name)).toEqual(['a.pdf', 'pasted.txt']);
    w.unmount();
  });

  it('rejects a pasted file that does not match the tool type', async () => {
    const w = mountIt();
    await pasteOn(document.body, { files: [new File(['image'], 'foto.png', { type: 'image/png' })] });
    expect(w.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value[0].label).toContain('foto.png');
    w.unmount();
  });

  it('leaves paste events in text fields to the browser', async () => {
    const w = mountIt();
    const field = document.createElement('textarea');
    document.body.append(field);
    const event = await pasteOn(field, { files: [pdf()], text: 'typed text' });
    expect(event.defaultPrevented).toBe(false);
    expect(w.emitted('files')).toBeUndefined();
    field.remove();
    w.unmount();
  });

  it('reports when the clipboard button finds no supported content', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>().mockResolvedValue('') });
    const w = mountIt({ accept: { mime: ['text/plain'], ext: ['.txt'] } });
    await flushPromises();
    const button = w.find('[data-test="clipboard-paste"]');
    expect(button.exists()).toBe(true);
    await button.trigger('click');
    await flushPromises();
    expect(w.emitted('files')).toBeUndefined();
    expect(useToasts().toasts.value[0].label.toLowerCase()).toContain('transferência');
    w.unmount();
  });

  it('falls back to readText when clipboard read permission is denied', async () => {
    const readText = vi.fn<Clipboard['readText']>().mockResolvedValue('clipboard text');
    stubClipboard({ read: vi.fn<Clipboard['read']>().mockRejectedValue(new DOMException('denied', 'NotAllowedError')), readText });
    const w = mountIt({ accept: { mime: ['text/plain'], ext: ['.txt'] } });
    await flushPromises();
    const button = w.find('[data-test="clipboard-paste"]');
    expect(button.exists()).toBe(true);
    await button.trigger('click');
    await flushPromises();
    const sent = (w.emitted('files')?.[0]?.[0] as File[] | undefined)?.[0];
    expect(sent).toBeInstanceOf(File);
    expect(readText).toHaveBeenCalledOnce();
    expect(sent?.name).toBe('pasted.txt');
    w.unmount();
  });

  it('shows the clipboard button when supported and hides it when unavailable', async () => {
    stubClipboard({ readText: vi.fn<Clipboard['readText']>() });
    const supported = mountIt();
    await flushPromises();
    expect(supported.find('[data-test="clipboard-paste"]').exists()).toBe(true);
    supported.unmount();

    stubClipboard(undefined);
    const w = mountIt();
    await flushPromises();
    expect(w.find('[data-test="clipboard-paste"]').exists()).toBe(false);
    w.unmount();
  });
});

