import { describe, expect, it, vi } from 'vitest';
import { ConvertFailedError, LockedError, SameFormatError, UnknownFormatError, UnsupportedPairError, convertOffice } from './service';
import type { OfficeEngine, OfficeJob } from './service';

const file = (name: string, text = 'hello') => new File([text], name);
const pdfBytes = new TextEncoder().encode('%PDF-1.7 fake');

describe('convertOffice', () => {
  it('hands the engine the bytes, the name and both formats, and names and types the result', async () => {
    const jobs: OfficeJob[] = [];
    const engine: OfficeEngine = async (job) => {
      jobs.push(job);
      return pdfBytes;
    };
    const out = await convertOffice(file('Letter.DOCX', 'abc'), 'pdf', engine);
    expect(out.name).toBe('Letter.pdf');
    expect(out.type).toBe('application/pdf');
    expect(new Uint8Array(await out.arrayBuffer())).toEqual(pdfBytes);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ name: 'Letter.DOCX', from: 'docx', to: 'pdf', password: undefined });
    expect([...jobs[0].data]).toEqual([...new TextEncoder().encode('abc')]);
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
