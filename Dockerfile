# syntax=docker/dockerfile:1.7
# Imagem do portal: o build estático num nginx que repassa /v1 ao BFF (spec 001).
FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --loglevel=error
COPY index.html tsconfig.json vite.config.ts ./
COPY src/ src/
RUN npx vite build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
