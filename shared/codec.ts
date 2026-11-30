// Binary wire codec (little-endian DataView) & JSON control validation.
// Pure erasable TypeScript — zero Node/DOM imports.

import {
  BOTS,
  BTN_ALL_MASK,
  FLARE_LIFE,
  INPUT_REDUNDANCY,
  MAX_MISSILES,
  MAX_PLAYERS,
  OP_EVENT,
  OP_INPUT,
  OP_PING,
  OP_PONG,
  OP_SNAPSHOT,
  SHOT_LIFE,
  SNAPSHOT_MAX_FLARES,
  SNAPSHOT_MAX_SHOTS,
} from './constants.ts'
import { clamp, wrapAngle } from './terrain.ts'
import type {
  FlareState,
  InputFrame,
  PlayerState,
  ReliableEvent,
  ShotState,
  SnapshotBot,
  SnapshotFlare,
  SnapshotMissile,
  SnapshotOwn,
  SnapshotPacket,
  SnapshotPlayer,
  SnapshotShot,
  WorldState,
} from './types.ts'

export class DecodeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DecodeError'
  }
}

export interface PreparedSnapshotEntities {
  activePlayers: PlayerState[]
  activeBots: BotStateOrFallback[]
  activeMissiles: WorldState['missiles']
  sortedFlares: FlareState[]
  sortedShots: ShotState[]
}

type BotStateOrFallback = WorldState['bots'][number]

function ensureBytes(view: DataView, offset: number, need: number): void {
  if (offset < 0 || need < 0 || offset + need > view.byteLength) {
    throw new DecodeError(`Buffer underflow at ${offset} needing ${need} (len=${view.byteLength})`)
  }
}

function assertFinite(v: number, label: string): number {
  if (!Number.isFinite(v)) {
    throw new DecodeError(`Non-finite float for ${label}`)
  }
  return v
}

function qAngleToI16(rad: number): number {
  const norm = wrapAngle(rad) / Math.PI
  return Math.round(clamp(norm, -1, 1) * 32767)
}

function i16ToAngle(q: number): number {
  return clamp(q / 32767, -1, 1) * Math.PI
}

function qUnitToI8(v: number): number {
  return Math.round(clamp(v, -1, 1) * 127)
}

function i8ToUnit(q: number): number {
  return clamp(q / 127, -1, 1)
}

function qZToU16(z: number): number {
  return Math.round(clamp(z, 0, 6553.5) * 10)
}

function u16ToZ(q: number): number {
  return q / 10
}

/**
 * Pre-collects active world entities once per simulation tick on the Host
 * so per-player snapshot encoding avoids repeated array filtering and sorting.
 */
export function prepareSnapshotEntities(world: WorldState): PreparedSnapshotEntities {
  const activePlayers = world.players.length <= MAX_PLAYERS ? world.players : world.players.slice(0, MAX_PLAYERS)
  const activeBots = world.bots.length <= BOTS ? world.bots : world.bots.slice(0, BOTS)

  const activeMissiles: WorldState['missiles'] = []
  for (let i = 0; i < world.missiles.length && activeMissiles.length < MAX_MISSILES; i++) {
    if (world.missiles[i].on) activeMissiles.push(world.missiles[i])
  }

  const liveFlares: FlareState[] = []
  for (let i = 0; i < world.flares.length; i++) {
    if (world.flares[i].on) liveFlares.push(world.flares[i])
  }
  if (liveFlares.length > 1) {
    liveFlares.sort((a, b) => a.t - b.t)
  }

  const liveShots: ShotState[] = []
  for (let i = 0; i < world.shots.length; i++) {
    if (world.shots[i].active) liveShots.push(world.shots[i])
  }
  if (liveShots.length > 1) {
    liveShots.sort((a, b) => a.age - b.age)
  }

  return {
    activePlayers,
    activeBots,
    activeMissiles,
    sortedFlares: liveFlares,
    sortedShots: liveShots,
  }
}

// ── OP_INPUT

export function encodeInputPacket(frames: readonly InputFrame[]): Uint8Array {
  const maxCount = 1 + INPUT_REDUNDANCY
  const count = Math.max(1, Math.min(maxCount, frames.length))
  const buf = new ArrayBuffer(2 + count * 16)
  const view = new DataView(buf)
  view.setUint8(0, OP_INPUT)
  view.setUint8(1, count)
  let off = 2
  for (let i = 0; i < count; i++) {
    const f = frames[i]
    view.setUint32(off, f.seq >>> 0, true)
    view.setUint32(off + 4, f.clientTimeMs >>> 0, true)
    view.setInt16(off + 8, Math.round(clamp(f.turn, -1, 1) * 32767), true)
    view.setInt16(off + 10, Math.round(clamp(f.climb, -1, 1) * 32767), true)
    view.setUint16(off + 12, Math.round(clamp(f.thrust, 0, 1) * 65535), true)
    view.setUint16(off + 14, (f.buttons & BTN_ALL_MASK) >>> 0, true)
    off += 16
  }
  return new Uint8Array(buf)
}

export function decodeInputPacket(data: Uint8Array | ArrayBuffer): InputFrame[] {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  ensureBytes(view, 0, 2)
  const op = view.getUint8(0)
  if (op !== OP_INPUT) throw new DecodeError(`Expected OP_INPUT, got ${op}`)
  const count = view.getUint8(1)
  if (count < 1 || count > 1 + INPUT_REDUNDANCY) {
    throw new DecodeError(`Invalid input frame count: ${count}`)
  }
  ensureBytes(view, 2, count * 16)
  if (view.byteLength !== 2 + count * 16) {
    throw new DecodeError(`Trailing bytes in OP_INPUT: ${view.byteLength}`)
  }
  const frames: InputFrame[] = []
  let off = 2
  for (let i = 0; i < count; i++) {
    const seq = view.getUint32(off, true)
    const clientTimeMs = view.getUint32(off + 4, true)
    const turn = clamp(view.getInt16(off + 8, true) / 32767, -1, 1)
    const climb = clamp(view.getInt16(off + 10, true) / 32767, -1, 1)
    const thrust = clamp(view.getUint16(off + 12, true) / 65535, 0, 1)
    const buttons = view.getUint16(off + 14, true) & BTN_ALL_MASK
    frames.push({ seq, clientTimeMs, turn, climb, thrust, buttons })
    off += 16
  }
  return frames
}

// ── OP_PING / OP_PONG

export function encodePing(seq: number, clientSendMs: number): Uint8Array {
  const buf = new ArrayBuffer(13)
  const view = new DataView(buf)
  view.setUint8(0, OP_PING)
  view.setUint32(1, seq >>> 0, true)
  view.setFloat64(5, clientSendMs, true)
  return new Uint8Array(buf)
}

export function decodePing(data: Uint8Array | ArrayBuffer): { seq: number; clientSendMs: number } {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (view.byteLength !== 13) throw new DecodeError(`Invalid OP_PING length: ${view.byteLength}`)
  const op = view.getUint8(0)
  if (op !== OP_PING) throw new DecodeError(`Expected OP_PING, got ${op}`)
  const seq = view.getUint32(1, true)
  const clientSendMs = assertFinite(view.getFloat64(5, true), 'ping.clientSendMs')
  return { seq, clientSendMs }
}

export function encodePong(seq: number, clientSendMs: number, serverRecvMs: number): Uint8Array {
  const buf = new ArrayBuffer(21)
  const view = new DataView(buf)
  view.setUint8(0, OP_PONG)
  view.setUint32(1, seq >>> 0, true)
  view.setFloat64(5, clientSendMs, true)
  view.setFloat64(13, serverRecvMs, true)
  return new Uint8Array(buf)
}

export function decodePong(
  data: Uint8Array | ArrayBuffer,
): { seq: number; clientSendMs: number; serverRecvMs: number } {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (view.byteLength !== 21) throw new DecodeError(`Invalid OP_PONG length: ${view.byteLength}`)
  const op = view.getUint8(0)
  if (op !== OP_PONG) throw new DecodeError(`Expected OP_PONG, got ${op}`)
  const seq = view.getUint32(1, true)
  const clientSendMs = assertFinite(view.getFloat64(5, true), 'pong.clientSendMs')
  const serverRecvMs = assertFinite(view.getFloat64(13, true), 'pong.serverRecvMs')
  return { seq, clientSendMs, serverRecvMs }
}

// ── OP_EVENT

export function encodeEventBatch(events: readonly ReliableEvent[]): Uint8Array {
  const count = Math.min(64, events.length)
  const buf = new ArrayBuffer(2 + count * 25)
  const view = new DataView(buf)
  view.setUint8(0, OP_EVENT)
  view.setUint8(1, count)
  let off = 2
  for (let i = 0; i < count; i++) {
    const e = events[i]
    view.setUint32(off, e.eventSeq >>> 0, true)
    view.setUint32(off + 4, e.tick >>> 0, true)
    view.setUint8(off + 8, e.type & 0xff)
    view.setUint8(off + 9, e.actorType & 0xff)
    view.setUint8(off + 10, e.actorId & 0xff)
    view.setUint8(off + 11, e.targetType & 0xff)
    view.setUint8(off + 12, e.targetId & 0xff)
    view.setUint16(off + 13, clamp(e.value, 0, 65535) | 0, true)
    view.setFloat32(off + 15, e.x, true)
    view.setFloat32(off + 19, e.y, true)
    view.setUint16(off + 23, qZToU16(e.z), true)
    off += 25
  }
  return new Uint8Array(buf)
}

export function decodeEventBatch(data: Uint8Array | ArrayBuffer): ReliableEvent[] {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  ensureBytes(view, 0, 2)
  const op = view.getUint8(0)
  if (op !== OP_EVENT) throw new DecodeError(`Expected OP_EVENT, got ${op}`)
  const count = view.getUint8(1)
  if (count > 64) throw new DecodeError(`Event batch too large: ${count}`)
  ensureBytes(view, 2, count * 25)
  if (view.byteLength !== 2 + count * 25) {
    throw new DecodeError(`Trailing bytes in OP_EVENT: ${view.byteLength}`)
  }
  const out: ReliableEvent[] = []
  let off = 2
  for (let i = 0; i < count; i++) {
    const eventSeq = view.getUint32(off, true)
    const tick = view.getUint32(off + 4, true)
    const type = view.getUint8(off + 8)
    const actorType = view.getUint8(off + 9)
    const actorId = view.getUint8(off + 10)
    const targetType = view.getUint8(off + 11)
    const targetId = view.getUint8(off + 12)
    const value = view.getUint16(off + 13, true)
    const x = assertFinite(view.getFloat32(off + 15, true), 'evt.x')
    const y = assertFinite(view.getFloat32(off + 19, true), 'evt.y')
    const z = u16ToZ(view.getUint16(off + 23, true))
    out.push({ eventSeq, tick, type, actorType, actorId, targetType, targetId, value, x, y, z })
    off += 25
  }
  return out
}

// ── OP_SNAPSHOT

export function encodeSnapshot(
  world: WorldState,
  ownPlayer: PlayerState,
  serverTimeMs: number,
  prepared?: PreparedSnapshotEntities,
): Uint8Array {
  const activePlayers = prepared ? prepared.activePlayers : world.players.slice(0, MAX_PLAYERS)
  const activeBots = prepared ? prepared.activeBots : world.bots.slice(0, BOTS)
  const activeMissiles = prepared
    ? prepared.activeMissiles
    : world.missiles.filter((m) => m.on).slice(0, MAX_MISSILES)

  const activeFlares = prepared
    ? prepared.sortedFlares.slice(0, SNAPSHOT_MAX_FLARES)
    : world.flares
        .filter((f) => f.on)
        .sort(
          (a, b) =>
            Math.hypot(a.x - ownPlayer.x, a.y - ownPlayer.y) -
            Math.hypot(b.x - ownPlayer.x, b.y - ownPlayer.y),
        )
        .slice(0, SNAPSHOT_MAX_FLARES)

  const activeShots = prepared
    ? prepared.sortedShots.slice(0, SNAPSHOT_MAX_SHOTS)
    : world.shots
        .filter((s) => s.active)
        .sort((a, b) => a.age - b.age)
        .slice(0, SNAPSHOT_MAX_SHOTS)

  const totalBytes =
    21 +
    102 +
    1 +
    activePlayers.length * 26 +
    1 +
    activeBots.length * 22 +
    1 +
    activeMissiles.length * 18 +
    1 +
    activeFlares.length * 12 +
    1 +
    activeShots.length * 15

  const buf = new ArrayBuffer(totalBytes)
  const view = new DataView(buf)
  let off = 0

  // Header (21 B)
  view.setUint8(off, OP_SNAPSHOT); off += 1
  view.setUint32(off, world.tick >>> 0, true); off += 4
  view.setUint32(off, Math.round(Math.max(0, serverTimeMs)) >>> 0, true); off += 4
  view.setUint8(off, world.matchState & 0xff); off += 1
  view.setUint8(off, world.winnerId & 0xff); off += 1
  view.setUint8(off, Math.round(clamp(world.config.killGoal, 1, 255))); off += 1
  view.setUint8(off, ownPlayer.id & 0xff); off += 1
  view.setUint32(off, ownPlayer.lastProcessedInputSeq >>> 0, true); off += 4
  view.setUint32(off, (world.nextEventSeq - 1) >>> 0, true); off += 4

  // OWN (102 B)
  view.setFloat32(off, ownPlayer.x, true); off += 4
  view.setFloat32(off, ownPlayer.y, true); off += 4
  view.setFloat32(off, ownPlayer.z, true); off += 4
  view.setFloat32(off, ownPlayer.vx, true); off += 4
  view.setFloat32(off, ownPlayer.vy, true); off += 4
  view.setFloat32(off, ownPlayer.yaw, true); off += 4
  view.setFloat32(off, ownPlayer.yawRate, true); off += 4
  view.setFloat32(off, ownPlayer.pitch, true); off += 4
  view.setFloat32(off, ownPlayer.roll, true); off += 4
  view.setFloat32(off, ownPlayer.boost, true); off += 4
  view.setFloat32(off, ownPlayer.energy, true); off += 4
  view.setFloat32(off, ownPlayer.speedNow, true); off += 4
  view.setFloat32(off, ownPlayer.speedEase, true); off += 4
  view.setFloat32(off, ownPlayer.climbV, true); off += 4
  view.setFloat32(off, ownPlayer.climbTilt, true); off += 4
  view.setFloat32(off, ownPlayer.climbCmd, true); off += 4
  view.setFloat32(off, ownPlayer.climbNow, true); off += 4
  view.setFloat32(off, ownPlayer.riseNow, true); off += 4
  view.setFloat32(off, ownPlayer.floorS, true); off += 4

  view.setInt16(off, ownPlayer.stunt < 0 ? -10000 : Math.round(clamp(ownPlayer.stunt, 0, 1) * 10000), true); off += 2
  view.setInt16(off, ownPlayer.loop < 0 ? -10000 : Math.round(clamp(ownPlayer.loop, 0, 1) * 10000), true); off += 2
  const ownDirs =
    (ownPlayer.alive ? 1 : 0) |
    (ownPlayer.ghost ? 2 : 0) |
    (ownPlayer.flipping ? 4 : 0) |
    (ownPlayer.stuntDir > 0 ? 8 : 0) |
    (ownPlayer.loopDir > 0 ? 16 : 0) |
    (ownPlayer.flipDir > 0 ? 32 : 0)
  view.setUint8(off, ownDirs); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.diveHold, 0, 2.55) * 100)); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.safeT, 0, 2.55) * 100)); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.truce, 0, 5.1) * 50)); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.respawnT, 0, 5.1) * 50)); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.hull, 0, 255))); off += 1
  view.setUint16(off, Math.round(clamp(ownPlayer.roundsLeft, 0, 65535)), true); off += 2
  view.setUint16(off, Math.round(clamp(ownPlayer.gunLoad, 0, 655.35) * 100), true); off += 2
  view.setUint8(off, Math.round(clamp(ownPlayer.missilesLeft, 0, 255))); off += 1
  view.setUint16(off, Math.round(clamp(ownPlayer.missileLoad, 0, 655.35) * 100), true); off += 2
  view.setUint8(off, Math.round(clamp(ownPlayer.flareSets, 0, 255))); off += 1
  view.setUint16(off, Math.round(clamp(ownPlayer.flareLoad, 0, 655.35) * 100), true); off += 2
  view.setUint8(off, Math.round(clamp(ownPlayer.counterT, 0, 2.55) * 100)); off += 1
  view.setInt8(off, clamp(ownPlayer.lockTargetType, -1, 127) | 0); off += 1
  view.setInt8(off, clamp(ownPlayer.lockTargetId, -1, 127) | 0); off += 1
  view.setUint8(off, Math.round(clamp(ownPlayer.lockT, 0, 2.55) * 100)); off += 1
  const threatByte = ownPlayer.threatT >= 25.5 ? 255 : Math.round(clamp(ownPlayer.threatT, 0, 25.4) * 10)
  view.setUint8(off, threatByte); off += 1
  view.setInt8(off, Math.round(clamp(wrapAngle(ownPlayer.threatFrom) / Math.PI, -1, 1) * 127)); off += 1

  // PLAYERS (1 + 26*P)
  view.setUint8(off, activePlayers.length); off += 1
  for (const p of activePlayers) {
    const idAndDirs = (p.id & 0x0f) | (p.stuntDir > 0 ? 0x10 : 0) | (p.loopDir > 0 ? 0x20 : 0)
    const pFlags =
      (p.alive ? 1 : 0) |
      (p.ghost ? 2 : 0) |
      (p.boost > 0.25 ? 4 : 0) |
      (p.firing ? 8 : 0) |
      (p.muzzleL > 0.1 ? 16 : 0) |
      (p.muzzleR > 0.1 ? 32 : 0) |
      (p.truce > 0 ? 64 : 0)
    view.setUint8(off, idAndDirs); off += 1
    view.setUint8(off, pFlags); off += 1
    view.setFloat32(off, p.x, true); off += 4
    view.setFloat32(off, p.y, true); off += 4
    view.setUint16(off, qZToU16(p.z), true); off += 2
    view.setInt16(off, qAngleToI16(p.yaw), true); off += 2
    view.setInt16(off, qAngleToI16(p.pitch), true); off += 2
    view.setInt16(off, qAngleToI16(p.roll), true); off += 2
    view.setUint16(off, Math.round(clamp(p.speedNow, 0, 655.35) * 100), true); off += 2
    view.setUint8(off, Math.round(clamp(Math.ceil(p.hull), 0, 255))); off += 1
    view.setUint8(off, Math.round(clamp(p.kills, 0, 255))); off += 1
    view.setUint8(off, Math.round(clamp(p.deaths, 0, 255))); off += 1
    view.setUint8(off, Math.round(clamp(p.botKills, 0, 255))); off += 1
    view.setUint8(off, p.stunt < 0 ? 0 : 1 + Math.round(clamp(p.stunt, 0, 1) * 254)); off += 1
    view.setUint8(off, p.loop < 0 ? 0 : 1 + Math.round(clamp(p.loop, 0, 1) * 254)); off += 1
  }

  // BOTS (1 + 22*B)
  view.setUint8(off, activeBots.length); off += 1
  for (const b of activeBots) {
    const spd = Math.hypot(b.vx, b.vy)
    view.setUint8(off, b.id & 0xff); off += 1
    view.setUint8(off, (b.state & 0x0f) | (b.atk ? 0x10 : 0)); off += 1
    view.setFloat32(off, b.x, true); off += 4
    view.setFloat32(off, b.y, true); off += 4
    view.setUint16(off, qZToU16(b.z), true); off += 2
    view.setInt16(off, qAngleToI16(b.yaw), true); off += 2
    view.setInt16(off, qAngleToI16(b.pitch), true); off += 2
    view.setInt16(off, qAngleToI16(b.roll), true); off += 2
    view.setUint16(off, Math.round(clamp(spd, 0, 655.35) * 100), true); off += 2
    view.setUint8(off, Math.round(clamp(b.hp, 0, 255))); off += 1
    view.setUint8(off, Math.round(clamp(b.flares, 0, 255))); off += 1
  }

  // MISSILES (1 + 18*M)
  view.setUint8(off, activeMissiles.length); off += 1
  for (const m of activeMissiles) {
    view.setUint8(off, m.id & 0xff); off += 1
    view.setUint8(off, ((m.ownerType & 1) << 7) | (m.ownerId & 0x7f)); off += 1
    const tt = m.targetType < 0 ? 3 : m.targetType & 3
    const mFlags = (m.lit ? 1 : 0) | (m.lost ? 2 : 0) | (m.sure ? 4 : 0) | (tt << 4)
    view.setUint8(off, mFlags); off += 1
    view.setInt8(off, clamp(m.targetId, -1, 127) | 0); off += 1
    view.setFloat32(off, m.x, true); off += 4
    view.setFloat32(off, m.y, true); off += 4
    view.setUint16(off, qZToU16(m.z), true); off += 2
    view.setInt8(off, qUnitToI8(m.fx)); off += 1
    view.setInt8(off, qUnitToI8(m.fy)); off += 1
    view.setInt8(off, qUnitToI8(m.fz)); off += 1
    view.setUint8(off, Math.round(clamp(m.s / 4, 0, 255))); off += 1
  }

  // FLARES (1 + 12*F)
  view.setUint8(off, activeFlares.length); off += 1
  for (const f of activeFlares) {
    view.setUint8(off, ((f.ownerType & 1) << 7) | (f.ownerId & 0x7f)); off += 1
    view.setUint8(off, Math.round(clamp(f.t / FLARE_LIFE, 0, 1) * 255)); off += 1
    view.setFloat32(off, f.x, true); off += 4
    view.setFloat32(off, f.y, true); off += 4
    view.setUint16(off, qZToU16(f.z), true); off += 2
  }

  // SHOTS (1 + 15*S)
  view.setUint8(off, activeShots.length); off += 1
  for (const s of activeShots) {
    const spd = Math.hypot(s.vx, s.vy, s.vz) || 1
    view.setUint8(off, ((s.ownerType & 1) << 7) | (s.ownerId & 0x7f)); off += 1
    view.setUint8(off, Math.round(clamp(s.age / SHOT_LIFE, 0, 1) * 255)); off += 1
    view.setFloat32(off, s.x, true); off += 4
    view.setFloat32(off, s.y, true); off += 4
    view.setUint16(off, qZToU16(s.z), true); off += 2
    view.setInt8(off, qUnitToI8(s.vx / spd)); off += 1
    view.setInt8(off, qUnitToI8(s.vy / spd)); off += 1
    view.setInt8(off, qUnitToI8(s.vz / spd)); off += 1
  }

  return new Uint8Array(buf)
}

export function decodeSnapshot(data: Uint8Array | ArrayBuffer): SnapshotPacket {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  ensureBytes(view, 0, 123)
  let off = 0
  const op = view.getUint8(off); off += 1
  if (op !== OP_SNAPSHOT) throw new DecodeError(`Expected OP_SNAPSHOT, got ${op}`)
  const tick = view.getUint32(off, true); off += 4
  const serverTimeMs = view.getUint32(off, true); off += 4
  const matchState = view.getUint8(off); off += 1
  const winnerId = view.getUint8(off); off += 1
  const killGoal = view.getUint8(off); off += 1
  const ownPlayerId = view.getUint8(off); off += 1
  const lastProcessedInputSeq = view.getUint32(off, true); off += 4
  const eventSeq = view.getUint32(off, true); off += 4

  const ownX = assertFinite(view.getFloat32(off, true), 'own.x'); off += 4
  const ownY = assertFinite(view.getFloat32(off, true), 'own.y'); off += 4
  const ownZ = assertFinite(view.getFloat32(off, true), 'own.z'); off += 4
  const ownVx = assertFinite(view.getFloat32(off, true), 'own.vx'); off += 4
  const ownVy = assertFinite(view.getFloat32(off, true), 'own.vy'); off += 4
  const ownYaw = assertFinite(view.getFloat32(off, true), 'own.yaw'); off += 4
  const ownYawRate = assertFinite(view.getFloat32(off, true), 'own.yawRate'); off += 4
  const ownPitch = assertFinite(view.getFloat32(off, true), 'own.pitch'); off += 4
  const ownRoll = assertFinite(view.getFloat32(off, true), 'own.roll'); off += 4
  const ownBoost = assertFinite(view.getFloat32(off, true), 'own.boost'); off += 4
  const ownEnergy = assertFinite(view.getFloat32(off, true), 'own.energy'); off += 4
  const ownSpeedNow = assertFinite(view.getFloat32(off, true), 'own.speedNow'); off += 4
  const ownSpeedEase = assertFinite(view.getFloat32(off, true), 'own.speedEase'); off += 4
  const ownClimbV = assertFinite(view.getFloat32(off, true), 'own.climbV'); off += 4
  const ownClimbTilt = assertFinite(view.getFloat32(off, true), 'own.climbTilt'); off += 4
  const ownClimbCmd = assertFinite(view.getFloat32(off, true), 'own.climbCmd'); off += 4
  const ownClimbNow = assertFinite(view.getFloat32(off, true), 'own.climbNow'); off += 4
  const ownRiseNow = assertFinite(view.getFloat32(off, true), 'own.riseNow'); off += 4
  const ownFloorS = assertFinite(view.getFloat32(off, true), 'own.floorS'); off += 4

  const stuntRaw = view.getInt16(off, true); off += 2
  const loopRaw = view.getInt16(off, true); off += 2
  const ownDirs = view.getUint8(off); off += 1
  const diveHold = view.getUint8(off) / 100; off += 1
  const safeT = view.getUint8(off) / 100; off += 1
  const truce = view.getUint8(off) / 50; off += 1
  const respawnT = view.getUint8(off) / 50; off += 1
  const ownHull = view.getUint8(off); off += 1
  const roundsLeft = view.getUint16(off, true); off += 2
  const gunLoad = view.getUint16(off, true) / 100; off += 2
  const missilesLeft = view.getUint8(off); off += 1
  const missileLoad = view.getUint16(off, true) / 100; off += 2
  const flareSets = view.getUint8(off); off += 1
  const flareLoad = view.getUint16(off, true) / 100; off += 2
  const counterT = view.getUint8(off) / 100; off += 1
  const lockTargetType = view.getInt8(off); off += 1
  const lockTargetId = view.getInt8(off); off += 1
  const lockT = view.getUint8(off) / 100; off += 1
  const threatByte = view.getUint8(off); off += 1
  const threatT = threatByte === 255 ? 99 : threatByte / 10
  const threatFrom = (view.getInt8(off) / 127) * Math.PI; off += 1

  const own: SnapshotOwn = {
    id: ownPlayerId,
    alive: (ownDirs & 1) !== 0,
    ghost: (ownDirs & 2) !== 0,
    x: ownX,
    y: ownY,
    z: ownZ,
    vx: ownVx,
    vy: ownVy,
    yaw: ownYaw,
    yawRate: ownYawRate,
    pitch: ownPitch,
    roll: ownRoll,
    stunt: stuntRaw < 0 ? -1 : stuntRaw / 10000,
    stuntDir: (ownDirs & 8) !== 0 ? 1 : -1,
    loop: loopRaw < 0 ? -1 : loopRaw / 10000,
    loopDir: (ownDirs & 16) !== 0 ? 1 : -1,
    boost: ownBoost,
    energy: ownEnergy,
    speedNow: ownSpeedNow,
    speedEase: ownSpeedEase,
    climbV: ownClimbV,
    climbTilt: ownClimbTilt,
    climbCmd: ownClimbCmd,
    climbNow: ownClimbNow,
    riseNow: ownRiseNow,
    floorS: ownFloorS,
    flipping: (ownDirs & 4) !== 0,
    flipDir: (ownDirs & 32) !== 0 ? 1 : -1,
    diveHold,
    safeT,
    truce,
    respawnT,
    hull: ownHull,
    roundsLeft,
    gunLoad,
    missilesLeft,
    missileLoad,
    flareSets,
    flareLoad,
    counterT,
    lockTargetType,
    lockTargetId,
    lockT,
    threatT,
    threatFrom,
  }

  ensureBytes(view, off, 1)
  const pCount = view.getUint8(off); off += 1
  if (pCount > MAX_PLAYERS) throw new DecodeError(`Too many players in snapshot: ${pCount}`)
  ensureBytes(view, off, pCount * 26)
  const players: SnapshotPlayer[] = []
  for (let i = 0; i < pCount; i++) {
    const idAndDirs = view.getUint8(off); off += 1
    const pFlags = view.getUint8(off); off += 1
    const x = assertFinite(view.getFloat32(off, true), 'p.x'); off += 4
    const y = assertFinite(view.getFloat32(off, true), 'p.y'); off += 4
    const z = u16ToZ(view.getUint16(off, true)); off += 2
    const yaw = i16ToAngle(view.getInt16(off, true)); off += 2
    const pitch = i16ToAngle(view.getInt16(off, true)); off += 2
    const roll = i16ToAngle(view.getInt16(off, true)); off += 2
    const speed = view.getUint16(off, true) / 100; off += 2
    const hull = view.getUint8(off); off += 1
    const kills = view.getUint8(off); off += 1
    const deaths = view.getUint8(off); off += 1
    const botKills = view.getUint8(off); off += 1
    const stuntQ = view.getUint8(off); off += 1
    const loopQ = view.getUint8(off); off += 1
    players.push({
      id: idAndDirs & 0x0f,
      stuntDir: (idAndDirs & 0x10) !== 0 ? 1 : -1,
      loopDir: (idAndDirs & 0x20) !== 0 ? 1 : -1,
      alive: (pFlags & 1) !== 0,
      ghost: (pFlags & 2) !== 0,
      boosting: (pFlags & 4) !== 0,
      firing: (pFlags & 8) !== 0,
      muzzleL: (pFlags & 16) !== 0,
      muzzleR: (pFlags & 32) !== 0,
      truce: (pFlags & 64) !== 0,
      x,
      y,
      z,
      yaw,
      pitch,
      roll,
      speed,
      hull,
      kills,
      deaths,
      botKills,
      stunt: stuntQ === 0 ? -1 : (stuntQ - 1) / 254,
      loop: loopQ === 0 ? -1 : (loopQ - 1) / 254,
    })
  }

  ensureBytes(view, off, 1)
  const bCount = view.getUint8(off); off += 1
  if (bCount > BOTS) throw new DecodeError(`Too many bots in snapshot: ${bCount}`)
  ensureBytes(view, off, bCount * 22)
  const bots: SnapshotBot[] = []
  for (let i = 0; i < bCount; i++) {
    const id = view.getUint8(off); off += 1
    const stFlags = view.getUint8(off); off += 1
    const x = assertFinite(view.getFloat32(off, true), 'b.x'); off += 4
    const y = assertFinite(view.getFloat32(off, true), 'b.y'); off += 4
    const z = u16ToZ(view.getUint16(off, true)); off += 2
    const yaw = i16ToAngle(view.getInt16(off, true)); off += 2
    const pitch = i16ToAngle(view.getInt16(off, true)); off += 2
    const roll = i16ToAngle(view.getInt16(off, true)); off += 2
    const speed = view.getUint16(off, true) / 100; off += 2
    const hp = view.getUint8(off); off += 1
    const flares = view.getUint8(off); off += 1
    bots.push({
      id,
      state: stFlags & 0x0f,
      atk: (stFlags & 0x10) !== 0,
      x,
      y,
      z,
      yaw,
      pitch,
      roll,
      speed,
      hp,
      flares,
    })
  }

  ensureBytes(view, off, 1)
  const mCount = view.getUint8(off); off += 1
  if (mCount > MAX_MISSILES) throw new DecodeError(`Too many missiles in snapshot: ${mCount}`)
  ensureBytes(view, off, mCount * 18)
  const missiles: SnapshotMissile[] = []
  for (let i = 0; i < mCount; i++) {
    const id = view.getUint8(off); off += 1
    const owner = view.getUint8(off); off += 1
    const mFlags = view.getUint8(off); off += 1
    const targetId = view.getInt8(off); off += 1
    const x = assertFinite(view.getFloat32(off, true), 'm.x'); off += 4
    const y = assertFinite(view.getFloat32(off, true), 'm.y'); off += 4
    const z = u16ToZ(view.getUint16(off, true)); off += 2
    const fx = i8ToUnit(view.getInt8(off)); off += 1
    const fy = i8ToUnit(view.getInt8(off)); off += 1
    const fz = i8ToUnit(view.getInt8(off)); off += 1
    const speed = view.getUint8(off) * 4; off += 1
    const ttRaw = (mFlags >> 4) & 3
    missiles.push({
      id,
      ownerType: (owner >> 7) & 1,
      ownerId: owner & 0x7f,
      lit: (mFlags & 1) !== 0,
      lost: (mFlags & 2) !== 0,
      sure: (mFlags & 4) !== 0,
      targetType: ttRaw === 3 ? -1 : ttRaw,
      targetId,
      x,
      y,
      z,
      fx,
      fy,
      fz,
      speed,
    })
  }

  ensureBytes(view, off, 1)
  const fCount = view.getUint8(off); off += 1
  if (fCount > SNAPSHOT_MAX_FLARES) throw new DecodeError(`Too many flares in snapshot: ${fCount}`)
  ensureBytes(view, off, fCount * 12)
  const flares: SnapshotFlare[] = []
  for (let i = 0; i < fCount; i++) {
    const owner = view.getUint8(off); off += 1
    const tQ = view.getUint8(off); off += 1
    const x = assertFinite(view.getFloat32(off, true), 'f.x'); off += 4
    const y = assertFinite(view.getFloat32(off, true), 'f.y'); off += 4
    const z = u16ToZ(view.getUint16(off, true)); off += 2
    flares.push({
      id: i,
      ownerType: (owner >> 7) & 1,
      ownerId: owner & 0x7f,
      t: (tQ / 255) * FLARE_LIFE,
      x,
      y,
      z,
    })
  }

  ensureBytes(view, off, 1)
  const sCount = view.getUint8(off); off += 1
  if (sCount > SNAPSHOT_MAX_SHOTS) throw new DecodeError(`Too many shots in snapshot: ${sCount}`)
  ensureBytes(view, off, sCount * 15)
  const shots: SnapshotShot[] = []
  for (let i = 0; i < sCount; i++) {
    const owner = view.getUint8(off); off += 1
    const ageQ = view.getUint8(off); off += 1
    const x = assertFinite(view.getFloat32(off, true), 's.x'); off += 4
    const y = assertFinite(view.getFloat32(off, true), 's.y'); off += 4
    const z = u16ToZ(view.getUint16(off, true)); off += 2
    const dx = i8ToUnit(view.getInt8(off)); off += 1
    const dy = i8ToUnit(view.getInt8(off)); off += 1
    const dz = i8ToUnit(view.getInt8(off)); off += 1
    const ownerType = (owner >> 7) & 1
    const speed = ownerType === 1 ? 380 : 620
    shots.push({
      ownerType,
      ownerId: owner & 0x7f,
      age: (ageQ / 255) * SHOT_LIFE,
      x,
      y,
      z,
      vx: dx * speed,
      vy: dy * speed,
      vz: dz * speed,
    })
  }

  if (off !== view.byteLength) {
    throw new DecodeError(`Trailing bytes in OP_SNAPSHOT: parsed=${off} len=${view.byteLength}`)
  }

  return {
    tick,
    serverTimeMs,
    matchState,
    winnerId,
    killGoal,
    ownPlayerId,
    lastProcessedInputSeq,
    eventSeq,
    own,
    players,
    bots,
    missiles,
    flares,
    shots,
  }
}

export function peekOpcode(data: Uint8Array | ArrayBuffer): number {
  const view =
    data instanceof ArrayBuffer
      ? new DataView(data)
      : new DataView(data.buffer, data.byteOffset, data.byteLength)
  ensureBytes(view, 0, 1)
  return view.getUint8(0)
}
