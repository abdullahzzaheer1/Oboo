# syntax=docker/dockerfile:1
# Oboo web app - static build served by nginx, which also proxies /api to the API container.
#   docker build -f apps/web/Dockerfile -t oboo-web .

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @oboo/web --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
# Optional AI voice agents: docker build --build-arg VITE_ELEVENLABS_APP_AGENT_ID=agent_... (see .env.example).
ARG VITE_ELEVENLABS_SITE_AGENT_ID=""
ARG VITE_ELEVENLABS_APP_AGENT_ID=""
RUN npm run build -w @oboo/web && find apps/web/dist -name '*.map' -delete

FROM nginx:1.29-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
