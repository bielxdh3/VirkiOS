FROM node:24-alpine

RUN apk add --no-cache iputils

ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY src ./src
COPY package.json ./package.json

USER node
EXPOSE 3000
CMD ["node", "src/server.mjs"]
