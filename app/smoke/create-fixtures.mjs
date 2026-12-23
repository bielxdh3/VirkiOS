import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import JSZip from 'jszip';

const outputDir = resolve(process.env.TOOL_SMOKE_OUTPUT_DIR || 'test-results/tools-smoke');
const fixtureDir = resolve(outputDir, 'fixtures');
mkdirSync(fixtureDir, { recursive: true });

writeFileSync(resolve(fixtureDir, 'sample.txt'), 'Virki smoke fixture\n');
writeFileSync(resolve(fixtureDir, 'sample.csv'), 'name,value\nalpha,1\nbeta,2\n');
writeFileSync(resolve(fixtureDir, 'sample.json'), '{"name":"alpha","value":1}\n');
writeFileSync(resolve(fixtureDir, 'sample-bookmarks.json'), '[{"title":"Page 1","page":1,"children":[]}]\n');
writeFileSync(resolve(fixtureDir, 'sample-bookmarks.csv'), 'title,page,level\nPage 1,1,0\n');
writeFileSync(resolve(fixtureDir, 'sample.md'), '# Virki smoke fixture\n\nA small synthetic document.\n');
writeFileSync(resolve(fixtureDir, 'sample.html'), '<!doctype html><html><head><title>Virki smoke fixture</title></head><body><p>Small synthetic document.</p></body></html>\n');
writeFileSync(resolve(fixtureDir, 'sample.xml'), '<?xml version="1.0" encoding="UTF-8"?><root><item>smoke</item></root>\n');
writeFileSync(resolve(fixtureDir, 'sample.srt'), '1\n00:00:00,000 --> 00:00:00,200\nVirki smoke fixture\n');
writeFileSync(resolve(fixtureDir, 'sample.vcf'), 'BEGIN:VCARD\nVERSION:3.0\nFN:Virki Smoke\nN:Smoke;Virki;;;\nEND:VCARD\n');
writeFileSync(resolve(fixtureDir, 'sample.ps'), '%!PS-Adobe-3.0\n%%BoundingBox: 0 0 100 100\nnewpath 10 10 moveto 90 90 lineto stroke\nshowpage\n');
writeFileSync(resolve(fixtureDir, 'sample.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#dbeafe"/><circle cx="32" cy="32" r="20" fill="#f4c68d"/><circle cx="25" cy="28" r="2"/><circle cx="39" cy="28" r="2"/></svg>\n');
writeFileSync(resolve(fixtureDir, 'sample.obj'), 'o smoke-triangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
writeFileSync(resolve(fixtureDir, 'sample.stl'), 'solid smoke\n facet normal 0 0 1\n  outer loop\n   vertex 0 0 0\n   vertex 1 0 0\n   vertex 0 1 0\n  endloop\n endfacet\nendsolid smoke\n');
writeFileSync(resolve(fixtureDir, 'sample.har'), JSON.stringify({
  log: {
    version: '1.2',
    creator: { name: 'Virki smoke fixture', version: '1.0' },
    entries: [{
      startedDateTime: '2026-01-01T00:00:00.000Z',
      time: 1,
      request: { method: 'GET', url: 'https://example.invalid/', httpVersion: 'HTTP/1.1', headers: [], queryString: [], cookies: [], headersSize: -1, bodySize: 0 },
      response: { status: 200, statusText: 'OK', httpVersion: 'HTTP/1.1', headers: [], cookies: [], content: { size: 0, mimeType: 'text/plain' }, redirectURL: '', headersSize: -1, bodySize: 0 },
      cache: {},
      timings: { send: 0, wait: 1, receive: 0 },
    }],
  },
}, null, 2));

function pdfFixture() {
  const stream = 'BT /F1 14 Tf 30 110 Td (Offline smoke test) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 220 180] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let source = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(source, 'binary'));
    source += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(source, 'binary');
  source += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  source += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  source += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(source, 'binary');
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type);
  const checksumInput = Buffer.concat([name, data]);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  name.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(checksumInput), 8 + data.length);
  return chunk;
}

function faceFixture() {
  const size = 128;
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  const setPixel = (x, y, color) => {
    const offset = y * (size * 4 + 1) + 1 + x * 4;
    color.copy(pixels, offset);
  };
  const skin = Buffer.from([244, 198, 141, 255]);
  const outline = Buffer.from([79, 45, 32, 255]);
  const eye = Buffer.from([35, 30, 28, 255]);
  const mouth = Buffer.from([132, 44, 43, 255]);

  for (let y = 0; y < size; y += 1) {
    pixels[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x += 1) {
      const dx = x - 64;
      const dy = y - 64;
      if (dx * dx + dy * dy <= 49 * 49) setPixel(x, y, skin);
      if (dx * dx + dy * dy >= 47 * 47 && dx * dx + dy * dy <= 50 * 50) setPixel(x, y, outline);
      if ((x - 47) ** 2 + (y - 55) ** 2 <= 4 ** 2 || (x - 81) ** 2 + (y - 55) ** 2 <= 4 ** 2) setPixel(x, y, eye);
      const smileY = 82 + Math.round(((x - 64) ** 2) / 150);
      if (x >= 48 && x <= 80 && Math.abs(y - smileY) <= 1) setPixel(x, y, mouth);
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(resolve(fixtureDir, 'sample.pdf'), pdfFixture());
const face = faceFixture();
writeFileSync(resolve(fixtureDir, 'face.png'), face);
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);
icoHeader[6] = 128;
icoHeader[7] = 128;
icoHeader.writeUInt16LE(1, 10);
icoHeader.writeUInt16LE(32, 12);
icoHeader.writeUInt32LE(face.length, 14);
icoHeader.writeUInt32LE(22, 18);
writeFileSync(resolve(fixtureDir, 'sample.ico'), Buffer.concat([icoHeader, face]));

async function writeZip(name, entries, storedFirst = false) {
  const zip = new JSZip();
  for (const [path, content] of entries) {
    zip.file(path, content, storedFirst && path === 'mimetype' ? { compression: 'STORE' } : undefined);
  }
  const bytes = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  writeFileSync(resolve(fixtureDir, name), bytes);
}

const odfRoot = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2"';

function writeOpenDocument(name, type, body) {
  const mimetype = `application/vnd.oasis.opendocument.${type}`;
  return writeZip(name, [
    ['mimetype', mimetype],
    ['META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mimetype}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`],
    ['content.xml', `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${odfRoot}><office:body>${body}</office:body></office:document-content>`],
  ], true);
}

const odfPage = '<draw:page draw:name="page1"><draw:frame svg:x="2cm" svg:y="2cm" svg:width="10cm" svg:height="3cm"><draw:text-box><text:p>Virki smoke fixture</text:p></draw:text-box></draw:frame></draw:page>';

await Promise.all([
  writeOpenDocument('sample.odg', 'graphics', `<office:drawing>${odfPage}</office:drawing>`),
  writeOpenDocument('sample.odp', 'presentation', `<office:presentation>${odfPage}</office:presentation>`),
  writeOpenDocument('sample.ods', 'spreadsheet', '<office:spreadsheet><table:table table:name="Smoke"><table:table-row><table:table-cell office:value-type="string"><text:p>Virki smoke fixture</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>'),
  writeZip('sample.epub', [
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['OEBPS/content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">virki-smoke</dc:identifier><dc:title>Virki smoke fixture</dc:title><dc:language>en</dc:language></metadata><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>'],
    ['OEBPS/chapter.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Virki smoke fixture</title></head><body><p>Small synthetic document.</p></body></html>'],
  ], true),
  writeZip('sample.docx', [
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Virki smoke fixture</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'],
  ]),
  writeZip('sample.xlsx', [
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Smoke" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml', '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>name</t></is></c><c r="B1" t="inlineStr"><is><t>value</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>alpha</t></is></c><c r="B2"><v>1</v></c></row></sheetData></worksheet>'],
  ]),
  writeZip('sample.pptx', [
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'],
    ['ppt/presentation.xml', '<?xml version="1.0"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
    ['ppt/_rels/presentation.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>'],
    ['ppt/slides/slide1.xml', '<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Virki smoke fixture</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'],
  ]),
]);

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const systemFfmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (!systemFfmpeg.error && systemFfmpeg.status === 0) return 'ffmpeg';
  const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright';
  try {
    for (const directory of readdirSync(browsers)) {
      const candidate = resolve(browsers, directory, 'ffmpeg-linux');
      if (existsSync(candidate)) return candidate;
    }
  } catch {}
  return 'ffmpeg';
}

const ffmpeg = ffmpegPath();
const audio = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050:duration=2',
  '-map_metadata', '-1', '-write_xing', '0', '-codec:a', 'libmp3lame', '-b:a', '32k', '-y', resolve(fixtureDir, 'sample.mp3'),
], { encoding: 'utf8' });
if (audio.error || audio.status !== 0) throw new Error(`Could not create the synthetic MP3 fixture with ${ffmpeg}: ${audio.stderr || audio.error}`);

const wave = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050:duration=2',
  '-map_metadata', '-1', '-codec:a', 'pcm_s16le', '-y', resolve(fixtureDir, 'sample.wav'),
], { encoding: 'utf8' });
if (wave.error || wave.status !== 0) throw new Error(`Could not create the synthetic WAV fixture with ${ffmpeg}: ${wave.stderr || wave.error}`);

const imageFormats = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-i', resolve(fixtureDir, 'face.png'), '-frames:v', '1', '-y', resolve(fixtureDir, 'sample.jpg'),
], { encoding: 'utf8' });
if (imageFormats.error || imageFormats.status !== 0) throw new Error(`Could not create the synthetic JPEG fixture with ${ffmpeg}: ${imageFormats.stderr || imageFormats.error}`);

for (const name of ['sample.bmp', 'sample.tiff']) {
  const image = spawnSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-i', resolve(fixtureDir, 'face.png'), '-frames:v', '1', '-pix_fmt', 'rgb24', '-y', resolve(fixtureDir, name),
  ], { encoding: 'utf8' });
  if (image.error || image.status !== 0) throw new Error(`Could not create the synthetic ${name} fixture with ${ffmpeg}: ${image.stderr || image.error}`);
}

const gif = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=2:r=4', '-vf', 'format=rgb8', '-loop', '0', '-y', resolve(fixtureDir, 'sample.gif'),
], { encoding: 'utf8' });
if (gif.error || gif.status !== 0) throw new Error(`Could not create the synthetic GIF fixture with ${ffmpeg}: ${gif.stderr || gif.error}`);

const video = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=2',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050:duration=2', '-map_metadata', '-1',
  '-c:v', 'mpeg4', '-q:v', '12', '-c:a', 'aac', '-b:a', '32k', '-shortest', '-y', resolve(fixtureDir, 'sample.mp4'),
], { encoding: 'utf8' });
if (video.error || video.status !== 0) throw new Error(`Could not create the synthetic MP4 fixture with ${ffmpeg}: ${video.stderr || video.error}`);

const webm = spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=2:r=4',
  '-map_metadata', '-1', '-c:v', 'libvpx', '-b:v', '32k', '-y', resolve(fixtureDir, 'sample-vp8.webm'),
], { encoding: 'utf8' });
if (webm.error || webm.status !== 0) throw new Error(`Could not create the synthetic WebM fixture with ${ffmpeg}: ${webm.stderr || webm.error}`);

console.log(`Created ${readdirSync(fixtureDir).length} tiny, synthetic smoke fixtures in ${fixtureDir}.`);
