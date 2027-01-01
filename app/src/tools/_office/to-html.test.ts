// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { officeToHtml } from './to-html';

const { readFileSync } = (globalThis.process as NodeJS.Process).getBuiltinModule('node:fs') as typeof import('node:fs');
const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../../../smoke/lane-c/fixtures/office/${name}`, import.meta.url)));
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('officeToHtml', () => {
  it('turns a DOCX into a complete HTML document with its text', async () => {
    const html = decode(await officeToHtml('text', fixture('probe.docx')));
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toMatch(/<html>/i);
    expect(html).toContain('Document conversion probe 42');
  });

  it('turns every sheet of an XLSX into an HTML table', async () => {
    const html = decode(await officeToHtml('sheet', fixture('probe.xlsx')));
    expect(html).toMatch(/<html>/i);
    expect(html).toContain('<table>');
    expect(html).toContain('Name');
    expect(html).toContain('Alpha');
    expect(html).toContain('42');
  });

  it('turns a PPTX into HTML with every slide text', async () => {
    const html = decode(await officeToHtml('slides', fixture('probe.pptx')));
    expect(html).toMatch(/<html>/i);
    expect(html).toContain('Presentation conversion probe 42');
  });

  it('rejects bytes that are not the expected Office format', async () => {
    await expect(officeToHtml('text', new Uint8Array([1, 2, 3]))).rejects.toThrow();
    await expect(officeToHtml('sheet', new Uint8Array([1, 2, 3]))).rejects.toThrow();
    await expect(officeToHtml('slides', new Uint8Array([1, 2, 3]))).rejects.toThrow();
  });
});