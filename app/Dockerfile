# build stage
FROM --platform=$BUILDPLATFORM node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 AS build-stage
# Set environment variables for non-interactive npm installs
ENV NPM_CONFIG_LOGLEVEL=warn
ENV CI=true

RUN apk add --update python3 make g++\
   && rm -rf /var/cache/apk/*

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY stubs stubs
RUN npm install -g pnpm@12.6.0 && pnpm i --ignore-scripts --frozen-lockfile
COPY . .
# Deliberately no BASE_URL here: the bundle is built path-agnostic (relative asset URLs
# plus a `<base href="/">` in index.html) so that one image can be served from any
# subpath. The path is a runtime setting instead -- see the BASE_URL environment variable
# on the production stage below.
ARG VITE_AVAILABLE_LOCALES
ENV VITE_AVAILABLE_LOCALES=${VITE_AVAILABLE_LOCALES}
ARG VITE_TRACKER_ENABLED=false
ARG VITE_PLAUSIBLE_DOMAIN=
ARG VITE_PLAUSIBLE_API_HOST=
ENV VITE_TRACKER_ENABLED=${VITE_TRACKER_ENABLED}
ENV VITE_PLAUSIBLE_DOMAIN=${VITE_PLAUSIBLE_DOMAIN}
ENV VITE_PLAUSIBLE_API_HOST=${VITE_PLAUSIBLE_API_HOST}
ENV VITE_VERCEL_ENV=production
# Precompress hashed assets once instead of compressing each response at runtime.
RUN pnpm build \
    && pnpm test:download-manifest \
    && find dist/assets -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.wasm' \) \
        -exec gzip -9 -n -k {} +

# pandoc engine: the official pandoc.wasm, checked against its published SHA-256 and served from the app's own origin.
FROM --platform=$BUILDPLATFORM alpine:3.21@sha256:bc21487101ae47172509130ee1092cc273a831968d64b617776d1f69c81e42ab AS pandoc-wasm
ARG PANDOC_VERSION=3.14
ARG PANDOC_WASM_ZIP_SHA256=84e1023db1892cfdeb9ee518b8d95e6f6c667bbde7c99f24ec889a2099367ee5
RUN apk add --no-cache curl unzip \
    && curl -fsSL -o /tmp/pandoc.zip "https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-wasm.zip" \
    && echo "${PANDOC_WASM_ZIP_SHA256}  /tmp/pandoc.zip" | sha256sum -c - \
    && mkdir -p /out && unzip -j /tmp/pandoc.zip '*/pandoc.wasm' -d /out \
    && gzip -9 -n -k /out/pandoc.wasm

# production stage
FROM nginx/nginx-unprivileged:alpine@sha256:49e1d0154e09907c0042c8ac6c48b760c3f1a36d0859bbe29be7738134d794b8 AS production-stage

LABEL maintainer="ShareVB <sharevb@gmail.com>" \
      org.opencontainers.image.authors="ShareVB <sharevb@gmail.com>"
LABEL org.opencontainers.image.source=github.com/sharevb/it-tools

ENV VITE_VERCEL_ENV=production

# The path the app is served under. Override it at run time -- `docker run -e
# BASE_URL=/it-tools/`, `environment: BASE_URL: /it-tools/` in a compose file -- and nginx
# rewrites the `<base href>` in index.html on the way out; nothing is baked in. The build
# arg only moves the default, for anyone who prefers to ship an image that is preconfigured
# for a subpath. See docker-entrypoint.d/18-resolve-base-url.envsh and nginx.conf.
ARG BASE_URL=/
ENV BASE_URL=${BASE_URL}
ARG VITE_PLAUSIBLE_API_HOST=
ENV PLAUSIBLE_API_HOST=${VITE_PLAUSIBLE_API_HOST}

COPY --from=build-stage /app/dist /usr/share/nginx/html
COPY --from=pandoc-wasm /out/ /usr/share/nginx/html/wasm/pandoc/

COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY docker-entrypoint.d/ /docker-entrypoint.d/
ENV PORT=8080

# nginx defaults to `worker_processes auto`, which counts the host's cores and
# ignores the container's cpu limit. On a large host that is hundreds of
# workers in a small container: `docker run -m 192m` is enough to get the
# image OOM-killed on startup. Let the entrypoint size the pool from the cgroup
# cpu quota instead. Uncapped containers still get one worker per core.
ENV NGINX_ENTRYPOINT_WORKER_PROCESSES_AUTOTUNE=1

# Render the template once here as well. The entrypoint normally re-renders it
# at startup, so a custom $PORT keeps working, but it cannot do so on a
# read-only filesystem (see docker-entrypoint.d/19-skip-envsubst-if-readonly.envsh).
# Without this the image would fall back to the stock welcome config from the
# base image: no SPA fallback, so deep links 404 on refresh, and no COOP/COEP,
# so the WebAssembly-backed tools stop working.
# Sourcing the entrypoint's own resolver keeps the baked-in BASE_URL normalised and
# validated exactly the way a runtime one would be.
RUN . /docker-entrypoint.d/17-resolve-trusted-proxy.envsh \
    && . /docker-entrypoint.d/18-resolve-base-url.envsh \
    && envsubst '${PORT} ${BASE_URL} ${BASE_URL_REGEX} ${BASE_URL_NO_SLASH_REGEX} ${REAL_IP_DIRECTIVES} ${TRUSTED_PROXY_GEO} ${HSTS_MAX_AGE} ${OIDC_ISSUER_ORIGIN} ${PLAUSIBLE_API_HOST}' \
      < /etc/nginx/templates/default.conf.template \
      > /etc/nginx/conf.d/default.conf

EXPOSE $PORT

CMD ["nginx", "-g", "daemon off;"]
