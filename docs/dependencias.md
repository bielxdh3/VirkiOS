# Inventário de dependências diretas do portal (`app/`)

Escopo: as **391 dependências diretas de execução** (`dependencies`) de `app/package.json`, com a versão **resolvida em `app/pnpm-lock.yaml`** e a licença declarada no registro npm para essa versão (`https://registry.npmjs.org/<pacote>/<versão>`, campo `license`). Isso é um inventário **de primeiro nível**: dependências transitivas e as 76 `devDependencies` (ferramentas de build e teste, que não vão para a imagem servida) não estão listadas.

Limites desta lista:

- A licença é a **declarada pelo pacote**, não uma análise do conteúdo. Pacotes sem campo `license` aparecem como "não declarada" e precisam de conferência manual no repositório deles.
- Os sub-apps (BentoPDF, CyberChef, OmniTools, Whisper) têm código próprio buscado no SHA fixado e não entram aqui; ver `apps/*/UPSTREAM.md` e [licencas-terceiros.md](licencas-terceiros.md).
- Gerado em 2026-12-09 a partir do `main` no commit `0a01f13`. Para refazer, leia `importers['.'].dependencies` do `pnpm-lock.yaml` e consulte o registro para cada par pacote/versão.
- Licença do portal: GPL-3.0 (`app/LICENSE`), herdada do fork `sharevb/it-tools`.

## Resumo por licença

| Licença declarada | Pacotes |
|---|---|
| MIT | 279 |
| OFL-1.1 | 24 |
| Apache-2.0 | 21 |
| ISC | 21 |
| BSD-2-Clause | 11 |
| MPL-2.0 | 4 |
| BSD-3-Clause | 4 |
| not declared | 4 |
| Apache 2.0 | 2 |
| LGPL-3.0 | 2 |
| GPL-2.0 | 2 |
| GPL-2.0-or-later | 1 |
| (CC-BY-4.0 AND MIT) | 1 |
| (ISC AND CC-BY-3.0) | 1 |
| (MPL-2.0 OR Apache-2.0) | 1 |
| CC0-1.0 | 1 |
| AGPL-3.0 | 1 |
| MIT or MPL-2.0 | 1 |
| LGPL-3.0-only | 1 |
| BSD | 1 |
| (MIT OR GPL-3.0-or-later) | 1 |
| MIT/X11 | 1 |
| (BSD-3-Clause OR GPL-2.0) | 1 |
| LGPL-3.0+ | 1 |
| (MIT AND Zlib) | 1 |
| MIT-0 | 1 |
| AGPL-3.0-or-later | 1 |
| NOT-RESOLVED (non-registry source) | 1 |

## Itens que merecem atenção

Não é parecer jurídico: são os pontos em que a licença declarada é copyleft forte, está ausente ou não vem do registro. A decisão sobre cada um é do dono.

| Pacote | Versão | Licença declarada | Observação |
|---|---|---|---|
| `@ffmpeg/core` | 0.12.10 | GPL-2.0-or-later | O binário do ffmpeg.wasm é compilado com `--enable-gpl`, `libx264` e `libx265` (Dockerfile do upstream). O código do wrapper é MIT, mas o core distribuído é GPL. Ver [licencas-terceiros.md](licencas-terceiros.md). |
| `esm-potrace-wasm` | 0.4.4 | GPL-2.0 | Se for "somente 2.0", é incompatível com a GPL-3.0 do portal. Conferir se a licença é "2.0 ou posterior". Pendente. |
| `potrace` | 2.1.8 | GPL-2.0 | Mesma dúvida do item acima. Pendente. |
| `ghostscript-wasm-esm` | 1.0.1 | AGPL-3.0 | Ghostscript é AGPL; o texto de AGPL-3.0 exige oferta do código-fonte a quem usa o serviço pela rede. Ver a nota de AGPL em [licencas-terceiros.md](licencas-terceiros.md). |
| `ua-parser-js` | 2.0.10 | AGPL-3.0-or-later | A série 2.x mudou de MIT para AGPL. Mesma nota de AGPL. |
| `openpgp` | 6.3.1 | LGPL-3.0+ | LGPL; uso como biblioteca em bundle de navegador. |
| `ip-matching` | 2.1.2 | LGPL-3.0-only | LGPL. |
| `xslt-processor` | 3.4.0 | LGPL-3.0 | LGPL. |
| `@younestouati/playing-cards-standard-deck` | 6.0.1 | LGPL-3.0 | LGPL. |
| `creditcard-generator` | 0.0.7 | não declarada | Sem licença no registro. Conferir no repositório. |
| `jsonlint-mod` | 1.7.6 | não declarada | Sem licença no registro. Conferir no repositório. |
| `vite-plugin-sitemap` | 0.8.2 | não declarada | Sem licença no registro. Plugin de build. |
| `vue-color-wheel` | 0.1.1 | não declarada | Sem licença no registro. Conferir no repositório. |
| `xlsx` | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | não consultada | Vem do CDN da SheetJS (tarball), não do registro npm, então o campo `license` do registro não se aplica. A licença do 0.20.3 não foi verificada aqui; pendente. |
| `jszip`, `node-forge`, `date-holidays`, `dompurify`, `ibantools`, `@fortawesome/free-solid-svg-icons`, `@resvg/resvg-wasm`, `exifreader`, `ical.js`, `podletjs` | vários | licença dupla, composta ou MPL-2.0 | Duplas (escolha de uma) ou MPL-2.0 (copyleft de arquivo). Sem conflito aparente, sem análise detalhada. |

## Todas as dependências diretas

| Pacote | Faixa em `package.json` | Versão resolvida | Licença declarada |
|---|---|---|---|
| `@boxyhq/saml20` | `^1.16.0` | 1.16.0 | MIT |
| `@chenfengyuan/vue-barcode` | `^2.0.2` | 2.0.2 | MIT |
| `@codemirror/lang-cpp` | `^6.0.3` | 6.0.3 | MIT |
| `@codemirror/lang-css` | `^6.3.1` | 6.3.1 | MIT |
| `@codemirror/lang-go` | `^6.0.1` | 6.0.1 | MIT |
| `@codemirror/lang-html` | `^6.4.11` | 6.4.11 | MIT |
| `@codemirror/lang-javascript` | `^6.2.5` | 6.2.5 | MIT |
| `@codemirror/lang-json` | `^6.0.2` | 6.0.2 | MIT |
| `@codemirror/lang-markdown` | `^6.5.0` | 6.5.0 | MIT |
| `@codemirror/lang-php` | `^6.0.2` | 6.0.2 | MIT |
| `@codemirror/lang-python` | `^6.2.1` | 6.2.1 | MIT |
| `@codemirror/lang-sql` | `^6.10.0` | 6.10.0 | MIT |
| `@codemirror/lang-xml` | `^6.1.0` | 6.1.0 | MIT |
| `@codemirror/lang-yaml` | `^6.1.3` | 6.1.3 | MIT |
| `@codemirror/language` | `^6.12.4` | 6.12.4 | MIT |
| `@codemirror/state` | `^6.7.0` | 6.7.0 | MIT |
| `@codemirror/theme-one-dark` | `^6.1.3` | 6.1.3 | MIT |
| `@codemirror/view` | `^6.43.5` | 6.43.5 | MIT |
| `@colordx/core` | `^5.5.0` | 5.5.0 | MIT |
| `@date-fns/utc` | `^2.1.1` | 2.1.1 | MIT |
| `@dice-roller/rpg-dice-roller` | `^5.5.1` | 5.5.1 | MIT |
| `@faker-js/faker` | `^10.5.0` | 10.5.0 | MIT |
| `@ffmpeg/core` | `0.12.10` | 0.12.10 | GPL-2.0-or-later |
| `@ffmpeg/ffmpeg` | `^0.12.15` | 0.12.15 | MIT |
| `@finegym/fitness-calc` | `^1.0.1` | 1.0.1 | MIT |
| `@fontsource/atkinson-hyperlegible` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/comic-neue` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/dm-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/figtree` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/geist-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/ibm-plex-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/inter` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/jetbrains-mono` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/lexend` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/lora` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/manrope` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/montserrat` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/nunito` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/onest` | `^5.3.1` | 5.3.1 | OFL-1.1 |
| `@fontsource/open-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/outfit` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/plus-jakarta-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/poppins` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/raleway` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/rubik` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/sora` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/space-grotesk` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/varela-round` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fontsource/work-sans` | `^5.3.0` | 5.3.0 | OFL-1.1 |
| `@fortawesome/fontawesome-svg-core` | `^7.3.0` | 7.3.0 | MIT |
| `@fortawesome/free-solid-svg-icons` | `^7.3.0` | 7.3.0 | (CC-BY-4.0 AND MIT) |
| `@fortawesome/vue-fontawesome` | `^3.3.1` | 3.3.1 | MIT |
| `@github/paste-markdown` | `^1.5.3` | 1.5.3 | MIT |
| `@guolao/vue-monaco-editor` | `^1.6.0` | 1.6.0 | MIT |
| `@guyplusplus/turndown-plugin-gfm` | `^1.0.7` | 1.0.7 | MIT |
| `@huggingface/transformers` | `3.7.6` | 3.7.6 | Apache-2.0 |
| `@iplookup/country-extra` | `^1.0.20260711` | 1.0.20260711 | MIT |
| `@it-tools/bip39` | `^0.0.4` | 0.0.4 | MIT |
| `@it-tools/oggen` | `^1.3.0` | 1.3.0 | MIT |
| `@jsonquerylang/jsonquery` | `^5.1.1` | 5.1.1 | ISC |
| `@kenjiuno/decompressrtf` | `^0.1.4` | 0.1.4 | BSD-2-Clause |
| `@kenjiuno/msgreader` | `^1.28.0` | 1.28.0 | Apache-2.0 |
| `@langfreak/convert-layout` | `^0.11.2` | 0.11.2 | MIT |
| `@lezer/highlight` | `^1.2.3` | 1.2.3 | MIT |
| `@mdit/plugin-align` | `^0.16.0` | 0.16.0 | MIT |
| `@noble/ciphers` | `^1.3.0` | 1.3.0 | MIT |
| `@noble/hashes` | `^1.8.0` | 1.8.0 | MIT |
| `@plausible-analytics/tracker` | `^0.4.6` | 0.4.6 | MIT |
| `@regexper/render` | `^1.0.0` | 1.0.0 | ISC |
| `@resvg/resvg-wasm` | `^2.6.2` | 2.6.2 | MPL-2.0 |
| `@sindresorhus/slugify` | `^3.0.0` | 3.0.0 | MIT |
| `@skeepit/unicode-to-gsm7` | `^1.0.0` | 1.0.0 | ISC |
| `@tabler/icons-vue` | `^3.44.0` | 3.44.0 | MIT |
| `@tesseract.js-data/chi_sim` | `^1.0.0` | 1.0.0 | MIT |
| `@tesseract.js-data/eng` | `^1.0.0` | 1.0.0 | MIT |
| `@tiptap/core` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-color` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-gapcursor` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-highlight` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-table` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-text-align` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extension-text-style` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/extensions` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/pm` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/starter-kit` | `^3.31.3` | 3.31.3 | MIT |
| `@tiptap/vue-3` | `^3.31.3` | 3.31.3 | MIT |
| `@toon-format/toon` | `^4.1.1` | 4.1.1 | MIT |
| `@types/haversine` | `^1.1.8` | 1.1.8 | MIT |
| `@types/html-to-text` | `^9.0.4` | 9.0.4 | MIT |
| `@types/swagger-ui-dist` | `^3.30.6` | 3.30.6 | MIT |
| `@unhead/vue` | `^2.1.19` | 2.1.19 | MIT |
| `@unicode/unicode-15.1.0` | `^1.6.17` | 1.6.17 | MIT |
| `@vicons/material` | `^0.12.0` | 0.12.0 | Apache 2.0 |
| `@vicons/tabler` | `^0.12.0` | 0.12.0 | MIT |
| `@vueuse/core` | `^10.11.1` | 10.11.1 | MIT |
| `@vueuse/integrations` | `^14.3.0` | 14.3.0 | MIT |
| `@vueuse/router` | `^10.11.1` | 10.11.1 | MIT |
| `@xmldom/xmldom` | `^0.8.15` | 0.8.15 | MIT |
| `@xterm/xterm` | `^5.5.0` | 5.5.0 | MIT |
| `@younestouati/playing-cards-standard-deck` | `^6.0.1` | 6.0.1 | LGPL-3.0 |
| `@zxcvbn-ts/core` | `^3.0.4` | 3.0.4 | MIT |
| `@zxcvbn-ts/language-common` | `^3.0.4` | 3.0.4 | MIT |
| `@zxcvbn-ts/language-en` | `^3.0.2` | 3.0.2 | MIT |
| `@zxing/library` | `^0.23.0` | 0.23.0 | Apache-2.0 |
| `a11y-color-contrast` | `^0.2.0` | 0.2.0 | MIT |
| `abort-signal-polyfill` | `^1.0.0` | 1.0.0 | MIT |
| `aircodes` | `^1.3.16` | 1.3.16 | MIT |
| `ajv` | `^8.20.0` | 8.20.0 | MIT |
| `ajv-errors` | `^3.0.0` | 3.0.0 | MIT |
| `ansi-styles` | `^6.2.3` | 6.2.3 | MIT |
| `ansible-vault` | `^1.3.0` | 1.3.0 | MIT |
| `apache-md5` | `^1.1.8` | 1.1.8 | MIT |
| `arr-diff` | `^4.0.0` | 4.0.0 | MIT |
| `bcryptjs` | `^3.0.3` | 3.0.3 | BSD-3-Clause |
| `bech32` | `^2.0.0` | 2.0.0 | MIT |
| `big.js` | `^7.0.1` | 7.0.1 | MIT |
| `braces` | `^3.0.3` | 3.0.3 | MIT |
| `browser-image-compression` | `^2.0.2` | 2.0.2 | MIT |
| `bwip-js` | `^4.11.2` | 4.11.2 | MIT |
| `byte-data` | `^19.0.1` | 19.0.1 | MIT |
| `change-case` | `^5.4.4` | 5.4.4 | MIT |
| `chardet` | `^2.2.0` | 2.2.0 | MIT |
| `chart.js` | `^4.5.1` | 4.5.1 | MIT |
| `chartjs-plugin-zoom` | `^2.2.0` | 2.2.0 | MIT |
| `chatgpt-prompt-splitter` | `^1.0.5` | 1.0.5 | ISC |
| `chinesegen` | `^0.3.3` | 0.3.3 | MIT |
| `cidr-tools` | `^13.0.4` | 13.0.4 | BSD-2-Clause |
| `citation-formatter` | `^1.0.1` | 1.0.1 | ISC |
| `codemirror` | `^6.0.2` | 6.0.2 | MIT |
| `colord` | `^2.10.0` | 2.10.0 | MIT |
| `composerize` | `^1.7.6` | 1.7.6 | MIT |
| `composeverter` | `^1.7.5` | 1.7.5 | MIT |
| `convert` | `^7.0.2` | 7.0.2 | MIT |
| `countries-and-timezones` | `^3.9.0` | 3.9.0 | MIT |
| `countries-db` | `^1.2.0` | 1.2.0 | MIT |
| `country-code-lookup` | `^0.1.5` | 0.1.5 | MIT |
| `crc` | `^4.3.2` | 4.3.2 | MIT |
| `creditcard` | `^0.1.3` | 0.1.3 | MIT |
| `creditcard-generator` | `^0.0.7` | 0.0.7 | not declared |
| `cron-parser` | `5.10.0` | 5.10.0 | MIT |
| `cron-validator` | `^1.4.0` | 1.4.0 | MIT |
| `cronstrue` | `^3.24.0` | 3.24.0 | MIT |
| `cropperjs` | `^1.6.3` | 1.6.3 | MIT |
| `cross-spawn` | `^7.1.2` | 7.1.2 | MIT |
| `crypto-es` | `^3.1.3` | 3.1.3 | MIT |
| `csstoxpath` | `^2.0.0` | 2.0.0 | MIT |
| `curlconverter` | `^4.12.0` | 4.12.0 | MIT |
| `currency-codes-ts` | `^3.0.0` | 3.0.0 | MIT |
| `damerau-levenshtein` | `^1.0.8` | 1.0.8 | BSD-2-Clause |
| `data-guardian` | `^1.1.4` | 1.1.4 | MIT |
| `date-fns` | `^4.4.0` | 4.4.0 | MIT |
| `date-fns-tz` | `^3.2.0` | 3.2.0 | MIT |
| `date-holidays` | `^3.34.1` | 3.37.0 | (ISC AND CC-BY-3.0) |
| `decimal.js` | `^10.6.0` | 10.6.0 | MIT |
| `decomposerize` | `^1.4.4` | 1.4.4 | MIT |
| `detect-csv` | `^1.1.0` | 1.1.0 | MIT |
| `diceware-generator` | `^3.0.1` | 3.0.1 | MIT |
| `diceware-wordlist-en` | `^1.0.0` | 1.0.0 | ISC |
| `diceware-wordlist-en-eff` | `^1.0.1` | 1.0.1 | ISC |
| `diceware-wordlist-jp` | `^1.0.1` | 1.0.1 | ISC |
| `diceware-wordlist-ru` | `^1.0.0` | 1.0.0 | ISC |
| `diceware-wordlist-sp` | `^1.0.0` | 1.0.0 | MIT |
| `diceware-wordlist-swe` | `^1.0.1` | 1.0.1 | ISC |
| `dmarc-report-parser` | `^0.1.5` | 0.1.5 | MIT |
| `dns-query` | `^0.11.2` | 0.11.2 | MIT |
| `docker2kube` | `^0.0.14` | 0.0.14 | MIT |
| `dom-to-image-more` | `^3.10.0` | 3.10.0 | MIT |
| `dompurify` | `^3.5.1` | 3.5.1 | (MPL-2.0 OR Apache-2.0) |
| `duration-fns` | `^3.0.2` | 3.0.2 | MIT |
| `echarts` | `^6.1.0` | 6.1.0 | Apache-2.0 |
| `email-bounce-parser-browser` | `^1.1.0` | 1.1.0 | MIT |
| `email-normalizer` | `^1.0.0` | 1.0.0 | MIT |
| `emojilib` | `^4.0.3` | 4.0.3 | MIT |
| `epubjs` | `^0.3.93` | 0.3.93 | BSD-2-Clause |
| `es-toolkit` | `^1.49.0` | 1.49.0 | MIT |
| `esm-potrace-wasm` | `^0.4.4` | 0.4.4 | GPL-2.0 |
| `ethers` | `^6.17.0` | 6.17.0 | MIT |
| `event-cron-parser` | `^1.0.37` | 1.0.37 | MIT |
| `exif-be-gone` | `^1.5.1` | 1.5.1 | ISC |
| `exifreader` | `^4.46.0` | 4.46.0 | MPL-2.0 |
| `fanger` | `0.3.1` | 0.3.1 | MIT |
| `fast-json-patch` | `^3.1.1` | 3.1.1 | MIT |
| `fast-xml-parser` | `^5.12.1` | 5.12.1 | MIT |
| `fast_array_intersect` | `^1.1.0` | 1.1.0 | MIT |
| `fflate` | `^0.8.3` | 0.8.3 | MIT |
| `figlet` | `^1.13.0` | 1.13.0 | MIT |
| `figue` | `^1.2.0` | 1.2.0 | MIT |
| `file-type` | `^22.0.1` | 22.0.1 | MIT |
| `flatten-anything` | `^4.0.2` | 4.0.2 | MIT |
| `flexsearch` | `^0.8.212` | 0.8.212 | Apache-2.0 |
| `fuse.js` | `^7.4.2` | 7.4.2 | Apache-2.0 |
| `gcoord` | `^1.0.7` | 1.0.7 | MIT |
| `generate-schema` | `^2.6.0` | 2.6.0 | MIT |
| `get-timezone-offset` | `^1.0.5` | 1.0.5 | CC0-1.0 |
| `ghostscript-wasm-esm` | `^1.0.1` | 1.0.1 | AGPL-3.0 |
| `gtin-validator` | `^1.0.0` | 1.0.0 | MIT |
| `hash-wasm` | `^4.12.0` | 4.12.0 | MIT |
| `haversine` | `^1.1.1` | 1.1.1 | MIT |
| `heic-convert` | `^2.1.0` | 2.1.0 | ISC |
| `hex-array` | `^1.0.0` | 1.0.0 | MIT |
| `highlight.js` | `^11.11.1` | 11.11.1 | BSD-3-Clause |
| `html-to-text` | `^10.0.0` | 10.0.0 | MIT |
| `htmlfy` | `^1.0.2` | 1.0.2 | MIT |
| `htmlparser2` | `^10.1.0` | 10.1.0 | MIT |
| `hyparquet` | `^1.26.2` | 1.26.2 | MIT |
| `hyparquet-compressors` | `^1.1.1` | 1.1.1 | MIT |
| `ibantools` | `^4.5.4` | 4.5.4 | MIT or MPL-2.0 |
| `ical-generator` | `^11.0.0` | 11.0.0 | MIT |
| `ical.js` | `^2.2.1` | 2.2.1 | MPL-2.0 |
| `iconv-lite` | `^0.7.3` | 0.7.3 | MIT |
| `idb-keyval` | `^6.3.0` | 6.3.0 | Apache-2.0 |
| `image-compare-viewer` | `^1.6.2` | 1.6.2 | MIT |
| `image-in-browser` | `^3.5.3` | 3.5.3 | MIT |
| `image-to-ascii-art` | `^0.0.4` | 0.0.4 | MIT |
| `ip-address` | `^10.7.7` | 10.7.7 | MIT |
| `ip-bigint` | `^9.0.6` | 9.0.6 | BSD-2-Clause |
| `ip-cidr` | `^4.0.2` | 4.0.2 | MIT |
| `ip-matching` | `^2.1.2` | 2.1.2 | LGPL-3.0-only |
| `ip-regex` | `^5.0.0` | 5.0.0 | MIT |
| `is-cidr` | `^7.0.0` | 7.0.0 | BSD-2-Clause |
| `is-ip` | `^5.0.1` | 5.0.1 | MIT |
| `isbn3` | `^2.0.9` | 2.0.9 | MIT |
| `iso-639-1` | `^3.1.6` | 3.1.6 | MIT |
| `jasypt` | `^1.0.7` | 1.0.7 | MIT |
| `javascript-obfuscator` | `^5.4.7` | 5.4.7 | BSD-2-Clause |
| `javastack.js` | `^1.0.3` | 1.0.3 | Apache-2.0 |
| `jks-js` | `^1.1.7` | 1.1.7 | MIT |
| `jose` | `5.10.0` | 5.10.0 | MIT |
| `jpeg-quality-estimator` | `^1.0.1` | 1.0.1 | MIT |
| `jq-wasm` | `^1.0.1` | 1.0.1 | MIT |
| `js-base64` | `^3.9.4` | 3.9.4 | BSD-3-Clause |
| `js-beautify` | `^2.0.3` | 2.0.3 | MIT |
| `js-tiktoken` | `^1.0.21` | 1.0.21 | MIT |
| `jsbarcode` | `^3.12.3` | 3.12.3 | MIT |
| `json-analyzer` | `^1.2.2` | 1.2.2 | MIT |
| `json-editor-vue` | `^0.19.2` | 0.19.2 | MIT |
| `json-to-ts` | `^2.1.0` | 2.1.0 | ISC |
| `json5` | `^2.2.3` | 2.2.3 | MIT |
| `jsonar-mod` | `^1.9.0` | 1.9.0 | MIT |
| `jsonlint-mod` | `^1.7.6` | 1.7.6 | not declared |
| `jsonpath` | `^1.3.0` | 1.3.0 | MIT |
| `jsonrepair` | `^3.15.0` | 3.15.0 | ISC |
| `jsonschema` | `^1.5.0` | 1.5.0 | MIT |
| `jsonschema-protobuf` | `^1.0.2` | 1.0.2 | BSD |
| `jsstack.js` | `^2.0.0` | 2.0.0 | Apache-2.0 |
| `jsvat-next` | `^3.0.4` | 3.0.4 | MIT |
| `jszip` | `^3.10.1` | 3.10.1 | (MIT OR GPL-3.0-or-later) |
| `jwt-decode` | `^4.0.0` | 4.0.0 | MIT |
| `katex` | `^0.18.2` | 0.18.10 | MIT |
| `korean-unpacker` | `^1.0.3` | 1.0.3 | MIT |
| `langs` | `^2.0.0` | 2.0.0 | MIT |
| `leaflet` | `^1.9.4` | 1.9.4 | BSD-2-Clause |
| `libmime` | `^5.4.1` | 5.4.1 | MIT |
| `libphonenumber-js` | `^1.13.8` | 1.13.8 | MIT |
| `lodash` | `^4.18.1` | 4.18.1 | MIT |
| `long` | `^5.3.2` | 5.3.2 | Apache-2.0 |
| `lorem-ipsum-japanese` | `^1.0.1` | 1.0.1 | MIT/X11 |
| `luhn-js` | `^1.1.2` | 1.1.2 | MIT |
| `luxon` | `^3.7.2` | 3.7.2 | MIT |
| `markdown-docx` | `^1.7.0` | 1.7.0 | MIT |
| `markdown-it` | `^14.3.3` | 14.3.3 | MIT |
| `markdown-it-mark` | `^4.0.0` | 4.0.0 | MIT |
| `markdown-it-sanitizer` | `^0.4.3` | 0.4.3 | MIT |
| `markdown-it-sub` | `^2.0.0` | 2.0.0 | MIT |
| `markdown-it-sup` | `^2.0.0` | 2.0.0 | MIT |
| `markdown-table-prettify` | `^4.1.0` | 4.1.0 | MIT |
| `marked` | `^10.0.0` | 10.0.0 | MIT |
| `mathjs` | `^15.3.0` | 15.3.0 | Apache-2.0 |
| `md-editor-v3` | `^7.0.0` | 7.0.0 | MIT |
| `mdt2json` | `^1.1.0` | 1.1.0 | MIT |
| `memorystream` | `^0.3.1` | 0.3.1 | MIT |
| `merge-anything` | `^6.0.6` | 6.0.6 | MIT |
| `mermaid` | `^12.4.1` | 12.4.1 | MIT |
| `mime-types` | `^3.0.2` | 3.0.2 | MIT |
| `mitex-wasm` | `^0.2.5` | 0.2.5 | Apache-2.0 |
| `monaco-editor` | `^0.55.1` | 0.55.1 | MIT |
| `morsee` | `^1.0.10` | 1.0.10 | MIT |
| `msgpackr` | `^2.0.4` | 2.0.4 | MIT |
| `naive-ui` | `^2.44.1` | 2.44.1 | MIT |
| `nanoid` | `^6.0.2` | 6.0.2 | MIT |
| `nanoid-dictionary` | `^5.0.0` | 5.0.0 | MIT |
| `nestify-anything` | `^4.0.1` | 4.0.1 | MIT |
| `netmask` | `^2.1.1` | 2.1.1 | MIT |
| `netstack.js` | `^2.1.4` | 2.1.4 | Apache-2.0 |
| `nginx-config-formatter` | `^1.4.5` | 1.4.5 | MIT |
| `niceware` | `^4.0.0` | 4.0.0 | MIT |
| `node-emv` | `^1.0.23` | 1.0.23 | MIT |
| `node-forge` | `^1.4.4` | 1.4.4 | (BSD-3-Clause OR GPL-2.0) |
| `openai-chat-tokens` | `^0.2.8` | 0.2.8 | MIT |
| `openpgp` | `^6.3.1` | 6.3.1 | LGPL-3.0+ |
| `otpauth-migration` | `^1.0.0` | 1.0.0 | MIT |
| `oui-data` | `^1.1.571` | 1.1.571 | BSD-2-Clause |
| `pako` | `^3.0.1` | 3.0.1 | (MIT AND Zlib) |
| `parse-duration` | `^2.1.8` | 2.1.8 | MIT |
| `parse-torrent` | `^11.0.21` | 11.0.21 | MIT |
| `paseto-ts` | `^2.0.6` | 2.0.6 | MIT |
| `path2d-polyfill` | `^3.2.2` | 3.2.2 | MIT |
| `pdf-lib` | `^1.17.1` | 1.17.1 | MIT |
| `pdf-signature-reader` | `^1.4.3` | 1.4.3 | MIT |
| `pdfjs-dist` | `^4.10.38` | 4.10.38 | Apache-2.0 |
| `picomatch` | `^4.0.5` | 4.0.7 | MIT |
| `pinia` | `^3.0.4` | 3.0.4 | MIT |
| `podletjs` | `^1.0.2` | 1.0.2 | MPL-2.0 |
| `port-numbers` | `^8.0.32` | 8.0.32 | BSD-2-Clause |
| `postal-mime` | `^2.7.5` | 2.7.5 | MIT-0 |
| `potrace` | `^2.1.8` | 2.1.8 | GPL-2.0 |
| `pp-qr-code` | `^0.6.4` | 0.6.4 | MIT |
| `prettier` | `^3.9.9` | 3.9.9 | MIT |
| `pretty-ms` | `^9.3.0` | 9.3.0 | MIT |
| `proj4` | `^2.20.9` | 2.20.9 | MIT |
| `proj4-list` | `^1.0.4` | 1.0.4 | ISC |
| `properties` | `^1.2.1` | 1.2.1 | MIT |
| `punycode` | `^2.3.1` | 2.3.1 | MIT |
| `pythonstack.js` | `^1.0.2` | 1.0.2 | Apache-2.0 |
| `qpdf-wasm-esm-embedded` | `^1.1.1` | 1.1.1 | Apache-2.0 |
| `qrcode` | `^1.5.4` | 1.5.4 | MIT |
| `qrcode-parser` | `^2.1.3` | 2.1.3 | MIT |
| `qrcode-terminal-nooctal` | `^0.12.1` | 0.12.1 | Apache 2.0 |
| `qrcode-vue3` | `^1.7.1` | 1.7.1 | MIT |
| `quicktype-core` | `^26.0.0` | 26.0.0 | Apache-2.0 |
| `randexp` | `^0.5.3` | 0.5.3 | MIT |
| `regex` | `^6.1.0` | 6.1.0 | MIT |
| `rekcod` | `^3.0.0` | 3.0.0 | ISC |
| `remove-markdown` | `^0.6.4` | 0.6.4 | MIT |
| `resistor-data` | `^2.0.0` | 2.0.0 | ISC |
| `riimut` | `^0.9.1` | 0.9.1 | MIT |
| `roboto-base64` | `^0.1.2` | 0.1.2 | MIT |
| `rtf-stream-parser` | `^3.8.1` | 3.8.1 | MIT |
| `run-pace` | `^2.2.1` | 2.2.1 | MIT |
| `safe-license-list` | `^0.1.2` | 0.1.2 | MIT |
| `sandybox` | `^1.1.2` | 1.1.2 | MIT |
| `sanitize-html` | `^2.18.2` | 2.18.2 | MIT |
| `screenfull` | `^5.2.0` | 5.2.0 | MIT |
| `shamirs-secret-sharing` | `^2.0.1` | 2.0.1 | MIT |
| `shiki` | `1.29.2` | 1.29.2 | MIT |
| `silly-password-generator` | `^1.0.29` | 1.0.29 | MIT |
| `slashes` | `^3.0.12` | 3.0.12 | ISC |
| `smol-toml` | `^1.9.0` | 1.9.0 | BSD-3-Clause |
| `sms-segments-calculator` | `^1.2.0` | 1.2.0 | MIT |
| `spdx-satisfies` | `^6.0.0` | 6.0.0 | MIT |
| `sponge-case` | `^2.0.3` | 2.0.3 | MIT |
| `sql-formatter` | `^15.8.2` | 15.8.2 | MIT |
| `sshpk` | `^1.18.0` | 1.18.0 | MIT |
| `staveless-futhark` | `^0.6.1` | 0.6.1 | MIT |
| `stopword` | `^3.1.5` | 3.1.5 | MIT |
| `stringify-object` | `^7.0.0` | 7.0.0 | BSD-2-Clause |
| `svgo` | `^3.3.5` | 3.3.5 | MIT |
| `swagger-ui-dist` | `^5.32.8` | 5.32.8 | Apache-2.0 |
| `swap-case` | `^3.0.3` | 3.0.3 | MIT |
| `tesseract.js` | `^7.0.0` | 7.0.0 | Apache-2.0 |
| `tesseract.js-core` | `7.0.0` | 7.0.0 | Apache-2.0 |
| `tick-time` | `^1.0.1` | 1.0.1 | ISC |
| `tidy-url` | `^1.18.3` | 1.18.3 | MIT |
| `title-case` | `^4.3.2` | 4.3.2 | MIT |
| `to-double-quotes` | `^4.0.0` | 4.0.0 | MIT |
| `to-single-quotes` | `^4.0.0` | 4.0.0 | MIT |
| `to-words` | `^5.7.0` | 5.7.0 | MIT |
| `turndown` | `^7.2.4` | 7.2.4 | MIT |
| `ua-parser-js` | `^2.0.10` | 2.0.10 | AGPL-3.0-or-later |
| `ulid` | `^3.0.2` | 3.0.2 | MIT |
| `unicode-emoji-json` | `^0.9.0` | 0.9.0 | MIT |
| `unique-random` | `^4.0.0` | 4.0.0 | MIT |
| `units-converter` | `^1.0.3` | 1.0.3 | MIT |
| `unixcrypt-browser` | `^2.0.4` | 2.0.4 | Apache-2.0 |
| `unpdf` | `^1.8.0` | 1.8.1 | MIT |
| `unplugin-auto-import` | `^21.0.0` | 21.0.0 | MIT |
| `utf8` | `^3.0.0` | 3.0.0 | MIT |
| `uuid` | `^14.0.3` | 14.0.3 | MIT |
| `vanilla-jsoneditor` | `^3.13.0` | 3.13.0 | ISC |
| `vite-plugin-sitemap` | `^0.8.2` | 0.8.2 | not declared |
| `vue` | `^3.5.39` | 3.5.39 | MIT |
| `vue-color-wheel` | `^0.1.1` | 0.1.1 | not declared |
| `vue-i18n` | `^11.4.25` | 11.4.25 | MIT |
| `vue-loading-overlay` | `^6.0.6` | 6.0.6 | MIT |
| `vue-markdown-render` | `^2.3.1` | 2.3.1 | MIT |
| `vue-router` | `^5.1.0` | 5.1.0 | MIT |
| `vue-shadow-dom` | `^4.2.0` | 4.2.0 | MIT |
| `vue-tsc` | `^3.3.10` | 3.3.10 | MIT |
| `vue3-flip-countdown` | `^0.1.6` | 0.1.6 | MIT |
| `vue3-katex` | `^0.9.0` | 0.9.0 | MIT |
| `vuedraggable` | `^4.1.0` | 4.1.0 | MIT |
| `vuex` | `^4.1.0` | 4.1.0 | MIT |
| `webcrack` | `^2.16.0` | 2.16.0 | MIT |
| `webp-converter-browser` | `^1.0.4` | 1.0.4 | MIT |
| `xlsx` | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | (tarball) | NOT-RESOLVED (non-registry source) |
| `xml-formatter` | `^3.7.0` | 3.7.0 | MIT |
| `xml-js` | `^1.6.11` | 1.6.11 | MIT |
| `xpath` | `^0.0.34` | 0.0.34 | MIT |
| `xpath-to-css` | `^1.2.0` | 1.2.0 | MIT |
| `xslt-processor` | `^3.4.0` | 3.4.0 | LGPL-3.0 |
| `yaml` | `^2.9.0` | 2.9.0 | ISC |
