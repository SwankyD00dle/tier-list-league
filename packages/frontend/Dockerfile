FROM node:24-alpine AS build
WORKDIR /app
ENV COREPACK_HOME=/usr/local/share/corepack
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
RUN corepack install
COPY scripts/load-env.mjs ./scripts/load-env.mjs
COPY packages/backend/package.json ./packages/backend/package.json
COPY packages/api-schema/package.json ./packages/api-schema/package.json
COPY packages/frontend/package.json ./packages/frontend/package.json
RUN pnpm install --frozen-lockfile --store-dir /pnpm/store && rm -rf /pnpm/store
COPY packages/frontend ./packages/frontend
COPY packages/api-schema ./packages/api-schema
ARG APP_PUBLIC_URL=http://localhost:3000
ARG BACKEND_URL=http://backend:3001
ARG NEXT_PUBLIC_API_BASE_URL=
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV APP_PUBLIC_URL=$APP_PUBLIC_URL
ENV BACKEND_URL=$BACKEND_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p packages/frontend/public && pnpm --filter @tier-list-league/frontend run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=build --chown=node:node /app/packages/frontend/.next/standalone ./
COPY --from=build --chown=node:node /app/packages/frontend/.next/static ./packages/frontend/.next/static
COPY --from=build --chown=node:node /app/packages/frontend/public ./packages/frontend/public
USER node
EXPOSE 3000
CMD ["node", "packages/frontend/server.js"]
