# syntax=docker/dockerfile:1
# AURA AI · imagen única (API + SPA)

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist
RUN npm prune --omit=dev \
    && mkdir -p /app/data /app/uploads \
    && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["npm", "start"]
