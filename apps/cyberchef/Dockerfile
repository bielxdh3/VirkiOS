# Sub-app CyberChef servido em /cyberchef/ (ver UPSTREAM.md). Nada do codigo fonte vive neste repo:
# o Dockerfile busca o commit fixado em CYBERCHEF_SHA e builda o CyberChef a partir do fonte.
ARG NODE_IMAGE=node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

# source: CyberChef no SHA fixado
FROM ${NODE_IMAGE} AS source
ARG CYBERCHEF_SHA=32d7d4e3257205120125203034b3b5213cfb0d07
RUN apk add --no-cache git
WORKDIR /src
RUN git init -q . \
    && git remote add origin https://github.com/gchq/CyberChef \
    && git fetch -q --depth 1 origin "$CYBERCHEF_SHA" \
    && git checkout -q FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$CYBERCHEF_SHA" \
    && rm -rf .git

# build: mesmo fluxo do Dockerfile do upstream (npm ci sem scripts, postinstall, npm run build = npx grunt prod)
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=source /src/package.json /src/package-lock.json ./
ENV HUSKY=0 CI=true
RUN npm config set fetch-retries 5 && npm ci --ignore-scripts
COPY --from=source /src /app
COPY patch.mjs patch.test.mjs virki-navbar.html virki-chrome.css virki-chrome.js ./virki-patch/
COPY assets ./virki-patch/assets
# "Show on map" busca o Leaflet no unpkg: o Leaflet 1.9.4 (mesma versao) vem do npm (integridade
# conferida pelo npm) e e servido pelo proprio sub-app em /cyberchef/leaflet/.
RUN sed -i 's#https://unpkg.com/leaflet@1.9.4/dist/#leaflet/#g' src/core/operations/ShowOnMap.mjs \
    && grep -q '"leaflet/leaflet.js"' src/core/operations/ShowOnMap.mjs \
    && mkdir /leaflet && cd /leaflet && npm pack -q leaflet@1.9.4 && tar -xzf leaflet-1.9.4.tgz
RUN node --test ./virki-patch/patch.test.mjs \
    && node ./virki-patch/patch.mjs /app ./virki-patch \
    && npm run postinstall && npm run build \
    && mkdir -p build/prod/fonts \
    && cp ./virki-patch/virki-chrome.css ./virki-patch/virki-chrome.js build/prod/ \
    && cp ./virki-patch/assets/sora-latin-*-normal.woff2 build/prod/fonts/ \
    && cp ./virki-patch/assets/SORA-OFL.txt build/prod/fonts/ \
    && cp -r /leaflet/package/dist build/prod/leaflet \
    && cp /leaflet/package/LICENSE build/prod/leaflet/LICENSE.txt \
    && ! grep -rq "unpkg.com" build/prod

# production
FROM nginxinc/nginx-unprivileged:alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
LABEL org.opencontainers.image.source="https://github.com/gchq/CyberChef"
USER root
RUN apk upgrade --no-cache
USER nginx
# O build do CyberChef usa caminhos relativos (publicPath ""), entao funciona sob /cyberchef/
# Cabecalhos de isolamento e CSP do sub-app (ver default.conf)
COPY --chown=nginx:nginx default.conf /etc/nginx/conf.d/default.conf
COPY --chown=nginx:nginx --from=build /app/build/prod /usr/share/nginx/html/cyberchef
# Texto da licenca Apache-2.0 do upstream, do mesmo SHA fixado, servido junto do app em /cyberchef/LICENSE.txt
# (o upstream nao tem arquivo NOTICE; o build `grunt prod` nao copia a LICENSE para build/prod).
COPY --chown=nginx:nginx --from=source /src/LICENSE /usr/share/nginx/html/cyberchef/LICENSE.txt
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
