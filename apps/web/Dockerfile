FROM node:24-bookworm

WORKDIR /workspace

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/document-schema/package.json ./packages/document-schema/package.json
COPY packages/lint-rules/package.json ./packages/lint-rules/package.json
COPY packages/spec-runtime/package.json ./packages/spec-runtime/package.json

RUN pnpm install --filter @specforge/web... --frozen-lockfile

WORKDIR /workspace/apps/web

CMD ["pnpm", "dev"]
