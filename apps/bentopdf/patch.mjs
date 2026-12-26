import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [sourceRootArg = '/app', patchRootArg = path.dirname(fileURLToPath(import.meta.url))] = process.argv.slice(2);
const sourceRoot = path.resolve(sourceRootArg);
const patchRoot = path.resolve(patchRootArg);

function read(relativePath) {
  return fs.readFileSync(path.join(sourceRoot, relativePath), 'utf8');
}

function write(relativePath, contents) {
  fs.writeFileSync(path.join(sourceRoot, relativePath), contents);
}

function requireMarkers(file, contents, markers) {
  for (const marker of markers) {
    if (!contents.includes(marker)) throw new Error(`${file}: expected upstream marker not found: ${marker}`);
  }
}

function replaceExactlyOnce(file, contents, from, to) {
  const first = contents.indexOf(from);
  if (first < 0 || contents.indexOf(from, first + from.length) >= 0) {
    throw new Error(`${file}: expected source text exactly once: ${from}`);
  }
  return `${contents.slice(0, first)}${to}${contents.slice(first + from.length)}`;
}

function setJsonPath(file, object, keys, expected, replacement) {
  let parent = object;
  for (const key of keys.slice(0, -1)) {
    parent = parent?.[key];
  }
  const leaf = keys.at(-1);
  if (parent?.[leaf] !== expected) {
    throw new Error(`${file}: expected ${keys.join('.')} to equal ${JSON.stringify(expected)}`);
  }
  parent[leaf] = replacement;
}

function replaceUiPhrase(node, phrase, replacement, file) {
  let matches = 0;
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'string' && key === phrase && child === phrase) {
        value[key] = replacement;
        matches += 1;
      }
      else if (child && typeof child === 'object') {
        walk(child);
      }
    }
  };
  walk(node);
  if (!matches) throw new Error(`${file}: expected untranslated UI phrase: ${phrase}`);
}

const navbarFile = 'src/partials/navbar.html';
const navbar = read(navbarFile);
requireMarkers(navbarFile, navbar, ['id="home-logo"', 'id="mobile-menu-button"', 'BentoPDF']);
write(navbarFile, fs.readFileSync(path.join(patchRoot, 'virki-navbar.html'), 'utf8'));

const footerFile = 'src/partials/footer.html';
const footer = read(footerFile);
requireMarkers(footerFile, footer, ['id="footer-brand"', 'footer.copyright', 'BentoPDF']);
write(footerFile, fs.readFileSync(path.join(patchRoot, 'virki-footer.html'), 'utf8'));

const compactFooterFile = 'src/partials/footer-compact.html';
const compactFooter = read(compactFooterFile);
requireMarkers(compactFooterFile, compactFooter, ['<footer', '<nav', 'aria-label="Site links"']);
write(compactFooterFile, fs.readFileSync(path.join(patchRoot, 'virki-footer.html'), 'utf8'));

const multiToolPageFile = 'src/pages/pdf-multi-tool.html';
const multiToolPage = read(multiToolPageFile);
const seoHeading = '<h1 class="sr-only">PDF Multi Tool Free Online - Edit & Organize PDFs</h1>';
const localizedHeading = '<h1 class="sr-only" data-vk-en="PDF Multi Tool" data-vk-pt="Organizador de PDF">PDF Multi Tool</h1>';
write(multiToolPageFile, replaceExactlyOnce(multiToolPageFile, multiToolPage, seoHeading, localizedHeading));

const i18nFile = 'src/js/i18n/i18n.ts';
const i18n = read(i18nFile);
const languageAnchor = "export const getLanguageFromUrl = (): SupportedLanguage => {\n  const basePath = import.meta.env.BASE_URL.replace(/\\/$/, '');";
const languageReplacement = `export const getLanguageFromUrl = (): SupportedLanguage => {
  try {
    const virkiLocale = window.localStorage.getItem('locale')?.toLowerCase();
    if (virkiLocale?.startsWith('pt')) return 'pt';
    if (virkiLocale?.startsWith('en')) return 'en';
  } catch {
    // Fall back to the browser language when storage is unavailable.
  }
  if (window.navigator.language?.toLowerCase().startsWith('pt')) return 'pt';
  const basePath = import.meta.env.BASE_URL.replace(/\\/$/, '');`;
write(i18nFile, replaceExactlyOnce(i18nFile, i18n, languageAnchor, languageReplacement));

const i18nPagesFile = 'scripts/generate-i18n-pages.mjs';
const i18nPages = read(i18nPagesFile);
write(i18nPagesFile, replaceExactlyOnce(
  i18nPagesFile,
  i18nPages,
  '    if (!href) return;',
  "    if (!href || link.hasAttribute('data-vk-preserve-path')) return;",
));

const cssFile = 'src/css/styles.css';
const css = read(cssFile);
const cssMarker = '/* Virki sub-app chrome */';
if (css.includes(cssMarker)) throw new Error(`${cssFile}: Virki chrome was already applied`);
const baseUrl = process.env.BASE_URL || '/pdf/';
const chromeCss = fs.readFileSync(path.join(patchRoot, 'virki-chrome.css'), 'utf8')
  .replaceAll('__BASE_URL__', baseUrl);
write(cssFile, `${css}\n${cssMarker}\n${chromeCss}\n`);

const publicRoot = path.join(sourceRoot, 'public');
fs.mkdirSync(path.join(publicRoot, 'fonts'), { recursive: true });
for (const filename of [
  'sora-latin-400-normal.woff2',
  'sora-latin-500-normal.woff2',
  'sora-latin-600-normal.woff2',
  'sora-latin-700-normal.woff2',
]) {
  const fontPath = path.join(patchRoot, 'assets', filename);
  if (!fs.existsSync(fontPath)) throw new Error(`missing bundled Sora font: ${fontPath}`);
  fs.copyFileSync(fontPath, path.join(publicRoot, 'fonts', filename));
}
fs.copyFileSync(path.join(patchRoot, 'virki-chrome.js'), path.join(publicRoot, 'virki-chrome.js'));
fs.copyFileSync(path.join(patchRoot, 'assets', 'SORA-OFL.txt'), path.join(publicRoot, 'fonts', 'SORA-OFL.txt'));

const ptToolsFile = 'public/locales/pt/tools.json';
const ptTools = JSON.parse(read(ptToolsFile));
const toolOverrides = [
  [['mergePdf', 'name'], 'Mesclar PDF', 'Juntar PDF'],
  [['pdfMultiTool', 'name'], 'Multiferramenta PDF', 'Organizador de PDF'],
  [['adjustColors', 'gamma'], 'Gamma', 'Gama'],
  [['pdfToCbz', 'numberLabel'], '#', 'N.º'],
  [['pdfToCbz', 'volumeLabel'], 'Vol.', 'Volume'],
  [['ocrPdf', 'resolutionUltra'], 'Ultra (384 DPI)', 'Muito alta (384 DPI)'],
  [['ocrPdf', 'statusPrefix'], 'Status: {{status}}', 'Situação: {{status}}'],
  [['comparePdfs', 'original'], 'Original', 'Arquivo original'],
  [['markdownToPdf', 'paneMarkdown'], 'Markdown', 'Arquivo Markdown'],
  [['pdfWorkflow', 'ok'], 'OK', 'Certo'],
];
for (const [keys, expected, replacement] of toolOverrides) {
  setJsonPath(ptToolsFile, ptTools, keys, expected, replacement);
}
write(ptToolsFile, `${JSON.stringify(ptTools, null, 2)}\n`);

const ptCommonFile = 'public/locales/pt/common.json';
const ptCommon = JSON.parse(read(ptCommonFile));
for (const [keys, expected, replacement] of [
  [['nav', 'docs'], 'Docs', 'Documentação'],
  [['features', 'bentoPdf'], 'BentoPDF?', 'Gostou desta ferramenta?'],
  [['alert', 'ok'], 'OK', 'Certo'],
  [['footer', 'faqLink'], 'FAQ', 'Perguntas frequentes'],
]) {
  setJsonPath(ptCommonFile, ptCommon, keys, expected, replacement);
}
write(ptCommonFile, `${JSON.stringify(ptCommon, null, 2)}\n`);

const ptUiFile = 'public/locales/pt/ui.json';
const ptUi = JSON.parse(read(ptUiFile));
for (const [phrase, replacement] of [
  ['({{value}} KB)', '({{value}} kB)'],
  ['/ {{total}}', 'de {{total}}'],
  ['2x2 (4-up)', '2 × 2 (4 páginas por folha)'],
  ['2x4 (8-up)', '2 × 4 (8 páginas por folha)'],
  ['4x4 (16-up)', '4 × 4 (16 páginas por folha)'],
  ['Horizontal', 'Paisagem'],
  ['Info Dictionary', 'Dicionário de informações'],
  ['Item 1', 'Elemento 1'],
  ['N-Up', 'Páginas por folha'],
  ['Normal', 'Padrão'],
  ['OCR: {{status}}', 'Reconhecimento de texto (OCR): {{status}}'],
  ['OK', 'Certo'],
  ['Ultra (384 DPI)', 'Muito alta (384 DPI)'],
  ['Vertical', 'Retrato'],
  ['Word', 'Microsoft Word'],
  ['Zoom(%)', 'Ampliação (%)'],
  ['X: {{pdfX}}, Y: {{pdfY}} ', 'Coordenadas: X {{pdfX}}, Y {{pdfY}}'],
  ['https://example.com', 'https://exemplo.com'],
  ['{{value}}x', '{{value}}×'],
  ['{{width}} x {{height}} {{unit}}', '{{width}} × {{height}} {{unit}}'],
]) {
  replaceUiPhrase(ptUi, phrase, replacement, ptUiFile);
}
ptUi['Only PDF files can be added to the ZIP archive.'] = 'Somente arquivos PDF podem ser adicionados ao arquivo ZIP.';
write(ptUiFile, `${JSON.stringify(ptUi, null, 2)}\n`);

const metadataFile = 'src/js/logic/edit-metadata-page.ts';
let metadataSource = read(metadataFile);
metadataSource = replaceExactlyOnce(
  metadataFile,
  metadataSource,
  'pageState.pdfDoc = await loadPdfDocument(result.bytes);',
  'pageState.pdfDoc = await loadPdfDocument(result.bytes, { updateMetadata: false });',
);
write(metadataFile, metadataSource);

const pdfaFile = 'src/js/utils/ghostscript-loader.ts';
let pdfaSource = read(pdfaFile);
pdfaSource = replaceExactlyOnce(
  pdfaFile,
  pdfaSource,
  "'-sColorConversionStrategy=UseDeviceIndependentColor',",
  "'-sColorConversionStrategy=RGB',",
);
pdfaSource = replaceExactlyOnce(
  pdfaFile,
  pdfaSource,
  "import { PDFDict, PDFName, PDFArray } from 'pdf-lib';",
  "import { PDFDict, PDFName, PDFArray, PDFDocument } from 'pdf-lib';",
);
pdfaSource = replaceExactlyOnce(
  pdfaFile,
  pdfaSource,
  "  try {\n    const iccFileName = 'sRGB_IEC61966-2-1_no_black_scaling.icc';",
  "  let xmpPacket = '';\n  try {\n    const iccFileName = 'sRGB_IEC61966-2-1_no_black_scaling.icc';",
);
pdfaSource = replaceExactlyOnce(
  pdfaFile,
  pdfaSource,
  "    const pdfaSubtype = level === 'PDF/A-1b' ? '/GTS_PDFA1' : '/GTS_PDFA';",
  `    const sourceDoc = await PDFDocument.load(pdfData, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: false,
    });
    const xmlEscape = (value: string) => value
      .replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;')
      .replace(/'/g, '&apos;');
    const title = xmlEscape(sourceDoc.getTitle() || 'Untitled');
    const author = sourceDoc.getAuthor();
    const subject = sourceDoc.getSubject();
    const keywords = sourceDoc.getKeywords();
    const creator = sourceDoc.getCreator();
    const producer = sourceDoc.getProducer();
    // pdf-lib throws on a date string it cannot parse; such a date is just left out of the XMP.
    const isoDate = (readDate: () => Date | undefined) => {
      try {
        return readDate()?.toISOString();
      } catch {
        return undefined;
      }
    };
    const created = isoDate(() => sourceDoc.getCreationDate());
    const modified = isoDate(() => sourceDoc.getModificationDate());
    const now = new Date().toISOString();
    const xmpAttributes = [
      'xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"',
      'xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
      'xmlns:dc="http://purl.org/dc/elements/1.1/"',
      'xmp:MetadataDate="' + xmlEscape(now) + '"',
      ...(created ? ['xmp:CreateDate="' + xmlEscape(created) + '"'] : []),
      ...(modified ? ['xmp:ModifyDate="' + xmlEscape(modified) + '"'] : []),
      ...(creator ? ['xmp:CreatorTool="' + xmlEscape(creator) + '"'] : []),
      ...(producer || keywords ? ['xmlns:pdf="http://ns.adobe.com/pdf/1.3/"'] : []),
      ...(producer ? ['pdf:Producer="' + xmlEscape(producer) + '"'] : []),
      ...(keywords ? ['pdf:Keywords="' + xmlEscape(keywords) + '"'] : []),
    ].join(' ');
    const xmpProperties = [
      '<pdfaid:part>' + pdfaMap[level] + '</pdfaid:part>',
      '<pdfaid:conformance>B</pdfaid:conformance>',
      '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + title + '</rdf:li></rdf:Alt></dc:title>',
      ...(author ? ['<dc:creator><rdf:Seq><rdf:li>' + xmlEscape(author) + '</rdf:li></rdf:Seq></dc:creator>'] : []),
      ...(subject ? ['<dc:description><rdf:Alt><rdf:li xml:lang="x-default">' + xmlEscape(subject) + '</rdf:li></rdf:Alt></dc:description>'] : []),
    ].join('');
    xmpPacket = '<?xpacket begin="\\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\\n' +
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">\\n' +
      '  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\\n' +
      '    <rdf:Description rdf:about="" ' + xmpAttributes + '>' + xmpProperties + '</rdf:Description>\\n' +
      '  </rdf:RDF>\\n' +
      '</x:xmpmeta>\\n' +
      '<?xpacket end="w"?>';
    const pdfaSubtype = level === 'PDF/A-1b' ? '/GTS_PDFA1' : '/GTS_PDFA';`,
);
const pdfaReturn = `  return output;
}

async function addPageGroupDictionaries(`;
pdfaSource = replaceExactlyOnce(
  pdfaFile,
  pdfaSource,
  pdfaReturn,
  `  const xmpDocument = await PDFDocument.load(output, {
    ignoreEncryption: true,
    throwOnInvalidObject: false,
    updateMetadata: false,
  });
  const metadataRef = xmpDocument.context.register(
    xmpDocument.context.stream(new TextEncoder().encode(xmpPacket), {
      Type: PDFName.of('Metadata'),
      Subtype: PDFName.of('XML'),
    }),
  );
  xmpDocument.catalog.set(PDFName.of('Metadata'), metadataRef);
  output = await xmpDocument.save({
    useObjectStreams: false,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
  return output;
}

async function addPageGroupDictionaries(`,
);
write(pdfaFile, pdfaSource);

const pdfToZipFile = 'src/js/logic/pdf-to-zip-page.ts';
let pdfToZipSource = read(pdfToZipFile);
pdfToZipSource = replaceExactlyOnce(
  pdfToZipFile,
  pdfToZipSource,
  '    if (pdfFiles.length > 0) {',
  `    if (pdfFiles.length !== files.length) {
      showAlert('Invalid Files', 'Only PDF files can be added to the ZIP archive.');
    }
    if (pdfFiles.length > 0) {`,
);
write(pdfToZipFile, pdfToZipSource);

const permissionsFile = 'src/js/logic/change-permissions-page.ts';
const permissionsSource = read(permissionsFile);
const restrictedPermissions = `      if (finalOwnerPassword) {
        if (!allowModifying) args.push('--modify=none');
        if (!allowCopying) args.push('--extract=n');
        if (!allowPrinting) args.push('--print=none');
        if (!allowAnnotating) args.push('--annotate=n');
        if (!allowDocumentAssembly) args.push('--assemble=n');
        if (!allowFillingForms) args.push('--form=n');
        if (!allowPageExtraction) args.push('--extract=n');
        if (!allowModifying) args.push('--modify-other=n');
      } else if (finalUserPassword) {`;
const independentPermissions = `      if (finalOwnerPassword) {
        args.push(allowModifying ? '--modify-other=y' : '--modify-other=n');
        args.push(allowAnnotating ? '--annotate=y' : '--annotate=n');
        args.push(allowFillingForms ? '--form=y' : '--form=n');
        args.push(allowDocumentAssembly ? '--assemble=y' : '--assemble=n');
        args.push(allowCopying && allowPageExtraction ? '--extract=y' : '--extract=n');
        args.push(allowPrinting ? '--print=full' : '--print=none');
      } else if (finalUserPassword) {`;
write(permissionsFile, replaceExactlyOnce(
  permissionsFile,
  permissionsSource,
  restrictedPermissions,
  independentPermissions,
));

const bmpFile = 'src/js/logic/pdf-to-bmp-page.ts';
const bmpSource = read(bmpFile);
const browserBmpEncoder = `  const width = canvas.width;
  const height = canvas.height;
  const rowBytes = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowBytes * height;
  const bmp = new ArrayBuffer(54 + pixelBytes);
  const header = new DataView(bmp);
  const pixels = context!.getImageData(0, 0, width, height).data;

  header.setUint8(0, 0x42);
  header.setUint8(1, 0x4d);
  header.setUint32(2, bmp.byteLength, true);
  header.setUint32(10, 54, true);
  header.setUint32(14, 40, true);
  header.setInt32(18, width, true);
  header.setInt32(22, height, true);
  header.setUint16(26, 1, true);
  header.setUint16(28, 24, true);
  header.setUint32(34, pixelBytes, true);

  for (let y = 0; y < height; y++) {
    const sourceRow = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const source = (sourceRow * width + x) * 4;
      const destination = 54 + y * rowBytes + x * 3;
      const alpha = pixels[source + 3] / 255;
      header.setUint8(destination, Math.round(pixels[source + 2] * alpha + 255 * (1 - alpha)));
      header.setUint8(destination + 1, Math.round(pixels[source + 1] * alpha + 255 * (1 - alpha)));
      header.setUint8(destination + 2, Math.round(pixels[source] * alpha + 255 * (1 - alpha)));
    }
  }

  const blob = new Blob([bmp], { type: 'image/bmp' });`;
write(bmpFile, replaceExactlyOnce(
  bmpFile,
  bmpSource,
  `  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/bmp')
  );`,
  browserBmpEncoder,
));

const alternateMergePageFile = 'src/js/logic/alternate-merge-page.ts';
let alternateMergePage = read(alternateMergePageFile);
alternateMergePage = replaceExactlyOnce(
  alternateMergePageFile,
  alternateMergePage,
  `import { interleavePdfs } from '../utils/alternate-merge.js';`,
  `import { interleavePdfs } from '../utils/alternate-merge.js';
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib';`,
);
alternateMergePage = replaceExactlyOnce(
  alternateMergePageFile,
  alternateMergePage,
  `    interface InterleaveFile {
      name: string;
      data: ArrayBuffer;
    }

    const filesToMerge: InterleaveFile[] = [];
    for (const name of sortedFileNames) {
      const bytes = pageState.pdfBytes.get(name);
      if (bytes) {
        filesToMerge.push({ name, data: bytes });
      }
    }`,
  `    interface InterleaveFile {
      name: string;
      data: ArrayBuffer;
      pageCount: number;
      pageLabels: string[] | null;
    }

    const filesToMerge: InterleaveFile[] = [];
    for (const name of sortedFileNames) {
      const bytes = pageState.pdfBytes.get(name);
      const pdf = pageState.pdfDocs.get(name);
      if (bytes && pdf) {
        filesToMerge.push({
          name,
          data: bytes,
          pageCount: pdf.numPages,
          pageLabels: await pdf.getPageLabels(),
        });
      }
    }`,
);
alternateMergePage = replaceExactlyOnce(
  alternateMergePageFile,
  alternateMergePage,
  `    const mergedBytes = await interleavePdfs(filesToMerge, {
      retainPageLabels: retainCheckbox?.checked ?? false,
    });
    hideLoader();
    const blob = new Blob([new Uint8Array(mergedBytes)], {
      type: 'application/pdf',
    });`,
  `    const retainPageLabels = retainCheckbox?.checked ?? false;
    const mergedBytes = await interleavePdfs(filesToMerge, {
      retainPageLabels,
    });
    let outputBytes = mergedBytes;
    if (retainPageLabels) {
      const outputLabels: string[] = [];
      const maxPages = Math.max(...filesToMerge.map((file) => file.pageCount));
      for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
        for (const file of filesToMerge) {
          if (pageIndex >= file.pageCount) continue;
          outputLabels.push(file.pageLabels?.[pageIndex] ?? String(pageIndex + 1));
        }
      }

      const mergedDocument = await PDFDocument.load(mergedBytes, {
        updateMetadata: false,
      });
      const pageLabelNums: (number | Record<string, PDFHexString>)[] = [];
      outputLabels.forEach((label, pageIndex) => {
        pageLabelNums.push(pageIndex, { P: PDFHexString.fromText(label) });
      });
      mergedDocument.catalog.set(
        PDFName.of('PageLabels'),
        mergedDocument.context.obj({ Nums: pageLabelNums }),
      );
      outputBytes = await mergedDocument.save();
    }
    hideLoader();
    const blob = new Blob([new Uint8Array(outputBytes)], {
      type: 'application/pdf',
    });`,
);
write(alternateMergePageFile, alternateMergePage);

const excelPageFile = 'src/js/logic/excel-to-pdf-page.ts';
let excelPage = read(excelPageFile);
excelPage = replaceExactlyOnce(
  excelPageFile,
  excelPage,
  `import { trText, onPageReady } from '../i18n/i18n.js';

onPageReady(() => {`,
  `import { trText, onPageReady } from '../i18n/i18n.js';
import * as XLSX from 'xlsx';

// Excel exports CSV as UTF-16 or, in pt-BR, Windows-1252; null means the file is not text.
function decodeCsv(input: Uint8Array): string | null {
  if (input[0] === 0xff && input[1] === 0xfe) return new TextDecoder('utf-16le').decode(input);
  if (input[0] === 0xfe && input[1] === 0xff) return new TextDecoder('utf-16be').decode(input);
  if (input.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    return new TextDecoder('windows-1252').decode(input);
  }
}

async function normalizeXlsxForLibreOffice(file: File): Promise<File> {
  const isCsv = file.name.toLowerCase().endsWith('.csv');
  if (!isCsv && !file.name.toLowerCase().endsWith('.xlsx')) return file;

  const input = new Uint8Array(await file.arrayBuffer());
  // Leave broken files untouched: SheetJS would read them as text and hide the problem.
  const csvText = isCsv ? decodeCsv(input) : null;
  if (isCsv ? csvText === null : input[0] !== 0x50 || input[1] !== 0x4b) return file;

  // cellStyles keeps the column widths; without them LibreOffice clips long cell text.
  // LibreOffice never finishes importing a raw CSV here, so it goes through a workbook too.
  const workbook = isCsv
    ? XLSX.read(csvText as string, { type: 'string', raw: true })
    : XLSX.read(input, { type: 'array', cellStyles: true });
  if (isCsv) {
    for (const sheet of Object.values(workbook.Sheets)) {
      const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false });
      const widths: number[] = [];
      for (const row of rows) {
        row.forEach((cell, column) => {
          widths[column] = Math.min(80, Math.max(widths[column] || 10, String(cell).length + 4));
        });
      }
      sheet['!cols'] = Array.from(widths, (wch) => ({ wch: wch || 10 }));
    }
  }
  // shortcut: BIFF8 stops at 256 columns / 65536 rows; bigger sheets go through ODS and lose widths.
  const fitsXls = Object.values(workbook.Sheets).every((sheet) => {
    const end = XLSX.utils.decode_range(sheet['!ref'] || 'A1').e;
    return end.c < 256 && end.r < 65536;
  });
  const bookType = fitsXls ? 'biff8' : 'ods';
  const bytes = XLSX.write(workbook, { bookType, type: 'array', bookSST: true });
  const extension = fitsXls ? '.xls' : '.ods';
  return new File([bytes], file.name.replace(/\\.(xlsx|csv)$/i, extension), {
    type: fitsXls ? 'application/vnd.ms-excel' : 'application/vnd.oasis.opendocument.spreadsheet',
  });
}

onPageReady(() => {`,
);
excelPage = replaceExactlyOnce(
  excelPageFile,
  excelPage,
  `        const pdfBlob = await converter.convertToPdf(originalFile);`,
  `        const conversionFile = await normalizeXlsxForLibreOffice(originalFile);
        const pdfBlob = await converter.convertToPdf(conversionFile);`,
);
excelPage = replaceExactlyOnce(
  excelPageFile,
  excelPage,
  `          const pdfBlob = await converter.convertToPdf(file);`,
  `          const conversionFile = await normalizeXlsxForLibreOffice(file);
          const pdfBlob = await converter.convertToPdf(conversionFile);`,
);
write(excelPageFile, excelPage);

const attachmentWorkerFile = 'public/workers/extract-attachments.worker.js';
let attachmentWorker = read(attachmentWorkerFile);
// A file that cannot be read must not be reported as "no attachments".
attachmentWorker = replaceExactlyOnce(
  attachmentWorkerFile,
  attachmentWorker,
  '    const totalFiles = fileBuffers.length;',
  '    const totalFiles = fileBuffers.length;\n    let failedFiles = 0;',
);
attachmentWorker = replaceExactlyOnce(
  attachmentWorkerFile,
  attachmentWorker,
  'console.warn(`Failed to load PDF: ${fileName}`, error);',
  'console.warn(`Failed to load PDF: ${fileName}`, error);\n        failedFiles += 1;',
);
attachmentWorker = replaceExactlyOnce(
  attachmentWorkerFile,
  attachmentWorker,
  '    if (allAttachments.length === 0) {',
  `    if (failedFiles === totalFiles) {
      self.postMessage({ status: 'error', message: 'Failed to load PDF file.' });
      return;
    }

    if (allAttachments.length === 0) {`,
);
write(attachmentWorkerFile, attachmentWorker);

const attachmentPageFile = 'src/js/logic/extract-attachments-page.ts';
// The worker reports errors in English.
write(attachmentPageFile, replaceExactlyOnce(
  attachmentPageFile,
  read(attachmentPageFile),
  'showStatus(`Error: ${errorMessage}`, \'error\');',
  "showStatus(trText('Error: {{error}}', { error: trText(errorMessage) }), 'error');",
));

const splitHelpersFile = 'src/js/utils/split-pdf-helpers.ts';
// Page 1 always starts the first file; without it the first bookmark split point was swallowed.
write(splitHelpersFile, replaceExactlyOnce(
  splitHelpersFile,
  read(splitHelpersFile),
  'const sorted = [...splitPages].sort((a, b) => a - b);',
  'const sorted = [...new Set([0, ...splitPages])].sort((a, b) => a - b);',
));

const editAttachmentsFile = 'src/js/logic/edit-attachments-page.ts';
// An unreadable file rejected here with no message at all.
write(editAttachmentsFile, replaceExactlyOnce(
  editAttachmentsFile,
  read(editAttachmentsFile),
  `      const result = await loadPdfWithPasswordPrompt(file);
      if (!result) return;`,
  `      const result = await loadPdfWithPasswordPrompt(file).catch((): null => {
        showAlert('Error', 'Failed to load PDF file.');
        return null;
      });
      if (!result) return;`,
));

console.log(`Patched BentoPDF ${process.env.BENTOPDF_SHA || 'pinned source'} with Virki chrome, PDF metadata handling, PDF/A color conversion, and BMP output.`);

write('src/js/utils/virki-input-check.ts', fs.readFileSync(path.join(patchRoot, 'virki-input-check.ts'), 'utf8'));

for (const [file, anchor, check] of [
  [
    'src/js/utils/libreoffice-loader.ts',
    '      const uint8Array = new Uint8Array(arrayBuffer);',
    '      assertDocumentBytes(file.name, uint8Array);',
  ],
  [
    'src/js/utils/csv-to-pdf.ts',
    '  const { onProgress } = options || {};',
    '  assertDocumentBytes(file.name, new Uint8Array(await file.arrayBuffer()));',
  ],
  [
    'src/js/utils/xml-to-pdf.ts',
    "  onProgress?.(30, trText('Parsing XML structure...'));",
    `  const wellFormed = XMLValidator.validate(xmlText, { allowBooleanAttributes: true });
  if (wellFormed !== true) throw new Error('Invalid XML: ' + toSafeText(wellFormed.err.msg));`,
  ],
]) {
  let source = replaceExactlyOnce(file, read(file), anchor, `${anchor}\n${check}`);
  if (file.endsWith('xml-to-pdf.ts')) {
    source = replaceExactlyOnce(
      file,
      source,
      "import { XMLParser } from 'fast-xml-parser';",
      "import { XMLParser, XMLValidator } from 'fast-xml-parser';",
    );
  } else {
    source = `import { assertDocumentBytes } from './virki-input-check.js';\n${source}`;
  }
  write(file, source);
}
