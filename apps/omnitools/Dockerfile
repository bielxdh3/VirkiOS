# Sub-app OmniTools servido em /omni/ (ver UPSTREAM.md). Nada do codigo fonte vive neste repo:
# o Dockerfile busca o commit fixado em OMNI_SHA e aplica patch.mjs.
ARG NODE_IMAGE=node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498

# source: OmniTools no SHA fixado
FROM ${NODE_IMAGE} AS source
ARG OMNI_SHA=9244e02923d99cde143ddd5b8d761d9ed0997da4
RUN apk add --no-cache git
WORKDIR /src
RUN git init -q . \
    && git remote add origin https://github.com/iib0011/omni-tools \
    && git fetch -q --depth 1 origin "$OMNI_SHA" \
    && git checkout -q FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$OMNI_SHA" \
    && rm -rf .git

# wasm-assets: o que o OmniTools busca de unpkg/b-cdn/cdnjs em runtime (URLs fixas no codigo), servido localmente.
# Versoes exatas das URLs originais (src/lib/ffmpeg.ts, src/lib/ghostscript/gs-worker.js, form-pdf/index.tsx;
# browser-image-compression: versao do package-lock, a lib busca a si mesma no jsDelivr).
FROM ${NODE_IMAGE} AS wasm-assets
ARG FFMPEG_CORE_VERSION=0.12.6
ARG PDFJS_VERSION=3.11.174
ARG BIC_VERSION=2.0.2
ARG GS_WASM_URL=https://cdn-wasm.b-cdn.net/gs-worker.wasm
ARG GS_WASM_SHA256=2d093d358b088dfa678ad3edc1ccaddfbd5d42addecb452b4d16e5bd13db0232
WORKDIR /work
RUN set -eu; \
    npm pack "@ffmpeg/core@$FFMPEG_CORE_VERSION" "pdfjs-dist@$PDFJS_VERSION" "browser-image-compression@$BIC_VERSION" --quiet; \
    mkdir -p /out/ffmpeg /work/ffmpeg-pkg /work/pdfjs-pkg /work/bic-pkg; \
    tar xzf ffmpeg-core-*.tgz -C /work/ffmpeg-pkg; \
    cp /work/ffmpeg-pkg/package/dist/esm/ffmpeg-core.js /work/ffmpeg-pkg/package/dist/esm/ffmpeg-core.wasm /out/ffmpeg/; \
    tar xzf pdfjs-dist-*.tgz -C /work/pdfjs-pkg; \
    cp /work/pdfjs-pkg/package/build/pdf.worker.min.js /out/pdf.worker.min.js; \
    tar xzf browser-image-compression-*.tgz -C /work/bic-pkg; \
    cp /work/bic-pkg/package/dist/browser-image-compression.js /out/browser-image-compression.js; \
    wget -q -O /out/gs-worker.wasm "$GS_WASM_URL"; \
    echo "$GS_WASM_SHA256  /out/gs-worker.wasm" | sha256sum -c -

# build: SPA do OmniTools com base path /omni/
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=source /src/package*.json ./
ENV HUSKY=0 CI=true
RUN npm config set fetch-retries 5 && npm ci
COPY --from=source /src /app
COPY patch.mjs patch.test.mjs virki-header.tsx virki-header.css ./virki-patch/
COPY assets ./virki-patch/assets
ARG BASE_URL=/omni/
ARG OMNI_SHA=9244e02923d99cde143ddd5b8d761d9ed0997da4
ENV BASE_URL=${BASE_URL} NODE_OPTIONS=--max-old-space-size=3072
RUN node --test ./virki-patch/patch.test.mjs \
    && node ./virki-patch/patch.mjs "$(echo "$OMNI_SHA" | cut -c1-7)" \
    && npm run build

# production
FROM quay.io/nginx/nginx-unprivileged:alpine-slim@sha256:9a8911e851d2d43483d4972312b9b46da6f05afb5ac5d28e77ddcf0710d829dc
LABEL org.opencontainers.image.source="https://github.com/iib0011/omni-tools"
USER root
RUN apk upgrade --no-cache
USER nginx
COPY --chown=nginx:nginx --from=build /app/dist /usr/share/nginx/html/omni
COPY --chown=nginx:nginx --from=wasm-assets /out /usr/share/nginx/html/omni/wasm
COPY --chown=nginx:nginx --from=source /src/LICENSE /usr/share/nginx/html/omni/LICENSE
COPY --chown=nginx:nginx site.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
