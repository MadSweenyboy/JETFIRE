import http from 'node:http'
import { performance } from 'node:perf_hooks'
import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import {
  BOTS,
  BTN_BOOST,
  BTN_FIRE,
  BTN_FLOWN,
  BTN_MISSILE,
  CLOSE_CODES,
  EVT_MISSILE,
  INPUT_RATE_BURST,
  MAX_PLAYERS,
  MAX_ROOMS,
  OP_EVENT,
  OP_SNAPSHOT,
  PROTOCOL_VERSION,
  RECONNECT_GRACE_MS,
  TICK_DT,
} from '../shared/constants.ts'
import {
  decodeEventBatch,
  decodeInputPacket,
  decodePing,
  decodeSnapshot,
  encodeEventBatch,
  encodeInputPacket,
  encodePong,
  encodeSnapshot,
  peekOpcode,
} from '../shared/codec.ts'
import { GameRoom } from '../shared/room.ts'
import { createGameServer, type GameServerHandle } from '../server.ts'
import { OnlineClientSession } from '../src/lib/online/clientSession.ts'
import { createLoopbackPair } from '../src/lib/online/transport.ts'

function waitForClose(ws: WebSocket, timeoutMs = 9000): Promise<{ code: number; reason: string }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for close (${timeoutMs}ms)`)), timeoutMs)
    ws.once('close', (code, reason) => {
      clearTimeout(timer)
      resolve({ code, reason: reason.toString('utf8') })
    })
  })
}

function waitForJson(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 4000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg)
      reject(new Error('Timed out waiting for JSON message'))
    }, timeoutMs)
    const onMsg = (raw: Buffer | ArrayBuffer | Buffer[], isBinary: boolean) => {
      if (isBinary) return
      try {
        const parsed = JSON.parse(String(raw)) as Record<string, unknown>
        if (predicate(parsed)) {
          clearTimeout(timer)
          ws.off('message', onMsg)
          resolve(parsed)
        }
      } catch {
        /* ignore */
      }
    }
    ws.on('message', onMsg)
  })
}

function waitForBinaryOpcode(ws: WebSocket, opcode: number, timeoutMs = 4000): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg)
      reject(new Error(`Timed out waiting for binary opcode ${opcode}`))
    }, timeoutMs)
    const onMsg = (raw: Buffer | ArrayBuffer | Buffer[], isBinary: boolean) => {
      if (!isBinary) return
      const buf = Array.isArray(raw) ? Buffer.concat(raw) : raw instanceof ArrayBuffer ? Buffer.from(raw) : raw
      const ab = new ArrayBuffer(buf.byteLength)
      new Uint8Array(ab).set(buf)
      try {
        if (peekOpcode(ab) === opcode) {
          clearTimeout(timer)
          ws.off('message', onMsg)
          resolve(ab)
        }
      } catch {
        /* ignore */
      }
    }
    ws.on('message', onMsg)
  })
}

function expectUpgradeRejected(url: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(url.replace(/^ws:/, 'http:'), {
      method: 'GET',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': Buffer.from('test-upgrade-key1').toString('base64'),
        ...headers,
      },
    })
    req.on('response', (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('upgrade', (_res, socket) => {
      socket.destroy()
      reject(new Error('Expected HTTP rejection, but upgrade succeeded'))
    })
    req.on('error', reject)
    req.end()
  })
}

async function openAuthedWs(port: number, origin = 'http://allowed.test', ip = '203.0.113.10'): Promise<WebSocket> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
    headers: {
      Origin: origin,
      'X-Forwarded-For': ip,
    },
  })
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve())
    ws.once('error', reject)
  })
  const welcomeP = waitForJson(ws, (m) => m.type === 'welcome')
  ws.send(JSON.stringify({ type: 'hello', protocolVersion: PROTOCOL_VERSION }))
  await welcomeP
  return ws
}

describe('server integration, security close codes, loopback session & tick budget', () => {
  const handles: GameServerHandle[] = []
  const openSockets: WebSocket[] = []

  afterEach(async () => {
    for (const ws of openSockets.splice(0, openSockets.length)) {
      try {
        ws.terminate()
      } catch {
        /* ignore */
      }
    }
    for (const h of handles.splice(0, handles.length)) {
      await h.shutdown('test cleanup')
    }
  })

  it('allows 8 players into 1 room and rejects the 9th with 4005 (ROOM_FULL), plus security close codes and HTTP rejections', async () => {
    const srv = await createGameServer({
      port: 0,
      host: '127.0.0.1',
      skipVite: true,
      enforceOrigin: true,
      allowedOrigins: ['http://allowed.test'],
      maxConnPerIp: 4,
    })
    handles.push(srv)

    // 1. Origin enforcement (403 on missing or disallowed origin)
    const badOriginStatus = await expectUpgradeRejected(`ws://127.0.0.1:${srv.port}/ws`, {
      Origin: 'https://evil.example.com',
      'X-Forwarded-For': '198.51.100.1',
    })
    expect(badOriginStatus).toBe(403)

    const missingOriginStatus = await expectUpgradeRejected(`ws://127.0.0.1:${srv.port}/ws`, {
      'X-Forwarded-For': '198.51.100.1',
    })
    expect(missingOriginStatus).toBe(403)

    // 2. Host creates room & 7 more join (distinct X-Forwarded-For IPs)
    const hostWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.10')
    openSockets.push(hostWs)
    const createdP = waitForJson(hostWs, (m) => m.type === 'fullState')
    hostWs.send(JSON.stringify({ type: 'createRoom', callsign: 'LEAD', isPublic: true, killGoal: 30 }))
    const created = await createdP
    const roomId = String(created.roomId)
    const hostToken = String(created.token)
    expect(created.playerId).toBe(0)

    for (let i = 1; i < MAX_PLAYERS; i++) {
      const ws = await openAuthedWs(srv.port, 'http://allowed.test', `198.51.100.${10 + i}`)
      openSockets.push(ws)
      const fullP = waitForJson(ws, (m) => m.type === 'fullState')
      ws.send(JSON.stringify({ type: 'joinRoom', roomId, callsign: `WING-${i}` }))
      const full = await fullP
      expect(full.playerId).toBe(i)
    }

    // Verify host receives valid binary snapshot containing all 8 players
    const snapBuf = await waitForBinaryOpcode(hostWs, OP_SNAPSHOT)
    const snap = decodeSnapshot(snapBuf)
    expect(snap.players).toHaveLength(MAX_PLAYERS)
    expect(snap.killGoal).toBe(30)

    // 3. 9th player rejected with close code 4005
    const ninthWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.99')
    openSockets.push(ninthWs)
    const ninthClose = waitForClose(ninthWs)
    ninthWs.send(JSON.stringify({ type: 'joinRoom', roomId, callsign: 'EXTRA' }))
    expect((await ninthClose).code).toBe(CLOSE_CODES.ROOM_FULL)

    // 4. Close code 4000 (BAD_VERSION)
    const badVerWs = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, {
      headers: { Origin: 'http://allowed.test', 'X-Forwarded-For': '198.51.100.200' },
    })
    openSockets.push(badVerWs)
    await new Promise<void>((r) => badVerWs.once('open', () => r()))
    const badVerClose = waitForClose(badVerWs)
    badVerWs.send(JSON.stringify({ type: 'hello', protocolVersion: 999 }))
    expect((await badVerClose).code).toBe(CLOSE_CODES.BAD_VERSION)

    // 5. Close code 4001 (BAD_ROOM)
    const badRoomWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.201')
    openSockets.push(badRoomWs)
    const badRoomClose = waitForClose(badRoomWs)
    badRoomWs.send(JSON.stringify({ type: 'joinRoom', roomId: 'NOPE99', callsign: 'LOST' }))
    expect((await badRoomClose).code).toBe(CLOSE_CODES.BAD_ROOM)

    // 6. Close code 4002 (BAD_TOKEN)
    const badTokWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.202')
    openSockets.push(badTokWs)
    const badTokClose = waitForClose(badTokWs)
    badTokWs.send(JSON.stringify({ type: 'joinRoom', roomId, callsign: 'SPOOF', token: '00'.repeat(32) }))
    expect((await badTokClose).code).toBe(CLOSE_CODES.BAD_TOKEN)

    // 7. Close code 4003 (REPLACED) when reconnecting with valid hostToken while hostWs is open
    const hostReplacedP = waitForClose(hostWs)
    const replacementWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.203')
    openSockets.push(replacementWs)
    const reconnectedP = waitForJson(replacementWs, (m) => m.type === 'fullState')
    replacementWs.send(JSON.stringify({ type: 'joinRoom', roomId, callsign: 'LEAD', token: hostToken }))
    expect((await hostReplacedP).code).toBe(CLOSE_CODES.REPLACED)
    const reconnected = await reconnectedP
    expect(reconnected.isReconnect).toBe(true)
    expect(reconnected.playerId).toBe(0)

    // 8. Close code 4007 (MALFORMED after >= 5 decode errors)
    const malWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.204')
    openSockets.push(malWs)
    const malClose = waitForClose(malWs)
    for (let k = 0; k < 5; k++) {
      malWs.send(Buffer.from([0xfe, 0x01, 0x02]))
    }
    expect((await malClose).code).toBe(CLOSE_CODES.MALFORMED)

    // 9. Close code 4008 (RATE_ABUSE beyond INPUT_RATE_BURST=90)
    const floodWs = await openAuthedWs(srv.port, 'http://allowed.test', '198.51.100.205')
    openSockets.push(floodWs)
    const floodClose = waitForClose(floodWs)
    const pkt = encodeInputPacket([{ seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }])
    for (let k = 0; k < INPUT_RATE_BURST + 10; k++) {
      floodWs.send(pkt)
    }
    expect((await floodClose).code).toBe(CLOSE_CODES.RATE_ABUSE)

    // 10. Per-IP concurrent limit (maxConnPerIp = 4 -> 5th gets HTTP 429)
    const sameIp = '198.51.100.250'
    for (let k = 0; k < 4; k++) {
      const ws = await openAuthedWs(srv.port, 'http://allowed.test', sameIp)
      openSockets.push(ws)
    }
    const status429 = await expectUpgradeRejected(`ws://127.0.0.1:${srv.port}/ws`, {
      Origin: 'http://allowed.test',
      'X-Forwarded-For': sameIp,
    })
    expect(status429).toBe(429)

    // 11. Graceful shutdown closes active sockets with 4006 (RESTARTING)
    const shutCloseP = waitForClose(replacementWs)
    await srv.shutdown('Deploying update')
    expect((await shutCloseP).code).toBe(CLOSE_CODES.RESTARTING)
  })

  it('drops completely silent clients after 6s (LINK_DEAD_MS)', { timeout: 12000 }, async () => {
    const srv = await createGameServer({
      port: 0,
      host: '127.0.0.1',
      skipVite: true,
      enforceOrigin: false,
    })
    handles.push(srv)

    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, {
      autoPong: false,
      headers: { 'X-Forwarded-For': '198.51.100.77' },
    })
    openSockets.push(ws)
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve())
      ws.once('error', reject)
    })
    const welcomeP = waitForJson(ws, (m) => m.type === 'welcome')
    ws.send(JSON.stringify({ type: 'hello', protocolVersion: PROTOCOL_VERSION }))
    await welcomeP

    const start = Date.now()
    const closed = await waitForClose(ws, 10000)
    const elapsedMs = Date.now() - start
    expect(closed.code).toBe(1006)
    expect(elapsedMs).toBeGreaterThanOrEqual(5500)
    expect(elapsedMs).toBeLessThan(9000)
  })

  it('runs OnlineClientSession + GameRoom over LoopbackTransport with 80ms latency, 15ms jitter, 5% packet loss, smooth reconciliation & reconnect grace', async () => {
    let simClockMs = 10000
    const room = new GameRoom('LOOP11', true, simClockMs, { seed: 7, land: 0.33, foeFire: false, crash: false })

    const makePairBridge = () => {
      const pair = createLoopbackPair({ latencyMs: 80, jitterMs: 15, dropRate: 0.05, seed: 42 })
      let peerToken = ''
      let peerId: number | null = null

      pair.server.setHandlers({
        onJson: (msg) => {
          if (msg.type === 'hello') {
            pair.server.sendJson({ type: 'welcome', protocolVersion: PROTOCOL_VERSION, rooms: [room.getSummary()] })
            if (typeof msg.roomId === 'string' && typeof msg.token === 'string') {
              const res = room.joinOrReconnect(String(msg.callsign ?? 'ACE'), msg.token, msg.token)
              if ('playerId' in res) {
                peerToken = res.token
                peerId = res.playerId
                const missed = room.getMissedEvents(Number(msg.lastEventSeq ?? 0)).missed
                pair.server.sendJson({
                  type: 'fullState',
                  roomId: room.roomId,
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
              }
            }
          } else if (msg.type === 'createRoom') {
            const res = room.joinOrReconnect(String(msg.callsign ?? 'ACE'), 'tok-loop-1')
            if ('playerId' in res) {
              peerToken = res.token
              peerId = res.playerId
              pair.server.sendJson({
                type: 'fullState',
                roomId: room.roomId,
                token: res.token,
                playerId: res.playerId,
                hostId: room.hostId,
                isReconnect: false,
                config: room.world.config,
                roster: room.getRoster(),
                missedEvents: [],
                serverTick: room.world.tick,
                eventSeq: room.world.nextEventSeq - 1,
              })
            }
          }
        },
        onBinary: (buf) => {
          const op = peekOpcode(buf)
          if (op === 2) {
            const p = decodePing(buf)
            pair.server.sendBinary(encodePong(p.seq, p.clientSendMs, simClockMs))
          } else if (op === 1 && peerId !== null) {
            room.enqueueInputFrames(peerId, decodeInputPacket(buf))
          }
        },
        onClose: () => {
          if (peerId !== null) room.markDisconnected(peerId)
        },
      })
      return { pair, getPeerId: () => peerId, getToken: () => peerToken }
    }

    let currentBridge = makePairBridge()
    const session = new OnlineClientSession({
      transportFactory: () => {
        currentBridge = makePairBridge()
        return currentBridge.pair.client
      },
      transport: currentBridge.pair.client,
      nowMs: () => simClockMs,
      randFn: () => 0.25,
      persistSession: false,
    })

    session.createRoom({ callsign: 'MAVERICK', killGoal: 15 })
    for (let i = 0; i < 40 && session.snapshot.phase !== 'playing'; i++) {
      await new Promise((r) => setTimeout(r, 25))
      simClockMs += 25
    }
    expect(session.snapshot.phase).toBe('playing')
    const initialX = room.getPlayer(0)!.x

    // Run 60 frames (~2s) sending flight + one missile button press with 80ms latency & 5% drop
    let missileTriggered = false
    for (let f = 0; f < 60; f++) {
      simClockMs += Math.round(TICK_DT * 1000)
      if (f === 10) session.queueOneShot(BTN_MISSILE)
      session.stepFrame(TICK_DT, () => ({
        turn: 0.4,
        climb: 0.15,
        thrust: 0.8,
        buttons: BTN_FLOWN | BTN_BOOST | (f >= 20 && f < 26 ? BTN_FIRE : 0),
      }))
      const { events } = room.step(TICK_DT)
      if (events.some((e) => e.type === EVT_MISSILE)) missileTriggered = true
      const p0 = room.getPlayer(0)!
      if (events.length > 0) {
        currentBridge.pair.server.sendBinary(encodeEventBatch(events))
      }
      currentBridge.pair.server.sendBinary(encodeSnapshot(room.world, p0, simClockMs))
      await new Promise((r) => setTimeout(r, 15))
    }

    // Wait a brief moment for final in-flight loopback packets to land
    await new Promise((r) => setTimeout(r, 130))
    const rv = session.getRenderView()
    expect(rv).not.toBeNull()
    expect(rv!.own.x).not.toBe(initialX)
    expect(missileTriggered).toBe(true)

    // Count missile effects observed across all ticks (must be deduplicated cleanly == 1)
    const effects = session.drainPendingEffects()
    expect(effects.filter((e) => e.sound === 'missile')).toHaveLength(1)
    expect(session.averageReconciliationError).toBeLessThan(20)

    // Test abnormal disconnect + automatic reconnect inside 15s grace
    currentBridge.pair.client.simulateAbnormalDrop(1006, 'Network glitch')
    expect(session.snapshot.phase).toBe('reconnecting')
    expect(room.getPlayer(0)!.ghost).toBe(true)

    // Wait for backoff reconnect + handshake
    for (let i = 0; i < 40 && session.snapshot.phase !== 'playing'; i++) {
      await new Promise((r) => setTimeout(r, 40))
      simClockMs += 40
    }
    expect(session.snapshot.phase).toBe('playing')
    expect(room.getPlayer(0)!.ghost).toBe(false)

    // Test grace expiration (> RECONNECT_GRACE_MS = 15000ms) drops to 'idle' cleanly
    simClockMs += RECONNECT_GRACE_MS + 100
    currentBridge.pair.client.simulateAbnormalDrop(1006, 'Network dead')
    expect(session.snapshot.phase).toBe('reconnecting')
    simClockMs += RECONNECT_GRACE_MS + 500
    await new Promise((r) => setTimeout(r, 600))
    expect(session.snapshot.phase).toBe('idle')
    session.dispose()
  })

  it(`meets server tick budget benchmark for MAX_ROOMS (${MAX_ROOMS}) full rooms (p99 < 25ms) and 4 rooms (avg < 5ms)`, async () => {
    const rooms: GameRoom[] = []
    for (let r = 0; r < MAX_ROOMS; r++) {
      const room = new GameRoom(`BENCH${r}`, true, 1000, { seed: 7, land: 0.33, foeFire: true })
      for (let p = 0; p < MAX_PLAYERS; p++) {
        room.joinOrReconnect(`P${p}`, `tok-${r}-${p}`)
      }
      rooms.push(room)
    }

    expect(rooms).toHaveLength(MAX_ROOMS)
    expect(rooms[0].playerCount).toBe(MAX_PLAYERS)
    expect(rooms[0].world.bots).toHaveLength(BOTS)

    // Warm up 60 ticks (with active firing, missiles, flares) so V8 TurboFan compiles all phase helpers before timing
    for (let t = 0; t < 60; t++) {
      for (const room of rooms) {
        for (let p = 0; p < MAX_PLAYERS; p++) {
          room.enqueueInputFrames(p, [
            {
              seq: t,
              turn: ((p + t) % 5) * 0.2 - 0.4,
              climb: 0.1,
              thrust: 0.5,
              buttons: BTN_FLOWN | BTN_FIRE | (t % 20 === 0 ? 1 << 2 : 0) | (t % 30 === 0 ? 1 << 3 : 0),
              clientTimeMs: t * 33,
            },
          ])
        }
        room.step(TICK_DT)
      }
      if (t % 10 === 9) await new Promise((r) => setTimeout(r, 4))
    }
    await new Promise((r) => setTimeout(r, 40))

    // Measure 100 ticks of all MAX_ROOMS full rooms (inter-tick yield avoids container CFS quota stalls from zero-sleep tight loops)
    const allRoomsTimes: number[] = []
    for (let t = 60; t < 160; t++) {
      for (const room of rooms) {
        for (let p = 0; p < MAX_PLAYERS; p++) {
          room.enqueueInputFrames(p, [
            {
              seq: t,
              turn: ((p + t) % 5) * 0.2 - 0.4,
              climb: 0.1,
              thrust: 0.5,
              buttons: BTN_FLOWN | BTN_FIRE,
              clientTimeMs: t * 33,
            },
          ])
        }
      }
      const t0 = performance.now()
      for (const room of rooms) {
        room.step(TICK_DT)
      }
      allRoomsTimes.push(performance.now() - t0)
      await new Promise((r) => setTimeout(r, 6))
    }

    const sortedAll = allRoomsTimes.slice().sort((a, b) => a - b)
    const p99_all = sortedAll[Math.min(sortedAll.length - 1, Math.floor(sortedAll.length * 0.99))]
    const avg_all = allRoomsTimes.reduce((a, b) => a + b, 0) / allRoomsTimes.length

    // Measure 100 ticks of 4 full rooms
    const fourTimes: number[] = []
    for (let t = 160; t < 260; t++) {
      const t0 = performance.now()
      for (let r = 0; r < 4; r++) {
        rooms[r].step(TICK_DT)
      }
      fourTimes.push(performance.now() - t0)
      await new Promise((r) => setTimeout(r, 3))
    }
    const avg_4 = fourTimes.reduce((a, b) => a + b, 0) / fourTimes.length

    console.log(
      `[tick-budget] ${MAX_ROOMS} full rooms (avg=${avg_all.toFixed(2)}ms, p99=${p99_all.toFixed(2)}ms); 4 full rooms (avg=${avg_4.toFixed(2)}ms)`,
    )

    expect(p99_all).toBeLessThan(25)
    expect(avg_4).toBeLessThan(5)
  })
})
