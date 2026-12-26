FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
COPY . .
RUN npm install --global pnpm@10.28.2 && pnpm install --frozen-lockfile
RUN pnpm check && pnpm exec next build apps/web --webpack

FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 PATH="/app/node_modules/.bin:${PATH}"
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
CMD ["bash","ops/start.sh"]
