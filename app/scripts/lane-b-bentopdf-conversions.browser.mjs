import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { chromium } from '@playwright/test';
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as XLSX from 'xlsx';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const downloadTimeout = 180_000;
const pdfSentinel = 'BENTO_SENTINEL_27C4';
const dataSentinel = 'DATA_SENTINEL_27C4';
const canvasQuadrants = [
  { name: 'top-left red', rgb: [228, 38, 21], x: 0, y: 60 },
  { name: 'top-right blue', rgb: [21, 132, 228], x: 120, y: 60 },
  { name: 'bottom-left green', rgb: [43, 160, 74], x: 0, y: 0 },
  { name: 'bottom-right yellow', rgb: [240, 200, 32], x: 120, y: 0 },
];
const primaryQuadrants = [
  { name: 'top-left red', rgb: [255, 0, 0] },
  { name: 'top-right green', rgb: [0, 255, 0] },
  { name: 'bottom-left blue', rgb: [0, 0, 255] },
  { name: 'bottom-right yellow', rgb: [255, 255, 0] },
];
const bmpColors = [
  { name: 'red', rgb: [228, 34, 34] },
  { name: 'blue', rgb: [34, 34, 228] },
  { name: 'orange', rgb: [228, 160, 34] },
  { name: 'teal', rgb: [34, 160, 228] },
];
const singleRed = [{ name: 'red image pixels', rgb: [228, 38, 21] }];
const execFileAsync = promisify(execFile);

function file(name, mimeType, buffer) {
  return { name, mimeType, buffer };
}

async function canvasImage(context, mimeType, size = 8) {
  const page = await context.newPage();
  try {
    const dataUrl = await page.evaluate(async ({ type, size }) => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new Error('Canvas 2D is unavailable');
      const half = size / 2;
      drawing.fillStyle = '#e42615';
      drawing.fillRect(0, 0, half, half);
      drawing.fillStyle = '#1584e4';
      drawing.fillRect(half, 0, half, half);
      drawing.fillStyle = '#2ba04a';
      drawing.fillRect(0, half, half, half);
      drawing.fillStyle = '#f0c820';
      drawing.fillRect(half, half, half, half);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
      if (!blob) throw new Error(`Chromium cannot encode ${type}`);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return `data:${blob.type};base64,${btoa(String.fromCharCode(...bytes))}`;
    }, { type: mimeType, size });
    return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  } finally {
    await page.close();
  }
}

async function solidPng(context, color, size = 64) {
  const page = await context.newPage();
  try {
    const dataUrl = await page.evaluate(({ color, size }) => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new Error('Canvas 2D is unavailable');
      drawing.fillStyle = color;
      drawing.fillRect(0, 0, size, size);
      return canvas.toDataURL('image/png');
    }, { color, size });
    return Buffer.from(dataUrl.split(',')[1], 'base64');
  } finally {
    await page.close();
  }
}

async function createHeicFixture(context) {
  const png = await canvasImage(context, 'image/png', 64);
  const directory = await mkdtemp(join(tmpdir(), 'lane-b-heic-'));
  try {
    const sourcePath = join(directory, 'source.png');
    const outputPath = join(directory, 'source.heic');
    await writeFile(sourcePath, png);
    await execFileAsync('heif-enc', ['-q', '100', sourcePath, '-o', outputPath], { timeout: 60_000 });
    return await readFile(outputPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function bmpFixture() {
  const width = 8;
  const height = 8;
  const rowBytes = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowBytes * height;
  const result = Buffer.alloc(54 + pixelBytes);
  result.write('BM', 0, 'ascii');
  result.writeUInt32LE(result.length, 2);
  result.writeUInt32LE(54, 10);
  result.writeUInt32LE(40, 14);
  result.writeInt32LE(width, 18);
  result.writeInt32LE(height, 22);
  result.writeUInt16LE(1, 26);
  result.writeUInt16LE(24, 28);
  result.writeUInt32LE(pixelBytes, 34);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 54 + y * rowBytes + x * 3;
      result[offset] = x < width / 2 ? 0x22 : 0xe4;
      result[offset + 1] = y < height / 2 ? 0x22 : 0xa0;
      result[offset + 2] = x < width / 2 ? 0xe4 : 0x22;
    }
  }
  return result;
}

function gifFixture() {
  return Buffer.from([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    0x01, 0x00, 0x01, 0x00,
    0x80, 0x00, 0x00,
    0xe4, 0x26, 0x15,
    0xff, 0xff, 0xff,
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0x02, 0x02, 0x44, 0x01, 0x00,
    0x3b,
  ]);
}

function tiffFixture() {
  const entries = 10;
  const bitsOffset = 8 + 2 + entries * 12 + 4;
  const pixelOffset = bitsOffset + 6;
  const result = Buffer.alloc(pixelOffset + 3);
  result.write('II', 0, 'ascii');
  result.writeUInt16LE(42, 2);
  result.writeUInt32LE(8, 4);
  result.writeUInt16LE(entries, 8);
  let position = 10;

  const tag = (id, type, count, value) => {
    result.writeUInt16LE(id, position);
    result.writeUInt16LE(type, position + 2);
    result.writeUInt32LE(count, position + 4);
    if (type === 3 && count === 1) {
      result.writeUInt16LE(value, position + 8);
    } else {
      result.writeUInt32LE(value, position + 8);
    }
    position += 12;
  };

  tag(256, 4, 1, 1); // ImageWidth
  tag(257, 4, 1, 1); // ImageLength
  tag(258, 3, 3, bitsOffset); // BitsPerSample
  tag(259, 3, 1, 1); // Compression: none
  tag(262, 3, 1, 2); // PhotometricInterpretation: RGB
  tag(273, 4, 1, pixelOffset); // StripOffsets
  tag(277, 3, 1, 3); // SamplesPerPixel
  tag(278, 4, 1, 1); // RowsPerStrip
  tag(279, 4, 1, 3); // StripByteCounts
  tag(284, 3, 1, 1); // PlanarConfiguration
  result.writeUInt32LE(0, position);
  result.writeUInt16LE(8, bitsOffset);
  result.writeUInt16LE(8, bitsOffset + 2);
  result.writeUInt16LE(8, bitsOffset + 4);
  result[pixelOffset] = 0xe4;
  result[pixelOffset + 1] = 0x28;
  result[pixelOffset + 2] = 0x15;
  return result;
}

function mobiFixture(text) {
  const title = Buffer.from('LANE B MOBI FIXTURE', 'utf8');
  const bookText = Buffer.from(`<html><head><title>LANE B MOBI FIXTURE</title></head><body><p>${text}</p></body></html>`, 'utf8');
  const palmRecord = Buffer.alloc(16 + 232 + title.length);
  palmRecord.writeUInt16BE(1, 0);
  palmRecord.writeUInt32BE(bookText.length, 4);
  palmRecord.writeUInt16BE(1, 8);
  palmRecord.writeUInt16BE(4096, 10);
  palmRecord.writeUInt16BE(0, 12);
  palmRecord.writeUInt16BE(0, 14);
  palmRecord.write('MOBI', 16, 'ascii');
  palmRecord.writeUInt32BE(232, 20);
  palmRecord.writeUInt32BE(2, 24);
  palmRecord.writeUInt32BE(65001, 28);
  palmRecord.writeUInt32BE(1, 32);
  palmRecord.writeUInt32BE(6, 36);
  palmRecord.fill(0xff, 40, 80);
  palmRecord.writeUInt32BE(2, 80);
  palmRecord.writeUInt32BE(248, 84);
  palmRecord.writeUInt32BE(title.length, 88);
  palmRecord.writeUInt32BE(9, 92);
  palmRecord.writeUInt32BE(6, 104);
  palmRecord.writeUInt32BE(0xffffffff, 108);
  title.copy(palmRecord, 248);

  const databaseHeader = Buffer.alloc(78);
  Buffer.from('LANE B MOBI FIXTURE', 'ascii').copy(databaseHeader, 0);
  databaseHeader.write('BOOK', 60, 'ascii');
  databaseHeader.write('MOBI', 64, 'ascii');
  databaseHeader.writeUInt32BE(1, 68);
  databaseHeader.writeUInt16BE(2, 76);
  const firstOffset = 78 + 2 * 8 + 2;
  const records = Buffer.alloc(16);
  records.writeUInt32BE(firstOffset, 0);
  records.writeUIntBE(1, 5, 3);
  records.writeUInt32BE(firstOffset + palmRecord.length, 8);
  records.writeUIntBE(2, 13, 3);
  return Buffer.concat([databaseHeader, records, Buffer.alloc(2), palmRecord, bookText]);
}

async function makeZip(files) {
  const zip = new JSZip();
  for (const [name, value, options] of files) zip.file(name, value, options);
  return Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

async function makeOdf(mimeType, body, additionalAutomaticStyles = '') {
  const office = 'urn:oasis:names:tc:opendocument:xmlns:office:1.0';
  const text = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
  const table = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0';
  const draw = 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0';
  const svg = 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0';
  const style = 'urn:oasis:names:tc:opendocument:xmlns:style:1.0';
  const content = `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-content xmlns:office="${office}" xmlns:text="${text}" xmlns:table="${table}" xmlns:draw="${draw}" xmlns:svg="${svg}" xmlns:style="${style}" office:version="1.3"><office:automatic-styles>${additionalAutomaticStyles}<style:style style:name="WideColumn" style:family="table-column"><style:table-column-properties style:column-width="8cm"/></style:style><style:style style:name="NarrowColumn" style:family="table-column"><style:table-column-properties style:column-width="3cm"/></style:style></office:automatic-styles><office:body>${body}</office:body></office:document-content>`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mimeType}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  const styles = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles xmlns:office="${office}" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" office:version="1.3"><office:font-face-decls/><office:styles/><office:automatic-styles/><office:master-styles/></office:document-styles>`;
  return makeZip([
    ['mimetype', mimeType, { compression: 'STORE' }],
    ['content.xml', content],
    ['styles.xml', styles],
    ['META-INF/manifest.xml', manifest],
  ]);
}

async function odgFixture() {
  const colors = [
    ['red', '#FF0000', '1cm', '1cm'],
    ['green', '#00FF00', '5cm', '1cm'],
    ['blue', '#0000FF', '1cm', '5cm'],
    ['white', '#FFFFFF', '5cm', '5cm'],
  ];
  const styles = colors.map(([name, color]) =>
    `<style:style style:name="${name}" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="${color}" draw:stroke="none"/></style:style>`,
  ).join('');
  const shapes = colors.map(([name, , x, y]) =>
    `<draw:rect draw:style-name="${name}" svg:x="${x}" svg:y="${y}" svg:width="4cm" svg:height="4cm"/>`,
  ).join('');
  return makeOdf(
    'application/vnd.oasis.opendocument.graphics',
    `<office:drawing><draw:page draw:name="LANE B ODG PAGE">${shapes}</draw:page></office:drawing>`,
    styles,
  );
}

async function xpsFixture() {
  const namespace = 'http://schemas.microsoft.com/xps/2005/06';
  const paths = [
    '<Path Fill="#FFFF0000" Data="M 0,0 L 48,0 48,48 0,48 Z"/>',
    '<Path Fill="#FF00FF00" Data="M 48,0 L 96,0 96,48 48,48 Z"/>',
    '<Path Fill="#FF0000FF" Data="M 0,48 L 48,48 48,96 0,96 Z"/>',
    '<Path Fill="#FFFFFFFF" Data="M 48,48 L 96,48 96,96 48,96 Z"/>',
  ].join('');
  return makeZip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="fdseq" ContentType="application/vnd.ms-package.xps-fixeddocumentsequence+xml"/><Default Extension="fdoc" ContentType="application/vnd.ms-package.xps-fixeddocument+xml"/><Default Extension="fpage" ContentType="application/vnd.ms-package.xps-fixedpage+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="R1" Type="http://schemas.microsoft.com/xps/2005/06/fixedrepresentation" Target="/FixedDocSeq.fdseq"/></Relationships>'],
    ['FixedDocSeq.fdseq', `<?xml version="1.0" encoding="UTF-8"?><FixedDocumentSequence xmlns="${namespace}"><DocumentReference Source="/Documents/1/FixedDoc.fdoc"/></FixedDocumentSequence>`],
    ['Documents/1/FixedDoc.fdoc', `<?xml version="1.0" encoding="UTF-8"?><FixedDocument xmlns="${namespace}"><PageContent Source="/Documents/1/Pages/1.fpage" Width="96" Height="96"/></FixedDocument>`],
    ['Documents/1/Pages/1.fpage', `<?xml version="1.0" encoding="UTF-8"?><FixedPage xmlns="${namespace}" Width="96" Height="96" xml:lang="en-US"><Canvas>${paths}</Canvas></FixedPage>`],
  ]);
}

async function docxFixture() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t xml:space="preserve">${dataSentinel}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  );
  zip.file(
    'word/styles.xml',
    '<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr/></w:rPrDefault><w:pPrDefault><w:pPr/></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>',
  );
  zip.file(
    'docProps/core.xml',
    '<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Virki browser fixture</dc:title><dc:creator>VirkiOS</dc:creator></cp:coreProperties>',
  );
  zip.file(
    'docProps/app.xml',
    '<?xml version="1.0" encoding="UTF-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application></Properties>',
  );
  return Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }));
}

async function xlsxFixture() {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([['Marker', 'Quantity'], [dataSentinel, '42']]);
  worksheet['!cols'] = [{ wch: 24 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Fixture');
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });
}

async function pptxFixture() {
  const presentation = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const shapeTree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const relationships = (items) => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${packageRelationships}">${items}</Relationships>`;
  const relationship = (id, type, target) => `<Relationship Id="${id}" Type="${officeRelationships}/${type}" Target="${target}"/>`;
  const themeColors = [
    ['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '1F497D'], ['lt2', 'EEECE1'],
    ['accent1', '4F81BD'], ['accent2', 'C0504D'], ['accent3', '9BBB59'],
    ['accent4', '8064A2'], ['accent5', '4BACC6'], ['accent6', 'F79646'],
    ['hlink', '0000FF'], ['folHlink', '800080'],
  ].map(([name, color]) => `<a:${name}><a:srgbClr val="${color}"/></a:${name}>`).join('');
  const themeFill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const themeLine = '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>';
  const themeEffect = '<a:effectStyle><a:effectLst/></a:effectStyle>';
  const theme = `<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="${drawing}" name="Lane B Fixture"><a:themeElements><a:clrScheme name="Lane B">${themeColors}</a:clrScheme><a:fontScheme name="Lane B"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Lane B"><a:fillStyleLst>${themeFill}${themeFill}${themeFill}</a:fillStyleLst><a:lnStyleLst>${themeLine}${themeLine}${themeLine}</a:lnStyleLst><a:effectStyleLst>${themeEffect}${themeEffect}${themeEffect}</a:effectStyleLst><a:bgFillStyleLst>${themeFill}${themeFill}${themeFill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`;
  const emptyTree = `${shapeTree}</p:spTree>`;
  const masterColorMap = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const textStyles = '<p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles>';
  const slide = `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:a="${drawing}" xmlns:r="${officeRelationships}" xmlns:p="${presentation}"><p:cSld name="Lane B Fixture"><p:spTree>${shapeTree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Marker"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="8229600" cy="457200"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2400"/><a:t>${dataSentinel}</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

  return makeZip([
    ['[Content_Types].xml', contentTypes],
    ['_rels/.rels', relationships(relationship('rId1', 'officeDocument', 'ppt/presentation.xml'))],
    ['ppt/presentation.xml', `<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:a="${drawing}" xmlns:r="${officeRelationships}" xmlns:p="${presentation}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', relationships(relationship('rId1', 'slideMaster', 'slideMasters/slideMaster1.xml') + relationship('rId2', 'slide', 'slides/slide1.xml') + relationship('rId3', 'presProps', 'presProps.xml'))],
    ['ppt/presProps.xml', `<?xml version="1.0" encoding="UTF-8"?><p:presentationPr xmlns:p="${presentation}"/>`],
    ['ppt/slides/slide1.xml', slide],
    ['ppt/slides/_rels/slide1.xml.rels', relationships(relationship('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'))],
    ['ppt/slideLayouts/slideLayout1.xml', `<?xml version="1.0" encoding="UTF-8"?><p:sldLayout xmlns:a="${drawing}" xmlns:r="${officeRelationships}" xmlns:p="${presentation}" type="blank"><p:cSld name="Blank">${emptyTree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', relationships(relationship('rId1', 'slideMaster', '../slideMasters/slideMaster1.xml'))],
    ['ppt/slideMasters/slideMaster1.xml', `<?xml version="1.0" encoding="UTF-8"?><p:sldMaster xmlns:a="${drawing}" xmlns:r="${officeRelationships}" xmlns:p="${presentation}"><p:cSld>${emptyTree}</p:cSld>${masterColorMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>${textStyles}</p:sldMaster>`],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', relationships(relationship('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml') + relationship('rId2', 'theme', '../theme/theme1.xml'))],
    ['ppt/theme/theme1.xml', theme],
  ]);
}

async function epubFixture() {
  const mimetype = 'application/epub+zip';
  const container = '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
  const packageDocument = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0" unique-identifier="book-id"><metadata><dc:identifier id="book-id">urn:uuid:27c4</dc:identifier><dc:title>Virki fixture</dc:title><dc:language>en</dc:language></metadata><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>`;
  const chapter = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Virki fixture</title></head><body><p>${dataSentinel}</p></body></html>`;
  return makeZip([
    ['mimetype', mimetype, { compression: 'STORE' }],
    ['META-INF/container.xml', container],
    ['OEBPS/content.opf', packageDocument],
    ['OEBPS/chapter.xhtml', chapter],
  ]);
}

async function cbzFixture(png) {
  return makeZip([['0001.png', png]]);
}

async function textPdf(png, { pages = 1, withImage = false } = {}) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const image = withImage ? await document.embedPng(png) : null;
  for (let index = 0; index < pages; index++) {
    const page = document.addPage([240, 120]);
    page.drawText(index === 0 ? pdfSentinel : 'PAGE_TWO_SENTINEL_27C4', {
      x: 12,
      y: 96,
      size: 10,
      font,
      color: rgb(0, 0, 0),
    });
    if (image) page.drawImage(image, { x: 180, y: 18, width: 28, height: 28 });
  }
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

async function colorSwatchPdf(pages = 1) {
  const document = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) {
    const page = document.addPage([240, 120]);
    for (const swatch of canvasQuadrants) {
      const [red, green, blue] = swatch.rgb;
      page.drawRectangle({
        x: swatch.x,
        y: swatch.y,
        width: 120,
        height: 60,
        color: rgb(red / 255, green / 255, blue / 255),
      });
    }
  }
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

async function tablePdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 200]);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const x = [30, 170, 270];
  const y = [90, 125, 160];
  for (const lineY of y) {
    page.drawLine({ start: { x: x[0], y: lineY }, end: { x: x[2], y: lineY }, thickness: 1, color: rgb(0, 0, 0) });
  }
  for (const lineX of x) {
    page.drawLine({ start: { x: lineX, y: y[0] }, end: { x: lineX, y: y[2] }, thickness: 1, color: rgb(0, 0, 0) });
  }
  page.drawText('Name', { x: 36, y: 138, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText('Quantity', { x: 176, y: 138, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText('Widget', { x: 36, y: 103, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText('7', { x: 176, y: 103, size: 11, font, color: rgb(0, 0, 0) });
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

async function createFixtures(context) {
  const images = {
    jpg: await canvasImage(context, 'image/jpeg'),
    png: await canvasImage(context, 'image/png'),
    webp: await canvasImage(context, 'image/webp'),
    bmp: bmpFixture(),
    tiff: tiffFixture(),
    gif: gifFixture(),
    svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#e42615"/><text x="1" y="7">V</text></svg>'),
    pnm: Buffer.from('P3\n2 2\n255\n228 38 21 21 132 228\n43 160 74 240 200 32\n'),
    pgm: Buffer.from('P2\n2 2\n255\n0 255\n100 180\n'),
    pbm: Buffer.from('P1\n2 2\n0 1\n1 0\n'),
    ppm: Buffer.from('P3\n2 2\n255\n255 0 0 0 255 0\n0 0 255 255 255 0\n'),
    pam: Buffer.from('P7\nWIDTH 2\nHEIGHT 2\nDEPTH 3\nMAXVAL 255\nTUPLTYPE RGB\nENDHDR\n\xff\x00\x00\x00\xff\x00\x00\x00\xff\xff\xff\x00', 'binary'),
  };
  const imageToPdfImages = {
    jpg: await canvasImage(context, 'image/jpeg', 64),
    png: await canvasImage(context, 'image/png', 64),
  };
  const odtBody = `<office:text><text:p>${dataSentinel}</text:p></office:text>`;
  const odsBody = `<office:spreadsheet><table:table table:name="Fixture"><table:table-column table:style-name="WideColumn"/><table:table-column table:style-name="NarrowColumn"/><table:table-row><table:table-cell office:value-type="string"><text:p>Marker</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Quantity</text:p></table:table-cell></table:table-row><table:table-row><table:table-cell office:value-type="string"><text:p>${dataSentinel}</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>42</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>`;
  const odpBody = `<office:presentation><draw:page draw:name="Slide1" draw:style-name="dp1"><draw:frame draw:name="Fixture" svg:x="2cm" svg:y="2cm" svg:width="10cm" svg:height="2cm"><draw:text-box><text:p>${dataSentinel}</text:p></draw:text-box></draw:frame></draw:page></office:presentation>`;
  const fb2 = `<?xml version="1.0" encoding="UTF-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><description><title-info><book-title>Fixture</book-title><lang>en</lang></title-info></description><body><section><p>${dataSentinel}</p></section></body></FictionBook>`;
  const emailMessage = await readFile(new URL('./fixtures/lane-b/email-sent-fixture.msg', import.meta.url));
  const emailSubject = 'Email conversion options fixture';
  const emailCc = 'copy@example.test';
  const emailBcc = 'blind@example.test';
  const emailAttachmentName = 'email-attachment-27c4.txt';
  const emailAttachmentText = 'EMAIL_ATTACHMENT_CONTENT_27C4';
  const emailBoundary = 'BENTOEMAIL27C4';
  const eml = [
    'From: sender@example.test',
    'To: reader@example.test',
    `Cc: ${emailCc}`,
    `Bcc: ${emailBcc}`,
    `Subject: ${emailSubject}`,
    'Date: Wed, 21 Oct 2015 07:28:00 +0000',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${emailBoundary}"`,
    '',
    `--${emailBoundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    dataSentinel,
    `--${emailBoundary}`,
    `Content-Type: text/plain; name="${emailAttachmentName}"`,
    `Content-Disposition: attachment; filename="${emailAttachmentName}"`,
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(emailAttachmentText, 'utf8').toString('base64'),
    `--${emailBoundary}--`,
    '',
  ].join('\r\n');
  const csv = `Name,Quantity\n${dataSentinel},7\n`;
  const json = JSON.stringify({ marker: dataSentinel, quantity: 7 }, null, 2);
  const rtf = `{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0\\fs24 ${dataSentinel}\\par}`;
  const xml = `<?xml version="1.0"?><fixture><marker>${dataSentinel}</marker><quantity>7</quantity></fixture>`;
  return {
    images,
    imageToPdfImages,
    sourcePdf: await textPdf(images.png),
    illustratedPdf: await textPdf(images.png, { withImage: true }),
    twoPagePdf: await textPdf(images.png, { pages: 2 }),
    colorSwatchPdf: await colorSwatchPdf(),
    twoPageColorSwatchPdf: await colorSwatchPdf(2),
    tablePdf: await tablePdf(),
    txt: file('fixture.txt', 'text/plain', Buffer.from(`${dataSentinel}\n`)),
    json: file('fixture.json', 'application/json', Buffer.from(json)),
    csv: file('fixture.csv', 'text/csv', Buffer.from(csv)),
    rtf: file('fixture.rtf', 'application/rtf', Buffer.from(rtf)),
    xml: file('fixture.xml', 'application/xml', Buffer.from(xml)),
    eml: file('fixture.eml', 'message/rfc822', Buffer.from(eml)),
    emailMessage: file('email-sent-fixture.msg', 'application/vnd.ms-outlook', emailMessage),
    emailSubject,
    emailCc,
    emailBcc,
    emailAttachmentName,
    emailAttachmentText,
    fb2: file('fixture.fb2', 'application/xml', Buffer.from(fb2)),
    epub: file('fixture.epub', 'application/epub+zip', await epubFixture()),
    cbz: file('fixture.cbz', 'application/vnd.comicbook+zip', await cbzFixture(images.png)),
    odt: file('fixture.odt', 'application/vnd.oasis.opendocument.text', await makeOdf('application/vnd.oasis.opendocument.text', odtBody)),
    ods: file('fixture.ods', 'application/vnd.oasis.opendocument.spreadsheet', await makeOdf('application/vnd.oasis.opendocument.spreadsheet', odsBody)),
    odp: file('fixture.odp', 'application/vnd.oasis.opendocument.presentation', await makeOdf('application/vnd.oasis.opendocument.presentation', odpBody)),
    pptx: file('fixture.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', await pptxFixture()),
    docx: file('fixture.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await docxFixture()),
    xlsx: file('fixture.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', await xlsxFixture()),
  };
}

async function withToolPage(context, route, work) {
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const conversionDiagnostics = [];
  const failedRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') consoleErrors.push(text);
    else if (/\[LibreOffice\]|\[LOK C\+\+\]|\[Worker\]|\[Convert\]/.test(text)) conversionDiagnostics.push(`${message.type()}:${text}`);
  });
  page.on('requestfailed', (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  try {
    await page.addInitScript(() => {
      try { window.localStorage.setItem('locale', 'en'); } catch { /* The page still defaults to English. */ }
    });
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    assert.equal(response?.status(), 200, `${route} should load successfully`);
    assert.equal(new URL(page.url()).pathname, route, `${route} should not redirect away from BentoPDF`);
    await page.locator('#tool-uploader h1').waitFor({ state: 'visible', timeout: 30_000 });
    try {
      await work(page);
    } catch (error) {
      let state;
      try {
        state = await page.evaluate(() => ({
          loader: {
            text: document.querySelector('#loader-text')?.textContent?.trim(),
            hidden: document.querySelector('#loader-modal')?.classList.contains('hidden'),
          },
          alert: {
            title: document.querySelector('#alert-title')?.textContent?.trim(),
            message: document.querySelector('#alert-message')?.textContent?.trim(),
            hidden: document.querySelector('#alert-modal')?.classList.contains('hidden'),
          },
          status: document.querySelector('#status-message')?.textContent?.trim(),
        }));
      } catch (inspectionError) {
        state = { inspectionError: inspectionError instanceof Error ? inspectionError.message : String(inspectionError) };
      }
      const failure = error instanceof Error ? error.message : String(error);
      throw new Error(`${route} browser output case failed: ${failure}; state=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; conversionDiagnostics=${JSON.stringify(conversionDiagnostics.slice(-80))}; failedRequests=${JSON.stringify(failedRequests)}`, { cause: error });
    }
    assert.deepEqual(pageErrors, [], `${route} should complete without uncaught browser errors`);
  } finally {
    await page.close();
  }
}

async function upload(page, selector, fixtures) {
  const files = Array.isArray(fixtures) ? fixtures : [fixtures];
  await page.locator(selector).setInputFiles(files);
}

async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((input, nextValue) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, String(nextValue));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function downloadFrom(page, buttonSelector) {
  const pendingDownload = page.waitForEvent('download', { timeout: downloadTimeout })
    .then((download) => ({ kind: 'download', download }), (error) => ({ kind: 'timeout', error }));
  const pendingAlert = page.waitForFunction(() => {
    const modal = document.querySelector('#alert-modal');
    if (!modal || modal.classList.contains('hidden')) return false;
    const title = document.querySelector('#alert-title')?.textContent?.trim() || '';
    const message = document.querySelector('#alert-message')?.textContent?.trim() || '';
    return /success|complete|finished/i.test(title) ? false : { title, message };
  }, undefined, { timeout: downloadTimeout })
    .then((alert) => ({ kind: 'alert', alert }), (error) => ({ kind: 'timeout', error }));
  await page.locator(buttonSelector).click();
  const result = await Promise.race([pendingDownload, pendingAlert]);
  if (result.kind === 'alert') {
    throw new Error(`conversion stopped with a UI alert: ${JSON.stringify(await result.alert.jsonValue())}`);
  }
  if (result.kind === 'timeout') throw result.error;
  const { download } = result;
  assert.equal(await download.failure(), null, 'the browser download should complete');
  const downloadPath = await download.path();
  assert.ok(downloadPath, 'Playwright should expose the actual downloaded file');
  const bytes = await readFile(downloadPath);
  assert.ok(bytes.length > 0, 'the downloaded file should not be empty');
  return { filename: download.suggestedFilename(), bytes };
}

async function inspectPdf(bytes) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  try {
    const pages = [];
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const text = textContent.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/gu, ' ').trim();
      const operators = await page.getOperatorList();
      pages.push({
        text,
        width: viewport.width,
        height: viewport.height,
        operators: operators.fnArray,
        fillColors: operators.fnArray.flatMap((operator, index) =>
          operator === pdfjs.OPS.setFillRGBColor
            ? [Array.from(operators.argsArray[index]).slice(0, 3).map((channel) => Math.round(channel > 1 ? channel : channel * 255))]
            : [],
        ),
        hasImage: operators.fnArray.some((operator) => operator === pdfjs.OPS.paintImageXObject || operator === pdfjs.OPS.paintInlineImageXObject),
      });
    }
    const metadataResult = await document.getMetadata();
    const xmp = metadataResult.metadata?.getAll?.() ?? {};
    return { pageCount: document.numPages, pages, xmp };
  } finally {
    await document.destroy();
  }
}

async function inspectPdfAttachments(bytes) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  try {
    return Object.values((await document.getAttachments()) ?? {});
  } finally {
    await document.destroy();
  }
}

async function assertEmailPdfAttachment(bytes, expectedFilename, expectedContent) {
  const attachments = await inspectPdfAttachments(bytes);
  assert.equal(attachments.length, 1, 'the converted PDF should contain the source email attachment');
  assert.equal(attachments[0].filename, expectedFilename, 'the embedded attachment should keep its source filename');
  assert.deepEqual(Buffer.from(attachments[0].content), Buffer.from(expectedContent), 'the embedded attachment bytes should be preserved');
}

function parsePpm(bytes) {
  let offset = 0;
  const token = () => {
    while (offset < bytes.length) {
      if (bytes[offset] === 35) {
        while (offset < bytes.length && bytes[offset] !== 10) offset += 1;
      } else if (bytes[offset] <= 32) {
        offset += 1;
      } else {
        break;
      }
    }
    const start = offset;
    while (offset < bytes.length && bytes[offset] > 32 && bytes[offset] !== 35) offset += 1;
    return bytes.toString('ascii', start, offset);
  };

  assert.equal(token(), 'P6');
  const width = Number(token());
  const height = Number(token());
  assert.equal(Number(token()), 255);
  if (bytes[offset] === 13 && bytes[offset + 1] === 10) offset += 2;
  else offset += 1;
  const pixels = bytes.subarray(offset);
  assert.equal(pixels.length, width * height * 3);
  return { width, height, pixels };
}

async function rasterizePdfPage(bytes, pageNumber) {
  const directory = await mkdtemp(join(tmpdir(), 'lane-b-output-pixels-'));
  try {
    const pdfPath = join(directory, 'source.pdf');
    const outputPrefix = join(directory, 'page');
    await writeFile(pdfPath, bytes);
    await execFileAsync('pdftoppm', [
      '-f', String(pageNumber),
      '-l', String(pageNumber),
      '-singlefile',
      '-r', '72',
      pdfPath,
      outputPrefix,
    ], { timeout: 60_000 });
    return parsePpm(await readFile(`${outputPrefix}.ppm`));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function rasterizeImageBytes(bytes, extension, frameIndex = 0) {
  const directory = await mkdtemp(join(tmpdir(), 'lane-b-image-pixels-'));
  try {
    const inputPath = join(directory, `source.${extension}`);
    const outputPath = join(directory, 'image.ppm');
    await writeFile(inputPath, bytes);
    await execFileAsync('convert', ['-depth', '8', `${inputPath}[${frameIndex}]`, `ppm:${outputPath}`], { timeout: 60_000 });
    return parsePpm(await readFile(outputPath));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function assertPpmHasColors(raster, colors, tolerance, label) {
  const centers = colors.map((color) => {
    let count = 0;
    let totalX = 0;
    let totalY = 0;
    for (let y = 0; y < raster.height; y += 1) {
      for (let x = 0; x < raster.width; x += 1) {
        const offset = (y * raster.width + x) * 3;
        if (color.rgb.every((channel, index) => Math.abs(raster.pixels[offset + index] - channel) <= tolerance)) {
          count += 1;
          totalX += x;
          totalY += y;
        }
      }
    }
    assert.ok(count > 0, `${label} should contain ${color.name} ${color.rgb.join(',')}`);
    return { x: totalX / count, y: totalY / count };
  });
  return centers;
}

function assertPpmQuadrants(raster, colors = canvasQuadrants, tolerance = 12, label = 'raster output') {
  const centers = assertPpmHasColors(raster, colors, tolerance, label);
  const [topLeft, topRight, bottomLeft, bottomRight] = centers;
  assert.ok(topLeft.x < topRight.x && bottomLeft.x < bottomRight.x, `${label} should preserve left-to-right swatch placement`);
  assert.ok(topLeft.y < bottomLeft.y && topRight.y < bottomRight.y, `${label} should preserve top-to-bottom swatch placement`);
}

function assertPpmGrayscaleHasContrast(raster, label) {
  let minimum = 255;
  let maximum = 0;
  for (let offset = 0; offset < raster.pixels.length; offset += 3) {
    const [red, green, blue] = raster.pixels.subarray(offset, offset + 3);
    assert.ok(Math.abs(red - green) <= 1 && Math.abs(green - blue) <= 1, `${label} should contain grayscale pixels`);
    minimum = Math.min(minimum, red);
    maximum = Math.max(maximum, red);
  }
  assert.ok(minimum < 128 && maximum > 191, `${label} should preserve the source swatches' grayscale contrast`);
}

function assertPpmBlackAndWhite(raster, label) {
  let containsBlack = false;
  let containsWhite = false;
  for (let offset = 0; offset < raster.pixels.length; offset += 3) {
    const [red, green, blue] = raster.pixels.subarray(offset, offset + 3);
    if (red < 32 && green < 32 && blue < 32) containsBlack = true;
    if (red > 223 && green > 223 && blue > 223) containsWhite = true;
  }
  assert.ok(containsBlack && containsWhite, `${label} should contain both black and white swatches`);
}

async function assertPdfText(bytes, expected, expectedPages = 1) {
  const parsed = await inspectPdf(bytes);
  assert.equal(parsed.pageCount, expectedPages, 'the converted PDF should have the expected page count');
  assert.ok(parsed.pages.some((page) => page.text.includes(expected)), `PDF text should contain the exact fixture marker ${expected}; received ${JSON.stringify(parsed.pages.map((page) => page.text))}`);
  return parsed;
}

async function assertPdfImage(bytes, expectedPages = 1) {
  const parsed = await inspectPdf(bytes);
  assert.equal(parsed.pageCount, expectedPages, 'the converted PDF should have the expected page count');
  assert.ok(parsed.pages.every((page) => page.operators.length > 0), 'each PDF page should contain rendered page content');
  if (expectedPages === 1) assert.ok(parsed.pages[0].hasImage, 'the downloaded PDF should contain the uploaded image object');
  return parsed;
}

function jpegDimensions(bytes) {
  assert.equal(bytes[0], 0xff, 'JPEG should start with the SOI marker');
  assert.equal(bytes[1], 0xd8, 'JPEG should start with the SOI marker');
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset++; continue; }
    const marker = bytes[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { width: bytes.readUInt16BE(offset + 5), height: bytes.readUInt16BE(offset + 3) };
    }
    offset += length;
  }
  assert.fail('JPEG should contain a supported frame header');
}

function pngDimensions(bytes) {
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', 'PNG should have its exact signature');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function webpDimensions(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', 'WebP should use a RIFF container');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', 'RIFF output should identify as WebP');
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const width = 1 + bytes[21] + ((bytes[22] & 0x3f) << 8);
    const height = 1 + ((bytes[22] >> 6) & 0x03) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10);
    return { width, height };
  }
  if (chunk === 'VP8X') return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  assert.fail(`Unsupported WebP chunk ${chunk}`);
}

function bmpDimensions(bytes) {
  assert.equal(bytes.toString('ascii', 0, 2), 'BM', 'BMP should have its file signature');
  return { width: bytes.readInt32LE(18), height: Math.abs(bytes.readInt32LE(22)) };
}

function tiffPages(bytes) {
  const byteOrder = bytes.toString('ascii', 0, 2);
  assert.ok(byteOrder === 'II' || byteOrder === 'MM', 'TIFF should have a valid byte order');
  const u16 = (offset) => byteOrder === 'II' ? bytes.readUInt16LE(offset) : bytes.readUInt16BE(offset);
  const u32 = (offset) => byteOrder === 'II' ? bytes.readUInt32LE(offset) : bytes.readUInt32BE(offset);
  assert.equal(u16(2), 42, 'TIFF should contain the classic magic number');
  let offset = u32(4);
  const pages = [];
  while (offset !== 0) {
    assert.ok(pages.length < 32, 'TIFF IFD links should not loop');
    const count = u16(offset);
    const tags = new Map();
    for (let index = 0; index < count; index++) {
      const entry = offset + 2 + index * 12;
      const id = u16(entry);
      const type = u16(entry + 2);
      const valueCount = u32(entry + 4);
      const valueOffset = entry + 8;
      const inline = type === 3 && valueCount === 1 ? u16(valueOffset) : u32(valueOffset);
      if (valueCount === 1) tags.set(id, inline);
      else if (id === 258 && type === 3) {
        const arrayOffset = u32(valueOffset);
        tags.set(id, Array.from({ length: valueCount }, (_, part) => u16(arrayOffset + part * 2)));
      }
    }
    const nextOffset = offset + 2 + count * 12;
    pages.push({
      width: tags.get(256),
      height: tags.get(257),
      bitsPerSample: tags.get(258),
      compression: tags.get(259),
      samplesPerPixel: tags.get(277),
    });
    offset = u32(nextOffset);
  }
  assert.ok(pages.length > 0, 'TIFF should contain at least one image directory');
  return pages;
}

function assertDimensions(actual, width, height, format) {
  assert.deepEqual(actual, { width, height }, `${format} should preserve the selected output dimensions`);
}

async function zipFiles(bytes) {
  const archive = await JSZip.loadAsync(bytes);
  return Object.entries(archive.files).filter(([, entry]) => !entry.dir);
}

async function createCpdfJsonFixture(context, sourcePdf) {
  let fixture;
  await withToolPage(context, '/pdf/pdf-to-json', async (page) => {
    await upload(page, '#pdfFiles', file('source.pdf', 'application/pdf', sourcePdf));
    const download = await downloadFrom(page, '#convertBtn');
    assert.match(download.filename, /\.zip$/i, 'PDF to JSON should create a ZIP fixture');
    const entries = await zipFiles(download.bytes);
    const json = entries.find(([name]) => name.toLowerCase().endsWith('.json'));
    assert.ok(json, 'PDF to JSON output should contain its CPDFJSON document');
    fixture = file('cpdfjson-fixture.json', 'application/json', await json[1].async('nodebuffer'));
  });
  return fixture;
}

async function assertImageArchive(bytes, format, width, height) {
  const entries = await zipFiles(bytes);
  const extension = format === 'jpeg' ? 'jpg' : format;
  assert.deepEqual(entries.map(([name]) => name).sort(), [`1.${extension}`, 'ComicInfo.xml', 'metadata.opf'].sort());
  const image = await entries.find(([name]) => name === `1.${extension}`)[1].async('nodebuffer');
  if (format === 'jpeg') assertDimensions(jpegDimensions(image), width, height, 'CBZ JPEG');
  if (format === 'png') assertDimensions(pngDimensions(image), width, height, 'CBZ PNG');
  if (format === 'webp') assertDimensions(webpDimensions(image), width, height, 'CBZ WebP');
  assertPpmQuadrants(
    await rasterizeImageBytes(image, extension),
    canvasQuadrants,
    format === 'png' ? 12 : 50,
    `CBZ ${format}`,
  );
  const metadata = await entries.find(([name]) => name === 'ComicInfo.xml')[1].async('string');
  assert.match(metadata, /<PageCount>1<\/PageCount>/, 'CBZ metadata should record the exact page count');
  return metadata;
}

async function assertPdfZip(bytes, inputPdfBuffers) {
  const entries = await zipFiles(bytes);
  const pdfEntries = entries.filter(([name]) => name.toLowerCase().endsWith('.pdf'));
  assert.equal(pdfEntries.length, inputPdfBuffers.length, 'ZIP should contain one PDF per uploaded file');
  const downloadedPdfs = await Promise.all(pdfEntries.map(([, entry]) => entry.async('nodebuffer')));
  for (const input of inputPdfBuffers) assert.ok(downloadedPdfs.some((downloaded) => downloaded.equals(input)), 'ZIP entry bytes should exactly match an uploaded PDF');
}

async function expectDownloadedPdf(page, filenameExt = 'pdf') {
  const download = await downloadFrom(page, '#process-btn');
  assert.ok(download.filename.toLowerCase().endsWith(`.${filenameExt}`), `download name should end in .${filenameExt}`);
  return download;
}

test('BentoPDF browser conversions produce parseable downloads', { timeout: 3_600_000 }, async (suite) => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
  try {
    const fixtures = await createFixtures(context);

    await suite.test('catalog image-to-PDF routes embed synthetic images in a real PDF download', async (group) => {
      const cases = [
        { route: '/pdf/jpg-to-pdf', fixture: file('fixture.jpg', 'image/jpeg', fixtures.images.jpg), quality: 'high', colors: canvasQuadrants, tolerance: 50, quadrants: true },
        { route: '/pdf/png-to-pdf', fixture: file('fixture.png', 'image/png', fixtures.images.png), quality: 'medium', colors: canvasQuadrants, tolerance: 12, quadrants: true },
        { route: '/pdf/webp-to-pdf', fixture: file('fixture.webp', 'image/webp', fixtures.images.webp), quality: 'low', colors: canvasQuadrants, tolerance: 60, quadrants: true },
        { route: '/pdf/svg-to-pdf', fixture: file('fixture.svg', 'image/svg+xml', fixtures.images.svg), quality: 'high', colors: singleRed, tolerance: 12 },
        { route: '/pdf/bmp-to-pdf', fixture: file('fixture.bmp', 'image/bmp', fixtures.images.bmp), quality: null, colors: bmpColors, tolerance: 12 },
        { route: '/pdf/tiff-to-pdf', fixture: file('fixture.tiff', 'image/tiff', fixtures.images.tiff), quality: 'low', colors: singleRed, tolerance: 12 },
      ];
      for (const item of cases) {
        await group.test(item.route, { timeout: 300_000 }, async () => {
          await withToolPage(context, item.route, async (page) => {
            await upload(page, '#file-input', item.fixture);
            if (item.quality) await page.locator('#jpg-pdf-quality, #tiff-pdf-quality').first().selectOption(item.quality);
            const download = await expectDownloadedPdf(page);
            await assertPdfImage(download.bytes);
            const raster = await rasterizePdfPage(download.bytes, 1);
            if (item.quadrants) assertPpmQuadrants(raster, item.colors, item.tolerance, item.route);
            else assertPpmHasColors(raster, item.colors, item.tolerance, item.route);
          });
        });
      }
    });

    await suite.test('Images to PDF accepts each available synthetic raster/vector format', async (group) => {
      const cases = [
        ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['bmp', 'image/bmp'],
        ['gif', 'image/gif'], ['tiff', 'image/tiff'], ['tif', 'image/tiff'], ['pnm', 'image/x-portable-anymap'],
        ['pgm', 'image/x-portable-graymap'], ['pbm', 'image/x-portable-bitmap'], ['ppm', 'image/x-portable-pixmap'],
        ['pam', 'image/x-portable-arbitrarymap'], ['svg', 'image/svg+xml'], ['webp', 'image/webp'],
      ];
      for (const [extension, mimeType] of cases) {
        await group.test(`.${extension}`, { timeout: 180_000 }, async () => {
          const imageBytes = extension === 'jpg' || extension === 'jpeg'
            ? fixtures.imageToPdfImages.jpg
            : extension === 'png'
              ? fixtures.imageToPdfImages.png
              : fixtures.images[extension === 'tif' ? 'tiff' : extension];
          const fixture = file(`fixture.${extension}`, mimeType, imageBytes);
          await withToolPage(context, '/pdf/image-to-pdf', async (page) => {
            await upload(page, '#file-input', fixture);
            const download = await expectDownloadedPdf(page);
            await assertPdfImage(download.bytes);
            const raster = await rasterizePdfPage(download.bytes, 1);
            if (extension === 'pgm') assertPpmGrayscaleHasContrast(raster, `.${extension} to PDF`);
            else if (extension === 'pbm') assertPpmBlackAndWhite(raster, `.${extension} to PDF`);
            else if (extension === 'ppm' || extension === 'pam') assertPpmQuadrants(raster, primaryQuadrants, 12, `.${extension} to PDF`);
            else if (extension === 'bmp') assertPpmHasColors(raster, bmpColors, 12, `.${extension} to PDF`);
            else if (extension === 'gif' || extension === 'tiff' || extension === 'tif' || extension === 'svg') {
              assertPpmHasColors(raster, singleRed, 12, `.${extension} to PDF`);
            } else {
              const tolerance = extension === 'jpg' || extension === 'jpeg' || extension === 'webp' ? 50 : 12;
              assertPpmQuadrants(raster, canvasQuadrants, tolerance, `.${extension} to PDF`);
            }
          });
        });
      }
    });

    await suite.test('Images to PDF applies all three visible quality selections', async (group) => {
      for (const quality of ['high', 'medium', 'low']) {
        await group.test(quality, { timeout: 180_000 }, async () => {
          await withToolPage(context, '/pdf/image-to-pdf', async (page) => {
            await upload(page, '#file-input', file(`quality-${quality}.jpg`, 'image/jpeg', fixtures.imageToPdfImages.jpg));
            await page.locator('#jpg-pdf-quality').selectOption(quality);
            const download = await expectDownloadedPdf(page);
            await assertPdfImage(download.bytes);
            assertPpmQuadrants(await rasterizePdfPage(download.bytes, 1), canvasQuadrants, 50, `${quality} quality image to PDF`);
          });
        });
      }
    });

    await suite.test('Images to PDF writes every selected image to its own page in selection order', { timeout: 300_000 }, async () => {
      const secondColor = [12, 180, 96];
      const images = [
        file('lane-b-image-first.png', 'image/png', fixtures.imageToPdfImages.png),
        file('lane-b-image-second.png', 'image/png', await solidPng(context, 'rgb(12, 180, 96)')),
      ];
      await withToolPage(context, '/pdf/image-to-pdf', async (page) => {
        await upload(page, '#file-input', images);
        const download = await expectDownloadedPdf(page);
        const parsed = await inspectPdf(download.bytes);
        assert.equal(parsed.pageCount, images.length, 'each selected image should become one PDF page');
        assert.ok(parsed.pages.every((pdfPage) => pdfPage.hasImage), 'each output page should contain the corresponding source image');
        assertPpmQuadrants(await rasterizePdfPage(download.bytes, 1), canvasQuadrants, 12, 'first image-to-PDF page');
        assertPpmHasColors(
          await rasterizePdfPage(download.bytes, 2),
          [{ name: 'second image green marker', rgb: secondColor }],
          12,
          'second image-to-PDF page',
        );
      });
    });

    await suite.test('HEIC and HEIF convert known 64x64 color scans and explain invalid input', { timeout: 600_000 }, async () => {
      const heic = await createHeicFixture(context);
      await withToolPage(context, '/pdf/heic-to-pdf', async (page) => {
        await upload(page, '#file-input', [
          file('lane-b-color-scan.heic', 'image/heic', heic),
          file('lane-b-color-scan.heif', 'image/heif', heic),
        ]);
        const download = await downloadFrom(page, '#process-btn');
        const parsed = await inspectPdf(download.bytes);
        assert.equal(parsed.pageCount, 2, 'each selected HEIC/HEIF image should become one PDF page');
        for (const [index, pdfPage] of parsed.pages.entries()) {
          assert.equal(pdfPage.width, 64, `HEIC/HEIF page ${index + 1} should preserve the known image width`);
          assert.equal(pdfPage.height, 64, `HEIC/HEIF page ${index + 1} should preserve the known image height`);
          assert.equal(pdfPage.hasImage, true, `HEIC/HEIF page ${index + 1} should contain the decoded source pixels`);
          const raster = await rasterizePdfPage(download.bytes, index + 1);
          assert.deepEqual([raster.width, raster.height], [64, 64]);
          const swatches = [
            [[228, 38, 21], 0.25, 0.25],
            [[21, 132, 228], 0.75, 0.25],
            [[43, 160, 74], 0.25, 0.75],
            [[240, 200, 32], 0.75, 0.75],
          ];
          for (const [expected, xFraction, yFraction] of swatches) {
            const x = Math.floor(raster.width * xFraction);
            const y = Math.floor(raster.height * yFraction);
            const offset = (y * raster.width + x) * 3;
            const actual = [...raster.pixels.subarray(offset, offset + 3)];
            assert.ok(
              expected.every((channel, channelIndex) => Math.abs(actual[channelIndex] - channel) <= 35),
              `HEIC/HEIF page ${index + 1} should preserve its ${expected.join(',')} source swatch; got ${actual.join(',')}`,
            );
          }
        }
      });

      await withToolPage(context, '/pdf/heic-to-pdf', async (page) => {
        await upload(page, '#file-input', file('lane-b-corrupt.heic', 'image/heic', Buffer.from('not a HEIC image')));
        await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#process-btn').click();
        await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
        assert.equal(await page.locator('#alert-title').innerText(), 'Error');
        assert.equal(await page.locator('#alert-message').innerText(), 'Failed to convert HEIC to PDF. One of the files may be invalid.');
      });
    });

    await suite.test('MOBI to PDF converts a synthetic uncompressed PalmDOC text record', { timeout: 360_000 }, async () => {
      await withToolPage(context, '/pdf/mobi-to-pdf', async (page) => {
        await upload(page, '#file-input', file('lane-b-mobi-fixture.mobi', 'application/x-mobipocket-ebook', mobiFixture(dataSentinel)));
        const download = await downloadFrom(page, '#process-btn');
        await assertPdfText(download.bytes, dataSentinel);
      });
    });

    await suite.test('Text, structured, and supported open-document inputs convert through the UI', async (group) => {
      const cases = [
        { route: '/pdf/txt-to-pdf', fixture: fixtures.txt, marker: dataSentinel },
        { route: '/pdf/csv-to-pdf', fixture: fixtures.csv, marker: dataSentinel },
        { route: '/pdf/rtf-to-pdf', fixture: fixtures.rtf, marker: dataSentinel },
        { route: '/pdf/xml-to-pdf', fixture: file('fixture.xml', 'application/xml', Buffer.from(`<?xml version="1.0"?><fixture><record><marker>${dataSentinel}</marker><quantity>7</quantity></record></fixture>`)), marker: dataSentinel },
        { route: '/pdf/email-to-pdf', fixture: fixtures.eml, marker: dataSentinel },
        { route: '/pdf/epub-to-pdf', fixture: fixtures.epub, marker: dataSentinel },
        { route: '/pdf/fb2-to-pdf', fixture: fixtures.fb2, marker: dataSentinel },
        { route: '/pdf/odt-to-pdf', fixture: fixtures.odt, marker: dataSentinel },
        { route: '/pdf/word-to-pdf', fixture: fixtures.docx, marker: dataSentinel },
        { route: '/pdf/word-to-pdf', fixture: fixtures.odt, marker: dataSentinel },
        { route: '/pdf/word-to-pdf', fixture: fixtures.rtf, marker: dataSentinel },
        { route: '/pdf/excel-to-pdf', fixture: fixtures.xlsx, marker: dataSentinel },
        { route: '/pdf/excel-to-pdf', fixture: fixtures.ods, marker: dataSentinel },
        { route: '/pdf/ods-to-pdf', fixture: fixtures.ods, marker: dataSentinel },
        { route: '/pdf/powerpoint-to-pdf', fixture: fixtures.pptx, marker: dataSentinel },
        { route: '/pdf/odp-to-pdf', fixture: fixtures.odp, marker: dataSentinel },
      ];
      const cpdfJson = await createCpdfJsonFixture(context, fixtures.sourcePdf);
      for (const item of cases) {
        await group.test(`${item.route} accepts ${item.fixture.name}`, { timeout: 360_000 }, async () => {
          await withToolPage(context, item.route, async (page) => {
            const diagnostics = [];
            const record = (entry) => {
              if (diagnostics.length < 30) diagnostics.push(entry);
            };
            if (item.route === '/pdf/powerpoint-to-pdf') {
              page.on('console', (message) => {
                if (message.type() === 'error' || message.type() === 'warning') {
                  record(`console ${message.type()}: ${message.text()}`);
                }
              });
              page.on('pageerror', (error) => record(`pageerror: ${error.stack || error.message}`));
              page.on('requestfailed', (request) => {
                record(`requestfailed: ${request.url()} (${request.failure()?.errorText || 'unknown'})`);
              });
              page.on('response', (response) => {
                if (response.status() >= 400) record(`response ${response.status()}: ${response.url()}`);
              });
              page.on('worker', (worker) => record(`worker: ${worker.url()}`));
            }
            try {
              await upload(page, item.input || '#file-input', item.fixture);
              const download = await downloadFrom(page, item.button || '#process-btn');
              assert.ok(download.filename.toLowerCase().endsWith('.pdf'));
              await assertPdfText(download.bytes, item.marker);
            } catch (error) {
              if (item.route !== '/pdf/powerpoint-to-pdf') throw error;
              const state = await page.evaluate(() => {
                const file = document.querySelector('#file-input')?.files?.[0];
                return {
                  path: location.pathname,
                  file: file ? { name: file.name, type: file.type, size: file.size } : null,
                  progress: [...document.querySelectorAll('progress, [role="progressbar"], #progress-modal, .progress-modal')]
                    .map((element) => ({
                      text: element.textContent?.trim().slice(0, 160) || '',
                      value: element.getAttribute('aria-valuenow'),
                    })),
                  bodyTail: document.body?.innerText?.slice(-1200) || '',
                };
              }).catch((snapshotError) => ({ snapshotError: snapshotError.message }));
              throw new Error(
                `${error instanceof Error ? error.message : String(error)}; `
                  + `browser diagnostics=${JSON.stringify(diagnostics)}; ui=${JSON.stringify(state)}`,
                { cause: error },
              );
            }
          });
        });
      }
      await group.test('/pdf/word-to-pdf packs multiple Word formats into parsed PDF entries in a ZIP', { timeout: 600_000 }, async () => {
        await withToolPage(context, '/pdf/word-to-pdf', async (page) => {
          const docx = file('word-batch.docx', fixtures.docx.mimeType, fixtures.docx.buffer);
          const rtf = file('word-batch-rtf.rtf', fixtures.rtf.mimeType, fixtures.rtf.buffer);
          await upload(page, '#file-input', [docx, rtf]);
          const download = await downloadFrom(page, '#process-btn');
          assert.equal(download.filename, 'word-converted.zip');
          const entries = await zipFiles(download.bytes);
          assert.deepEqual(entries.map(([name]) => name).sort(), ['word-batch-rtf.pdf', 'word-batch.pdf']);
          for (const [name, entry] of entries) {
            await assertPdfText(await entry.async('nodebuffer'), dataSentinel);
          }
        });
      });
      await group.test('/pdf/json-to-pdf accepts CPDFJSON exported by the matching PDF tool', { timeout: 360_000 }, async () => {
        await withToolPage(context, '/pdf/json-to-pdf', async (page) => {
          await upload(page, '#jsonFiles', cpdfJson);
          const download = await downloadFrom(page, '#convertBtn');
          assert.match(download.filename, /\.zip$/i);
          const entries = await zipFiles(download.bytes);
          const pdfs = entries.filter(([name]) => name.toLowerCase().endsWith('.pdf'));
          assert.equal(pdfs.length, 1, 'JSON to PDF should produce one PDF for the CPDFJSON fixture');
          await assertPdfText(await pdfs[0][1].async('nodebuffer'), pdfSentinel);
        });
      });
    });

    await suite.test('Email to PDF honors every page size and visible content option', async (group) => {
      const pageSizes = [
        { label: 'A4', value: 'a4', width: 595.28, height: 841.89 },
        { label: 'Letter', value: 'letter', width: 612, height: 792 },
        { label: 'Legal', value: 'legal', width: 612, height: 1008 },
      ];
      for (const size of pageSizes) {
        await group.test(`${size.label} preserves the parsed email content`, { timeout: 360_000 }, async () => {
          await withToolPage(context, '/pdf/email-to-pdf', async (page) => {
            await upload(page, '#file-input', fixtures.eml);
            await page.locator('#page-size').selectOption(size.value);
            const download = await downloadFrom(page, '#process-btn');
            assert.equal(download.filename, 'fixture.pdf');
            const parsed = await assertPdfText(download.bytes, dataSentinel);
            assert.ok(Math.abs(parsed.pages[0].width - size.width) < 1, `${size.label} should set the exact PDF page width`);
            assert.ok(Math.abs(parsed.pages[0].height - size.height) < 1, `${size.label} should set the exact PDF page height`);
            const text = parsed.pages.map((pdfPage) => pdfPage.text).join(' ');
            assert.ok(text.includes(fixtures.emailSubject), 'the PDF should preserve the email subject');
            assert.ok(text.includes(fixtures.emailCc), 'the enabled header should include the CC recipient');
            assert.ok(text.includes(fixtures.emailBcc), 'the enabled header should include the BCC recipient');
            assert.ok(text.includes(fixtures.emailAttachmentName), 'the enabled attachment list should include its filename');
            await assertEmailPdfAttachment(download.bytes, fixtures.emailAttachmentName, fixtures.emailAttachmentText);
          });
        });
      }

      await group.test('hiding CC and BCC removes both recipient lines', { timeout: 360_000 }, async () => {
        await withToolPage(context, '/pdf/email-to-pdf', async (page) => {
          await upload(page, '#file-input', fixtures.eml);
          await page.locator('#include-cc-bcc').uncheck();
          const download = await downloadFrom(page, '#process-btn');
          const parsed = await assertPdfText(download.bytes, dataSentinel);
          const text = parsed.pages.map((pdfPage) => pdfPage.text).join(' ');
          assert.ok(!text.includes(fixtures.emailCc), 'the disabled CC recipient should be absent from the PDF text');
          assert.ok(!text.includes(fixtures.emailBcc), 'the disabled BCC recipient should be absent from the PDF text');
          assert.ok(text.includes(fixtures.emailAttachmentName), 'the independent attachment-list option should stay enabled');
          await assertEmailPdfAttachment(download.bytes, fixtures.emailAttachmentName, fixtures.emailAttachmentText);
        });
      });

      await group.test('hiding the attachment list keeps the email body and embedded file', { timeout: 360_000 }, async () => {
        await withToolPage(context, '/pdf/email-to-pdf', async (page) => {
          await upload(page, '#file-input', fixtures.eml);
          await page.locator('#include-attachments').uncheck();
          const download = await downloadFrom(page, '#process-btn');
          const parsed = await assertPdfText(download.bytes, dataSentinel);
          const text = parsed.pages.map((pdfPage) => pdfPage.text).join(' ');
          assert.ok(text.includes(fixtures.emailCc), 'the independent CC/BCC option should stay enabled');
          assert.ok(text.includes(fixtures.emailBcc), 'the independent CC/BCC option should stay enabled');
          assert.ok(!text.includes(fixtures.emailAttachmentName), 'the disabled attachment list should omit its filename');
          assert.ok(!text.includes('Attachments (1)'), 'the disabled attachment list should omit its heading');
          await assertEmailPdfAttachment(download.bytes, fixtures.emailAttachmentName, fixtures.emailAttachmentText);
        });
      });
    });

    await suite.test('Email to PDF parses MSG and packs multiple EML and MSG outputs', async (group) => {
      await group.test('a single MSG downloads a parsed PDF', { timeout: 360_000 }, async () => {
        await withToolPage(context, '/pdf/email-to-pdf', async (page) => {
          await upload(page, '#file-input', fixtures.emailMessage);
          await page.locator('#page-size').selectOption('letter');
          const download = await downloadFrom(page, '#process-btn');
          assert.equal(download.filename, 'email-sent-fixture.pdf');
          const parsed = await assertPdfText(download.bytes, 'Test mail');
          const text = parsed.pages.map((pdfPage) => pdfPage.text).join(' ');
          assert.ok(text.includes('Sent time'), 'the converted MSG should preserve its subject');
          assert.ok(text.includes('xmailuser@xmailserver.test'), 'the converted MSG should preserve its sender');
          assert.ok(Math.abs(parsed.pages[0].width - 612) < 1, 'the MSG should use the selected Letter page width');
          assert.ok(Math.abs(parsed.pages[0].height - 792) < 1, 'the MSG should use the selected Letter page height');
        });
      });

      await group.test('a mixed EML and MSG batch downloads one parsed PDF per file', { timeout: 360_000 }, async () => {
        await withToolPage(context, '/pdf/email-to-pdf', async (page) => {
          const email = file('email-options.eml', fixtures.eml.mimeType, fixtures.eml.buffer);
          const message = file('email-sent.msg', fixtures.emailMessage.mimeType, fixtures.emailMessage.buffer);
          await upload(page, '#file-input', [email, message]);
          await page.locator('#page-size').selectOption('legal');
          const download = await downloadFrom(page, '#process-btn');
          assert.equal(download.filename, 'emails-converted.zip');
          const entries = await zipFiles(download.bytes);
          assert.deepEqual(entries.map(([name]) => name).sort(), ['email-options.pdf', 'email-sent.pdf']);

          const emailPdf = await entries.find(([name]) => name === 'email-options.pdf')[1].async('nodebuffer');
          const emailParsed = await assertPdfText(emailPdf, dataSentinel);
          const emailText = emailParsed.pages.map((pdfPage) => pdfPage.text).join(' ');
          assert.ok(emailText.includes(fixtures.emailCc), 'the batch EML PDF should preserve CC');
          assert.ok(emailText.includes(fixtures.emailBcc), 'the batch EML PDF should preserve BCC');
          assert.ok(Math.abs(emailParsed.pages[0].width - 612) < 1, 'the batch EML should use the selected Legal page width');
          assert.ok(Math.abs(emailParsed.pages[0].height - 1008) < 1, 'the batch EML should use the selected Legal page height');
          await assertEmailPdfAttachment(emailPdf, fixtures.emailAttachmentName, fixtures.emailAttachmentText);

          const messagePdf = await entries.find(([name]) => name === 'email-sent.pdf')[1].async('nodebuffer');
          const messageParsed = await assertPdfText(messagePdf, 'Test mail');
          const messageText = messageParsed.pages.map((pdfPage) => pdfPage.text).join(' ');
          assert.ok(messageText.includes('Sent time'), 'the batch MSG PDF should preserve its subject');
          assert.ok(Math.abs(messageParsed.pages[0].width - 612) < 1, 'the batch MSG should use the selected Legal page width');
          assert.ok(Math.abs(messageParsed.pages[0].height - 1008) < 1, 'the batch MSG should use the selected Legal page height');
        });
      });
    });

    await suite.test('Text to PDF text-entry mode respects each visible font choice', async (group) => {
      for (const font of ['helv', 'tiro', 'cour', 'times']) {
        await group.test(font, { timeout: 180_000 }, async () => {
          await withToolPage(context, '/pdf/txt-to-pdf', async (page) => {
            await page.locator('#txt-mode-text-btn').click();
            await page.locator('#text-input').fill(dataSentinel);
            await page.locator('#font-family').selectOption(font);
            await page.locator('#page-size').selectOption('A5');
            await page.locator('#font-size').fill('18');
            const download = await expectDownloadedPdf(page);
            const parsed = await assertPdfText(download.bytes, dataSentinel);
            assert.ok(Math.abs(parsed.pages[0].width - 419.5) < 1, 'A5 selection should produce the expected page width');
            assert.ok(Math.abs(parsed.pages[0].height - 595.3) < 1, 'A5 selection should produce the expected page height');
          });
        });
      }
    });

    await suite.test('CBZ to PDF renders the uploaded comic page into a real PDF', async () => {
      await withToolPage(context, '/pdf/cbz-to-pdf', async (page) => {
        await upload(page, '#file-input', fixtures.cbz);
        const download = await expectDownloadedPdf(page);
        await assertPdfImage(download.bytes);
        const parsed = await inspectPdf(download.bytes);
        assert.equal(parsed.pageCount, 1, 'the one-page comic fixture should create exactly one PDF page');
        assertPpmQuadrants(await rasterizePdfPage(download.bytes, 1), canvasQuadrants, 12, 'CBZ to PDF output');
      });
    });

    await suite.test('XPS and OXPS convert to exact color-marked PDF pages in a ZIP', { timeout: 600_000 }, async () => {
      const fixture = await xpsFixture();
      await withToolPage(context, '/pdf/xps-to-pdf', async (page) => {
        await upload(page, '#file-input', [
          file('lane-b-xps-one.xps', 'application/vnd.ms-xpsdocument', fixture),
          file('lane-b-xps-two.oxps', 'application/oxps', fixture),
        ]);
        const download = await downloadFrom(page, '#process-btn');
        assert.match(download.filename, /xps-converted\.zip$/i);
        const entries = await zipFiles(download.bytes);
        assert.deepEqual(entries.map(([name]) => name).sort(), ['lane-b-xps-one.pdf', 'lane-b-xps-two.pdf']);
        const expectedColors = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
        for (const [name, entry] of entries) {
          const parsed = await inspectPdf(await entry.async('nodebuffer'));
          assert.equal(parsed.pageCount, 1, `${name} should contain exactly one page`);
          assert.ok(Math.abs(parsed.pages[0].width - 72) < 0.1, `${name} should preserve the 96-unit XPS page width`);
          assert.ok(Math.abs(parsed.pages[0].height - 72) < 0.1, `${name} should preserve the 96-unit XPS page height`);
          for (const color of expectedColors) {
            assert.ok(
              parsed.pages[0].fillColors.some((actual) => color.every((channel, index) => Math.abs(actual[index] - channel) <= 1)),
              `${name} should retain exact RGB path color ${color.join(',')}`,
            );
          }
        }
      });
    });

    await suite.test('XPS explains an unreadable package', { timeout: 180_000 }, async () => {
      await withToolPage(context, '/pdf/xps-to-pdf', async (page) => {
        await upload(page, '#file-input', file('lane-b-corrupt.xps', 'application/vnd.ms-xpsdocument', Buffer.from('not an XPS package')));
        await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#process-btn').click();
        await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
        assert.equal(await page.locator('#alert-title').innerText(), 'Error');
        assert.match(await page.locator('#alert-message').innerText(), /An error occurred during conversion/);
      });
    });

    await suite.test('ODG converts exact RGB vector shapes and explains an unreadable drawing', { timeout: 600_000 }, async () => {
      const fixture = await odgFixture();
      await withToolPage(context, '/pdf/odg-to-pdf', async (page) => {
        await upload(page, '#file-input', file('lane-b-color-drawing.odg', 'application/vnd.oasis.opendocument.graphics', fixture));
        const download = await downloadFrom(page, '#process-btn');
        assert.match(download.filename, /lane-b-color-drawing\.pdf$/i);
        const parsed = await inspectPdf(download.bytes);
        assert.equal(parsed.pageCount, 1, 'the drawing should create one PDF page');
        for (const color of [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]]) {
          assert.ok(
            parsed.pages[0].fillColors.some((actual) => color.every((channel, index) => Math.abs(actual[index] - channel) <= 1)),
            `the converted drawing should retain exact RGB vector color ${color.join(',')}`,
          );
        }
      });

      await withToolPage(context, '/pdf/odg-to-pdf', async (page) => {
        await upload(page, '#file-input', file('lane-b-corrupt.odg', 'application/vnd.oasis.opendocument.graphics', Buffer.from('not an ODG package')));
        await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#process-btn').click();
        await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
        assert.equal(await page.locator('#alert-title').innerText(), 'Error');
        assert.match(await page.locator('#alert-message').innerText(), /An error occurred during conversion/);
      });
    });

    await suite.test('Pages, WordPerfect, Works, Publisher, and Visio preserve exact source text', { timeout: 1_200_000 }, async (group) => {
      const cases = [
        {
          route: '/pdf/pages-to-pdf',
          filename: 'lane-b-pages.pages',
          mimeType: 'application/x-iwork-pages-sffpages',
          fixture: 'pages-iwork09.pages',
          markers: ['Sample pages document'],
        },
        {
          route: '/pdf/wpd-to-pdf',
          filename: 'lane-b-wordperfect.wpd',
          mimeType: 'application/vnd.wordperfect',
          fixture: 'wordperfect6.wpd',
          markers: ['AND FURTHER'],
        },
        {
          route: '/pdf/wps-to-pdf',
          filename: 'lane-b-works.wps',
          mimeType: 'application/vnd.ms-works',
          fixture: 'works3.wps',
          markers: ['This is an example document made with Microsoft Works Word Processor 7.0'],
        },
        {
          route: '/pdf/pub-to-pdf',
          filename: 'lane-b-publisher.pub',
          mimeType: 'application/x-mspublisher',
          fixture: 'publisher.pub',
          markers: ['0123456789', 'abcdef'],
        },
        {
          route: '/pdf/vsd-to-pdf',
          filename: 'lane-b-visio.vsd',
          mimeType: 'application/vnd.visio',
          fixture: 'visio.vsd',
          markers: ['Some random text, on a page'],
        },
      ];

      for (const item of cases) {
        await group.test(item.route, { timeout: 300_000 }, async () => {
          const input = await readFile(new URL(`./fixtures/lane-b/${item.fixture}`, import.meta.url));
          await withToolPage(context, item.route, async (page) => {
            await upload(page, '#file-input', file(item.filename, item.mimeType, input));
            const download = await downloadFrom(page, '#process-btn');
            assert.match(download.filename, /\.pdf$/i, `${item.route} should download a PDF`);
            const parsed = await inspectPdf(download.bytes);
            assert.ok(parsed.pageCount > 0, `${item.route} should create at least one page`);
            for (const marker of item.markers) {
              assert.ok(
                parsed.pages.some((outputPage) => outputPage.text.includes(marker)),
                `${item.route} should preserve the exact source text ${JSON.stringify(marker)}`,
              );
            }
          });
        });
      }
    });

    await suite.test('remaining proprietary document converters explain unreadable inputs', { timeout: 1_200_000 }, async (group) => {
      const cases = [
        { route: '/pdf/mobi-to-pdf', extension: 'mobi', mimeType: 'application/x-mobipocket-ebook' },
        { route: '/pdf/pages-to-pdf', extension: 'pages', mimeType: 'application/x-iwork-pages-sffpages' },
        { route: '/pdf/wpd-to-pdf', extension: 'wpd', mimeType: 'application/vnd.wordperfect' },
        { route: '/pdf/wps-to-pdf', extension: 'wps', mimeType: 'application/vnd.ms-works' },
        { route: '/pdf/pub-to-pdf', extension: 'pub', mimeType: 'application/x-mspublisher' },
        { route: '/pdf/vsd-to-pdf', extension: 'vsd', mimeType: 'application/vnd.visio' },
      ];
      for (const item of cases) {
        await group.test(item.route, { timeout: 300_000 }, async () => {
          await withToolPage(context, item.route, async (page) => {
            await upload(page, '#file-input', file(`lane-b-corrupt.${item.extension}`, item.mimeType, Buffer.from(`not a ${item.extension} document`)));
            await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
            await page.locator('#process-btn').click();
            await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 240_000 });
            assert.equal(await page.locator('#alert-title').innerText(), 'Error');
            assert.match(await page.locator('#alert-message').innerText(), /An error occurred during conversion\. Error:\s*\S/i);
          });
        });
      }
    });

    await suite.test('PDF to image routes produce exact file signatures and selected dimensions', async (group) => {
      const cases = [
        { route: '/pdf/pdf-to-jpg', format: 'jpg', width: 480, height: 240, option: ['#jpg-quality', '0.75'] },
        { route: '/pdf/pdf-to-png', format: 'png', width: 360, height: 180, option: ['#png-scale', '1.5'] },
        { route: '/pdf/pdf-to-webp', format: 'webp', width: 480, height: 240, option: ['#webp-quality', '0.7'] },
        { route: '/pdf/pdf-to-bmp', format: 'bmp', width: 480, height: 240 },
        { route: '/pdf/pdf-to-tiff', format: 'tiff', width: 240, height: 120 },
      ];
      for (const item of cases) {
        await group.test(item.route, { timeout: 300_000 }, async () => {
          await withToolPage(context, item.route, async (page) => {
            await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.colorSwatchPdf));
            if (item.option) await setRange(page, item.option[0], item.option[1]);
            if (item.route.endsWith('pdf-to-tiff')) await setRange(page, '#tiff-dpi', 72);
            const download = await expectDownloadedPdf(page, item.format);
            const dimensions = item.format === 'jpg' ? jpegDimensions(download.bytes)
              : item.format === 'png' ? pngDimensions(download.bytes)
                : item.format === 'webp' ? webpDimensions(download.bytes)
                  : item.format === 'bmp' ? bmpDimensions(download.bytes)
                    : tiffPages(download.bytes)[0];
            assertDimensions({ width: dimensions.width, height: dimensions.height }, item.width, item.height, item.format);
            const tolerance = item.format === 'jpg' || item.format === 'webp' ? 50 : 12;
            assertPpmQuadrants(await rasterizeImageBytes(download.bytes, item.format), canvasQuadrants, tolerance, item.route);
          });
        });
      }
    });

    await suite.test('PDF to BMP writes a ZIP with one valid BMP per source page', async () => {
      await withToolPage(context, '/pdf/pdf-to-bmp', async (page) => {
        await upload(page, '#file-input', file('two-pages.pdf', 'application/pdf', fixtures.twoPageColorSwatchPdf));
        const download = await downloadFrom(page, '#process-btn');
        assert.match(download.filename, /_bmps\.zip$/i);
        const entries = await zipFiles(download.bytes);
        assert.deepEqual(entries.map(([name]) => name).sort(), ['page_1.bmp', 'page_2.bmp']);
        for (const [name, entry] of entries) {
          const bytes = await entry.async('nodebuffer');
          assertDimensions(bmpDimensions(bytes), 480, 240, name);
          assertPpmQuadrants(await rasterizeImageBytes(bytes, 'bmp'), canvasQuadrants, 12, name);
        }
      });
    });

    await suite.test('PDF to TIFF selects every offered compression and color mode', async (group) => {
      const cases = [
        ['lzw', 'rgb', 5, 3],
        ['deflate', 'greyscale', 8, 1],
        ['ccittfax4', 'bw', 4, 1],
        ['jpeg', 'rgb', 7, 3],
        ['packbits', 'greyscale', 32773, 1],
        ['none', 'bw', 1, 1],
      ];
      for (const [compression, colorMode, compressionTag, samplesPerPixel] of cases) {
        await group.test(`${compression} / ${colorMode}`, { timeout: 300_000 }, async () => {
          await withToolPage(context, '/pdf/pdf-to-tiff', async (page) => {
            await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.colorSwatchPdf));
            await setRange(page, '#tiff-dpi', 72);
            await page.locator('#tiff-compression').selectOption(compression);
            await page.locator('#tiff-color-mode').selectOption(colorMode);
            const download = await expectDownloadedPdf(page, 'tiff');
            const pages = tiffPages(download.bytes);
            assert.equal(pages.length, 1);
            assert.equal(pages[0].compression, compressionTag, 'TIFF compression tag should match the selected control');
            assert.equal(pages[0].samplesPerPixel, samplesPerPixel, 'TIFF sample count should match the selected color mode');
            const raster = await rasterizeImageBytes(download.bytes, 'tiff');
            if (colorMode === 'rgb') {
              assertPpmQuadrants(raster, canvasQuadrants, compression === 'jpeg' ? 50 : 12, `${compression} RGB TIFF`);
            } else if (colorMode === 'greyscale') {
              assertPpmGrayscaleHasContrast(raster, `${compression} greyscale TIFF`);
            } else {
              assertPpmBlackAndWhite(raster, `${compression} black-and-white TIFF`);
            }
          });
        });
      }
    });

    await suite.test('PDF to TIFF multi-page option preserves both rendered pages', async () => {
      await withToolPage(context, '/pdf/pdf-to-tiff', async (page) => {
        await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.twoPageColorSwatchPdf));
        await setRange(page, '#tiff-dpi', 72);
        await page.locator('#tiff-multipage').check();
        const download = await expectDownloadedPdf(page, 'tiff');
        assert.equal(tiffPages(download.bytes).length, 2, 'multi-page TIFF should have two linked image directories');
        for (const frameIndex of [0, 1]) {
          assertPpmQuadrants(
            await rasterizeImageBytes(download.bytes, 'tiff', frameIndex),
            canvasQuadrants,
            12,
            `multi-page TIFF frame ${frameIndex + 1}`,
          );
        }
      });
    });

    await suite.test('PDF to CBZ selects each offered output image format', async (group) => {
      for (const format of ['jpeg', 'png', 'webp']) {
        await group.test(format, { timeout: 300_000 }, async () => {
          await withToolPage(context, '/pdf/pdf-to-cbz', async (page) => {
            await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.colorSwatchPdf));
            await page.locator('#cbz-format').selectOption(format);
            await setRange(page, '#cbz-scale', 1.5);
            if (format !== 'png') await setRange(page, '#cbz-quality', 70);
            await page.locator('#cbz-title').fill('Bento fixture');
            const download = await expectDownloadedPdf(page, 'cbz');
            assert.match(download.filename, /\.cbz$/i);
            const metadata = await assertImageArchive(download.bytes, format, 360, 180);
            assert.match(metadata, /Bento fixture/, 'CBZ should preserve the title entered in the UI');
          });
        });
      }
    });

    await suite.test('PDF to CSV and Excel preserve a known ruled table exactly', async (group) => {
      await group.test('CSV cells', { timeout: 300_000 }, async () => {
        await withToolPage(context, '/pdf/pdf-to-csv', async (page) => {
          await upload(page, '#file-input', file('table.pdf', 'application/pdf', fixtures.tablePdf));
          const download = await downloadFrom(page, '#process-btn');
          assert.match(download.filename, /\.csv$/i);
          assert.equal(download.bytes.toString('utf8'), 'Name,Quantity\nWidget,7');
        });
      });
      await group.test('Excel worksheet cells', { timeout: 300_000 }, async () => {
        await withToolPage(context, '/pdf/pdf-to-excel', async (page) => {
          await upload(page, '#file-input', file('table.pdf', 'application/pdf', fixtures.tablePdf));
          const download = await downloadFrom(page, '#process-btn');
          assert.match(download.filename, /\.xlsx$/i);
          const workbook = XLSX.read(download.bytes, { type: 'buffer' });
          const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, raw: false });
          assert.deepEqual(rows, [['Name', 'Quantity'], ['Widget', '7']]);
        });
      });
    });

    await suite.test('PDF to JSON creates valid CPDFJSON with the exact one-page structure', async () => {
      await withToolPage(context, '/pdf/pdf-to-json', async (page) => {
        await upload(page, '#pdfFiles', file('source.pdf', 'application/pdf', fixtures.sourcePdf));
        const download = await downloadFrom(page, '#convertBtn');
        assert.match(download.filename, /\.zip$/i);
        const entries = await zipFiles(download.bytes);
        assert.deepEqual(entries.map(([name]) => name), ['source.json']);
        const json = JSON.parse(await entries[0][1].async('string'));
        assert.ok(Array.isArray(json), 'CPDFJSON root should be its documented object-entry array');
        const objects = json.filter((entry) => Array.isArray(entry) && entry.length === 2);
        assert.ok(objects.some(([, object]) => object?.['/Type']?.N === '/Catalog'), 'CPDFJSON should contain the Catalog object');
        assert.equal(objects.filter(([, object]) => object?.['/Type']?.N === '/Page').length, 1, 'CPDFJSON should contain exactly one page object');
      });
    });

    await suite.test('PDF to Word emits a DOCX containing the extracted text', { timeout: 300_000 }, async () => {
      await withToolPage(context, '/pdf/pdf-to-word', async (page) => {
        await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.sourcePdf));
        const download = await downloadFrom(page, '#process-btn');
        assert.match(download.filename, /\.docx$/i);
        const entries = await zipFiles(download.bytes);
        const documentXml = await entries.find(([name]) => name === 'word/document.xml')?.[1].async('string');
        assert.ok(documentXml, 'DOCX should contain word/document.xml');
        assert.ok(documentXml.includes(pdfSentinel), 'DOCX XML should preserve the exact PDF text marker');
      });
    });

    await suite.test('PDF to Markdown honors both image inclusion selections', async (group) => {
      for (const includeImages of [false, true]) {
        await group.test(`include images: ${includeImages}`, { timeout: 300_000 }, async () => {
          await withToolPage(context, '/pdf/pdf-to-markdown', async (page) => {
            await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.illustratedPdf));
            const checkbox = page.locator('#include-images');
            if (includeImages) await checkbox.check(); else await checkbox.uncheck();
            const download = await downloadFrom(page, '#process-btn');
            assert.match(download.filename, /\.md$/i);
            const markdown = download.bytes.toString('utf8');
            assert.ok(markdown.includes(pdfSentinel), 'Markdown should preserve the exact PDF text marker');
            assert.equal(/data:image\/[a-z0-9.+-]+;base64,/i.test(markdown), includeImages, 'image data URI presence should match the selected checkbox');
          });
        });
      }
    });

    await suite.test('PDF to SVG downloads a one-page SVG document', async () => {
      await withToolPage(context, '/pdf/pdf-to-svg', async (page) => {
        await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.sourcePdf));
        const download = await downloadFrom(page, '#process-btn');
        assert.match(download.filename, /\.svg$/i);
        const svg = download.bytes.toString('utf8');
        assert.match(svg, /<svg\b/i, 'download should contain an SVG root element');
        assert.match(svg, /<\/svg>/i, 'download should contain a closed SVG document');
      });
    });

    await suite.test('PDF to PDF/A writes each selectable conformance profile', async (group) => {
      for (const [level, part] of [['PDF/A-1b', '1'], ['PDF/A-2b', '2'], ['PDF/A-3b', '3']]) {
        await group.test(level, { timeout: 360_000 }, async () => {
          await withToolPage(context, '/pdf/pdf-to-pdfa', async (page) => {
            await upload(page, '#file-input', file('source.pdf', 'application/pdf', fixtures.sourcePdf));
            await page.locator('#pdfa-level').selectOption(level);
            const download = await downloadFrom(page, '#process-btn');
            assert.match(download.filename, /\.pdf$/i);
            const parsed = await assertPdfText(download.bytes, pdfSentinel);
            // Ghostscript writes pdfaid as attributes, which pdf.js metadata parsing skips, so read the raw packet.
            const saved = await PDFDocument.load(download.bytes, { updateMetadata: false });
            const raw = Buffer.from(saved.context.lookup(saved.catalog.get(PDFName.of('Metadata'))).getContents()).toString('latin1');
            assert.match(raw, new RegExp(`pdfaid:part(?:>|=['"])${part}`), `PDF/A metadata should match ${level}; parsed XMP=${JSON.stringify(parsed.xmp)}`);
            assert.match(raw, /pdfaid:conformance(?:>|=['"])B/, 'PDF/A output should declare conformance level B');
          });
        });
      }
    });
  } finally {
    await context.close();
    await browser.close();
  }
});
