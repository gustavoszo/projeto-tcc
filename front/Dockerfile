# ---------- Etapa 1: build (Node + Angular) ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
# Build de produção: usa environment.prod.ts (apiUrl = /api/v1, mesma origem)
RUN npm run build -- --configuration production

# ---------- Etapa 2: servidor estático (nginx) ----------
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /tmp/dist
# Localiza a pasta com o index.html gerado (Angular 17+: dist/<projeto>/browser)
RUN set -e; \
    idx=$(find /tmp/dist -name index.html | head -n 1); \
    [ -n "$idx" ] || { echo "index.html não encontrado em dist/"; exit 1; }; \
    cp -r "$(dirname "$idx")"/. /usr/share/nginx/html/; \
    rm -rf /tmp/dist
EXPOSE 80
