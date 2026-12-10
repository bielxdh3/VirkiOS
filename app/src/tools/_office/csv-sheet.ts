// Turns CSV text into a minimal XLSX workbook. LibreOffice's own CSV import cannot be used in the browser build: it
// never returns (and in node it opens an empty sheet), so a CSV is turned into a workbook here and the engine only
// ever opens an XLSX.
import { strToU8, zipSync } from 'fflate';
import { detectDelimiter, parseRecord, splitRecords, stripBom } from '../csv-split/csv';

export { csvToXlsx, decodeCsv };

/** UTF-8 when the bytes are valid UTF-8 (a BOM is dropped), otherwise Windows-1252 (the usual Excel export). */
function decodeCsv(bytes: Uint8Array): string {
  try {
    return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  }
  catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
/** Drops the characters XML 1.0 cannot hold at all (most control characters, U+FFFE and U+FFFF). */
function stripInvalidXml(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    const bad = (code < 0x20 && code !== 0x09 && code !== 0x0A && code !== 0x0D) || code === 0xFFFE || code === 0xFFFF;
    out += bad ? '' : ch;
  }
  return out;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** `0` is A, `26` is AA. */
function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

function cell(ref: string, raw: string): string {
  const value = stripInvalidXml(raw);
  if (value === '') {
    return '';
  }
  if (NUMBER.test(value)) {
    return `<c r="${ref}"><v>${value}</v></c>`;
  }
  const space = /^\s|\s$|\n/.test(value) ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" t="inlineStr"><is><t${space}>${escapeXml(value)}</t></is></c>`;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function csvToXlsx(text: string): Uint8Array {
  const source = stripBom(text);
  const delimiter = detectDelimiter(source);
  const rows = splitRecords(source).map((record) => parseRecord(record, delimiter));
  const sheetRows = rows
    .map((fields, r) => `<row r="${r + 1}">${fields.map((field, c) => cell(`${columnName(c)}${r + 1}`, field)).join('')}</row>`)
    .join('');
  return zipSync({
    '[Content_Types].xml': strToU8(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels': strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(`${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`),
  });
}
