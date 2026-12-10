FROM node:22.22.1-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22.22.1-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATABASE_PATH=/data/analytics.sqlite
RUN install -d -o node -g node /data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
COPY src/server ./src/server
COPY src/definitions.ts ./src/definitions.ts
USER node
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "src/server/main.ts"]
