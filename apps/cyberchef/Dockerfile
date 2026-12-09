# Sub-app CyberChef servido em /cyberchef/ (ver UPSTREAM.md). Nada do codigo fonte vive neste repo:
# o Dockerfile busca o commit fixado em CYBERCHEF_SHA e builda o CyberChef a partir do fonte.
ARG NODE_IMAGE=node:24-alpine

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
RUN npm run postinstall && npm run build

# production
FROM nginxinc/nginx-unprivileged:alpine-slim
LABEL org.opencontainers.image.source="https://github.com/gchq/CyberChef"
USER root
RUN apk upgrade --no-cache
USER nginx
# O build do CyberChef usa caminhos relativos (publicPath ""), entao funciona sob /cyberchef/
COPY --chown=nginx:nginx --from=build /app/build/prod /usr/share/nginx/html/cyberchef
# Texto da licenca Apache-2.0 do upstream, do mesmo SHA fixado, servido junto do app em /cyberchef/LICENSE.txt
# (o upstream nao tem arquivo NOTICE; o build `grunt prod` nao copia a LICENSE para build/prod).
COPY --chown=nginx:nginx --from=source /src/LICENSE /usr/share/nginx/html/cyberchef/LICENSE.txt
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
