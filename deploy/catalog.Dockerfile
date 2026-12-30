# Optional reuse of an existing web service while verified membership is pending.
FROM node:24-bookworm-slim AS catalog
WORKDIR /srv
COPY package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --no-audit --no-fund
COPY . .
ARG RENDER_GIT_COMMIT
ARG RENDER_GIT_BRANCH
ARG NAVER_MAP_CLIENT_ID
ARG SUPPORT_EMAIL
RUN npm run build:catalog && chmod -R a+rX .stampy-local/catalog scripts

FROM node:24-bookworm-slim
WORKDIR /srv
COPY --from=catalog /srv/.stampy-local/catalog .stampy-local/catalog
COPY --from=catalog /srv/scripts/catalog-server.mjs /srv/scripts/pages-map-config.mjs scripts/
USER node
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
CMD ["node","scripts/catalog-server.mjs"]
