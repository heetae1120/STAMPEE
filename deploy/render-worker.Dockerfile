# Render uses the final stage. Build the PDF worker without frontend sources.
FROM node:24-bookworm-slim AS dependencies
WORKDIR /srv
COPY package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --omit=dev --no-audit --no-fund
COPY server ./server
COPY app/data ./app/data
COPY assets/fonts/PretendardVariable.woff2 ./assets/fonts/
COPY scripts/kr9-deploy.mjs scripts/kr-beta-preflight.mjs scripts/pdf-check.mjs ./scripts/
RUN chmod -R a+rX app assets scripts server package*.json
RUN node --input-type=module -e "await import('./scripts/kr9-deploy.mjs'); await import('./scripts/pdf-check.mjs')"
ARG RENDER_GIT_COMMIT
RUN printf %s "$RENDER_GIT_COMMIT" > image-revision

FROM node:24-bookworm-slim AS paged
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv libpango-1.0-0 libpangoft2-1.0-0 fonts-noto-cjk && rm -rf /var/lib/apt/lists/*
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export PIP_CERT=/run/secrets/proxy_ca; fi; python3 -m venv /opt/pdf && /opt/pdf/bin/pip install --disable-pip-version-check --no-cache-dir weasyprint==70.0

WORKDIR /srv
COPY --from=dependencies /srv /srv
USER node
ENV NODE_ENV=production STAMPY_PDF_ENGINE=weasyprint
HEALTHCHECK --interval=60s --timeout=15s --start-period=60s CMD ["node","scripts/kr9-deploy.mjs","monitor"]
CMD ["node","scripts/kr9-deploy.mjs","worker"]
