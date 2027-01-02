// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { ConvertFailedError, LockedError, SameFormatError, convertOffice } from './service';
import type { OfficeEngine, OfficeJob } from './service';

const { readFileSync } = (globalThis.process as NodeJS.Process).getBuiltinModule('node:fs') as typeof import('node:fs');
const fixture = (name: string) => new Uint8Array(readFileSync(`${import.meta.dirname}/../../../smoke/lane-c/fixtures/office/${name}`));
const textBytes = (text: string) => new TextEncoder().encode(text);
const zipBytes = () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
const oleBytes = () => new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const file = (name: string, content: Uint8Array) => new File([content as BlobPart], name);

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const visibleText = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

async function htmlFrom(name: string, content: Uint8Array, engine: OfficeEngine, opts?: Parameters<typeof convertOffice>[3]) {
  const out = await convertOffice(file(name, content), 'html', engine, opts);
  const bytes = new Uint8Array(await out.arrayBuffer());
  const html = decode(bytes);
  expect(html).toMatch(/^<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">/i);
  expect(html).toContain('</html>');
  return { out, html, text: visibleText(html) };
}

describe('convertOffice to HTML', () => {
  it('builds HTML straight from DOCX, XLSX and PPTX without starting the engine', async () => {
    for (const [name, source, result, htmlMarkers, textMarkers] of [
      ['Report.DOCX', fixture('probe.docx'), 'Report.html', [], ['Virki office probe', 'Document conversion probe 42']],
      ['book.xlsx', fixture('probe.xlsx'), 'book.html', ['<table>'], ['Name', 'Value', 'Alpha', '42']],
      ['slides.pptx', fixture('probe.pptx'), 'slides.html', [], ['Virki office probe', 'Presentation conversion probe 42']],
    ] as const) {
      const engine = vi.fn<OfficeEngine>(async () => new Uint8Array());
      const { out, html, text } = await htmlFrom(name, source as Uint8Array, engine);
      expect(out.name, name).toBe(result);
      expect(out.type, name).toBe('text/html');
      expect(engine, name).not.toHaveBeenCalled();
      for (const marker of htmlMarkers) {
        expect(html, name).toContain(marker);
      }
      for (const marker of textMarkers) {
        expect(text, name).toContain(marker);
      }
    }
  });

  it('converts every other input format to its OOXML middle format before building HTML', async () => {
    const cases = [
      { from: 'doc', name: 'legacy.doc', data: oleBytes(), middle: 'docx', middleBytes: fixture('probe.docx'), htmlMarkers: [], textMarkers: ['Virki office probe', 'Document conversion probe 42'] },
      { from: 'odt', name: 'writer.odt', data: zipBytes(), middle: 'docx', middleBytes: fixture('probe.docx'), htmlMarkers: [], textMarkers: ['Document conversion probe 42'] },
      { from: 'rtf', name: 'rich.rtf', data: textBytes(String.raw`{\rtf1\ansi hello}`), middle: 'docx', middleBytes: fixture('probe.docx'), htmlMarkers: [], textMarkers: ['Document conversion probe 42'] },
      { from: 'txt', name: 'notes.txt', data: textBytes('plain text'), middle: 'docx', middleBytes: fixture('probe.docx'), htmlMarkers: [], textMarkers: ['Document conversion probe 42'] },
      { from: 'xls', name: 'legacy.xls', data: oleBytes(), middle: 'xlsx', middleBytes: fixture('probe.xlsx'), htmlMarkers: ['<table>'], textMarkers: ['Name', 'Alpha', '42'] },
      { from: 'ods', name: 'sheet.ods', data: zipBytes(), middle: 'xlsx', middleBytes: fixture('probe.xlsx'), htmlMarkers: ['<table>'], textMarkers: ['Name', 'Alpha', '42'] },
      { from: 'ppt', name: 'legacy.ppt', data: oleBytes(), middle: 'pptx', middleBytes: fixture('probe.pptx'), htmlMarkers: [], textMarkers: ['Presentation conversion probe 42'] },
      { from: 'odp', name: 'slides.odp', data: zipBytes(), middle: 'pptx', middleBytes: fixture('probe.pptx'), htmlMarkers: [], textMarkers: ['Presentation conversion probe 42'] },
    ] as const;

    for (const entry of cases) {
      const jobs: { job: OfficeJob; signal?: AbortSignal }[] = [];
      const engine: OfficeEngine = async (job, signal) => {
        jobs.push({ job, signal });
        return entry.middleBytes;
      };
      const ctrl = new AbortController();
      const { out, html, text } = await htmlFrom(entry.name, entry.data, engine, { password: 's3cret', signal: ctrl.signal });
      expect(out.name, entry.name).toBe(entry.name.replace(/\.[^.]+$/, '.html'));
      expect(jobs, entry.from).toHaveLength(1);
      expect(jobs[0]!.job, entry.from).toMatchObject({
        name: entry.name,
        from: entry.from,
        to: entry.middle,
        password: 's3cret',
      });
      expect(Array.from(jobs[0]!.job.data), entry.from).toEqual(Array.from(entry.data));
      expect(jobs[0]!.signal, entry.from).toBe(ctrl.signal);
      for (const marker of entry.htmlMarkers) {
        expect(html, entry.from).toContain(marker);
      }
      for (const marker of entry.textMarkers) {
        expect(text, entry.from).toContain(marker);
      }
    }
  });

  it('passes an OLE-wrapped OOXML document and its password through LibreOffice before building HTML', async () => {
    const source = oleBytes();
    const jobs: { job: OfficeJob; signal?: AbortSignal }[] = [];
    const engine: OfficeEngine = async (job, signal) => {
      jobs.push({ job, signal });
      return fixture('probe.docx');
    };
    const ctrl = new AbortController();
    const { out, text } = await htmlFrom('locked.docx', source, engine, { password: 's3cret', signal: ctrl.signal });

    expect(out.name).toBe('locked.html');
    expect(text).toContain('Document conversion probe 42');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.job).toMatchObject({ name: 'locked.docx', from: 'docx', to: 'docx', password: 's3cret' });
    expect(Array.from(jobs[0]!.job.data)).toEqual(Array.from(source));
    expect(jobs[0]!.signal).toBe(ctrl.signal);
  });

  it('turns a CSV directly into an HTML table with its real cells', async () => {
    const engine = vi.fn<OfficeEngine>(async () => new Uint8Array());
    const { out, html, text } = await htmlFrom('table.csv', textBytes('Name,Value\nAlpha,42\n'), engine);
    expect(out.name).toBe('table.html');
    expect(engine).not.toHaveBeenCalled();
    expect(html).toContain('<table>');
    expect(text).toContain('Name');
    expect(text).toContain('Alpha');
    expect(text).toContain('42');
  });

  it('reports a failed HTML conversion when the engine answers nothing or reads garbage', async () => {
    await expect(convertOffice(file('notes.txt', textBytes('plain text')), 'html', async () => new Uint8Array()))
      .rejects.toBeInstanceOf(ConvertFailedError);
    for (const [name, data] of [
      ['notes.txt', textBytes('plain text')],
      ['sheet.ods', zipBytes()],
      ['slides.odp', zipBytes()],
    ] as const) {
      await expect(
        convertOffice(file(name, data), 'html', async () => new Uint8Array([1, 2, 3])),
        name,
      ).rejects.toBeInstanceOf(ConvertFailedError);
    }
  });

  it('still refuses HTML to HTML and leaves engine errors untouched', async () => {
    const engine = vi.fn<OfficeEngine>(async () => fixture('probe.docx'));
    const page = textBytes('<!doctype html><html><body>hello</body></html>');
    await expect(convertOffice(file('page.html', page), 'html', engine)).rejects.toBeInstanceOf(SameFormatError);
    expect(engine).not.toHaveBeenCalled();

    const locked = new LockedError('password');
    await expect(convertOffice(file('notes.txt', textBytes('plain text')), 'html', async () => { throw locked; }))
      .rejects.toBe(locked);
  });
});
