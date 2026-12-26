import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));
const sourceRoot = process.env.BENTO_PDF_SOURCE_ROOT;

test('BentoPDF patch applies PDF/A XMP generation to the upstream source', () => {
  assert.ok(sourceRoot, 'BENTO_PDF_SOURCE_ROOT must point to the extracted BentoPDF source');

  const result = spawnSync(process.execPath, [patch, sourceRoot, path.dirname(patch)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const ghostscript = readFileSync(path.join(sourceRoot, 'src/js/utils/ghostscript-loader.ts'), 'utf8');
  assert.ok(
    ghostscript.includes("let xmpPacket = '';"),
    'the PDF/A XMP packet must remain in scope through Ghostscript post-processing',
  );
  assert.ok(
    ghostscript.includes('xmpDocument.context.stream(new TextEncoder().encode(xmpPacket)'),
    'the PDF/A output must attach the UTF-8 encoded XMP packet as a metadata stream',
  );
  assert.ok(
    ghostscript.includes("xmpDocument.catalog.set(PDFName.of('Metadata'), metadataRef)"),
    'the PDF/A catalog must reference the generated metadata stream',
  );
  assert.ok(
    ghostscript.includes("'<pdfaid:part>' + pdfaMap[level] + '</pdfaid:part>'"),
    'the PDF/A part must be written as an XMP element',
  );
  assert.ok(
    ghostscript.includes("'<pdfaid:conformance>B</pdfaid:conformance>'"),
    'the PDF/A conformance must be written as an XMP element',
  );

  const pdfToZip = readFileSync(path.join(sourceRoot, 'src/js/logic/pdf-to-zip-page.ts'), 'utf8');
  assert.ok(
    pdfToZip.includes("showAlert('Invalid Files', 'Only PDF files can be added to the ZIP archive.')"),
    'the PDF ZIP tool must explain when the user selects a non-PDF file',
  );

  const alternateMerge = readFileSync(path.join(sourceRoot, 'src/js/logic/alternate-merge-page.ts'), 'utf8');
  assert.ok(
    alternateMerge.includes('PDFHexString.fromText(label)'),
    'retained page labels must use PDF strings in the PageLabels number tree',
  );

  const excelToPdf = readFileSync(path.join(sourceRoot, 'src/js/logic/excel-to-pdf-page.ts'), 'utf8');
  assert.ok(
    excelToPdf.includes('cellStyles: true')
      && excelToPdf.includes("fitsXls ? 'biff8' : 'ods'")
      && excelToPdf.includes('normalizeXlsxForLibreOffice(originalFile)')
      && excelToPdf.includes('normalizeXlsxForLibreOffice(file)'),
    'Excel to PDF must normalize XLSX inputs for the browser LibreOffice converter',
  );

  const attachmentWorker = readFileSync(path.join(sourceRoot, 'public/workers/extract-attachments.worker.js'), 'utf8');
  assert.ok(
    attachmentWorker.includes('failedFiles === totalFiles') && attachmentWorker.includes('failedFiles += 1'),
    'extracting attachments from unreadable files must report a load failure, not "no attachments"',
  );

  const splitHelpers = readFileSync(path.join(sourceRoot, 'src/js/utils/split-pdf-helpers.ts'), 'utf8');
  assert.ok(
    splitHelpers.includes('new Set([0, ...splitPages])'),
    'splitting by bookmarks must start a new file at every bookmarked page',
  );

  const editAttachments = readFileSync(path.join(sourceRoot, 'src/js/logic/edit-attachments-page.ts'), 'utf8');
  assert.ok(
    editAttachments.includes('loadPdfWithPasswordPrompt(file).catch('),
    'Edit Attachments must explain an unreadable file',
  );
});
