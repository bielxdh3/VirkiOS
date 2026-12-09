# Licenças de terceiros: módulos WASM, pesos de modelos e versões fixadas

Complementa o [inventário de dependências diretas](dependencias.md) (pacotes npm do portal) e os `apps/*/UPSTREAM.md` (licença e SHA de cada sub-app). Aqui ficam o que não é código-fonte do app: **módulos WASM**, **pesos de modelos de IA** e dados de idioma, mais os pontos onde a versão **não** está fixada.

Método: licença lida na origem de cada item, em 2026-12-09, por `gh api repos/<dono>/<repo>/license`, pelo campo `license` do registro npm (`registry.npmjs.org/<pacote>/<versão>`) ou pelo cartão do modelo no Hugging Face (`huggingface.co/api/models/<modelo>`). Nada foi baixado nem executado. Quando a licença não pôde ser confirmada, a linha diz "não verificado". **Isto não é parecer jurídico.**

## 1. Módulos WASM

| Onde | Módulo (versão) | Licença | Como foi verificada / observação |
|---|---|---|---|
| BentoPDF (`/pdf/`) | PyMuPDF WASM (`@bentopdf/pymupdf-wasm` 0.11.16) | AGPL-3.0-only | npm. O MuPDF por baixo é AGPL-3.0 (repo `ArtifexSoftware/mupdf`). |
| BentoPDF | Ghostscript WASM (`@bentopdf/gs-wasm` 0.1.1) | AGPL-3.0-only | npm. |
| BentoPDF | CoherentPDF (`coherentpdf` 2.5.5, fixo no Dockerfile) | AGPL-3.0-or-later | npm. O autor também vende licença comercial; aqui vale a AGPL. |
| BentoPDF | Tesseract.js + core (versões do `package-lock.json` do SHA fixado) | Apache-2.0 | npm (`tesseract.js` e `tesseract.js-core`). Versão exata não consultada. |
| BentoPDF | Dados de OCR `eng` e `por` (`@tesseract.js-data/*`, pasta `4.0.0_best_int`) | Apache-2.0 (dados `tessdata_best`); MIT no pacote npm | O repo `tesseract-ocr/tessdata_best` é Apache-2.0; o pacote npm `@tesseract.js-data/eng` declara MIT para o empacotamento. Que os arquivos do pacote sejam exatamente os do `tessdata_best` não foi conferido. |
| BentoPDF | Fonte Noto Sans (`googlefonts/noto-fonts`, commit `ffebf8c`) | OFL-1.1 | `gh api repos/notofonts/noto-fonts/license`. O commit específico não foi inspecionado. |
| BentoPDF | LibreOffice WASM (`public/libreoffice-wasm/`, no repo do BentoPDF) | não verificado | LibreOffice é MPL-2.0, mas este build embute outros componentes e sua composição não foi inspecionada. Pendente. |
| BentoPDF | QPDF WASM (`@neslinesli93/qpdf-wasm`), PDFium (`bentopdf-pdfium`), `hyper-compress-wasm` | não verificado | O pacote `@neslinesli93/qpdf-wasm` mais recente declara ISC e o QPDF é Apache-2.0, mas a versão usada pelo SHA não foi consultada. Os outros dois não foram consultados. Pendente. |
| OmniTools (`/omni/`) | ffmpeg.wasm core (`@ffmpeg/core` 0.12.6) | **GPL-2.0-or-later na prática**; MIT no `package.json` | O registro npm declara MIT para 0.12.6, mas o `Dockerfile` do upstream (tag `v0.12.6`) compila o ffmpeg com `--enable-gpl`, `libx264` e `libx265`. O MIT vale para o código do wrapper; o binário `ffmpeg-core.wasm` é GPL. O registro já declara GPL-2.0-or-later na 0.12.10. |
| OmniTools | `gs-worker.wasm` (Ghostscript, baixado de `cdn-wasm.b-cdn.net`, sha256 conferido no build) | não verificado (provavelmente AGPL-3.0, por ser Ghostscript) | Binário de origem de terceiros sem repo de código identificado. O sha256 fixa os bytes, mas não prova a licença nem o código-fonte correspondente. Pendente. |
| OmniTools | pdf.js worker (`pdfjs-dist` 3.11.174) | Apache-2.0 | npm. |
| OmniTools | `browser-image-compression` 2.0.2 | MIT | npm. |
| Portal (it-tools) | `public/gs.wasm` e `ghostscript-wasm-esm` 1.0.1 | AGPL-3.0 | npm. |
| Portal | `qpdf-wasm-esm-embedded` 1.1.1 (versão mais recente; a resolvida está em `pnpm-lock.yaml`) | Apache-2.0 | npm. |
| Portal | ONNX Runtime Web (dentro de `@huggingface/transformers` 3.7.6) | MIT (ORT) e Apache-2.0 (transformers.js) | npm. A versão exata do ORT embutido não foi consultada. |
| Portal | `@ffmpeg/core` 0.12.10 (gif-para-mp4) | GPL-2.0-or-later | npm; ver a nota do ffmpeg acima. |
| Portal | `@resvg/resvg-wasm` 2.6.2 | MPL-2.0 | npm. |
| Portal | `public/re2.wasm`, `public/age-wasm/`, libheif dentro de `heic-convert` (ISC) | não verificado | Origem e licença dos binários não foram consultadas. Pendente. |
| CyberChef (`/cyberchef/`) | Tesseract.js + core + `eng.traineddata.gz` | Apache-2.0 | Dados e código embutidos pelo próprio build do upstream; `tessdata` é Apache-2.0. A variante dos dados (`best` ou `fast`) não foi verificada. |
| CyberChef | Leaflet 1.9.4 (carregado do unpkg.com em runtime, só na operação Show on map) | BSD-2-Clause | `gh api repos/Leaflet/Leaflet/license`. |
| Whisper (`/whisper/`) | whisper.cpp compilado para WASM (SHA `1978877`) | MIT | `gh api repos/ggml-org/whisper.cpp/license`. O runtime do Emscripten embutido no `main.js` tem licença própria (não verificada). |

### Nota sobre AGPL

O portal serve ao navegador de quem o acessa componentes AGPL-3.0 (BentoPDF, PyMuPDF, Ghostscript, CoherentPDF, e `ua-parser-js` 2.x no portal). A AGPL-3.0 (seção 13) obriga a oferecer o código-fonte correspondente a quem usa uma **versão modificada** pela rede; o BentoPDF aqui é buscado no SHA fixado e **não é modificado** (ver `apps/bentopdf/UPSTREAM.md`). Mesmo assim, ao abrir o portal a outras pessoas, será preciso decidir como apontar para o código-fonte exato de cada componente. Hoje isso fica nos `UPSTREAM.md` (SHA fixado); um link visível na interface ("Código original") está só no desenho de telas. Decisão pendente do dono. O portal em si é GPL-3.0 (`app/LICENSE`).

## 2. Pesos de modelos de IA

| Modelo | Onde é usado | Quando é baixado, e por quem | Licença | Observação |
|---|---|---|---|---|
| `ggml-tiny.bin`, `ggml-base.bin` (repo `ggerganov/whisper.cpp` no Hugging Face) | Whisper (`/whisper/`) | **No build da imagem** (`curl` no Dockerfile); o portal **redistribui** os arquivos em `/whisper/models/` | MIT | Cartão do modelo: `license: mit`. Pesos originais da OpenAI (`openai/whisper`, MIT no repo). A URL usa `resolve/main` (revisão móvel, sem checksum). Outros modelos aparecem nos botões da página, mas só `tiny` e `base` estão na imagem. |
| `briaai/RMBG-1.4` | it-tools: Remover fundo | No navegador do usuário, do Hugging Face, na primeira execução (ou do `transformers.models-url` se configurado). O portal não redistribui. | **Licença própria da Bria** (cartão: `license: other`, `bria-rmbg-1.4`; link: `bria.ai/bria-huggingface-model-license-agreement/`) | Não é uma licença aberta padrão. Leia o contrato da Bria antes de qualquer uso comercial do portal; os termos **não foram analisados aqui**. Pendente. |
| `Xenova/modnet` | it-tools: Remover fundo (opção `modnet`, com WebGPU) | Idem acima | Apache-2.0 | Cartão do modelo. |
| `Xenova/opus-mt-<origem>-<destino>` | it-tools: Tradutor | Idem acima, um modelo por par de idiomas | Não declarada nos cartões `Xenova/*`. Os repos base `Helsinki-NLP/opus-mt-en-fr` e `opus-mt-en-es` declaram Apache-2.0. | Só esses dois pares foram consultados; os demais pares não. |
| `Xenova/texify` | it-tools: Math OCR | Idem acima | Não declarada no cartão. O repo base `vikp/texify` declara **CC-BY-SA-4.0** | Compartilhamento pela mesma licença; o efeito sobre uso aqui não foi analisado. Pendente. |
| Dados de OCR de outros idiomas (`<idioma>.traineddata.gz`) | it-tools, BentoPDF, OmniTools | jsDelivr em runtime (padrão do tesseract.js), exceto os empacotados | Apache-2.0 (`tessdata_best`) | Ver a linha de OCR da tabela 1. |
| Modelos ONNX `isnet`, `isnet_fp16`, `isnet_quint8` (`imgly/background-removal-js` SHA `deeac92`) | **Não integrado** ao portal (só estudo na [matriz](matriz-capacidades.md)) | `staticimgly.com` no padrão do pacote | Código AGPL-3.0 (`LICENSE.md` do repo). O pacote de dados (`@imgly/background-removal-data`) declara "SEE LICENSE IN LICENSE.md" | Não há licença separada para os pesos no que foi lido; a origem do treinamento não foi verificada. Se algum dia for integrado, essa verificação precisa ser feita antes. |

Como o `transformers.js` busca esses modelos no navegador de quem usa a ferramenta, isso é uma **chamada externa ao Hugging Face feita pelo navegador**, que o portal não bloqueia hoje (ver [limites de confiança](limites-de-confianca.md) e [operação](operacao.md#4-o-que-ainda-falta-no-hardening)).

## 3. Versões que não estão fixadas

Só documentado; **nenhum código foi alterado** nesta etapa.

| Item | Situação | Efeito |
|---|---|---|
| `currency-converter` (it-tools) | `src/tools/currency-converter/currency-rates.ts:5` busca `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/` em runtime (ver [wasm-cdn.md](wasm-cdn.md)). | `@latest` muda sem aviso; o conteúdo é só um JSON de câmbio, mas a origem é externa e móvel. O repo de dados é CC0-1.0 (`exchange-api`). Fixar exige trocar a constante. |
| OmniTools, `@ffmpeg/core` | `package.json` do upstream declara `^0.12.10`; o código carrega a `0.12.6` do unpkg. | O build daqui serve a **0.12.6** (a do código, via `apps/omnitools/patch.mjs`), não a 0.12.10 que o `package.json` sugere. |
| OmniTools, `pdfjs-dist` | `package.json` declara `^5.4.149`; o worker de `form-pdf` vem da `3.11.174` (cdnjs no código). | O build daqui serve o worker 3.11.174. Se o app usar `pdfjs-dist` 5.x com um worker 3.x, pode haver incompatibilidade; **não foi testado**. |
| OmniTools, `browser-image-compression` | A lib se busca sozinha no jsDelivr; o patch fixa a 2.0.2 do lockfile. | Fixada localmente. |
| BentoPDF, dados de OCR | O `Dockerfile` baixa `cdn.jsdelivr.net/npm/@tesseract.js-data/<idioma>/4.0.0_best_int/...` **sem `@versão`** na URL do pacote. | O jsDelivr resolve para a versão mais recente do pacote npm (hoje 1.0.0). Sem checksum. |
| Whisper, modelos | `resolve/main` no Hugging Face, sem revisão nem checksum. | Um build futuro pode trazer pesos diferentes. |
| Imagens base | `node:24-alpine`, `node:22-alpine`, `alpine:3.22` e `nginx*-unprivileged:alpine-slim` por tag, mais `apk upgrade` no build. A imagem `emscripten/emsdk` está em `4.0.10`. O `app/Dockerfile` do portal fixa o `node` por digest, mas o nginx do estágio final é por tag. | Builds em datas diferentes podem diferir. |
| Fixados corretamente | SHAs Git de it-tools, BentoPDF, CyberChef, OmniTools e whisper.cpp (com checagem de `git rev-parse` no build); `pnpm-lock.yaml` com `--frozen-lockfile`; sha256 do `gs-worker.wasm`; `pnpm` 12.6.0. | |
