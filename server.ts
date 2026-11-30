import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer, WebSocket } from 'ws'
import {
  BACKPRESSURE_CLOSE_BYTES,
  BACKPRESSURE_SKIP_BYTES,
  CLOSE_CODES,
  DECODE_ERROR_LIMIT,
  DECODE_ERROR_WINDOW_MS,
  HELLO_TIMEOUT_MS,
  INPUT_RATE_BURST,
  INPUT_RATE_PER_SEC,
  LINK_DEAD_MS,
  LOBBY_RATE_PER_SEC,
  MAX_CONN_PER_IP,
  MAX_PLAYERS,
  MAX_ROOMS,
  MAX_WS_PAYLOAD_BYTES,
  OP_INPUT,
  OP_PING,
  PROTOCOL_VERSION,
  TICK_DT,
  TICK_RATE,
} from './shared/constants.ts'
import {
  DecodeError,
  decodeInputPacket,
  decodePing,
  encodeEventBatch,
  encodePong,
  encodeSnapshot,
  peekOpcode,
} from './shared/codec.ts'
import { GameRoom, sanitizeCallsign } from './shared/room.ts'
import { prewarmTerrain } from './shared/terrain.ts'
import type {
  ClientControlMsg,
  PublicRoomSummary,
  ServerControlMsg,
} from './shared/types.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

interface TokenBucket {
  tokens: number
  lastMs: number
  ratePerSec: number
  burst: number
}

interface ConnMeta {
  ws: WebSocket
  ip: string
  helloDone: boolean
  helloTimer: NodeJS.Timeout
  lastRecvMs: number
  lastWsPingSentMs: number
  rttMs: number
  roomId: string | null
  playerId: number | null
  decodeErrorTimes: number[]
  inputBucket: TokenBucket
  lobbyBucket: TokenBucket
}

export interface GameServerOptions {
  port?: number
  host?: string
  isProd?: boolean
  skipVite?: boolean
  enforceOrigin?: boolean
  allowedOrigins?: string[]
  trustedProxyHops?: number
  maxConnPerIp?: number
  maxRooms?: number
}

export interface GameServerHandle {
  server: http.Server
  wss: WebSocketServer
  port: number
  getHealth: () => {
    ok: boolean
    rooms: number
    tickAvgMs: number
    tickMaxMs: number
    tickP99Ms: number
    uptimeSec: number
  }
  getRooms: () => PublicRoomSummary[]
  shutdown: (reason?: string) => Promise<void>
}

function consumeToken(bucket: TokenBucket, nowMs: number, cost = 1): boolean {
  const elapsedSec = Math.max(0, (nowMs - bucket.lastMs) / 1000)
  bucket.lastMs = nowMs
  bucket.tokens = Math.min(bucket.burst, bucket.tokens + elapsedSec * bucket.ratePerSec)
  if (bucket.tokens < cost) return false
  bucket.tokens -= cost
  return true
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length || bufA.length === 0) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function extractClientIp(req: http.IncomingMessage, trustedProxyHops: number): string {
  const xffRaw = req.headers['x-forwarded-for']
  if (trustedProxyHops > 0 && xffRaw) {
    const joined = Array.isArray(xffRaw) ? xffRaw.join(',') : xffRaw
    const parts = joined
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length > 0) {
      const idx = Math.max(0, parts.length - trustedProxyHops)
      return parts[idx]
    }
  }
  return req.socket.remoteAddress || 'unknown'
}

function buildAllowedOrigins(extraOrigins?: string[]): Set<string> {
  const set = new Set<string>()
  const addOrigin = (raw?: string) => {
    if (!raw) return
    const trimmed = raw.trim()
    if (!trimmed) return
    try {
      set.add(new URL(trimmed).origin)
    } catch {
      set.add(trimmed)
    }
  }
  const envOrigins = process.env.ALLOWED_ORIGINS
  if (envOrigins) {
    for (const part of envOrigins.split(',')) addOrigin(part)
  }
  addOrigin(process.env.APP_URL)
  if (extraOrigins) {
    for (const o of extraOrigins) addOrigin(o)
  }
  return set
}

function makeRoomCode(existing: ReadonlyMap<string, GameRoom>): string {
  for (let attempt = 0; attempt < 64; attempt++) {
    let code = ''
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]
    }
    if (!existing.has(code)) return code
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase()
}

export async function createGameServer(options: GameServerOptions = {}): Promise<GameServerHandle> {
  // Synchronously pre-warm default terrain before binding/ticking (avoids ~428ms cold spike)
  prewarmTerrain(7, 0.33)

  const port = options.port ?? (Number(process.env.PORT) || 3000)
  const host = options.host ?? '0.0.0.0'
  const isProd = options.isProd ?? process.env.NODE_ENV === 'production'
  const enforceOrigin = options.enforceOrigin ?? isProd
  const allowedOrigins = buildAllowedOrigins(options.allowedOrigins)
  const trustedProxyHops = options.trustedProxyHops ?? Math.max(0, Number(process.env.TRUSTED_PROXY_HOPS ?? 1) || 0)
  const maxConnPerIp = options.maxConnPerIp ?? Math.max(1, Number(process.env.MAX_CONN_PER_IP ?? MAX_CONN_PER_IP) || MAX_CONN_PER_IP)
  const maxRooms = options.maxRooms ?? MAX_ROOMS

  const app = express()
  app.use(express.json())

  const rooms = new Map<string, GameRoom>()
  const connByWs = new Map<WebSocket, ConnMeta>()
  const connCountByIp = new Map<string, number>()
  const ipJoinBucket = new Map<string, TokenBucket>()
  const lobbySubscribers = new Set<WebSocket>()
  const playerSocketMap = new Map<string, WebSocket>() // `${roomId}:${playerId}` -> ws

  const tickDurationsMs: number[] = []
  let tickMaxMs = 0
  const startTimeMs = Date.now()
  let shuttingDown = false

  function getPublicRoomsPayload(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = []
    for (const room of rooms.values()) {
      if (!room.isPublic) continue
      out.push(room.getSummary())
    }
    out.sort((a, b) => b.createdAtMs - a.createdAtMs)
    return out
  }

  function getHealthStats() {
    const count = tickDurationsMs.length
    let avg = 0
    let p99 = 0
    if (count > 0) {
      let sum = 0
      for (const v of tickDurationsMs) sum += v
      avg = Number((sum / count).toFixed(3))
      const sorted = tickDurationsMs.slice().sort((a, b) => a - b)
      const p99Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))
      p99 = Number(sorted[p99Idx].toFixed(3))
    }
    return {
      ok: !shuttingDown,
      rooms: rooms.size,
      tickAvgMs: avg,
      tickMaxMs: Number(tickMaxMs.toFixed(3)),
      tickP99Ms: p99,
      uptimeSec: Number(((Date.now() - startTimeMs) / 1000).toFixed(1)),
    }
  }

  function sendJson(ws: WebSocket | undefined, msg: ServerControlMsg): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      /* ignore broken pipe */
    }
  }

  function broadcastLobbyUpdate(): void {
    const payload: ServerControlMsg = { type: 'rooms', rooms: getPublicRoomsPayload() }
    for (const ws of lobbySubscribers) {
      if (ws.readyState !== WebSocket.OPEN) {
        lobbySubscribers.delete(ws)
        continue
      }
      const meta = connByWs.get(ws)
      if (meta && meta.roomId === null && meta.helloDone) {
        sendJson(ws, payload)
      }
    }
  }

  function broadcastRoster(room: GameRoom): void {
    const msg: ServerControlMsg = {
      type: 'roster',
      roomId: room.roomId,
      hostId: room.hostId,
      roster: room.getRoster(),
    }
    for (const p of room.world.players) {
      if (!p.connected) continue
      const ws = playerSocketMap.get(`${room.roomId}:${p.id}`)
      sendJson(ws, msg)
    }
  }

  function detachFromRoom(conn: ConnMeta, permanentLeave: boolean): void {
    if (conn.roomId === null || conn.playerId === null) return
    const { roomId, playerId } = conn
    conn.roomId = null
    conn.playerId = null

    const key = `${roomId}:${playerId}`
    if (playerSocketMap.get(key) === conn.ws) {
      playerSocketMap.delete(key)
    }

    const room = rooms.get(roomId)
    if (!room) return

    if (permanentLeave) {
      room.removePlayer(playerId)
    } else {
      room.markDisconnected(playerId)
    }

    if (room.playerCount === 0) {
      rooms.delete(roomId)
      broadcastLobbyUpdate()
      return
    }

    broadcastRoster(room)
    broadcastLobbyUpdate()
  }

  function recordDecodeError(conn: ConnMeta): void {
    const now = Date.now()
    conn.decodeErrorTimes.push(now)
    const cutoff = now - DECODE_ERROR_WINDOW_MS
    while (conn.decodeErrorTimes.length > 0 && conn.decodeErrorTimes[0] < cutoff) {
      conn.decodeErrorTimes.shift()
    }
    if (conn.decodeErrorTimes.length >= DECODE_ERROR_LIMIT) {
      conn.ws.close(CLOSE_CODES.MALFORMED, 'Malformed frames')
    }
  }

  function checkIpJoinRate(ip: string, nowMs: number): boolean {
    let bucket = ipJoinBucket.get(ip)
    if (!bucket) {
      bucket = { tokens: 20, lastMs: nowMs, ratePerSec: 4, burst: 20 }
      ipJoinBucket.set(ip, bucket)
    }
    return consumeToken(bucket, nowMs, 1)
  }

  app.get('/api/health', (_req, res) => {
    res.json(getHealthStats())
  })

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRoomsPayload() })
  })

  if (!isProd && !options.skipVite) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else if (isProd) {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  const server = http.createServer(app)
  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  })

  server.on('upgrade', (req, socket, head) => {
    if (shuttingDown) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n')
      socket.destroy()
      return
    }
    let pathname = '/'
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n')
      socket.destroy()
      return
    }
    if (pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n')
      socket.destroy()
      return
    }

    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : ''
    if (enforceOrigin) {
      let originValid = false
      if (originHeader) {
        try {
          const parsed = new URL(originHeader)
          // Allow the explicit list, or a same-origin page: the page that opened this socket was
          // served from the very host the socket is connecting to (so a published URL, a custom
          // domain or a preview URL all work without having to be listed in ALLOWED_ORIGINS).
          const fwdHost = String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim().toLowerCase()
          const reqHost = String(req.headers.host ?? '').trim().toLowerCase()
          const originHost = parsed.host.toLowerCase()
          originValid =
            allowedOrigins.has(parsed.origin) ||
            (originHost !== '' && (originHost === fwdHost || originHost === reqHost))
        } catch {
          originValid = false
        }
      }
      if (!originValid) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
        socket.destroy()
        return
      }
    }

    const ip = extractClientIp(req, trustedProxyHops)
    const activeForIp = connCountByIp.get(ip) ?? 0
    if (activeForIp >= maxConnPerIp) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n')
      socket.destroy()
      return
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      if ('setNoDelay' in socket && typeof (socket as { setNoDelay?: (noDelay: boolean) => void }).setNoDelay === 'function') {
        ;(socket as { setNoDelay: (noDelay: boolean) => void }).setNoDelay(true)
      }
      wss.emit('connection', ws, req, ip)
    })
  })

  function handleJoinOrReconnect(
    conn: ConnMeta,
    roomIdRaw: unknown,
    callsignRaw: unknown,
    tokenRaw?: unknown,
    lastEventSeqRaw?: unknown,
  ): void {
    const roomId = typeof roomIdRaw === 'string' ? roomIdRaw.trim().toUpperCase() : ''
    const room = rooms.get(roomId)
    if (!room) {
      sendJson(conn.ws, { type: 'error', code: 'BAD_ROOM', message: `Room "${roomId}" was not found.` })
      conn.ws.close(CLOSE_CODES.BAD_ROOM, 'Bad room')
      return
    }

    let matchedToken: string | undefined
    if (typeof tokenRaw === 'string' && tokenRaw.length > 0) {
      for (const entry of room.getPlayerTokens()) {
        if (timingSafeHexEqual(tokenRaw, entry.token)) {
          matchedToken = entry.token
          break
        }
      }
      if (!matchedToken) {
        sendJson(conn.ws, { type: 'error', code: 'BAD_TOKEN', message: 'Invalid reconnect token.' })
        conn.ws.close(CLOSE_CODES.BAD_TOKEN, 'Bad token')
        return
      }
    }

    const newToken = matchedToken ?? crypto.randomBytes(32).toString('hex')
    const callsign = sanitizeCallsign(callsignRaw, 'PILOT')
    const res = room.joinOrReconnect(callsign, newToken, matchedToken)
    if ('error' in res) {
      if (res.error === 'FULL') {
        sendJson(conn.ws, { type: 'error', code: 'ROOM_FULL', message: `Room "${roomId}" is full.` })
        conn.ws.close(CLOSE_CODES.ROOM_FULL, 'Room full')
      } else {
        sendJson(conn.ws, { type: 'error', code: 'BAD_TOKEN', message: 'Invalid reconnect token.' })
        conn.ws.close(CLOSE_CODES.BAD_TOKEN, 'Bad token')
      }
      return
    }

    if (conn.roomId !== null && conn.roomId !== roomId) {
      detachFromRoom(conn, true)
    }

    const slotKey = `${roomId}:${res.playerId}`
    const prevWs = playerSocketMap.get(slotKey)
    if (prevWs && prevWs !== conn.ws && prevWs.readyState === WebSocket.OPEN) {
      const prevMeta = connByWs.get(prevWs)
      if (prevMeta) {
        // Clear room assignment before closing so prevWs close handler does not mark ghost!
        prevMeta.roomId = null
        prevMeta.playerId = null
      }
      prevWs.close(CLOSE_CODES.REPLACED, 'Replaced by new connection')
    }

    playerSocketMap.set(slotKey, conn.ws)
    conn.roomId = roomId
    conn.playerId = res.playerId

    const lastEventSeq = Number.isFinite(Number(lastEventSeqRaw)) ? Math.max(0, Math.floor(Number(lastEventSeqRaw))) : 0
    const { missed } = res.isReconnect ? room.getMissedEvents(lastEventSeq) : { missed: [] }

    sendJson(conn.ws, {
      type: 'fullState',
      roomId,
      token: res.token,
      playerId: res.playerId,
      hostId: room.hostId,
      isReconnect: res.isReconnect,
      config: room.world.config,
      roster: room.getRoster(),
      missedEvents: missed,
      serverTick: room.world.tick,
      eventSeq: room.world.nextEventSeq - 1,
    })

    broadcastRoster(room)
    broadcastLobbyUpdate()
  }

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, ipRaw?: string) => {
    const ip = ipRaw || 'unknown'
    connCountByIp.set(ip, (connCountByIp.get(ip) ?? 0) + 1)
    ws.binaryType = 'nodebuffer'

    const nowMs = Date.now()
    const helloTimer = setTimeout(() => {
      const m = connByWs.get(ws)
      if (m && !m.helloDone) {
        ws.close(CLOSE_CODES.MALFORMED, 'Hello timeout')
      }
    }, HELLO_TIMEOUT_MS)

    const conn: ConnMeta = {
      ws,
      ip,
      helloDone: false,
      helloTimer,
      lastRecvMs: nowMs,
      lastWsPingSentMs: 0,
      rttMs: 0,
      roomId: null,
      playerId: null,
      decodeErrorTimes: [],
      inputBucket: { tokens: INPUT_RATE_BURST, lastMs: nowMs, ratePerSec: INPUT_RATE_PER_SEC, burst: INPUT_RATE_BURST },
      lobbyBucket: { tokens: LOBBY_RATE_PER_SEC, lastMs: nowMs, ratePerSec: LOBBY_RATE_PER_SEC, burst: LOBBY_RATE_PER_SEC },
    }
    connByWs.set(ws, conn)
    lobbySubscribers.add(ws)

    ws.on('message', (rawData: Buffer | ArrayBuffer | Buffer[], isBinary: boolean) => {
      const now = Date.now()
      conn.lastRecvMs = now

      if (isBinary) {
        if (!conn.helloDone) {
          ws.close(CLOSE_CODES.MALFORMED, 'Binary before hello')
          return
        }
        const buf = Array.isArray(rawData)
          ? Buffer.concat(rawData)
          : rawData instanceof ArrayBuffer
            ? Buffer.from(rawData)
            : rawData
        const ab = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
        try {
          const opcode = peekOpcode(ab)
          if (opcode === OP_PING) {
            const ping = decodePing(ab)
            const pong = encodePong(ping.seq, ping.clientSendMs, Date.now())
            if (ws.readyState === WebSocket.OPEN) ws.send(pong)
            return
          }
          if (opcode === OP_INPUT) {
            if (!consumeToken(conn.inputBucket, now, 1)) {
              ws.close(CLOSE_CODES.RATE_ABUSE, 'Input rate limit exceeded')
              return
            }
            const frames = decodeInputPacket(ab)
            if (conn.roomId !== null && conn.playerId !== null) {
              const room = rooms.get(conn.roomId)
              if (room) {
                room.enqueueInputFrames(conn.playerId, frames)
              }
            }
            return
          }
          throw new DecodeError(`Unsupported client opcode: ${opcode}`)
        } catch (err) {
          if (err instanceof DecodeError) {
            recordDecodeError(conn)
            return
          }
          recordDecodeError(conn)
          return
        }
      }

      // JSON control frame
      if (!consumeToken(conn.lobbyBucket, now, 1)) {
        ws.close(CLOSE_CODES.RATE_ABUSE, 'Lobby rate limit exceeded')
        return
      }
      let msg: ClientControlMsg
      try {
        msg = JSON.parse(String(rawData)) as ClientControlMsg
        if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
          throw new DecodeError('Invalid JSON control payload')
        }
      } catch {
        recordDecodeError(conn)
        return
      }

      if (!conn.helloDone) {
        if (msg.type !== 'hello') {
          recordDecodeError(conn)
          return
        }
        if (msg.protocolVersion !== PROTOCOL_VERSION) {
          ws.close(CLOSE_CODES.BAD_VERSION, 'Unsupported protocol version')
          return
        }
        conn.helloDone = true
        clearTimeout(conn.helloTimer)
        sendJson(ws, {
          type: 'welcome',
          protocolVersion: PROTOCOL_VERSION,
          rooms: getPublicRoomsPayload(),
        })
        if (msg.roomId) {
          if (!checkIpJoinRate(conn.ip, now)) {
            ws.close(CLOSE_CODES.RATE_ABUSE, 'Join rate limit exceeded')
            return
          }
          handleJoinOrReconnect(conn, msg.roomId, msg.callsign, msg.token, msg.lastEventSeq)
        }
        return
      }

      if (msg.type === 'listRooms') {
        sendJson(ws, { type: 'rooms', rooms: getPublicRoomsPayload() })
        return
      }

      if (msg.type === 'createRoom') {
        if (!checkIpJoinRate(conn.ip, now)) {
          ws.close(CLOSE_CODES.RATE_ABUSE, 'Room create rate limit exceeded')
          return
        }
        if (rooms.size >= maxRooms) {
          sendJson(ws, { type: 'error', code: 'SERVER_FULL', message: 'Server room capacity reached.' })
          return
        }
        detachFromRoom(conn, true)
        const roomId = makeRoomCode(rooms)
        const cfg = typeof msg.killGoal === 'number' ? { killGoal: msg.killGoal } : undefined
        const room = new GameRoom(roomId, msg.isPublic !== false, Date.now(), cfg)
        rooms.set(roomId, room)
        handleJoinOrReconnect(conn, roomId, msg.callsign)
        return
      }

      if (msg.type === 'joinRoom') {
        if (!checkIpJoinRate(conn.ip, now)) {
          ws.close(CLOSE_CODES.RATE_ABUSE, 'Join rate limit exceeded')
          return
        }
        handleJoinOrReconnect(conn, msg.roomId, msg.callsign, msg.token, msg.lastEventSeq)
        return
      }

      if (msg.type === 'rematch') {
        if (conn.roomId === null || conn.playerId === null) return
        const room = rooms.get(conn.roomId)
        if (!room) return
        if (room.rematch(conn.playerId)) {
          broadcastRoster(room)
          broadcastLobbyUpdate()
        }
        return
      }

      if (msg.type === 'leave') {
        detachFromRoom(conn, true)
        return
      }

      recordDecodeError(conn)
    })

    const cleanup = (permanent: boolean) => {
      clearTimeout(conn.helloTimer)
      lobbySubscribers.delete(ws)
      if (connByWs.delete(ws)) {
        const cur = connCountByIp.get(ip) ?? 1
        if (cur <= 1) connCountByIp.delete(ip)
        else connCountByIp.set(ip, cur - 1)
      }
      detachFromRoom(conn, permanent)
    }

    ws.on('pong', () => {
      conn.lastRecvMs = Date.now()
      if (conn.lastWsPingSentMs > 0) {
        conn.rttMs = Math.max(0, Math.min(1000, Date.now() - conn.lastWsPingSentMs))
        if (conn.roomId !== null && conn.playerId !== null) {
          const room = rooms.get(conn.roomId)
          const p = room?.getPlayer(conn.playerId)
          if (p) p.rttMs = conn.rttMs
        }
      }
    })

    ws.on('close', () => cleanup(false))
    ws.on('error', () => cleanup(false))
  })

  // Sweep dead links (server drops clients after 6s silence) + sample RTT every 2s
  let pingCounter = 0
  const silenceSweep = setInterval(() => {
    const now = Date.now()
    pingCounter++
    for (const conn of connByWs.values()) {
      if (now - conn.lastRecvMs > LINK_DEAD_MS) {
        conn.ws.terminate()
        continue
      }
      if (pingCounter % 2 === 0 && conn.ws.readyState === WebSocket.OPEN) {
        conn.lastWsPingSentMs = now
        try {
          conn.ws.ping()
        } catch {
          /* ignore */
        }
      }
    }
  }, 1000)

  // Fixed-rate 30 Hz hrtime accumulator tick loop
  const TICK_NS = BigInt(Math.round(1_000_000_000 / TICK_RATE))
  const MAX_DELTA_NS = 250_000_000n // clamp frame gap <= 250 ms
  let lastHr = process.hrtime.bigint()
  let accNs = 0n
  let tickTimer: NodeJS.Timeout | null = null

  function runSingleServerTick(): void {
    const t0 = process.hrtime.bigint()
    const serverTimeMs = Date.now()
    let lobbyChanged = false

    for (const [roomId, room] of rooms) {
      const { events, removedGhostIds } = room.step(TICK_DT)
      if (removedGhostIds.length > 0) {
        lobbyChanged = true
        broadcastRoster(room)
      }
      if (room.isExpiredEmpty) {
        rooms.delete(roomId)
        lobbyChanged = true
        continue
      }
      const eventBytes = events.length > 0 ? encodeEventBatch(events) : null
      for (const p of room.world.players) {
        if (!p.connected) continue
        const ws = playerSocketMap.get(`${roomId}:${p.id}`)
        if (!ws || ws.readyState !== WebSocket.OPEN) continue

        if (ws.bufferedAmount > BACKPRESSURE_CLOSE_BYTES) {
          ws.close(CLOSE_CODES.BACKPRESSURE, 'Client backpressure limit exceeded')
          continue
        }
        if (eventBytes) {
          ws.send(eventBytes)
        }
        if (ws.bufferedAmount > BACKPRESSURE_SKIP_BYTES) {
          continue
        }
        const snap = encodeSnapshot(room.world, p, serverTimeMs)
        ws.send(snap)
      }
    }

    if (lobbyChanged) {
      broadcastLobbyUpdate()
    }

    const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6
    if (elapsedMs > 20) {
      console.warn(`[server] slow tick: ${elapsedMs.toFixed(2)} ms (rooms=${rooms.size})`)
    }
    if (elapsedMs > tickMaxMs) tickMaxMs = elapsedMs
    tickDurationsMs.push(elapsedMs)
    if (tickDurationsMs.length > 300) tickDurationsMs.shift()
  }

  function scheduleLoop(): void {
    if (shuttingDown) return
    const nowHr = process.hrtime.bigint()
    let deltaNs = nowHr - lastHr
    lastHr = nowHr
    if (deltaNs > MAX_DELTA_NS) deltaNs = MAX_DELTA_NS
    accNs += deltaNs

    let steps = 0
    while (accNs >= TICK_NS && steps < 5) {
      accNs -= TICK_NS
      runSingleServerTick()
      steps++
    }
    if (accNs > TICK_NS * 2n) accNs = TICK_NS

    const remNs = TICK_NS - accNs
    const delayMs = remNs > 2_000_000n ? Number(remNs / 1_000_000n) - 1 : 0
    if (delayMs >= 2) {
      tickTimer = setTimeout(scheduleLoop, delayMs)
    } else {
      tickTimer = setTimeout(() => setImmediate(scheduleLoop), 0)
    }
  }

  await new Promise<void>((resolve, reject) => {
    const onErr = (err: Error) => reject(err)
    server.once('error', onErr)
    server.listen(port, host, () => {
      server.off('error', onErr)
      resolve()
    })
  })

  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port
  scheduleLoop()

  async function shutdown(reason = 'Server shutting down'): Promise<void> {
    if (shuttingDown) return
    shuttingDown = true
    if (tickTimer) {
      clearTimeout(tickTimer)
      tickTimer = null
    }
    clearInterval(silenceSweep)
    for (const conn of connByWs.values()) {
      clearTimeout(conn.helloTimer)
      try {
        conn.ws.close(CLOSE_CODES.RESTARTING, reason)
      } catch {
        /* ignore */
      }
    }
    await new Promise<void>((resolve) => {
      const guard = setTimeout(() => resolve(), 5000)
      guard.unref()
      wss.close(() => {
        server.close(() => {
          clearTimeout(guard)
          resolve()
        })
      })
    })
  }

  return {
    server,
    wss,
    port: actualPort,
    getHealth: getHealthStats,
    getRooms: getPublicRoomsPayload,
    shutdown,
  }
}

const isMainEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainEntry) {
  createGameServer()
    .then((handle) => {
      console.log(`Jetfire server listening on http://0.0.0.0:${handle.port} (${process.env.NODE_ENV === 'production' ? 'production' : 'development'})`)
      const onSignal = (sig: string) => {
        console.log(`Received ${sig}, shutting down gracefully...`)
        const killGuard = setTimeout(() => process.exit(1), 7500)
        killGuard.unref()
        handle.shutdown(`Server ${sig}`).then(() => process.exit(0))
      }
      process.once('SIGTERM', () => onSignal('SIGTERM'))
      process.once('SIGINT', () => onSignal('SIGINT'))
    })
    .catch((err) => {
      console.error('Failed to start server:', err)
      process.exit(1)
    })
}
