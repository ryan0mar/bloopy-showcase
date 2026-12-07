# syntax=docker/dockerfile:1.6

# ---- build ----
FROM node:20-bookworm-slim AS build
WORKDIR /app

# System deps for sharp (webp/png encoding for card images + og-image)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libvips ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .

# Akkurat nå-baren på landing (Vite bake-inn). Overstyr med: docker build --build-arg VITE_LIVEBAR=0 .
ARG VITE_LIVEBAR=1
ENV VITE_LIVEBAR=${VITE_LIVEBAR}

# Bygg både Vite-frontend (dist/) og server TS (dist-server/)
RUN npm run build

# ---- runtime ----
FROM node:20-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8787 \
    CARD_IMAGE_DIR=/data/cards

# Bare runtime-deps (sharp trenger libvips)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libvips ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/server/db ./server/db

# Sørg for at runtime-bruker (node) kan lese statiske assets selv om host-rettigheter
# er restriktive (f.eks. mode 700 på public/ etter macOS umask).
RUN chmod -R a+rX /app/dist /app/public

# Persistent volume for genererte kort-bilder
RUN mkdir -p /data/cards && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 8787
CMD ["node", "dist-server/index.js"]
