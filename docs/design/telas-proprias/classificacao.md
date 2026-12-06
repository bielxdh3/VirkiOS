# Classificacao: OmniTools (67) + BentoPDF (112) -> screen templates for Virki OS

## Templates

| Template | OmniTools | BentoPDF | Total | Structure |
|---|---|---|---|---|
| T1 Text | 40 | 2 | 42 | Text in -> options -> text out (live or Run). Regions: input textarea (+load file), option panel, output textarea with copy/download. Option-less generators hide the input. Output may be a file (txt/markdown-to-pdf). |
| T2 Batch | 19 | 68 | 87 | File(s) in -> option form -> file(s) out. Regions: drop zone / file list (1 or N, accept filter, optional 2nd named slot), declarative option form, Run + progress, result list (single download / auto-zip / size report / optional text pane), optional first-page or media preview. |
| T3 Merge | 3 | 10 | 13 | Ordered file list -> ONE output. Regions: drop zone, reorderable list (drag, remove, thumbnail), small option form, Run, single download. |
| T4 Pages | 0 | 9 | 9 | One PDF -> page thumbnail grid. Regions: drop zone, thumbnail grid (select, drag-reorder, per-page rotate/delete/duplicate), toolbar for batch actions, option form (page-range text kept in sync with selection), output PDF or zip. |
| T5 Visual | 4 | 6 | 10 | One image/video/PDF page -> preview canvas with live effect or overlay. Regions: drop zone, preview pane (before/after or overlay: crop rect, placement, grid, eyedropper), page navigator, option panel (sliders/colors), Apply + download. |
| T6 Inspect | 0 | 8 | 8 | File in -> structured read-out or small editor. Regions: drop zone, read-only table/tree/form (metadata, layers, attachments, signatures, tables), row actions (download/remove/rename), optional Save. |
| T7 Viewer | 0 | 4 | 4 | Embedded PDF viewer host (pdf.js iframe or pdfium viewer) with side toolbar and Save/Download. Shares the viewer wrapper, differs in toolbar mode. |
| Custom | 1 | 5 | 6 | Bespoke screen. |

Option control types needed: text, textarea, number (with unit), select, radio group, toggle, slider/range, color picker, page-range text (with thumbnail sync), file picker (secondary slot), time (start/end), date-time, rect selection overlay, ordered list editor (add/remove/rename rows), password.

## Custom screens

- omni image-generic/editor (effort L): full editor (filerobot)
- bento pdf-workflow (effort L): visual node editor
- bento pdf-multi-tool (effort L): page grid + per-page tools (merge/split/rotate/delete/dup/blank)
- bento bookmark (effort L): tree editor, csv/json import, batch style, colors
- bento form-creator (effort L): drag-drop field designer (text, checkbox, radio, dropdown, sig), grid, page size
- bento compare-pdfs (effort L): toggle(overlay, sync scroll, ocr), range(opacity)

## OmniTools (67)

| # | Path | Template | Input | Options | Output | Heavy deps | Logic source | Effort | Virki overlap |
|---|---|---|---|---|---|---|---|---|---|
| 1 | /omni/csv/change-csv-separator | T1 Text | text | text(sep in/out), toggle(quote) | text | - | omni:csv/change-csv-separator/service.ts (pure fn) | S |  |
| 2 | /omni/csv/csv-rows-to-columns | T1 Text | text | text(sep), select(mode) | text | - | omni:csv/csv-rows-to-columns/service.ts (pure fn) | S |  |
| 3 | /omni/csv/csv-to-tsv | T1 Text | text | text, toggle | text | - | omni:csv/csv-to-tsv/service.ts (pure fn) | S |  |
| 4 | /omni/csv/csv-to-xml | T1 Text | text | text(row/root tag), toggle(header) | text | - | omni:csv/csv-to-xml/service.ts (pure fn) | M | covered by csv-to-data (XML target) |
| 5 | /omni/csv/csv-to-yaml | T1 Text | text | text, toggle | text | - | omni:csv/csv-to-yaml/service.ts (pure fn) | M | covered by csv-to-data (YAML target) |
| 6 | /omni/csv/find-incomplete-csv-records | T1 Text | text | text(sep), toggle | text | - | omni:csv/find-incomplete-csv-records/service.ts (pure fn) | S |  |
| 7 | /omni/csv/insert-csv-columns | T1 Text | text | text, select(position), number | text | - | omni:csv/insert-csv-columns/service.ts (pure fn) | S |  |
| 8 | /omni/csv/swap-csv-columns | T1 Text | text | text, number(col idx) x2, toggle | text | - | omni:csv/swap-csv-columns/service.ts (pure fn) | S |  |
| 9 | /omni/csv/transpose-csv | T1 Text | text | text(sep), select | text | - | omni:csv/transpose-csv/service.ts (pure fn) | S |  |
| 10 | /omni/csv/tsv-to-json | T1 Text | text (code editor) | text(sep), toggle(header) | text(JSON) | - | omni:csv/tsv-to-json/service.ts (pure fn) | M | partial: csv-to-json |
| 11 | /omni/converters/audio-converter | T2 Batch | 1 audio/video file | select(format) | 1 file | ffmpeg.wasm | omni:converters/audio-converter/service.ts (pure fn) | S |  |
| 12 | /omni/converters/video-to-gif | T2 Batch | 1 video | number(start,end,fps,width) | 1 GIF | ffmpeg.wasm | omni:converters/video-to-gif/service.ts (pure fn) | M |  |
| 13 | /omni/audio/change-speed | T2 Batch | 1 audio | number(speed) | 1 file | ffmpeg.wasm | omni:audio/change-speed/service.ts (pure fn) | S |  |
| 14 | /omni/audio/extract-audio | T2 Batch | 1 video | select(format) | 1 audio | ffmpeg.wasm | omni:audio/extract-audio/service.ts (pure fn) | S |  |
| 15 | /omni/audio/loop | T2 Batch | 1 audio | number(loops) | 1 file | ffmpeg.wasm | omni:audio/loop-audio/service.ts (pure fn) | S |  |
| 16 | /omni/audio/merge-audio | T3 Merge | many audio (ordered) | - | 1 file | ffmpeg.wasm | omni:audio/merge-audio/service.ts (pure fn) | M |  |
| 17 | /omni/audio/trim | T2 Batch | 1 audio (preview) | text(start,end time) | 1 file | ffmpeg.wasm | omni:audio/trim/service.ts (pure fn) | S |  |
| 18 | /omni/video/add-audio | T2 Batch | 1 video + 1 audio (2 slots) | select(mode), number(offset), slider(volume) | 1 video | ffmpeg.wasm | omni:video/add-audio/service.ts (pure fn) | M |  |
| 19 | /omni/video/change-speed | T2 Batch | 1 video | slider(speed) | 1 video | ffmpeg.wasm | omni:video/change-speed/service.ts (pure fn) | S |  |
| 20 | /omni/video/compress | T2 Batch | 1 video | slider(quality/CRF) | 1 video | ffmpeg.wasm | omni:video/compress/service.ts (pure fn) | S |  |
| 21 | /omni/video/crop-video | T5 Visual | 1 video + rect overlay | rect selection (x,y,w,h) | 1 video | ffmpeg.wasm; interactive crop rect over video | omni:video/crop-video/service.ts (pure; crop UI = DOM) | M |  |
| 22 | /omni/video/flip | T2 Batch | 1 video | select(h/v) | 1 video | ffmpeg.wasm | omni:video/flip/service.ts (pure fn) | S |  |
| 23 | /omni/gif/change-speed | T2 Batch | 1 GIF | slider(speed) | 1 GIF | ffmpeg.wasm | omni:video/gif/change-speed/service.ts (pure fn) | S |  |
| 24 | /omni/gif/images-to-gif | T3 Merge | many images (ordered) | number(delay), radio(size mode), number | 1 GIF | ffmpeg.wasm | omni:video/gif/images-to-gif/service.ts (pure fn) | M |  |
| 25 | /omni/video/loop | T2 Batch | 1 video | number(loops) | 1 video | ffmpeg.wasm | omni:video/loop/service.ts (pure fn) | S |  |
| 26 | /omni/video/merge-video | T3 Merge | many videos (ordered) | - | 1 video | ffmpeg.wasm | omni:video/merge-video/service.ts (pure fn) | M |  |
| 27 | /omni/video/resize | T2 Batch | 1 video | number(w,h) | 1 video | ffmpeg.wasm | omni:video/resize/service.ts (pure fn) | S |  |
| 28 | /omni/video/rotate | T2 Batch | 1 video | select(angle) | 1 video | ffmpeg.wasm | omni:video/rotate/service.ts (pure fn) | S |  |
| 29 | /omni/video/trim | T2 Batch | 1 video (preview) | text(start,end) | 1 video | ffmpeg.wasm | omni:video/trim/service.ts (pure fn) | S |  |
| 30 | /omni/number/arithmetic-sequence | T1 Text | none (options only) | number(first,step,count), text(sep) | text | - | omni:number/arithmetic-sequence/service.ts (pure fn) | S |  |
| 31 | /omni/number/generate | T1 Text | none (options only) | number(min,max,count), text(sep) | text | - | omni:number/generate/service.ts (pure fn) | S | partial: random-numbers-generator |
| 32 | /omni/number/number-to-words | T1 Text | text | toggle | text | to-words (npm) | omni:number/number-to-words/service.ts (pure fn) | S |  |
| 33 | /omni/number/sum | T1 Text | text | toggle(sep, ignore NaN) | text | - | omni:number/sum/service.ts (pure fn) | S |  |
| 34 | /omni/pdf/pdf-to-epub | T2 Batch | 1 PDF | - | 1 EPUB | pdfjs-dist, jszip (both in Virki) | omni:pdf/pdf-to-epub/service.ts (pure fn) | M |  |
| 35 | /omni/list/duplicate | T1 Text | text | text(sep), radio, toggle | text | - | omni:list/duplicate/service.ts (pure fn) | S | partial: duplicate-line-finder |
| 36 | /omni/list/find-most-popular | T1 Text | text | text, select, toggle | text | - | omni:list/find-most-popular/service.ts (pure fn) | S |  |
| 37 | /omni/list/chunk | T1 Text | text | number(size), text(sep) | text | - | omni:list/group/service.ts (pure fn) | S |  |
| 38 | /omni/list/rotate | T1 Text | text | number(steps), radio(direction) | text | - | omni:list/rotate/service.ts (pure fn) | S |  |
| 39 | /omni/list/shuffle | T1 Text | text | text(sep) | text | - | omni:list/shuffle/service.ts (pure fn) | S | partial: random-line-picker |
| 40 | /omni/list/truncate | T1 Text | text | number(count), radio(start/end) | text | - | omni:list/truncate/service.ts (pure fn) | S |  |
| 41 | /omni/list/unwrap | T1 Text | text | text(left,right), toggle | text | - | omni:list/unwrap/service.ts (pure fn) | S |  |
| 42 | /omni/list/wrap | T1 Text | text | text(left,right), toggle | text | - | omni:list/wrap/service.ts (pure fn) | S |  |
| 43 | /omni/string/censor | T1 Text | text | text(words), select(replace mode), toggle | text | - | omni:string/censor/service.ts (pure fn) | S | partial: sensitive-data-masker |
| 44 | /omni/string/create-palindrome | T1 Text | text | toggle | text | - | omni:string/create-palindrome/service.ts (pure fn) | S |  |
| 45 | /omni/string/email-extractor | T1 Text | text | toggle(dedupe) | text | - | omni:string/email-extractor/service.ts (pure fn) | S |  |
| 46 | /omni/string/extract-substring | T1 Text | text | number(start,len), toggle | text | - | omni:string/extract-substring/service.ts (pure fn) | S |  |
| 47 | /omni/string/hidden-character-detector | T1 Text | text | - | text + highlighted rich result | - | omni:string/hidden-character-detector/service.ts (pure fn) | M |  |
| 48 | /omni/string/join | T1 Text | text | text(sep), toggle | text | - | omni:string/join/service.ts (pure fn) | S |  |
| 49 | /omni/string/palindrome | T1 Text | text (live) | - | boolean/text (live, no run button) | - | omni:string/palindrome/service.ts (pure fn) | S |  |
| 50 | /omni/string/randomize-case | T1 Text | text | - | text | - | omni:string/randomize-case/service.ts (pure fn) | S |  |
| 51 | /omni/string/repeat | T1 Text | text | number, text(sep) | text | - | omni:string/repeat/service.ts (pure fn) | S |  |
| 52 | /omni/string/reverse | T1 Text | text | toggle(keep words) | text | - | omni:string/reverse/service.ts (pure fn) | S |  |
| 53 | /omni/string/rot13 | T1 Text | text | - | text | - | omni:string/rot13/service.ts (pure fn) | S |  |
| 54 | /omni/string/rotate | T1 Text | text | number, toggle(direction) | text | - | omni:string/rotate/service.ts (pure fn) | S |  |
| 55 | /omni/string/split | T1 Text | text | text(sep), radio(mode) | text | - | omni:string/split/service.ts (pure fn) | S |  |
| 56 | /omni/string/table-text-converter | T1 Text | text | select(from/to: csv,json,md,html,ascii...) | text | - | omni:string/table-text-converter/service.ts (pure fn) | M |  |
| 57 | /omni/string/truncate | T1 Text | text | number, toggle | text | - | omni:string/truncate/service.ts (pure fn) | S |  |
| 58 | /omni/image-generic/change-colors | T5 Visual | 1 image | color(from), color(to), number(similarity) | 1 PNG | canvas (no lib) | omni:image/generic/change-colors/service.ts (pure fn) | M |  |
| 59 | /omni/image-generic/change-opacity | T5 Visual | 1 image | slider/number(opacity), select(mode), color | 1 PNG | canvas | omni:image/generic/change-opacity/service.ts (pure fn) | M |  |
| 60 | /omni/image-generic/compress | T2 Batch | many images | number(max size MB, quality) | file or zip | browser-image-compression, jszip | omni:image/generic/compress/service.ts (pure fn) | S |  |
| 61 | /omni/image-generic/create-transparent | T5 Visual | 1 image + eyedropper | color(picker), number(tolerance) | 1 PNG | canvas | omni:image/generic/create-transparent/index.tsx (logic inside component, canvas) | M |  |
| 62 | /omni/image-generic/editor | Custom | 1 image | full editor (filerobot) | 1 image | react-filerobot-image-editor (React only, no Vue port) | none - third-party React widget | L |  |
| 63 | /omni/image-generic/rotate | T2 Batch | 1 image | select/number(angle) | 1 image | ffmpeg.wasm (uses ffmpeg even for images; canvas simpler) | omni:image/generic/rotate/service.ts (pure fn) | S |  |
| 64 | /omni/image-generic/split-to-pages | T2 Batch | 1 image | select(page size), number(padding), scale | 1 PDF | pdf-lib | omni:image/generic/split/service.ts (pure fn) | M |  |
| 65 | /omni/time/check-leap-years | T1 Text | text | - | text | - | omni:time/check-leap-years/service.ts (pure fn) | S |  |
| 66 | /omni/time/discord-timestamp | T1 Text | text | select(style), toggle | text | - | omni:time/discord-timestamp/service.ts (pure fn) | S |  |
| 67 | /omni/time/truncate-clock-time | T1 Text | text | toggle | text | - | omni:time/truncate-clock-time/service.ts (pure fn) | S |  |

## BentoPDF (112)

| # | Path | Template | Input | Options | Output | Heavy deps | Logic source (bentopdf:src/js/...) | Effort | Virki overlap |
|---|---|---|---|---|---|---|---|---|---|
| 1 | /pdf/pdf-workflow | Custom | none (node graph; files per node) | visual node editor | file(s) | src/js/workflow/* | workflow/engine.ts + nodes/* (partly reusable); editor.ts = DOM | L |  |
| 2 | /pdf/pdf-multi-tool | Custom | many files (PDF + images) | page grid + per-page tools (merge/split/rotate/delete/dup/blank) | 1 PDF | bentopdf-viewer (pdfium), pdf-lib | pdf-multi-tool.ts (392) + utils/multi-tool-file-input.ts; superset of T4 | L |  |
| 3 | /pdf/merge-pdf | T3 Merge | many PDFs (ordered, thumbnails per file) | toggle(retain labels, remove dup fonts) | 1 PDF | cpdf (+merge.worker), pdfjs-dist, sortablejs | utils/merge-cpdf.ts (pure, cpdf); page = DOM | M | pdf-concat |
| 4 | /pdf/split-pdf | T4 Pages | 1 PDF + thumbs | select(mode: range/even-odd/every-N/bookmarks), text(page-range), number, radio(combine/separate) | PDF or zip | cpdf, qpdf (decrypt), jszip, pdfjs | utils/split-pdf-helpers.ts (pure); page = DOM | M |  |
| 5 | /pdf/compress-pdf | T2 Batch | many PDFs | select(level), number(target size), hyper presets | PDF or zip + size report | hyper-compress-wasm (3MB, worker) | utils/compress.ts (pure; compressWithHyper) | M | pdf-compressor |
| 6 | /pdf/edit-pdf | T7 Viewer | 1 PDF | embedded viewer toolbar (annotate, redact, shapes, search) | 1 PDF | bentopdf-viewer (pdfium wasm 3MB), freetext-* utils | edit-pdf-page.ts mounts vendor/bentopdf-viewer; utils/freetext-*.ts | L |  |
| 7 | /pdf/jpg-to-pdf | T3 Merge | many images (ordered) | select(quality) | 1 PDF | pymupdf, image-compress | utils/image-compress.ts (canvas); mixed with DOM - rewrite on pymupdf or pdf-lib | S |  |
| 8 | /pdf/sign-pdf | T7 Viewer | 1 PDF + signature draw/type/upload | toggle(flatten), signature tools in viewer | 1 PDF | pdfjs-viewer iframe, pdf-lib | utils/flatten-annotations.ts (pure); page = DOM+iframe | L |  |
| 9 | /pdf/crop-pdf | T5 Visual | 1 PDF + page canvas w/ crop rect | toggle(destructive, apply to all), rect per page | 1 PDF | cropperjs (in Virki), pdf-lib, pdfjs | mixed with DOM - rewrite on pdf-lib + cropperjs | M |  |
| 10 | /pdf/organize-pdf | T4 Pages | 1 PDF + thumbs (drag reorder, duplicate, delete) | text(page order) | 1 PDF | pdf-lib, pdfjs, sortablejs | logic/duplicate-organize.ts (pure); page = DOM | M |  |
| 11 | /pdf/delete-pages | T4 Pages | 1 PDF + thumbs | text(pages to delete) | 1 PDF | pdf-lib, pdfjs | utils/pdf-operations.ts (page-range parsing) | S |  |
| 12 | /pdf/bookmark | Custom | 1 PDF + page view | tree editor, csv/json import, batch style, colors | 1 PDF | pdf-lib, pdfjs, sortablejs | logic/bookmark-pdf.ts (2386 lines, DOM-heavy) | L |  |
| 13 | /pdf/table-of-contents | T2 Batch | 1 PDF | text(title), select(font,size), toggle(add bookmark) | 1 PDF | cpdf (+worker) | mixed with DOM - rewrite on cpdf; logic/table-of-contents.ts + public/workers/table-of-contents.worker.js | M |  |
| 14 | /pdf/page-numbers | T2 Batch | 1 PDF | select(position, format), number(size), color | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 15 | /pdf/add-page-labels | T2 Batch | 1 PDF | rule list (range,style,prefix,start), toggle(remove) | 1 PDF | cpdf | utils/page-labels.ts (pure, cpdf) | M |  |
| 16 | /pdf/bates-numbering | T2 Batch | many PDFs | select(preset,padding,position,font), text(template), number(start), color | zip or PDF | pdf-lib, jszip | mixed with DOM - rewrite on pdf-lib | M |  |
| 17 | /pdf/add-watermark | T5 Visual | 1 PDF + page preview | text|image, number(size), color, range(opacity,angle,tile gap), page-range | 1 PDF | pdf-lib, pdfjs | utils/pdf-operations.ts (parts); mixed with DOM - rewrite on pdf-lib | M |  |
| 18 | /pdf/header-footer | T2 Batch | 1 PDF | text x6 (L/C/R header+footer), number(size), color, page-range | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 19 | /pdf/invert-colors | T2 Batch | 1 PDF | - | 1 PDF (rasterized) | pdfjs render + pdf-lib | utils/image-effects.ts (canvas) | S |  |
| 20 | /pdf/scanner-effect | T5 Visual | 1 PDF + live preview | toggle(gray,border), range x8 (rotate, brightness, contrast, blur, noise, yellowish, resolution) | 1 PDF | pdfjs + canvas + pdf-lib | utils/image-effects.ts (scanner effect; canvas) | M |  |
| 21 | /pdf/adjust-colors | T5 Visual | 1 PDF + live preview | range x8 (brightness, contrast, saturation, hue, temp, tint, gamma, sepia) | 1 PDF | pdfjs + canvas + pdf-lib | utils/image-effects.ts (color adjust) | M |  |
| 22 | /pdf/background-color | T2 Batch | 1 PDF | color | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 23 | /pdf/text-color | T2 Batch | 1 PDF | color | 1 PDF | pdf-lib, pdfjs (content stream edit) | utils/pdf-content-tokens.ts (pure); mixed with DOM - rewrite on pdf-lib | M |  |
| 24 | /pdf/add-stamps | T7 Viewer | 1 PDF + stamp tools in viewer | text(username), stamp picker | 1 PDF | pdfjs-annotation-viewer (iframe) | logic/add-stamps.ts (DOM+iframe) | M |  |
| 25 | /pdf/remove-annotations | T2 Batch | 1 PDF | - | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 26 | /pdf/form-filler | T7 Viewer | 1 PDF (forms) | native form fields in viewer | 1 PDF | pdfjs-viewer/form-viewer.html iframe | form-filler-page.ts (DOM+iframe) | M |  |
| 27 | /pdf/form-creator | Custom | 1 PDF (or blank) + page canvas | drag-drop field designer (text, checkbox, radio, dropdown, sig), grid, page size | 1 PDF | pdf-lib, pdfjs, dompurify | logic/form-creator.ts + form-creator-extraction.ts (3189 lines, DOM) | L |  |
| 28 | /pdf/remove-blank-pages | T4 Pages | 1 PDF + thumbs of detected blanks | range(sensitivity) | 1 PDF | pdf-lib, pdfjs canvas | mixed with DOM - rewrite on pdf-lib + canvas pixel test | M |  |
| 29 | /pdf/image-to-pdf | T3 Merge | many images (ordered) | select(quality) | 1 PDF | pymupdf, image-compress | utils/images-to-pdf-lib.ts, utils/image-input-utils.ts | S |  |
| 30 | /pdf/png-to-pdf | T3 Merge | many PNG (ordered) | select(quality) | 1 PDF | pdf-lib | utils/images-to-pdf-lib.ts + mixed with DOM - rewrite on pdf-lib | S |  |
| 31 | /pdf/webp-to-pdf | T3 Merge | many WebP (ordered) | select(quality) | 1 PDF | pdf-lib | utils/images-to-pdf-lib.ts + mixed with DOM - rewrite on pdf-lib | S |  |
| 32 | /pdf/svg-to-pdf | T3 Merge | many SVG (ordered) | select(quality) | 1 PDF | pdf-lib | utils/images-to-pdf-lib.ts + mixed with DOM - rewrite on pdf-lib | S |  |
| 33 | /pdf/bmp-to-pdf | T3 Merge | many BMP (ordered) | - | 1 PDF | pdf-lib | utils/images-to-pdf-lib.ts + mixed with DOM - rewrite on pdf-lib | S |  |
| 34 | /pdf/heic-to-pdf | T3 Merge | many HEIC (ordered) | - | 1 PDF | heic2any (Virki has heic-convert), pdf-lib | mixed with DOM - rewrite on pdf-lib | S | heic-converter (partial) |
| 35 | /pdf/tiff-to-pdf | T3 Merge | many TIFF (ordered) | select(quality) | 1 PDF | tiff (npm), pdf-lib | utils/tiff-utils.ts (pure) | S |  |
| 36 | /pdf/txt-to-pdf | T1 Text | text area OR txt files | select(font,page size), number(size), color | 1 PDF | pymupdf | mixed with DOM - rewrite on pymupdf (or pdf-lib+fontkit) | M |  |
| 37 | /pdf/markdown-to-pdf | T1 Text | markdown editor + live preview | editor toolbar, page options | 1 PDF | markdown-it, plugins | utils/markdown-editor.ts + logic/md-to-pdf.ts (95) | M |  |
| 38 | /pdf/json-to-pdf | T2 Batch | many JSON files | - | zip/PDFs | cpdf (+json-to-pdf.worker), jszip | public/workers/json-to-pdf.worker.js (pure worker) | M |  |
| 39 | /pdf/odt-to-pdf | T2 Batch | many .odt | - | PDF or zip | libreoffice-wasm (75MB) | utils/libreoffice-loader.ts (pure) | S |  |
| 40 | /pdf/csv-to-pdf | T2 Batch | many CSV | - | PDF | pdf-lib | utils/csv-to-pdf.ts (pure) | S |  |
| 41 | /pdf/rtf-to-pdf | T2 Batch | many .rtf | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 42 | /pdf/word-to-pdf | T2 Batch | many .doc/.docx/.odt/.rtf | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 43 | /pdf/excel-to-pdf | T2 Batch | many .xls/.xlsx/.ods/.csv | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 44 | /pdf/powerpoint-to-pdf | T2 Batch | many .ppt/.pptx/.odp | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 45 | /pdf/wpd-to-pdf | T2 Batch | many .wpd | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 46 | /pdf/wps-to-pdf | T2 Batch | many .wps | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 47 | /pdf/pages-to-pdf | T2 Batch | many .pages | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 48 | /pdf/odg-to-pdf | T2 Batch | many .odg | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 49 | /pdf/ods-to-pdf | T2 Batch | many .ods | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 50 | /pdf/odp-to-pdf | T2 Batch | many .odp | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 51 | /pdf/pub-to-pdf | T2 Batch | many .pub | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 52 | /pdf/vsd-to-pdf | T2 Batch | many .vsd/.vsdx | - | PDF or zip | libreoffice-wasm (75MB, worker) | utils/libreoffice-loader.ts (pure) | S |  |
| 53 | /pdf/xps-to-pdf | T2 Batch | many .xps/.oxps | - | PDF or zip | pymupdf | utils/xps-repair.ts (pure) + pymupdf-loader.ts | S |  |
| 54 | /pdf/mobi-to-pdf | T2 Batch | many .mobi | - | PDF or zip | pymupdf | utils/pymupdf-loader.ts (pure) | S |  |
| 55 | /pdf/epub-to-pdf | T2 Batch | many .epub | - | PDF or zip | pymupdf | utils/pymupdf-loader.ts (pure) | S |  |
| 56 | /pdf/fb2-to-pdf | T2 Batch | many .fb2 | - | PDF or zip | pymupdf | utils/pymupdf-loader.ts (pure) | S |  |
| 57 | /pdf/cbz-to-pdf | T2 Batch | many .cbz/.cbr | - | PDF or zip | pymupdf, jszip, pdf-lib | mixed with DOM - rewrite on jszip+pdf-lib; logic/cbz-to-pdf-page.ts (433) | M |  |
| 58 | /pdf/xml-to-pdf | T2 Batch | many .xml | - | PDF or zip | pdf-lib | utils/xml-to-pdf.ts (pure, 282) | S |  |
| 59 | /pdf/psd-to-pdf | T2 Batch | many .psd | - | PDF or zip | pymupdf | pymupdf-loader.ts | S |  |
| 60 | /pdf/email-to-pdf | T2 Batch | many .eml/.msg | select(page size), toggle(cc/bcc, attachments) | PDF or zip | pymupdf | logic/email-to-pdf.ts (340, no DOM - reusable) | M |  |
| 61 | /pdf/pdf-to-jpg | T2 Batch | 1 PDF | range(quality) | zip of images (N pages) | pdfjs-dist, jszip | mixed with DOM - rewrite on pdfjs canvas (~20-line render loop) | S |  |
| 62 | /pdf/pdf-to-png | T2 Batch | 1 PDF | range(scale) | zip of images (N pages) | pdfjs-dist, jszip | mixed with DOM - rewrite on pdfjs canvas (~20-line render loop) | S |  |
| 63 | /pdf/pdf-to-webp | T2 Batch | 1 PDF | range(quality) | zip of images (N pages) | pdfjs-dist, jszip | mixed with DOM - rewrite on pdfjs canvas (~20-line render loop) | S |  |
| 64 | /pdf/pdf-to-bmp | T2 Batch | 1 PDF | - | zip of images (N pages) | pdfjs-dist, jszip | mixed with DOM - rewrite on pdfjs canvas (~20-line render loop) | S |  |
| 65 | /pdf/pdf-to-tiff | T2 Batch | 1 PDF | range(dpi), select(compression,color), toggle(multipage) | TIFF or zip | pdfjs, wasm-vips, jszip | mixed with DOM - rewrite on wasm-vips | M |  |
| 66 | /pdf/pdf-to-cbz | T2 Batch | 1 PDF | select(format), range(quality,scale), toggle(gray,manga,metadata), text x7, number | 1 CBZ | pdfjs, jszip | utils/comic-info.ts (pure ComicInfo.xml) | M |  |
| 67 | /pdf/pdf-to-svg | T2 Batch | many PDFs | - | SVG or zip | pymupdf, jszip | pymupdf-loader.ts | S |  |
| 68 | /pdf/pdf-to-csv | T2 Batch | 1 PDF | - | CSV | pymupdf | mixed with DOM - rewrite on pymupdf (table detect) | M |  |
| 69 | /pdf/pdf-to-excel | T2 Batch | 1 PDF | - | XLSX | pymupdf, xlsx (Virki has) | mixed with DOM - rewrite on pymupdf+xlsx | M |  |
| 70 | /pdf/pdf-to-greyscale | T2 Batch | 1 PDF | - | 1 PDF (rasterized) | pdfjs, canvas, pdf-lib | utils/image-effects.ts | S |  |
| 71 | /pdf/pdf-to-json | T2 Batch | many PDFs | - | JSON zip | cpdf (+pdf-to-json.worker) | public/workers/pdf-to-json.worker.js | S |  |
| 72 | /pdf/pdf-to-word | T2 Batch | many PDFs | - | DOCX | ghostscript, pymupdf | mixed with DOM - rewrite on pymupdf (+gs); heavy | L |  |
| 73 | /pdf/extract-images | T4 Pages | many PDFs (+image thumbs grid) | - | images zip | pymupdf | mixed with DOM - rewrite on pymupdf (extract by xref); Virki alt: pdfjs operator list | M |  |
| 74 | /pdf/pdf-to-markdown | T2 Batch | many PDFs | toggle(include images) | MD or zip | pymupdf (pymupdf4llm) | logic/pdf-to-markdown.ts (38, pure) + pymupdf-loader.ts | M | pdf-text-extractor (partial) |
| 75 | /pdf/prepare-pdf-for-ai | T2 Batch | many PDFs | - | JSON/MD for LLM | pymupdf | mixed with DOM - rewrite on pymupdf | M |  |
| 76 | /pdf/ocr-pdf | T2 Batch | 1 PDF | select(lang, resolution, whitelist preset), toggle(binarize, embed fonts), text(whitelist) | searchable PDF + text pane | tesseract.js (Virki has), pdfjs, pdf-lib, hocr | utils/ocr.ts + utils/hocr-transform.ts (pure); tesseract-runtime.ts | L |  |
| 77 | /pdf/alternate-merge | T3 Merge | many PDFs (ordered) | toggle(retain labels) | 1 PDF | cpdf (+worker) | utils/alternate-merge.ts (pure, 59) | S |  |
| 78 | /pdf/duplex-collate | T4 Pages | 1 PDF + thumbs | number(split page, pages/doc), select(back order), toggle(group) | PDF or zip | pdf-lib, jszip | mixed with DOM - rewrite on pdf-lib | M |  |
| 79 | /pdf/overlay-pdf | T2 Batch | 2 PDFs (base + overlay slots) | select(mode), text(page-range), toggle(repeat) | 1 PDF | qpdf | mixed with DOM - rewrite on qpdf (--overlay/--underlay) | M |  |
| 80 | /pdf/add-attachments | T2 Batch | 1 PDF + many attachment files | text(page range) | 1 PDF | cpdf (+worker) | public/workers/add-attachments.worker.js | M |  |
| 81 | /pdf/extract-attachments | T6 Inspect | many PDFs | -(list + download) | files zip | cpdf (+worker), jszip | public/workers/extract-attachments.worker.js | M |  |
| 82 | /pdf/edit-attachments | T6 Inspect | 1 PDF | list: remove/rename | 1 PDF | cpdf (+worker) | public/workers/edit-attachments.worker.js | M |  |
| 83 | /pdf/pdf-layers | T6 Inspect | 1 PDF | layer list toggle/rename/add | 1 PDF | pymupdf | mixed with DOM - rewrite on pymupdf (OCG API) | M |  |
| 84 | /pdf/extract-tables | T6 Inspect | 1 PDF | -(table preview) | CSV/JSON zip | pymupdf, jszip | mixed with DOM - rewrite on pymupdf | M |  |
| 85 | /pdf/divide-pages | T2 Batch | 1 PDF | text(page-range), select(split type v/h) | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 86 | /pdf/add-blank-page | T2 Batch | 1 PDF | number(position,count) | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 87 | /pdf/reverse-pages | T2 Batch | many PDFs | - | PDF or zip | pdf-lib, jszip | mixed with DOM - rewrite on pdf-lib | S |  |
| 88 | /pdf/rotate-pdf | T4 Pages | 1 PDF + thumbs (per-page rotate) | buttons(rotate all left/right) | 1 PDF | pdf-lib, pdfjs | utils/pdf-operations.ts + utils/rotation-state.ts | S |  |
| 89 | /pdf/rotate-custom | T4 Pages | 1 PDF + thumbs | number(angle per page/batch) | 1 PDF | pdf-lib, pdfjs | utils/rotation-utils.ts (17 lines) | M |  |
| 90 | /pdf/n-up-pdf | T2 Batch | 1 PDF | select(pages/sheet, size, orientation), toggle(margins,border), color | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | M |  |
| 91 | /pdf/pdf-booklet | T4 Pages | 1 PDF + thumbs preview | select(paper size) | 1 PDF | pdf-lib, pdfjs | mixed with DOM - rewrite on pdf-lib | M |  |
| 92 | /pdf/combine-single-page | T2 Batch | 1 PDF | select(orientation), number(spacing), color(bg), toggle(separator), number, color | 1 PDF | pdf-lib, pdfjs | mixed with DOM - rewrite on pdf-lib | M |  |
| 93 | /pdf/view-metadata | T6 Inspect | 1 PDF | -(read-only table) | display | pdfjs/pdf-lib | mixed with DOM - rewrite on pdfjs getMetadata | S |  |
| 94 | /pdf/edit-metadata | T6 Inspect | 1 PDF | text x6, datetime x2, custom fields | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 95 | /pdf/pdf-to-zip | T2 Batch | many PDFs | - | 1 zip | jszip | mixed with DOM - rewrite on jszip (trivial) | S |  |
| 96 | /pdf/compare-pdfs | Custom | 2 PDFs | toggle(overlay, sync scroll, ocr), range(opacity) | visual diff + export PDF | pdfjs, js/compare worker, tesseract opt. | js/compare/engine/* + reporting/* (pure, worker); ui = DOM | L |  |
| 97 | /pdf/posterize-pdf | T5 Visual | 1 PDF + grid overlay preview | number(rows,cols,overlap), select(size,orientation,units), page-range | 1 PDF | pdf-lib, pdfjs | mixed with DOM - rewrite on pdf-lib | M |  |
| 98 | /pdf/pdf-to-pdfa | T2 Batch | many PDFs | select(PDF/A level), toggle(pre-flatten) | PDF or zip | ghostscript (Virki has), pymupdf | utils/ghostscript-loader.ts (602, mostly pure) | M |  |
| 99 | /pdf/fix-page-size | T2 Batch | 1 PDF | select(target size, orientation, units), number(custom w/h), color(bg) | 1 PDF | pdf-lib | utils/pdf-operations.ts (fixPageSize) | S |  |
| 100 | /pdf/linearize-pdf | T2 Batch | many PDFs | - | PDF or zip | qpdf (Virki has) | utils/helpers.ts initializeQpdf | S | pdf-linearize |
| 101 | /pdf/page-dimensions | T6 Inspect | 1 PDF | select(units) | table (read-only) | pdfjs/pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 102 | /pdf/remove-restrictions | T2 Batch | 1 PDF | text(owner password) | 1 PDF | qpdf | mixed with DOM - rewrite on qpdf | S | pdf-unlock |
| 103 | /pdf/repair-pdf | T2 Batch | many PDFs | - | PDF or zip | qpdf | logic/repair-pdf.ts (152, no DOM) | S |  |
| 104 | /pdf/rasterize-pdf | T2 Batch | many PDFs | select(dpi, format), toggle(gray) | PDF or zip | pymupdf | mixed with DOM - rewrite on pymupdf (or pdfjs+pdf-lib) | M |  |
| 105 | /pdf/deskew-pdf | T2 Batch | many PDFs | select(threshold, dpi) | PDF or zip | pymupdf | mixed with DOM - rewrite on pymupdf (algorithm in python bundle) | L |  |
| 106 | /pdf/font-to-outline | T2 Batch | many PDFs | - | PDF or zip | ghostscript, jszip | utils/ghostscript-dynamic-loader.ts | M |  |
| 107 | /pdf/sanitize-pdf | T2 Batch | 1 PDF | 10 toggles (flatten forms, remove metadata/js/embedded/layers/links/fonts...) | 1 PDF | pdf-lib | utils/sanitize.ts (1051, pure) - best reusable | M |  |
| 108 | /pdf/flatten-pdf | T2 Batch | many PDFs | - | PDF or zip | pdf-lib, jszip | utils/flatten-annotations.ts (pure) | S |  |
| 109 | /pdf/remove-metadata | T2 Batch | 1 PDF | - | 1 PDF | pdf-lib | mixed with DOM - rewrite on pdf-lib | S |  |
| 110 | /pdf/change-permissions | T2 Batch | 1 PDF | password x3, 7 toggles (print, copy, modify...) | 1 PDF | qpdf | mixed with DOM - rewrite on qpdf (--encrypt flags) | M | pdf-encrypt |
| 111 | /pdf/digital-sign-pdf | T5 Visual | 1 PDF + .pfx/.p12 cert (+ sig image) | password, text x3, toggle(visible), file(image), page select, number x5 (x,y,w,h) | 1 signed PDF | node-forge (Virki has), pdf-lib | logic/digital-sign-pdf.ts (455, partly pure) | L |  |
| 112 | /pdf/validate-signature-pdf | T6 Inspect | 1 PDF (+ optional trust cert) | file(cert) | report (read-only) | node-forge (Virki has) | logic/validate-signature-pdf.ts (1265, no DOM - reusable) | M | pdf-signature-checker |

## Overlap with native Virki tools
- OmniTools: csv-to-xml, csv-to-yaml (csv-to-data), tsv-to-json (partial, csv-to-json), number/generate (random-numbers-generator), list/duplicate (duplicate-line-finder), list/shuffle (random-line-picker), string/censor (sensitive-data-masker). All "partial" except the csv-to-data pair; Omni versions are text-in, Virki versions often file-in.
- BentoPDF: merge-pdf (pdf-concat, qpdf, has per-file page ranges), compress-pdf (pdf-compressor, ghostscript), linearize-pdf (pdf-linearize), remove-restrictions (pdf-unlock), change-permissions (pdf-encrypt), validate-signature-pdf (pdf-signature-checker), pdf-to-markdown (pdf-text-extractor, partial), heic-to-pdf (heic-converter, partial). Also image-generic rotate/compress vs image-resizer/image-converter/crop-image; video-to-gif vs gif-to-mp4 (opposite direction, no overlap).

## Shared libs / loaders worth extracting once
1. File-processing runtime: one `useFileJob` (input list, progress, cancel, error, outputs, auto-zip via jszip, download naming/dedupe). Replaces ~170 page scripts' showLoader/downloadFile/state boilerplate. Bento refs: utils/helpers.ts, deduplicate-filename.ts, ui.ts.
2. wasm loader registry (lazy, cached, worker-isolated, progress): pymupdf (CDN npm @bentopdf/pymupdf-wasm, ~25 tools), libreoffice-wasm (75MB, 13 tools), ghostscript (3 + Virki has), cpdf (10), qpdf (~7; Virki has), ffmpeg (20 Omni; Virki has), tesseract (Virki has), hyper-compress (1), wasm-vips (1). Refs: bento utils/wasm-provider.ts, pymupdf-loader.ts, libreoffice-loader.ts, ghostscript-loader.ts, cpdf-helper.ts; omni lib/ffmpeg.ts (runFFmpegTask).
3. PDF core: loadPdfDocument (password prompt + qpdf decrypt) + pdf-lib helpers + pdfjs page renderer + thumbnail cache (utils/load-pdf-document.ts, render-utils.ts, page-preview.ts, pdf-operations.ts). Needs adding pdf-lib + @pdf-lib/fontkit (not in Virki package.json).
4. Page-range parser/serializer + sortable list component (sortablejs) used by ~30 tools (utils/pdf-operations.ts, sortable-file-list.ts).
5. Image/canvas effects (utils/image-effects.ts, image-compress.ts; omni utils/color.ts, image.ts) shared by scanner/adjust/invert/greyscale/change-colors/opacity/transparent.
Also: omni utils/csv.ts, string.ts, array.ts (T1 tools) - lift as one text-utils module.

## Surprises
- BentoPDF is AGPL-3.0: copying its logic into Virki OS (served over network) triggers AGPL obligations; OmniTools is MIT. Prefer reimplementing on MIT libs (pdf-lib, pdfjs, qpdf) or confirm license posture before reuse. (pymupdf wasm is also AGPL.)
- Bento page-logic files are almost all DOM-entangled (state.ts globals + getElementById); truly reusable pure code is limited to ~25 utils/workers (listed above). The "logic" for most tools is a 20-60 line pdf-lib routine to rewrite, not port.
- Omni services are clean pure functions (string -> string, File -> File via ffmpeg); only create-transparent and image editor lack a service.
- Omni image rotate/GIF/most image ops run through ffmpeg.wasm; canvas would be lighter.
- Omni image editor is react-filerobot-image-editor (React-only); Bento edit-pdf/pdf-multi-tool depend on vendored bentopdf-viewer (pdfium) shipped as tgz in vendor/, sign/stamps/form-filler use a pdf.js viewer iframe in public/.
- Virki already ships ffmpeg, ghostscript, qpdf, tesseract, pdfjs, heic-convert, jszip, cropperjs, node-forge, xlsx; missing: pdf-lib, pymupdf, cpdf, libreoffice (75MB), wasm-vips, hyper-compress, sortablejs.
- Bento file json lists no protect/unlock/encrypt pages; Virki already has those natively.
