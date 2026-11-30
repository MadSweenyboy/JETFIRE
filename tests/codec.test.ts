import { describe, expect, it } from 'vitest'
import {
  BOTS,
  BTN_ALL_MASK,
  BTN_BOOST,
  BTN_FIRE,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_MISSILE,
  BTN_ROLL,
  EVT_BLAST,
  EVT_KILL,
  MAX_MISSILES,
  MAX_PLAYERS,
  OP_EVENT,
  OP_INPUT,
  OP_PING,
  OP_PONG,
  OP_SNAPSHOT,
  SNAPSHOT_MAX_FLARES,
  SNAPSHOT_MAX_SHOTS,
} from '../shared/constants.ts'
import {
  DecodeError,
  decodeEventBatch,
  decodeInputPacket,
  decodePing,
  decodePong,
  decodeSnapshot,
  encodeEventBatch,
  encodeInputPacket,
  encodePing,
  encodePong,
  encodeSnapshot,
  peekOpcode,
} from '../shared/codec.ts'
import { createPlayerState, createWorldState } from '../shared/sim.ts'
import { getTerrain } from '../shared/terrain.ts'
import type { InputFrame, ReliableEvent } from '../shared/types.ts'

describe('shared/codec binary round-trips & validation', () => {
  it('round-trips OP_INPUT (1..3 frames) with clamping and button masks', () => {
    const frames: InputFrame[] = [
      { seq: 0xfffffffd, turn: 1.5, climb: -1.4, thrust: 2.0, buttons: BTN_FIRE | BTN_BOOST | 0x8000, clientTimeMs: 123456 },
      { seq: 0xfffffffe, turn: -0.5, climb: 0.25, thrust: 0.5, buttons: BTN_MISSILE | BTN_FLOWN, clientTimeMs: 123489 },
      { seq: 1, turn: 0, climb: 0, thrust: -0.3, buttons: BTN_FLARE | BTN_ROLL, clientTimeMs: 123522 },
    ]

    for (let len = 1; len <= 3; len++) {
      const slice = frames.slice(0, len)
      const encoded = encodeInputPacket(slice)
      expect(encoded.byteLength).toBe(2 + len * 16)
      expect(peekOpcode(encoded)).toBe(OP_INPUT)

      const decoded = decodeInputPacket(encoded)
      expect(decoded).toHaveLength(len)
      expect(decoded[0].seq).toBe(slice[0].seq >>> 0)
      expect(decoded[0].turn).toBeCloseTo(1, 4)
      expect(decoded[0].climb).toBeCloseTo(-1, 4)
      expect(decoded[0].thrust).toBeCloseTo(1, 4)
      expect(decoded[0].buttons).toBe((BTN_FIRE | BTN_BOOST) & BTN_ALL_MASK)
      expect(decoded[0].clientTimeMs).toBe(123456)
    }
  })

  it('round-trips OP_PING and OP_PONG', () => {
    const pingBytes = encodePing(42, 1700000123.5)
    expect(pingBytes.byteLength).toBe(13)
    expect(peekOpcode(pingBytes)).toBe(OP_PING)
    const ping = decodePing(pingBytes)
    expect(ping.seq).toBe(42)
    expect(ping.clientSendMs).toBe(1700000123.5)

    const pongBytes = encodePong(42, 1700000123.5, 1700000144.25)
    expect(pongBytes.byteLength).toBe(21)
    expect(peekOpcode(pongBytes)).toBe(OP_PONG)
    const pong = decodePong(pongBytes)
    expect(pong.seq).toBe(42)
    expect(pong.clientSendMs).toBe(1700000123.5)
    expect(pong.serverRecvMs).toBe(1700000144.25)
  })

  it('round-trips OP_EVENT batches', () => {
    const events: ReliableEvent[] = [
      {
        eventSeq: 101,
        tick: 55,
        type: EVT_KILL,
        actorType: 0,
        actorId: 3,
        targetType: 0,
        targetId: 5,
        value: 1,
        x: 812.25,
        y: 441.5,
        z: 123.4,
      },
      {
        eventSeq: 102,
        tick: 55,
        type: EVT_BLAST,
        actorType: 2,
        actorId: 0,
        targetType: 0,
        targetId: 5,
        value: 14,
        x: -120.5,
        y: 999.75,
        z: 45.6,
      },
    ]

    const encoded = encodeEventBatch(events)
    expect(encoded.byteLength).toBe(2 + events.length * 25)
    expect(peekOpcode(encoded)).toBe(OP_EVENT)

    const decoded = decodeEventBatch(encoded)
    expect(decoded).toHaveLength(2)
    expect(decoded[0].eventSeq).toBe(101)
    expect(decoded[0].type).toBe(EVT_KILL)
    expect(decoded[0].actorId).toBe(3)
    expect(decoded[0].targetId).toBe(5)
    expect(decoded[0].x).toBeCloseTo(812.25, 2)
    expect(decoded[0].y).toBeCloseTo(441.5, 2)
    expect(decoded[0].z).toBeCloseTo(123.4, 1)
    expect(decoded[1].value).toBe(14)
  })

  it('encodes worst-case OP_SNAPSHOT (8 players, 0 bots, 16 missiles, 16 flares, 16 shots) strictly < 1200 B and round-trips', () => {
    const terrain = getTerrain(7, 0.33)
    const world = createWorldState(terrain, { seed: 7, land: 0.33, killGoal: 30 })
    world.tick = 1234
    world.matchState = 0
    world.winnerId = 255
    world.nextEventSeq = 42

    for (let i = 0; i < MAX_PLAYERS; i++) {
      const p = createPlayerState(i, `PILOT-${i + 1}`, world.config, 700 + i * 25, 350 - i * 15, 110 + i * 5, 0.4 * i, i)
      p.kills = i
      p.deaths = i % 3
      p.botKills = i * 2
      p.stunt = i % 2 === 0 ? 0.4 : -1
      p.loop = i % 3 === 0 ? 0.6 : -1
      p.boost = 0.75
      p.firing = i === 0
      p.muzzleL = i === 0 ? 0.8 : 0
      p.lastProcessedInputSeq = 900 + i
      world.players.push(p)
    }

    for (let i = 0; i < MAX_MISSILES; i++) {
      const m = world.missiles[i]
      m.on = true
      m.lit = true
      m.sure = i % 2 === 0
      m.x = 600 + i * 10
      m.y = 300 + i * 5
      m.z = 90 + i
      m.fx = 0.8
      m.fy = -0.6
      m.fz = 0
      m.s = 280
      m.ownerType = i < 12 ? 0 : 1
      m.ownerId = i % 8
      m.targetType = 0
      m.targetId = (i + 1) % 8
    }

    for (let i = 0; i < SNAPSHOT_MAX_FLARES + 6; i++) {
      world.flares.push({
        id: i + 1,
        on: true,
        t: (i % 10) * 0.2,
        x: 710 + i * 3,
        y: 340 + i * 4,
        z: 95,
        vx: -20,
        vy: 15,
        vz: -5,
        seed: i,
        ownerType: 0,
        ownerId: i % 8,
      })
    }

    for (let i = 0; i < SNAPSHOT_MAX_SHOTS + 8; i++) {
      const s = world.shots[i]
      s.active = true
      s.age = 0.1 + (i % 5) * 0.1
      s.x = 700 + i * 6
      s.y = 360 - i * 4
      s.z = 88
      s.vx = 500
      s.vy = -300
      s.vz = 20
      s.ownerType = 0
      s.ownerId = i % 8
    }

    const own = world.players[0]
    const bytes = encodeSnapshot(world, own, 987654)
    expect(bytes.byteLength).toBe(1056)
    expect(bytes.byteLength).toBeLessThan(1200)
    expect(peekOpcode(bytes)).toBe(OP_SNAPSHOT)

    const snap = decodeSnapshot(bytes)
    expect(snap.tick).toBe(1234)
    expect(snap.serverTimeMs).toBe(987654)
    expect(snap.killGoal).toBe(30)
    expect(snap.ownPlayerId).toBe(0)
    expect(snap.lastProcessedInputSeq).toBe(900)
    expect(snap.eventSeq).toBe(41)
    expect(snap.players).toHaveLength(MAX_PLAYERS)
    expect(snap.bots).toHaveLength(BOTS)
    expect(snap.missiles).toHaveLength(MAX_MISSILES)
    expect(snap.flares).toHaveLength(SNAPSHOT_MAX_FLARES)
    expect(snap.shots).toHaveLength(SNAPSHOT_MAX_SHOTS)
    expect(snap.own.x).toBeCloseTo(own.x, 4)
    expect(snap.own.boost).toBeCloseTo(0.75, 4)
    expect(snap.players[4].kills).toBe(4)
  })

  it('throws DecodeError on truncated, oversized, non-finite, wrong opcode, and out-of-range payloads', () => {
    const validInput = encodeInputPacket([{ seq: 1, turn: 0, climb: 0, thrust: 0, buttons: 0, clientTimeMs: 1 }])
    expect(() => decodeInputPacket(validInput.subarray(0, 10))).toThrow(DecodeError)

    const wrongOp = validInput.slice()
    wrongOp[0] = OP_PONG
    expect(() => decodeInputPacket(wrongOp)).toThrow(DecodeError)

    const badCount = validInput.slice()
    badCount[1] = 5
    expect(() => decodeInputPacket(badCount)).toThrow(DecodeError)

    const trailingInput = new Uint8Array(validInput.byteLength + 2)
    trailingInput.set(validInput)
    expect(() => decodeInputPacket(trailingInput)).toThrow(DecodeError)

    const pingBad = encodePing(1, Number.NaN)
    expect(() => decodePing(pingBad)).toThrow(DecodeError)
    expect(() => decodePing(pingBad.subarray(0, 12))).toThrow(DecodeError)
    expect(() => decodePong(encodePong(1, 2, Number.POSITIVE_INFINITY))).toThrow(DecodeError)

    const evtBytes = encodeEventBatch([])
    const badEvt = evtBytes.slice()
    badEvt[1] = 65
    expect(() => decodeEventBatch(badEvt)).toThrow(DecodeError)

    const terrain = getTerrain(7, 0.33)
    const world = createWorldState(terrain)
    const own = createPlayerState(0, 'A', world.config, 700, 350, 64, 0.9, 0)
    world.players.push(own)
    const snapBytes = encodeSnapshot(world, own, 1000)

    expect(() => decodeSnapshot(snapBytes.subarray(0, 50))).toThrow(DecodeError)

    const nanSnap = snapBytes.slice()
    new DataView(nanSnap.buffer).setFloat32(21, Number.NaN, true)
    expect(() => decodeSnapshot(nanSnap)).toThrow(DecodeError)

    const tooManyPlayers = snapBytes.slice()
    tooManyPlayers[123] = MAX_PLAYERS + 1
    expect(() => decodeSnapshot(tooManyPlayers)).toThrow(DecodeError)

    const extraSnap = new Uint8Array(snapBytes.byteLength + 4)
    extraSnap.set(snapBytes)
    expect(() => decodeSnapshot(extraSnap)).toThrow(DecodeError)
  })
})
