import { afterEach, describe, expect, it, vi } from 'vitest'
import { BTN_BOOST, BTN_FIRE, BTN_FLOWN, BTN_MISSILE, PROTOCOL_VERSION, TICK_DT } from '../shared/constants.ts'
import {
  decodeInputPacket,
  decodePing,
  encodeEventBatch,
  encodePong,
  encodeSnapshot,
  peekOpcode,
} from '../shared/codec.ts'
import { GameRoom } from '../shared/room.ts'
import { OnlineClientSession } from '../src/lib/online/clientSession.ts'
import { createLoopbackPair } from '../src/lib/online/transport.ts'

afterEach(() => {
  vi.useRealTimers()
})

/** Drives a real session + room over a delayed loopback at 60 fps (room at 30 Hz) and reports where the own rounds appear. */
async function flyAndFire(opts: { latencyMs: number; jitterMs: number; dropRate: number; boost: boolean; missile?: boolean }) {
  vi.useFakeTimers()
  vi.setSystemTime(10_000)
  const room = new GameRoom('PROJ01', true, Date.now(), { seed: 7, land: 0.33, foeFire: false, crash: false })
  const pair = createLoopbackPair({ latencyMs: opts.latencyMs, jitterMs: opts.jitterMs, dropRate: opts.dropRate, seed: 9 })
  let peerId: number | null = null

  pair.server.setHandlers({
    onJson: (msg) => {
      if (msg.type === 'hello') {
        pair.server.sendJson({ type: 'welcome', protocolVersion: PROTOCOL_VERSION, rooms: [room.getSummary()] })
      } else if (msg.type === 'createRoom') {
        const res = room.joinOrReconnect(String(msg.callsign ?? 'ACE'), 'tok-proj-1')
        if ('playerId' in res) {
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
        pair.server.sendBinary(encodePong(p.seq, p.clientSendMs, Date.now()))
      } else if (op === 1 && peerId !== null) {
        room.enqueueInputFrames(peerId, decodeInputPacket(buf))
      }
    },
  })

  const session = new OnlineClientSession({
    transport: pair.client,
    nowMs: () => Date.now(),
    randFn: () => 0.25,
    persistSession: false,
  })
  session.createRoom({ callsign: 'MAVERICK', killGoal: 15 })
  for (let i = 0; i < 40 && session.snapshot.phase !== 'playing'; i++) await vi.advanceTimersByTimeAsync(25)
  expect(session.snapshot.phase).toBe('playing')

  const FRAME_MS = 1000 / 60
  let hostAccum = 0
  let firing = false
  const gaps: number[] = []
  let maxOwnShots = 0
  let ownGunSounds = 0
  let firstFireFrame = -1
  const missileGaps: number[] = []

  for (let f = 0; f < 60 * 8; f++) {
    firing = f >= 120 && f < 60 * 6
    if (opts.missile && f === 120) session.queueOneShot(BTN_MISSILE)
    if (firing && firstFireFrame < 0) firstFireFrame = f
    await vi.advanceTimersByTimeAsync(FRAME_MS)
    session.stepFrame(FRAME_MS / 1000, () => ({
      turn: 0,
      climb: 0,
      thrust: 0,
      buttons: BTN_FLOWN | (opts.boost ? BTN_BOOST : 0) | (firing ? BTN_FIRE : 0),
    }))

    hostAccum += FRAME_MS / 1000
    while (hostAccum >= TICK_DT) {
      hostAccum -= TICK_DT
      const { events } = room.step(TICK_DT)
      const p0 = room.getPlayer(0)!
      if (events.length > 0) pair.server.sendBinary(encodeEventBatch(events))
      pair.server.sendBinary(encodeSnapshot(room.world, p0, Date.now()))
    }

    const view = session.getRenderView()
    for (const eff of session.drainPendingEffects()) {
      if (eff.sound === 'gun' && eff.ownerId === view?.ownPlayerId) ownGunSounds++
    }
    if (opts.missile && view && f > 120) {
      const m = view.missiles.find((x) => x.ownerType === 0 && x.ownerId === view.ownPlayerId)
      if (m && missileGaps.length < 25) {
        const mfx = Math.sin(view.own.yaw) * Math.cos(view.own.pitch)
        const mfy = -Math.cos(view.own.yaw) * Math.cos(view.own.pitch)
        missileGaps.push((m.x - view.own.x) * mfx + (m.y - view.own.y) * mfy)
      }
    }
    if (!view || !firing || f < firstFireFrame + 40) continue

    const o = view.own
    const fx = Math.sin(o.yaw) * Math.cos(o.pitch)
    const fy = -Math.cos(o.yaw) * Math.cos(o.pitch)
    const own = view.shots.filter((s) => s.ownerType === 0 && s.ownerId === view.ownPlayerId)
    maxOwnShots = Math.max(maxOwnShots, own.length)
    if (own.length === 0) continue
    const youngest = own.reduce((a, b) => (b.age < a.age ? b : a))
    // how far the newest visible round is ahead (+) or behind (-) the middle of the jet that is drawn
    gaps.push((youngest.x - o.x) * fx + (youngest.y - o.y) * fy)
  }

  const rttMs = session.snapshot.pingMs ?? 0
  return { gaps, maxOwnShots, ownGunSounds, rttMs, missileGaps }
}

describe('own cannon rounds are drawn from the guns of the jet that is on screen', () => {
  it('at ~100 ms RTT with boost: the newest round is never behind the jet', async () => {
    const r = await flyAndFire({ latencyMs: 50, jitterMs: 0, dropRate: 0, boost: true })
    // eslint-disable-next-line no-console
    console.log('[own-projectiles] rtt', r.rttMs, 'min gap', Math.min(...r.gaps).toFixed(1), 'max', Math.max(...r.gaps).toFixed(1), 'n', r.gaps.length, 'maxShots', r.maxOwnShots, 'sounds', r.ownGunSounds)
    expect(r.rttMs).toBeGreaterThan(60)
    expect(r.gaps.length).toBeGreaterThan(100)
    expect(Math.min(...r.gaps)).toBeGreaterThan(-4)
    // not doubled up with the Host's copies, and one gun sound per round
    expect(r.maxOwnShots).toBeLessThanOrEqual(20)
  })

  it('still holds with jitter and 5% loss', async () => {
    const r = await flyAndFire({ latencyMs: 60, jitterMs: 25, dropRate: 0.05, boost: true })
    expect(Math.min(...r.gaps)).toBeGreaterThan(-4)
    expect(r.maxOwnShots).toBeLessThanOrEqual(20)
  })

  it('plays one gun sound per round fired, right when the trigger is pulled', async () => {
    const r = await flyAndFire({ latencyMs: 50, jitterMs: 0, dropRate: 0, boost: false })
    // 4 s of fire at 18 rounds/s (a magazine is 300 rounds by default)
    expect(r.ownGunSounds).toBeGreaterThan(60)
    expect(r.ownGunSounds).toBeLessThan(80)
  })

  it('own missiles leave the rails of the jet that is drawn, not a point behind it', async () => {
    const r = await flyAndFire({ latencyMs: 50, jitterMs: 0, dropRate: 0, boost: true, missile: true })
    // eslint-disable-next-line no-console
    console.log('[own-missile] n', r.missileGaps.length, 'first', r.missileGaps[0]?.toFixed(1), 'min', Math.min(...r.missileGaps).toFixed(1))
    expect(r.missileGaps.length).toBeGreaterThan(5)
    // (the rail is ~3 units behind the middle of the jet; a missile dropping away may trail a little, never tens of units)
    expect(r.missileGaps[0]).toBeGreaterThan(-8)
  })
})
