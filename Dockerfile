# syntax=docker/dockerfile:1

# ---------- Build ----------
FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev --ignore-scripts

# ---------- Runtime ----------
FROM node:24-trixie-slim
ENV NODE_ENV=production \
    PATH=/opt/venv/bin:$PATH \
    PIP_PATH=/opt/venv/bin/pip \
    TEMP_DIR=/tmp/clipora \
    PORT=3000

# python3 → yt-dlp / gallery-dl · ffmpeg → mezcla y recompresión · tini → señales correctas
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*

# venv propiedad del usuario `node` para poder auto-actualizar yt-dlp al arrancar
RUN python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir --disable-pip-version-check "yt-dlp[default,curl-cffi]" gallery-dl \
 && chown -R node:node /opt/venv

WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/main.js"]
