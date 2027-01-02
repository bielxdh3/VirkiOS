import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'parse5';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));
const sourceRoot = process.env.BENTO_PDF_SOURCE_ROOT;

test('BentoPDF patch applies cleanly to the upstream source', () => {
  assert.ok(sourceRoot, 'BENTO_PDF_SOURCE_ROOT must point to the extracted BentoPDF source');

  const result = spawnSync(process.execPath, [patch, sourceRoot, path.dirname(patch)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const ghostscript = readFileSync(path.join(sourceRoot, 'src/js/utils/ghostscript-loader.ts'), 'utf8');
  assert.ok(
    ghostscript.includes("'-sColorConversionStrategy=RGB',") && !ghostscript.includes('xmpPacket'),
    'PDF/A must convert to RGB and keep the XMP packet Ghostscript writes',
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
    excelToPdf.includes("fitsXls ? 'biff8' : 'ods'")
      && excelToPdf.includes('normalizeCsvForLibreOffice(originalFile)')
      && excelToPdf.includes('normalizeCsvForLibreOffice(file)'),
    'Excel to PDF must send CSV files through a workbook',
  );

  const libreOfficeLoader = readFileSync(path.join(sourceRoot, 'src/js/utils/libreoffice-loader.ts'), 'utf8');
  assert.ok(
    libreOfficeLoader.includes('browserWorkerJs: `${this.basePath}browser.worker.global.js`'),
    'Excel conversions must run through the BentoPDF-patched LibreOffice worker',
  );
  assert.ok(
    libreOfficeLoader.includes('const ENGINE_TIMEOUT_MS = 2 * 60 * 1000;')
      && libreOfficeLoader.includes("console.warn('[LibreOffice] Engine stopped responding, retrying once');")
      && libreOfficeLoader.includes('this.queue = conversion.catch(() => {});')
      && libreOfficeLoader.includes('if (worker instanceof Worker) worker.terminate();')
      && libreOfficeLoader.includes('withTimeout(conversion, timeoutMs)'),
    'LibreOffice must terminate and recreate a worker that hangs during document loading, then retry once',
  );
  assert.ok(
    libreOfficeLoader.includes("import { convertLegacyOfficeToPdf } from './virki-legacy-office.js';")
      && libreOfficeLoader.includes('const legacyPdf = await convertLegacyOfficeToPdf(file.name, uint8Array);')
      && libreOfficeLoader.includes('if (legacyPdf) return legacyPdf;'),
    'WPD, WPS, PUB and VSD must use the bundled legacy converters before LibreOffice',
  );
  const legacyOffice = readFileSync(path.join(sourceRoot, 'src/js/utils/virki-legacy-office.ts'), 'utf8');
  assert.ok(
    legacyOffice.includes("const { parseOle2 } = await import('@christophervr/ole2/ole2-parser-read');")
      && legacyOffice.includes("const { PubDocument } = await import('@christophervr/ole2/pub-document');")
      && legacyOffice.includes("const { VsdDocument } = await import('@christophervr/ole2/vsd-document');")
      && legacyOffice.includes('libreoffice-wasm/libwpd.wasm')
      && legacyOffice.includes('libreoffice-wasm/libwpd.mjs')
      && legacyOffice.includes("WINDOWS_1252_HIGH"),
    'the legacy Office converter must route WPD to libwpd, WPS to the Works parser and PUB/VSD to ole2',
  );
  const legacyOfficeWarning = {
    en: "Only text is kept. Drawings, images, and layout are lost. Some characters may appear as '?'.",
    pt: "Somente o texto é mantido. Desenhos, imagens e o layout são perdidos. Alguns caracteres podem aparecer como '?'.",
  };
  for (const tool of ['wpd-to-pdf', 'wps-to-pdf', 'pub-to-pdf', 'vsd-to-pdf']) {
    const page = readFileSync(path.join(sourceRoot, `src/pages/${tool}.html`), 'utf8');
    const warningIndex = page.indexOf('id="virki-legacy-office-warning"');
    const dropZoneIndex = page.indexOf('id="drop-zone"');
    const convertButtonIndex = page.indexOf('id="process-btn"');
    assert.ok(
      warningIndex >= 0
        && warningIndex < dropZoneIndex
        && dropZoneIndex < convertButtonIndex
        && page.includes(`data-vk-en="${legacyOfficeWarning.en}"`)
        && page.includes(`data-vk-pt="${legacyOfficeWarning.pt}"`),
      `${tool} must show the localized text-only conversion warning before file selection and conversion`,
    );
  }
  assert.ok(
    existsSync(path.join(sourceRoot, 'public/libreoffice-wasm/libwpd.mjs'))
      && existsSync(path.join(sourceRoot, 'public/libreoffice-wasm/libwpd.wasm'))
      && existsSync(path.join(sourceRoot, 'public/legacy-office-licenses/libwpd/THIRD_PARTY_NOTICES.md'))
      && existsSync(path.join(sourceRoot, 'public/legacy-office-licenses/libwpd/licenses/LICENSE.MPL-2.0.txt'))
      && existsSync(path.join(sourceRoot, 'public/legacy-office-licenses/ole2/LICENSE.txt')),
    'the libwpd WASM parser and its third-party licenses must be shipped with the build',
  );

  const pagesToPdf = readFileSync(path.join(sourceRoot, 'src/js/logic/pages-to-pdf-page.ts'), 'utf8');
  assert.ok(
    pagesToPdf.includes("archive.file('QuickLook/Preview.pdf')")
      && pagesToPdf.includes('convertPagesFile(converter, file)'),
    'Pages conversion must use the package preview PDF when LibreOffice cannot import the iWork archive',
  );

  const inputCheck = readFileSync(path.join(sourceRoot, 'src/js/utils/virki-input-check.ts'), 'utf8');
  assert.ok(
    inputCheck.includes("'odg', 'pages'")
      && inputCheck.includes('0xff, 0x57, 0x50, 0x43')
      && inputCheck.includes("['wps', 'pub']")
      && inputCheck.includes("extension === 'vsd'"),
    'proprietary document converters must reject text files that only have a supported extension',
  );

  const libreOfficeWorker = readFileSync(path.join(sourceRoot, 'public/libreoffice-wasm/browser.worker.global.js'), 'utf8');
  assert.ok(
    libreOfficeWorker.includes('t?.toLowerCase()==="xlsx"?d=c.documentLoadWithOptions(i,"FilterName=Calc MS Excel 2007 XML")')
      && libreOfficeWorker.includes('t?.toLowerCase()==="odg"?d=c.documentLoadWithOptions(i,"FilterName=draw8")')
      && !libreOfficeWorker.includes('t?.toLowerCase()==="wpd"?d=c.documentLoadWithOptions')
      && !libreOfficeWorker.includes('t?.toLowerCase()==="wps"?d=c.documentLoadWithOptions')
      && !libreOfficeWorker.includes('t?.toLowerCase()==="pub"?d=c.documentLoadWithOptions')
      && !libreOfficeWorker.includes('t?.toLowerCase()==="vsd"?d=c.documentLoadWithOptions'),
    'LibreOffice must leave legacy WordPerfect, Works, Publisher, and Visio loading to its extension detection',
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

  const pdfLayers = readFileSync(path.join(sourceRoot, 'src/js/logic/pdf-layers-page.ts'), 'utf8');
  assert.ok(
    pdfLayers.includes('loadPdfWithPasswordPrompt(file).catch(')
      && pdfLayers.includes("showAlert(\n            'Error',"),
    'PDF Layers must explain an unreadable PDF instead of leaving its load button hidden',
  );

  const ocrPdf = readFileSync(path.join(sourceRoot, 'src/js/logic/ocr-pdf-page.ts'), 'utf8');
  assert.ok(
    ocrPdf.includes('loadPdfWithPasswordPrompt(file).catch(')
      && ocrPdf.includes("showAlert('Error', 'Failed to load PDF file. It may be corrupt or password-protected.')"),
    'OCR PDF must explain an unreadable input instead of silently leaving its options hidden',
  );

  const addStamps = readFileSync(path.join(sourceRoot, 'src/js/logic/add-stamps.ts'), 'utf8');
  const addStampsListener = addStamps.indexOf("eventBus._on('annotationeditoruimanager'");
  const addStampsInitialized = addStamps.indexOf('await app.initializedPromise');
  const addStampsObserver = addStamps.indexOf('new MutationObserver(() => {');
  assert.ok(
    addStamps.includes("doc.getElementById('editorStamp') as HTMLButtonElement | null;")
      && !addStamps.includes("'editorStampButton'")
      && addStamps.includes('const revealStampControl = (element: HTMLElement | null) => {')
      && addStamps.includes("if (element.classList.contains('hidden'))")
      && addStamps.includes("if (element.hasAttribute('hidden'))")
      && addStamps.includes("if (element.style.display === 'none')")
      && !addStamps.includes("stampBtn.classList.remove('hidden');")
      && !addStamps.includes("stampBtn.removeAttribute('hidden');")
      && !addStamps.includes("stampBtn.style.removeProperty('display');")
      && !addStamps.includes("modeButtons?.classList.remove('hidden');")
      && !addStamps.includes("modeButtons?.style.removeProperty('display');")
      && addStamps.includes('if (!stampBtn || stampBtn.disabled) return false;')
      && !addStamps.includes('stampBtn.disabled = false;')
      && addStamps.includes('setTimeout(activateStampTool, 0);')
      && addStamps.includes("const stampToolbar = doc.getElementById('editorModeButtons');")
      && !addStamps.includes('?? doc.documentElement')
      && addStampsObserver > addStampsInitialized
      && /new MutationObserver\(\(\) => \{\s+exposeStampTool\(\);\s+activateStampTool\(\);/.test(addStamps)
      && addStamps.includes('stampObserver?.observe(stampToolbar, {')
      && addStamps.includes("attributeFilter: ['class', 'disabled', 'hidden', 'style'],"),
    'Add Stamps must observe only its initialized toolbar and write DOM only when a control changes, so its observer cannot feed itself',
  );
  assert.ok(
    addStampsListener >= 0
      && addStampsListener < addStampsInitialized
      && addStamps.lastIndexOf('activateStampTool();') > addStampsInitialized,
    'Add Stamps must subscribe before viewer initialization and activate after it',
  );
  assert.ok(
    addStamps.includes('activateStampTool();')
      && !addStamps.includes('pdfViewer?.pagesPromise'),
    'Add Stamps must select the real PDF.js stamp control without awaiting a stuck page promise',
  );
  assert.ok(
    addStamps.includes('.PdfjsAnnotationExtension_painter_wrapper, .CustomToolbar,')
      && addStamps.includes('style.id = \'add-stamps-extension-disabled\';'),
    'Add Stamps must hide the annotation extension overlay and toolbar so the built-in stamp editor receives pointer events',
  );
  assert.ok(
    addStamps.includes('annotationStorage?.getAll?.()')
      && addStamps.includes("typeof (value as { serialize?: unknown }).serialize === 'function'")
      && addStamps.includes('annotationStorage?.remove?.(key)')
      && addStamps.includes('annotationStorage?.setValue?.(key, value)')
      && addStamps.includes('pdfDocument.saveDocument()')
      && addStamps.includes("-stamped.pdf"),
    'Add Stamps must export built-in PDF.js editor stamps through saveDocument after stripping annotation-extension placeholders',
  );
  assert.ok(
    addStamps.includes("import { showAlert } from '../ui.js';")
      && addStamps.includes('function showInvalidPdfAlert()')
      && addStamps.includes("document.addEventListener('change', (event: Event) =>")
      && addStamps.includes("input.id !== 'pdfFile'")
      && addStamps.includes('event.stopImmediatePropagation();')
      && addStamps.includes("saveStampedBtn.classList.add('flex');")
      && addStamps.includes("showAlert('Invalid File', 'Please upload a valid PDF file.');"),
    'Add Stamps must report non-PDF input before the upstream picker handler drops it',
  );
  const addStampsPage = readFileSync(path.join(sourceRoot, 'src/pages/add-stamps.html'), 'utf8');
  const saveStampedButton = addStampsPage.match(/<button\s+id="save-stamped-btn"[^>]*>/)?.[0] ?? '';
  const alertModalIndex = addStampsPage.indexOf('id="alert-modal"');
  const addStampsModuleIndex = addStampsPage.indexOf('src="/src/js/logic/add-stamps.ts"');
  assert.ok(
    alertModalIndex >= 0
      && addStampsPage.includes('data-vk-add-stamps-alert="true"')
      && addStampsPage.includes('role="alertdialog"')
      && addStampsModuleIndex > alertModalIndex,
    'Add Stamps must include its accessible alert modal before its tool module initializes',
  );
  assert.ok(
    /class="[^"]*\bhidden\b/.test(saveStampedButton)
      && !/class="[^"]*\bflex\b/.test(saveStampedButton),
    'Add Stamps save must stay hidden until a valid PDF is ready',
  );
  const virkiChrome = readFileSync(path.join(sourceRoot, 'public/virki-chrome.js'), 'utf8');
  assert.ok(
    virkiChrome.includes("document.addEventListener('change', (event) =>")
      && virkiChrome.includes("route.endsWith('/add-stamps')")
      && virkiChrome.includes("input.id !== 'pdfFile'")
      && virkiChrome.includes('event.stopImmediatePropagation();')
      && virkiChrome.includes("'Please upload a valid PDF file.'"),
    'the early shared script must report invalid Add Stamps files before the async tool module loads',
  );
  const addStampsCss = readFileSync(path.join(sourceRoot, 'src/css/styles.css'), 'utf8');
  assert.ok(
    addStampsCss.includes('#alert-modal[data-vk-add-stamps-alert].hidden {')
      && addStampsCss.includes('#save-stamped-btn.hidden {')
      && addStampsCss.includes('display: none !important;'),
    'Add Stamps alert and save controls must obey their hidden state despite conflicting display utilities',
  );

  const annotationViewer = readFileSync(path.join(sourceRoot, 'public/pdfjs-annotation-viewer/web/viewer.html'), 'utf8');
  const annotationViewerInlineScripts = [];
  const visitHtmlNode = (node) => {
    if (node.tagName === 'script' && !(node.attrs ?? []).some((attribute) => attribute.name === 'src')) {
      annotationViewerInlineScripts.push((node.childNodes ?? []).map((child) => child.value ?? '').join(''));
    }
    for (const child of node.childNodes ?? []) visitHtmlNode(child);
  };
  visitHtmlNode(parse(annotationViewer));
  assert.equal(annotationViewerInlineScripts.length, 1, 'the annotation viewer must have one inline bootstrap script');
  const annotationViewerHash = `sha256-${createHash('sha256').update(annotationViewerInlineScripts[0], 'utf8').digest('base64')}`;
  assert.equal(
    annotationViewerHash,
    'sha256-Jim9P2dhhTCvyOxzr9DcPNayxTW9ZYr1t4ngKQVh1LI=',
    'the annotation viewer bootstrap changed; review its CSP hash before updating it',
  );
  const securityHeadersGenerator = readFileSync(path.join(sourceRoot, 'scripts/generate-security-headers.mjs'), 'utf8');
  const scriptSrcTemplate = securityHeadersGenerator.match(/`script-src[^`]*`/)?.[0] ?? '';
  assert.ok(
    scriptSrcTemplate.includes(`'${annotationViewerHash}'`)
      && !scriptSrcTemplate.includes("'unsafe-inline'"),
    'BentoPDF CSP must allow only the exact annotation viewer bootstrap hash, not all inline scripts',
  );
  assert.ok(
    securityHeadersGenerator.includes('VITE_EMBEDPDF_FONTS_URL')
      && securityHeadersGenerator.includes('embedPdfFontOrigin'),
    'BentoPDF CSP must allow the configured editor font fallback origin',
  );

  const viewerCss = readFileSync(path.join(sourceRoot, 'public/pdfjs-viewer/viewer.css'), 'utf8');
  assert.match(
    viewerCss,
    /\.signatureDialog\s*\{[^}]*box-sizing:\s*border-box;[^}]*max-height:\s*calc\(100vh\s*-\s*32px\);[^}]*overflow-y:\s*auto;/s,
    'the signature dialog must scroll within the viewer viewport so its save button stays reachable',
  );
  const signatureDialogStart = viewerCss.lastIndexOf('#addSignatureDialog[open] {');
  const signatureContainerStart = viewerCss.lastIndexOf('#addSignatureDialog[open] #addSignatureContainer {');
  const signatureActionStart = viewerCss.lastIndexOf('#addSignatureDialog[open] #addSignatureActionContainer > .dialogButtonsGroup {');
  const signatureButtonStart = viewerCss.lastIndexOf('#addSignatureDialog[open] #addSignatureAddButton {');
  const signatureDialog = viewerCss.slice(signatureDialogStart, signatureContainerStart);
  const signatureContainer = viewerCss.slice(signatureContainerStart, signatureActionStart);
  assert.ok(
    signatureDialog.includes('position: fixed;')
      && signatureDialog.includes('height: calc(100vh - 32px);')
      && signatureDialog.includes('display: flex;')
      && signatureDialog.includes('overflow: hidden;')
      && signatureContainer.includes('min-height: 0;')
      && signatureContainer.includes('overflow-y: auto;'),
    'the signature form must scroll independently while its save button stays in the viewport',
  );
  assert.match(
    viewerCss,
    /#addSignatureDialog\[open\]\s+#addSignatureActionContainer\s*>\s*\.dialogButtonsGroup\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*0;[^}]*align-self:\s*stretch;/s,
    'the complete signature action group must stick at the bottom of the scrollable dialog',
  );

  const libreOfficeMain = readFileSync(path.join(sourceRoot, 'public/libreoffice-wasm/soffice.js'), 'utf8');
  assert.ok(
    libreOfficeMain.includes('var pthreadPoolSize=8;')
      && libreOfficeMain.includes('__emscripten_thread_init(tb,1,1,0,2097152,false);')
      && !libreOfficeMain.includes('var pthreadPoolSize=4;')
      && !libreOfficeMain.includes('__emscripten_thread_init(tb,!ENVIRONMENT_IS_WORKER,1,!ENVIRONMENT_IS_WEB,2097152,false);'),
    'LibreOffice WASM must keep enough workers and allow main-thread file servicing during synchronous imports',
  );

  const digitalSignPage = readFileSync(path.join(sourceRoot, 'src/js/logic/digital-sign-pdf-page.ts'), 'utf8');
  const handleCertFile = digitalSignPage.slice(
    digitalSignPage.indexOf('async function handleCertFile('),
    digitalSignPage.indexOf('\nfunction updateCertDisplay'),
  );
  assert.ok(
    handleCertFile.includes('state.certData = null;\n\n  updateCertDisplay();\n  hideSignatureOptions();')
      && handleCertFile.includes('updateCertInfo();\n        showSignatureOptions();')
      && !handleCertFile.includes('\n  hideSignatureOptions();\n  updateProcessButton();'),
    'Digital Sign must hide options before certificate parsing and keep them visible after a valid PEM is loaded',
  );

  const digitalSign = readFileSync(path.join(sourceRoot, 'src/js/logic/digital-sign-pdf.ts'), 'utf8');
  assert.ok(
    digitalSign.includes("let imageType = vs.imageType === 'jpeg' ? 'jpg' : vs.imageType;")
      && digitalSign.includes("if (imageType === 'webp') {")
      && digitalSign.includes("new Blob([imageData], { type: 'image/webp' })")
      && digitalSign.includes("imageData = await pngBlob.arrayBuffer();")
      && digitalSign.includes("imgType: imageType,"),
    'Digital Sign must normalize JPEG and convert WebP images to a format accepted by the signing library',
  );

  const bookmark = readFileSync(path.join(sourceRoot, 'src/js/logic/bookmark-pdf.ts'), 'utf8');
  assert.ok(
    bookmark.includes('loadPdfWithPasswordPrompt(file).catch(')
      && bookmark.includes("void showAlertModal(\n      trText('Error'),"),
    'Bookmarks must explain an unreadable PDF instead of leaving the editor hidden',
  );

  const tableOfContents = readFileSync(path.join(sourceRoot, 'src/js/logic/table-of-contents.ts'), 'utf8');
  assert.ok(
    tableOfContents.includes('loadPdfWithPasswordPrompt(file).catch(')
      && tableOfContents.includes('tools:tableOfContents.errorReadingFileWithMessage'),
    'Table of Contents must show the file-read error without enabling generation',
  );

  const editPdfPage = readFileSync(path.join(sourceRoot, 'src/js/logic/edit-pdf-page.ts'), 'utf8');
  assert.ok(
    editPdfPage.includes("typeof data === 'string' ? data : data?.id || ''")
      && editPdfPage.includes("if (!docId) return;\n        redactionTracker?.forget(docId);"),
    'the PDF Editor must remove file entries when the document manager closes a document by id',
  );

  const editPdfTextCss = readFileSync(path.join(sourceRoot, 'src/css/edit-pdf-text.css'), 'utf8');
  assert.match(
    editPdfTextCss,
    /#text-editor-app\s*\{[^}]*\bz-index:\s*70\s*;/s,
    'Edit PDF Text must stay above the Virki header so its toolbar remains clickable',
  );
  assert.match(
    editPdfTextCss,
    /#loader-modal\s*,\s*#alert-modal\s*\{\s*z-index:\s*80\s*;/s,
    'Edit PDF Text loading and error dialogs must stay above its full-screen editor',
  );
});
