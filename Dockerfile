FROM node:24-bookworm-slim AS build
WORKDIR /srv
COPY package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --no-audit --no-fund
COPY . .
RUN npm run build:production && npm prune --omit=dev --offline --no-audit --no-fund
# Both preflight tools must load with only deployed dependencies. No checks or network calls run here.
RUN node --input-type=module -e "await import('./scripts/kr-preflight.mjs'); await import('./scripts/kr-beta-preflight.mjs')"

FROM node:24-bookworm-slim AS api
WORKDIR /srv
COPY --from=build --chown=node:node /srv /srv
USER node
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD ["node","scripts/health.mjs"]
CMD ["node","server/hosted.mjs"]

FROM node:24-bookworm-slim AS browser
RUN apt-get update && apt-get install -y --no-install-recommends chromium chromium-sandbox fonts-noto-cjk && rm -rf /var/lib/apt/lists/*

FROM browser AS worker
WORKDIR /srv
COPY --from=build --chown=node:node /srv /srv
USER node
ENV NODE_ENV=production
HEALTHCHECK NONE
CMD ["node","server/worker.mjs"]

FROM node:24-bookworm-slim AS paged
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv libpango-1.0-0 libpangoft2-1.0-0 fonts-noto-cjk && rm -rf /var/lib/apt/lists/*
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export PIP_CERT=/run/secrets/proxy_ca; fi; python3 -m venv /opt/pdf && /opt/pdf/bin/pip install --disable-pip-version-check --no-cache-dir weasyprint==70.0

# Browser-free alternative. Use only the internal report template and data URIs.
FROM paged AS worker-paged
WORKDIR /srv
COPY --from=build --chown=node:node /srv /srv
USER node
ENV NODE_ENV=production STAMPY_PDF_ENGINE=weasyprint
HEALTHCHECK NONE
CMD ["node","server/worker.mjs"]

FROM api AS web
