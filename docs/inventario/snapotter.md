# SnapOtter: inventário de ferramentas

Total de ferramentas base (`packages/shared/src/tools/*.ts`): **172**. Presets de conversão e compressão são expansões automáticas de `TOOLS` e não entram nesta contagem.

Conferência da contagem: a soma das 26 linhas de "Onde roda" abaixo é 172, igual ao total declarado e ao número de linhas da tabela (172 ids únicos). A soma de 169 citada na auditoria da issue #1 não se reproduz; a diferença de 3 coincide com as 3 ferramentas "sharp + exiftool", que provavelmente ficaram de fora naquela soma, mas estão contadas aqui. O total também confere com o código no commit `33599eca0d87`: `packages/shared/src/tools/{audio,documents,files,image,video}.ts` têm 17 + 39 + 15 + 72 + 29 = 172 entradas `id:`. Nenhum dado precisou ser corrigido.

Licença: AGPL-3.0 (primeira linha de `LICENSE`). Conforme `LICENSING.md`, o conteúdo é AGPL-3.0 exceto `packages/enterprise/`, que tem licença comercial.

Onde roda, por ferramenta:
- backend próprio (ffmpeg): 44
- backend próprio (sharp): 40
- backend próprio (IA Python sidecar): 22
- backend próprio (qpdf): 11
- backend próprio (Python sidecar doc_*.py): 10
- backend próprio (LibreOffice): 6
- backend próprio (pdfcpu): 6
- backend próprio (JS puro): 5
- backend próprio (Pandoc): 4
- backend próprio (Ghostscript): 3
- backend próprio (sharp + exiftool): 3
- backend próprio (JS: papaparse): 2
- backend próprio (JS: fast-xml-parser): 2
- backend próprio (ffmpeg + sharp): 2
- backend próprio (JS: papaparse + exceljs): 1
- backend próprio (JS: papaparse + archiver): 1
- backend próprio (JS: js-yaml): 1
- backend próprio (JS: archiver): 1
- backend próprio (JS: yauzl): 1
- backend próprio (JS: svgo): 1
- backend próprio (JS: qrcode): 1
- backend próprio (Playwright/Chromium): 1
- backend próprio (zxing-wasm no Node + sharp): 1
- backend próprio (JS: bwip-js): 1
- backend próprio (JS: @neplex/vectorizer): 1
- backend próprio (mupdf WASM no Node + sharp): 1
- browser (execução): 0. Todo o frontend (`apps/web`) envia para `POST /api/v1/tools/...` (ou `apiToolPath`) pelo `use-tool-processor.ts`. Pré-visualizações com pdf.js, konva e wavesurfer são só visuais e não processam o resultado final.
- API externa: 0 em execução. `ocr-runtime-install.ts` baixa modelos do Hugging Face só na instalação, não em tempo de ferramenta.

| Ferramenta | Categoria | Onde roda | Evidência |
|---|---|---|---|
| Convert Audio (`convert-audio`) | Audio / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/convert-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Trim Audio (`trim-audio`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/trim-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Extract Audio (`extract-audio`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/extract-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Adjust Volume (`volume-adjust`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/volume-adjust.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Normalize Audio (`normalize-audio`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/normalize-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Fade Audio (`fade-audio`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/fade-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Reverse Audio (`reverse-audio`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/reverse-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Audio Speed (`audio-speed`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/audio-speed.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Pitch Shift (`pitch-shift`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/pitch-shift.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Audio Channels (`audio-channels`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/audio-channels.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Silence Removal (`silence-removal`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/silence-removal.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Noise Reduction (`noise-reduction`) | Audio / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/noise-reduction.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Merge Audio (`merge-audio`) | Audio / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/merge-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Split Audio (`split-audio`) | Audio / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/split-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Ringtone Maker (`ringtone-maker`) | Audio / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/ringtone-maker.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Waveform Image (`waveform-image`) | Audio / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/waveform-image.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Audio Metadata (`audio-metadata`) | Audio / Metadata | backend próprio (ffmpeg) | `apps/api/src/routes/tools/audio-metadata.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Merge PDFs (`merge-pdf`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/merge-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Split PDF (`split-pdf`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/split-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Compress PDF (`compress-pdf`) | Documents / Optimize | backend próprio (Ghostscript) | `apps/api/src/routes/tools/compress-pdf.ts`: @snapotter/doc-engine, gs* via ghostscript.ts |
| Rotate PDF (`rotate-pdf`) | Documents / Edit & Annotate | backend próprio (qpdf) | `apps/api/src/routes/tools/rotate-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Convert Document (`convert-document`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/convert-document.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| Convert Presentation (`convert-presentation`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/convert-presentation.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| Convert Spreadsheet (`convert-spreadsheet`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/convert-spreadsheet.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| Excel to PDF (`excel-to-pdf`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/excel-to-pdf.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| Word to PDF (`word-to-pdf`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/word-to-pdf.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| Extract Pages (`extract-pages`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/extract-pages.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Remove Pages (`remove-pages`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/remove-pages.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Organize PDF (`organize-pdf`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/organize-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| PDF Multi-Tool (`multi-tool-pdf`) | Documents / Organize | backend próprio (qpdf) | `apps/api/src/routes/tools/multi-tool-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Protect PDF (`protect-pdf`) | Documents / Security | backend próprio (qpdf) | `apps/api/src/routes/tools/protect-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Unlock PDF (`unlock-pdf`) | Documents / Security | backend próprio (qpdf) | `apps/api/src/routes/tools/unlock-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Repair PDF (`repair-pdf`) | Documents / Optimize | backend próprio (qpdf) | `apps/api/src/routes/tools/repair-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Web-Optimize PDF (`linearize-pdf`) | Documents / Optimize | backend próprio (qpdf) | `apps/api/src/routes/tools/linearize-pdf.ts`: @snapotter/doc-engine, qpdf* via binaries.ts/qpdf.ts |
| Grayscale PDF (`grayscale-pdf`) | Documents / Optimize | backend próprio (Ghostscript) | `apps/api/src/routes/tools/grayscale-pdf.ts`: @snapotter/doc-engine, gs* via ghostscript.ts |
| PDF/A Converter (`pdfa-convert`) | Documents / Optimize | backend próprio (Ghostscript) | `apps/api/src/routes/tools/pdfa-convert.ts`: @snapotter/doc-engine, gs* via ghostscript.ts |
| Crop PDF (`crop-pdf`) | Documents / Optimize | backend próprio (pdfcpu) | `apps/api/src/routes/tools/crop-pdf.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| Resize PDF Pages (`resize-pdf-pages`) | Documents / Optimize | backend próprio (pdfcpu) | `apps/api/src/routes/tools/resize-pdf-pages.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| Pages Per Sheet (N-up) (`nup-pdf`) | Documents / Optimize | backend próprio (pdfcpu) | `apps/api/src/routes/tools/nup-pdf.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| Booklet PDF (`booklet-pdf`) | Documents / Optimize | backend próprio (pdfcpu) | `apps/api/src/routes/tools/booklet-pdf.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| Watermark PDF (`watermark-pdf`) | Documents / Edit & Annotate | backend próprio (pdfcpu) | `apps/api/src/routes/tools/watermark-pdf.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| PDF Page Numbers (`pdf-page-numbers`) | Documents / Edit & Annotate | backend próprio (pdfcpu) | `apps/api/src/routes/tools/pdf-page-numbers.ts`: @snapotter/doc-engine, pdfcpu* via pdfcpu.ts |
| Flatten PDF (`flatten-pdf`) | Documents / Edit & Annotate | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/flatten-pdf.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| Redact PDF (`redact-pdf`) | Documents / Edit & Annotate | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/redact-pdf.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| Sign PDF (`sign-pdf`) | Documents / Edit & Annotate | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/sign-pdf.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| PDF to Text (`pdf-to-text`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/pdf-to-text.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| PDF to Markdown (`pdf-to-markdown`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/pdf-to-markdown.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| PDF to Word (`pdf-to-word`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/pdf-to-word.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| PDF Metadata (`pdf-metadata`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/pdf-metadata.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| PowerPoint to PDF (`powerpoint-to-pdf`) | Documents / Convert | backend próprio (LibreOffice) | `apps/api/src/routes/tools/powerpoint-to-pdf.ts`: @snapotter/doc-engine convertDocument -> libreoffice.ts (soffice) |
| HTML to PDF (`html-to-pdf`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/html-to-pdf.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| Markdown to Word (`markdown-to-docx`) | Documents / Convert | backend próprio (Pandoc) | `apps/api/src/routes/tools/markdown-to-docx.ts`: @snapotter/doc-engine runPandoc -> pandoc.ts |
| Markdown to HTML (`markdown-to-html`) | Documents / Convert | backend próprio (Pandoc) | `apps/api/src/routes/tools/markdown-to-html.ts`: @snapotter/doc-engine runPandoc -> pandoc.ts |
| Markdown to PDF (`markdown-to-pdf`) | Documents / Convert | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/markdown-to-pdf.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| Convert from EPUB (`epub-convert`) | Documents / Convert | backend próprio (Pandoc) | `apps/api/src/routes/tools/epub-convert.ts`: @snapotter/doc-engine runPandoc -> pandoc.ts |
| Convert to EPUB (`to-epub`) | Documents / Convert | backend próprio (Pandoc) | `apps/api/src/routes/tools/to-epub.ts`: @snapotter/doc-engine runPandoc -> pandoc.ts |
| Chart Maker (`chart-maker`) | Data & Files | backend próprio (sharp) | `apps/api/src/routes/tools/chart-maker.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| CSV to Excel (`csv-excel`) | Data & Files | backend próprio (JS: papaparse + exceljs) | `apps/api/src/routes/tools/csv-excel.ts`: lib/route de parsing/encode via papaparse + exceljs |
| CSV to JSON (`csv-json`) | Data & Files | backend próprio (JS: papaparse) | `apps/api/src/routes/tools/csv-json.ts`: lib/route de parsing/encode via papaparse |
| JSON to XML (`json-xml`) | Data & Files | backend próprio (JS: fast-xml-parser) | `apps/api/src/routes/tools/json-xml.ts`: lib/route de parsing/encode via fast-xml-parser |
| Split CSV (`split-csv`) | Data & Files | backend próprio (JS: papaparse + archiver) | `apps/api/src/routes/tools/split-csv.ts`: lib/route de parsing/encode via papaparse + archiver |
| Merge CSVs (`merge-csvs`) | Data & Files | backend próprio (JS: papaparse) | `apps/api/src/routes/tools/merge-csvs.ts`: lib/route de parsing/encode via papaparse |
| Merge Text Files (`merge-text`) | Data & Files | backend próprio (JS puro) | `apps/api/src/routes/tools/merge-text.ts`: lib/route de parsing/encode via JS puro |
| Convert YAML / JSON (`yaml-json`) | Data & Files | backend próprio (JS: js-yaml) | `apps/api/src/routes/tools/yaml-json.ts`: lib/route de parsing/encode via js-yaml |
| XML to CSV (`xml-to-csv`) | Data & Files | backend próprio (JS: fast-xml-parser) | `apps/api/src/routes/tools/xml-to-csv.ts`: lib/route de parsing/encode via fast-xml-parser |
| Convert Font (`convert-font`) | Data & Files | backend próprio (Python sidecar doc_*.py) | `apps/api/src/routes/tools/convert-font.ts`: @snapotter/doc-engine python-docs / @snapotter/ai python scripts |
| Convert Case (`convert-case`) | Data & Files | backend próprio (JS puro) | `apps/api/src/routes/tools/convert-case.ts`: lib/route de parsing/encode via JS puro |
| Proportion Calculator (`proportion-calculator`) | Data & Files | backend próprio (JS puro) | `apps/api/src/routes/tools/proportion-calculator.ts`: lib/route de parsing/encode via JS puro |
| Base64 Encode / Decode (`base64`) | Data & Files | backend próprio (JS puro) | `apps/api/src/routes/tools/base64.ts`: lib/route de parsing/encode via JS puro |
| Create ZIP (`create-zip`) | Archives | backend próprio (JS: archiver) | `apps/api/src/routes/tools/create-zip.ts`: lib/route de parsing/encode via archiver |
| Extract ZIP (`extract-zip`) | Archives | backend próprio (JS: yauzl) | `apps/api/src/routes/tools/extract-zip.ts`: lib/route de parsing/encode via yauzl |
| Resize Image (`resize`) | Essentials | backend próprio (sharp) | `apps/api/src/routes/tools/resize.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Crop Image (`crop`) | Essentials | backend próprio (sharp) | `apps/api/src/routes/tools/crop.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Rotate & Flip Image (`rotate`) | Essentials | backend próprio (sharp) | `apps/api/src/routes/tools/rotate.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Convert Image (`convert`) | Essentials | backend próprio (sharp) | `apps/api/src/routes/tools/convert.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Compress Image (`compress`) | Essentials | backend próprio (sharp) | `apps/api/src/routes/tools/compress.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Optimize for Web (`optimize-for-web`) | Optimization | backend próprio (sharp) | `apps/api/src/routes/tools/optimize-for-web.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Optimize SVG (`optimize-svg`) | Optimization | backend próprio (JS: svgo) | `apps/api/src/routes/tools/optimize-svg.ts`: lib/route de parsing/encode via svgo |
| Remove Image Metadata (`strip-metadata`) | Optimization | backend próprio (sharp + exiftool) | `apps/api/src/routes/tools/strip-metadata.ts`: sharp + lib/exiftool.ts (binário exiftool) |
| Edit Image Metadata (`edit-metadata`) | Optimization | backend próprio (sharp + exiftool) | `apps/api/src/routes/tools/edit-metadata.ts`: sharp + lib/exiftool.ts (binário exiftool) |
| Bulk Rename (`bulk-rename`) | Optimization | backend próprio (sharp) | `apps/api/src/routes/tools/bulk-rename.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image to PDF (`image-to-pdf`) | Optimization | backend próprio (sharp) | `apps/api/src/routes/tools/image-to-pdf.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Favicon Generator (`favicon`) | Optimization | backend próprio (sharp) | `apps/api/src/routes/tools/favicon.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Adjust Colors (`adjust-colors`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/adjust-colors.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Sharpen Image (`sharpening`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/sharpening.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Replace & Invert Color (`replace-color`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/replace-color.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Color Blindness Simulation (`color-blindness`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/color-blindness.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Remove Background (`remove-background`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/remove-background.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Remove GIF Background (`remove-gif-background`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/remove-gif-background.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Image Upscaling (`upscale`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/upscale.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Object Eraser (`erase-object`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/erase-object.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Extract Text from Image (OCR) (`ocr`) | Documents / Convert | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/ocr.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| PDF OCR (`ocr-pdf`) | Documents / Convert | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/ocr-pdf.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Blur Faces & PII (`blur-faces`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/blur-faces.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Smart Crop (`smart-crop`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/smart-crop.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Image Enhancement (`image-enhancement`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/image-enhancement.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Face Enhancement (`enhance-faces`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/enhance-faces.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| AI Colorization (`colorize`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/colorize.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Noise Removal (`noise-removal`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/noise-removal.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Red Eye Removal (`red-eye-removal`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/red-eye-removal.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Photo Restoration (`restore-photo`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/restore-photo.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Passport Photo (`passport-photo`) | Utilities | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/passport-photo.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Content-Aware Resize (`content-aware-resize`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/content-aware-resize.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| AI Canvas Expand (`ai-canvas-expand`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/ai-canvas-expand.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Transcribe Audio (`transcribe-audio`) | Audio / Convert | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/transcribe-audio.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Auto Subtitles (`auto-subtitles`) | Video / Subtitles | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/auto-subtitles.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| PNG Transparency Fixer (`transparency-fixer`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/transparency-fixer.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Background Replace (`background-replace`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/background-replace.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Blur Background (`blur-background`) | Enhance & AI | backend próprio (IA Python sidecar) | `apps/api/src/routes/tools/blur-background.ts`: import @snapotter/ai (bridge.ts -> packages/ai/python, requirements: rembg/onnxruntime/torch/opencv/mediapipe/faster-whisper conforme o modelo) |
| Text Watermark (`watermark-text`) | Watermark & Overlay | backend próprio (sharp) | `apps/api/src/routes/tools/watermark-text.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image Watermark (`watermark-image`) | Watermark & Overlay | backend próprio (sharp) | `apps/api/src/routes/tools/watermark-image.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Text Overlay (`text-overlay`) | Watermark & Overlay | backend próprio (sharp) | `apps/api/src/routes/tools/text-overlay.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image Composition (`compose`) | Watermark & Overlay | backend próprio (sharp) | `apps/api/src/routes/tools/compose.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Meme Generator (`meme-generator`) | Watermark & Overlay | backend próprio (sharp) | `apps/api/src/routes/tools/meme-generator.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image Info (`info`) | Utilities | backend próprio (sharp + exiftool) | `apps/api/src/routes/tools/info.ts`: sharp + lib/exiftool.ts (binário exiftool) |
| Image Compare (`compare`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/compare.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Find Duplicates (`find-duplicates`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/find-duplicates.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Color Palette (`color-palette`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/color-palette.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| QR Code Generator (`qr-generate`) | Utilities | backend próprio (JS: qrcode) | `apps/api/src/routes/tools/qr-generate.ts`: lib/route de parsing/encode via qrcode |
| HTML to Image (`html-to-image`) | Utilities | backend próprio (Playwright/Chromium) | `apps/api/src/routes/tools/html-to-image.ts`: lib/browser-service.ts (playwright chromium) |
| Barcode Reader (`barcode-read`) | Utilities | backend próprio (zxing-wasm no Node + sharp) | `apps/api/src/routes/tools/barcode-read.ts`: import zxing-wasm/reader + sharp |
| Image to Base64 (`image-to-base64`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/image-to-base64.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Barcode Generator (`barcode-generate`) | Utilities | backend próprio (JS: bwip-js) | `apps/api/src/routes/tools/barcode-generate.ts`: lib/route de parsing/encode via bwip-js |
| Aspect Ratio Calculator (`aspect-ratio-calculator`) | Utilities | backend próprio (JS puro) | `apps/api/src/routes/tools/aspect-ratio-calculator.ts`: lib/route de parsing/encode via JS puro |
| Collage & Grid (`collage`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/collage.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Stitch Images (`stitch`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/stitch.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Split Image (`split`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/split.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Border & Frame (`border`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/border.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Beautify Screenshot (`beautify`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/beautify.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Circle Crop (`circle-crop`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/circle-crop.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Rounded Crop (`rounded-crop`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/rounded-crop.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Duotone (`duotone`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/duotone.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image Pad (`image-pad`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/image-pad.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Pixelate (`pixelate`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/pixelate.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Vignette (`vignette`) | Adjustments | backend próprio (sharp) | `apps/api/src/routes/tools/vignette.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| GIF/WebP Converter (`gif-webp`) | Format & Conversion | backend próprio (sharp) | `apps/api/src/routes/tools/gif-webp.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Histogram (`histogram`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/histogram.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| LQIP Placeholder (`lqip-placeholder`) | Utilities | backend próprio (sharp) | `apps/api/src/routes/tools/lqip-placeholder.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Sprite Sheet (`sprite-sheet`) | Layout & Composition | backend próprio (sharp) | `apps/api/src/routes/tools/sprite-sheet.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| SVG to Raster (`svg-to-raster`) | Format & Conversion | backend próprio (sharp) | `apps/api/src/routes/tools/svg-to-raster.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| Image to SVG (`vectorize`) | Format & Conversion | backend próprio (JS: @neplex/vectorizer) | `apps/api/src/routes/tools/vectorize.ts`: lib/route de parsing/encode via @neplex/vectorizer |
| GIF Tools (`gif-tools`) | Format & Conversion | backend próprio (sharp) | `apps/api/src/routes/tools/gif-tools.ts`: image pipeline: sharp/image-engine via lib/image-error, format-decoders, animated-image |
| PDF to Image (`pdf-to-image`) | Documents / Organize | backend próprio (mupdf WASM no Node + sharp) | `apps/api/src/routes/tools/pdf-to-image.ts`: import mupdf + sharp |
| Convert Video (`convert-video`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/convert-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Compress Video (`compress-video`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/compress-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Trim Video (`trim-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/trim-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Mute Video (`mute-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/mute-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Video to GIF (`video-to-gif`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-to-gif.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Resize Video (`resize-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/resize-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Crop Video (`crop-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/crop-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Rotate Video (`rotate-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/rotate-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Change FPS (`change-fps`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/change-fps.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Video Color (`video-color`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-color.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Video Speed (`video-speed`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-speed.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Reverse Video (`reverse-video`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/reverse-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Normalize Video Audio (`video-loudnorm`) | Video / Edit | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-loudnorm.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Aspect Pad (`aspect-pad`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/aspect-pad.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Blur Pad (`blur-pad`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/blur-pad.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Watermark Video (`watermark-video`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/watermark-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Stabilize Video (`stabilize-video`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/stabilize-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| GIF to Video (`gif-to-video`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/gif-to-video.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Video to WebP (`video-to-webp`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-to-webp.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Video to AVIF (`video-to-avif`) | Video / Convert | backend próprio (ffmpeg + sharp) | `apps/api/src/routes/tools/video-to-avif.ts`: media-engine (ffmpeg) + sharp |
| Video to Frames (`video-to-frames`) | Video / Convert | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-to-frames.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Merge Videos (`merge-videos`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/merge-videos.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Replace Audio (`replace-audio`) | Video / Effects & Compose | backend próprio (ffmpeg) | `apps/api/src/routes/tools/replace-audio.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Burn Subtitles (`burn-subtitles`) | Video / Subtitles | backend próprio (ffmpeg) | `apps/api/src/routes/tools/burn-subtitles.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Embed Subtitles (`embed-subtitles`) | Video / Subtitles | backend próprio (ffmpeg) | `apps/api/src/routes/tools/embed-subtitles.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Extract Subtitles (`extract-subtitles`) | Video / Subtitles | backend próprio (ffmpeg) | `apps/api/src/routes/tools/extract-subtitles.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Convert Subtitles (`convert-subtitles`) | Video / Subtitles | backend próprio (ffmpeg) | `apps/api/src/routes/tools/convert-subtitles.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
| Images to Video (`images-to-video`) | Video / Effects & Compose | backend próprio (ffmpeg + sharp) | `apps/api/src/routes/tools/images-to-video.ts`: media-engine (ffmpeg) + sharp |
| Clean Video Metadata (`video-metadata`) | Video / Metadata | backend próprio (ffmpeg) | `apps/api/src/routes/tools/video-metadata.ts`: @snapotter/media-engine via lib/media-tool.ts (ffmpeg/ffprobe) |
