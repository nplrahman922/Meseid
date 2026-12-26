FROM oven/bun:1 AS base
WORKDIR /app

# Tahap 1: pasang dependensi produksi (di-cache selama package.json tidak berubah)
FROM base AS deps
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

# Tahap 2: image akhir
FROM base AS release
ARG APP_VERSION=v1.1.0
ARG APP_COMMIT_SHA=local
ENV NODE_ENV=production
ENV APP_VERSION=${APP_VERSION}
ENV APP_COMMIT_SHA=${APP_COMMIT_SHA}
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Buat direktori logs dan berikan izin tulis ke user bun
RUN mkdir -p /app/logs/error/api && chown -R bun:bun /app/logs

USER bun
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "bun run db:migrate && exec bun run src/index.ts"]
