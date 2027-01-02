import { describe, expect, it, vi } from 'vitest';
import { ConvertFailedError, LockedError, SameFormatError, UnknownFormatError, UnsupportedPairError, convertOffice } from './service';
import type { OfficeEngine, OfficeJob } from './service';

const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const zipBytes = (extra: number[] = []) => new Uint8Array([...ZIP, ...extra]);
const oleBytes = (extra: number[] = []) => new Uint8Array([...OLE, ...extra]);
const textBytes = (text: string) => new TextEncoder().encode(text);
const file = (name: string, content: Uint8Array | string = zipBytes()) => new File([content as BlobPart], name);
const corrupt = () => textBytes('this is not a zip archive or an office file');
const pdfBytes = textBytes('%PDF-1.7 fake');
const { readFileSync } = (globalThis.process as NodeJS.Process).getBuiltinModule('node:fs') as typeof import('node:fs');
const fixture = (name: string) => new Uint8Array(readFileSync(`${import.meta.dirname}/../../../smoke/lane-c/fixtures/office/${name}`));

describe('convertOffice', () => {
  it('hands the engine the bytes, the name and both formats, and names and types the result', async () => {
    const jobs: OfficeJob[] = [];
    const engine: OfficeEngine = async (job) => {
      jobs.push(job);
      return pdfBytes;
    };
    const source = zipBytes([0x61, 0x62, 0x63]);
    const out = await convertOffice(file('Letter.DOCX', source), 'pdf', engine);
    expect(out.name).toBe('Letter.pdf');
    expect(out.type).toBe('application/pdf');
    expect(new Uint8Array(await out.arrayBuffer())).toEqual(pdfBytes);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ name: 'Letter.DOCX', from: 'docx', to: 'pdf', password: undefined });
    expect([...jobs[0].data]).toEqual([...source]);
  });

  it('passes the password and the abort signal through', async () => {
    const engine = vi.fn<OfficeEngine>(async () => pdfBytes);
    const ctrl = new AbortController();
    await convertOffice(file('a.odt'), 'docx', engine, { password: 's3cret', signal: ctrl.signal });
    expect(engine).toHaveBeenCalledWith(expect.objectContaining({ password: 's3cret' }), ctrl.signal);
  });

  it('refuses a file LibreOffice does not open, without calling the engine', async () => {
    const engine = vi.fn<OfficeEngine>(async () => pdfBytes);
    await expect(convertOffice(file('photo.png'), 'pdf', engine)).rejects.toBeInstanceOf(UnknownFormatError);
    await expect(convertOffice(file('book.pdf'), 'docx', engine)).rejects.toBeInstanceOf(UnknownFormatError);
    expect(engine).not.toHaveBeenCalled();
  });

  it('refuses the same format and impossible pairs before loading the engine', async () => {
    const engine = vi.fn<OfficeEngine>(async () => pdfBytes);
    await expect(convertOffice(file('a.docx'), 'docx', engine)).rejects.toBeInstanceOf(SameFormatError);
    await expect(convertOffice(file('a.xlsx'), 'docx', engine)).rejects.toBeInstanceOf(UnsupportedPairError);
    expect(engine).not.toHaveBeenCalled();
  });

  it('refuses damaged files whose content is not what their extension says, without calling the engine', async () => {
    const engine = vi.fn<OfficeEngine>(async () => pdfBytes);
    for (const [name, to] of [
      ['damaged.rtf', 'pdf'],
      ['damaged.odp', 'pdf'],
      ['damaged.odt', 'pdf'],
      ['damaged.xls', 'pdf'],
      ['damaged.doc', 'pdf'],
      ['damaged.docx', 'pdf'],
      ['damaged.pptx', 'odp'],
      ['damaged.html', 'pdf'],
    ] as const) {
      await expect(convertOffice(file(name, corrupt()), to, engine), name).rejects.toBeInstanceOf(ConvertFailedError);
    }
    expect(engine).not.toHaveBeenCalled();
  });

  it('accepts the real signatures of every container, including an encrypted OOXML OLE package', async () => {
    const jobs: OfficeJob[] = [];
    const engine: OfficeEngine = async (job) => {
      jobs.push(job);
      return pdfBytes;
    };
    await convertOffice(file('rich.rtf', textBytes(String.raw`{\rtf1\ansi hello}`)), 'pdf', engine);
    await convertOffice(file('page.html', textBytes('<!doctype html><html><body>hello</body></html>')), 'pdf', engine);
    await convertOffice(file('legacy.doc', oleBytes()), 'pdf', engine);
    await convertOffice(file('legacy.xls', oleBytes()), 'pdf', engine);
    await convertOffice(file('legacy.ppt', oleBytes()), 'pdf', engine);
    await expect(convertOffice(file('locked.docx', oleBytes()), 'pdf', engine)).rejects.toBeInstanceOf(LockedError);
    await convertOffice(file('locked.xlsx', fixture('protected-values.xlsx')), 'pdf', engine, { password: 's3cret' });
    await convertOffice(file('sheet.ods'), 'csv', engine);
    expect(jobs).toHaveLength(7);
    expect(jobs[5]).toMatchObject({ name: 'locked.xlsx', from: 'xlsx', to: 'pdf', password: undefined });
    expect(Array.from(jobs[5]!.data.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it('keeps a wrong password locked without sending encrypted bytes to the engine', async () => {
    const engine = vi.fn<OfficeEngine>(async () => pdfBytes);
    await expect(
      convertOffice(file('locked.xlsx', fixture('protected-values.xlsx')), 'pdf', engine, { password: 'incorrect-password' }),
    ).rejects.toBeInstanceOf(LockedError);
    expect(engine).not.toHaveBeenCalled();
  });

  it('treats an empty answer from the engine as a failed conversion, not as a finished file', async () => {
    await expect(convertOffice(file('a.docx'), 'pdf', async () => new Uint8Array())).rejects.toBeInstanceOf(ConvertFailedError);
  });

  it('lets the engine errors through untouched', async () => {
    const locked = new LockedError('password');
    await expect(convertOffice(file('a.docx'), 'pdf', async () => { throw locked; })).rejects.toBe(locked);
  });
});

describe('convertOffice with a CSV input', () => {
  // LibreOffice's CSV import hangs in the browser (and opens an empty sheet in node), so the CSV is turned into
  // a workbook here and the engine only ever sees an XLSX.
  it('hands the engine a workbook with the cells, never the raw CSV', async () => {
    const jobs: OfficeJob[] = [];
    const engine: OfficeEngine = async (job) => {
      jobs.push(job);
      return pdfBytes;
    };
    const out = await convertOffice(file('teste.csv', 'Nome;Valor\nCoração;7\n'), 'xlsx', engine);
    expect(out.name).toBe('teste.xlsx');
    expect(jobs[0]).toMatchObject({ name: 'teste.xlsx', from: 'xlsx', to: 'xlsx' });
    expect(new TextDecoder('latin1').decode(jobs[0].data.slice(0, 2))).toBe('PK');
  });
});
