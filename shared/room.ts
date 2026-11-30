// Pure room state machine (zero Node/DOM/WebSocket imports).
// Handles slot management, callsigns, input queues & jitter buffer, uint32 wrap seq comparison,
// one-shot dedupe, event ring log, disconnect ghost + grace expiry, host migration, and rematch.

import {
  BTN_ALL_MASK,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_LOOP_BACK,
  BTN_LOOP_FWD,
  BTN_MISSILE,
  BTN_ROLL,
  EMPTY_ROOM_EXPIRE_MS,
  EVENT_LOG_SIZE,
  INPUT_QUEUE,
  JITTER_BUFFER_TICKS,
  MAX_PLAYERS,
  RECONNECT_GRACE_MS,
  TICK_DT,
} from './constants.ts'
import {
  createPlayerState,
  createWorldState,
  sanitizeConfig,
  spawnPointForSlot,
  stepWorld,
} from './sim.ts'
import { clamp, getTerrain, type TerrainData } from './terrain.ts'
import type {
  InputFrame,
  PlayerState,
  PublicRoomSummary,
  ReliableEvent,
  RosterEntry,
  WorldConfig,
  WorldState,
} from './types.ts'

const ONE_SHOT_BITS = BTN_MISSILE | BTN_FLARE | BTN_ROLL | BTN_LOOP_BACK | BTN_LOOP_FWD

export interface PlayerSlotMeta {
  id: number
  token: string
  callsign: string
  joinedOrder: number
  queue: InputFrame[]
  primed: boolean // true after JITTER_BUFFER_TICKS buffered
  highestSeq: number
  hasSeq: boolean
  pendingOneShots: number // one-shot bits preserved across stale/evicted frames
  lastConsumedOneShotSeq: number
  hasConsumedOneShotSeq: boolean
  idleInput: InputFrame
}

export function sanitizeCallsign(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 16)
  return cleaned || fallback
}

// Signed 32-bit wrap-safe comparison: returns true if `a` is strictly newer than `b`.
export function isSeqNewer(a: number, b: number): boolean {
  return (((a >>> 0) - (b >>> 0)) | 0) > 0
}

export class GameRoom {
  readonly roomId: string
  readonly isPublic: boolean
  readonly createdAtMs: number
  readonly terrain: TerrainData
  readonly world: WorldState
  hostId: number
  private nextJoinOrder = 1
  private slots = new Map<number, PlayerSlotMeta>()
  private tokenToId = new Map<string, number>()
  private eventRing: Array<ReliableEvent | undefined> = new Array(EVENT_LOG_SIZE)
  private eventRingHead = 0
  private eventRingCount = 0
  private emptyElapsedMs = 0
  private readonly tickInputs = new Map<number, InputFrame>()

  constructor(
    roomId: string,
    isPublic: boolean,
    createdAtMs: number,
    configPartial?: Partial<WorldConfig>,
  ) {
    this.roomId = roomId
    this.isPublic = isPublic
    this.createdAtMs = createdAtMs
    const config = sanitizeConfig(configPartial)
    this.terrain = getTerrain(config.seed, config.land)
    this.world = createWorldState(this.terrain, config)
    this.hostId = 0
  }

  get playerCount(): number {
    return this.world.players.length
  }

  get connectedCount(): number {
    let n = 0
    for (const p of this.world.players) if (p.connected) n++
    return n
  }

  get isExpiredEmpty(): boolean {
    return this.connectedCount === 0 && this.world.players.length === 0 && this.emptyElapsedMs >= EMPTY_ROOM_EXPIRE_MS
  }

  hasToken(token: string): boolean {
    return this.tokenToId.has(token)
  }

  getPlayerIdByToken(token: string): number | null {
    const id = this.tokenToId.get(token)
    return id === undefined ? null : id
  }

  getPlayerTokens(): Array<{ id: number; token: string }> {
    const out: Array<{ id: number; token: string }> = []
    for (const meta of this.slots.values()) {
      out.push({ id: meta.id, token: meta.token })
    }
    return out
  }

  getPlayer(playerId: number): PlayerState | undefined {
    return this.world.players.find((p) => p.id === playerId)
  }

  getSummary(): PublicRoomSummary {
    const host = this.getPlayer(this.hostId)
    return {
      roomId: this.roomId,
      hostCallsign: host ? host.callsign : 'ROOM',
      playerCount: this.world.players.length,
      maxPlayers: MAX_PLAYERS,
      killGoal: this.world.config.killGoal,
      matchState: this.world.matchState,
      createdAtMs: this.createdAtMs,
    }
  }

  getRoster(): RosterEntry[] {
    return this.world.players
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((p) => ({
        id: p.id,
        callsign: p.callsign,
        connected: p.connected,
        ghost: p.ghost,
        kills: p.kills,
        deaths: p.deaths,
        botKills: p.botKills,
        isHost: p.id === this.hostId,
      }))
  }

  // Adds a new player or reconnects an existing token inside RECONNECT_GRACE_MS.
  // Returns null with reason `'FULL'` if all MAX_PLAYERS slots are occupied.
  joinOrReconnect(
    callsignRaw: string,
    token: string,
    existingToken?: string,
  ): { playerId: number; token: string; isReconnect: boolean; replacedPrevious: boolean } | { error: 'FULL' | 'BAD_TOKEN' } {
    if (existingToken) {
      const existingId = this.tokenToId.get(existingToken)
      if (existingId === undefined) {
        return { error: 'BAD_TOKEN' }
      }
      const player = this.getPlayer(existingId)
      const meta = this.slots.get(existingId)
      if (!player || !meta) {
        return { error: 'BAD_TOKEN' }
      }
      const replacedPrevious = player.connected
      player.connected = true
      player.ghost = false
      player.graceRemainingMs = 0
      meta.queue.length = 0
      meta.primed = false
      this.emptyElapsedMs = 0
      return {
        playerId: existingId,
        token: existingToken,
        isReconnect: true,
        replacedPrevious,
      }
    }

    // Allocate lowest free slot id 0..MAX_PLAYERS-1
    let freeId = -1
    for (let id = 0; id < MAX_PLAYERS; id++) {
      if (!this.slots.has(id)) {
        freeId = id
        break
      }
    }
    if (freeId < 0) {
      return { error: 'FULL' }
    }

    const callsign = sanitizeCallsign(callsignRaw, `PILOT-${freeId + 1}`)
    const sp = spawnPointForSlot(this.world, this.terrain, freeId)
    const pState = createPlayerState(freeId, callsign, this.world.config, sp.x, sp.y, sp.z, sp.yaw, this.world.tick)
    this.world.players.push(pState)
    this.world.players.sort((a, b) => a.id - b.id)

    this.slots.set(freeId, {
      id: freeId,
      token,
      callsign,
      joinedOrder: this.nextJoinOrder++,
      queue: [],
      primed: false,
      highestSeq: 0,
      hasSeq: false,
      pendingOneShots: 0,
      lastConsumedOneShotSeq: 0,
      hasConsumedOneShotSeq: false,
      idleInput: {
        seq: 0,
        turn: 0,
        climb: 0,
        thrust: 0,
        buttons: BTN_FLOWN,
        clientTimeMs: 0,
      },
    })
    this.tokenToId.set(token, freeId)
    if (this.world.players.length === 1 || !this.slots.has(this.hostId)) {
      this.hostId = freeId
    }
    this.emptyElapsedMs = 0
    return {
      playerId: freeId,
      token,
      isReconnect: false,
      replacedPrevious: false,
    }
  }

  markDisconnected(playerId: number): void {
    const p = this.getPlayer(playerId)
    if (!p) return
    p.connected = false
    p.ghost = true
    p.graceRemainingMs = RECONNECT_GRACE_MS
    p.firing = false
    const meta = this.slots.get(playerId)
    if (meta) {
      meta.queue.length = 0
      meta.primed = false
    }
    if (playerId === this.hostId) {
      this.migrateHost()
    }
  }

  removePlayer(playerId: number): boolean {
    const idx = this.world.players.findIndex((p) => p.id === playerId)
    if (idx < 0) return false
    const meta = this.slots.get(playerId)
    if (meta) {
      this.tokenToId.delete(meta.token)
      this.slots.delete(playerId)
    }
    this.world.players.splice(idx, 1)
    for (const p of this.world.players) {
      if (p.lockTargetType === 0 && p.lockTargetId === playerId) {
        p.lockTargetType = -1
        p.lockTargetId = -1
        p.lockT = 0
      }
    }
    for (const m of this.world.missiles) {
      if (m.on && m.targetType === 0 && m.targetId === playerId) {
        m.lost = true
        m.targetType = -1
        m.targetId = -1
      }
    }
    if (playerId === this.hostId) {
      this.migrateHost()
    }
    return true
  }

  private migrateHost(): void {
    // Prefer oldest connected human; fallback to oldest remaining slot
    let bestId = -1
    let bestOrder = Infinity
    for (const p of this.world.players) {
      if (!p.connected) continue
      const meta = this.slots.get(p.id)
      if (meta && meta.joinedOrder < bestOrder) {
        bestOrder = meta.joinedOrder
        bestId = p.id
      }
    }
    if (bestId < 0) {
      for (const p of this.world.players) {
        const meta = this.slots.get(p.id)
        if (meta && meta.joinedOrder < bestOrder) {
          bestOrder = meta.joinedOrder
          bestId = p.id
        }
      }
    }
    this.hostId = bestId >= 0 ? bestId : 0
  }

  enqueueInputFrames(playerId: number, rawFrames: readonly InputFrame[]): void {
    const meta = this.slots.get(playerId)
    const p = this.getPlayer(playerId)
    if (!meta || !p || p.ghost) return

    // Process frames oldest-to-newest by seq (fast-path single-frame packets without slice allocation)
    const sorted =
      rawFrames.length <= 1
        ? rawFrames
        : rawFrames.slice().sort((a, b) => ((a.seq >>> 0) - (b.seq >>> 0)) | 0)

    for (const raw of sorted) {
      if (
        !Number.isFinite(raw.turn) ||
        !Number.isFinite(raw.climb) ||
        !Number.isFinite(raw.thrust) ||
        !Number.isFinite(raw.seq) ||
        !Number.isFinite(raw.buttons)
      ) {
        continue
      }
      const seq = raw.seq >>> 0
      const clean: InputFrame = {
        seq,
        turn: clamp(raw.turn, -1, 1),
        climb: clamp(raw.climb, -1, 1),
        thrust: clamp(raw.thrust, 0, 1),
        buttons: (raw.buttons & BTN_ALL_MASK) >>> 0,
        clientTimeMs: raw.clientTimeMs >>> 0,
      }

      // Skip already consumed seqs, ORing any unseen one-shots? If strictly <= lastConsumed, already processed.
      if (meta.hasConsumedOneShotSeq && !isSeqNewer(seq, meta.lastConsumedOneShotSeq)) {
        continue
      }

      // Duplicate already queued? Merge one-shots if present.
      const existing = meta.queue.find((q) => (q.seq >>> 0) === seq)
      if (existing) {
        existing.buttons = (existing.buttons | (clean.buttons & ONE_SHOT_BITS)) >>> 0
        continue
      }

      // Stale (older than highest queued) but not yet consumed: preserve one-shot bits onto pendingOneShots / surviving head
      if (meta.hasSeq && !isSeqNewer(seq, meta.highestSeq)) {
        meta.pendingOneShots = (meta.pendingOneShots | (clean.buttons & ONE_SHOT_BITS)) >>> 0
        continue
      }

      meta.hasSeq = true
      meta.highestSeq = seq
      meta.queue.push(clean)

      // Cap input queue at INPUT_QUEUE; when full, drop oldest while ORing its one-shot bits into surviving head
      while (meta.queue.length > INPUT_QUEUE) {
        const dropped = meta.queue.shift()
        if (dropped) {
          const oneShots = dropped.buttons & ONE_SHOT_BITS
          if (meta.queue.length > 0) {
            meta.queue[0].buttons = (meta.queue[0].buttons | oneShots) >>> 0
          } else {
            meta.pendingOneShots = (meta.pendingOneShots | oneShots) >>> 0
          }
        }
      }
    }

    if (!meta.primed && meta.queue.length >= JITTER_BUFFER_TICKS) {
      meta.primed = true
    }
  }

  private popInputForTick(player: PlayerState): InputFrame {
    const meta = this.slots.get(player.id)
    if (!meta || meta.queue.length === 0 || (!meta.primed && meta.queue.length < JITTER_BUFFER_TICKS)) {
      const carry = meta ? meta.pendingOneShots : 0
      if (meta) {
        meta.pendingOneShots = 0
        meta.idleInput.seq = player.lastProcessedInputSeq
        meta.idleInput.buttons = (BTN_FLOWN | carry) >>> 0
        return meta.idleInput
      }
      return {
        seq: player.lastProcessedInputSeq,
        turn: 0,
        climb: 0,
        thrust: 0,
        buttons: (BTN_FLOWN | carry) >>> 0,
        clientTimeMs: 0,
      }
    }
    meta.primed = true
    const frame = meta.queue.shift()!
    if (meta.pendingOneShots !== 0) {
      frame.buttons = (frame.buttons | meta.pendingOneShots) >>> 0
      meta.pendingOneShots = 0
    }
    if (meta.hasConsumedOneShotSeq && !isSeqNewer(frame.seq, meta.lastConsumedOneShotSeq)) {
      frame.buttons &= ~ONE_SHOT_BITS
    }
    meta.lastConsumedOneShotSeq = frame.seq >>> 0
    meta.hasConsumedOneShotSeq = true
    return frame
  }

  step(dt = TICK_DT): { events: ReliableEvent[]; removedGhostIds: number[] } {
    const dtMs = dt * 1000
    const removedGhostIds: number[] = []

    if (this.connectedCount === 0 && this.world.players.length === 0) {
      this.emptyElapsedMs += dtMs
    } else {
      this.emptyElapsedMs = 0
    }

    // Expire disconnected ghosts past RECONNECT_GRACE_MS (avoid slice allocation when no ghosts exist)
    let hasGhost = false
    for (let i = 0; i < this.world.players.length; i++) {
      if (this.world.players[i].ghost) {
        hasGhost = true
        break
      }
    }
    if (hasGhost) {
      for (const p of this.world.players.slice()) {
        if (p.ghost) {
          p.graceRemainingMs -= dtMs
          if (p.graceRemainingMs <= 0) {
            this.removePlayer(p.id)
            removedGhostIds.push(p.id)
          }
        }
      }
    }

    this.tickInputs.clear()
    for (let i = 0; i < this.world.players.length; i++) {
      const p = this.world.players[i]
      if (p.ghost) continue
      this.tickInputs.set(p.id, this.popInputForTick(p))
    }

    const events = stepWorld(this.world, this.tickInputs, this.terrain, dt)
    for (let i = 0; i < events.length; i++) {
      if (this.eventRingCount < EVENT_LOG_SIZE) {
        this.eventRing[(this.eventRingHead + this.eventRingCount) % EVENT_LOG_SIZE] = events[i]
        this.eventRingCount++
      } else {
        this.eventRing[this.eventRingHead] = events[i]
        this.eventRingHead = (this.eventRingHead + 1) % EVENT_LOG_SIZE
      }
    }

    return { events, removedGhostIds }
  }

  // Returns missed events strictly newer than lastEventSeq, or null if ring overflowed and fullState snapshot is required.
  getMissedEvents(lastEventSeq: number): { missed: ReliableEvent[]; ringOverflowed: boolean } {
    const oldest = this.eventRingCount > 0 ? (this.eventRing[this.eventRingHead]?.eventSeq ?? 1) : 1
    const latest = this.world.nextEventSeq - 1
    if (lastEventSeq > 0 && latest > lastEventSeq && (this.eventRingCount === 0 || lastEventSeq + 1 < oldest)) {
      return { missed: [], ringOverflowed: true }
    }
    const missed: ReliableEvent[] = []
    for (let i = 0; i < this.eventRingCount; i++) {
      const evt = this.eventRing[(this.eventRingHead + i) % EVENT_LOG_SIZE]
      if (evt && evt.eventSeq > lastEventSeq) missed.push(evt)
    }
    return {
      missed,
      ringOverflowed: false,
    }
  }

  rematch(requesterId: number): boolean {
    if (requesterId !== this.hostId) return false
    const fresh = createWorldState(this.terrain, this.world.config)
    this.world.matchState = 0
    this.world.winnerId = 255
    this.world.prngState = fresh.prngState
    this.world.foeMissileWait = fresh.foeMissileWait
    this.world.bots = fresh.bots
    this.world.missiles = fresh.missiles
    this.world.shots = fresh.shots
    this.world.flares = []
    this.eventRingHead = 0
    this.eventRingCount = 0

    for (const p of this.world.players) {
      const sp = spawnPointForSlot(this.world, this.terrain, p.id)
      const resetP = createPlayerState(p.id, p.callsign, this.world.config, sp.x, sp.y, sp.z, sp.yaw, this.world.tick)
      resetP.connected = p.connected
      resetP.ghost = p.ghost
      resetP.graceRemainingMs = p.graceRemainingMs
      Object.assign(p, resetP)
      const meta = this.slots.get(p.id)
      if (meta) {
        meta.queue.length = 0
        meta.primed = false
        meta.pendingOneShots = 0
      }
    }
    return true
  }
}
