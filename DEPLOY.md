# Deploying Jetfire Online (Authoritative Multiplayer Server)

This document covers building and deploying the authoritative WebSocket game server (`server.ts`) and React/Vite frontend (`dist/`) to Google Cloud Run (or any Node 22+ container host).

## Runtime Architecture

- **Single authoritative Node.js process (`node server.ts`)** serving:
  - Static production SPA from `dist/` (`express.static`)
  - REST endpoints: `GET /api/health` and `GET /api/rooms`
  - WebSocket binary + JSON control server at `ws(s)://<host>/ws`
- **Fixed 30 Hz authoritative simulation** (`TICK_RATE = 30`, `SUBSTEPS = 2`) with up to `MAX_PLAYERS = 8` humans + `BOTS = 4` persistent AI bots per room (`MAX_ROOMS = 8`, tuned for `< 25 ms` p99 tick budget).
- **Node.js requirement**: Node `22.6+` (verified on `v22.23.5`) for native TypeScript type-stripping (`node server.ts`).

---

## Local Production Build & Start

```bash
npm ci --legacy-peer-deps
npm run build
NODE_ENV=production PORT=3000 ALLOWED_ORIGINS=http://localhost:3000 npm start
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP / WebSocket listen port (`0.0.0.0`). |
| `NODE_ENV` | `development` | Set to `production` to serve `dist/` and enforce strict WebSocket `Origin` checks. |
| `ALLOWED_ORIGINS` | _(empty)_ | Comma-separated list of allowed origins for `/ws` upgrades in production (e.g. `https://jetfire.example.com,https://jetfire-xyz.a.run.app`). |
| `APP_URL` | _(empty)_ | Primary canonical origin automatically added to the allowed-origins set. |
| `TRUSTED_PROXY_HOPS` | `1` | Number of reverse-proxy hops when extracting client IP from `X-Forwarded-For` for per-IP connection/join limits. |
| `MAX_CONN_PER_IP` | `4` | Concurrent `/ws` upgrade limit per client IP (`HTTP 429` beyond limit). |

---

## Dockerfile Example

```dockerfile
FROM node:22-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
```

---

## Google Cloud Run Deployment

Because all live room state resides in server memory and WebSocket sessions stay pinned to a single authoritative process, deploy Cloud Run as a **single always-allocated instance** with long WebSocket timeouts:

```bash
gcloud run deploy jetfire-online \
  --source . \
  --region us-central1 \
  --port 3000 \
  --min-instances 1 \
  --max-instances 1 \
  --timeout 3600 \
  --cpu-always-allocated \
  --concurrency 80 \
  --cpu 2 \
  --memory 1Gi \
  --set-env-vars "NODE_ENV=production,TRUSTED_PROXY_HOPS=1,MAX_CONN_PER_IP=4,ALLOWED_ORIGINS=https://YOUR_SERVICE_URL"
```

### Critical Cloud Run Flags Explained

- `--min-instances 1 --max-instances 1`: Prevents multi-instance split-brain across in-memory rooms and avoids cold-start terrain/process lag.
- `--cpu-always-allocated`: Required for the continuous 30 Hz `hrtime` simulation tick loop to stay responsive between HTTP requests.
- `--timeout 3600`: Maximum 60-minute WebSocket lifetime before Cloud Run cycles the connection (clients automatically reconnect seamlessly inside `RECONNECT_GRACE_MS = 15000` using their session token and `lastEventSeq`).
- `--concurrency 80`: Supports up to `MAX_ROOMS * MAX_PLAYERS` concurrent WebSocket upgrades cleanly alongside `/api/health` checks.
- **Shutdown behavior**: On `SIGTERM` / `SIGINT`, `server.ts` closes all active WebSocket connections with custom close code `4006` (`RESTARTING`), allowing clients to reconnect cleanly once the replacement process comes up.
