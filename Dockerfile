# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS deps
ENV PNPM_HOME=/pnpm-store-home
ENV PATH="${PNPM_HOME}:${PATH}"
RUN --mount=type=cache,target=/root/.npm npm install --global pnpm@12.15.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/catalog/package.json packages/catalog/package.json
COPY packages/design-system/package.json packages/design-system/package.json
COPY packages/backend/package.json packages/backend/package.json
COPY packages/frontend/package.json packages/frontend/package.json
COPY packages/evals/package.json packages/evals/package.json
COPY packages/data/package.json packages/data/package.json
COPY packages/model/package.json packages/model/package.json
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/catalog packages/catalog
COPY packages/data packages/data
COPY packages/design-system packages/design-system
COPY packages/model packages/model
COPY packages/backend packages/backend
COPY packages/frontend packages/frontend
RUN pnpm --filter "@paneloom/backend..." build \
 && pnpm --filter @paneloom/frontend build \
 && pnpm --filter @paneloom/backend deploy --prod /out \
 && cp -r packages/frontend/dist /out/public \
 && chmod -R a+rX /out

FROM gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e2511532589a7c7e01a753667a74fcc96266e137e8125006b87b0c32d0a AS runtime
ARG VERSION=0.0.0-dev
ARG REVISION=unknown
ARG CREATED=1970-01-01T00:00:00Z
LABEL org.opencontainers.image.title="Paneloom" \
      org.opencontainers.image.description="Prompt-to-dashboard for your own data" \
      org.opencontainers.image.source="https://github.com/sotream/paneloom" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}" \
      org.opencontainers.image.licenses="NOASSERTION" \
      org.opencontainers.image.base.name="gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e2511532589a7c7e01a753667a74fcc96266e137e8125006b87b0c32d0a"
WORKDIR /app
COPY --from=build /out/ /app/
USER 65532:65532
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 CMD ["/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]
ENTRYPOINT ["/nodejs/bin/node", "/app/dist/cli.js"]
CMD ["serve"]
