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

const legacyOfficeWarning = {
  en: "Only text is kept. Drawings, images, and layout are lost. Some characters may appear as '?'.",
  pt: "Somente o texto é mantido. Desenhos, imagens e o layout são perdidos. Alguns caracteres podem aparecer como '?'.",
};
for (const tool of ['wpd-to-pdf', 'wps-to-pdf', 'pub-to-pdf', 'vsd-to-pdf']) {
  const file = `src/pages/${tool}.html`;
  const page = read(file);
  const dropZone = '        <div\n          id="drop-zone"';
  const warning = `        <p
          id="virki-legacy-office-warning"
          class="text-amber-300 text-sm mb-4"
          role="note"
          data-vk-en="${legacyOfficeWarning.en}"
          data-vk-pt="${legacyOfficeWarning.pt}"
        >
          ${legacyOfficeWarning.en}
        </p>
`;
  write(file, replaceExactlyOnce(file, page, dropZone, `${warning}${dropZone}`));
}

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

// Edit PDF Text is a full-screen editor; keep its toolbar above the Virki header while
// leaving the loading and error dialogs above the editor.
const editPdfTextCssFile = 'src/css/edit-pdf-text.css';
let editPdfTextCss = replaceExactlyOnce(
  editPdfTextCssFile,
  read(editPdfTextCssFile),
  '  position: fixed;\n  inset: 0;\n  z-index: 40;',
  '  position: fixed;\n  inset: 0;\n  z-index: 70;',
);
editPdfTextCss = replaceExactlyOnce(
  editPdfTextCssFile,
  editPdfTextCss,
  '#text-editor-app[hidden] {',
  '#loader-modal,\n#alert-modal {\n  z-index: 80;\n}\n\n#text-editor-app[hidden] {',
);
write(editPdfTextCssFile, editPdfTextCss);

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

const pdfLayersFile = 'src/js/logic/pdf-layers-page.ts';
const pdfLayersSource = read(pdfLayersFile);
write(pdfLayersFile, replaceExactlyOnce(
  pdfLayersFile,
  pdfLayersSource,
  `        const result = await loadPdfWithPasswordPrompt(file);
        if (!result) return;`,
  `        const result = await loadPdfWithPasswordPrompt(file).catch((error: unknown): null => {
          showAlert(
            'Error',
            error instanceof Error ? error.message : 'Failed to load PDF.',
          );
          return null;
        });
        if (!result) return;`,
));

const ocrPdfFile = 'src/js/logic/ocr-pdf-page.ts';
const ocrPdfSource = read(ocrPdfFile);
write(ocrPdfFile, replaceExactlyOnce(
  ocrPdfFile,
  ocrPdfSource,
  `      const result = await loadPdfWithPasswordPrompt(file);
      if (!result) return;`,
  `      const result = await loadPdfWithPasswordPrompt(file).catch((): null => {
        showAlert('Error', 'Failed to load PDF file. It may be corrupt or password-protected.');
        return null;
      });
      if (!result) return;`,
));

const addStampsPageFile = 'src/pages/add-stamps.html';
let addStampsPage = read(addStampsPageFile);
addStampsPage = replaceExactlyOnce(
  addStampsPageFile,
  addStampsPage,
  'class="hidden btn-gradient w-full mt-6 flex items-center justify-center gap-2"',
  'class="hidden btn-gradient w-full mt-6 items-center justify-center gap-2"',
);
addStampsPage = replaceExactlyOnce(
  addStampsPageFile,
  addStampsPage,
  '    {{> footer }}',
  `    <div
      id="alert-modal"
      data-vk-add-stamps-alert="true"
      class="hidden fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alert-title"
      aria-describedby="alert-message"
    >
      <div class="bg-gray-800 max-w-sm w-full p-6 rounded-lg border border-gray-700 shadow-xl text-center">
        <h3 id="alert-title" class="text-xl font-bold text-white mb-2">Alert</h3>
        <p id="alert-message" class="text-gray-300 mb-6 whitespace-pre-line">This is an alert message.</p>
        <button
          id="alert-ok"
          type="button"
          class="btn bg-indigo-600 text-white font-semibold py-2 px-6 rounded-lg hover:bg-indigo-700"
        >
          OK
        </button>
      </div>
    </div>

    {{> footer }}`,
);
write(addStampsPageFile, addStampsPage);

// Keep the stamp control visible through PDF.js toolbar updates, then select it when ready.
const addStampsFile = 'src/js/logic/add-stamps.ts';
let addStampsSource = replaceExactlyOnce(
  addStampsFile,
  read(addStampsFile),
  `        if (app?.initializedPromise) {
          await app.initializedPromise;
        }

        const eventBus = app?.eventBus;`,
  `        const revealStampControl = (element: HTMLElement | null) => {
          if (!element) return;
          if (element.classList.contains('hidden')) {
            element.classList.remove('hidden');
          }
          if (element.hasAttribute('hidden')) {
            element.removeAttribute('hidden');
          }
          if (element.style.display === 'none') {
            element.style.removeProperty('display');
          }
        };
        const activateStampTool = (): boolean => {
          const stampBtn = doc.getElementById('editorStamp') as HTMLButtonElement | null;
          if (!stampBtn || stampBtn.disabled) return false;
          revealStampControl(stampBtn);
          if (stampBtn.getAttribute('aria-checked') !== 'true') {
            stampBtn.click();
          }
          return true;
        };
        const exposeStampTool = () => {
          revealStampControl(doc.getElementById('editorModeButtons'));
          revealStampControl(doc.getElementById('editorStamp') as HTMLButtonElement | null);
        };

        const eventBus = app?.eventBus;`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `        }

        const root = doc.querySelector(`,
  `        }
        if (!doc.getElementById('add-stamps-extension-disabled')) {
          const style = doc.createElement('style');
          style.id = 'add-stamps-extension-disabled';
          style.textContent =
            '.PdfjsAnnotationExtension_painter_wrapper, .CustomToolbar, .CustomPopbar, .CustomAnnotationMenu, .CustomComment { display: none !important; }';
          doc.head.appendChild(style);
        }
        if (app?.initializedPromise) {
          await app.initializedPromise;
        }
        const stampToolbar = doc.getElementById('editorModeButtons');
        const stampObserver = stampToolbar
          ? new MutationObserver(() => {
              exposeStampTool();
              activateStampTool();
            })
          : null;
        stampObserver?.observe(stampToolbar, {
          attributes: true,
          attributeFilter: ['class', 'disabled', 'hidden', 'style'],
          childList: true,
          subtree: true,
        });
        exposeStampTool();
        activateStampTool();

        const root = doc.querySelector(`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `              const stampBtn = doc.getElementById(
                'editorStampButton'
              ) as HTMLButtonElement | null;
              stampBtn?.click();`,
  `              setTimeout(activateStampTool, 0);`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `      const win = viewerIframe.contentWindow as
        | (Window & {
            pdfjsAnnotationExtensionInstance?: {
              exportPdf?: () => Promise<void>;
            };
          })
        | null;
      const extensionInstance = win?.pdfjsAnnotationExtensionInstance;

      if (
        extensionInstance &&
        typeof extensionInstance.exportPdf === 'function'
      ) {`,
  `      const win = viewerIframe.contentWindow as
        | (Window & {
            PDFViewerApplication?: {
              pdfDocument?: {
                annotationStorage?: {
                  getAll?: () => Record<string, unknown> | null;
                  remove?: (key: string) => void;
                  setValue?: (key: string, value: unknown) => void;
                };
                saveDocument?: () => Promise<Uint8Array | ArrayBuffer>;
              };
            };
            pdfjsAnnotationExtensionInstance?: {
              exportPdf?: () => Promise<void>;
            };
          })
        | null;
      const extensionInstance = win?.pdfjsAnnotationExtensionInstance;
      const pdfDocument = win?.PDFViewerApplication?.pdfDocument;
      const annotationStorage = pdfDocument?.annotationStorage;
      const storedAnnotations = annotationStorage?.getAll?.() ?? {};
      const extensionPlaceholderKeys: string[] = [];
      let builtInAnnotationCount = 0;
      for (const [key, value] of Object.entries(storedAnnotations)) {
        if (!value || typeof value !== 'object') continue;
        if (typeof (value as { serialize?: unknown }).serialize === 'function') {
          builtInAnnotationCount += 1;
          continue;
        }
        if ((value as { deleted?: unknown }).deleted === true) {
          extensionPlaceholderKeys.push(key);
        }
      }

      if (
        builtInAnnotationCount > 0 &&
        pdfDocument &&
        typeof pdfDocument.saveDocument === 'function'
      ) {
        const removedPlaceholders = extensionPlaceholderKeys.map((key) => [
          key,
          storedAnnotations[key],
        ] as const);
        for (const key of extensionPlaceholderKeys) {
          annotationStorage?.remove?.(key);
        }
        const restorePlaceholders = () => {
          for (const [key, value] of removedPlaceholders) {
            annotationStorage?.setValue?.(key, value);
          }
        };
        try {
          const result = pdfDocument.saveDocument();
          if (result && typeof result.then === 'function') {
            result
              .then((bytes) => {
                const blob = new Blob([bytes as BlobPart], {
                  type: 'application/pdf',
                });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = selectedFile
                  ? selectedFile.name.replace(/\\.pdf$/i, '') + '-stamped.pdf'
                  : 'stamped.pdf';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setTimeout(() => resetState(), 500);
              })
              .catch((err: unknown) => {
                restorePlaceholders();
                console.error(
                  'Error while exporting stamped PDF with PDF.js:',
                  err
                );
              });
          } else {
            restorePlaceholders();
          }
        } catch (err) {
          restorePlaceholders();
          console.error('Error while exporting stamped PDF with PDF.js:', err);
        }
        return;
      }

      if (
        extensionInstance &&
        typeof extensionInstance.exportPdf === 'function'
      ) {`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `import { trText } from '../i18n/i18n.js';`,
  `import { trText } from '../i18n/i18n.js';
import { showAlert } from '../ui.js';`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `async function onPdfSelected(file: File) {
  const result = await loadPdfWithPasswordPrompt(file);
  if (!result) return;`,
  `async function onPdfSelected(file: File) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) {
    showInvalidPdfAlert();
    return;
  }
  const result = await loadPdfWithPasswordPrompt(file).catch((): null => {
    showInvalidPdfAlert();
    return null;
  });
  if (!result) return;`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `async function onPdfSelected(file: File) {`,
  `function showInvalidPdfAlert() {
  const saveButton = document.getElementById('save-stamped-btn');
  saveButton?.classList.add('hidden');
  saveButton?.classList.remove('flex');
  showAlert('Invalid File', 'Please upload a valid PDF file.');
}

async function onPdfSelected(file: File) {`,
);
addStampsSource = replaceExactlyOnce(
  addStampsFile,
  addStampsSource,
  `  if (saveStampedBtn) saveStampedBtn.classList.remove('hidden');`,
  `  if (saveStampedBtn) {
    saveStampedBtn.classList.remove('hidden');
    saveStampedBtn.classList.add('flex');
  }`,
);
addStampsSource += `

document.addEventListener('change', (event: Event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.id !== 'pdfFile') return;
  const file = input.files?.[0];
  if (!file) return;
  const isPdf = file.type === 'application/pdf' || /\\.pdf$/i.test(file.name);
  if (isPdf) return;
  event.stopImmediatePropagation();
  showInvalidPdfAlert();
}, true);
`;
write(addStampsFile, addStampsSource);

// Allow the annotation viewer's exact bootstrap script without enabling inline scripts globally.
const securityHeadersGeneratorFile = 'scripts/generate-security-headers.mjs';
let securityHeadersGenerator = read(securityHeadersGeneratorFile);
securityHeadersGenerator = replaceExactlyOnce(
  securityHeadersGeneratorFile,
  securityHeadersGenerator,
  "`script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob: ${scriptSources.join(' ')}`",
  "`script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob: ${scriptSources.join(' ')} 'sha256-Jim9P2dhhTCvyOxzr9DcPNayxTW9ZYr1t4ngKQVh1LI='`",
);
write(securityHeadersGeneratorFile, securityHeadersGenerator);

// Keep the signature dialog usable when the PDF.js viewer is shorter than the dialog content.
const signViewerCssFile = 'public/pdfjs-viewer/viewer.css';
let signViewerCss = replaceExactlyOnce(
  signViewerCssFile,
  read(signViewerCssFile),
  `.signatureDialog {
  width: 570px;
  max-width: 100%;
  min-width: 300px;
  padding: 16px 0;
}`,
  `.signatureDialog {
  width: 570px;
  max-width: 100%;
  min-width: 300px;
  box-sizing: border-box;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 16px 0;
}`,
);
signViewerCss += `

/* Keep the signature dialog action visible while the form content scrolls in the iframe. */
#addSignatureDialog[open] {
  position: fixed;
  top: 16px;
  bottom: 16px;
  left: 50%;
  margin: 0;
  width: min(570px, calc(100vw - 32px));
  min-width: 0;
  height: calc(100vh - 32px);
  max-height: calc(100vh - 32px);
  overflow: hidden;
  overscroll-behavior: contain;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  transform: translateX(-50%);
}

#addSignatureDialog[open] #addSignatureContainer {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

#addSignatureDialog[open] #addSignatureActionContainer > .dialogButtonsGroup {
  position: sticky;
  bottom: 0;
  z-index: 1;
  align-self: stretch;
  justify-content: flex-end;
  padding-block: 8px;
  background-color: var(--dialog-bg-color);
}

#addSignatureDialog[open] #addSignatureAddButton {
  margin-inline-start: auto;
}
`;
write(signViewerCssFile, signViewerCss);

// Hide old controls before parsing; hiding again after parsing breaks valid unencrypted PEM certificates.
const digitalSignPageFile = 'src/js/logic/digital-sign-pdf-page.ts';
let digitalSignPageSource = replaceExactlyOnce(
  digitalSignPageFile,
  read(digitalSignPageFile),
  `  state.certFile = file;
  state.certData = null;

  updateCertDisplay();`,
  `  state.certFile = file;
  state.certData = null;

  updateCertDisplay();
  hideSignatureOptions();`,
);
digitalSignPageSource = replaceExactlyOnce(
  digitalSignPageFile,
  digitalSignPageSource,
  `  hideSignatureOptions();
  updateProcessButton();
}`,
  `  updateProcessButton();
}`,
);
write(digitalSignPageFile, digitalSignPageSource);

const digitalSignFile = 'src/js/logic/digital-sign-pdf.ts';
let digitalSignSource = replaceExactlyOnce(
  digitalSignFile,
  read(digitalSignFile),
  `    if (vs.imageData && vs.imageType) {
      drawinf.imgInfo = {
        imgData: vs.imageData,
        imgType: vs.imageType,
      };
    }`,
  `    if (vs.imageData && vs.imageType) {
      let imageData = vs.imageData;
      let imageType = vs.imageType === 'jpeg' ? 'jpg' : vs.imageType;

      if (imageType === 'webp') {
        const bitmap = await createImageBitmap(
          new Blob([imageData], { type: 'image/webp' })
        );
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) {
          bitmap.close();
          throw new Error('Unable to prepare the visible signature image');
        }
        context.drawImage(bitmap, 0, 0);
        bitmap.close();

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Unable to convert the visible signature image to PNG'));
            }
          }, 'image/png');
        });
        imageData = await pngBlob.arrayBuffer();
        imageType = 'png';
      }

      drawinf.imgInfo = {
        imgData: imageData,
        imgType: imageType,
      };
    }`,
);
write(digitalSignFile, digitalSignSource);

const pagesToPdfFile = 'src/js/logic/pages-to-pdf-page.ts';
let pagesToPdfSource = read(pagesToPdfFile);
pagesToPdfSource = replaceExactlyOnce(
  pagesToPdfFile,
  pagesToPdfSource,
  "import { showLoader, hideLoader, showAlert } from '../ui.js';",
  "import JSZip from 'jszip';\nimport { showLoader, hideLoader, showAlert } from '../ui.js';",
);
pagesToPdfSource = replaceExactlyOnce(
  pagesToPdfFile,
  pagesToPdfSource,
  '  const convert = async () => {',
  `  const convertPagesFile = async (converter: ReturnType<typeof getLibreOfficeConverter>, file: File): Promise<Blob> => {
    try {
      const archive = await JSZip.loadAsync(file);
      const preview = archive.file('QuickLook/Preview.pdf');
      if (preview) {
        const pdfBytes = await preview.async('arraybuffer');
        const header = new TextDecoder().decode(new Uint8Array(pdfBytes, 0, Math.min(pdfBytes.byteLength, 5)));
        if (header === '%PDF-') return new Blob([pdfBytes], { type: 'application/pdf' });
      }
    } catch {
      // A .pages package without a usable Quick Look preview can still be opened by LibreOffice.
    }
    return converter.convertToPdf(file);
  };

  const convert = async () => {`,
);
pagesToPdfSource = replaceExactlyOnce(
  pagesToPdfFile,
  pagesToPdfSource,
  '\n        const pdfBlob = await converter.convertToPdf(file);',
  '\n        const pdfBlob = await convertPagesFile(converter, file);',
);
pagesToPdfSource = replaceExactlyOnce(
  pagesToPdfFile,
  pagesToPdfSource,
  '\n          const pdfBlob = await converter.convertToPdf(file);',
  '\n          const pdfBlob = await convertPagesFile(converter, file);',
);
write(pagesToPdfFile, pagesToPdfSource);

const bookmarkFile = 'src/js/logic/bookmark-pdf.ts';
const bookmarkSource = read(bookmarkFile);
write(bookmarkFile, replaceExactlyOnce(
  bookmarkFile,
  bookmarkSource,
  `  const result = await loadPdfWithPasswordPrompt(file);
  if (!result) {
    loaderModal?.classList.add('hidden');
    return;
  }`,
  `  const result = await loadPdfWithPasswordPrompt(file).catch((error: unknown): null => {
    loaderModal?.classList.add('hidden');
    void showAlertModal(
      trText('Error'),
      error instanceof Error ? error.message : trText('Error'),
    );
    return null;
  });
  if (!result) {
    loaderModal?.classList.add('hidden');
    return;
  }`,
));

const tableOfContentsFile = 'src/js/logic/table-of-contents.ts';
const tableOfContentsSource = read(tableOfContentsFile);
write(tableOfContentsFile, replaceExactlyOnce(
  tableOfContentsFile,
  tableOfContentsSource,
  `  const result = await loadPdfWithPasswordPrompt(file);
  if (!result) return;`,
  `  const result = await loadPdfWithPasswordPrompt(file).catch((error: unknown): null => {
    showStatus(
      t('tools:tableOfContents.errorReadingFileWithMessage', {
        message:
          error instanceof Error ? error.message : t('common.unknownError'),
      }),
      'error',
    );
    return null;
  });
  if (!result) return;`,
));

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

// LibreOffice never finishes importing a raw CSV here, so a CSV goes through a workbook.
// An .xlsx goes to LibreOffice untouched: rewriting it would drop its styles and images.
async function normalizeCsvForLibreOffice(file: File): Promise<File> {
  if (!file.name.toLowerCase().endsWith('.csv')) return file;

  const csvText = decodeCsv(new Uint8Array(await file.arrayBuffer()));
  // Leave broken files untouched: SheetJS would read them as text and hide the problem.
  if (csvText === null) return file;

  const workbook = XLSX.read(csvText, { type: 'string', raw: true });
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
  // shortcut: BIFF8 stops at 256 columns / 65536 rows; bigger sheets go through ODS and lose widths.
  const fitsXls = Object.values(workbook.Sheets).every((sheet) => {
    const end = XLSX.utils.decode_range(sheet['!ref'] || 'A1').e;
    return end.c < 256 && end.r < 65536;
  });
  const bookType = fitsXls ? 'biff8' : 'ods';
  const bytes = XLSX.write(workbook, { bookType, type: 'array', bookSST: true });
  const extension = fitsXls ? '.xls' : '.ods';
  return new File([bytes], file.name.replace(/\\.csv$/i, extension), {
    type: fitsXls ? 'application/vnd.ms-excel' : 'application/vnd.oasis.opendocument.spreadsheet',
  });
}

onPageReady(() => {`,
);
excelPage = replaceExactlyOnce(
  excelPageFile,
  excelPage,
  `        const pdfBlob = await converter.convertToPdf(originalFile);`,
  `        const conversionFile = await normalizeCsvForLibreOffice(originalFile);
        const pdfBlob = await converter.convertToPdf(conversionFile);`,
);
excelPage = replaceExactlyOnce(
  excelPageFile,
  excelPage,
  `          const pdfBlob = await converter.convertToPdf(file);`,
  `          const conversionFile = await normalizeCsvForLibreOffice(file);
          const pdfBlob = await converter.convertToPdf(conversionFile);`,
);
write(excelPageFile, excelPage);

const libreOfficeLoaderFile = 'src/js/utils/libreoffice-loader.ts';
let libreOfficeLoader = read(libreOfficeLoaderFile);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `let converterInstance: LibreOfficeConverter | null = null;`,
  `let converterInstance: LibreOfficeConverter | null = null;

const SOFFICE_JS_VERSION = '2';
const ENGINE_TIMEOUT_MS = 2 * 60 * 1000;

class EngineTimeoutError extends Error {}

function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new EngineTimeoutError('LibreOffice stopped responding')),
      timeoutMs
    );
    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function retryOnTimeout<T>(
  attempt: (timeoutMs?: number) => Promise<T>
): Promise<T> {
  try {
    return await attempt(ENGINE_TIMEOUT_MS);
  } catch (error) {
    if (!(error instanceof EngineTimeoutError)) throw error;
    console.warn('[LibreOffice] Engine stopped responding, retrying once');
    return attempt();
  }
}`,
);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `  private basePath: string;`,
  `  private basePath: string;
  private queue: Promise<unknown> = Promise.resolve();`,
);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `        sofficeJs: \`${'${this.basePath}'}soffice.js\`,` ,
  `        sofficeJs: \`${'${this.basePath}'}soffice.js?v=\${SOFFICE_JS_VERSION}\`,` ,
);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `  isReady(): boolean {`,
  `  private stopEngine(): void {
    if (this.converter) {
      const worker: unknown = Reflect.get(this.converter, 'worker');
      if (worker instanceof Worker) worker.terminate();
    }
    this.converter = null;
    this.initialized = false;
  }

  isReady(): boolean {`,
);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `  async convertToPdf(file: File): Promise<Blob> {
    if (!this.converter) {`,
  `  convertToPdf(file: File): Promise<Blob> {
    const conversion = this.queue.then(() => this.convertFile(file));
    this.queue = conversion.catch(() => {});
    return conversion;
  }

  private async convertFile(file: File): Promise<Blob> {
    if (!this.converter) {
      await this.initialize();
    }
    if (!this.converter) {`,
);
libreOfficeLoader = replaceExactlyOnce(
  libreOfficeLoaderFile,
  libreOfficeLoader,
  `      const result = await this.converter.convert(
        uint8Array,
        {
          outputFormat: 'pdf',
          inputFormat: ext as InputFormat,
        },
        file.name
      );`,
  `      const result = await retryOnTimeout(async (timeoutMs) => {
        if (!this.converter) await this.initialize();
        if (!this.converter) {
          throw new Error(trText('Converter not initialized'));
        }
        try {
          const conversion = this.converter.convert(
            uint8Array,
            {
              outputFormat: 'pdf',
              inputFormat: ext as InputFormat,
            },
            file.name
          );
          return await (timeoutMs
            ? withTimeout(conversion, timeoutMs)
            : conversion);
        } catch (error) {
          this.stopEngine();
          throw error;
        }
      });`,
);
write(libreOfficeLoaderFile, libreOfficeLoader);

const libreOfficeMainFile = 'public/libreoffice-wasm/soffice.js';
let libreOfficeMain = read(libreOfficeMainFile);
// Keep enough pthread workers available for synchronous LOK file reads while import filters block.
libreOfficeMain = replaceExactlyOnce(
  libreOfficeMainFile,
  libreOfficeMain,
  'var pthreadPoolSize=4;',
  'var pthreadPoolSize=8;',
);
libreOfficeMain = replaceExactlyOnce(
  libreOfficeMainFile,
  libreOfficeMain,
  '__emscripten_thread_init(tb,!ENVIRONMENT_IS_WORKER,1,!ENVIRONMENT_IS_WEB,2097152,false);',
  '__emscripten_thread_init(tb,1,1,0,2097152,false);',
);
write(libreOfficeMainFile, libreOfficeMain);

const libreOfficeWorkerFile = 'public/libreoffice-wasm/browser.worker.global.js';
let libreOfficeWorker = read(libreOfficeWorkerFile);
// Leave legacy input detection to LibreOffice; forced filters do not prevent the WASM thread deadlock.
libreOfficeWorker = replaceExactlyOnce(
  libreOfficeWorkerFile,
  libreOfficeWorker,
  'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):d=c.documentLoad(i)',
  'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):t?.toLowerCase()==="xlsx"?d=c.documentLoadWithOptions(i,"FilterName=Calc MS Excel 2007 XML"):t?.toLowerCase()==="odg"?d=c.documentLoadWithOptions(i,"FilterName=draw8"):d=c.documentLoad(i)',
);
write(libreOfficeWorkerFile, libreOfficeWorker);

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

// These two tools render each page to a picture and must keep the original page size.
const invertFile = 'src/js/logic/invert-colors-page.ts';
let invertSource = replaceExactlyOnce(
  invertFile,
  read(invertFile),
  'const newPage = newPdfDoc.addPage([image.width, image.height]);',
  'const size = image.scale(1 / 1.5);\n      const newPage = newPdfDoc.addPage([size.width, size.height]);',
);
invertSource = replaceExactlyOnce(
  invertFile,
  invertSource,
  'width: image.width,\n        height: image.height,',
  '...size,',
);
write(invertFile, invertSource);

const textColorFile = 'src/js/logic/text-color-page.ts';
let textColorSource = replaceExactlyOnce(
  textColorFile,
  read(textColorFile),
  'addPage([viewport.width, viewport.height]);',
  'addPage([viewport.width / 2, viewport.height / 2]);',
);
textColorSource = replaceExactlyOnce(
  textColorFile,
  textColorSource,
  'width: viewport.width,\n        height: viewport.height,',
  'width: viewport.width / 2,\n        height: viewport.height / 2,',
);
write(textColorFile, textColorSource);

// The help on the page says a positive angle turns clockwise. Upstream did so only for right angles:
// the preview and the other angles turned the opposite way, and /Rotate pages came out upside down.
const rotateCustomFile = 'src/js/logic/rotate-custom-page.ts';
let rotateCustomSource = read(rotateCustomFile);
for (const [before, after] of [
  ['rotate(${-pageState.rotations[i]}deg)', 'rotate(${pageState.rotations[i]}deg)'],
  ['rotate(${-initialRotation}deg)', 'rotate(${initialRotation}deg)'],
  ['rotate(${-angle}deg)', 'rotate(${angle}deg)'],
  ['const angleRad = (totalRotation * Math.PI) / 180;', 'const angleRad = (-totalRotation * Math.PI) / 180;'],
  ['rotate: degrees(totalRotation),', 'rotate: degrees(-totalRotation),'],
]) {
  rotateCustomSource = replaceExactlyOnce(rotateCustomFile, rotateCustomSource, before, after);
}
write(rotateCustomFile, rotateCustomSource);

// embedPdf ignores /Rotate, so the booklet's rotation choice (and a rotated source) had no effect.
const bookletFile = 'src/js/logic/pdf-booklet-page.ts';
let bookletSource = replaceExactlyOnce(
  bookletFile,
  read(bookletFile),
  'const { width: srcW, height: srcH } = embeddedPage;',
  `const rotation = ((sourceDoc.getPage(pageNumber - 1).getRotation().angle % 360) + 360) % 360;
            const sideways = rotation === 90 || rotation === 270;
            const srcW = sideways ? embeddedPage.height : embeddedPage.width;
            const srcH = sideways ? embeddedPage.width : embeddedPage.height;`,
);
bookletSource = replaceExactlyOnce(
  bookletFile,
  bookletSource,
  `              x,
              y,
              width: scaledWidth,
              height: scaledHeight,
            });`,
  `              x: x + (rotation === 180 || rotation === 270 ? scaledWidth : 0),
              y: y + (rotation === 90 || rotation === 180 ? scaledHeight : 0),
              width: embeddedPage.width * scale,
              height: embeddedPage.height * scale,
              rotate: degrees(-rotation),
            });`,
);
// pdf-lib has no Ledger entry, so that choice silently came out as Letter.
bookletSource = replaceExactlyOnce(
  bookletFile,
  bookletSource,
  'const pageDims = PageSizes[paperSizeKey] || PageSizes.Letter;',
  "const pageDims = String(paperSizeKey) === 'Ledger' ? [792, 1224] : PageSizes[paperSizeKey] || PageSizes.Letter;",
);
write(bookletFile, bookletSource);

const greyscaleFile = 'src/js/logic/pdf-to-greyscale-page.ts';
let greyscaleSource = replaceExactlyOnce(
  greyscaleFile,
  read(greyscaleFile),
  'addPage([viewport.width, viewport.height]);',
  'addPage([viewport.width / 2, viewport.height / 2]);',
);
greyscaleSource = replaceExactlyOnce(
  greyscaleFile,
  greyscaleSource,
  'width: viewport.width,\n          height: viewport.height,',
  'width: viewport.width / 2,\n          height: viewport.height / 2,',
);
write(greyscaleFile, greyscaleSource);

// The browser build of qpdf gives up on a broken cross-reference table instead of rebuilding it.
// pdf-lib reads the objects one after another, so it can still write the document out again.
const repairFile = 'src/js/logic/repair-pdf.ts';
let repairSource = replaceExactlyOnce(
  repairFile,
  read(repairFile),
  "import JSZip from 'jszip';",
  "import JSZip from 'jszip';\nimport { PDFDocument } from 'pdf-lib';",
);
repairSource = replaceExactlyOnce(
  repairFile,
  repairSource,
  '    return repairedData;\n',
  `    if (!repairedData?.length) {
      try {
        const rebuilt = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
        if (rebuilt.getPageCount() > 0) repairedData = await rebuilt.save();
      } catch (e) {
        console.warn(\`Could not rebuild \${file.name}:\`, e);
      }
    }

    return repairedData;
`,
);
write(repairFile, repairSource);

// Halves are chosen by what the reader sees, so a rotated page is not cut the wrong way.
const divideFile = 'src/js/logic/divide-pages-page.ts';
let divideSource = read(divideFile);
const divideStart = divideSource.indexOf('        switch (splitType) {');
const divideEnd = divideSource.indexOf('        newPdfDoc.addPage(page1);', divideStart);
if (divideStart < 0 || divideEnd < 0) throw new Error(`${divideFile}: split block not found`);
write(divideFile, `${divideSource.slice(0, divideStart)}        const box = originalPage.getCropBox();
        const turns = (((originalPage.getRotation().angle / 90) % 4) + 4) % 4;
        const sides = ['left', 'top', 'right', 'bottom'];
        const halves = (splitType === 'vertical' ? ['left', 'right'] : ['top', 'bottom'])
          .map((side) => sides[(sides.indexOf(side) - turns + 4) % 4]);
        [page1, page2].forEach((half, index) => {
          const side = halves[index];
          const halfWidth = side === 'left' || side === 'right' ? box.width / 2 : box.width;
          const halfHeight = side === 'top' || side === 'bottom' ? box.height / 2 : box.height;
          half.setCropBox(
            side === 'right' ? box.x + box.width / 2 : box.x,
            side === 'top' ? box.y + box.height / 2 : box.y,
            halfWidth,
            halfHeight,
          );
        });

${divideSource.slice(divideEnd)}`);

// embedPage ignores /Rotate, so Fix Page Size has to turn the drawing itself.
const pageSizeFile = 'src/js/utils/pdf-operations.ts';
let pageSizeSource = replaceExactlyOnce(
  pageSizeFile,
  read(pageSizeFile),
  '    const { width: sourceWidth, height: sourceHeight } = sourcePage.getSize();\n    const embeddedPage = await outputDoc.embedPage(sourcePage);',
  `    const rotation = ((sourcePage.getRotation().angle % 360) + 360) % 360;
    const sideways = rotation === 90 || rotation === 270;
    const size = sourcePage.getSize();
    const sourceWidth = sideways ? size.height : size.width;
    const sourceHeight = sideways ? size.width : size.height;
    const embeddedPage = await outputDoc.embedPage(sourcePage);`,
);
pageSizeSource = replaceExactlyOnce(
  pageSizeFile,
  pageSizeSource,
  `    outputPage.drawPage(embeddedPage, {
      x,
      y,
      width: scaledWidth,
      height: scaledHeight,
    });`,
  `    outputPage.drawPage(embeddedPage, {
      x: x + (rotation === 180 || rotation === 270 ? scaledWidth : 0),
      y: y + (rotation === 90 || rotation === 180 ? scaledHeight : 0),
      width: size.width * scale,
      height: size.height * scale,
      rotate: degrees(-rotation),
    });`,
);
write(pageSizeFile, pageSizeSource);

// Upstream already repeats the typed length in total between two sheets; only say so next to the field.
const posterizeFile = 'src/js/logic/posterize-page.ts';
const posterizePageFile = 'src/pages/posterize-pdf.html';
let posterizePage = read(posterizePageFile);
posterizePage = replaceExactlyOnce(posterizePageFile, posterizePage, 'id="overlap"', 'id="overlap" aria-describedby="overlap-help"');
posterizePage = replaceExactlyOnce(
  posterizePageFile,
  posterizePage,
  '<option value="mm">mm</option>\n                  </select>\n                </div>',
  '<option value="mm">mm</option>\n                  </select>\n                </div>\n                <p id="overlap-help" class="text-xs text-gray-400 mt-1" data-i18n="tools:posterizePdf.overlapHelp">The total strip repeated on two neighboring sheets.</p>',
);
write(posterizePageFile, posterizePage);
for (const [locale, help] of [
  ['en', 'The total strip repeated on two neighboring sheets.'],
  ['pt', 'A faixa total repetida em duas folhas vizinhas.'],
]) {
  const file = `public/locales/${locale}/tools.json`;
  const tools = JSON.parse(read(file));
  tools.posterizePdf.overlapHelp = help;
  write(file, `${JSON.stringify(tools, null, 2)}\n`);
}

// Pages listen for files only once their script has run and the translations have loaded, but the
// upload box is already on screen: hand the page whatever was picked before it started listening.
const readyFile = 'src/js/i18n/i18n.ts';
write(readyFile, replaceExactlyOnce(
  readyFile,
  read(readyFile),
  `    return callback();`,
  `    return Promise.resolve(callback()).then(() => {
      for (const input of document.querySelectorAll<HTMLInputElement>('input[type="file"]')) {
        if (input.files?.length) input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });`
));

// The layout engine reports text that cannot fit on the chosen page with a marker; show a readable message.
const textFile = 'src/js/logic/txt-to-pdf-page.ts';
write(textFile, replaceExactlyOnce(
  textFile,
  read(textFile),
  `trText('Failed to convert text to PDF. {{error}}', {
        error: e instanceof Error ? e.message : '',
      })`,
  `e instanceof Error && e.message.includes('VIRKI_TEXT_DOES_NOT_FIT')
        ? document.documentElement.lang.startsWith('pt')
          ? 'O texto não cabe neste tamanho de página. Escolha uma página maior ou uma fonte menor.'
          : 'The text does not fit on this page size. Choose a larger page or a smaller font.'
        : trText('Failed to convert text to PDF. {{error}}', {
            error: e instanceof Error ? e.message : '',
          })`
));

// cpdf only knows numbering styles 0 to 4, so upstream's "no label, prefix only" rule always failed.
// Write those rules as numbered labels with a marker, then drop the number style from the marked entries.
const labelsFile = 'src/js/logic/add-page-labels-page.ts';
let labels = read(labelsFile);
labels = replaceExactlyOnce(
  labelsFile,
  labels,
  `resolvePageLabelStyle(cpdf, rule.style),
        rule.prefix.trim(),`,
  `resolvePageLabelStyle(cpdf, rule.style === 'NoLabelPrefixOnly' ? 'DecimalArabic' : rule.style),
        (rule.style === 'NoLabelPrefixOnly' ? PREFIX_ONLY_MARKER : '') + rule.prefix.trim(),`
);
labels = replaceExactlyOnce(
  labelsFile,
  labels,
  'const outputBytes = new Uint8Array(cpdf.toMemory(pdf, false, false));',
  'const outputBytes = await unnumberPrefixOnlyLabels(new Uint8Array(cpdf.toMemory(pdf, false, false)));'
);
labels = `import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib';
${labels}
const PREFIX_ONLY_MARKER = 'virki-prefix-only:';

async function unnumberPrefixOnlyLabels(bytes: Uint8Array<ArrayBuffer>) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const nums = document.catalog.lookupMaybe(PDFName.of('PageLabels'), PDFDict)?.lookupMaybe(PDFName.of('Nums'), PDFArray);
  let changed = false;
  for (let index = 1; nums && index < nums.size(); index += 2) {
    const label = nums.lookup(index, PDFDict);
    const prefix = label.lookup(PDFName.of('P'));
    if (!(prefix instanceof PDFString || prefix instanceof PDFHexString)) continue;
    const text = prefix.decodeText();
    if (!text.startsWith(PREFIX_ONLY_MARKER)) continue;
    label.set(PDFName.of('P'), PDFHexString.fromText(text.slice(PREFIX_ONLY_MARKER.length)));
    label.delete(PDFName.of('S'));
    label.delete(PDFName.of('St'));
    changed = true;
  }
  return changed ? new Uint8Array(await document.save()) : bytes;
}
`;
write(labelsFile, labels);

for (const file of [posterizeFile, 'src/js/logic/fix-page-size-page.ts']) {
  write(file, replaceExactlyOnce(
    file,
    read(file),
    `const result = await loadPdfWithPasswordPrompt(file);
      if (!result) return;`,
    `const result = await loadPdfWithPasswordPrompt(file).catch((): null => {
        showAlert('Error', 'Failed to load PDF file.');
        return null;
      });
      if (!result) return;`,
  ));
}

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

const cropPageFile = 'src/js/logic/crop-pdf-page.ts';
let cropPageSource = read(cropPageFile);
cropPageSource = replaceExactlyOnce(
  cropPageFile,
  cropPageSource,
  'const pngBytes = await new Promise<ArrayBuffer>((res) =>',
  'const jpegBytes = await new Promise<ArrayBuffer>((res) =>',
);
cropPageSource = replaceExactlyOnce(
  cropPageFile,
  cropPageSource,
  'await newPdfDoc.embedPng(pngBytes)',
  'await newPdfDoc.embedJpg(jpegBytes)',
);
write(cropPageFile, cropPageSource);

const editPdfPageFile = 'src/js/logic/edit-pdf-page.ts';
// The document-manager capability emits the closed document id as a string.
write(editPdfPageFile, replaceExactlyOnce(
  editPdfPageFile,
  read(editPdfPageFile),
  `      docManagerPlugin.onDocumentClosed((data: { id?: string }) => {
        const docId = data?.id || '';
        redactionTracker?.forget(docId);
        removeFileEntry(docId);
      });`,
  `      docManagerPlugin.onDocumentClosed((data: { id?: string } | string) => {
        const docId = typeof data === 'string' ? data : data?.id || '';
        if (!docId) return;
        redactionTracker?.forget(docId);
        removeFileEntry(docId);
      });`,
));

console.log(`Patched BentoPDF ${process.env.BENTOPDF_SHA || 'pinned source'} with Virki chrome, PDF metadata handling, PDF/A color conversion, and BMP output.`);

write('src/js/utils/virki-input-check.ts', fs.readFileSync(path.join(patchRoot, 'virki-input-check.ts'), 'utf8'));

function copyDirectory(source, target) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) copyDirectory(from, to);
    else fs.copyFileSync(from, to);
  }
}

const legacyOfficeAssets = path.join(patchRoot, 'assets', 'legacy');
write('src/js/utils/virki-legacy-office.ts', fs.readFileSync(path.join(patchRoot, 'virki-legacy-office.ts'), 'utf8'));
fs.mkdirSync(path.join(sourceRoot, 'public/libreoffice-wasm'), { recursive: true });
fs.copyFileSync(
  path.join(legacyOfficeAssets, 'libwpd.mjs'),
  path.join(sourceRoot, 'public/libreoffice-wasm/libwpd.mjs'),
);
fs.copyFileSync(
  path.join(legacyOfficeAssets, 'libwpd.wasm'),
  path.join(sourceRoot, 'public/libreoffice-wasm/libwpd.wasm'),
);
const legacyLicenseRoot = path.join(sourceRoot, 'public/legacy-office-licenses');
fs.mkdirSync(legacyLicenseRoot, { recursive: true });
copyDirectory(path.join(legacyOfficeAssets, 'libwpd-licenses'), path.join(legacyLicenseRoot, 'libwpd', 'licenses'));
fs.copyFileSync(
  path.join(legacyOfficeAssets, 'libwpd-THIRD_PARTY_NOTICES.md'),
  path.join(legacyLicenseRoot, 'libwpd', 'THIRD_PARTY_NOTICES.md'),
);
fs.copyFileSync(
  path.join(legacyOfficeAssets, 'libwpd-renderer-LICENSE.txt'),
  path.join(legacyLicenseRoot, 'libwpd', 'RENDERER_LICENSE.txt'),
);
copyDirectory(path.join(legacyOfficeAssets, 'ole2'), path.join(legacyLicenseRoot, 'ole2'));
fs.copyFileSync(
  path.join(legacyOfficeAssets, 'README.md'),
  path.join(legacyLicenseRoot, 'README.md'),
);

for (const [file, anchor, check] of [
  [
    'src/js/utils/libreoffice-loader.ts',
    '      const uint8Array = new Uint8Array(arrayBuffer);',
    `      assertDocumentBytes(file.name, uint8Array);
      const legacyPdf = await convertLegacyOfficeToPdf(file.name, uint8Array);
      if (legacyPdf) return legacyPdf;`,
  ],
  [
    'src/js/utils/csv-to-pdf.ts',
    '  const { onProgress } = options || {};',
    '  assertDocumentBytes(file.name, new Uint8Array(await file.arrayBuffer()));',
  ],
  [
    'src/js/utils/xml-to-pdf.ts',
    "  onProgress?.(30, trText('Parsing XML structure...'));",
    `  const wellFormed = XMLValidator.validate(rawXmlText, { allowBooleanAttributes: true });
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
    const legacyImport = file.endsWith('libreoffice-loader.ts')
      ? "import { convertLegacyOfficeToPdf } from './virki-legacy-office.js';\n"
      : '';
    source = `import { assertDocumentBytes } from './virki-input-check.js';\n${legacyImport}${source}`;
  }
  write(file, source);
}

const emailFile = 'src/js/logic/email-to-pdf.ts';
let emailSource = replaceExactlyOnce(
  emailFile,
  read(emailFile),
  '  const email = await parser.parse(arrayBuffer);',
  `  const email = await parser.parse(arrayBuffer);
  const recognizedHeaders = [
    'from', 'sender', 'reply-to', 'to', 'cc', 'bcc', 'date', 'subject',
    'message-id', 'in-reply-to', 'references', 'return-path', 'received', 'mime-version', 'content-type',
  ];
  if (!email.headers?.some((header) => recognizedHeaders.includes(header.key.toLowerCase()))) {
    throw new Error('Invalid EML file: no valid email headers were found.');
  }`,
);
write(emailFile, emailSource);

// PDF Editor font fallback loads fonts with synchronous XHR from the worker. When the
// font CDN is overridden (VirkiOS serves the fonts from the same origin) the generated
// CSP must allow that origin or PDFium gets no font data and text geometry/search fail.
const securityHeadersFile = 'scripts/generate-security-headers.mjs';
let securityHeadersSource = replaceExactlyOnce(
  securityHeadersFile,
  read(securityHeadersFile),
  `  const ocrFontOrigin =
    originOf(env.VITE_OCR_FONT_BASE_URL) || DEFAULT_OCR_FONT_CDN_ORIGIN;`,
  `  const ocrFontOrigin =
    originOf(env.VITE_OCR_FONT_BASE_URL) || DEFAULT_OCR_FONT_CDN_ORIGIN;
  const embedPdfFontOrigin =
    originOf(env.VITE_EMBEDPDF_FONTS_URL) || originOf('https://cdn.jsdelivr.net/npm/@embedpdf');`,
);
securityHeadersSource = replaceExactlyOnce(
  securityHeadersFile,
  securityHeadersSource,
  `    corsProxyOrigin,
    ocrFontOrigin,
  ]);`,
  `    corsProxyOrigin,
    ocrFontOrigin,
    embedPdfFontOrigin,
  ]);`,
);
write(securityHeadersFile, securityHeadersSource);
