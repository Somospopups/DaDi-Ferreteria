# syntax=docker/dockerfile:1
# Imagen lista para Railway / Render / Fly.io / VPS (SQLite; montar volumen en /app/data para persistir)
FROM node:20-alpine AS build
WORKDIR /app

# herramientas de compilacion por si alguna dependencia nativa lo pide
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
# la base SQLite se crea sola acá en el primer arranque
RUN mkdir -p data

EXPOSE 3000
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
