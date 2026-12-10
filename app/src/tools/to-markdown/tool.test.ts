// @vitest-environment jsdom
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';
import './index';

const pdf = vi.hoisted(() => ({ pages: [] as { str: string; transform: number[]; height: number }[][], failure: null as Error | null, passwords: [] as (string | undefined)[] }));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: (params: { password?: string }) => {
    pdf.passwords.push(params.password);
    return {
      promise: pdf.failure
        ? Promise.reject(pdf.failure)
        : Promise.resolve({ numPages: pdf.pages.length, getPage: async (n: number) => ({ getTextContent: async () => ({ items: pdf.pages[n - 1] }) }) }),
      destroy: async () => {},
    };
  },
}));

const text = (str: string, y: number, size = 12) => ({ str, transform: [size, 0, 0, size, 0, y], height: size });
const config = () => vkToolConfigs().find((c) => c.id === 'to-markdown')!;
const go = (file: File, password?: string) => config().run({ id: 'x', file, password }, optionDefaults(config()), { signal: new AbortController().signal, progress: () => {} });

beforeEach(() => {
  pdf.pages = [[text('Title', 700, 24), text('Body text of the file goes here', 660)]];
  pdf.failure = null;
  pdf.passwords = [];
});

describe('to-markdown', () => {
  it('converts a PDF and names the file after it', async () => {
    const r = await go(new File(['%PDF'], 'Report.pdf', { type: 'application/pdf' }));
    expect(r).toMatchObject({ status: 'ok', name: 'Report.md' });
    expect(await r.blob!.text()).toBe('# Title\n\nBody text of the file goes here\n');
  });

  it('says a PDF with no text is probably a scan', async () => {
    pdf.pages = [[text('', 700)]];
    expect(await go(new File(['%PDF'], 'scan.pdf'))).toMatchObject({ status: 'error', error: { code: 'no-text' } });
  });

  it('asks for the password of a locked PDF, then says when it is wrong', async () => {
    pdf.failure = Object.assign(new Error('locked'), { name: 'PasswordException' });
    expect(await go(new File(['%PDF'], 'a.pdf'))).toMatchObject({ status: 'locked' });
    expect(await go(new File(['%PDF'], 'a.pdf'), 'nope')).toMatchObject({ status: 'locked', error: { code: 'wrong-password' } });
    expect(pdf.passwords).toEqual([undefined, 'nope']);
  });

  it('reports a broken PDF', async () => {
    pdf.failure = new Error('Invalid PDF structure');
    expect(await go(new File(['junk'], 'a.pdf'))).toMatchObject({ status: 'error', error: { code: 'bad-pdf' } });
  });

  it('converts a PowerPoint file by its extension and reports a broken one', async () => {
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="1" name="t"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Hello</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');
    const r = await go(new File([await zip.generateAsync({ type: 'arraybuffer' })], 'Deck.pptx'));
    expect(r).toMatchObject({ status: 'ok', name: 'Deck.md' });
    expect(await r.blob!.text()).toBe('<!-- Slide 1 -->\n\n# Hello\n');
    expect(await go(new File(['not a zip'], 'bad.pptx'))).toMatchObject({ status: 'error', error: { code: 'bad-pptx' } });
  });
});
