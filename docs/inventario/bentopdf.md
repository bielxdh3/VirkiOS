# BentoPDF - inventario de ferramentas

Licenca: `LICENSE` (primeira linha: GNU AFFERO GENERAL PUBLIC LICENSE, Version 3, 19 November 2007).

Registro: `src/js/config/tools.ts` (130 entradas, 118 ferramentas unicas) mapeadas para paginas `src/pages/*.html` e logicas `src/js/logic/*`. Fora do registro: 6 variantes de compressao (`compress-pdf-to-100kb`, etc.) e `wasm-settings`, que nao foram contadas.

**Total: 118 ferramentas**

- browser: 57
- browser+wasm: 59
- external API: 1
- server: 0
- indeterminado: 1

Notas: `jszip` aparece em muitas ferramentas so para empacotar saidas em ZIP e nao foi listado como motor. Tudo que e `browser+wasm` roda no navegador; os WASM de GS, PyMuPDF e CoherentPDF sao baixados de jsDelivr por padrao e podem ser trocados em Configuracoes WASM. Nao ha backend de processamento no repo.

| Ferramenta | Categoria | Onde roda | Lib/evidencia |
|---|---|---|---|
| Edit PDF Text (`edit-pdf-text.html`) | Popular Tools | indeterminado | Motor de edicao nao confirmado no codigo lido (src/js/logic/edit-pdf-text-page.ts, edit-pdf-text-dock.ts); fontes baixadas de jsDelivr via utils/font-loader.ts |
| PDF Workflow Builder (`pdf-workflow.html`) | Popular Tools | browser | motor de workflow proprio (src/js/workflow); executa os demais nos no browser |
| PDF Multi Tool (`pdf-multi-tool.html`) | Popular Tools | browser+wasm | pdfjs-dist; qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/pdf-multi-tool.ts |
| Merge PDF (`merge-pdf.html`) | Popular Tools | browser+wasm | pdfjs-dist; CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/merge-pdf-page.ts |
| Split PDF (`split-pdf.html`) | Popular Tools | browser+wasm | pdfjs-dist; CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao); qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/split-pdf-page.ts |
| Compress PDF (`compress-pdf.html`) | Popular Tools | browser+wasm | Ghostscript WASM (@bentopdf/gs-wasm 0.1.1, CDN jsDelivr padrao); hyper-compress-wasm (empacotado) -- src/js/logic/compress-pdf-page.ts |
| PDF Editor (`edit-pdf.html`) | Popular Tools | browser+wasm | PDFium editcore (bentopdf-pdfium/editcore.wasm, empacotado) via bentopdf-viewer (src/js/logic/edit-pdf-page.ts:12-16); fontes via jsDelivr @embedpdf (src/js/config/editor-fonts.ts) |
| JPG to PDF (`jpg-to-pdf.html`) | Popular Tools | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/jpg-to-pdf-page.ts |
| Sign PDF (`sign-pdf.html`) | Popular Tools | browser | pdfjs-dist -- src/js/logic/sign-pdf-page.ts |
| Crop PDF (`crop-pdf.html`) | Popular Tools | browser | pdf-lib; pdfjs-dist -- src/js/logic/crop-pdf-page.ts |
| Extract Pages (`extract-pages.html`) | Popular Tools | browser | pdf-lib -- src/js/logic/extract-pages-page.ts |
| Duplicate & Organize (`organize-pdf.html`) | Popular Tools | browser | pdf-lib; pdfjs-dist -- src/js/logic/organize-pdf-page.ts |
| Delete Pages (`delete-pages.html`) | Popular Tools | browser | pdfjs-dist -- src/js/logic/delete-pages-page.ts |
| Edit Bookmarks (`bookmark.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/bookmark-pdf.ts |
| Table of Contents (`table-of-contents.html`) | Edit & Annotate | browser+wasm | pdfjs-dist; CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao); qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/table-of-contents.ts |
| Page Numbers (`page-numbers.html`) | Edit & Annotate | browser | pdf-lib -- src/js/logic/page-numbers-page.ts |
| Add Page Labels (`add-page-labels.html`) | Edit & Annotate | browser+wasm | CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/add-page-labels-page.ts |
| Bates Numbering (`bates-numbering.html`) | Edit & Annotate | browser | pdf-lib -- src/js/logic/bates-numbering-page.ts |
| Add Watermark (`add-watermark.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/add-watermark-page.ts |
| Header & Footer (`header-footer.html`) | Edit & Annotate | browser | pdf-lib -- src/js/logic/header-footer-page.ts |
| Invert Colors (`invert-colors.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/invert-colors-page.ts |
| Scanner Effect (`scanner-effect.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/scanner-effect-page.ts |
| Adjust Colors (`adjust-colors.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/adjust-colors-page.ts |
| Background Color (`background-color.html`) | Edit & Annotate | browser | pdf-lib -- src/js/logic/background-color-page.ts |
| Change Text Color (`text-color.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/text-color-page.ts |
| Add Stamps (`add-stamps.html`) | Edit & Annotate | browser+wasm | pdfjs-dist; qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/add-stamps.ts |
| Remove Annotations (`remove-annotations.html`) | Edit & Annotate | browser | pdf-lib -- src/js/logic/remove-annotations-page.ts |
| PDF Form Filler (`form-filler.html`) | Edit & Annotate | browser | pdfjs-dist -- src/js/logic/form-filler-page.ts |
| Create PDF Form (`form-creator.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/form-creator.ts |
| Remove Blank Pages (`remove-blank-pages.html`) | Edit & Annotate | browser | pdf-lib; pdfjs-dist -- src/js/logic/remove-blank-pages-page.ts |
| Images to PDF (`image-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/image-to-pdf-page.ts |
| PNG to PDF (`png-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/png-to-pdf-page.ts |
| WebP to PDF (`webp-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/webp-to-pdf-page.ts |
| SVG to PDF (`svg-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/svg-to-pdf-page.ts |
| BMP to PDF (`bmp-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/bmp-to-pdf-page.ts |
| HEIC to PDF (`heic-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/heic-to-pdf-page.ts |
| TIFF to PDF (`tiff-to-pdf.html`) | Convert to PDF | browser | pdf-lib -- src/js/logic/tiff-to-pdf-page.ts |
| Text to PDF (`txt-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/txt-to-pdf-page.ts |
| Markdown to PDF (`markdown-to-pdf.html`) | Convert to PDF | browser | markdown-it/highlight.js/katex/dompurify no browser (src/js/utils/markdown-editor.ts) |
| JSON to PDF (`json-to-pdf.html`) | Convert to PDF | browser+wasm | pdfjs-dist; CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao); qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/json-to-pdf.ts |
| ODT to PDF (`odt-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/odt-to-pdf-page.ts |
| CSV to PDF (`csv-to-pdf.html`) | Convert to PDF | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/csv-to-pdf-page.ts |
| RTF to PDF (`rtf-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/rtf-to-pdf-page.ts |
| Word to PDF (`word-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/word-to-pdf-page.ts |
| Excel to PDF (`excel-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/excel-to-pdf-page.ts |
| PowerPoint to PDF (`powerpoint-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/powerpoint-to-pdf-page.ts |
| XPS to PDF (`xps-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/xps-to-pdf-page.ts |
| MOBI to PDF (`mobi-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/mobi-to-pdf-page.ts |
| EPUB to PDF (`epub-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/epub-to-pdf-page.ts |
| FB2 to PDF (`fb2-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/fb2-to-pdf-page.ts |
| CBZ to PDF (`cbz-to-pdf.html`) | Convert to PDF | browser+wasm | pdf-lib; PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/cbz-to-pdf-page.ts |
| WPD to PDF (`wpd-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/wpd-to-pdf-page.ts |
| WPS to PDF (`wps-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/wps-to-pdf-page.ts |
| XML to PDF (`xml-to-pdf.html`) | Convert to PDF | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/xml-to-pdf-page.ts |
| Pages to PDF (`pages-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/pages-to-pdf-page.ts |
| ODG to PDF (`odg-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/odg-to-pdf-page.ts |
| ODS to PDF (`ods-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/ods-to-pdf-page.ts |
| ODP to PDF (`odp-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/odp-to-pdf-page.ts |
| PUB to PDF (`pub-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/pub-to-pdf-page.ts |
| VSD to PDF (`vsd-to-pdf.html`) | Convert to PDF | browser+wasm | LibreOffice WASM (@matbee/libreoffice-converter, empacotado em public/libreoffice-wasm) -- src/js/logic/vsd-to-pdf-page.ts |
| PSD to PDF (`psd-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/psd-to-pdf-page.ts |
| Email to PDF (`email-to-pdf.html`) | Convert to PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/email-to-pdf-page.ts |
| PDF to JPG (`pdf-to-jpg.html`) | Convert from PDF | browser | pdfjs-dist -- src/js/logic/pdf-to-jpg-page.ts |
| PDF to PNG (`pdf-to-png.html`) | Convert from PDF | browser | pdfjs-dist -- src/js/logic/pdf-to-png-page.ts |
| PDF to WebP (`pdf-to-webp.html`) | Convert from PDF | browser | pdfjs-dist -- src/js/logic/pdf-to-webp-page.ts |
| PDF to BMP (`pdf-to-bmp.html`) | Convert from PDF | browser | pdfjs-dist -- src/js/logic/pdf-to-bmp-page.ts |
| PDF to TIFF (`pdf-to-tiff.html`) | Convert from PDF | browser+wasm | pdfjs-dist; wasm-vips (empacotado via Vite) -- src/js/logic/pdf-to-tiff-page.ts |
| PDF to CBZ (`pdf-to-cbz.html`) | Convert from PDF | browser | pdfjs-dist -- src/js/logic/pdf-to-cbz-page.ts |
| PDF to SVG (`pdf-to-svg.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-svg-page.ts |
| PDF to CSV (`pdf-to-csv.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-csv-page.ts |
| PDF to Excel (`pdf-to-excel.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-excel-page.ts |
| PDF to Greyscale (`pdf-to-greyscale.html`) | Convert from PDF | browser | pdf-lib; pdfjs-dist -- src/js/logic/pdf-to-greyscale-page.ts |
| PDF to JSON (`pdf-to-json.html`) | Convert from PDF | browser+wasm | pdfjs-dist; CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao); qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/pdf-to-json.ts |
| PDF to Word (`pdf-to-word.html`) | Convert from PDF | browser+wasm | Ghostscript WASM (@bentopdf/gs-wasm 0.1.1, CDN jsDelivr padrao); PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-word-page.ts |
| Extract Images (`extract-images.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/extract-images-page.ts |
| PDF to Markdown (`pdf-to-markdown.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-markdown-page.ts |
| Prepare PDF for AI (`prepare-pdf-for-ai.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/prepare-pdf-for-ai-page.ts |
| PDF to Text (`pdf-to-text.html`) | Convert from PDF | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-text-page.ts |
| OCR PDF (`ocr-pdf.html`) | Organize & Manage | browser+wasm | tesseract.js (OCR; core/lang via CDN padrao da lib, configuravel por VITE_TESSERACT_*) -- src/js/logic/ocr-pdf-page.ts |
| Alternate & Mix Pages (`alternate-merge.html`) | Organize & Manage | browser+wasm | CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/alternate-merge-page.ts |
| Duplex Collate (`duplex-collate.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/duplex-collate-page.ts |
| PDF Overlay (`overlay-pdf.html`) | Organize & Manage | browser+wasm | qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/overlay-pdf-page.ts |
| Add Attachments (`add-attachments.html`) | Organize & Manage | browser+wasm | CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/add-attachments-page.ts |
| Extract Attachments (`extract-attachments.html`) | Organize & Manage | browser+wasm | CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/extract-attachments-page.ts |
| Edit Attachments (`edit-attachments.html`) | Organize & Manage | browser+wasm | CoherentPDF WASM (coherentpdf 2.5.5, CDN jsDelivr padrao, exige configuracao) -- src/js/logic/edit-attachments-page.ts |
| PDF OCG (`pdf-layers.html`) | Organize & Manage | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-layers-page.ts |
| Extract Tables (`extract-tables.html`) | Organize & Manage | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/extract-tables-page.ts |
| Divide Pages (`divide-pages.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/divide-pages-page.ts |
| Add Blank Page (`add-blank-page.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/add-blank-page-page.ts |
| Reverse Pages (`reverse-pages.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/reverse-pages-page.ts |
| Rotate PDF (`rotate-pdf.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/rotate-pdf-page.ts |
| Rotate by Custom Degrees (`rotate-custom.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/rotate-custom-page.ts |
| N-Up PDF (`n-up-pdf.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/n-up-pdf-page.ts |
| PDF Booklet (`pdf-booklet.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/pdf-booklet-page.ts |
| Combine to Single Page (`combine-single-page.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/combine-single-page-page.ts |
| View Metadata (`view-metadata.html`) | Organize & Manage | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/view-metadata-page.ts |
| Edit Metadata (`edit-metadata.html`) | Organize & Manage | browser | pdf-lib -- src/js/logic/edit-metadata-page.ts |
| PDFs to ZIP (`pdf-to-zip.html`) | Organize & Manage | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/pdf-to-zip-page.ts |
| Compare PDFs (`compare-pdfs.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/compare-pdfs-page.ts |
| Posterize PDF (`posterize-pdf.html`) | Organize & Manage | browser | pdf-lib; pdfjs-dist -- src/js/logic/posterize-page.ts |
| PDF to PDF/A (`pdf-to-pdfa.html`) | Optimize & Repair | browser+wasm | pdf-lib; Ghostscript WASM (@bentopdf/gs-wasm 0.1.1, CDN jsDelivr padrao); PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/pdf-to-pdfa-page.ts |
| Fix Page Size (`fix-page-size.html`) | Optimize & Repair | browser | pdf-lib -- src/js/logic/fix-page-size-page.ts |
| Linearize PDF (`linearize-pdf.html`) | Optimize & Repair | browser+wasm | qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/linearize-pdf-page.ts |
| Page Dimensions (`page-dimensions.html`) | Optimize & Repair | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/page-dimensions-page.ts |
| Remove Restrictions (`remove-restrictions.html`) | Optimize & Repair | browser+wasm | qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/remove-restrictions-page.ts |
| Repair PDF (`repair-pdf.html`) | Optimize & Repair | browser+wasm | qpdf-wasm, qpdf.wasm empacotado em public/ (src/js/logic/repair-pdf.ts; utils/helpers.ts:167-176) |
| Rasterize PDF (`rasterize-pdf.html`) | Optimize & Repair | browser+wasm | PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao) -- src/js/logic/rasterize-pdf-page.ts |
| Deskew PDF (`deskew-pdf.html`) | Optimize & Repair | browser+wasm | pdfjs-dist; PyMuPDF WASM (@bentopdf/pymupdf-wasm 0.11.16, CDN jsDelivr padrao); qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/deskew-pdf-page.ts |
| Font to Outline (`font-to-outline.html`) | Optimize & Repair | browser+wasm | Ghostscript WASM (@bentopdf/gs-wasm 0.1.1, CDN jsDelivr padrao) -- src/js/logic/font-to-outline-page.ts |
| Protect PDF (`protect-pdf.html`) | Secure PDF | browser+wasm | qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/protect-pdf-page.ts |
| Sanitize PDF (`sanitize-pdf.html`) | Secure PDF | browser | pdf-lib (src/js/utils/sanitize.ts) |
| Unlock PDF (`unlock-pdf.html`) | Secure PDF | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/unlock-pdf-page.ts |
| Flatten PDF (`flatten-pdf.html`) | Secure PDF | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/flatten-pdf-page.ts |
| Remove Metadata (`remove-metadata.html`) | Secure PDF | browser | pdf-lib -- src/js/logic/remove-metadata-page.ts |
| Change Permissions (`change-permissions.html`) | Secure PDF | browser+wasm | qpdf-wasm (qpdf.wasm empacotado em public/) -- src/js/logic/change-permissions-page.ts |
| Digital Signature (`digital-sign-pdf.html`) | Secure PDF | browser | node-forge + zgapdfsigner (JS). TSA e opcional e usa proxy externo (src/js/logic/digital-sign-pdf.ts) |
| Validate Signature (`validate-signature-pdf.html`) | Secure PDF | browser | JS puro (sem lib de PDF detectada) -- src/js/logic/validate-signature-pdf-page.ts |
| Timestamp PDF (`timestamp-pdf.html`) | Secure PDF | external API | Carimbo de tempo RFC 3161 enviado a TSA externa (FreeTSA e outras, src/js/config/timestamp-tsa.ts); em dominios oficiais passa pelo proxy bentopdf-cors-proxy.bentopdf.workers.dev (src/js/logic/digital-sign-pdf.ts:115-130) |
