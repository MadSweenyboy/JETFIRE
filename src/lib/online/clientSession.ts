// Client-side session orchestrator for dedicated-server multiplayer.
// Manages handshake, sessionStorage reconnect recovery, app-level PING/PONG (median-8 RTT),
// link-dead sweep & exponential-backoff + full-jitter reconnects bounded by RECONNECT_GRACE_MS,
// 30 Hz client-side prediction & silent server reconciliation, remote snapshot interpolation,
// and deduplicated reliable events (kill feed + WebAudio triggers).

import {
  BACKOFF_BASE_MS,
  BACKOFF_CAP_MS,
  BTN_ALL_MASK,
  BTN_FIRE,
  CLOSE_CODES,
  DEFAULT_WORLD_CONFIG,
  EVT_BLAST,
  EVT_DECOY,
  EVT_EVADE,
  EVT_FLARE,
  EVT_HIT,
  EVT_JOIN,
  EVT_KILL,
  EVT_LEAVE,
  EVT_MATCH_END,
  EVT_MISSILE,
  EVT_RESPAWN,
  EVT_SHOT,
  GUN_A,
  GUN_B,
  GUN_H,
  GUN_MEET,
  INPUT_RATE_BURST,
  INPUT_RATE_PER_SEC,
  INPUT_REDUNDANCY,
  INTERP_DELAY_MS,
  LINK_DEAD_MS,
  MAX_EXTRAPOLATION_MS,
  NON_RETRYABLE_CLOSE_CODES,
  OP_EVENT,
  OP_PONG,
  OP_SNAPSHOT,
  PING_CONNECT_BURST,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  RECONNECT_GRACE_MS,
  SHOT_LIFE,
  SHOT_RATE,
  SHOT_SPEED,
  SNAPSHOT_RING_CAP,
  TICK_DT,
} from '../../../shared/constants.ts'
import {
  decodeEventBatch,
  decodePong,
  decodeSnapshot,
  encodeInputPacket,
  encodePing,
  peekOpcode,
} from '../../../shared/codec.ts'
import { isSeqNewer } from '../../../shared/room.ts'
import {
  clonePlayerState,
  createPlayerState,
  mountPointInto,
  sanitizeConfig,
  stepOwnTick,
  type MountPoint,
} from '../../../shared/sim.ts'
import { clamp, getTerrain, groundAt, wrapAngle, type TerrainData } from '../../../shared/terrain.ts'
import type {
  InputFrame,
  PlayerState,
  PublicRoomSummary,
  ReliableEvent,
  RosterEntry,
  SnapshotBot,
  SnapshotFlare,
  SnapshotMissile,
  SnapshotPacket,
  SnapshotPlayer,
  SnapshotShot,
  WorldConfig,
} from '../../../shared/types.ts'
import { WebSocketTransport, type Transport } from './transport.ts'

export type ClientPhase = 'idle' | 'connecting' | 'lobby' | 'playing' | 'reconnecting' | 'ended'

export interface SampledInput {
  turn: number
  climb: number
  thrust: number
  buttons: number
}

export interface KillFeedItem {
  id: number
  text: string
  sub: string
  isHighlight: boolean
  ts: number
}

export interface PendingEffect {
  sound: 'gun' | 'missile' | 'flare' | 'hit' | 'explosion' | 'evade' | 'decoy' | 'respawn' | 'matchEnd' | null
  blast?: { x: number; y: number; z: number; size: number; wet: boolean }
  hitWho?: 'own' | 'other'
  ownerType?: number
  ownerId?: number
  value?: number
}

export interface ServerRenderView {
  tick: number
  ownPlayerId: number
  matchState: number
  winnerId: number
  killGoal: number
  own: {
    id: number
    x: number
    y: number
    z: number
    vx: number
    vy: number
    yaw: number
    yawRate: number
    pitch: number
    roll: number
    stunt: number
    stuntDir: number
    stuntDelay: number
    loop: number
    loopDir: number
    loopDelay: number
    boost: number
    energy: number
    speedNow: number
    climbTilt: number
    riseNow: number
    alive: boolean
    ghost: boolean
    truce: number
    respawnT: number
    burn: number
    hull: number
    roundsLeft: number
    gunLoad: number
    missilesLeft: number
    missileLoad: number
    flareSets: number
    flareLoad: number
    counterT: number
    lockTargetType: number
    lockTargetId: number
    lockT: number
    threatT: number
    threatFrom: number
    muzzleL: number
    muzzleR: number
  }
  players: Array<SnapshotPlayer & { callsign: string }>
  bots: SnapshotBot[]
  missiles: SnapshotMissile[]
  flares: SnapshotFlare[]
  shots: SnapshotShot[]
}

export interface ClientSessionState {
  phase: ClientPhase
  roomId: string
  callsign: string
  ownPlayerId: number
  hostId: number
  killGoal: number
  matchState: number
  winnerId: number
  pingMs: number | null
  rooms: PublicRoomSummary[]
  roster: RosterEntry[]
  killFeed: KillFeedItem[]
  config: WorldConfig
  error: string | null
  graceRemainingSec: number
  reconnectAttempt: number
  isHost: boolean
  lastCloseCode: number | null
}

interface StoredSession {
  roomId: string
  token: string
  callsign: string
  lastEventSeq: number
}

interface BufferedSnapshot {
  packet: SnapshotPacket
  relServerTimeMs: number
  recvLocalMs: number
}

// Cannon rounds the own jet fires are drawn from the local prediction, not from the Host's snapshots:
// the Host sees the jet one network trip behind where it is drawn, so rounds taken from it came out of
// thin air behind the tail. (Hits, damage and kills are still the Host's, from the same inputs.)
const OWN_SHOT_POOL = 64

interface OwnShot {
  on: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  t0: number
}

const SESSION_STORAGE_KEY = 'fje_online_session_v1'

function readStoredSession(): StoredSession | null {
  try {
    if (typeof sessionStorage === 'undefined') return null
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSession>
    if (typeof parsed.roomId === 'string' && typeof parsed.token === 'string' && parsed.roomId && parsed.token) {
      return {
        roomId: parsed.roomId.toUpperCase(),
        token: parsed.token,
        callsign: typeof parsed.callsign === 'string' ? parsed.callsign : 'PILOT',
        lastEventSeq: typeof parsed.lastEventSeq === 'number' && Number.isFinite(parsed.lastEventSeq) ? parsed.lastEventSeq : 0,
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return null
}

function copyPredictedPose(dst: PlayerState, src: PlayerState): void {
  dst.alive = src.alive
  dst.ghost = src.ghost
  dst.x = src.x
  dst.y = src.y
  dst.z = src.z
  dst.vx = src.vx
  dst.vy = src.vy
  dst.yaw = src.yaw
  dst.yawRate = src.yawRate
  dst.pitch = src.pitch
  dst.roll = src.roll
  dst.stunt = src.stunt
  dst.stuntDir = src.stuntDir
  dst.stuntDelay = src.stuntDelay
  dst.loop = src.loop
  dst.loopDir = src.loopDir
  dst.loopDelay = src.loopDelay
  dst.boost = src.boost
  dst.energy = src.energy
  dst.speedNow = src.speedNow
  dst.speedEase = src.speedEase
  dst.climbTilt = src.climbTilt
  dst.riseNow = src.riseNow
}

function writeStoredSession(s: StoredSession | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return
    if (!s) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(s))
    }
  } catch {
    /* ignore storage errors */
  }
}

export interface ClientSessionOptions {
  transport?: Transport
  transportFactory?: () => Transport
  onStateChange?: (state: ClientSessionState) => void
  onRoomConfig?: (cfg: WorldConfig) => void
  nowMs?: () => number
  randFn?: () => number
  persistSession?: boolean
}

export class OnlineClientSession {
  private transport: Transport
  private readonly transportFactory?: () => Transport
  private readonly onStateChange?: (state: ClientSessionState) => void
  private readonly onRoomConfig?: (cfg: WorldConfig) => void
  private readonly nowMs: () => number
  private readonly randFn: () => number
  private readonly persistSession: boolean

  private state: ClientSessionState
  private sessionToken = ''
  private highestEventSeq = 0
  private pendingJoinAction:
    | { type: 'create'; callsign: string; isPublic: boolean; killGoal: number; config?: Partial<WorldConfig> }
    | { type: 'join'; roomId: string; callsign: string; token?: string }
    | null = null

  // Heartbeat & Reconnect
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private deadLinkTimer: ReturnType<typeof setInterval> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pingSeq = 0
  private lastRecvMs = 0
  private rttSamples: number[] = []
  private disconnectStartMs = 0
  private reconnectAttempt = 0
  private disposed = false

  // Simulation / Prediction / Reconciliation / Interpolation
  private terrain: TerrainData
  private predictedOwn: PlayerState
  private prevPredictedOwn: PlayerState
  private predTime = 0
  private simAccum = 0
  private nextInputSeq = 0
  private latchedOneShots = 0
  private unackedInputs: InputFrame[] = []
  private inputBucketTokens = INPUT_RATE_BURST
  private inputBucketLastMs = 0

  private hasSnapshot = false
  private latestSnap: SnapshotPacket | null = null
  private snapshotRing: BufferedSnapshot[] = []
  private baseServerTimeMs = 0
  private hasBaseServerTime = false
  private baseRecvLocalMs = 0
  private interpClockLocalMs = 0
  private renderServerMs = 0
  private hasRenderServerMs = false
  private rosterCallsigns = new Map<number, string>()
  private visOff = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }

  // Locally predicted cannon rounds / muzzle flash of the own jet
  private readonly ownShots: OwnShot[] = Array.from({ length: OWN_SHOT_POOL }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t0: 0 }))
  private ownShotHead = 0
  private ownShotClock = 0 // seconds of own flight simulated: advances one TICK_DT per predicted tick, never reset by reconciliation
  private ownGunDue = 0
  private ownGunSide = 1
  private ownShotSeed = 0x9e3779b9
  private readonly ownMount: MountPoint = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0 }

  private pendingEffects: PendingEffect[] = []
  private reconErrorSum = 0
  private reconErrorCount = 0

  constructor(opts: ClientSessionOptions = {}) {
    this.transportFactory = opts.transportFactory
    this.transport = opts.transport ?? (this.transportFactory ? this.transportFactory() : new WebSocketTransport())
    this.onStateChange = opts.onStateChange
    this.onRoomConfig = opts.onRoomConfig
    this.nowMs = opts.nowMs ?? (() => Date.now())
    this.randFn = opts.randFn ?? (() => Math.random())
    this.persistSession = opts.persistSession !== false

    const cfg = sanitizeConfig(DEFAULT_WORLD_CONFIG)
    this.terrain = getTerrain(cfg.seed, cfg.land)
    this.predictedOwn = createPlayerState(0, 'PILOT', cfg, this.terrain.spawnX, this.terrain.spawnY, cfg.altitude, 0.9, 0)
    this.prevPredictedOwn = clonePlayerState(this.predictedOwn)

    this.state = {
      phase: 'idle',
      roomId: '',
      callsign: 'PILOT',
      ownPlayerId: 0,
      hostId: 0,
      killGoal: cfg.killGoal,
      matchState: 0,
      winnerId: 255,
      pingMs: null,
      rooms: [],
      roster: [],
      killFeed: [],
      config: cfg,
      error: null,
      graceRemainingSec: 0,
      reconnectAttempt: 0,
      isHost: false,
      lastCloseCode: null,
    }

    this.bindTransport(this.transport)
  }

  get snapshot(): ClientSessionState {
    return this.state
  }

  get storedSession(): StoredSession | null {
    return this.persistSession ? readStoredSession() : null
  }

  get averageReconciliationError(): number {
    return this.reconErrorCount === 0 ? 0 : this.reconErrorSum / this.reconErrorCount
  }

  private emit(patch: Partial<ClientSessionState>): void {
    this.state = { ...this.state, ...patch }
    this.state.isHost = this.state.roomId !== '' && this.state.ownPlayerId === this.state.hostId
    if (patch.roster) {
      this.rosterCallsigns.clear()
      for (const r of this.state.roster) this.rosterCallsigns.set(r.id, r.callsign)
    }
    this.onStateChange?.(this.state)
  }

  private bindTransport(t: Transport): void {
    t.setHandlers({
      onOpen: () => this.handleTransportOpen(),
      onJson: (msg) => this.handleJson(msg),
      onBinary: (buf) => this.handleBinary(buf),
      onClose: (code, reason) => this.handleTransportClose(code, reason),
      onError: () => {
        // Error surfaced via onClose if terminal; avoid premature state churn during reconnects
      },
    })
  }

  connect(): void {
    if (this.disposed) return
    if (this.transport.readyState === 'open' || this.transport.readyState === 'connecting') return
    this.clearReconnectTimer()
    this.lastRecvMs = this.nowMs()
    if (this.state.phase === 'idle') {
      this.emit({ phase: 'connecting', error: null, lastCloseCode: null })
    }
    this.transport.connect()
  }

  resumeStoredSession(): boolean {
    const saved = this.storedSession
    if (!saved) return false
    this.sessionToken = saved.token
    this.highestEventSeq = saved.lastEventSeq
    this.emit({
      roomId: saved.roomId,
      callsign: saved.callsign,
      phase: 'connecting',
      error: null,
    })
    this.connect()
    return true
  }

  refreshRooms(): void {
    if (this.transport.readyState === 'open') {
      this.transport.sendJson({ type: 'listRooms' })
    } else {
      this.connect()
    }
  }

  createRoom(opts: { callsign: string; isPublic?: boolean; killGoal?: number; config?: Partial<WorldConfig> }): void {
    const callsign = opts.callsign.trim().slice(0, 16) || 'PILOT'
    const killGoal = Math.round(clamp(opts.killGoal ?? this.state.killGoal, 1, 30))
    const isPublic = opts.isPublic !== false
    this.emit({ callsign, killGoal, error: null })
    if (this.transport.readyState === 'open' && this.state.phase !== 'connecting') {
      this.transport.sendJson({
        type: 'createRoom',
        callsign,
        isPublic,
        killGoal,
        config: opts.config,
      })
    } else {
      this.pendingJoinAction = { type: 'create', callsign, isPublic, killGoal, config: opts.config }
      this.connect()
    }
  }

  joinRoom(roomIdRaw: string, callsignRaw: string, token?: string): void {
    const roomId = roomIdRaw.trim().toUpperCase()
    if (!roomId) {
      this.emit({ error: 'Enter a room code to join.' })
      return
    }
    const callsign = callsignRaw.trim().slice(0, 16) || 'PILOT'
    this.emit({ callsign, error: null })
    if (this.transport.readyState === 'open' && this.state.phase !== 'connecting') {
      this.transport.sendJson({
        type: 'joinRoom',
        roomId,
        callsign,
        ...(token ? { token, lastEventSeq: this.highestEventSeq } : {}),
      })
    } else {
      this.pendingJoinAction = { type: 'join', roomId, callsign, token }
      this.connect()
    }
  }

  rematch(): void {
    if (this.transport.readyState === 'open' && this.state.roomId) {
      this.transport.sendJson({ type: 'rematch' })
    }
  }

  leave(): void {
    this.pendingJoinAction = null
    this.clearReconnectTimer()
    this.stopHeartbeat()
    if (this.transport.readyState === 'open' && this.state.roomId) {
      this.transport.sendJson({ type: 'leave' })
    }
    if (this.persistSession) writeStoredSession(null)
    this.resetRoomState()
    this.emit({
      phase: this.transport.readyState === 'open' ? 'lobby' : 'idle',
      roomId: '',
      roster: [],
      killFeed: [],
      winnerId: 255,
      matchState: 0,
      graceRemainingSec: 0,
      reconnectAttempt: 0,
      error: null,
    })
  }

  dispose(): void {
    this.disposed = true
    this.pendingJoinAction = null
    this.clearReconnectTimer()
    this.stopHeartbeat()
    this.transport.close(1000, 'Disposed')
  }

  // Called on visibilitychange (when tab resumes) to prevent burst stepping or interp warp
  resetClock(): void {
    this.simAccum = 0
    this.interpClockLocalMs = this.nowMs()
    this.hasRenderServerMs = false
  }

  queueOneShot(buttonBits: number): void {
    this.latchedOneShots = (this.latchedOneShots | (buttonBits & BTN_ALL_MASK)) >>> 0
  }

  drainPendingEffects(): PendingEffect[] {
    if (this.pendingEffects.length === 0) return []
    return this.pendingEffects.splice(0, this.pendingEffects.length)
  }

  // Main per-frame update: advances fixed 30Hz prediction + input transmission + visual smoothing.
  stepFrame(dtRaw: number, sampleInput: () => SampledInput): void {
    const dt = clamp(dtRaw, 0, 0.25)
    const now = this.nowMs()

    // Smooth decay of visual reconciliation offset (~150ms)
    const decay = Math.exp(-dt / 0.045)
    this.visOff.x *= decay
    this.visOff.y *= decay
    this.visOff.z *= decay
    this.visOff.yaw *= decay
    this.visOff.pitch *= decay
    this.visOff.roll *= decay

    // Expire stale kill feed banners (> 5.5s)
    if (this.state.killFeed.length > 0) {
      const kept = this.state.killFeed.filter((k) => now - k.ts < 5500)
      if (kept.length !== this.state.killFeed.length) {
        this.emit({ killFeed: kept })
      }
    }

    if (this.state.phase === 'reconnecting') {
      const elapsed = now - this.disconnectStartMs
      const rem = Math.max(0, Math.ceil((RECONNECT_GRACE_MS - elapsed) / 1000))
      if (rem !== this.state.graceRemainingSec) {
        this.emit({ graceRemainingSec: rem })
      }
      return
    }

    if (this.state.phase !== 'playing' && this.state.phase !== 'ended') {
      return
    }

    // Advance continuous monotonic remote interpolation clock with gentle PLL slew
    if (this.snapshotRing.length > 0) {
      const latestBuf = this.snapshotRing[this.snapshotRing.length - 1]
      const idealTargetMs = latestBuf.relServerTimeMs + clamp(now - latestBuf.recvLocalMs, 0, 120) - INTERP_DELAY_MS
      if (!this.hasRenderServerMs || Math.abs(idealTargetMs - this.renderServerMs) > 250) {
        this.renderServerMs = idealTargetMs
        this.hasRenderServerMs = true
      } else {
        this.renderServerMs += dt * 1000
        this.renderServerMs += (idealTargetMs - this.renderServerMs) * (1 - Math.exp(-dt * 4))
      }
    }

    // Visual-only muzzle decay on predicted own plane
    if (this.predictedOwn.muzzleL > 0) this.predictedOwn.muzzleL = Math.max(0, this.predictedOwn.muzzleL - dt * 14)
    if (this.predictedOwn.muzzleR > 0) this.predictedOwn.muzzleR = Math.max(0, this.predictedOwn.muzzleR - dt * 14)

    this.simAccum += dt
    let steps = 0
    while (this.simAccum >= TICK_DT && steps < 5) {
      this.simAccum -= TICK_DT
      steps++

      const sampled = sampleInput()
      const seq = (this.nextInputSeq + 1) >>> 0
      this.nextInputSeq = seq
      const buttons = ((sampled.buttons | this.latchedOneShots) & BTN_ALL_MASK) >>> 0
      this.latchedOneShots = 0

      const frame: InputFrame = {
        seq,
        turn: clamp(sampled.turn, -1, 1),
        climb: clamp(sampled.climb, -1, 1),
        thrust: clamp(sampled.thrust, 0, 1),
        buttons,
        clientTimeMs: now >>> 0,
      }

      // Capture prior tick pose for sub-frame 60/120fps visual interpolation
      copyPredictedPose(this.prevPredictedOwn, this.predictedOwn)

      // Predict locally (zero latency flight feel; never emits sound/blast side effects)
      if (this.predictedOwn.alive && !this.predictedOwn.ghost) {
        stepOwnTick(this.predictedOwn, frame, this.state.config, this.terrain, this.predTime)
      }
      this.predTime += TICK_DT
      this.ownShotClock += TICK_DT
      if (this.predictedOwn.alive && !this.predictedOwn.ghost) this.emitOwnCannon(buttons)
      else this.ownGunDue = 0

      this.unackedInputs.push(frame)
      if (this.unackedInputs.length > 128) {
        this.unackedInputs.shift()
      }

      this.sendInputWithRedundancy()
    }
  }

  getRenderView(): ServerRenderView | null {
    if (!this.hasSnapshot || !this.latestSnap) return null
    const now = this.nowMs()

    // Use continuous PLL-slewed interpolation clock (falls back cleanly before first stepFrame)
    const latestBuf = this.snapshotRing[this.snapshotRing.length - 1]
    const targetTime = this.hasRenderServerMs
      ? this.renderServerMs
      : latestBuf.relServerTimeMs + clamp(now - latestBuf.recvLocalMs, 0, 120) - INTERP_DELAY_MS
    this.interpClockLocalMs = now

    let snapA = latestBuf
    let snapB = latestBuf
    let alpha = 1
    let extrapSec = 0

    if (this.snapshotRing.length >= 2) {
      if (targetTime <= this.snapshotRing[0].relServerTimeMs) {
        snapA = this.snapshotRing[0]
        snapB = this.snapshotRing[0]
        alpha = 0
      } else if (targetTime >= latestBuf.relServerTimeMs) {
        snapA = latestBuf
        snapB = latestBuf
        alpha = 1
        extrapSec = clamp((targetTime - latestBuf.relServerTimeMs) / 1000, 0, MAX_EXTRAPOLATION_MS / 1000)
      } else {
        for (let i = 0; i < this.snapshotRing.length - 1; i++) {
          const a = this.snapshotRing[i]
          const b = this.snapshotRing[i + 1]
          if (targetTime >= a.relServerTimeMs && targetTime <= b.relServerTimeMs) {
            snapA = a
            snapB = b
            const span = b.relServerTimeMs - a.relServerTimeMs
            alpha = span > 0 ? clamp((targetTime - a.relServerTimeMs) / span, 0, 1) : 1
            break
          }
        }
      }
    }

    const players: Array<SnapshotPlayer & { callsign: string }> = []
    for (const pb of snapB.packet.players) {
      if (pb.id === this.state.ownPlayerId) continue
      const pa = snapA.packet.players.find((x) => x.id === pb.id)
      const callsign = this.rosterCallsigns.get(pb.id) ?? `PILOT-${pb.id + 1}`
      if (!pa || !pa.alive || !pb.alive) {
        players.push({ ...pb, callsign })
        continue
      }
      const x =
        extrapSec > 0
          ? pb.x + Math.sin(pb.yaw) * pb.speed * extrapSec
          : pa.x + (pb.x - pa.x) * alpha
      const y =
        extrapSec > 0
          ? pb.y - Math.cos(pb.yaw) * pb.speed * extrapSec
          : pa.y + (pb.y - pa.y) * alpha
      const z = pa.z + (pb.z - pa.z) * alpha
      players.push({
        ...pb,
        callsign,
        x,
        y,
        z,
        yaw: pa.yaw + wrapAngle(pb.yaw - pa.yaw) * alpha,
        pitch: pa.pitch + wrapAngle(pb.pitch - pa.pitch) * alpha,
        roll: pa.roll + wrapAngle(pb.roll - pa.roll) * alpha,
        speed: pa.speed + (pb.speed - pa.speed) * alpha,
        stunt: pa.stunt >= 0 && pb.stunt >= 0 ? pa.stunt + (pb.stunt - pa.stunt) * alpha : pb.stunt,
        loop: pa.loop >= 0 && pb.loop >= 0 ? pa.loop + (pb.loop - pa.loop) * alpha : pb.loop,
      })
    }

    const bots: SnapshotBot[] = snapB.packet.bots.map((bb) => {
      const ba = snapA.packet.bots.find((x) => x.id === bb.id)
      if (!ba || ba.state !== 0 || bb.state !== 0) return bb
      const x =
        extrapSec > 0
          ? bb.x + Math.sin(bb.yaw) * bb.speed * extrapSec
          : ba.x + (bb.x - ba.x) * alpha
      const y =
        extrapSec > 0
          ? bb.y - Math.cos(bb.yaw) * bb.speed * extrapSec
          : ba.y + (bb.y - ba.y) * alpha
      const z = ba.z + (bb.z - ba.z) * alpha
      return {
        ...bb,
        x,
        y,
        z,
        yaw: ba.yaw + wrapAngle(bb.yaw - ba.yaw) * alpha,
        pitch: ba.pitch + wrapAngle(bb.pitch - ba.pitch) * alpha,
        roll: ba.roll + wrapAngle(bb.roll - ba.roll) * alpha,
        speed: ba.speed + (bb.speed - ba.speed) * alpha,
      }
    })

    // The own jet is drawn ahead of the Host by the inputs it has not yet seen: its missiles are brought up
    // to that same moment, so they leave the rails of the jet that is on screen.
    const dispP = this.predictedOwn
    const dispPrev = this.prevPredictedOwn
    const dispSub = clamp(this.simAccum / TICK_DT, 0, 1)
    const dispInterp = dispPrev.alive && dispP.alive && !dispPrev.ghost && !dispP.ghost && Math.hypot(dispP.x - dispPrev.x, dispP.y - dispPrev.y, dispP.z - dispPrev.z) <= 60
    const ownDispTick = this.latestSnap.tick + this.unackedInputs.length - (dispInterp ? 1 - dispSub : 0)
    const viewTick = snapA.packet.tick + (extrapSec > 0 ? extrapSec / TICK_DT : alpha * ((snapB.packet.tick - snapA.packet.tick) | 0))
    const ownLeadSec = clamp((ownDispTick - viewTick) * TICK_DT, 0, 0.45)
    const ownId = this.state.ownPlayerId

    const missiles: SnapshotMissile[] = snapB.packet.missiles.map((mb) => {
      const own = mb.ownerType === 0 && mb.ownerId === ownId
      const ma = snapA.packet.missiles.find((x) => x.id === mb.id)
      if (!ma) {
        return own
          ? { ...mb, x: mb.x + mb.fx * mb.speed * ownLeadSec, y: mb.y + mb.fy * mb.speed * ownLeadSec, z: mb.z + mb.fz * mb.speed * ownLeadSec }
          : mb
      }
      let x = extrapSec > 0 ? mb.x + mb.fx * mb.speed * extrapSec : ma.x + (mb.x - ma.x) * alpha
      let y = extrapSec > 0 ? mb.y + mb.fy * mb.speed * extrapSec : ma.y + (mb.y - ma.y) * alpha
      let z = extrapSec > 0 ? mb.z + mb.fz * mb.speed * extrapSec : ma.z + (mb.z - ma.z) * alpha
      if (own) {
        x += mb.fx * mb.speed * ownLeadSec
        y += mb.fy * mb.speed * ownLeadSec
        z += mb.fz * mb.speed * ownLeadSec
      }
      return { ...mb, x, y, z }
    })

    const p = this.predictedOwn
    const prev = this.prevPredictedOwn
    const subAlpha = clamp(this.simAccum / TICK_DT, 0, 1)
    const canInterpOwn = prev.alive && p.alive && !prev.ghost && !p.ghost && Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) <= 60
    const ownX = (canInterpOwn ? prev.x + (p.x - prev.x) * subAlpha : p.x) + this.visOff.x
    const ownY = (canInterpOwn ? prev.y + (p.y - prev.y) * subAlpha : p.y) + this.visOff.y
    const ownZ = (canInterpOwn ? prev.z + (p.z - prev.z) * subAlpha : p.z) + this.visOff.z
    const ownVx = canInterpOwn ? prev.vx + (p.vx - prev.vx) * subAlpha : p.vx
    const ownVy = canInterpOwn ? prev.vy + (p.vy - prev.vy) * subAlpha : p.vy
    const ownYaw = (canInterpOwn ? prev.yaw + wrapAngle(p.yaw - prev.yaw) * subAlpha : p.yaw) + this.visOff.yaw
    const ownPitch = (canInterpOwn ? prev.pitch + wrapAngle(p.pitch - prev.pitch) * subAlpha : p.pitch) + this.visOff.pitch
    const ownRoll = (canInterpOwn ? prev.roll + wrapAngle(p.roll - prev.roll) * subAlpha : p.roll) + this.visOff.roll
    const ownBoost = canInterpOwn ? prev.boost + (p.boost - prev.boost) * subAlpha : p.boost
    const ownSpeedNow = canInterpOwn ? prev.speedNow + (p.speedNow - prev.speedNow) * subAlpha : p.speedNow
    const ownClimbTilt = canInterpOwn ? prev.climbTilt + (p.climbTilt - prev.climbTilt) * subAlpha : p.climbTilt
    const ownRiseNow = canInterpOwn ? prev.riseNow + (p.riseNow - prev.riseNow) * subAlpha : p.riseNow
    const ownStunt = canInterpOwn && prev.stunt >= 0 && p.stunt >= 0 ? prev.stunt + (p.stunt - prev.stunt) * subAlpha : p.stunt
    const ownLoop = canInterpOwn && prev.loop >= 0 && p.loop >= 0 ? prev.loop + (p.loop - prev.loop) * subAlpha : p.loop

    const shotDt = clamp((targetTime - snapB.relServerTimeMs) / 1000, -0.08, 0.08)
    const shots: SnapshotShot[] = []
    for (const s of snapB.packet.shots) {
      if (s.ownerType === 0 && s.ownerId === ownId) continue // (own rounds are the local ones below)
      const shiftedAge = s.age + shotDt
      if (shiftedAge < 0 || shiftedAge > SHOT_LIFE) continue
      shots.push({
        ...s,
        age: shiftedAge,
        x: s.x + s.vx * shotDt,
        y: s.y + s.vy * shotDt,
        z: s.z + s.vz * shotDt,
      })
    }

    // Own rounds, flown from the muzzle at the moment the jet is drawn at
    const ownDispClock = canInterpOwn ? this.ownShotClock - TICK_DT + subAlpha * TICK_DT : this.ownShotClock
    for (let i = 0; i < this.ownShots.length; i++) {
      const s = this.ownShots[i]
      if (!s.on) continue
      const age = ownDispClock - s.t0
      if (age > SHOT_LIFE) {
        s.on = false
        continue
      }
      if (age < 0) continue
      const sx = s.x + s.vx * age
      const sy = s.y + s.vy * age
      const sz = s.z + s.vz * age
      if (sz <= this.terrain.maxHeight && sz <= groundAt(this.terrain, sx, sy)) {
        s.on = false
        continue
      }
      shots.push({ ownerType: 0, ownerId: ownId, age, x: sx, y: sy, z: sz, vx: s.vx, vy: s.vy, vz: s.vz })
    }

    return {
      tick: this.latestSnap.tick,
      ownPlayerId: this.state.ownPlayerId,
      matchState: this.latestSnap.matchState,
      winnerId: this.latestSnap.winnerId,
      killGoal: this.latestSnap.killGoal,
      own: {
        id: p.id,
        x: ownX,
        y: ownY,
        z: ownZ,
        vx: ownVx,
        vy: ownVy,
        yaw: ownYaw,
        yawRate: p.yawRate,
        pitch: ownPitch,
        roll: ownRoll,
        stunt: ownStunt,
        stuntDir: p.stuntDir,
        stuntDelay: p.stuntDelay,
        loop: ownLoop,
        loopDir: p.loopDir,
        loopDelay: p.loopDelay,
        boost: ownBoost,
        energy: p.energy,
        speedNow: ownSpeedNow,
        climbTilt: ownClimbTilt,
        riseNow: ownRiseNow,
        alive: p.alive,
        ghost: p.ghost,
        truce: p.truce,
        respawnT: p.respawnT,
        burn: p.burn,
        hull: p.hull,
        roundsLeft: p.roundsLeft,
        gunLoad: p.gunLoad,
        missilesLeft: p.missilesLeft,
        missileLoad: p.missileLoad,
        flareSets: p.flareSets,
        flareLoad: p.flareLoad,
        counterT: p.counterT,
        lockTargetType: p.lockTargetType,
        lockTargetId: p.lockTargetId,
        lockT: p.lockT,
        threatT: p.threatT,
        threatFrom: p.threatFrom,
        muzzleL: p.muzzleL,
        muzzleR: p.muzzleR,
      },
      players,
      bots,
      missiles,
      flares: snapB.packet.flares,
      shots,
    }
  }

  // ── Internal Transport / Protocol Handlers

  private handleTransportOpen(): void {
    this.lastRecvMs = this.nowMs()

    const hello: Record<string, unknown> = {
      type: 'hello',
      protocolVersion: PROTOCOL_VERSION,
    }
    if (this.state.roomId && this.sessionToken) {
      hello.roomId = this.state.roomId
      hello.token = this.sessionToken
      hello.callsign = this.state.callsign
      hello.lastEventSeq = this.highestEventSeq
    }
    // hello must go first: the server closes the socket on any binary frame (the
    // heartbeat's PING burst) that arrives before the hello handshake.
    this.transport.sendJson(hello)
    this.startHeartbeat()
  }

  private handleTransportClose(code: number, reason: string): void {
    this.stopHeartbeat()
    if (this.disposed) return

    this.emit({ lastCloseCode: code })

    if (NON_RETRYABLE_CLOSE_CODES.has(code)) {
      if (this.persistSession) writeStoredSession(null)
      this.resetRoomState()
      const friendly =
        code === CLOSE_CODES.ROOM_FULL
          ? 'Room is full (8/8 players).'
          : code === CLOSE_CODES.BAD_ROOM
            ? 'Room no longer exists or expired.'
            : code === CLOSE_CODES.BAD_TOKEN
              ? 'Session expired. Rejoin from lobby.'
              : code === CLOSE_CODES.REPLACED
                ? 'Connected from another tab/window.'
                : code === CLOSE_CODES.BAD_VERSION
                  ? 'Client protocol mismatch. Please refresh.'
                  : code === CLOSE_CODES.RATE_ABUSE
                    ? 'Disconnected for excessive packet rate.'
                    : reason || `Disconnected (${code}).`
      this.emit({
        phase: 'idle',
        roomId: '',
        roster: [],
        error: friendly,
        graceRemainingSec: 0,
      })
      return
    }

    // Was user actively in a room (or recovering a room)? Auto-reconnect inside RECONNECT_GRACE_MS!
    if (this.state.roomId && this.sessionToken) {
      const now = this.nowMs()
      if (this.state.phase !== 'reconnecting') {
        this.disconnectStartMs = now
        this.reconnectAttempt = 0
      }
      const elapsed = now - this.disconnectStartMs
      if (elapsed >= RECONNECT_GRACE_MS) {
        if (this.persistSession) writeStoredSession(null)
        this.resetRoomState()
        this.emit({
          phase: 'idle',
          roomId: '',
          roster: [],
          graceRemainingSec: 0,
          reconnectAttempt: 0,
          error: 'Connection lost: reconnect grace window (15s) expired.',
        })
        return
      }

      const expDelay = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * Math.pow(2, this.reconnectAttempt))
      const jitterDelay = Math.max(50, Math.round(this.randFn() * expDelay))
      const remainingGrace = RECONNECT_GRACE_MS - elapsed
      const waitMs = Math.min(jitterDelay, remainingGrace)
      this.reconnectAttempt++
      this.emit({
        phase: 'reconnecting',
        reconnectAttempt: this.reconnectAttempt,
        graceRemainingSec: Math.max(1, Math.ceil(remainingGrace / 1000)),
        error: null,
      })

      this.clearReconnectTimer()
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null
        if (this.disposed) return
        if (this.nowMs() - this.disconnectStartMs >= RECONNECT_GRACE_MS) {
          this.handleTransportClose(code, reason)
          return
        }
        if (this.transportFactory) {
          this.transport = this.transportFactory()
          this.bindTransport(this.transport)
        }
        this.lastRecvMs = this.nowMs()
        this.transport.connect()
      }, waitMs)
      return
    }

    // Closed while in lobby/connecting with no active room
    this.emit({
      phase: 'idle',
      error: reason || (code === 1006 ? 'Disconnected from server.' : null),
    })
  }

  private handleJson(msg: Record<string, unknown>): void {
    this.lastRecvMs = this.nowMs()
    const type = msg.type

    if (type === 'welcome') {
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomSummary[]) : []
      const nextPhase = this.state.roomId ? this.state.phase : 'lobby'
      this.emit({ phase: nextPhase, rooms, error: null })
      if (this.pendingJoinAction) {
        const action = this.pendingJoinAction
        this.pendingJoinAction = null
        if (action.type === 'create') {
          this.createRoom(action)
        } else {
          this.joinRoom(action.roomId, action.callsign, action.token)
        }
      }
      return
    }

    if (type === 'rooms') {
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomSummary[]) : []
      this.emit({ rooms })
      return
    }

    if (type === 'error') {
      const message = typeof msg.message === 'string' ? msg.message : 'Server error.'
      this.emit({ error: message })
      return
    }

    if (type === 'roster') {
      if (String(msg.roomId ?? '') !== this.state.roomId) return
      const roster = Array.isArray(msg.roster) ? (msg.roster as RosterEntry[]) : this.state.roster
      const hostId = typeof msg.hostId === 'number' ? msg.hostId : this.state.hostId
      this.emit({ roster, hostId })
      return
    }

    if (type === 'fullState') {
      const roomId = String(msg.roomId ?? '').toUpperCase()
      const token = String(msg.token ?? '')
      const playerId = Number(msg.playerId ?? 0)
      const hostId = Number(msg.hostId ?? 0)
      const cfg = sanitizeConfig(msg.config as Partial<WorldConfig>)
      const roster = Array.isArray(msg.roster) ? (msg.roster as RosterEntry[]) : []
      const missed = Array.isArray(msg.missedEvents) ? (msg.missedEvents as ReliableEvent[]) : []

      this.sessionToken = token
      this.terrain = getTerrain(cfg.seed, cfg.land)
      this.onRoomConfig?.(cfg)
      this.reconnectAttempt = 0
      this.disconnectStartMs = 0

      if (!msg.isReconnect) {
        this.resetPredictionAndInterp(cfg, playerId)
      }
      if (this.persistSession) {
        writeStoredSession({
          roomId,
          token,
          callsign: this.state.callsign,
          lastEventSeq: this.highestEventSeq,
        })
      }

      this.emit({
        phase: this.state.matchState === 1 ? 'ended' : 'playing',
        roomId,
        ownPlayerId: playerId,
        hostId,
        killGoal: cfg.killGoal,
        config: cfg,
        roster,
        graceRemainingSec: 0,
        reconnectAttempt: 0,
        error: null,
      })

      if (missed.length > 0) {
        this.ingestReliableEvents(missed)
      }
    }
  }

  private handleBinary(buf: ArrayBuffer): void {
    this.lastRecvMs = this.nowMs()
    let opcode: number
    try {
      opcode = peekOpcode(buf)
    } catch {
      return
    }

    if (opcode === OP_PONG) {
      try {
        const pong = decodePong(buf)
        const rtt = Math.max(1, Math.round(this.nowMs() - pong.clientSendMs))
        this.rttSamples.push(rtt)
        if (this.rttSamples.length > 8) this.rttSamples.shift()
        const sorted = this.rttSamples.slice().sort((a, b) => a - b)
        const median = sorted[Math.floor(sorted.length / 2)]
        this.emit({ pingMs: median })
      } catch {
        /* ignore malformed pong */
      }
      return
    }

    if (opcode === OP_EVENT) {
      try {
        const events = decodeEventBatch(buf)
        this.ingestReliableEvents(events)
      } catch {
        /* ignore malformed event batch */
      }
      return
    }

    if (opcode === OP_SNAPSHOT) {
      try {
        const snap = decodeSnapshot(buf)
        this.ingestSnapshot(snap)
      } catch {
        /* ignore malformed snapshot */
      }
    }
  }

  private ingestSnapshot(snap: SnapshotPacket): void {
    const now = this.nowMs()
    if (this.latestSnap && !isSeqNewer(snap.tick, this.latestSnap.tick)) {
      return
    }

    if (!this.hasBaseServerTime) {
      this.hasBaseServerTime = true
      this.baseServerTimeMs = snap.serverTimeMs >>> 0
      this.baseRecvLocalMs = now
    }
    const relServerTimeMs = ((snap.serverTimeMs >>> 0) - (this.baseServerTimeMs >>> 0)) | 0

    // Save currently rendered coordinates (including sub-frame interp) before reconciliation
    const prevBase = this.prevPredictedOwn
    const curP = this.predictedOwn
    const subAlpha = clamp(this.simAccum / TICK_DT, 0, 1)
    const hadPrevBlend = prevBase.alive && curP.alive && !prevBase.ghost && !curP.ghost && Math.hypot(curP.x - prevBase.x, curP.y - prevBase.y, curP.z - prevBase.z) <= 60
    const prevX = (hadPrevBlend ? prevBase.x + (curP.x - prevBase.x) * subAlpha : curP.x) + this.visOff.x
    const prevY = (hadPrevBlend ? prevBase.y + (curP.y - prevBase.y) * subAlpha : curP.y) + this.visOff.y
    const prevZ = (hadPrevBlend ? prevBase.z + (curP.z - prevBase.z) * subAlpha : curP.z) + this.visOff.z
    const prevYaw = (hadPrevBlend ? prevBase.yaw + wrapAngle(curP.yaw - prevBase.yaw) * subAlpha : curP.yaw) + this.visOff.yaw
    const prevPitch = (hadPrevBlend ? prevBase.pitch + wrapAngle(curP.pitch - prevBase.pitch) * subAlpha : curP.pitch) + this.visOff.pitch
    const prevRoll = (hadPrevBlend ? prevBase.roll + wrapAngle(curP.roll - prevBase.roll) * subAlpha : curP.roll) + this.visOff.roll

    const hadSnapshot = this.hasSnapshot
    const wasAlive = this.predictedOwn.alive

    // Apply authoritative own state onto predictedOwn
    const o = snap.own
    const p = this.predictedOwn
    p.id = snap.ownPlayerId
    p.alive = o.alive
    p.ghost = o.ghost
    p.x = o.x
    p.y = o.y
    p.z = o.z
    p.vx = o.vx
    p.vy = o.vy
    p.yaw = o.yaw
    p.yawRate = o.yawRate
    p.pitch = o.pitch
    p.roll = o.roll
    p.stunt = o.stunt
    p.stuntDir = o.stuntDir
    p.loop = o.loop
    p.loopDir = o.loopDir
    p.boost = o.boost
    p.energy = o.energy
    p.speedNow = o.speedNow
    p.speedEase = o.speedEase
    p.climbV = o.climbV
    p.climbTilt = o.climbTilt
    p.climbCmd = o.climbCmd
    p.climbNow = o.climbNow
    p.riseNow = o.riseNow
    p.floorS = o.floorS
    p.flipping = o.flipping
    p.flipDir = o.flipDir
    p.diveHold = o.diveHold
    p.safeT = o.safeT
    p.truce = o.truce
    p.respawnT = o.respawnT
    p.hull = o.hull
    p.roundsLeft = o.roundsLeft
    p.gunLoad = o.gunLoad
    p.missilesLeft = o.missilesLeft
    p.missileLoad = o.missileLoad
    p.flareSets = o.flareSets
    p.flareLoad = o.flareLoad
    p.counterT = o.counterT
    p.lockTargetType = o.lockTargetType
    p.lockTargetId = o.lockTargetId
    p.lockT = o.lockT
    p.threatT = o.threatT
    p.threatFrom = o.threatFrom
    p.lastProcessedInputSeq = snap.lastProcessedInputSeq >>> 0

    const ownSnapPlayer = snap.players.find((pl) => pl.id === snap.ownPlayerId)
    if (ownSnapPlayer) {
      p.firing = ownSnapPlayer.firing
      p.kills = ownSnapPlayer.kills
      p.deaths = ownSnapPlayer.deaths
      p.botKills = ownSnapPlayer.botKills
    }

    // Drop acknowledged inputs and silently replay unacknowledged ones
    while (
      this.unackedInputs.length > 0 &&
      !isSeqNewer(this.unackedInputs[0].seq, snap.lastProcessedInputSeq)
    ) {
      this.unackedInputs.shift()
    }

    this.predTime = snap.tick * TICK_DT
    if (p.alive && !p.ghost) {
      for (const frame of this.unackedInputs) {
        stepOwnTick(p, frame, this.state.config, this.terrain, this.predTime)
        this.predTime += TICK_DT
      }
    }

    // Compute zero-discontinuity visual offset (or snap cleanly on spawn/respawn/teleport)
    const postCanBlend = hadPrevBlend && prevBase.alive && p.alive && !p.ghost && Math.hypot(p.x - prevBase.x, p.y - prevBase.y, p.z - prevBase.z) <= 60
    const afterX = postCanBlend ? prevBase.x + (p.x - prevBase.x) * subAlpha : p.x
    const afterY = postCanBlend ? prevBase.y + (p.y - prevBase.y) * subAlpha : p.y
    const afterZ = postCanBlend ? prevBase.z + (p.z - prevBase.z) * subAlpha : p.z
    const afterYaw = postCanBlend ? prevBase.yaw + wrapAngle(p.yaw - prevBase.yaw) * subAlpha : p.yaw
    const afterPitch = postCanBlend ? prevBase.pitch + wrapAngle(p.pitch - prevBase.pitch) * subAlpha : p.pitch
    const afterRoll = postCanBlend ? prevBase.roll + wrapAngle(p.roll - prevBase.roll) * subAlpha : p.roll
    const dx = prevX - afterX
    const dy = prevY - afterY
    const dz = prevZ - afterZ
    const distDelta = Math.hypot(dx, dy, dz)
    if (!hadSnapshot || !wasAlive || !p.alive || distDelta > 60) {
      copyPredictedPose(this.prevPredictedOwn, p)
      this.visOff = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
    } else {
      this.reconErrorSum += distDelta
      this.reconErrorCount++
      this.visOff = {
        x: dx,
        y: dy,
        z: dz,
        yaw: wrapAngle(prevYaw - afterYaw),
        pitch: wrapAngle(prevPitch - afterPitch),
        roll: wrapAngle(prevRoll - afterRoll),
      }
    }

    this.hasSnapshot = true
    this.latestSnap = snap
    this.snapshotRing.push({
      packet: snap,
      relServerTimeMs,
      recvLocalMs: now,
    })
    if (this.snapshotRing.length > SNAPSHOT_RING_CAP) {
      this.snapshotRing.shift()
    }

    // Sync live roster kills/deaths/botKills & matchState
    let rosterChanged = false
    const updatedRoster = this.state.roster.map((r) => {
      const sp = snap.players.find((pl) => pl.id === r.id)
      if (!sp) return r
      if (sp.kills !== r.kills || sp.deaths !== r.deaths || sp.botKills !== r.botKills || sp.ghost !== r.ghost) {
        rosterChanged = true
        return { ...r, kills: sp.kills, deaths: sp.deaths, botKills: sp.botKills, ghost: sp.ghost }
      }
      return r
    })

    const nextPhase: ClientPhase =
      snap.matchState === 1
        ? 'ended'
        : this.state.phase === 'ended' && snap.matchState === 0
          ? 'playing'
          : this.state.phase

    if (
      rosterChanged ||
      nextPhase !== this.state.phase ||
      snap.matchState !== this.state.matchState ||
      snap.winnerId !== this.state.winnerId ||
      snap.killGoal !== this.state.killGoal
    ) {
      this.emit({
        phase: nextPhase,
        matchState: snap.matchState,
        winnerId: snap.winnerId,
        killGoal: snap.killGoal,
        ...(rosterChanged ? { roster: updatedRoster } : {}),
      })
    }
  }

  private ingestReliableEvents(events: ReliableEvent[]): void {
    const sorted = events.slice().sort((a, b) => a.eventSeq - b.eventSeq)
    const feedAdditions: KillFeedItem[] = []
    const now = this.nowMs()

    const nameOf = (type: number, id: number): string => {
      if (type === 0) {
        const r = this.state.roster.find((x) => x.id === id)
        return r ? r.callsign : `PILOT-${id + 1}`
      }
      if (type === 1) return `ACE-${id + 1}`
      return 'TERRAIN'
    }

    for (const e of sorted) {
      if (e.eventSeq <= this.highestEventSeq) continue
      this.highestEventSeq = e.eventSeq

      const ownId = this.state.ownPlayerId
      const ownActor = e.actorType === 0 && e.actorId === ownId
      const ownTarget = e.targetType === 0 && e.targetId === ownId

      switch (e.type) {
        case EVT_SHOT: {
          const dist = Math.hypot(e.x - this.predictedOwn.x, e.y - this.predictedOwn.y, e.z - this.predictedOwn.z)
          if (!ownActor && dist < 420) {
            this.pendingEffects.push({ sound: 'gun', ownerType: e.actorType, ownerId: e.actorId, value: e.value })
          }
          break
        }
        case EVT_MISSILE:
          if (ownActor || ownTarget || Math.hypot(e.x - this.predictedOwn.x, e.y - this.predictedOwn.y) < 550) {
            this.pendingEffects.push({ sound: 'missile', ownerType: e.actorType, ownerId: e.actorId })
          }
          break
        case EVT_FLARE:
          if (ownActor || Math.hypot(e.x - this.predictedOwn.x, e.y - this.predictedOwn.y) < 500) {
            this.pendingEffects.push({ sound: 'flare', ownerType: e.actorType, ownerId: e.actorId })
          }
          break
        case EVT_HIT:
          if (ownActor || ownTarget) {
            this.pendingEffects.push({ sound: 'hit', hitWho: ownTarget ? 'own' : 'other', value: e.value })
          }
          break
        case EVT_EVADE:
          if (ownActor) {
            this.pendingEffects.push({ sound: 'evade' })
          }
          break
        case EVT_DECOY:
          if (ownActor || Math.hypot(e.x - this.predictedOwn.x, e.y - this.predictedOwn.y) < 500) {
            this.pendingEffects.push({ sound: 'decoy' })
          }
          break
        case EVT_BLAST: {
          const size = Math.max(4, e.value || 10)
          const wet = e.z <= 2
          this.pendingEffects.push({
            sound: 'explosion',
            blast: { x: e.x, y: e.y, z: e.z, size, wet },
          })
          break
        }
        case EVT_KILL: {
          const killer = nameOf(e.actorType, e.actorId)
          const victim = nameOf(e.targetType, e.targetId)
          const text = e.actorType === 2 ? `${victim} CRASHED` : `${killer} > ${victim}`
          feedAdditions.push({
            id: e.eventSeq,
            text,
            sub: e.targetType === 1 ? 'BOT DOWN' : e.actorType === 2 ? 'IMPACT' : 'AIR KILL',
            isHighlight: ownActor || ownTarget,
            ts: now,
          })
          break
        }
        case EVT_MATCH_END: {
          const winner = nameOf(0, e.actorId)
          feedAdditions.push({
            id: e.eventSeq,
            text: `${winner} WINS (${e.value} KILLS)`,
            sub: 'MATCH COMPLETE',
            isHighlight: true,
            ts: now,
          })
          this.pendingEffects.push({ sound: 'matchEnd' })
          break
        }
        case EVT_RESPAWN:
          if (ownActor) {
            this.pendingEffects.push({ sound: 'respawn' })
          }
          break
        case EVT_JOIN:
        case EVT_LEAVE:
          break
      }
    }

    if (this.persistSession && this.state.roomId && this.sessionToken) {
      writeStoredSession({
        roomId: this.state.roomId,
        token: this.sessionToken,
        callsign: this.state.callsign,
        lastEventSeq: this.highestEventSeq,
      })
    }

    if (feedAdditions.length > 0) {
      const merged = [...feedAdditions.reverse(), ...this.state.killFeed].slice(0, 6)
      this.emit({ killFeed: merged })
    }
  }

  private sendInputWithRedundancy(): void {
    if (this.transport.readyState !== 'open' || this.unackedInputs.length === 0) return

    const now = this.nowMs()
    const elapsedSec = Math.max(0, (now - this.inputBucketLastMs) / 1000)
    this.inputBucketLastMs = now
    this.inputBucketTokens = Math.min(INPUT_RATE_BURST, this.inputBucketTokens + elapsedSec * INPUT_RATE_PER_SEC)
    if (this.inputBucketTokens < 1) return
    this.inputBucketTokens -= 1

    const maxFrames = 1 + INPUT_REDUNDANCY
    const start = Math.max(0, this.unackedInputs.length - maxFrames)
    const slice = this.unackedInputs.slice(start)
    // Newest first is fine since server sorts by seq; order newest-to-oldest explicitly
    const ordered = slice.slice().reverse()
    this.transport.sendBinary(encodeInputPacket(ordered))
  }

  private resetPredictionAndInterp(cfg: WorldConfig, ownId: number): void {
    this.terrain = getTerrain(cfg.seed, cfg.land)
    this.predictedOwn = createPlayerState(
      ownId,
      this.state.callsign,
      cfg,
      this.terrain.spawnX,
      this.terrain.spawnY,
      cfg.altitude,
      0.9,
      0,
    )
    copyPredictedPose(this.prevPredictedOwn, this.predictedOwn)
    this.predTime = 0
    this.simAccum = 0
    this.ownShotClock = 0
    this.ownGunDue = 0
    for (const sh of this.ownShots) sh.on = false
    this.nextInputSeq = 0
    this.latchedOneShots = 0
    this.unackedInputs = []
    this.inputBucketTokens = INPUT_RATE_BURST
    this.inputBucketLastMs = this.nowMs()
    this.hasSnapshot = false
    this.latestSnap = null
    this.snapshotRing = []
    this.hasBaseServerTime = false
    this.baseServerTimeMs = 0
    this.hasRenderServerMs = false
    this.renderServerMs = 0
    this.visOff = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
  }

  private resetRoomState(): void {
    this.sessionToken = ''
    this.highestEventSeq = 0
    this.hasSnapshot = false
    this.latestSnap = null
    this.snapshotRing = []
    this.unackedInputs = []
    this.pendingEffects = []
  }

  private ownRand(): number {
    let x = this.ownShotSeed | 0
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.ownShotSeed = x >>> 0
    return this.ownShotSeed / 4294967296
  }

  /**
   * The cannon of the own jet, predicted: the same rate, gun positions, toe-in and speed the Host uses,
   * from the predicted pose. Cosmetic only (the Host decides what is hit), but it is what puts the rounds,
   * the muzzle flash and the gun sound at the guns of the jet that is on screen, when the trigger is pulled.
   */
  private emitOwnCannon(buttons: number): void {
    const cfg = this.state.config
    const p = this.predictedOwn
    const roundsMax = Math.round(clamp(cfg.ammo, 0, 9999))
    const canFire =
      (buttons & BTN_FIRE) !== 0 &&
      cfg.weapons &&
      this.state.matchState === 0 &&
      p.gunLoad <= 0 &&
      (roundsMax === 0 || p.roundsLeft > 0)
    if (!canFire) {
      this.ownGunDue = 0
      return
    }
    this.ownGunDue -= TICK_DT
    const sc = clamp(cfg.jetScale || 1, 0.4, 2)
    let guard = 0
    while (this.ownGunDue <= 0 && guard++ < 4) {
      this.ownGunDue += 1 / SHOT_RATE
      const side = this.ownGunSide
      this.ownGunSide = -side
      const mt = mountPointInto(p, cfg.jetScale, side * GUN_A, GUN_B, GUN_H, this.ownMount)
      const toe = (-side * GUN_A * sc * SHOT_SPEED) / GUN_MEET
      const s = this.ownShots[this.ownShotHead]
      this.ownShotHead = (this.ownShotHead + 1) % this.ownShots.length
      s.on = true
      s.x = mt.x
      s.y = mt.y
      s.z = mt.z
      s.vx = mt.fx * SHOT_SPEED + mt.rx * toe + p.vx + (this.ownRand() - 0.5) * 12.8
      s.vy = mt.fy * SHOT_SPEED + mt.ry * toe + p.vy + (this.ownRand() - 0.5) * 12.8
      s.vz = mt.fz * SHOT_SPEED + mt.rz * toe + p.riseNow + (this.ownRand() - 0.5) * 12.8
      s.t0 = this.ownShotClock
      if (side > 0) p.muzzleR = 1
      else p.muzzleL = 1
      this.pendingEffects.push({ sound: 'gun', ownerType: 0, ownerId: p.id })
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat()
    // Immediate 5-ping connect burst to warm Median-8 RTT filter cleanly
    for (let i = 0; i < PING_CONNECT_BURST; i++) {
      this.sendPing()
    }
    this.pingTimer = setInterval(() => {
      this.sendPing()
    }, PING_INTERVAL_MS)
    this.deadLinkTimer = setInterval(() => {
      if (this.transport.readyState === 'open' && this.nowMs() - this.lastRecvMs > LINK_DEAD_MS) {
        this.transport.close(4999, 'Link dead (6s silence)')
        this.handleTransportClose(1006, 'Link dead (6s silence)')
      }
    }, 1000)
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
    if (this.deadLinkTimer !== null) {
      clearInterval(this.deadLinkTimer)
      this.deadLinkTimer = null
    }
  }

  private sendPing(): void {
    if (this.transport.readyState !== 'open') return
    this.pingSeq = (this.pingSeq + 1) >>> 0
    this.transport.sendBinary(encodePing(this.pingSeq, this.nowMs()))
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }
}
