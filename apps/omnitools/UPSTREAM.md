# OmniTools (sub-app em /omni/)

- Repositorio: https://github.com/iib0011/omni-tools
- Commit fixado: `9244e02923d99cde143ddd5b8d761d9ed0997da4` (ARG `OMNI_SHA` do Dockerfile)
- Licenca: MIT (o codigo nao e copiado para este repo; o Dockerfile o busca no SHA e aplica `patch.mjs`)
- Build: `BASE_URL=/omni/` (lido pelo `vite.config.ts` patchado); servido por nginx-unprivileged em 8080 (`site.conf`),
  com COOP `same-origin` + COEP `credentialless` (cross-origin isolation para o ffmpeg.wasm). O `nginx.conf` desta pasta e o
  include do portal; `proxy.inc` faz o proxy para o container `omnitools`.
- Menu: `app/src/external-tools/omnitools.json`, gerado por `gen-menu.mjs` a partir das `meta.ts(x)` e de `public/locales/en` do SHA.
  Somente as 67 ferramentas da matriz (`docs/matriz-capacidades.md`, secao OmniTools); as demais ja existem no it-tools/BentoPDF.

## Patches (`patch.mjs`)

Cada troca exige que o trecho exista exatamente uma vez (o build falha se o upstream mudar). A barra original do OmniTools foi substituida pelo cabecalho Virki, que exibe o titulo da ferramenta ativa, segue o idioma `locale` do portal e oferece links discretos para o codigo original, codigo do Virki e licenca. O arquivo `LICENSE` MIT do commit fixado fica em `/omni/LICENSE`.

| Arquivo | Mudanca |
|---|---|
| `vite.config.ts` | `base: process.env.BASE_URL \|\| '/'`; hash do commit fixo (o `git rev-parse` falha sem `.git`) |
| `src/components/App.tsx` | `<BrowserRouter basename={BASE_URL sem barra final}>` |
| `src/components/App.tsx` | remove a navbar/logo do OmniTools e instala o componente `VirkiHeader` |
| `src/components/VirkiHeader.tsx` + CSS | Sora, cabecalho Virki e deteccao do titulo da ferramenta |
| `src/i18n/index.ts` | `loadPath` dos locales com `BASE_URL` e idioma PT/EN sincronizado com o portal |
| `src/pages/home/index.tsx` | imagem de fundo com `BASE_URL` |
| `src/lib/ffmpeg.ts` | core do ffmpeg.wasm 0.12.6: unpkg -> `/omni/wasm/ffmpeg` |
| `src/lib/ghostscript/gs-worker.js` | `gs-worker.wasm`: cdn-wasm.b-cdn.net -> `/omni/wasm/gs-worker.wasm` |
| `src/pages/tools/pdf/form-pdf/index.tsx` | worker do pdf.js 3.11.174: cdnjs -> `/omni/wasm/pdf.worker.min.js` |
| `src/pages/tools/image/generic/compress/service.ts` | `libURL` do browser-image-compression (worker busca a lib no jsDelivr) -> `/omni/wasm/browser-image-compression.js` |
| `src/pages/tools/string/hidden-character-detector/index.tsx` | expoe no formulario os quatro controles de analise que ja existiam no estado da ferramenta |
| `public/fonts/` | fontes Sora e licenca OFL copiadas para o build |

## Assets locais (`/omni/wasm/`, baixados no build, versoes das URLs originais)

`@ffmpeg/core@0.12.6` (`dist/esm`, npm), `pdfjs-dist@3.11.174` (`build/pdf.worker.min.js`, npm), `browser-image-compression@2.0.2` (npm),
`gs-worker.wasm` (b-cdn, unico host; sha256 conferido no build via `GS_WASM_SHA256`).

## O que ainda usa rede em runtime

- Icones (`@iconify/react`): `api.iconify.design` em toda pagina (sem rede, os icones nao aparecem).
- Botao de estrela do GitHub (iframe `ghbtns.com`) na barra superior.
- Fora das 67 do menu (rotas acessiveis so por URL): OCR de imagem (tesseract.js: jsDelivr/tessdata), editor de PDF (pdfium e fontes do EmbedPDF no jsDelivr), editor de codigo Monaco (jsDelivr), pdfobject (cdnjs).
- Fallback padrao do `@ffmpeg/ffmpeg` (unpkg) existe no worker, mas nao e usado: o OmniTools sempre passa `coreURL`/`wasmURL`.
