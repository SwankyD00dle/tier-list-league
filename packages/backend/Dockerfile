FROM node:24-alpine AS base
WORKDIR /app
ENV COREPACK_HOME=/usr/local/share/corepack
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
RUN corepack install
COPY scripts/load-env.mjs ./scripts/load-env.mjs
COPY packages/backend/package.json ./packages/backend/package.json
COPY packages/api-schema/package.json ./packages/api-schema/package.json
COPY packages/frontend/package.json ./packages/frontend/package.json

FROM base AS migrate
RUN pnpm --filter @tier-list-league/backend... install --frozen-lockfile --store-dir /pnpm/store && rm -rf /pnpm/store
COPY packages/backend ./packages/backend
COPY packages/api-schema ./packages/api-schema
WORKDIR /app/packages/backend
CMD ["pnpm", "run", "db:migrate"]

FROM base AS runtime
RUN pnpm --filter @tier-list-league/backend... install --prod --frozen-lockfile --store-dir /pnpm/store && rm -rf /pnpm/store
COPY packages/backend ./packages/backend
COPY packages/api-schema ./packages/api-schema
WORKDIR /app/packages/backend
ENV NODE_ENV=production
USER node
EXPOSE 3001
CMD ["pnpm", "run", "start"]
