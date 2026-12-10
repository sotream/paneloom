# syntax=docker/dockerfile:1
FROM node:26-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS deps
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
 && find /out/node_modules /out/dist /out/public \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' -o -iname '*.md' \) -type f -delete \
 && rm -rf /out/node_modules/.pnpm/@anthropic-ai+sdk@*/node_modules/@anthropic-ai/sdk/src \
 && rm -rf /out/node_modules/.pnpm/@types+* && find /out/node_modules -type d -name '@types' -prune -exec rm -rf {} + \
 && chmod -R a+rX /out

FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:856db4bb580bcae43603aeba041fb63ed778add6d65a48a09dcdf6005a271b2c AS runtime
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
      org.opencontainers.image.base.name="gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1d736cf8b5716c07a245301f92717143215d248fd55771ee1936ef4b3302e531"
WORKDIR /app
COPY --from=build /out/ /app/
USER 65532:65532
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 CMD ["/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]
ENTRYPOINT ["/nodejs/bin/node", "/app/dist/cli.js"]
CMD ["serve"]
