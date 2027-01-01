# Sub-app BentoPDF servido em /pdf/ (ver UPSTREAM.md). Nada do codigo fonte vive neste repo:
# o Dockerfile busca o commit fixado em BENTOPDF_SHA.
ARG NODE_IMAGE=node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

# source: BentoPDF no SHA fixado
FROM ${NODE_IMAGE} AS source
ARG BENTOPDF_SHA=f1d685bcf607c904f0c6fb385e8048974a2bc8b0
RUN apk add --no-cache git
WORKDIR /src
RUN git init -q . \
    && git remote add origin https://github.com/alam00000/bentopdf \
    && git fetch -q --depth 1 origin "$BENTOPDF_SHA" \
    && git checkout -q FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$BENTOPDF_SHA" \
    && rm -rf .git

# wasm-assets: o que o BentoPDF busca do jsDelivr/githack em runtime, servido localmente.
# Mesmo conjunto e layout de scripts/prepare-airgap.sh (modo airgap do upstream).
FROM ${NODE_IMAGE} AS wasm-assets
ARG OCR_LANGS="eng por"
COPY --from=source /src/src/js/const/cdn-version.ts /src/package-lock.json /src/src/js/config/font-mappings.ts /in/
COPY patch-pymupdf.mjs /in/
WORKDIR /work
RUN set -eu; cd /in; \
    PYMUPDF=$(grep "pymupdf:" cdn-version.ts | grep -o "'[^']*'" | tr -d "'"); \
    GS=$(grep "ghostscript:" cdn-version.ts | grep -o "'[^']*'" | tr -d "'"); \
    TESS=$(node -p "require('./package-lock.json').packages['node_modules/tesseract.js'].version"); \
    TESSCORE=$(node -p "require('./package-lock.json').packages['node_modules/tesseract.js-core'].version"); \
    CPDF=2.5.5; \
    FONT=$(grep -A1 "'Noto Sans':" font-mappings.ts | grep -o "https://[^']*"); \
    cd /work; \
    npm pack "@bentopdf/pymupdf-wasm@$PYMUPDF" "@bentopdf/gs-wasm@$GS" "coherentpdf@$CPDF" \
        "tesseract.js@$TESS" "tesseract.js-core@$TESSCORE" --quiet; \
    mkdir -p /out/pymupdf /out/gs /out/cpdf /out/ocr/core /out/ocr/lang-data /out/ocr/fonts; \
    tar xzf bentopdf-pymupdf-wasm-*.tgz -C /out/pymupdf --strip-components=1; \
    node /in/patch-pymupdf.mjs /out/pymupdf/dist/index.js; \
    tar xzf bentopdf-gs-wasm-*.tgz -C /out/gs --strip-components=1; \
    tar xzf coherentpdf-*.tgz -C /out/cpdf --strip-components=1; \
    tar xzf tesseract.js-core-*.tgz -C /out/ocr/core --strip-components=1; \
    mkdir tess && tar xzf tesseract.js-[0-9]*.tgz -C tess && cp tess/package/dist/worker.min.js /out/ocr/worker.min.js; \
    for l in $OCR_LANGS; do \
      wget -q -O "/out/ocr/lang-data/$l.traineddata.gz" \
        "https://cdn.jsdelivr.net/npm/@tesseract.js-data/$l/4.0.0_best_int/$l.traineddata.gz"; \
    done; \
    wget -q -O "/out/ocr/fonts/$(basename "$FONT")" "$FONT"; \
    for font in \
      "fonts-latin@1.0.0/fonts/NotoSans-Regular.ttf" \
      "fonts-jp@1.0.0/fonts/NotoSansJP-Regular.otf" \
      "fonts-kr@1.0.0/fonts/NotoSansKR-Regular.otf" \
      "fonts-sc@1.0.0/fonts/NotoSansHans-Regular.otf" \
      "fonts-tc@1.0.0/fonts/NotoSansHant-Regular.otf" \
      "fonts-arabic@1.0.0/fonts/NotoNaskhArabic-Regular.ttf" \
      "fonts-hebrew@1.0.0/fonts/NotoSansHebrew-Regular.ttf"; do \
      mkdir -p "/out/fonts/$(dirname "$font")"; \
      wget -q -O "/out/fonts/$font" "https://cdn.jsdelivr.net/npm/@embedpdf/$font"; \
    done

# build: SPA do BentoPDF com base path /pdf/ (BASE_URL, lido pelo vite.config.ts do upstream)
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY patch.mjs patch.test.mjs check-locales.mjs virki-input-check.ts virki-legacy-office.ts virki-navbar.html virki-footer.html virki-chrome.css virki-chrome.js ./virki-patch/
COPY assets ./virki-patch/assets
COPY --from=source /src/package*.json ./
COPY --from=source /src/vendor ./vendor
ENV HUSKY=0 CI=true
RUN npm config set fetch-retries 5 && npm ci
COPY --from=source /src /app
COPY --from=source /src/LICENSE ./public/LICENSE

ARG OLE2_VERSION=1.5.0
RUN npm pack --quiet --pack-destination /tmp "@christophervr/ole2@${OLE2_VERSION}" \
    && mkdir -p node_modules/@christophervr/ole2 \
    && tar xzf /tmp/christophervr-ole2-*.tgz --strip-components=1 -C node_modules/@christophervr/ole2 \
    && rm /tmp/christophervr-ole2-*.tgz

ARG BASE_URL=/pdf/
# Origem (esquema+host+porta) pela qual o navegador acessa o portal. O BentoPDF grava as URLs dos
# WASM no JS em build time e exige mesma origem (Workers usam importScripts), entao
# acessar por outro host (ex.: localhost em vez de 127.0.0.1) faz esses WASM falharem.
ARG WASM_ORIGIN=http://127.0.0.1:8473
ARG OCR_LANGS="eng por"
ENV BASE_URL=${BASE_URL} \
    VITE_WASM_PYMUPDF_URL=${WASM_ORIGIN}/pdf/wasm/pymupdf/ \
    VITE_WASM_GS_URL=${WASM_ORIGIN}/pdf/wasm/gs/assets/ \
    VITE_WASM_CPDF_URL=${WASM_ORIGIN}/pdf/wasm/cpdf/dist/ \
    VITE_TESSERACT_WORKER_URL=${WASM_ORIGIN}/pdf/wasm/ocr/worker.min.js \
    VITE_TESSERACT_CORE_URL=${WASM_ORIGIN}/pdf/wasm/ocr/core \
    VITE_TESSERACT_LANG_URL=${WASM_ORIGIN}/pdf/wasm/ocr/lang-data \
    VITE_OCR_FONT_BASE_URL=${WASM_ORIGIN}/pdf/wasm/ocr/fonts \
    VITE_EMBEDPDF_FONTS_URL=${WASM_ORIGIN}/pdf/wasm/fonts/ \
    DISABLE_GITHUB_STARS=true \
    COMPRESSION_MODE=o \
    NODE_OPTIONS=--max-old-space-size=3072
RUN BENTO_PDF_SOURCE_ROOT=/app node --test ./virki-patch/patch.test.mjs \
    && node ./virki-patch/check-locales.mjs /app
RUN export VITE_TESSERACT_AVAILABLE_LANGUAGES="$(echo $OCR_LANGS | tr ' ' ',')" && npm run build

# production
FROM quay.io/nginx/nginx-unprivileged:alpine-slim@sha256:cc3bcf44f7965b903393e26c316d84b253471d26e62a85cb9c99d27e6f5a547c
LABEL org.opencontainers.image.source="https://github.com/alam00000/bentopdf"
ARG BASE_URL=/pdf/
ENV DISABLE_IPV6=false PORT=8080
USER root
RUN apk upgrade --no-cache
USER nginx
COPY --chown=nginx:nginx --from=build /app/dist /usr/share/nginx/html/pdf
COPY --chown=nginx:nginx --from=wasm-assets /out /usr/share/nginx/html/pdf/wasm
COPY --chown=nginx:nginx --from=source /src/LICENSE /usr/share/nginx/html/pdf/LICENSE
COPY --chown=nginx:nginx --from=source /src/nginx.conf /etc/nginx/nginx.conf
COPY --chown=nginx:nginx --from=build /app/security-headers.conf /etc/nginx/security-headers.conf
COPY --chown=nginx:nginx --from=build /app/security-headers-docs.conf /etc/nginx/security-headers-docs.conf
COPY --chown=nginx:nginx --chmod=755 --from=source /src/nginx-ipv6.sh /docker-entrypoint.d/99-disable-ipv6.sh
COPY --chown=nginx:nginx --chmod=755 --from=source /src/nginx-noindex.sh /docker-entrypoint.d/98-noindex.sh
RUN mkdir -p /etc/nginx/tmp
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
