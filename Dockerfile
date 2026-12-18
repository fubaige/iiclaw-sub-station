FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production \
    NODE_PORT=3552 \
    DB_FILE=/app/data/gateway.db

# sqlite3 是原生模块：优先下载预编译二进制，失败时可回退到源码编译
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY . .
RUN mkdir -p /app/data

EXPOSE 3552

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.NODE_PORT||process.env.PORT||3552)+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
