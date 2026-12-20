FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY config.mjs crawler.mjs rag.mjs voice-profile.mjs sales-knowledge.mjs sales-dialogue.mjs leads.mjs elevenlabs-service.mjs server.mjs ./
COPY public/ ./public/
COPY scripts/ ./scripts/

RUN mkdir -p /app/data

ENV ASSISTANT_HOST=0.0.0.0 \
    ASSISTANT_PORT=3030 \
    NODE_ENV=production

EXPOSE 3030

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3030/api/health >/dev/null 2>&1 || exit 1

CMD ["node", "server.mjs"]
