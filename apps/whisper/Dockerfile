# Sub-app whisper.cpp (exemplo whisper.wasm) servido em /whisper/ (ver UPSTREAM.md). Nada do codigo
# fonte vive neste repo: o Dockerfile busca o commit fixado em WHISPER_SHA e compila com emscripten.
ARG EMSDK_IMAGE=emscripten/emsdk:4.0.10@sha256:90b757eb11fa9a0e3ce4d2d9f76d932a56018e4accc37b5a28b2783751e60eb7

# build: whisper.cpp no SHA fixado, exemplo whisper.wasm (README do exemplo: emcmake cmake .. && make)
# (so o alvo libmain: whisper.wasm e apenas configure_file; evita compilar os demais exemplos)
FROM ${EMSDK_IMAGE} AS build
ARG WHISPER_SHA=197887742188b0ca0368e350b6815e57a80e1375
WORKDIR /src
COPY patch.mjs patch.test.mjs virki-navbar.html virki-footer.html virki-chrome.css virki-chrome.js ./virki-patch/
COPY assets ./virki-patch/assets
RUN git init -q . \
    && git remote add origin https://github.com/ggml-org/whisper.cpp \
    && git fetch -q --depth 1 origin "$WHISPER_SHA" \
    && git checkout -q FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$WHISPER_SHA" \
    && rm -rf .git
RUN node --test ./virki-patch/patch.test.mjs
RUN mkdir build-em && cd build-em \
    && emcmake cmake .. -DCMAKE_BUILD_TYPE=Release \
    && make -j"$(nproc)" libmain
# Mesmos arquivos que o deploy do upstream publica (deploy-examples-wasm.yml)
RUN mkdir /site \
    && cp build-em/bin/whisper.wasm/index.html build-em/bin/whisper.wasm/main.js build-em/bin/whisper.wasm/helpers.js /site/ \
    && cp build-em/bin/libmain.js examples/coi-serviceworker.js /site/ \
    # unico patch: modelos ggml vem de /whisper/models/ em vez do huggingface.co
    && sed -i 's#https://huggingface.co/ggerganov/whisper.cpp/resolve/main/#/whisper/models/#g' /site/index.html \
    && ! grep -q huggingface.co /site/index.html \
    && node ./virki-patch/patch.mjs /site ./virki-patch

# models: ggml baixados no build. Nomes como no huggingface (tiny, base, tiny-q5_1, base-q5_1, ...)
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS models
ARG WHISPER_MODELS="tiny base"
ARG MODELS_BASE_URL=https://huggingface.co/ggerganov/whisper.cpp/resolve/main
RUN apk add --no-cache curl
WORKDIR /models
RUN set -eu; for m in $WHISPER_MODELS; do \
      curl -fL --retry 3 -o "ggml-$m.bin" "$MODELS_BASE_URL/ggml-$m.bin"; \
    done; ls -l

# production
FROM quay.io/nginx/nginx-unprivileged:alpine-slim@sha256:9a8911e851d2d43483d4972312b9b46da6f05afb5ac5d28e77ddcf0710d829dc
LABEL org.opencontainers.image.source="https://github.com/ggml-org/whisper.cpp"
USER root
RUN apk upgrade --no-cache
USER nginx
COPY --chown=nginx:nginx default.conf /etc/nginx/conf.d/default.conf
COPY --chown=nginx:nginx --from=build /site /usr/share/nginx/html/whisper
COPY --chown=nginx:nginx --from=build /src/LICENSE /usr/share/nginx/html/whisper/LICENSE
COPY --chown=nginx:nginx --from=models /models /usr/share/nginx/html/whisper/models
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
