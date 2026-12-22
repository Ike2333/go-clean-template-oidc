FROM oven/bun:1.4-alpine AS builder

WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ARG VITE_API_BASE_URL
RUN bun run --bun build

FROM nginx:1.31.11-alpine AS proxy
COPY nginx.conf /etc/nginx/templates/default.conf.template
EXPOSE 5173 9001

FROM proxy AS console
COPY --from=builder /build/dist /usr/share/nginx/html
