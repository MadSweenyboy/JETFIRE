// Pure TypeScript types for deterministic simulation, snapshots, events, and room JSON control.
// Erasable TypeScript only (no enums).

export interface WorldConfig {
  seed: number
  land: number
  speed: number
  boost: number
  agility: number
  altitude: number
  ceiling: number
  clearance: number
  bank: number
  jetScale: number
  weapons: boolean
  ammo: number
  missiles: number
  reload: number
  flares: boolean
  flareCooldown: number
  foeFire: boolean
  foeFlares: boolean
  foeFlareCount: number
  foeFlareCooldown: number
  crash: boolean
  invertY: boolean
  killGoal: number
}

export interface InputFrame {
  seq: number // uint32
  turn: number // [-1, 1]
  climb: number // [-1, 1]
  thrust: number // [0, 1]
  buttons: number // bitmask (uint16)
  clientTimeMs: number // uint32
}

export interface EntityPoseSample {
  tick: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
}

export interface PlayerState {
  id: number // slot index 0..MAX_PLAYERS-1
  callsign: string
  connected: boolean
  ghost: boolean // disconnected inside grace window
  graceRemainingMs: number
  joinedTick: number

  // Flight state (matches scene.ts P1 state)
  alive: boolean
  away: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  yaw: number
  yawRate: number
  pitch: number
  roll: number
  stunt: number // -1 idle, 0..1 rolling
  stuntDir: number // -1 | 1
  stuntDelay: number
  loop: number // -1 idle, 0..1 looping
  loopDir: number // -1 | 1
  loopDelay: number

  boost: number
  energy: number
  speedNow: number
  speedEase: number
  climbV: number
  climbTilt: number
  climbCmd: number
  climbNow: number
  riseNow: number
  floorS: number
  flipping: boolean
  flipDir: number
  diveHold: number
  safeT: number
  respawnT: number
  truce: number
  introT: number
  burn: number

  // Combat & ammo
  hull: number
  hullT: number
  firing: boolean
  roundsLeft: number
  gunLoad: number
  gunDue: number
  gunSide: number
  muzzleL: number
  muzzleR: number
  missilesLeft: number
  missileLoad: number
  missileWait: number
  missileSide: number

  // Flares & counter-attack
  flareSets: number
  flareLoad: number
  flareDue: number
  flareGap: number
  flareWave: number
  flareSide: number
  counterT: number
  counterTargetType: number // -1 none, 0 player, 1 bot
  counterTargetId: number
  volley: number
  volleyDue: number
  volleyTargetType: number
  volleyTargetId: number

  // Lock state
  lockTargetType: number // -1 none, 0 player, 1 bot
  lockTargetId: number
  lockT: number
  threatT: number
  threatFrom: number

  // Stats
  kills: number // human kills only (counts toward killGoal)
  deaths: number
  botKills: number

  // Net tracking (server/room)
  lastProcessedInputSeq: number
  rttMs: number
  history: EntityPoseSample[]
}

export interface BotState {
  id: number // 0..BOTS-1
  state: number // 0 flying, 1 falling, 2 respawning
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  yawRate: number
  pitch: number
  roll: number
  hp: number
  t: number
  wob: number
  atk: boolean
  atkT: number
  burst: number
  due: number
  cool: number
  flares: number
  flareCd: number
  history: EntityPoseSample[]
}

export interface MissileState {
  id: number // slot 0..MAX_MISSILES-1
  on: boolean
  lit: boolean
  lost: boolean
  sure: boolean
  t: number
  lostT: number
  x: number
  y: number
  z: number
  fx: number
  fy: number
  fz: number
  s: number
  drop: number
  puff: number
  ownerType: number // 0 player, 1 bot
  ownerId: number
  targetType: number // -1 none, 0 player, 1 bot
  targetId: number
  flareId: number
}

export interface ShotState {
  active: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  ownerType: number // 0 player, 1 bot
  ownerId: number
  hitApplied: boolean
}

export interface FlareState {
  id: number
  on: boolean
  t: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  seed: number
  ownerType: number // 0 player, 1 bot
  ownerId: number
}

export interface ReliableEvent {
  eventSeq: number // uint32 strictly increasing per room
  tick: number // uint32
  type: number // EVT_*
  actorType: number // 0 player, 1 bot, 2 system
  actorId: number
  targetType: number // 0 player, 1 bot, 2 none
  targetId: number
  value: number // generic uint16 / encoded payload (damage, reason, winnerId)
  x: number
  y: number
  z: number
}

export interface WorldState {
  tick: number
  time: number
  prngState: number // uint32 seeded PRNG (mulberry32 state)
  config: WorldConfig
  matchState: number // 0 active, 1 ended
  winnerId: number // 255 = none, else player slot id
  nextEventSeq: number
  shotHead: number
  flareSeq: number
  foeMissileWait: number
  players: PlayerState[]
  bots: BotState[]
  missiles: MissileState[]
  shots: ShotState[]
  flares: FlareState[]
  pendingEvents: ReliableEvent[]
  evalTicks: Float64Array
}

// ── Binary Snapshot Views (wire-decoded)

export interface SnapshotOwn {
  id: number
  alive: boolean
  ghost: boolean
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
  loop: number
  loopDir: number
  boost: number
  energy: number
  speedNow: number
  speedEase: number
  climbV: number
  climbTilt: number
  climbCmd: number
  climbNow: number
  riseNow: number
  floorS: number
  flipping: boolean
  flipDir: number
  diveHold: number
  safeT: number
  truce: number
  respawnT: number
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
}

export interface SnapshotPlayer {
  id: number
  alive: boolean
  ghost: boolean
  boosting: boolean
  firing: boolean
  muzzleL: boolean
  muzzleR: boolean
  truce: boolean
  stuntDir: number
  loopDir: number
  stunt: number // -1 or 0..1
  loop: number // -1 or 0..1
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  speed: number
  hull: number
  kills: number
  deaths: number
  botKills: number
}

export interface SnapshotBot {
  id: number
  state: number // 0 flying, 1 falling, 2 gone
  atk: boolean
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  speed: number
  hp: number
  flares: number
}

export interface SnapshotMissile {
  id: number
  ownerType: number
  ownerId: number
  lit: boolean
  lost: boolean
  sure: boolean
  targetType: number
  targetId: number
  x: number
  y: number
  z: number
  fx: number
  fy: number
  fz: number
  speed: number
}

export interface SnapshotFlare {
  id: number
  ownerType: number
  ownerId: number
  t: number
  x: number
  y: number
  z: number
}

export interface SnapshotShot {
  ownerType: number
  ownerId: number
  age: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

export interface SnapshotPacket {
  tick: number
  serverTimeMs: number
  matchState: number
  winnerId: number
  killGoal: number
  ownPlayerId: number
  lastProcessedInputSeq: number
  eventSeq: number
  own: SnapshotOwn
  players: SnapshotPlayer[]
  bots: SnapshotBot[]
  missiles: SnapshotMissile[]
  flares: SnapshotFlare[]
  shots: SnapshotShot[]
}

// ── JSON Control Plane Types

export interface PublicRoomSummary {
  roomId: string
  hostCallsign: string
  playerCount: number
  maxPlayers: number
  killGoal: number
  matchState: number
  createdAtMs: number
}

export interface RosterEntry {
  id: number
  callsign: string
  connected: boolean
  ghost: boolean
  kills: number
  deaths: number
  botKills: number
  isHost: boolean
}

export interface ClientHelloMsg {
  type: 'hello'
  protocolVersion: number
  callsign?: string
  roomId?: string
  token?: string
  lastEventSeq?: number
}

export interface ClientCreateRoomMsg {
  type: 'createRoom'
  callsign: string
  isPublic?: boolean
  killGoal?: number
  config?: Partial<WorldConfig>
}

export interface ClientJoinRoomMsg {
  type: 'joinRoom'
  roomId: string
  callsign: string
  token?: string
  lastEventSeq?: number
}

export interface ClientRematchMsg {
  type: 'rematch'
}

export interface ClientLeaveMsg {
  type: 'leave'
}

export interface ClientListRoomsMsg {
  type: 'listRooms'
}

export type ClientControlMsg =
  | ClientHelloMsg
  | ClientCreateRoomMsg
  | ClientJoinRoomMsg
  | ClientRematchMsg
  | ClientLeaveMsg
  | ClientListRoomsMsg

export interface ServerWelcomeMsg {
  type: 'welcome'
  protocolVersion: number
  rooms: PublicRoomSummary[]
}

export interface ServerRoomsMsg {
  type: 'rooms'
  rooms: PublicRoomSummary[]
}

export interface ServerFullStateMsg {
  type: 'fullState'
  roomId: string
  token: string
  playerId: number
  hostId: number
  isReconnect: boolean
  config: WorldConfig
  roster: RosterEntry[]
  missedEvents: ReliableEvent[]
  snapshot?: string // base64 optional or next tick snapshot delivers state; roster + config + missedEvents included
  serverTick: number
  eventSeq: number
}

export interface ServerRosterMsg {
  type: 'roster'
  roomId: string
  hostId: number
  roster: RosterEntry[]
}

export interface ServerErrorMsg {
  type: 'error'
  code: string
  message: string
}

export type ServerControlMsg =
  | ServerWelcomeMsg
  | ServerRoomsMsg
  | ServerFullStateMsg
  | ServerRosterMsg
  | ServerErrorMsg
