// Single source of truth for all protocol, rate, limit, and simulation constants.
// Pure erasable TypeScript — zero Node/DOM imports.

export const PROTOCOL_VERSION = 1

export const TICK_RATE = 30
export const TICK_DT = 1 / TICK_RATE
export const SUBSTEPS = 2
export const SUBSTEP_DT = TICK_DT / SUBSTEPS

export const MAX_PLAYERS = 8
export const BOTS = 0
export const INTERP_DELAY_MS = 67
export const MAX_ROOMS = 8
export const MAX_CONN_PER_IP = 4
export const RECONNECT_GRACE_MS = 15000
export const INPUT_QUEUE = 8
export const JITTER_BUFFER_TICKS = 2
export const EVENT_LOG_SIZE = 256
export const LAG_COMP_MAX_MS = 250
export const HISTORY_TICKS = 12 // 400 ms ring >= LAG_COMP_MAX_MS (250 ms)

// Derived from scene.ts caps (MISSILE_N=6 scaled to 8 human players)
// Bounded strictly at 16 so worst-case 8-player binary snapshot stays < 1200 B (1056 B).
export const MAX_MISSILES = 16
export const MAX_SHOTS = 128
export const MAX_FLARES_PER_OWNER = 40
export const SNAPSHOT_MAX_FLARES = 16
export const SNAPSHOT_MAX_SHOTS = 16
export const SNAPSHOT_RING_CAP = 30
export const MAX_EXTRAPOLATION_MS = 100

// Packet & Lobby Rate Limits
export const INPUT_RATE_PER_SEC = 45
export const INPUT_RATE_BURST = 90
export const INPUT_REDUNDANCY = 2 // newest frame + up to 2 prior unacked
export const LOBBY_RATE_PER_SEC = 10
export const MAX_WS_PAYLOAD_BYTES = 1024
export const HELLO_TIMEOUT_MS = 5000
export const DECODE_ERROR_LIMIT = 5
export const DECODE_ERROR_WINDOW_MS = 10000
export const BACKPRESSURE_SKIP_BYTES = 16 * 1024
export const BACKPRESSURE_CLOSE_BYTES = 256 * 1024
export const EMPTY_ROOM_EXPIRE_MS = 30000

// Heartbeat & Reconnect Backoff
export const PING_INTERVAL_MS = 2000
export const PING_CONNECT_BURST = 5
export const LINK_DEAD_MS = 6000
export const BACKOFF_BASE_MS = 500
export const BACKOFF_CAP_MS = 8000

// Binary Wire Opcodes
export const OP_INPUT = 1
export const OP_PING = 2
export const OP_PONG = 3
export const OP_SNAPSHOT = 4
export const OP_EVENT = 5

// Reliable Event Types
export const EVT_SHOT = 1
export const EVT_MISSILE = 2
export const EVT_FLARE = 3
export const EVT_HIT = 4
export const EVT_KILL = 5
export const EVT_EVADE = 6
export const EVT_DECOY = 7
export const EVT_BLAST = 8
export const EVT_RESPAWN = 9
export const EVT_MATCH_END = 10
export const EVT_LEAVE = 11
export const EVT_JOIN = 12

// WebSocket Close Codes
export const CLOSE_CODES = {
  BAD_VERSION: 4000,
  BAD_ROOM: 4001,
  BAD_TOKEN: 4002,
  REPLACED: 4003,
  BACKPRESSURE: 4004,
  ROOM_FULL: 4005,
  RESTARTING: 4006,
  MALFORMED: 4007,
  RATE_ABUSE: 4008,
} as const

export const NON_RETRYABLE_CLOSE_CODES: ReadonlySet<number> = new Set([
  CLOSE_CODES.BAD_VERSION,
  CLOSE_CODES.BAD_ROOM,
  CLOSE_CODES.BAD_TOKEN,
  CLOSE_CODES.REPLACED,
  CLOSE_CODES.ROOM_FULL,
  CLOSE_CODES.MALFORMED,
  CLOSE_CODES.RATE_ABUSE,
])

// Input Bitmask Flags (uint16)
export const BTN_FIRE = 1 << 0
export const BTN_BOOST = 1 << 1
export const BTN_MISSILE = 1 << 2
export const BTN_FLARE = 1 << 3
export const BTN_ROLL = 1 << 4
export const BTN_LOOP_BACK = 1 << 5
export const BTN_LOOP_FWD = 1 << 6
export const BTN_COMMIT = 1 << 7
export const BTN_FLOWN = 1 << 8
export const BTN_ALL_MASK =
  BTN_FIRE |
  BTN_BOOST |
  BTN_MISSILE |
  BTN_FLARE |
  BTN_ROLL |
  BTN_LOOP_BACK |
  BTN_LOOP_FWD |
  BTN_COMMIT |
  BTN_FLOWN

// World & Flight Physics Constants (matched verbatim to src/lib/eject/scene.ts)
export const WORLD_N = 2048
export const WORLD_NM = WORLD_N - 1
export const WORLD_NSHIFT = 11

export const STEEP = 1.4
export const DIVE = 0.62
export const LOOP_T = 3.6
export const ROLL_T = 0.85

export const SHOT_SPEED = 620
export const SHOT_LIFE = 0.95
export const SHOT_RATE = 18
export const GUN_A = 9
export const GUN_B = 2
export const GUN_H = -1.8
export const GUN_MEET = 520
export const RAIL_A = 13.5

export const MISSILE_DROP = 0.34
export const MISSILE_RAMP = 0.5
export const MISSILE_BURN = 1.9
export const MISSILE_PUSH = 430
export const MISSILE_TOP = 400
export const MISSILE_TURN = 3.4

export const FOE_HP = 5
export const HULL = 6
export const FOE_SHOT = 380
export const FOE_MISSILE_HIT = 4
export const FOE_REACH = 430
export const PARRY = 0.6
export const COUNTER_OPEN = 0.6
export const VOLLEY = 3
export const VOLLEY_GAP = 0.12

export const FLARE_SETS = 2
export const FLARE_SET_N = 15
export const FLARE_GAP = 0.062
export const FLARE_BURN = 1.1
export const FLARE_LIFE = 3.2
export const FLARE_LURE = 250

export const LOCK_RANGE = 950
export const LOCK_TIME = 0.8

export const DEFAULT_WORLD_CONFIG = {
  seed: 7,
  land: 0.33,
  speed: 92,
  boost: 1.8,
  agility: 1.25,
  altitude: 110,
  ceiling: 1500,
  clearance: 7,
  bank: 52,
  jetScale: 0.6,
  weapons: true,
  ammo: 300,
  missiles: 6,
  reload: 5,
  flares: true,
  flareCooldown: 12,
  foeFire: true,
  foeFlares: true,
  foeFlareCount: 8,
  foeFlareCooldown: 5,
  crash: true,
  invertY: false,
  killGoal: 15,
} as const
