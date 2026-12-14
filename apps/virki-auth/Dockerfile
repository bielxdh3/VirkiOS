FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --ignore-scripts
COPY sdk ./sdk
RUN npm run build && rm -f sdk/dist/*.test.* && npm prune --omit=dev

FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/sdk/dist ./sdk/dist
COPY package.json schema.sql ./
COPY src ./src
USER node
EXPOSE 3100
CMD ["node", "src/index.mjs"]
