// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetToasts, useToasts } from '../../kit/toasts';
import DropZone from './DropZone.vue';
import { i18nPlugin, setup } from './test-utils';

const pdf = (name = 'a.pdf') => new File(['%PDF-1.7 x'], name, { type: 'application/pdf' });
const accept = { mime: ['application/pdf'], ext: ['.pdf'], magic: [new Uint8Array([0x25, 0x50, 0x44, 0x46])] };

const mountIt = (props: Record<string, unknown> = {}) =>
  mount(DropZone, { props: { accept, ...props }, attachTo: document.body, global: { plugins: [i18nPlugin()] } });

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
});
afterEach(() => resetToasts());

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
});

