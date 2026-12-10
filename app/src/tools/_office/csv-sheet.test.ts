import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { csvToXlsx, decodeCsv } from './csv-sheet';

const sheetOf = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']);

describe('csvToXlsx', () => {
  it('is a zip with the parts Excel needs', () => {
    const files = Object.keys(unzipSync(csvToXlsx('a,b\n1,2\n')));
    expect(files).toEqual(expect.arrayContaining(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml']));
  });

  it('detects the separator and keeps accents; numbers become number cells and the rest text', () => {
    const xml = sheetOf(csvToXlsx('Nome;Valor\nCoração;12,5\nAção;7\n'));
    expect(xml).toContain('<c r="A1" t="inlineStr"><is><t>Nome</t></is></c>');
    expect(xml).toContain('<c r="B1" t="inlineStr"><is><t>Valor</t></is></c>');
    expect(xml).toContain('<is><t>Coração</t></is>');
    expect(xml).toContain('<is><t>12,5</t></is>');
    expect(xml).toContain('<c r="B3"><v>7</v></c>');
  });

  it('keeps quoted separators and line breaks inside one cell, and escapes XML characters', () => {
    const xml = sheetOf(csvToXlsx('a,b\n"x,1","l1\nl2 <&>"\n'));
    expect(xml).toContain('<is><t>x,1</t></is>');
    expect(xml).toContain('<is><t xml:space="preserve">l1\nl2 &lt;&amp;&gt;</t></is>');
  });

  it('pads short rows and skips empty cells', () => {
    const xml = sheetOf(csvToXlsx('a,b,c\n1,,3\n'));
    expect(xml).toContain('<c r="A2"><v>1</v></c>');
    expect(xml).not.toContain('r="B2"');
    expect(xml).toContain('<c r="C2"><v>3</v></c>');
  });

  it('drops characters XML cannot hold and handles an empty file', () => {
    expect(sheetOf(csvToXlsx('a\u0000b\n'))).toContain('<t>ab</t>');
    expect(sheetOf(csvToXlsx(''))).toContain('<sheetData>');
  });
});

describe('decodeCsv', () => {
  it('reads UTF-8 (with or without BOM) and falls back to Windows-1252', () => {
    expect(decodeCsv(new TextEncoder().encode('Ação'))).toBe('Ação');
    expect(decodeCsv(new Uint8Array([0xEF, 0xBB, 0xBF, 0x41]))).toBe('A');
    expect(decodeCsv(new Uint8Array([0x41, 0xE7, 0xE3, 0x6F]))).toBe('Ação');
  });
});
