// The original (src/pages/tools/pdf/pdf-to-epub) has no test.
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { convertPdfToEpub } from './service';

const pdf = vi.hoisted(() => ({
  pages: [] as string[][],
  failure: null as Error | null,
  workerSrc: '',
  destroyed: 0,
  passwords: [] as (string | undefined)[],
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {
    set workerSrc(value: string) {
      pdf.workerSrc = value;
    },
  },
  getDocument: (params: { password?: string }) => {
    pdf.passwords.push(params.password);
    const promise = pdf.failure
      ? Promise.reject(pdf.failure)
      : Promise.resolve({
        numPages: pdf.pages.length,
        getPage: async (n: number) => ({ getTextContent: async () => ({ items: pdf.pages[n - 1].map((str) => ({ str })) }) }),
      });
    return {
      promise,
      destroy: async () => {
        pdf.destroyed++;
      },
    };
  },
}));

beforeEach(() => {
  Object.assign(pdf, { pages: [['Hello', 'world', '', '', 'Second paragraph'], ['Page two']], failure: null, destroyed: 0, passwords: [] });
});

const input = () => new File(['%PDF-1.7'], 'My Book.pdf', { type: 'application/pdf' });
const open = async (file: Blob) => JSZip.loadAsync(await file.arrayBuffer());
const text = (zip: JSZip, path: string) => zip.file(path)!.async('string');

describe('convertPdfToEpub', () => {
  it('writes an epub with one chapter per page, named after the PDF', async () => {
    const epub = await convertPdfToEpub(input());

    expect([epub.name, epub.type]).toEqual(['My Book.epub', 'application/epub+zip']);
    const zip = await open(epub);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await text(zip, 'mimetype')).toBe('application/epub+zip');
    expect(await text(zip, 'META-INF/container.xml')).toContain('full-path="OEBPS/content.opf"');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:title>My Book</dc:title>');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<itemref idref="chapter2"/>');
    expect(await text(zip, 'OEBPS/toc.ncx')).toContain('<content src="chapter2.xhtml"/>');
    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<p>Hello world</p>\n<p>Second paragraph</p>');
  });

  it('escapes text that would break the XML of the book', async () => {
    pdf.pages = [['if a < b && b > c']];
    const file = new File(['%PDF-1.7'], 'Q&A <draft>.pdf', { type: 'application/pdf' });

    const zip = await open(await convertPdfToEpub(file));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<p>if a &lt; b &amp;&amp; b &gt; c</p>');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:title>Q&amp;A &lt;draft&gt;</dc:title>');
    expect(await text(zip, 'OEBPS/toc.ncx')).toContain('<text>Q&amp;A &lt;draft&gt;</text>');
  });

  it('drops control characters that XML does not allow', async () => {
    pdf.pages = [['a\u0000b\u000Bc']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<p>abc</p>');
  });

  it('does not sign the book as another app', async () => {
    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:creator>Converted by Virki</dc:creator>');
  });

  it('reports progress page by page and closes the PDF', async () => {
    const seen: number[] = [];

    await convertPdfToEpub(input(), { progress: (p) => seen.push(p) });

    expect(seen).toEqual([0.5, 1]);
    expect(pdf.destroyed).toBe(1);
    expect(pdf.workerSrc).toContain('pdf.worker');
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(convertPdfToEpub(input(), { signal: controller.signal })).rejects.toThrow();
    expect(pdf.destroyed).toBe(1);
  });
});

describe('pdf-to-epub tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'pdf-to-epub')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('takes PDFs and has no options, like the original', async () => {
    const { template, category, options, accept } = await config();
    expect([template, category, options]).toEqual(['arquivos', 'PDF', []]);
    expect(accept?.ext).toEqual(['.pdf']);
  });

  it('run returns the epub', async () => {
    const { run } = await config();

    const result = await run({ id: 'f1', file: input() }, {}, ctx);

    expect(result).toMatchObject({ id: 'f1', status: 'ok', name: 'My Book.epub' });
  });

  it('run asks for the password of a locked PDF, and says when it is wrong', async () => {
    pdf.failure = Object.assign(new Error('No password given'), { name: 'PasswordException' });
    const { run } = await config();

    expect(await run({ id: 'f1', file: input() }, {}, ctx)).toEqual({ id: 'f1', status: 'locked' });
    expect(await run({ id: 'f1', file: input(), password: 'nope' }, {}, ctx))
      .toEqual({ id: 'f1', status: 'locked', error: { code: 'wrong-password' } });
    expect(pdf.passwords).toEqual([undefined, 'nope']);
  });

  it('run explains a broken PDF', async () => {
    pdf.failure = Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' });
    const { run, errors } = await config();

    const result = await run({ id: 'f1', file: input() }, {}, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'bad-pdf' } });
    expect(errors).toContain('bad-pdf');
  });
});
