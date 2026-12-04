# OmniTools - inventario de ferramentas

Licenca: `LICENSE` (primeira linha: MIT License).

Registro: `src/pages/tools/<categoria>/**/meta.ts(x)` (130 metas, uma por ferramenta), agregados por `src/pages/tools/<categoria>/index.ts` e `src/tools/index.ts`. Nome exibido = caminho da pasta (as chaves i18n nao foram resolvidas).

**Total: 130 ferramentas**

- browser: 106
- browser+wasm: 24
- external API: 0
- server: 0
- indeterminado: 0

Notas: nao ha chamada a API de terceiros nem backend; os unicos `fetch` reais sao um `fetch` de blob URL local em `qr-code` e um XHR de blob em `pdf/utils.ts`. Ferramentas com ffmpeg carregam o core WASM do unpkg.com (CDN) por padrao. Falsos positivos de URL (links de documentacao do i18next em comentarios) foram descartados.

| Ferramenta | Categoria | Onde roda | Lib/evidencia |
|---|---|---|---|
| `audio/change-speed` | audio | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `audio/extract-audio` | audio | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `audio/loop-audio` | audio | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `audio/merge-audio` | audio | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `audio/trim` | audio | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `converters/audio-converter` | converters | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `converters/convert-to-jpg` | converters | browser | color, components/options/ColorSelector, contexts/CustomSnackBarContext, heic-to, JSZip, lodash/debounce, yup |
| `converters/convert-to-webp` | converters | browser | components/options/ColorSelector, components/result/ToolFileResult, JSZip, lodash/debounce, yup |
| `converters/video-to-gif` | converters | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `csv/change-csv-separator` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/csv-rows-to-columns` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/csv-to-json` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/csv-to-tsv` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/csv-to-xml` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/csv-to-yaml` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/find-incomplete-csv-records` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/insert-csv-columns` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/swap-csv-columns` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/transpose-csv` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `csv/tsv-to-json` | csv | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `image/generic/change-colors` | image | browser | color, components/options/TextFieldWithDesc, yup |
| `image/generic/change-opacity` | image | browser | lodash |
| `image/generic/compress` | image | browser | browser-image-compression, JSZip |
| `image/generic/create-transparent` | image | browser | buffer, color, components/options/TextFieldWithDesc, jimp, path, utils/color, yup |
| `image/generic/crop` | image | browser | yup |
| `image/generic/editor` | image | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `image/generic/image-to-text` | image | browser+wasm | tesseract.js (createWorker sem caminhos configurados: usa padroes da lib, possivelmente CDN; nao verificado) |
| `image/generic/qr-code` | image | browser | lodash, qrcode |
| `image/generic/remove-background` | image | browser+wasm | @imgly/background-removal (modelo ONNX; origem padrao da lib, possivelmente CDN; nao verificado) |
| `image/generic/resize` | image | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `image/generic/rotate` | image | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `image/generic/split` | image | browser | lodash, pdf-lib |
| `image/generic/watermark` | image | browser | contexts/CustomSnackBarContext, heic-to, JSZip, yup |
| `image/png/compress-png` | image | browser | buffer, fs, jimp, JSZip, path |
| `image/png/convert-jgp-to-png` | image | browser | buffer, color, components/input/ToolImageInput, components/options/CheckboxWithDesc, components/options/ColorSelector, components/options/TextFieldWithDesc, components/result/ToolFileResult, jimp, path, utils/color |
| `json/escape-json` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `json/json-comparison` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `json/json-to-csv` | json | browser | utils/json |
| `json/json-to-xml` | json | browser | utils/json |
| `json/minify` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `json/prettify` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `json/sort` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `json/stringify` | json | browser | json5 |
| `json/validateJson` | json | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/duplicate` | list | browser | yup |
| `list/find-most-popular` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/find-unique` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/group` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/reverse` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/rotate` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/shuffle` | list | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `list/sort` | list | browser | utils/string |
| `list/truncate` | list | browser | yup |
| `list/unwrap` | list | browser | yup |
| `list/wrap` | list | browser | yup |
| `number/arithmetic-sequence` | number | browser | yup |
| `number/byte-converter` | number | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `number/generate` | number | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `number/generic-calc` | number | browser | contexts/CustomSnackBarContext, datatables, js-quantities, nerdamer-prime |
| `number/number-to-words` | number | browser | to-words |
| `number/random-number-generator` | number | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `number/random-port-generator` | number | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `number/sum` | number | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `pdf/compress-pdf` | pdf | browser | pdf-lib |
| `pdf/convert-to-pdf` | pdf | browser | components/result/ToolFileResult, heic-to, jsPDF |
| `pdf/editor` | pdf | browser+wasm | EmbedPDF viewer (PDFium WASM; origem do .wasm nao verificada no repo) |
| `pdf/extract-images-from-pdf` | pdf | browser | JSZip, pdfjs-dist, pdfjs-dist/legacy/build/pdf.worker.min.mjs; pdf.js |
| `pdf/form-pdf` | pdf | browser | pdf-lib; pdf.js; pdf.js worker via cdnjs.cloudflare.com (pages/tools/pdf/form-pdf/index.tsx:10-11) |
| `pdf/merge-pdf` | pdf | browser | pdf-lib |
| `pdf/pdf-to-epub` | pdf | browser | JSZip, pdfjs-dist, pdfjs-dist/build/pdf.worker.min; pdf.js |
| `pdf/pdf-to-png` | pdf | browser | JSZip, pdfjs-dist, pdfjs-dist/build/pdf.worker.min; pdf.js |
| `pdf/protect-pdf` | pdf | browser | pdf-lib |
| `pdf/rotate-pdf` | pdf | browser | pdf-lib |
| `pdf/split-pdf` | pdf | browser | pdf-lib |
| `string/base64` | string | browser | buffer |
| `string/bcrypt` | string | browser | bcryptjs |
| `string/censor` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/create-palindrome` | string | browser | utils/string |
| `string/email-extractor` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/extract-substring` | string | browser | utils/string |
| `string/hidden-character-detector` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/join` | string | browser | yup |
| `string/palindrome` | string | browser | formik |
| `string/password-generator` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/quote` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/randomize-case` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/remove-duplicate-lines` | string | browser | formik |
| `string/repeat` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/reverse` | string | browser | formik, utils/string |
| `string/rot13` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/rotate` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/slug-generator` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/split` | string | browser | formik |
| `string/statistic` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/table-text-converter` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/text-compare` | string | browser | diff, utils/string |
| `string/text-replacer` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/to-morse` | string | browser | morsee |
| `string/truncate` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/unicode` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/uppercase` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/url-decode` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/url-editor` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `string/url-encode` | string | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/check-leap-years` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/convert-days-to-hours` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/convert-hours-to-days` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/convert-seconds-to-time` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/convert-time-to-decimal` | time | browser | utils/time |
| `time/convert-time-to-seconds` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/convert-unix-to-date` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/crontab-guru` | time | browser | cron-validator, cronstrue/i18n |
| `time/date-weekday-calculator` | time | browser | dayjs |
| `time/discord-timestamp` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `time/time-between-dates` | time | browser | dayjs, dayjs/plugin/duration, dayjs/plugin/timezone, dayjs/plugin/utc, yup |
| `time/truncate-clock-time` | time | browser | JS/TS puro (sem lib de terceiros nos imports) |
| `video/add-audio` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/change-speed` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/compress` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/crop-video` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/flip` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/gif/change-speed` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/gif/images-to-gif` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/loop` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/merge-video` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/resize` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/rotate` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `video/trim` | video | browser+wasm | ffmpeg.wasm; core via CDN unpkg lib/ffmpeg.ts:5 (core de unpkg.com/@ffmpeg/core, via toBlobURL) |
| `xml/xml-beautifier` | xml | browser | fast-xml-parser |
| `xml/xml-validator` | xml | browser | fast-xml-parser |
