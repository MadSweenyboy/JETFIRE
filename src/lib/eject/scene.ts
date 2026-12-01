// @ts-nocheck
// Sprite-stack fighter scene — a small software renderer.
//
// Everything is drawn into one low-resolution pixel buffer, the way the technique works:
//   · the jet is a stack of horizontal slices drawn 1 px apart, turned to any angle
//   · the islands and the clouds are stacks too (a height per ground pixel)
// The buffer is then shown scaled up with hard pixels.
//
// Two views share one camera: the overhead sprite-stack view, and a chase view from behind
// the jet. The camera slides between them, so the switch is a single continuous move.

import {
  JET_W, JET_L, JET_H, JET_PALETTE, decodeJet,
  JET_PIVOT_K, JET_PIVOT_Y, JET_ENGINE_A, JET_ENGINE_Y, JET_ENGINE_R, JET_NOZZLE_K,
  JET_WINGTIP_A, JET_WINGTIP_K, JET_WINGTIP_Y,
} from '../jet-model.ts'
import {
  BW_W, BW_L, BW_H, BATWING_PALETTE, decodeBatwing,
  BW_PIVOT_K, BW_PIVOT_Y, BW_ENGINE_A, BW_ENGINE_Y, BW_ENGINE_R, BW_NOZZLE_K,
  BW_WINGTIP_A, BW_WINGTIP_K, BW_WINGTIP_Y,
} from '../batwing-model.ts'
import {
  XJ_W, XJ_L, XJ_H, XJET_PALETTE, decodeXJet,
  XJ_PIVOT_K, XJ_PIVOT_Y, XJ_ENGINE_A, XJ_ENGINE_Y, XJ_ENGINE_R, XJ_NOZZLE_K,
  XJ_WINGTIP_A, XJ_WINGTIP_K, XJ_WINGTIP_Y,
} from '../xjet-model.ts'
import {
  SAM_W, SAM_L, SAM_H, SAM_PIVOT, SAM_PALETTE, decodeSamLauncher,
} from '../sam-launcher-model.ts'
import {
  HELI_W, HELI_L, HELI_H, HELI_PIVOT,
  HELI_ROTOR_W, HELI_ROTOR_L, HELI_ROTOR_H, HELI_ROTOR_PIVOT,
  HELI_TR_W, HELI_TR_L, HELI_TR_H, HELI_TR_PIVOT,
  HELI_MAST_LOCAL, HELI_TAIL_LOCAL, HELI_PALETTE,
  decodeHelicopter, decodeHeliMainRotor, decodeHeliTailRotor,
} from '../helicopter-model.ts'
import {
  XW_W, XW_L, XW_H, XWING_PALETTE, decodeXWing,
  XW_PIVOT_K, XW_PIVOT_Y, XW_ENGINE_A, XW_ENGINE_LO_Y, XW_ENGINE_HI_Y, XW_ENGINE_R, XW_NOZZLE_K,
  XW_WINGTIP_A, XW_WINGTIP_K, XW_WINGTIP_Y,
  XW_CANNON_A, XW_CANNON_B, XW_CANNON_LO_H, XW_CANNON_HI_H,
  TIE_W, TIE_L, TIE_H, TIE_PALETTE, decodeTieFighter,
  TIE_PIVOT_K, TIE_PIVOT_Y, TIE_WINGTIP_A, TIE_WINGTIP_K, TIE_WINGTIP_Y,
} from '../starwars-models.ts'
import {
  NH_W, NH_L, NH_H, NIGHTHAWK_PALETTE, decodeNighthawk,
  NH_PIVOT_K, NH_PIVOT_Y, NH_ENGINE_A, NH_ENGINE_Y, NH_ENGINE_R, NH_NOZZLE_K,
  NH_WINGTIP_A, NH_WINGTIP_K, NH_WINGTIP_Y,
} from '../nighthawk-model.ts'
import {
  MG_W, MG_L, MG_H, MEGATRON_PALETTE, decodeMegatron,
  MG_PIVOT_K, MG_PIVOT_Y, MG_ENGINE_A, MG_ENGINE_Y, MG_ENGINE_R, MG_NOZZLE_K,
  MG_WINGTIP_A, MG_WINGTIP_K, MG_WINGTIP_Y,
} from '../megatron-model.ts'
import { decodeAF1 } from '../af1-model.ts'
import { PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT, PILOT_SILL, PILOT_RISER, PILOT_SEAT_BASE, decodePilot } from '../pilot-model.ts'
import { createVoxelPainter, shellOf } from '../voxel-sprite.ts'
import { createPost } from '../post.ts'
import { buildCockpit, drawCockpit } from '../cockpit.ts'
import { CLOUD_ALT_CITY, CITY_MAT_TOP, CITY_MAT_SIDE, generateCityWorld } from '../city-world.ts'
import { createWeatherFX, type WeatherMode } from '../weather-fx.ts'
import {
  GZ_W, GZ_L, GZ_H, GZ_PIVOT,
  GZ_TAIL_W, GZ_TAIL_L, GZ_TAIL_H, GZ_TAIL_PIVOT,
  GZ_ARM_W, GZ_ARM_L, GZ_ARM_H, GZ_ARM_PIVOT,
  GZ_HEAD_W, GZ_HEAD_L, GZ_HEAD_H, GZ_HEAD_PIVOT,
  GZ_JAW_W, GZ_JAW_L, GZ_JAW_H, GZ_JAW_PIVOT,
  GZ_TAIL_ATTACH, GZ_ARM_L_ATTACH, GZ_ARM_R_ATTACH, GZ_HEAD_ATTACH, GZ_JAW_IN_HEAD, GZ_MOUTH_IN_HEAD,
  GZ_BASE_HEIGHT_VOX, GODZILLA_PALETTE,
  decodeGodzillaTorso, decodeGodzillaTail, decodeGodzillaArm, decodeGodzillaHeadUpper, decodeGodzillaJawLower,
} from '../godzilla-model.ts'
import {
  KK_W, KK_L, KK_H, KK_PIVOT,
  KK_HEAD_W, KK_HEAD_L, KK_HEAD_H, KK_HEAD_PIVOT,
  KK_ARM_W, KK_ARM_L, KK_ARM_H, KK_ARM_PIVOT,
  KK_HEAD_ATTACH, KK_ARM_L_ATTACH, KK_ARM_R_ATTACH,
  KK_BASE_HEIGHT_VOX, KINGKONG_PALETTE,
  decodeKingKongTorso, decodeKingKongHead, decodeKingKongArm,
} from '../kingkong-model.ts'

export type SoloWorldId = 'default' | 'city'

export type JetModelId =
  | 'f22'
  | 'sr71'
  | 'xjet'
  | 'batwing'
  | 'nighthawk'
  | 'starscream'
  | 'megatron'
  | 'tie'
  | 'xwing'


 













































































export const DEFAULT_PARAMS = {
  speed: 92,
  boost: 1.8,
  agility: 1.25,
  altitude: 64,
  ceiling: 300,
  clearance: 7,
  bank: 52,
  spread: 1,
  jetScale: 1,
  cameraFollow: 0.6,
  view: 'top',
  chaseDistance: 2.6,
  chaseAngle: 12,
  chaseSize: 0.19,
  transition: 1.4,
  timeOfDay: 'day',
  clouds: 0.45,
  land: 0.33,
  seed: 7,
  afterburner: 0.8,
  flameStyle: 'pixel',
  trails: true,
  wingmen: 0,
  shadow: true,
  followPointer: true,
  invertY: false,
  p2InvertY: false,
  crash: true,
  ejectZoom: 0.8,
  bloom: 0.5,
  vivid: 0.25,
  vignette: 0.3,
  grain: 0,
  flash: 1,
  shake: 2,
  wake: 1,
  weapons: true,
  enemies: 4,
  foeFire: true,
  cloudCut: true,
  slowMo: 1.3,
  ammo: 300,
  missiles: 6,
  reload: 5,
  sam: true,
  samInterval: 6,
  samMax: 2,
  samSpeed: 360,
  samScale: 0.6,
  flares: true,
  flareCooldown: 7,
  foeFlares: true,
  foeFlareCount: 4,
  foeFlareCooldown: 6,
  stunts: true,
  intro: false,
  bodyColor: '#343842',
  accentColor: '#4e5563',
  canopyColor: '#16448c',
  pilotName: '',
  score: true,
  rooster: false,
  roosterBodyColor: '#3a6b3a',
  roosterAccentColor: '#ffd27a',
  roosterCanopyColor: '#8dffb0',
  roosterRespawnCooldown: 8,
  af1BodyColor: '#e2e7f0',
  af1AccentColor: '#285ab4',
  af1BellyColor: '#929aa8',
  af1JetScale: 1.5,
  af1PixelSize: 0,
  af1Speed: 92,
  af1Health: 25,
  af1FlightTime: 5,
  starscreamHealth: 15,
  starscreamSpeed: 92,
  starscreamBoost: 1.1,
  starscreamGunDamage: 1.3,
  starscreamMissileDamage: 1.4,
  starscreamAggression: 2,
  mpKillGoal: 15,
  onlineKillGoal: 15,
  p2BodyColor: '#3a6b48',
  p2AccentColor: '#22c55e',
  p2CanopyColor: '#8dffb0',
  cloudHeight: 130,
  weather: 'calm',
  godzillaSize: 1.4,
  godzillaBreathDamage: 5,
  godzillaHealth: 1000,
}

// ───────────────────────────────────────────────────────────── constants
const N = 2048 // world size (wraps)
const NM = N - 1
const NSHIFT = 11
const HMAX = 40 // tallest terrain stack, trees included

const NC = 1024 // cloud map size (wraps)
const NCM = NC - 1
const NCSHIFT = 10
const CK = 8 // cloud stack height
const CLOUD_ALT = 40

const PIV_K = JET_PIVOT_K // pivot along the fuselage
const PIV_Y = JET_PIVOT_Y // pivot slice (wing level)
const ENGINE_A = JET_ENGINE_A // engines, px off the centre line
const ENGINE_Y = JET_ENGINE_Y // engine centre height
const ENGINE_R = JET_ENGINE_R
const NOZZLE_K = JET_NOZZLE_K
const WINGTIP_A = JET_WINGTIP_A
const WINGTIP_K = JET_WINGTIP_K
const WINGTIP_Y = JET_WINGTIP_Y
const BW_PIV_K = BW_PIVOT_K
const BW_PIV_Y = BW_PIVOT_Y
const XW_PIV_K = XW_PIVOT_K
const XW_PIV_Y = XW_PIVOT_Y
const TIE_PIV_K = TIE_PIVOT_K
const TIE_PIV_Y = TIE_PIVOT_Y
const XJ_PIV_K = XJ_PIVOT_K
const XJ_PIV_Y = XJ_PIVOT_Y
const NH_PIV_K = NH_PIVOT_K
const NH_PIV_Y = NH_PIVOT_Y
const MG_PIV_K = MG_PIVOT_K
const MG_PIV_Y = MG_PIVOT_Y

const TRAIL_N = 160
const SMOKE_N = 760 // puffs of smoke kept alive at once (a flare set fills the sky)
const SMOKE_F = 10 // numbers kept per puff
const DEBRIS_N = 56 // bits of wreckage (and sparks) in the air at once
const DEBRIS_F = 8 // numbers kept per bit: x y z, speed x y z, when it was thrown, what it is
const SHOT_N = 128 // cannon rounds in the air at once
const SHOT_F = 8 // numbers kept per round: x y z, speed x y z, when it was fired, whose it is (0 the player's, 1 the enemy's)
const SHOT_SPEED = 620 // how fast a round leaves the jet, px per second
const SHOT_LIFE = 0.95 // seconds it flies
const SHOT_RATE = 18 // rounds a second, from the two guns in turn
const GUN_A = 9 // where the guns are slung: this far out along each wing, in jet pixels
const GUN_B = 2 // … this far ahead of the jet's middle
const GUN_H = -1.8 // … and this far under the wing
const GUN_MEET = 520 // the two streams are set to cross this far ahead, px
const RAIL_A = 13.5 // the missiles hang further out, near the wingtips
const CASE_N = 48 // spent cartridge cases in the air at once
const CASE_F = 7 // numbers kept per case: x y z, speed x y z, when it was thrown out
const CASE_LIFE = 1.5 // seconds one is followed for as it falls
const MISSILE_N = 6 // missiles in the air at once
const MISSILE_DROP = 0.34 // seconds a missile falls clear of the wing before its motor lights
const MISSILE_RAMP = 0.5 // … and the motor then takes to reach full thrust
const MISSILE_BURN = 1.9 // … and burns for
const MISSILE_PUSH = 430 // full thrust, px per second per second
const MISSILE_TOP = 400 // the fastest it flies, px per second faster than the jet's cruise
const MISSILE_TURN = 3.4 // how sharply one that has a target can turn after it, rad per second
const FOE_MAX = 5 // enemy jets at once
const SW_FOE_MAX = 48 // cap for endless TIE Fighter wave escalation
const FOE_HP = 5 // cannon rounds one takes
const HULL = 6 // cannon rounds the player's jet takes
const FOE_SHOT = 380 // how fast an enemy's round flies, px per second: slower than the player's, so it can be seen coming
const FOE_MISSILE_HIT = 4 // what one of the enemy's missiles takes off the player's hull
const ROOSTER_HULL = 8 // fallback cannon rounds Rooster takes (cannot replenish)
const ROOSTER_AGGRO = 2 // base aggressiveness
const ROOSTER_GUN_DAMAGE = 1.3 // base gun damage
const ROOSTER_MISSILE_DAMAGE = FOE_MISSILE_HIT * 1.4 // base missile damage
const ROOSTER_TIERS = [
  { streak: 10, duration: 15, speed: 93, boost: 1.1, gunDamage: 1.3, missileDamage: 1.4, health: 8, aggression: 2 },
  { streak: 20, duration: 20, speed: 95, boost: 1.2, gunDamage: 1.5, missileDamage: 1.6, health: 8, aggression: 3 },
  { streak: 24, duration: 30, speed: 95, boost: 1.2, gunDamage: 1.5, missileDamage: 1.6, health: 10, aggression: 3 },
] as const
const STARSCREAM_TIERS = [
  { streak: 6, speed: 92, boost: 1.1, gunDamage: 1.3, missileDamage: 1.4, aggression: 2, health: 15 },
  { streak: 12, speed: 95, boost: 1.1, gunDamage: 1.3, missileDamage: 1.5, aggression: 3, health: 18 },
  { streak: 18, speed: 96, boost: 1.2, gunDamage: 1.4, missileDamage: 1.8, aggression: 4, health: 20 },
] as const
const NIGHTHAWK_TIERS = [
  { streak: 30, duration: 60, speed: 95, boost: 1.2, gunDamage: 1.5, missileDamage: 1.6, health: 15, aggression: 3 },
] as const
const MEGATRON_TIERS = [
  { streak: 25, speed: 100, boost: 1.5, gunDamage: 1.8, missileDamage: 2.0, health: 20, aggression: 4 },
  { streak: 30, speed: 100, boost: 1.5, gunDamage: 2.0, missileDamage: 3.0, health: 50, aggression: 5 },
] as const
const PARRY = 0.6 // a roll throws a missile off if it is no further through than this when the missile arrives (it takes 0.85 s)
const SLOW_RATE = 0.13 // how fast time goes in the slow motion of a missile thrown off
const COUNTER_OPEN = 0.6 // seconds after the slow motion in which a missile fired is still a counter-attack
const VOLLEY = 3 // missiles in a counter-attack
const VOLLEY_GAP = 0.12 // seconds between them (by the clock, not by the slowed time)
const FOE_REACH = 430 // an enemy opens fire from this far, px
const FLARE_SETS = 2 // flare sets the jet carries: each is a salvo, and they recharge one at a time
const FLARE_SET_N = 15 // flares in one salvo, fired out in quick succession
const FLARE_GAP = 0.062 // seconds between them: the whole set is gone in under a second
const FLARE_SLOTS = 40 // flares that may be in the air at once (two sets and their trails)
const FLARE_BURN = 1.1 // seconds a flare burns bright: while it does, a missile will go for it
const FLARE_LIFE = 3.2 // seconds from the drop until the last of its smoke
const FLARE_LURE = 250 // px (times the jet's size): how near a missile must be to be drawn off by a flare
const CUT_N = 1 << 16 // cells of cloud cut away at once
const CUT_HEAL = 11 // seconds a cut in a cloud takes to close up
const LOCK_RANGE = 950 // how far away an enemy can be locked on to, px
const LOCK_TIME = 0.8 // seconds it must be held in the sights for the lock
const BLAST_N = 6 // their explosions
const WAKE_N = 150 // marks of a jet's wake on the water kept at once
const WAKE_F = 6 // numbers kept per mark: x y, when it was made, how strong, and which way is across the wake (x y)
const WAKE_REACH = 24 // a jet this low over the water (px) starts to raise a wake
const WAKE_LIFE = 2.8 // seconds a mark of it lasts
// the stages of an ejection
const EJ_FLY = 0 // in the jet, flying
const EJ_ROCKET = 1 // the seat's rocket is carrying the pilot up
const EJ_CHUTE = 2 // under the parachute, with a new jet on its way
const EJ_DROP = 3 // parachute cut loose: dropping into the cockpit
const EJ_SEAL = 4 // in the seat: the canopy closes
const DRIFT = 13 // how fast the parachute carries him along, px per second
const MEET = 2.8 // seconds from the parachute opening to the pilot being in the new jet
const FALL = 0.42 // … the last of which he spends falling into it
const HANDOVER = 1.3 // seconds before he lands that the camera starts to leave him for the jet
const SINK = 15 // how fast he comes down under it
const LINES = 15 // length of the parachute's lines, in jet pixels
const CHUTE = 1.15 // the size of the parachute against the jet (1 = a canopy 25 jet pixels across)
const PILOT_SIZE = 0.27 // the size of one of the pilot's voxels, in jet pixels: he fits under the canopy, and is that size out of it too

const ZTOP = CLOUD_ALT + CK // the tallest thing in the world
const VIEW_DIST = 1500 // how far the chase view sees
const FOG_START = 300
const FOG_STEPS = 10 // shades of haze between here and the horizon
const NSKY = 8 // bands in the sky gradient
const EPS = 1e-5
const HOLD = 0.2 // seconds: shorter is a click (roll), longer is a hold (thrusters)
const STEEP = 1.4 // the steepest it climbs, rad: all but straight up
const DIVE = 0.62 // the steepest the stick dives it, rad: a pilot pulls far harder than he can push
const LOOP_T = 3.6 // seconds a loop takes
const TILT = 0.9 // how far the camera behind the jet looks up the sky in a vertical climb (and down in a dive), rad
const TILT_IN = 1.2 // the steepest the cockpit's camera can look up or down, rad
const COCKPIT_LOOK = 64 // the cockpit view is centred this far ahead of the jet, px
const COCKPIT_EYE = 3 // the pilot's eyes, px above the jet's middle
const FLAME_MAX = 12 // smooth flames: enough for split-screen P1 + P2
const FLAME_F = 16 // numbers kept per smooth flame
const FLAME_GROW = 1.3 // a smooth flame fades out along its length, so it is drawn this much longer

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

// ───────────────────────────────────────────────────────────── helpers
const pack = (r, g, b) =>
  ((255 << 24) | (clamp255(b) << 16) | (clamp255(g) << 8) | clamp255(r)) >>> 0
/** one colour over another, k parts in 256 */
function blend(bg, fg, k) {
  const r = ((bg & 255) * (256 - k) + (fg & 255) * k) >> 8
  const g = (((bg >> 8) & 255) * (256 - k) + ((fg >> 8) & 255) * k) >> 8
  const b = (((bg >> 16) & 255) * (256 - k) + ((fg >> 16) & 255) * k) >> 8
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
}
// an explosion, from its first flash to soot; and the colours of a parachute
const FIRE = [pack(255, 250, 224), pack(255, 214, 96), pack(250, 140, 40), pack(206, 66, 24), pack(52, 46, 50)]
const SILK = [pack(244, 244, 238), pack(206, 210, 220), pack(150, 156, 172)]
const SPRAY = [pack(255, 255, 255), pack(206, 232, 250)]
const DUST = pack(196, 180, 150)
// the sights: an enemy, one being locked on to, one that is locked
const HUD_FOE = pack(255, 96, 84)
const HUD_STARSCREAM = pack(204, 110, 255)
const HUD_MEGATRON = pack(255, 184, 38)
const HUD_SEEK = pack(255, 236, 110)
const HUD_LOCK = pack(255, 40, 48)
const FOE_TRACER = [pack(255, 226, 214), pack(255, 104, 84)] // an enemy's rounds: red, where the player's are yellow
const STARSCREAM_TRACER = [pack(244, 210, 255), pack(196, 76, 255)]
const MEGATRON_TRACER = [pack(255, 232, 160), pack(255, 118, 24)]
const ROOSTER_TRACER = [pack(235, 255, 210), pack(141, 255, 176)]
const NIGHTHAWK_TRACER = [pack(214, 244, 255), pack(96, 196, 255)]
const SW_RED_TRACER = [pack(255, 226, 216), pack(255, 44, 34)]
const SW_GREEN_TRACER = [pack(224, 255, 224), pack(52, 245, 76)]
const MIST = pack(236, 244, 255)
const BRASS = [pack(255, 240, 170), pack(232, 184, 78), pack(150, 106, 40)] // a spent case: its glint, its side, its shade
// the light that falls into the cockpit
const SUN_DAY = pack(255, 246, 222)
const SUN_SUNSET = pack(255, 170, 92)
const SUN_NIGHT = pack(150, 190, 255)
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]

function mulberry32(seed) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash8(o) {
  let h = Math.imul(o ^ (o >>> 13), 0x5bd1e995)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  return (h >>> 24) & 255
}
function wrapAngle(a) {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
}

export function parseColor(str, fallback) {
  if (!str) return fallback
  let s = String(str).trim()
  if (s[0] === '#') {
    s = s.slice(1)
    if (s.length === 3 || s.length === 4) s = s.split('').map((ch) => ch + ch).join('')
    if (s.length >= 6) {
      const n = parseInt(s.slice(0, 6), 16)
      if (!isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    return fallback
  }
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const parts = m[1].split(/[ ,/]+/).map(parseFloat)
    if (parts.length >= 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) return [parts[0], parts[1], parts[2]]
  }
  return fallback
}

/** colour grading per time of day (amount 0..1) */
function grade(c, tod, amount) {
  if (tod === 'day' || amount <= 0) return c
  let r, g, b
  if (tod === 'sunset') {
    r = 0.95 * c[0] + 0.1 * c[1] + 12
    g = 0.72 * c[1] + 0.05 * c[0] + 4
    b = 0.7 * c[2] + 0.08 * c[0] + 10
  } else {
    r = 0.22 * c[0] + 2
    g = 0.3 * c[1] + 6
    b = 0.5 * c[2] + 22
  }
  return [c[0] + (r - c[0]) * amount, c[1] + (g - c[1]) * amount, c[2] + (b - c[2]) * amount]
}

// tileable value noise, one octave added into `field`
function addOctave(field, n, cell, amp, rnd) {
  const P = n / cell
  const lat = new Float32Array(P * P)
  for (let i = 0; i < lat.length; i++) lat[i] = rnd()
  const x0 = new Int32Array(n)
  const x1 = new Int32Array(n)
  const tx = new Float32Array(n)
  for (let x = 0; x < n; x++) {
    const g = x / cell
    const i = Math.floor(g)
    const f = g - i
    x0[x] = i % P
    x1[x] = (i + 1) % P
    tx[x] = f * f * (3 - 2 * f)
  }
  for (let y = 0; y < n; y++) {
    const ra = x0[y] * P
    const rb = x1[y] * P
    const ty = tx[y]
    const row = y * n
    for (let x = 0; x < n; x++) {
      const a0 = lat[ra + x0[x]]
      const b0 = lat[rb + x0[x]]
      const va = a0 + (lat[ra + x1[x]] - a0) * tx[x]
      const vb = b0 + (lat[rb + x1[x]] - b0) * tx[x]
      field[row + x] += amp * (va + (vb - va) * ty)
    }
  }
}
function normalise(field) {
  let mn = Infinity
  let mx = -Infinity
  for (let i = 0; i < field.length; i++) {
    const v = field[i]
    if (v < mn) mn = v
    if (v > mx) mx = v
  }
  const k = 1 / (mx - mn || 1)
  for (let i = 0; i < field.length; i++) field[i] = (field[i] - mn) * k
}

// ───────────────────────────────────────────────────────────── materials
// index: 0 deep · 1 mid · 2 shallow · 3 surf · 4 sand · 5 sand speck · 6 grass · 7 grass dark · 8 grass light
//        9 tree top · 10 tree · 11 tree edge · 12 rock · 13 rock dark · 14 rock light · 15 snow · 16 snow shade
//        17 waterfall flow · 18 waterfall foam crest
const MAT_TOP = [
  [36, 104, 180], [44, 124, 198], [66, 160, 216], [104, 204, 214],
  [238, 220, 164], [222, 200, 140],
  [96, 178, 52], [70, 148, 44], [134, 206, 76],
  [70, 158, 64], [42, 122, 54], [28, 92, 46],
  [146, 140, 134], [118, 112, 110], [178, 172, 162],
  [246, 250, 255], [214, 226, 244],
  [112, 214, 246], [238, 250, 255],
]
const MAT_SIDE = [
  [36, 104, 180], [44, 124, 198], [66, 160, 216], [104, 204, 214],
  [204, 180, 122], [204, 180, 122],
  [56, 120, 44], [50, 108, 42], [60, 128, 46],
  [24, 78, 42], [22, 72, 40], [20, 64, 38],
  [96, 90, 92], [86, 82, 86], [104, 98, 98],
  [186, 202, 228], [176, 192, 220],
  [74, 170, 216], [206, 236, 250],
]
const NMAT = MAT_TOP.length
// Tatooine desert materials (brown sand dunes & sandstone mesas; no water or vegetation)
const SW_MAT_TOP = [
  [184, 132, 80], [176, 124, 72], [184, 132, 80], [192, 138, 86],
  [218, 166, 108], [196, 142, 86],
  [178, 122, 68], [148, 96, 50], [204, 148, 92],
  [178, 122, 68], [148, 96, 50], [204, 148, 92],
  [134, 82, 48], [108, 64, 38], [158, 102, 64],
  [174, 120, 78], [144, 94, 58],
  [178, 122, 68], [196, 142, 86],
]
const SW_MAT_SIDE = [
  [136, 90, 50], [136, 90, 50], [136, 90, 50], [136, 90, 50],
  [156, 108, 62], [146, 98, 56],
  [124, 78, 42], [108, 66, 36], [138, 90, 50],
  [124, 78, 42], [108, 66, 36], [138, 90, 50],
  [92, 54, 32], [78, 44, 26], [108, 66, 40],
  [120, 76, 48], [102, 62, 38],
  [124, 78, 42], [146, 98, 56],
]






























function makeJet(x, y, z, yaw) {
  return {
    x, y, z, yaw, yawRate: 0, roll: 0, pitch: 0, stunt: -1, stuntDir: 1, stuntDelay: 0, loop: -1, loopDir: 1, loopDelay: 0, vx: 0, vy: 0,
    trail: [new Float32Array(TRAIL_N * 4), new Float32Array(TRAIL_N * 4)],
    trailHead: 0, trailLen: 0, g: 0, lastTrailX: x, lastTrailY: y,
    lid: 0, glass: true, away: false, f22: false, starscream: false, batwing: false, xjet: false, xwing: false, tie: false, nighthawk: false, megatron: false,
  }
}

export function createScene(initial) {
  let p = { ...initial }
  let playerModel: JetModelId = 'sr71'
  const isSr71 = (j) => !!(j && !j.af1 && !j.f22 && !j.starscream && !j.xwing && !j.tie && !j.batwing && !j.xjet && !j.foe && !j.rooster && !j.nighthawk && !j.megatron && !j.p2)

  // ── the jet's slices as lists of voxels
  const slices = decodeJet()
  const sliceA = []
  const sliceB = []
  const sliceC = []
  const shadowMask = new Uint8Array(JET_W * JET_L)
  let firstSlice = JET_H
  for (let y = 0; y < JET_H; y++) {
    const s = slices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < JET_L; k++) {
      for (let i = 0; i < JET_W; i++) {
        const v = s[k * JET_W + i]
        if (!v) continue
        a[j] = i - (JET_W - 1) / 2
        b[j] = PIV_K - k
        c[j] = v
        j++
        shadowMask[k * JET_W + i] = 1
      }
    }
    if (n && y < firstSlice) firstSlice = y
    sliceA.push(a)
    sliceB.push(b)
    sliceC.push(c)
  }

  // ── Air Force One slices (same 34×46×13 grid and palette families, distinct heavy airliner geometry)
  const af1Slices = decodeAF1()
  const af1SliceA = []
  const af1SliceB = []
  const af1SliceC = []
  for (let y = 0; y < JET_H; y++) {
    const s = af1Slices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < JET_L; k++) {
      for (let i = 0; i < JET_W; i++) {
        const v = s[k * JET_W + i]
        if (!v) continue
        a[j] = i - (JET_W - 1) / 2
        b[j] = PIV_K - k
        c[j] = v
        j++
      }
    }
    af1SliceA.push(a)
    af1SliceB.push(b)
    af1SliceC.push(c)
  }
  // where the canopy's glass is: it lifts like a lid, hinged at its back edge, and the seat is under it
  let lidB0 = 1e9
  let lidB1 = -1e9
  let lidY0 = JET_H
  for (let y = 0; y < JET_H; y++) {
    for (let v = 0; v < sliceC[y].length; v++) {
      if ((sliceC[y][v] - 1) >> 4 !== 2) continue
      if (sliceB[y][v] < lidB0) lidB0 = sliceB[y][v]
      if (sliceB[y][v] > lidB1) lidB1 = sliceB[y][v]
      if (y < lidY0) lidY0 = y
    }
  }
  if (lidB0 > lidB1) { lidB0 = 6; lidB1 = 14; lidY0 = Math.round(PIV_Y) + 3 } // a jet with no glass: a guess
  const SEAT_B = (lidB0 + lidB1) / 2
  const SEAT_H = lidY0 - PIV_Y

  // ── Batwing secret jet slices (42×46×13)
  const bwSlices = decodeBatwing()
  const bwSliceA = []
  const bwSliceB = []
  const bwSliceC = []
  const bwShadowMask = new Uint8Array(BW_W * BW_L)
  let bwFirstSlice = BW_H
  for (let y = 0; y < BW_H; y++) {
    const s = bwSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < BW_L; k++) {
      for (let i = 0; i < BW_W; i++) {
        const v = s[k * BW_W + i]
        if (!v) continue
        a[j] = i - (BW_W - 1) / 2
        b[j] = BW_PIV_K - k
        c[j] = v
        j++
        bwShadowMask[k * BW_W + i] = 1
      }
    }
    if (n && y < bwFirstSlice) bwFirstSlice = y
    bwSliceA.push(a)
    bwSliceB.push(b)
    bwSliceC.push(c)
  }
  let bwLidB0 = 1e9
  let bwLidB1 = -1e9
  let bwLidY0 = BW_H
  for (let y = 0; y < BW_H; y++) {
    for (let v = 0; v < bwSliceC[y].length; v++) {
      if ((bwSliceC[y][v] - 1) >> 4 !== 2) continue
      if (bwSliceB[y][v] < bwLidB0) bwLidB0 = bwSliceB[y][v]
      if (bwSliceB[y][v] > bwLidB1) bwLidB1 = bwSliceB[y][v]
      if (y < bwLidY0) bwLidY0 = y
    }
  }
  if (bwLidB0 > bwLidB1) { bwLidB0 = 4; bwLidB1 = 14; bwLidY0 = Math.round(BW_PIV_Y) + 1 }
  const BW_SEAT_B = (bwLidB0 + bwLidB1) / 2
  const BW_SEAT_H = bwLidY0 - BW_PIV_Y

  // the pilot and his ejection seat: small voxel models in the jet's own colours
  const pilotGrids = decodePilot()
  const pilotSeated = shellOf(pilotGrids.seated, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const pilotHanging = shellOf(pilotGrids.hanging, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const seatModel = shellOf(pilotGrids.seat, PILOT_W, PILOT_L, PILOT_H, PILOT_PIVOT)
  const painter = createVoxelPainter()
  const post = createPost() // the finish over each frame: glow, colour, corners, grain
  const look = { bloom: 0, vivid: 0, vignette: 0, grain: 0, flash: 0 }

  // the jet from above, for the cockpit's status screen: 0 empty, 1 body, 2 paint, 3 glass
  const jetTop = { w: JET_W, h: JET_L, cells: new Uint8Array(JET_W * JET_L) }
  for (let y = JET_H - 1; y >= 0; y--) {
    for (let o = 0; o < JET_W * JET_L; o++) {
      const v = slices[y][o]
      if (v && jetTop.cells[o] === 0) jetTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }
  const bwTop = { w: BW_W, h: BW_L, cells: new Uint8Array(BW_W * BW_L) }
  for (let y = BW_H - 1; y >= 0; y--) {
    for (let o = 0; o < BW_W * BW_L; o++) {
      const v = bwSlices[y][o]
      if (v && bwTop.cells[o] === 0) bwTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── Sky image sprites (Bat-Signal in night sky for BATWING, Star Destroyer in STARWARS sunset sky)
  let batSignSprite: { w: number; h: number; data: Uint8ClampedArray } | null = null
  let starDestroyerSprite: { w: number; h: number; data: Uint8ClampedArray } | null = null
  const loadSkySprite = (src: string, setter: (sp: { w: number; h: number; data: Uint8ClampedArray }) => void) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') return
    const img = new Image()
    img.onload = () => {
      try {
        const iw = img.naturalWidth || img.width
        const ih = img.naturalHeight || img.height
        if (!iw || !ih) return
        const cvs = document.createElement('canvas')
        cvs.width = iw
        cvs.height = ih
        const ctx = cvs.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const full = ctx.getImageData(0, 0, iw, ih).data
        let minX = iw, minY = ih, maxX = -1, maxY = -1
        for (let y = 0; y < ih; y++) {
          for (let x = 0; x < iw; x++) {
            const a = full[(y * iw + x) * 4 + 3]
            if (a >= 8) {
              if (x < minX) minX = x
              if (x > maxX) maxX = x
              if (y < minY) minY = y
              if (y > maxY) maxY = y
            }
          }
        }
        if (maxX < minX || maxY < minY) return
        const cw = maxX - minX + 1
        const ch = maxY - minY + 1
        const cropped = ctx.getImageData(minX, minY, cw, ch).data
        setter({ w: cw, h: ch, data: cropped })
      } catch {
        /* ignore decode errors */
      }
    }
    img.src = src
  }
  loadSkySprite('/assets/aistudio/BATSIGN_3dae1dba.png', (sp) => { batSignSprite = sp })
  loadSkySprite('/assets/aistudio/StarDestroyer_1dad199d.png', (sp) => { starDestroyerSprite = sp })

  // ── X-JET secret jet slices (44×48×14)
  const xjSlices = decodeXJet()
  const xjSliceA = []
  const xjSliceB = []
  const xjSliceC = []
  const xjShadowMask = new Uint8Array(XJ_W * XJ_L)
  let xjFirstSlice = XJ_H
  for (let y = 0; y < XJ_H; y++) {
    const s = xjSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < XJ_L; k++) {
      for (let i = 0; i < XJ_W; i++) {
        const v = s[k * XJ_W + i]
        if (!v) continue
        a[j] = i - (XJ_W - 1) / 2
        b[j] = XJ_PIVOT_K - k
        c[j] = v
        j++
        xjShadowMask[k * XJ_W + i] = 1
      }
    }
    if (n && y < xjFirstSlice) xjFirstSlice = y
    xjSliceA.push(a)
    xjSliceB.push(b)
    xjSliceC.push(c)
  }
  let xjLidB0 = 1e9
  let xjLidB1 = -1e9
  let xjLidY0 = XJ_H
  for (let y = 0; y < XJ_H; y++) {
    for (let v = 0; v < xjSliceC[y].length; v++) {
      if ((xjSliceC[y][v] - 1) >> 4 !== 2) continue
      if (xjSliceB[y][v] < xjLidB0) xjLidB0 = xjSliceB[y][v]
      if (xjSliceB[y][v] > xjLidB1) xjLidB1 = xjSliceB[y][v]
      if (y < xjLidY0) xjLidY0 = y
    }
  }
  if (xjLidB0 > xjLidB1) { xjLidB0 = 6; xjLidB1 = 15; xjLidY0 = Math.round(XJ_PIVOT_Y) + 1 }
  const XJ_SEAT_B = (xjLidB0 + xjLidB1) / 2
  const XJ_SEAT_H = xjLidY0 - XJ_PIVOT_Y
  const xjTop = { w: XJ_W, h: XJ_L, cells: new Uint8Array(XJ_W * XJ_L) }
  for (let y = XJ_H - 1; y >= 0; y--) {
    for (let o = 0; o < XJ_W * XJ_L; o++) {
      const v = xjSlices[y][o]
      if (v && xjTop.cells[o] === 0) xjTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── Player default SR-71 Blackbird slices (46×50×14, exact X-JET geometry mapped to jetPal dark gray & dark blue canopy)
  const sr71Slices = decodeXJet(true)
  const sr71SliceA = []
  const sr71SliceB = []
  const sr71SliceC = []
  for (let y = 0; y < XJ_H; y++) {
    const s = sr71Slices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < XJ_L; k++) {
      for (let i = 0; i < XJ_W; i++) {
        const v = s[k * XJ_W + i]
        if (!v) continue
        a[j] = i - (XJ_W - 1) / 2
        b[j] = XJ_PIVOT_K - k
        c[j] = v
        j++
      }
    }
    sr71SliceA.push(a)
    sr71SliceB.push(b)
    sr71SliceC.push(c)
  }
  const sr71Top = { w: XJ_W, h: XJ_L, cells: new Uint8Array(XJ_W * XJ_L) }
  for (let y = XJ_H - 1; y >= 0; y--) {
    for (let o = 0; o < XJ_W * XJ_L; o++) {
      const v = sr71Slices[y][o]
      if (v && sr71Top.cells[o] === 0) sr71Top.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── SAM missile launcher 3D voxel model (28×24×26)
  const samModel = shellOf(decodeSamLauncher(), SAM_W, SAM_L, SAM_H, SAM_PIVOT)

  // ── Autonomous Rescue Helicopter 3D voxel models (body, 5-blade main rotor, 4-blade tail rotor)
  const heliGrid = decodeHelicopter()
  const heliBodyModel = shellOf(heliGrid, HELI_W, HELI_L, HELI_H, HELI_PIVOT)
  const heliRotorModel = shellOf(decodeHeliMainRotor(), HELI_ROTOR_W, HELI_ROTOR_L, HELI_ROTOR_H, HELI_ROTOR_PIVOT)
  const heliTailRotorModel = shellOf(decodeHeliTailRotor(), HELI_TR_W, HELI_TR_L, HELI_TR_H, HELI_TR_PIVOT)
  const heliShadowMask = new Uint8Array(HELI_W * HELI_L)
  for (let z = 0; z < HELI_H; z++) {
    for (let o = 0; o < HELI_W * HELI_L; o++) {
      if (heliGrid[z * HELI_W * HELI_L + o]) heliShadowMask[o] = 1
    }
  }

  // ── City Kaiju 3D voxel models: Articulated Godzilla & King Kong
  const gzTorsoModel = shellOf(decodeGodzillaTorso(), GZ_W, GZ_L, GZ_H, GZ_PIVOT)
  const gzTailModel = shellOf(decodeGodzillaTail(), GZ_TAIL_W, GZ_TAIL_L, GZ_TAIL_H, GZ_TAIL_PIVOT)
  const gzArmLModel = shellOf(decodeGodzillaArm(-1), GZ_ARM_W, GZ_ARM_L, GZ_ARM_H, GZ_ARM_PIVOT)
  const gzArmRModel = shellOf(decodeGodzillaArm(1), GZ_ARM_W, GZ_ARM_L, GZ_ARM_H, GZ_ARM_PIVOT)
  const gzHeadModel = shellOf(decodeGodzillaHeadUpper(), GZ_HEAD_W, GZ_HEAD_L, GZ_HEAD_H, GZ_HEAD_PIVOT)
  const gzJawModel = shellOf(decodeGodzillaJawLower(), GZ_JAW_W, GZ_JAW_L, GZ_JAW_H, GZ_JAW_PIVOT)

  const kkTorsoModel = shellOf(decodeKingKongTorso(), KK_W, KK_L, KK_H, KK_PIVOT)
  const kkHeadModel = shellOf(decodeKingKongHead(), KK_HEAD_W, KK_HEAD_L, KK_HEAD_H, KK_HEAD_PIVOT)
  const kkArmLModel = shellOf(decodeKingKongArm(-1), KK_ARM_W, KK_ARM_L, KK_ARM_H, KK_ARM_PIVOT)
  const kkArmRModel = shellOf(decodeKingKongArm(1), KK_ARM_W, KK_ARM_L, KK_ARM_H, KK_ARM_PIVOT)

  // ── StarWars X-Wing (42×46×14) & TIE Fighter (34×28×26) slices
  const xwSlices = decodeXWing()
  const xwSliceA = []
  const xwSliceB = []
  const xwSliceC = []
  const xwShadowMask = new Uint8Array(XW_W * XW_L)
  let xwFirstSlice = XW_H
  for (let y = 0; y < XW_H; y++) {
    const s = xwSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < XW_L; k++) {
      for (let i = 0; i < XW_W; i++) {
        const v = s[k * XW_W + i]
        if (!v) continue
        a[j] = i - (XW_W - 1) / 2
        b[j] = XW_PIV_K - k
        c[j] = v
        j++
        xwShadowMask[k * XW_W + i] = 1
      }
    }
    if (n && y < xwFirstSlice) xwFirstSlice = y
    xwSliceA.push(a)
    xwSliceB.push(b)
    xwSliceC.push(c)
  }
  let xwLidB0 = 1e9
  let xwLidB1 = -1e9
  let xwLidY0 = XW_H
  for (let y = 0; y < XW_H; y++) {
    for (let v = 0; v < xwSliceC[y].length; v++) {
      if ((xwSliceC[y][v] - 1) >> 4 !== 2) continue
      if (xwSliceB[y][v] < xwLidB0) xwLidB0 = xwSliceB[y][v]
      if (xwSliceB[y][v] > xwLidB1) xwLidB1 = xwSliceB[y][v]
      if (y < xwLidY0) xwLidY0 = y
    }
  }
  if (xwLidB0 > xwLidB1) { xwLidB0 = 2; xwLidB1 = 10; xwLidY0 = Math.round(XW_PIV_Y) + 2 }
  const XW_SEAT_B = (xwLidB0 + xwLidB1) / 2
  const XW_SEAT_H = xwLidY0 - XW_PIV_Y
  const xwTop = { w: XW_W, h: XW_L, cells: new Uint8Array(XW_W * XW_L) }
  for (let y = XW_H - 1; y >= 0; y--) {
    for (let o = 0; o < XW_W * XW_L; o++) {
      const v = xwSlices[y][o]
      if (v && xwTop.cells[o] === 0) xwTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  const tieSlices = decodeTieFighter()
  const tieSliceA = []
  const tieSliceB = []
  const tieSliceC = []
  const tieShadowMask = new Uint8Array(TIE_W * TIE_L)
  let tieFirstSlice = TIE_H
  for (let y = 0; y < TIE_H; y++) {
    const s = tieSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < TIE_L; k++) {
      for (let i = 0; i < TIE_W; i++) {
        const v = s[k * TIE_W + i]
        if (!v) continue
        a[j] = i - (TIE_W - 1) / 2
        b[j] = TIE_PIV_K - k
        c[j] = v
        j++
        tieShadowMask[k * TIE_W + i] = 1
      }
    }
    if (n && y < tieFirstSlice) tieFirstSlice = y
    tieSliceA.push(a)
    tieSliceB.push(b)
    tieSliceC.push(c)
  }
  const tieTop = { w: TIE_W, h: TIE_L, cells: new Uint8Array(TIE_W * TIE_L) }
  for (let y = TIE_H - 1; y >= 0; y--) {
    for (let o = 0; o < TIE_W * TIE_L; o++) {
      const v = tieSlices[y][o]
      if (v && tieTop.cells[o] === 0) tieTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── F-117 Nighthawk stealth wingman slices (46×46×14)
  const nhSlices = decodeNighthawk()
  const nhSliceA = []
  const nhSliceB = []
  const nhSliceC = []
  const nhShadowMask = new Uint8Array(NH_W * NH_L)
  let nhFirstSlice = NH_H
  for (let y = 0; y < NH_H; y++) {
    const s = nhSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < NH_L; k++) {
      for (let i = 0; i < NH_W; i++) {
        const v = s[k * NH_W + i]
        if (!v) continue
        a[j] = i - (NH_W - 1) / 2
        b[j] = NH_PIV_K - k
        c[j] = v
        j++
        nhShadowMask[k * NH_W + i] = 1
      }
    }
    if (n && y < nhFirstSlice) nhFirstSlice = y
    nhSliceA.push(a)
    nhSliceB.push(b)
    nhSliceC.push(c)
  }
  const nhTop = { w: NH_W, h: NH_L, cells: new Uint8Array(NH_W * NH_L) }
  for (let y = NH_H - 1; y >= 0; y--) {
    for (let o = 0; o < NH_W * NH_L; o++) {
      const v = nhSlices[y][o]
      if (v && nhTop.cells[o] === 0) nhTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── Megatron Cybertronian boss slices (48×50×15)
  const mgSlices = decodeMegatron()
  const mgSliceA = []
  const mgSliceB = []
  const mgSliceC = []
  const mgShadowMask = new Uint8Array(MG_W * MG_L)
  let mgFirstSlice = MG_H
  for (let y = 0; y < MG_H; y++) {
    const s = mgSlices[y]
    let n = 0
    for (let o = 0; o < s.length; o++) if (s[o]) n++
    const a = new Float32Array(n)
    const b = new Float32Array(n)
    const c = new Uint8Array(n)
    let j = 0
    for (let k = 0; k < MG_L; k++) {
      for (let i = 0; i < MG_W; i++) {
        const v = s[k * MG_W + i]
        if (!v) continue
        a[j] = i - (MG_W - 1) / 2
        b[j] = MG_PIV_K - k
        c[j] = v
        j++
        mgShadowMask[k * MG_W + i] = 1
      }
    }
    if (n && y < mgFirstSlice) mgFirstSlice = y
    mgSliceA.push(a)
    mgSliceB.push(b)
    mgSliceC.push(c)
  }
  const mgTop = { w: MG_W, h: MG_L, cells: new Uint8Array(MG_W * MG_L) }
  for (let y = MG_H - 1; y >= 0; y--) {
    for (let o = 0; o < MG_W * MG_L; o++) {
      const v = mgSlices[y][o]
      if (v && mgTop.cells[o] === 0) mgTop.cells[o] = 1 + Math.min(2, (v - 1) >> 4)
    }
  }

  // ── palettes (rebuilt when colours or the time of day change)
  const jetPal = new Uint32Array(96)
  const jetPalLit = new Uint32Array(96) // one tone up, for surfaces turned to the sun
  const jetPalDim = new Uint32Array(96) // one tone down, for surfaces turned away
  const foePal = new Uint32Array(96) // the same three for an enemy's jet: rust red, with yellow markings and dark glass
  const foePalLit = new Uint32Array(96)
  const foePalDim = new Uint32Array(96)
  const starscreamPal = new Uint32Array(96) // Starscream: Decepticon purple body, violet-magenta markings, cyan glass
  const starscreamPalLit = new Uint32Array(96)
  const starscreamPalDim = new Uint32Array(96)
  const nighthawkPal = new Uint32Array(96)
  const nighthawkPalLit = new Uint32Array(96)
  const nighthawkPalDim = new Uint32Array(96)
  const megatronPal = new Uint32Array(96)
  const megatronPalLit = new Uint32Array(96)
  const megatronPalDim = new Uint32Array(96)
const roosterPal = new Uint32Array(96) // Rooster's own colours
const roosterPalLit = new Uint32Array(96)
const roosterPalDim = new Uint32Array(96)
const af1Pal = new Uint32Array(96) // Air Force One's own colours
const af1PalLit = new Uint32Array(96)
const af1PalDim = new Uint32Array(96)
  const p2Pal = new Uint32Array(96) // Player 2 colours
  const p2PalLit = new Uint32Array(96)
  const p2PalDim = new Uint32Array(96)
  const srvPals = Array.from({ length: 8 }, () => ({
    pal: new Uint32Array(96),
    lit: new Uint32Array(96),
    dim: new Uint32Array(96),
  }))
  const SRV_COLORS = [
    [[78, 92, 114], [240, 118, 28], [46, 178, 214]],
    [[58, 107, 72], [34, 197, 94], [141, 255, 176]],
    [[48, 86, 134], [56, 189, 248], [186, 230, 253]],
    [[118, 84, 42], [250, 204, 21], [254, 240, 138]],
    [[102, 54, 118], [232, 121, 249], [245, 208, 254]],
    [[74, 104, 52], [163, 230, 53], [217, 249, 157]],
    [[120, 62, 68], [251, 113, 133], [254, 205, 211]],
    [[64, 72, 122], [129, 140, 248], [199, 210, 254]],
  ]
  const batwingPal = new Uint32Array(96) // Batwing stealth armor, cobalt canopy & blue thrusters
  const batwingPalLit = new Uint32Array(96)
  const batwingPalDim = new Uint32Array(96)
  const xjetPal = new Uint32Array(96) // X-JET royal blue hull, red X emblems & magenta canopy
  const xjetPalLit = new Uint32Array(96)
  const xjetPalDim = new Uint32Array(96)
  const samPal = new Uint32Array(96) // SAM launcher olive turret & white/charcoal missiles
  const samPalLit = new Uint32Array(96)
  const samPalDim = new Uint32Array(96)
  const samInkPals = [samPalDim, samPal, samPalLit]
  const heliPal = new Uint32Array(96) // Rescue Helicopter white/red fuselage, skids & rotors
  const heliPalLit = new Uint32Array(96)
  const heliPalDim = new Uint32Array(96)
  const heliInkPals = [heliPalDim, heliPal, heliPalLit]
  const gzPal = new Uint32Array(96)
  const gzPalLit = new Uint32Array(96)
  const gzPalDim = new Uint32Array(96)
  const gzInkPals = [gzPalDim, gzPal, gzPalLit]
  const gzChargePal = new Uint32Array(96)
  const gzChargePalLit = new Uint32Array(96)
  const gzChargePalDim = new Uint32Array(96)
  const gzChargeInkPals = [gzChargePalDim, gzChargePal, gzChargePalLit]
  const kkPal = new Uint32Array(96)
  const kkPalLit = new Uint32Array(96)
  const kkPalDim = new Uint32Array(96)
  const kkInkPals = [kkPalDim, kkPal, kkPalLit]
  const HUD_HELI = pack(56, 158, 255)
  const HUD_GODZILLA = pack(56, 208, 255)
  const HUD_KINGKONG = pack(251, 191, 36)
  const xwingPal = new Uint32Array(96) // Rebel T-65 X-Wing
  const xwingPalLit = new Uint32Array(96)
  const xwingPalDim = new Uint32Array(96)
  const tiePal = new Uint32Array(96) // Imperial TIE Fighter
  const tiePalLit = new Uint32Array(96)
  const tiePalDim = new Uint32Array(96)
  const HUD_P2 = pack(141, 255, 176)
  let outlineCol = 0
  const topLit = new Uint32Array(NMAT)
  const topShade = new Uint32Array(NMAT)
  const sideLit = new Uint32Array(NMAT)
  const sideShade = new Uint32Array(NMAT)
  const cloudTop = new Uint32Array(CK)
  const cloudSide = new Uint32Array(CK)
  const flamePal = new Uint32Array(6)
  const blueFlamePal = new Uint32Array(6)
  const trailPal = new Uint32Array(3)
  const skyPal = new Uint32Array(NSKY)
  let hazeCol = 0
  let cloudUnder = 0
  let sunCol = 0
  let sunGlow = 0
  let sparkA = 0
  let sparkB = 0
  let foamCol = 0
  let sunCol2 = 0
  let sunGlow2 = 0
  let sunX = 0.45
  let sunY = 0.3

  function rebuildPalettes() {
    const tod = activeTod()
    // jet: recolour each family from its key tone
    const keys = {
      0: { key: 4, col: parseColor(p.bodyColor, [84, 89, 105]), def: [84, 89, 105] },
      1: { key: 3, col: parseColor(p.accentColor, [240, 88, 14]), def: [240, 88, 14] },
      2: { key: 3, col: parseColor(p.canopyColor, [30, 140, 160]), def: [30, 140, 160] },
    }
    const keyLum = {}
    for (const row of JET_PALETTE) {
      const fam = row[4]
      if (fam < 3 && ((row[0] - 1) & 15) === keys[fam].key) keyLum[fam] = lum([row[1], row[2], row[3]])
    }
    const jetAmount = tod === 'sunset' ? 0.5 : tod === 'night' ? 0.16 : 0
    const paint = (pal, lit, dim, cols) => {
      for (const row of JET_PALETTE) {
        const idx = row[0]
        const fam = row[4]
        let c = [row[1], row[2], row[3]]
        if (fam < 3) {
          const k = keys[fam]
          const col = cols[fam]
          const same = col[0] === k.def[0] && col[1] === k.def[1] && col[2] === k.def[2]
          if (!same) {
            const l = lum(c)
            const kl = keyLum[fam] || 100
            if (l <= kl) {
              const f = l / kl
              c = [col[0] * f, col[1] * f, col[2] * f]
            } else {
              const f = (l - kl) / (255 - kl)
              c = [col[0] + (255 - col[0]) * f, col[1] + (255 - col[1]) * f, col[2] + (255 - col[2]) * f]
            }
          }
          c = grade(c, tod, jetAmount)
        }
        pal[idx] = pack(c[0], c[1], c[2])
      }
      for (const row of JET_PALETTE) {
        const idx = row[0]
        const fam = row[4]
        lit[idx] = fam < 3 && pal[idx + 1] ? pal[idx + 1] : pal[idx]
        dim[idx] = fam < 3 && ((idx - 1) & 15) > 0 ? pal[idx - 1] : pal[idx]
      }
    }
    paint(jetPal, jetPalLit, jetPalDim, [keys[0].col, keys[1].col, keys[2].col])
    paint(foePal, foePalLit, foePalDim, [[136, 58, 50], [246, 206, 64], [46, 44, 56]])
    paint(starscreamPal, starscreamPalLit, starscreamPalDim, [[116, 52, 168], [214, 114, 240], [136, 232, 255]])
  paint(roosterPal, roosterPalLit, roosterPalDim, [parseColor(p.roosterBodyColor, [58, 107, 58]), parseColor(p.roosterAccentColor, [255, 210, 122]), parseColor(p.roosterCanopyColor, [141, 255, 176])])
  paint(af1Pal, af1PalLit, af1PalDim, [parseColor(p.af1BodyColor, [226, 231, 240]), parseColor(p.af1AccentColor, [40, 90, 180]), parseColor(p.af1BellyColor, [146, 154, 168])])
    paint(p2Pal, p2PalLit, p2PalDim, [parseColor(p.p2BodyColor, [58, 107, 72]), parseColor(p.p2AccentColor, [34, 197, 94]), parseColor(p.p2CanopyColor, [141, 255, 176])])
    for (let si = 0; si < srvPals.length; si++) {
      const scCols = SRV_COLORS[si]
      paint(srvPals[si].pal, srvPals[si].lit, srvPals[si].dim, scCols)
    }
    for (const row of BATWING_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 || fam === 2 ? grade(base, tod, jetAmount) : base
      batwingPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of BATWING_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0 || fam === 2
      batwingPalLit[idx] = shadeable && batwingPal[idx + 1] ? batwingPal[idx + 1] : batwingPal[idx]
      batwingPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && batwingPal[idx - 1] ? batwingPal[idx - 1] : batwingPal[idx]
    }
    for (const row of XJET_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 || fam === 2 ? grade(base, tod, jetAmount) : base
      xjetPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of XJET_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0 || fam === 2
      xjetPalLit[idx] = shadeable && xjetPal[idx + 1] ? xjetPal[idx + 1] : xjetPal[idx]
      xjetPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && xjetPal[idx - 1] ? xjetPal[idx - 1] : xjetPal[idx]
    }
    for (const row of SAM_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = grade(base, tod, 0.75)
      samPal[idx] = pack(c[0], c[1], c[2])
      samPal[idx] = samPal[idx]
      void fam
    }
    for (const row of SAM_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const stepUp = (fam === 0 || (idx >= 17 && idx <= 22)) && samPal[idx + 1]
      const stepDn = (fam === 0 || (idx >= 18 && idx <= 22)) && ((idx - 1) & 15) > 0 && samPal[idx - 1]
      samPalLit[idx] = stepUp ? samPal[idx + 1] : samPal[idx]
      samPalDim[idx] = stepDn ? samPal[idx - 1] : samPal[idx]
    }
    for (const row of HELI_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 2 ? grade(base, tod, jetAmount * 0.4) : grade(base, tod, jetAmount * 0.65)
      heliPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of HELI_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = (fam === 0 && idx >= 3 && idx <= 8) || fam === 1
      heliPalLit[idx] = shadeable && heliPal[idx + 1] ? heliPal[idx + 1] : heliPal[idx]
      heliPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && idx !== 3 && heliPal[idx - 1] ? heliPal[idx - 1] : heliPal[idx]
    }
    for (const row of XWING_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 || fam === 2 ? grade(base, tod, jetAmount * 0.7) : fam === 1 ? grade(base, tod, jetAmount * 0.3) : base
      xwingPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of XWING_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0 || fam === 2
      xwingPalLit[idx] = shadeable && xwingPal[idx + 1] ? xwingPal[idx + 1] : xwingPal[idx]
      xwingPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && xwingPal[idx - 1] ? xwingPal[idx - 1] : xwingPal[idx]
    }
    for (const row of TIE_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 ? grade(base, tod, jetAmount * 0.7) : base
      tiePal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of TIE_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0
      tiePalLit[idx] = shadeable && tiePal[idx + 1] ? tiePal[idx + 1] : tiePal[idx]
      tiePalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && tiePal[idx - 1] ? tiePal[idx - 1] : tiePal[idx]
    }
    for (const row of NIGHTHAWK_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 || fam === 2 ? grade(base, tod, jetAmount * 0.7) : base
      nighthawkPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of NIGHTHAWK_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0 || fam === 2
      nighthawkPalLit[idx] = shadeable && nighthawkPal[idx + 1] ? nighthawkPal[idx + 1] : nighthawkPal[idx]
      nighthawkPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && nighthawkPal[idx - 1] ? nighthawkPal[idx - 1] : nighthawkPal[idx]
    }
    for (const row of MEGATRON_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 0 ? grade(base, tod, jetAmount * 0.7) : base
      megatronPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of MEGATRON_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0
      megatronPalLit[idx] = shadeable && megatronPal[idx + 1] ? megatronPal[idx + 1] : megatronPal[idx]
      megatronPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && megatronPal[idx - 1] ? megatronPal[idx - 1] : megatronPal[idx]
    }
    for (const row of GODZILLA_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam === 4 ? base : fam === 1 ? grade(base, tod, jetAmount * 0.45) : grade(base, tod, jetAmount * 0.72)
      gzPal[idx] = pack(c[0], c[1], c[2])
      if (fam === 4) {
        const boostC = [Math.min(255, row[1] + 90), Math.min(255, row[2] + 55), 255]
        gzChargePal[idx] = pack(boostC[0], boostC[1], boostC[2])
      } else {
        gzChargePal[idx] = gzPal[idx]
      }
    }
    for (const row of GODZILLA_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam === 0 || fam === 1
      gzPalLit[idx] = shadeable && gzPal[idx + 1] ? gzPal[idx + 1] : gzPal[idx]
      gzPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && gzPal[idx - 1] ? gzPal[idx - 1] : gzPal[idx]
      gzChargePalLit[idx] = shadeable && gzChargePal[idx + 1] ? gzChargePal[idx + 1] : gzChargePal[idx]
      gzChargePalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && gzChargePal[idx - 1] ? gzChargePal[idx - 1] : gzChargePal[idx]
    }
    for (const row of KINGKONG_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const base = [row[1], row[2], row[3]]
      const c = fam <= 1 ? grade(base, tod, jetAmount * 0.7) : base
      kkPal[idx] = pack(c[0], c[1], c[2])
    }
    for (const row of KINGKONG_PALETTE) {
      const idx = row[0]
      const fam = row[4]
      const shadeable = fam <= 1
      kkPalLit[idx] = shadeable && kkPal[idx + 1] ? kkPal[idx + 1] : kkPal[idx]
      kkPalDim[idx] = shadeable && ((idx - 1) & 15) > 0 && kkPal[idx - 1] ? kkPal[idx - 1] : kkPal[idx]
    }
    cockpit = null // repainted in the new colours shortly
    cockpitDue = 0.3
    if (p2) { p2.cockpit = null; p2.cockpitDue = 0.3 }
    const oc = tod === 'night' ? [44, 64, 118] : grade([13, 15, 26], tod, 0.3)
    outlineCol = pack(oc[0], oc[1], oc[2])
    // world
    const cityOn = isCityWorld()
    const wNow = starWars ? 'calm' : p.weather === 'rainy' || p.weather === 'thunderstorm' || p.weather === 'tornado' ? p.weather : 'calm'
    const stormAmt = wNow === 'tornado' ? 0.62 : wNow === 'thunderstorm' ? 0.54 : wNow === 'rainy' ? 0.32 : 0
    const mixStorm = (c: number[], target: number[], k: number) => [
      c[0] + (target[0] - c[0]) * k,
      c[1] + (target[1] - c[1]) * k,
      c[2] + (target[2] - c[2]) * k,
    ]
    const topSrc = starWars ? SW_MAT_TOP : cityOn ? CITY_MAT_TOP : MAT_TOP
    const sideSrc = starWars ? SW_MAT_SIDE : cityOn ? CITY_MAT_SIDE : MAT_SIDE
    const worldGrade = starWars ? 0.55 : 1
    for (let m = 0; m < NMAT; m++) {
      const t = grade(topSrc[m], tod, worldGrade)
      const s = grade(sideSrc[m], tod, worldGrade)
      topLit[m] = pack(t[0], t[1], t[2])
      sideLit[m] = pack(s[0], s[1], s[2])
      topShade[m] = pack(t[0] * 0.62, t[1] * 0.67, t[2] * 0.8)
      sideShade[m] = pack(s[0] * 0.62, s[1] * 0.67, s[2] * 0.8)
    }
    for (let k = 0; k < CK; k++) {
      const f = k / (CK - 1)
      const ft = Math.min(1, k / 2)
      const ca = tod === 'night' ? 0.72 : 1
      let t = grade([218 + 37 * ft, 230 + 25 * ft, 247 + 8 * ft], tod, ca)
      let s = grade([158 + 44 * f, 182 + 36 * f, 222 + 18 * f], tod, ca)
      if (stormAmt > 0) {
        t = mixStorm(t, tod === 'night' ? [34, 42, 62] : [92, 106, 124], stormAmt * 0.88)
        s = mixStorm(s, tod === 'night' ? [22, 28, 44] : [56, 66, 82], stormAmt * 0.92)
      }
      cloudTop[k] = pack(t[0], t[1], t[2])
      cloudSide[k] = pack(s[0], s[1], s[2])
    }
    const sa = tod === 'sunset' ? [255, 170, 110] : tod === 'night' ? [70, 110, 190] : [120, 190, 236]
    const sb = tod === 'sunset' ? [255, 226, 170] : tod === 'night' ? [170, 200, 240] : [236, 250, 255]
    const fm = tod === 'sunset' ? [255, 226, 214] : tod === 'night' ? [110, 140, 200] : [240, 252, 255]
    sparkA = pack(sa[0], sa[1], sa[2])
    sparkB = pack(sb[0], sb[1], sb[2])
    foamCol = pack(fm[0], fm[1], fm[2])
    const flames = [[255, 252, 224], [255, 224, 120], [255, 164, 44], [246, 96, 20], [176, 48, 26], [96, 34, 40]]
    for (let i = 0; i < 6; i++) flamePal[i] = pack(flames[i][0], flames[i][1], flames[i][2])
    const bFlames = [[230, 252, 255], [148, 226, 255], [70, 174, 255], [34, 114, 244], [20, 58, 172], [18, 28, 76]]
    for (let i = 0; i < 6; i++) blueFlamePal[i] = pack(bFlames[i][0], bFlames[i][1], bFlames[i][2])
    const tr = [grade([255, 255, 255], tod, 0.8), grade([214, 232, 250], tod, 0.8), grade([170, 204, 240], tod, 0.8)]
    for (let i = 0; i < 3; i++) trailPal[i] = pack(tr[i][0], tr[i][1], tr[i][2])
    // sky: from the horizon up
    let skyA = tod === 'sunset' ? [255, 198, 132] : tod === 'night' ? [36, 56, 110] : [198, 232, 250]
    let skyM = tod === 'sunset' ? [238, 122, 130] : tod === 'night' ? [18, 28, 70] : [122, 190, 240]
    let skyB = tod === 'sunset' ? [84, 68, 150] : tod === 'night' ? [7, 10, 34] : [62, 142, 222]
    if (stormAmt > 0) {
      skyA = mixStorm(skyA, tod === 'night' ? [26, 34, 58] : [110, 126, 146], stormAmt)
      skyM = mixStorm(skyM, tod === 'night' ? [16, 22, 40] : [76, 90, 108], stormAmt)
      skyB = mixStorm(skyB, tod === 'night' ? [10, 14, 28] : [44, 56, 74], stormAmt)
    }
    for (let i = 0; i < NSKY; i++) {
      const f = i / (NSKY - 1)
      const a = f < 0.5 ? skyA : skyM
      const b = f < 0.5 ? skyM : skyB
      const g = f < 0.5 ? f * 2 : f * 2 - 1
      skyPal[i] = pack(a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g)
    }
    let hz = tod === 'sunset' ? [250, 182, 134] : tod === 'night' ? [28, 44, 92] : [188, 224, 246]
    if (stormAmt > 0) hz = mixStorm(hz, tod === 'night' ? [24, 32, 54] : [104, 118, 138], stormAmt)
    hazeCol = pack(hz[0], hz[1], hz[2])
    let cu = grade([138, 160, 200], tod, tod === 'night' ? 0.72 : 1)
    if (stormAmt > 0) cu = mixStorm(cu, tod === 'night' ? [20, 26, 40] : [46, 54, 68], stormAmt * 0.92)
    cloudUnder = pack(cu[0], cu[1], cu[2])
    const sc2 = tod === 'night' ? [232, 238, 255] : [255, 244, 200]
    const sg = tod === 'night' ? [70, 96, 160] : [255, 222, 150]
    sunCol = pack(sc2[0], sc2[1], sc2[2])
    sunGlow = pack(sg[0], sg[1], sg[2])
    sunCol2 = pack(255, 224, 178)
    sunGlow2 = pack(255, 168, 118)
    if (tod === 'sunset') { sunX = 0.95; sunY = 0.5 } else if (tod === 'night') { sunX = 0.3; sunY = 0.42 } else { sunX = 0.5; sunY = 0.32 }
    // what glows: fire, the engines' nozzles and flames, the sun (or the moon and stars), glints on the sea
    const fl = [[255, 252, 224], [255, 224, 120], [255, 164, 44], [246, 96, 20]]
    const shine = [[sunCol, 1], [sunCol2, 0.95], [sparkB, tod === 'night' ? 0.2 : 0.32], [batwingPal[22], 0.7], [xjetPal[23], 0.7], [megatronPal[38], 0.75], [SW_RED_TRACER[1], 0.85], [SW_GREEN_TRACER[1], 0.85]]
    if (cityOn) {
      shine.push([topLit[18], 0.55])
      if (tod === 'night') shine.push([topLit[17], 0.75])
    }
    for (let i = 0; i < 4; i++) {
      shine.push([FIRE[i], 1 - i * 0.2], [pack(fl[i][0], fl[i][1], fl[i][2]), 1 - i * 0.2])
      shine.push([jetPal[53 - i], 0.9 - i * 0.22], [batwingPal[53 - i], 0.9 - i * 0.22], [xjetPal[53 - i], 0.9 - i * 0.22], [xwingPal[53 - i], 0.9 - i * 0.22], [tiePal[53 - i], 0.9 - i * 0.22], [nighthawkPal[53 - i], 0.8 - i * 0.2], [megatronPal[53 - i], 0.95 - i * 0.22], [blueFlamePal[i], 0.9 - i * 0.2])
    }
    post.setHot(shine)
  }

  // ── the world: a height and a material per ground pixel
  const heightMap = new Uint8Array(N * N)
  const matMap = new Uint8Array(N * N)
  const cloudN = new Uint8Array(NC * NC)
  // the clouds as they were made, and the cells cut out of them since (which, and when): a jet
  // flying through a cloud tears a channel through it, and the oldest cuts are put back in turn
  const cloudBase = new Uint8Array(NC * NC)
  const cutIdx = new Int32Array(CUT_N)
  const cutAt = new Float32Array(CUT_N)
  let cutHead = 0
  let cutTail = 0
  const nz = new Uint8Array(256 * 256)
  let spawnX = N / 2
  let spawnY = N / 2

  let cityParks: Array<{ x: number; y: number }> = []
  let cityRoofs: Array<{ x: number; y: number; z: number }> = []

  function buildWorld() {
    samSitesSeed = -1
    const rnd = mulberry32((p.seed | 0) * 7919 + 13)
    for (let i = 0; i < nz.length; i++) nz[i] = (rnd() * 256) | 0

    const E = new Float32Array(N * N)
    addOctave(E, N, 512, 0.55, rnd)
    addOctave(E, N, 256, 1, rnd)
    addOctave(E, N, 128, 0.5, rnd)
    addOctave(E, N, 64, 0.25, rnd)
    addOctave(E, N, 32, 0.11, rnd)
    addOctave(E, N, 16, 0.05, rnd)
    normalise(E)

    if (isCityWorld()) {
      const citySpawn = generateCityWorld({
        N, NSHIFT, NM, E, heightMap, matMap,
        seed: p.seed | 0, hash8, mulberry32, clamp,
      })
      spawnX = citySpawn.spawnX
      spawnY = citySpawn.spawnY
      cityParks = citySpawn.parks || []
      cityRoofs = citySpawn.tallRoofs || []
      cloudN.fill(0)
      for (let i = 0; i < 160; i++) {
        const rank = i & 15
        const cx = rnd() * NC
        const cy = rnd() * NC
        const sc = 0.6 + rnd() * rnd() * 1.15
        const ang = 0.35 + (rnd() - 0.5) * 1.3
        const len = (12 + rnd() * 22) * sc
        const puffs = 4 + ((rnd() * 7) | 0)
        for (let q = 0; q < puffs; q++) {
          const t = (q / (puffs - 1)) * 2 - 1
          const pxc = cx + Math.cos(ang) * t * len + (rnd() - 0.5) * 9 * sc
          const pyc = cy + Math.sin(ang) * t * len + (rnd() - 0.5) * 9 * sc
          const r = (6 + rnd() * 8) * sc * (1 - 0.45 * Math.abs(t))
          const maxT = clamp(Math.round(r * 0.6), 2, CK)
          const ri = Math.ceil(r)
          for (let dy = -ri; dy <= ri; dy++) {
            for (let dx = -ri; dx <= ri; dx++) {
              const d2 = (dx * dx + dy * dy) / (r * r)
              if (d2 > 1) continue
              const tk = Math.max(1, Math.round(Math.sqrt(1 - d2) * maxT))
              const xx = (Math.round(pxc) + dx) & NCM
              const yy = (Math.round(pyc) + dy) & NCM
              const oo = (yy << NCSHIFT) | xx
              if (tk > (cloudN[oo] & 15)) cloudN[oo] = (rank << 4) | tk
            }
          }
        }
      }
      cloudBase.set(cloudN)
      cutHead = 0
      cutTail = 0
      return
    }
    cityParks = []
    cityRoofs = []

    if (starWars) {
      // Tatooine: continuous brown desert sand dunes & stepped sandstone mesas (zero water, zero vegetation, zero clouds)
      for (let y = 0; y < N; y++) {
        const row = y << NSHIFT
        const rowNW = ((y - 2) & NM) << NSHIFT
        const rowSE = ((y + 2) & NM) << NSHIFT
        const phaseBase = (y / N) * Math.PI * 10
        for (let x = 0; x < N; x++) {
          const o = row | x
          const e = E[o]
          const hs = hash8(o)
          const duneWave = 0.5 + 0.5 * Math.sin((x / N) * Math.PI * 22 + phaseBase + e * 6.5)
          const hVal = clamp(e * 0.74 + duneWave * 0.26, 0, 1)
          const g = E[rowNW | ((x - 2) & NM)] - E[rowSE | ((x + 2) & NM)]
          const lit = g < -0.006 || duneWave > 0.78
          const shaded = g > 0.006 || duneWave < 0.22
          if (hVal < 0.22) {
            heightMap[o] = 0
            matMap[o] = hs < 48 ? 5 : 4
          } else if (hVal < 0.72) {
            const lv = 1 + (((hVal - 0.22) / 0.5) * 7) | 0
            heightMap[o] = lv * 2
            matMap[o] = lit ? 8 : shaded ? 7 : hs < 26 ? 7 : hs > 236 ? 8 : 6
          } else if (hVal < 0.9) {
            const lv = 9 + (((hVal - 0.72) / 0.18) * 4) | 0
            heightMap[o] = 16 + (lv - 8) * 3
            matMap[o] = lit ? 14 : shaded ? 13 : hs < 28 ? 13 : 12
          } else {
            const lv = Math.min(15, 13 + (((hVal - 0.9) / 0.1) * 3) | 0)
            heightMap[o] = 16 + (lv - 8) * 3
            matMap[o] = shaded ? 16 : 15
          }
        }
      }
      // Spawn over low open desert flats
      spawnX = N / 2
      spawnY = N / 2
      for (let tries = 0; tries < 250; tries++) {
        const x = (rnd() * N) | 0
        const y = (rnd() * N) | 0
        if (heightMap[(y << NSHIFT) | x] <= 6) {
          spawnX = x
          spawnY = y
          break
        }
      }
      cloudN.fill(0)
      cloudBase.fill(0)
      cutHead = 0
      cutTail = 0
      return
    }

    // sea level from the wanted share of land
    const bins = new Uint32Array(1024)
    for (let o = 0; o < E.length; o++) bins[(E[o] * 1023) | 0]++
    const land = clamp(p.land, 0.02, 0.9)
    let acc = 0
    let sea = 1
    const target = (1 - land) * E.length
    for (let b = 0; b < 1024; b++) {
      acc += bins[b]
      if (acc >= target) { sea = (b + 1) / 1023; break }
    }
    const SAND = 0.012
    const span = Math.max(0.05, 1 - sea - SAND)

    for (let y = 0; y < N; y++) {
      const row = y << NSHIFT
      const rowNW = ((y - 2) & NM) << NSHIFT
      const rowSE = ((y + 2) & NM) << NSHIFT
      for (let x = 0; x < N; x++) {
        const o = row | x
        const e = E[o]
        const hs = hash8(o)
        const d = e - sea
        if (d < 0) {
          const dd = -d + (hs - 128) * 0.00004
          matMap[o] = dd > 0.07 ? 0 : dd > 0.03 ? 1 : dd > 0.008 ? 2 : 3
          heightMap[o] = 0
          continue
        }
        if (d < SAND) {
          matMap[o] = hs < 34 ? 5 : 4
          heightMap[o] = 0
          continue
        }
        const hr = (d - SAND) / span
        // terraces: 8 grass levels (2 px each), 4 rock levels and the snow cap (3 px each)
        let lv = hr < 0.5 ? 1 + ((hr * 16) | 0) : hr < 0.78 ? 9 + (((hr - 0.5) / 0.07) | 0) : 13 + (((hr - 0.78) / 0.09) | 0)
        if (lv > 15) lv = 15
        heightMap[o] = lv <= 8 ? lv * 2 : 16 + (lv - 8) * 3
        const g = E[rowNW | ((x - 2) & NM)] - E[rowSE | ((x + 2) & NM)]
        const lit = g < -0.007
        const shaded = g > 0.007
        if (lv >= 13) matMap[o] = shaded ? 16 : 15
        else if (lv >= 9) matMap[o] = lit ? 14 : shaded ? 13 : hs < 26 ? 13 : 12
        else matMap[o] = lit ? 8 : shaded ? 7 : hs < 22 ? 7 : hs > 240 ? 8 : 6
      }
    }

    // forests: little cones of leaves
    const STEP = 5
    for (let gy = 0; gy < N; gy += STEP) {
      for (let gx = 0; gx < N; gx += STEP) {
        const hs = hash8(gy * 977 + gx * 131 + 7)
        const cx = (gx + (hs & 3)) & NM
        const cy = (gy + ((hs >> 2) & 3)) & NM
        const o = (cy << NSHIFT) | cx
        const m = matMap[o]
        if (m < 6 || m > 8) continue
        const h0 = heightMap[o]
        if (h0 > 14) continue
        const f = E[(((cy + 613) & NM) << NSHIFT) | ((N - 1 - cx + 911) & NM)]
        const pr = (f - sea) * 30
        if (pr <= 0 || pr * 255 < hash8(o + 99)) continue
        const r = 2 + ((hs >> 4) & 1)
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > r + 0.3) continue
            const oo = (((cy + dy) & NM) << NSHIFT) | ((cx + dx) & NM)
            if (matMap[oo] < 4) continue
            const nh = h0 + 1 + Math.round((1 - dist / (r + 0.5)) * (r + 1))
            if (nh > heightMap[oo]) {
              heightMap[oo] = nh
              matMap[oo] = dist < 1.1 ? 9 : dist < r - 0.5 ? 10 : 11
            }
          }
        }
      }
    }

    // a start over open water next to land
    let best = -1
    for (let tries = 0; tries < 400; tries++) {
      const x = (rnd() * N) | 0
      const y = (rnd() * N) | 0
      const here = matMap[(y << NSHIFT) | x]
      if (here > 2) continue
      let landNear = 0
      for (let a = 0; a < 8; a++) {
        const xx = (x + Math.cos(a * 0.785) * 120) & NM
        const yy = (y + Math.sin(a * 0.785) * 120) & NM
        if (matMap[(yy << NSHIFT) | xx] >= 4) landNear++
      }
      if (landNear > best && landNear <= 5) { best = landNear; spawnX = x; spawnY = y }
    }

    // clouds: clusters of round puffs. Each cell holds (rank << 4) | thickness; a cloud shows
    // when its rank is under the cover setting, so the slider adds and removes whole clouds.
    cloudN.fill(0)
    for (let i = 0; i < 200; i++) {
      const rank = i & 15
      const cx = rnd() * NC
      const cy = rnd() * NC
      const sc = 0.6 + rnd() * rnd() * 1.25
      const ang = 0.35 + (rnd() - 0.5) * 1.3
      const len = (12 + rnd() * 24) * sc
      const puffs = 4 + ((rnd() * 7) | 0)
      for (let q = 0; q < puffs; q++) {
        const t = (q / (puffs - 1)) * 2 - 1
        const pxc = cx + Math.cos(ang) * t * len + (rnd() - 0.5) * 9 * sc
        const pyc = cy + Math.sin(ang) * t * len + (rnd() - 0.5) * 9 * sc
        const r = (6 + rnd() * 8) * sc * (1 - 0.45 * Math.abs(t))
        const maxT = clamp(Math.round(r * 0.6), 2, CK)
        const ri = Math.ceil(r)
        for (let dy = -ri; dy <= ri; dy++) {
          for (let dx = -ri; dx <= ri; dx++) {
            const d2 = (dx * dx + dy * dy) / (r * r)
            if (d2 > 1) continue
            const tk = Math.max(1, Math.round(Math.sqrt(1 - d2) * maxT))
            const xx = (Math.round(pxc) + dx) & NCM
            const yy = (Math.round(pyc) + dy) & NCM
            const oo = (yy << NCSHIFT) | xx
            if (tk > (cloudN[oo] & 15)) cloudN[oo] = (rank << 4) | tk
          }
        }
      }
    }
    cloudBase.set(cloudN)
    cutHead = 0
    cutTail = 0
  }

  // ── state
  let W = 0
  let H = 0
  let fullW = 0
  let fullH = 0
  let fb = new Uint32Array(0)
  let bytes = new Uint8ClampedArray(0)
  let fullFb = new Uint32Array(0)
  let fullBytes = new Uint8ClampedArray(0)
  let vpFb = new Uint32Array(0)
  let jetMask = new Uint8Array(0)
  let time = 0
  let introT = 0
  let soloPreLaunch = false
  let soloWorld: SoloWorldId = 'default'
  const isCityWorld = () => soloWorld === 'city' && !starWars && !eagleShield && !isMp() && !drill
  const cloudAltNow = () => clamp(Math.round((p.cloudHeight ?? 130) + (isCityWorld() ? 42 : 0)), 20, 240)
  const zTopNow = () => cloudAltNow() + CK
  const activeWeather = (): WeatherMode => {
    if (starWars) return 'calm'
    const w = p.weather
    return w === 'rainy' || w === 'thunderstorm' || w === 'tornado' ? w : 'calm'
  }
  const effectiveRankMax = () => {
    const base = Math.round(clamp(p.clouds, 0, 1) * 16)
    const w = activeWeather()
    if (w === 'thunderstorm' || w === 'tornado') return Math.max(base, 11)
    if (w === 'rainy') return Math.max(base, 9)
    return base
  }
  let spreadNow = p.spread
  let holding = false
  let holdT = 0
  let pointerOn = false
  let pointerX = 0
  let pointerY = 0
  let pointerIdle = 99
  let autoStunt = 6
  let burn = 0 // afterburner, eased in after the intro
  let boost = 0 // 0..1: how hard the thrusters are being pushed (hold)
  let boostKey = false
  let padThrust = 0 // 0..1: how far a game controller's trigger is squeezed
  let keyTurn = 0 // flying with the keys: −1 left … +1 right
  let keyClimb = 0 // −1 dive … +1 climb
  let keyMode = false // the keys fly the jet until the pointer moves again
  let climbV = 0 // how fast it is climbing, px per second (smoothed)
  let climbTilt = 0 // the jet's climb angle, which the chase camera leans with
  let climbCmd = 0 // the climb angle being asked for, rad (eased: the stick is not a switch)
  let climbNow = 0 // the angle it is really climbing at, rad
  let riseNow = 0 // how fast the lead jet is gaining height this moment, px per second
  let flipping = false // true while it is being flown right round by hand: on over the top, or on under
  let flipDir = 1 // … which way: 1 back over the top, -1 forward and under
  let energy = 1 // the jet's speed against what its engines give it: it gathers some in a dive and loses some in a climb
  let worldDirty = 0 // seconds until the world is rebuilt (waits for a slider to settle)
  let reseat = false
  let cam = { x: 0, y: 0, yaw: 0, alt: p.altitude } // what the view is centred on (yaw: the overhead heading)
  let follow = { x: 0, y: 0, alt: p.altitude } // the same point as it trails the jet; the cockpit locks on instead
  let jets = []
  let colY = new Int32Array(0) // per screen column: the highest row the ground has reached
  let zbuf = new Float32Array(0) // per pixel: how deep into the view the world is, so it can hide a jet behind it
  let jetZ = new Float32Array(0) // per pixel: nearest voxel depth within the jet currently being drawn
  // the cockpit view is drawn on a larger square sheet and then turned (the horizon rolls)
  let sheetSide = 0
  let sheet = new Uint32Array(0)
  let sheetMask = new Uint8Array(0)
  let sheetColY = new Int32Array(0)
  let sheetZ = new Float32Array(0)
  let pivotY = 0 // the screen row the cockpit view rolls about
  let turnY = 0 // the screen row this frame is turned about: that one in the cockpit, the jet's own from behind
  let cockpit = null
  let cockpitDue = 0.3 // seconds until the cockpit is (re)painted; it is done ahead of time, never mid-move
  let colLo = 0 // the columns and rows being drawn (all of them, except on the sheet)
  let colHi = 0
  let rowLo = 0
  let rowHi = 0
  let frameH = 0 // height of the frame on screen (H is the sheet's while the world is drawn on it)
  let backdrop = new Uint32Array(0) // what was behind a jet, kept while it fades in or out
  let sheetBackdrop = new Uint32Array(0)

  // the view: 0 = overhead, 1 = behind the jet, 2 = in the cockpit, and anywhere between while it moves
  const viewIndex = (v) => (v === 'cockpit' ? 2 : v === 'chase' ? 1 : 0)
  let viewTarget = viewIndex(p.view)
  // How much of each view the camera is in. Each weight glides to its goal through three soft
  // stages, so a change starts and ends gently, goes straight from any view to any other, and
  // can be redirected half-way without a jolt.
  let wChase = [0, 0, 0]
  let wCock = [0, 0, 0]
  wChase.fill(viewTarget === 1 ? 1 : 0)
  wCock.fill(viewTarget === 2 ? 1 : 0)
  let vC = wChase[2] // chase
  let vK = wCock[2] // cockpit (what is left over is the overhead view)
  let jetFade = 1 // how solid the leader is drawn: it fades out as the camera moves into it
  let camSpin = 0 // 1 while the camera is going round with a roll that began in the cockpit
  let chaseYaw = 0 // heading of the chase camera (lags the jet a little in turns)
  let yawDiff = 0 // how far the chase heading is from the overhead one, kept continuous
  let vQ = 0 // 1 / camera distance: 0 is the flat sprite-stack view
  let vTan = 1 // how steeply the camera looks down
  let vS = 1 // scale at the jet
  let vCx = 0 // where the jet sits on screen
  let vCy = 0
  let vCos = 1
  let vSin = 0
  let vYaw = 0
  let vIn = 0 // 0..1: how far into the cockpit the camera is
  const smoke = new Float32Array(SMOKE_N * SMOKE_F) // x, y, z, born, size, push x, push y, strength, life
  let smokeHead = 0
  let smokeClock = 0
  let vRoll = 0 // the camera's roll (cockpit only)
  let vSteerY = 0 // the screen row that means "hold this height" when pointing to climb or dive
  let vLean = 1 // how steeply the chase camera would look down if nothing were in its way
  let camFix = 0 // how far the chase camera is moved up or down to stay clear of hills and clouds, px
  let camFloor = 0 // the lowest the chase camera may sit right now, px
  let floorS = 0 // the lowest the jet may fly right now (the ground ahead plus clearance), smoothed
  let speedNow = p.speed

  // ── crash and ejection
  // Hold a dive into the ground and, a moment before the jet hits, the pilot is thrown clear:
  // his seat rockets him up, a parachute opens, a new jet slides in beneath him, he cuts the
  // parachute loose, drops into the cockpit, and the canopy closes over him.
  let ej = EJ_FLY
  let ejT = 0 // seconds since he left the jet
  let ejAt = 0 // ejT when the present stage began
  let ejHead = 0 // the heading the jet had
  let ejSpeed = 0 // how fast the new jet flies while it takes him aboard
  let meetT = 0 // ejT at which he lands in the new jet
  let hangZ = 0 // the height he would be hanging at, had he not let go: the jet flies up to just under it
  let riseV = 0 // how fast the new jet is climbing or sinking, kept so that it levels off gently
  let kick = 0 // 1 → 0: the push of the thrusters as the jet flies off with him
  let handed = 0 // 0..1: how far the camera has left the pilot for the jet that is coming for him
  let centred = 0 // 0..1: how far the frame has moved from the flying one (jet low) to the rescue's (middle)
  let rig = 0 // 0..1: how much room the frame is leaving above the pilot for his parachute
  let dropZ = 0 // how far above the seat he was when he cut the parachute
  let diveHold = 0 // seconds a dive has been held against the safe height
  let safeT = 0 // seconds after a pick-up during which the jet will not crash again
  let speedEase = 1 // the new jet gathers speed again afterwards
  let cine = 0 // 0..1: how far the camera has moved round to watch
  let wide = 0 // 0..1: how far it has drawn back, to keep the pilot and the crash in one picture
  let near = 0 // 0..1: how far it has come in on the pilot under his parachute, so he can be seen
  let shake = 0 // how hard the picture shakes (an explosion)
  let flash = 0 // 1 → 0: the light of an explosion over the whole frame
  let wreck = null // the jet he left, until it meets the ground
  let wreckVz = 0
  const pilot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, swing: 0, swingV: 0 }
  const ghost = makeJet(0, 0, 0, 0) // stands in for a jet while he has none: the camera follows it
  const seat = { x: 0, y: 0, z: 0 }
  const chute = { on: false, open: 0, free: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }
  const boom = { on: false, wet: false, t: 0, x: 0, y: 0, z: 0, puff: 0 }
  const debris = new Float32Array(DEBRIS_N * DEBRIS_F).fill(-1)
  let debrisHead = 0
  // the cannon and the missiles
  const shots = new Float32Array(SHOT_N * SHOT_F).fill(-1e9)
  let shotHead = 0
  // the spent cases the guns throw out: they fall away behind and below, turning over
  const cases = new Float32Array(CASE_N * CASE_F).fill(-1e9)
  let caseHead = 0
  let firing = false // the trigger is held
  // what is left to fire: rounds in the cannon, missiles on the rails. Once either has run out it
  // is a while reloading (the seconds of that still to go; 0 while it is not)
  let roundsLeft = 0
  let gunLoad = 0
  let missilesLeft = 0
  let missileLoad = 0
  const ammoOut = { rounds: 0, roundsMax: 0, gunLoad: 0, missiles: 0, missilesMax: 0, missileLoad: 0 }
  let gunDue = 0 // seconds until the next round
  let gunSide = 1 // the rounds leave one side of the nose, then the other
  let muzzleL = 0 // 1 → 0: the flash at each gun's muzzle
  let muzzleR = 0
  // (a missile: where it is, the way it points, how fast it flies that way, how fast it is still
  // dropping from the wing, and which enemy it is after, if any)
  const missiles = Array.from({ length: MISSILE_N }, () => ({ on: false, lit: false, sure: false, t: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, s: 0, drop: 0, target: -1, puff: 0, rooster: false, nighthawk: false, af1: false, targetHeli: false, targetMonster: '' as '' | 'godzilla' | 'kong', flare: -1 }))
  let missileSide = 1 // … and the missiles one wing, then the other
  let missileWait = 0 // seconds until the next may go
  const blasts = Array.from({ length: BLAST_N }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, wet: false, size: 1 }))
  // the enemy: jets that wander the sky near the player (0 flying, 1 shot down and falling, 2 gone: another is on its way)
  // (… atk: it is after the player; atkT: seconds until it changes its mind; burst, due, cool: its gun)
  const foes = []
  let hull = HULL // how many more hits the player's jet will take
  let hullT = 99 // seconds since it was last hit (left alone a while, it is patched up)
  let truce = 0 // seconds the enemy holds its fire: while the pilot has no jet, and a little after
  let foeGun = 0 // 0..1: how loud the enemy's guns are from here
  let burning = false // the jet the pilot left was shot down: it falls on fire
  let hurtDue = 0
  // the enemy's missiles (lost: thrown off, it flies on blind for a moment and goes off)
  const inbound = Array.from({ length: 4 }, () => ({ on: false, lost: false, from: -1, flare: -1, t: 0, lostT: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, s: 0, puff: 0, targetRooster: false, targetNighthawk: false, targetAf1: false, targetPlayer: 0, fromStarscream: false, fromMegatron: false }))
  let foeMissileWait = 16 // seconds until the enemy may fire another
  let starscreamTriggeredStreak = 0
  let starscreamActiveTier: (typeof STARSCREAM_TIERS)[number] = STARSCREAM_TIERS[0]
  const starscreamTierForStreak = (s: number) => {
    let match: (typeof STARSCREAM_TIERS)[number] | null = null
    for (const t of STARSCREAM_TIERS) if (s >= t.streak) match = t
    return match
  }
  const starscreamHullMax = () => clamp(Math.round(starscreamActiveTier.health + ((p.starscreamHealth ?? 15) - 15)), 1, 60)
  const starscreamSpeedNow = () => clamp(starscreamActiveTier.speed + ((p.starscreamSpeed ?? 92) - 92), 40, 300)
  const starscreamBoostNow = () => clamp(starscreamActiveTier.boost + ((p.starscreamBoost ?? 1.1) - 1.1), 1, 4)
  const starscreamAggroNow = () => clamp(starscreamActiveTier.aggression + ((p.starscreamAggression ?? 2) - 2), 1, 25)
  const starscreamGunDmgNow = () => clamp(starscreamActiveTier.gunDamage + ((p.starscreamGunDamage ?? 1.3) - 1.3), 0.5, 16)
  const starscreamMissileDmgNow = () => clamp(starscreamActiveTier.missileDamage + ((p.starscreamMissileDamage ?? 1.4) - 1.4), 1, 16)
  let starscreamAlertId = 0
  let starscreamMissileCd = 0
  let megatronTriggeredStreak = 0
  let megatronActiveTier: (typeof MEGATRON_TIERS)[number] = MEGATRON_TIERS[0]
  const megatronTierForStreak = (s: number) => {
    let match: (typeof MEGATRON_TIERS)[number] | null = null
    for (const t of MEGATRON_TIERS) if (s >= t.streak) match = t
    return match
  }
  const megatronHullMax = () => megatronActiveTier.health
  const megatronSpeedNow = () => megatronActiveTier.speed
  const megatronBoostNow = () => megatronActiveTier.boost
  const megatronAggroNow = () => megatronActiveTier.aggression
  const megatronGunDmgNow = () => megatronActiveTier.gunDamage
  const megatronMissileDmgNow = () => megatronActiveTier.missileDamage
  let megatronAlertId = 0
  let megatronMissileCd = 0
  let megatronHitT = 99
  let roosterMissileCd = 0 // seconds until Rooster may fire another missile
  let roosterJet = null // Rooster, an independent allied jet (not a wingman)
  let roosterAlive = false
  let roosterTriggeredStreak = 0
  let roosterActiveTier: (typeof ROOSTER_TIERS)[number] = ROOSTER_TIERS[0]
  let roosterTimer = 0
  let roosterDowned = false
  const roosterTierForStreak = (s: number) => {
    let match: (typeof ROOSTER_TIERS)[number] | null = null
    for (const t of ROOSTER_TIERS) if (s >= t.streak) match = t
    return match
  }
  const roosterHullMax = () => roosterActiveTier.health
  const roosterSpeedNow = () => roosterActiveTier.speed
  const roosterBoostNow = () => roosterActiveTier.boost
  const roosterAggroNow = () => roosterActiveTier.aggression
  const roosterGunDmgNow = () => roosterActiveTier.gunDamage
  const roosterMissileDmgNow = () => FOE_MISSILE_HIT * roosterActiveTier.missileDamage
  let roosterAlertId = 0
  let roosterHitT = 99
  let roosterGunCool = 0
  let roosterGunBurst = 0
  let roosterGunDue = 0
  let roosterGunSide = 1
  let roosterRiseNow = 0
  let nighthawkMissileCd = 0
  let nighthawkJet = null
  let nighthawkAlive = false
  let nighthawkTriggeredStreak = 0
  let nighthawkActiveTier: (typeof NIGHTHAWK_TIERS)[number] = NIGHTHAWK_TIERS[0]
  let nighthawkTimer = 0
  let nighthawkDowned = false
  const nighthawkTierForStreak = (s: number) => {
    let match: (typeof NIGHTHAWK_TIERS)[number] | null = null
    for (const t of NIGHTHAWK_TIERS) if (s >= t.streak) match = t
    return match
  }
  const nighthawkHullMax = () => nighthawkActiveTier.health
  const nighthawkSpeedNow = () => nighthawkActiveTier.speed
  const nighthawkBoostNow = () => nighthawkActiveTier.boost
  const nighthawkAggroNow = () => nighthawkActiveTier.aggression
  const nighthawkGunDmgNow = () => nighthawkActiveTier.gunDamage
  const nighthawkMissileDmgNow = () => FOE_MISSILE_HIT * nighthawkActiveTier.missileDamage
  let nighthawkAlertId = 0
  let nighthawkHitT = 99
  let nighthawkGunCool = 0
  let nighthawkGunBurst = 0
  let nighthawkGunDue = 0
  let nighthawkGunSide = 1
  let nighthawkRiseNow = 0
  const af1HullMax = () => clamp(Math.round(p.af1Health ?? 25), 1, 40)
  const af1FlightDuration = () => clamp(Number(p.af1FlightTime ?? 5), 1, 15) * 60
  let eagleShield = false
  let eagleDuration = 300
  let eagleTimeLeft = 300
  let eagleOutcome = 'active' // 'active' | 'won' | 'lost'
  let eagleKills = 0
  let af1Heading = 0.9
  let af1HitT = 99
  let af1Hits = 0
  let af1Jet = null
  let af1Alive = false
  // surface-to-air missile sites on land, and the missiles they fire
  const samSites = []
  let samSitesSeed = -1
  let samSitesLand = -1
  const samInbound = Array.from({ length: 8 }, () => ({ on: false, lost: false, flare: -1, t: 0, lostT: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, s: 0, puff: 0, targetRooster: false, targetNighthawk: false, targetAf1: false, targetPlayer: 0 }))
  let samFireTimer = 0
  // decoy flares: a set leaves the underside of the jet in quick succession, burns bright for a
  // moment and falls away, and a missile that sees one goes for it instead of the jet
  const flares = Array.from({ length: FLARE_SLOTS }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, puff: 0 }))
  const enemyFlares = Array.from({ length: FLARE_SLOTS }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, puff: 0 }))
  const roosterFlares = Array.from({ length: FLARE_SLOTS }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, puff: 0 }))
  let roosterFlareSide = 1
  let roosterFlareSets = FLARE_SETS
  let roosterFlareLoad = 0
  let roosterFlareDue = 0
  let roosterFlareGap = 0
  let roosterFlareWave = 0
  let roosterFlareCd = 0
  const nighthawkFlares = Array.from({ length: FLARE_SLOTS }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, puff: 0 }))
  let nighthawkFlareSide = 1
  let nighthawkFlareSets = FLARE_SETS
  let nighthawkFlareLoad = 0
  let nighthawkFlareDue = 0
  let nighthawkFlareGap = 0
  let nighthawkFlareWave = 0
  let nighthawkFlareCd = 0
  let flareSide = 1 // (they go out under one wing root, then the other)
  let flareSets = FLARE_SETS // salvos still in the dispenser
  let flareLoad = 0 // seconds still to go before another set is ready
  let flareDue = 0 // flares of the set being fired that have still to leave
  let flareGap = 0 // seconds to the next flare of the set
  let flareWave = 0 // which set it is, so each salvo falls a little differently
  const flareOut = { left: FLARE_SETS, max: FLARE_SETS, load: 0 }
  let decoys = 0 // missiles that have gone for a flare
  let threatT = 99 // seconds until the nearest of them arrives (99: none is coming)
  let threatFrom = 0 // … and where it is coming from, measured round from dead ahead, rad
  let evades = 0 // missiles thrown off so far
  // a missile thrown off: time slows as it goes by (measured by the clock, which does not slow)
  let slowT = 0 // seconds of it left
  let slowAmt = 0 // 0..1: how far into it things are, eased in and out
  // … and a missile fired in that moment is a counter-attack: three, one after another, at whoever fired
  let counterT = 0 // seconds left in which to fire it
  let counterFoe = -1 // who fired the missile that was thrown off
  let volley = 0 // missiles of a counter-attack still to leave
  let volleyDue = 0
  let volleyAt = -1 // … and who they are for
  let counters = 0 // counter-attacks made so far
  let inCloud = false // the lead jet is in a cloud
  let mist = 0 // 0..1: cloud over the cockpit's glass
  let vapourDue = 0
  let lockOn = -1 // the enemy in the sights: being locked on to, or locked
  let lockP2 = false // true when P1 is locking onto Player 2 in local MP
  let lockHeli = false // true when P1 is locking onto the AI helicopter
  let lockGz = false // true when P1 is locking onto Godzilla in City world
  let lockKong = false // true when P1 is locking onto King Kong in City world
  let lockT = 0 // … and for how long it has been held there
  let kills = 0
  let roosterKills = 0
  let roosterDeaths = 0
  let roosterHp = ROOSTER_HULL
  let nighthawkKills = 0
  let nighthawkDeaths = 0
  let nighthawkHp = NIGHTHAWK_TIERS[0].health
  let af1Hp = af1HullMax()
  let deaths = 0
  let streak = 0
  let drill = ''
  let hands = false // the player is flying the jet himself (not the autopilot)

  // ── Local & Online Multiplayer (shared world)
  let localMp = false
  let onlineMode = 'none' // 'none' | 'server'
  let batwing = false
  let xjet = false
  let starWars = false
  let starWarsTime = 0
  let starWarsKills = 0
  let starWarsOutcome = 'active' // 'active' | 'lost'
  let gunQuad = 0
  const isMp = () => localMp || onlineMode !== 'none'
  const isLocalMp = () => localMp && onlineMode === 'none'
  const activeTod = () => (starWars ? 'sunset' : batwing && !isMp() ? 'night' : xjet && !isMp() ? 'sunset' : p.timeOfDay)
  const playerHullMax = () => ((batwing || xjet) && !isMp() && !starWars ? 30 : HULL)
  const isSplit = () => localMp && onlineMode === 'none'
  const killGoal = () => Math.max(1, Math.round((onlineMode !== 'none' ? p.onlineKillGoal : p.mpKillGoal) || 15))
  let mpWinner = 0 // 0 ongoing, 1 P1 wins, 2 P2 wins
  let mpP1Alive = true
  let mpP1RespawnT = 0
  let mpP1CounterIsP2 = false
  let mpP1VolleyP2 = false
  let camOwnerJet = null
  const srvPlayers = []
  let srvOwnPlayerId = 0
  let srvLockTargetType = -1
  let srvLockTargetId = -1
  let srvServerRollQueued = false
  const p2 = {
    jet: makeJet(0, 0, p.altitude, 0),
    alive: false,
    respawnT: 0,
    truce: 3,
    kills: 0,
    deaths: 0,
    hull: HULL,
    hullT: 99,
    hurtDue: 0,
    firing: false,
    keyTurn: 0,
    keyClimb: 0,
    boostKey: false,
    padThrust: 0,
    remoteFlown: false,
    remoteCommit: false,
    boost: 0,
    speedEase: 1,
    speedNow: p.speed,
    energy: 1,
    climbV: 0,
    climbTilt: 0,
    climbCmd: 0,
    climbNow: 0,
    riseNow: 0,
    flipping: false,
    flipDir: 1,
    floorS: 0,
    safeT: 0,
    diveHold: 0,
    roundsLeft: 0,
    gunLoad: 0,
    missilesLeft: 0,
    missileLoad: 0,
    gunDue: 0,
    gunSide: 1,
    muzzleL: 0,
    muzzleR: 0,
    missileSide: 1,
    missileWait: 0,
    flareSets: FLARE_SETS,
    flareLoad: 0,
    flareDue: 0,
    flareGap: 0,
    flareWave: 0,
    flareSide: 1,
    flares: Array.from({ length: FLARE_SLOTS }, () => ({ on: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: 0, puff: 0 })),
    threatT: 99,
    threatFrom: 0,
    slowT: 0,
    counterT: 0,
    counterFoe: -1,
    counterIsP1: false,
    volley: 0,
    volleyDue: 0,
    volleyAt: -1,
    volleyP1: false,
    lockOn: -1,
    lockP1: false,
    lockHeli: false,
    lockT: 0,
    viewTarget: viewIndex(p.view),
    wChase: [0, 0, 0],
    wCock: [0, 0, 0],
    vC: 0,
    vK: 0,
    jetFade: 1,
    camSpin: 0,
    chaseYaw: 0,
    yawDiff: 0,
    cam: { x: 0, y: 0, yaw: 0, alt: p.altitude },
    follow: { x: 0, y: 0, alt: p.altitude },
    camFix: 0,
    camFloor: 0,
    vQ: 0,
    vTan: 1,
    vLean: 1,
    vS: 1,
    vCx: 0,
    vCy: 0,
    vSteerY: 0,
    vRoll: 0,
    vYaw: 0,
    vCos: 1,
    vSin: 0,
    vIn: 0,
    mist: 0,
    cockpit: null,
    cockpitDue: 0.3,
    headX: 0,
    headY: 0,
    headVX: 0,
    headVY: 0,
    shake: 0,
    flash: 0,
    wreck: null,
    wreckVz: 0,
    burning: false,
    boom: { on: false, wet: false, t: 0, x: 0, y: 0, z: 0, puff: 0 },
    ammoOut: { rounds: 0, roundsMax: 0, gunLoad: 0, missiles: 0, missilesMax: 0, missileLoad: 0 },
    flareOut: { left: FLARE_SETS, max: FLARE_SETS, load: 0 },
    warn: false,
    inCloud: false,
    spray: 0,
    sprayDue: 0,
    foeGun: 0,
    audio: { boost: 0, speed: 1, cockpit: 0, jet: 1, air: 0, alarm: 0, spray: 0, gun: 0, foeGun: 0, starWars: false, lock: 0, cloud: 0, threat: 0, slow: 0 },
  }
  p2.jet.p2 = true
  p2.wChase.fill(p2.viewTarget === 1 ? 1 : 0)

  const HELI_RENDER_SCALE = 0.54
  const heli = {
    active: false,
    state: 'fly' as 'fly' | 'approach' | 'landed' | 'takeoff' | 'down' | 'dead',
    x: 0,
    y: 0,
    z: 60,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    yawRate: 0,
    stunt: -1,
    rotorAngle: 0,
    tailRotorAngle: 0,
    rotorRpm: 1,
    hp: 5,
    maxHp: 5,
    wpX: 0,
    wpY: 0,
    wpZ: 68,
    cruiseTimer: 16,
    landTimer: 0,
    respawnTimer: 0,
    stateTime: 0,
    smokeDue: 0,
    seed: 1,
  }
  function heliRand() {
    heli.seed = (Math.imul(heli.seed, 1664525) + 1013904223) >>> 0
    return heli.seed / 4294967296
  }
  p2.wCock.fill(p2.viewTarget === 2 ? 1 : 0)
  p2.vC = p2.wChase[2]
  p2.vK = p2.wCock[2]
  // what the player has done so far and how things stand, for the tutorial to tick off
  const did = {
    rolls: 0, back: 0, fwd: 0, rounds: 0, launched: 0, downed: 0, struck: 0, evades: 0, counters: 0,
    yaw: 0, z: 0, height: 0, boost: 0, lock: 0, threat: 99, hands: false, out: false, counterOpen: false, foe: false, gunDry: false, missilesDry: false,
  }
  let blastHead = 0
  // a jet low over the sea tears a wake out of it: two lines of foam that spread and fade, and spray
  const wake = new Float32Array(WAKE_N * WAKE_F).fill(-1e9)
  let wakeHead = 0
  let wakeDue = 0 // px a jet has still to fly before its next mark
  let sprayDue = 0
  let spray = 0 // 0..1: how hard the lead jet is tearing at the water (for the sound)
  // what there is to hear: the things that have just happened, and how things stand
  const heard = []
  const sound = (name, ch = 0) => {
    if (onlineMode === 'server') {
      if ((ch === 0 || ch === 1) && heard.length < 24) heard.push({ name, ch: 0 })
      return
    }
    if (heard.length < 24) heard.push({ name, ch })
  }
  const weatherFx = createWeatherFX()

  const godzillaHullMax = () => clamp(Math.round(p.godzillaHealth ?? 1000), 50, 2000)
  const godzillaVoxelScale = () => (110.5 / GZ_BASE_HEIGHT_VOX) * clamp(p.godzillaSize ?? 1.4, 1, 7)
  const godzilla = {
    active: false,
    state: 'dead' as 'idle' | 'roam' | 'scream' | 'charge' | 'beam' | 'dead',
    x: 0,
    y: 0,
    z: 2,
    homeX: 0,
    homeY: 0,
    yaw: 0,
    headPitch: 0.22,
    jawOpen: 0.16,
    hp: 1000,
    maxHp: 1000,
    stateTimer: 0,
    screamCooldown: 5.5,
    attackCooldown: 4.5,
    walkPhase: 0,
    chargeGlow: 0,
    beamActive: false,
    beamT: 0,
    beamFx: 0,
    beamFy: -1,
    beamFz: 0.25,
    beamEndX: 0,
    beamEndY: 0,
    beamEndZ: 40,
    beamHits: new Set<string>(),
    targetKind: '' as '' | 'player' | 'foe' | 'heli' | 'rooster' | 'nighthawk',
    targetIdx: -1,
    respawnTimer: 0,
    seed: 9173,
  }
  function gzRand() {
    godzilla.seed = (Math.imul(godzilla.seed, 1664525) + 1013904223) >>> 0
    return godzilla.seed / 4294967296
  }

  const KINGKONG_VOXEL_SCALE = 1.35
  const kingKong = {
    active: false,
    state: 'dead' as 'idle' | 'chestBeat' | 'slam' | 'dead',
    x: 0,
    y: 0,
    z: 30,
    yaw: 0,
    hp: 200,
    maxHp: 200,
    animT: 0,
    stateTimer: 4,
    slamFired: false,
    respawnTimer: 0,
    seed: 5150,
  }
  function kkRand() {
    kingKong.seed = (Math.imul(kingKong.seed, 1664525) + 1013904223) >>> 0
    return kingKong.seed / 4294967296
  }

  const audio = { boost: 0, speed: 1, cockpit: 0, jet: 1, air: 0, alarm: 0, spray: 0, gun: 0, foeGun: 0, starWars: false, lock: 0, cloud: 0, threat: 0, slow: 0, storm: 0 }
  let warn = false // true while a dive is being pushed past the safe height
  /** what the camera follows: the jet, or the pilot while he is out of one */
  /** where the pilot is: his jet, or the stand-in for him while he is out of one */
  const pilotAt = () =>
    camOwnerJet === p2.jet
      ? p2.alive
        ? p2.jet
        : p2.wreck || p2.jet
      : (isMp() && !mpP1Alive) || (starWars && starWarsOutcome === 'lost')
        ? wreck || jets[0]
        : ej !== EJ_FLY && handed < 1
          ? ghost
          : jets[0]
  /** what the camera follows */
  const focus = () => pilotAt()
  // the pilot's head, swaying with the flying (design pixels; right and down are positive)
  let headX = 0
  let headY = 0
  let headVX = 0
  let headVY = 0
  // Smooth flames are not drawn into the picture: the fire layer over it draws them. For each:
  // nozzle x y, a point straight behind it x y, tip x y (frame px), radius at the nozzle,
  // how much larger things are at the tip, thrust 0..1, strength 0..1, how much of the nozzle,
  // middle and tip can be seen, which flame it is, the afterburner setting, and its true
  // length in nozzle radii.
  const flameData = new Float32Array(FLAME_MAX * FLAME_F)
  const flameOut = { count: 0, data: flameData }
  const flameSeen = new Float32Array(FLAME_MAX * 3).fill(1)
  const flameV = [0, 0, 0]

  /**
   * How a camera goes right round with the jet in a loop. This picture can be turned to face any
   * way and rolled to any angle, but it cannot look straight up or straight down: only so far
   * (TILT). So the camera's own tilt follows the nose exactly in ordinary flying and eases up to
   * that limit as the nose comes to the vertical, never stopping on the way; and at the vertical
   * itself, where looking up one way is the same as looking up the other way upside down, it
   * changes over to that: facing back the way it came, rolled right over. From there it comes
   * down the far side just as it went up.
   * Sets `lean`: the angle to look up at, what to add to the heading and the roll, and how far
   * the tilt has been eased off the nose's own angle (0 not at all … 1 at the vertical).
   */
  const lean = { pitch: 0, yaw: 0, roll: 0, eased: 0 }
  function leanOf(nose, limit) {
    const up = Math.PI / 2
    const a = Math.abs(nose)
    const over = a > up
    const n = over ? Math.PI - a : a
    lean.eased = Math.pow(n / up, up / (up - limit))
    const tilt = n - (up - limit) * lean.eased
    lean.pitch = (nose < 0 ? -1 : 1) * tilt
    lean.yaw = over ? Math.PI : 0
    lean.roll = over ? Math.PI : 0
  }
  /** the overhead view's scale: 1 near the ground, and the higher the jet flies the more of the map there is to see */
  const highUp = () => 1 / (1 + Math.max(0, cam.alt - 170) / 1500)
  /** 0..1: how far the cockpit has slid into place round the camera */
  function cockpitIn() {
    const u = clamp((vK - 0.16) / 0.84, 0, 1)
    return u * u * u * (u * (u * 6 - 15) + 10)
  }

  function updateView() {
    const sc = jetSize()
    const lead = focus()
    const top = 1 - vC - vK
    const jolt = shake > 0 ? shake * 3.2 * clamp(p.shake, 0, 3) : 0
    vCx = (W >> 1) + Math.round(Math.sin(time * 91) * jolt)
    vIn = vK
    cam.x = follow.x
    cam.y = follow.y
    cam.alt = follow.alt
    if ((vC === 0 && vK === 0) || !lead) {
      // the plain overhead view, exactly
      vQ = 0
      vTan = 1
      vLean = 1
      vS = highUp()
      vCy = H >> 1
      vSteerY = vCy
      vRoll = 0
      jetFade = 1
      vYaw = cam.yaw
    } else {
      // Each view is a camera pose; the frame shows a blend of the three.
      // chase: behind the jet (under boost it closes in a little, which widens the view)
      // (while the pilot is out of the jet it also draws back and lifts, to take everything in)
      const dist = clamp(p.chaseDistance, 1, 8) * JET_L * sc * (1 - 0.16 * boost) * (1 + 0.2 * cine)
      const zoom = Math.max(1, (clamp(p.chaseSize, 0.05, 0.6) * W) / (JET_W * sc)) * (1 - 0.16 * cine - 0.36 * wide) * (1 + clamp(p.ejectZoom, 0, 2) * near)
      // cockpit: at the pilot's eyes, looking at a point ahead of the nose
      const focalIn = W * 0.6 * (1 - 0.1 * boost)
      // (the cockpit goes right round with the jet in a loop: see leanOf. The camera behind it stays
      // the right way up and watches it go round, looking up as it climbs and down as it dives.)
      const with3d = vK > 0.5 && ej === EJ_FLY ? 1 : 0
      const limit = TILT_IN
      leanOf(wrapAngle(lead.pitch), limit)
      const nose = lean.pitch
      let ahead = COCKPIT_LOOK * vK * Math.max(0.05, Math.cos(nose))
      // (diving through the vertical, the cockpit's camera is drawn back until the ground in the
      // middle of the frame is the ground right under the jet: it is then the same ground whichever
      // way round the camera is, so nothing jumps as it changes over)
      if (nose < 0) ahead -= lean.eased * vK * (Math.max(0, lead.z - groundAt(lead.x, lead.y)) / Math.tan(-nose))
      const sn = Math.sin(lead.yaw - lean.yaw * with3d)
      const cs = Math.cos(lead.yaw - lean.yaw * with3d)
      cam.x += (lead.x + sn * ahead - follow.x) * vK
      cam.y += (lead.y - cs * ahead - follow.y) * vK
      cam.alt += (lead.z + COCKPIT_EYE * sc - follow.alt) * vK
      vQ = vC / dist + vK / COCKPIT_LOOK
      vS = Math.exp(top * Math.log(highUp()) + vC * Math.log(zoom) + vK * Math.log(focalIn / COCKPIT_LOOK))
      // how steeply it looks down: 45° overhead, the chase angle behind, level in the cockpit.
      // The chase camera drops behind the jet as it climbs and rises over it as it dives, and
      // camFix lifts or lowers it to stay clear of the hills and out of the cloud layer.
      const angle = (45 * top + (clamp(p.chaseAngle, 2, 40) + 19 * cine) * vC) * (Math.PI / 180)
      // (the chase camera drops behind and looks up the sky as the jet climbs, and over it as it dives)
      const up = TILT * Math.sin(lead.pitch) // (level again when the jet is on its back at the top of a loop)
      vLean = Math.tan(clamp(angle - up * vC * (1 - cine), -1.2, 1.2))
      const free = 1 - vK
      vTan = Math.max(vLean + camFix * vQ * free, (camFloor - cam.alt) * vQ * free, (2 - cam.alt) * vQ)
      // where the jet (or, in the cockpit, the horizon) sits in the frame; a climb drops the horizon
      const focal = vS / vQ
      // (flying, the jet sits low in the frame, to see ahead; a rescue is framed in the middle of it,
      // with the pilot low only by as much as his parachute stands above him)
      const room = Math.min(H * 0.16, rig * 0.36 * (hemAbove() + 9.5 * CHUTE * sc) * vS)
      const cyChase = (H >> 1) + H * ((0.14 + 0.07 * cine) * (1 - centred) + 0.02 * centred - 0.03 * boost) + room
      const cyIn = pivotY + focal * Math.tan(clamp(nose, -limit, limit))
      vCy = top * (H >> 1) + vC * cyChase + vK * cyIn
      vSteerY = top * (H >> 1) + vC * cyChase + vK * H * 0.34
      // in the cockpit the view rolls and turns exactly with the jet
      // (a full roll is followed either all the way round or not at all, so it always ends level)
      vRoll = lead.roll * vK + spinOf(lead) * camSpin + lean.roll * with3d
      const behind = cam.yaw + yawDiff
      vYaw = cam.yaw + yawDiff * (vC + vK) + wrapAngle(-lead.yaw - behind) * vK + lean.yaw * with3d
      // the jet fades away as the camera moves into it
      const f = clamp((vK - 0.12) / 0.4, 0, 1)
      jetFade = 1 - f * f * (3 - 2 * f)
    }
    if (jolt > 0) vCy += Math.round(Math.cos(time * 77) * jolt)
    vCos = Math.cos(vYaw)
    vSin = Math.sin(vYaw)
  }

  /** how long the afterburner flames are, in jet pixels (before the flicker) */
  function flameLength(b = boost) {
    return (0.07 + 0.17 * p.afterburner) * JET_L * burn * clamp(1.6 - spreadNow * 0.6, 0, 1) * (1 + 1.6 * b)
  }
  /** how far the flames bend: the exhaust trails round the inside of a turn */
  function flameBend(j = jets[0]) {
    return j ? clamp(j.yawRate / Math.max(0.1, p.agility), -1, 1) * 0.36 : 0
  }
  /** how far through a full roll a jet is, as an angle (0 when it is not rolling) */
  function spinOf(j) {
    if (j.stunt < 0 || j.stuntDelay > 0) return 0
    const t = j.stunt
    return j.stuntDir * Math.PI * 2 * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
  }
  /** how far round a loop a jet is, rad (0 when it is not in one): slow into it, quickest over the top, slow out */
  function loopOf(j) {
    if (j.loop < 0 || j.loopDelay > 0) return 0
    return j.loopDir * (Math.PI * 2 * j.loop - Math.sin(Math.PI * 2 * j.loop))
  }
  /** a jet's bank angle, including any roll it is half-way through */
  function rollOf(j) {
    return j.roll + spinOf(j)
  }
  const groundAt = (x, y) => heightMap[(((y | 0) & NM) << NSHIFT) | ((x | 0) & NM)]
  const matAt = (x, y) => matMap[(((y | 0) & NM) << NSHIFT) | ((x | 0) & NM)]
  /** the tallest ground under a jet and along the next stretch of its path */
  function groundAhead(j, speed) {
    const sn = Math.sin(j.yaw)
    const cs = Math.cos(j.yaw)
    let top = 0
    for (let i = 0; i <= 4; i++) {
      const d = speed * 0.16 * i
      for (let side = -1; side <= 1; side++) {
        const h = groundAt(j.x + sn * d + cs * side * 7, j.y - cs * d + sn * side * 7)
        if (h > top) top = h
      }
    }
    return top
  }

  const jetSize = () => clamp(p.jetScale || 1, 0.4, 2)
  const af1Size = () => jetSize() * clamp(p.af1JetScale ?? 1, 0.5, 3)
  const formX = () => JET_W * 1.2 * jetSize() + 2
  const formY = () => JET_L * 0.74 * jetSize()

  function applyPlayerModelToJet(j) {
    if (!j) return j
    j.f22 = false
    j.starscream = false
    j.xjet = false
    j.batwing = false
    j.nighthawk = false
    j.megatron = false
    j.tie = false
    j.xwing = false
    if (starWars) {
      j.xwing = true
      return j
    }
    if (!isMp()) {
      if (batwing) { j.batwing = true; return j }
      if (xjet) { j.xjet = true; return j }
    }
    if (playerModel === 'f22') j.f22 = true
    else if (playerModel === 'xjet') j.xjet = true
    else if (playerModel === 'batwing') j.batwing = true
    else if (playerModel === 'nighthawk') j.nighthawk = true
    else if (playerModel === 'starscream') j.starscream = true
    else if (playerModel === 'megatron') j.megatron = true
    else if (playerModel === 'tie') j.tie = true
    else if (playerModel === 'xwing') j.xwing = true
    return j
  }

  function resetFlight() {
    const yaw = 0.9
    jets = [applyPlayerModelToJet(makeJet(spawnX, spawnY, p.altitude, yaw))]
    cam.x = follow.x = spawnX
    cam.y = follow.y = spawnY
    cam.yaw = -yaw * p.cameraFollow
    cam.alt = follow.alt = p.altitude
    camFix = 0
    camFloor = 0
    floorS = 0
    chaseYaw = -yaw
    yawDiff = wrapAngle(chaseYaw - cam.yaw)
    introT = p.intro ? 0 : 99
    burn = p.intro ? 0 : 1
    autoStunt = 7
    climbV = 0
    climbTilt = 0
    boost = 0
    ej = EJ_FLY
    wreck = null
    chute.on = false
    boom.on = false
    debris.fill(-1)
    cine = 0
    wide = 0
    near = 0
    flash = 0
    kick = 0
    handed = 0
    centred = 0
    rig = 0
    shake = 0
    speedEase = 1
    climbCmd = 0
    climbNow = 0
    flipping = false
    energy = 1
    diveHold = 0
  }
  function allyJet(ally) {
    if (ally === 'rooster') return roosterAlive ? roosterJet : null
    if (ally === 'nighthawk') return nighthawkAlive ? nighthawkJet : null
    return null
  }
  function nearerAlly(x, y) {
    if (isMp()) return null
    const lead = jets[0]
    let best = null
    let bd = Math.hypot(lead.x - x, lead.y - y)
    if (roosterAlive && roosterJet) {
      const d = Math.hypot(roosterJet.x - x, roosterJet.y - y)
      if (d < bd) { bd = d; best = 'rooster' }
    }
    if (nighthawkAlive && nighthawkJet) {
      const d = Math.hypot(nighthawkJet.x - x, nighthawkJet.y - y)
      if (d < bd) { bd = d; best = 'nighthawk' }
    }
    return best
  }
  function spawnEagleAF1() {
    const lead = jets[0]
    af1Heading = lead.yaw
    const fx = Math.sin(af1Heading)
    const fy = -Math.cos(af1Heading)
    const rx = Math.cos(af1Heading)
    const ry = Math.sin(af1Heading)
    const x = lead.x + fx * 150 + rx * 64
    const y = lead.y + fy * 150 + ry * 64
    const z = Math.max(p.altitude + 14, groundAt(x, y) + 52)
    af1Jet = makeJet(x, y, z, af1Heading)
    const cruise = clamp(p.af1Speed ?? 70, 20, 220)
    af1Jet.vx = fx * cruise
    af1Jet.vy = fy * cruise
    af1Jet.af1 = true
    af1Jet.glass = true
    af1Jet.lid = 0
    af1Alive = true
    af1Hp = af1HullMax()
    af1HitT = 99
    af1Hits = 0
  }
  function syncAF1() {
    if (!eagleShield || isMp()) {
      af1Jet = null
      af1Alive = false
      return
    }
    if (!af1Jet && eagleOutcome === 'active') {
      spawnEagleAF1()
    }
  }
  function clearRooster(resetStats = false) {
    roosterJet = null
    roosterAlive = false
    roosterTimer = 0
    roosterMissileCd = 0
    roosterGunCool = 0
    roosterGunBurst = 0
    roosterGunDue = 0
    roosterHitT = 99
    roosterRiseNow = 0
    roosterFlareSets = FLARE_SETS
    roosterFlareLoad = 0
    roosterFlareDue = 0
    roosterFlareGap = 0
    roosterFlareCd = 0
    for (const f of roosterFlares) f.on = false
    for (const m of inbound) if (m.on && m.targetRooster) m.lost = true
    if (resetStats) {
      roosterKills = 0
      roosterDeaths = 0
      roosterTriggeredStreak = 0
      roosterActiveTier = ROOSTER_TIERS[0]
      roosterDowned = false
      roosterHp = roosterHullMax()
    }
  }
  function spawnRooster(tier: (typeof ROOSTER_TIERS)[number] = ROOSTER_TIERS[0]) {
    if (isMp() || eagleShield || drill || starWars || roosterAlive) return
    const lead = jets[0]
    roosterActiveTier = tier
    roosterTriggeredStreak = tier.streak
    roosterTimer = tier.duration
    roosterDowned = false
    roosterAlertId++
    roosterMissileCd = 1.2
    roosterGunCool = 0
    roosterGunBurst = 0
    roosterGunDue = 0
    roosterHitT = 99
    roosterRiseNow = 0
    roosterFlareSets = FLARE_SETS
    roosterFlareLoad = 0
    roosterFlareDue = 0
    roosterFlareGap = 0
    roosterFlareCd = 0
    for (const f of roosterFlares) f.on = false
    const x = lead.x + 120
    const y = lead.y + 120
    const z = Math.max(lead.z, groundAt(x, y) + 40)
    roosterJet = makeJet(x, y, z, lead.yaw)
    roosterJet.rooster = true
    roosterJet.vx = Math.sin(roosterJet.yaw) * roosterSpeedNow()
    roosterJet.vy = -Math.cos(roosterJet.yaw) * roosterSpeedNow()
    roosterAlive = true
    roosterHp = roosterHullMax()
  }
  function maybeTriggerRooster() {
    if (isMp() || eagleShield || drill || starWars) return
    const tier = roosterTierForStreak(streak)
    if (!tier || tier.streak <= roosterTriggeredStreak) return
    roosterTriggeredStreak = tier.streak
    if (roosterAlive && roosterJet) {
      if (tier.streak > roosterActiveTier.streak) {
        const prevMax = roosterHullMax()
        roosterActiveTier = tier
        const nextMax = roosterHullMax()
        roosterHp = Math.min(nextMax, roosterHp + Math.max(0, nextMax - prevMax))
        roosterTimer = Math.max(roosterTimer, tier.duration)
        roosterAlertId++
      }
      return
    }
    spawnRooster(tier)
  }
  function damageRooster(damage = 1) {
    if (isMp() || eagleShield || drill || !roosterAlive || !roosterJet) return
    if (damage === 1 && roosterHitT < 0.14) return
    roosterHitT = 0
    roosterHp = Math.max(0, roosterHp - damage)
    const rj = roosterJet
    for (let k = 0; k < 4; k++) {
      addDebris(
        rj.x,
        rj.y,
        rj.z,
        rj.vx * 0.55 + (hash8(k * 31 + smokeHead) - 128) * 0.45,
        rj.vy * 0.55 + (hash8(k * 17 + 3) - 128) * 0.45,
        18 + hash8(k * 7 + 1) * 0.2,
        4,
      )
    }
    const d = Math.hypot(rj.x - jets[0].x, rj.y - jets[0].y)
    if (d < 900) sound('hit', 1)
    if (roosterHp <= 0) {
      roosterAlive = false
      roosterTimer = 0
      roosterDowned = true
      roosterHp = 0
      roosterDeaths++
      roosterGunBurst = 0
      roosterFlareDue = 0
      for (const m of inbound) if (m.on && m.targetRooster) m.lost = true
      blastAt(rj.x, rj.y, rj.z, 1.8, 'kill', 1)
      for (let k = 0; k < 10; k++) {
        addDebris(
          rj.x,
          rj.y,
          rj.z,
          rj.vx * 0.4 + (hash8(k * 41 + 9) - 128) * 0.85,
          rj.vy * 0.4 + (hash8(k * 23 + 5) - 128) * 0.85,
          32 + hash8(k * 11) * 0.35,
          k & 1,
        )
      }
      roosterJet = null
    }
  }
  function syncRooster() {
    if (isMp() || eagleShield || drill || starWars) {
      clearRooster(true)
    }
  }

  function clearNighthawk(resetStats = false) {
    nighthawkJet = null
    nighthawkAlive = false
    nighthawkTimer = 0
    nighthawkMissileCd = 0
    nighthawkGunCool = 0
    nighthawkGunBurst = 0
    nighthawkGunDue = 0
    nighthawkHitT = 99
    nighthawkRiseNow = 0
    nighthawkFlareSets = FLARE_SETS
    nighthawkFlareLoad = 0
    nighthawkFlareDue = 0
    nighthawkFlareGap = 0
    nighthawkFlareCd = 0
    for (const f of nighthawkFlares) f.on = false
    for (const m of inbound) if (m.on && m.targetNighthawk) m.lost = true
    if (resetStats) {
      nighthawkKills = 0
      nighthawkDeaths = 0
      nighthawkTriggeredStreak = 0
      nighthawkActiveTier = NIGHTHAWK_TIERS[0]
      nighthawkDowned = false
      nighthawkHp = nighthawkHullMax()
    }
  }
  function spawnNighthawk(tier: (typeof NIGHTHAWK_TIERS)[number] = NIGHTHAWK_TIERS[0]) {
    if (isMp() || eagleShield || drill || starWars || nighthawkAlive) return
    const lead = jets[0]
    nighthawkActiveTier = tier
    nighthawkTriggeredStreak = tier.streak
    nighthawkTimer = tier.duration
    nighthawkDowned = false
    nighthawkAlertId++
    nighthawkMissileCd = 1.1
    nighthawkGunCool = 0
    nighthawkGunBurst = 0
    nighthawkGunDue = 0
    nighthawkHitT = 99
    nighthawkRiseNow = 0
    nighthawkFlareSets = FLARE_SETS
    nighthawkFlareLoad = 0
    nighthawkFlareDue = 0
    nighthawkFlareGap = 0
    nighthawkFlareCd = 0
    for (const f of nighthawkFlares) f.on = false
    const x = lead.x - 140
    const y = lead.y + 120
    const z = Math.max(lead.z + 10, groundAt(x, y) + 42)
    nighthawkJet = makeJet(x, y, z, lead.yaw)
    nighthawkJet.nighthawk = true
    nighthawkJet.vx = Math.sin(nighthawkJet.yaw) * nighthawkSpeedNow()
    nighthawkJet.vy = -Math.cos(nighthawkJet.yaw) * nighthawkSpeedNow()
    nighthawkAlive = true
    nighthawkHp = nighthawkHullMax()
    sound('nighthawk', 1)
  }
  function maybeTriggerNighthawk() {
    if (isMp() || eagleShield || drill || starWars) return
    const tier = nighthawkTierForStreak(streak)
    if (!tier || tier.streak <= nighthawkTriggeredStreak) return
    nighthawkTriggeredStreak = tier.streak
    if (nighthawkAlive && nighthawkJet) {
      if (tier.streak > nighthawkActiveTier.streak) {
        const prevMax = nighthawkHullMax()
        nighthawkActiveTier = tier
        const nextMax = nighthawkHullMax()
        nighthawkHp = Math.min(nextMax, nighthawkHp + Math.max(0, nextMax - prevMax))
        nighthawkTimer = Math.max(nighthawkTimer, tier.duration)
        nighthawkAlertId++
        sound('nighthawk', 1)
      }
      return
    }
    spawnNighthawk(tier)
  }
  function damageNighthawk(damage = 1) {
    if (isMp() || eagleShield || drill || !nighthawkAlive || !nighthawkJet) return
    if (damage === 1 && nighthawkHitT < 0.14) return
    nighthawkHitT = 0
    nighthawkHp = Math.max(0, nighthawkHp - damage)
    const nj = nighthawkJet
    for (let k = 0; k < 4; k++) {
      addDebris(
        nj.x,
        nj.y,
        nj.z,
        nj.vx * 0.55 + (hash8(k * 31 + smokeHead) - 128) * 0.45,
        nj.vy * 0.55 + (hash8(k * 17 + 3) - 128) * 0.45,
        18 + hash8(k * 7 + 1) * 0.2,
        4,
      )
    }
    const d = Math.hypot(nj.x - jets[0].x, nj.y - jets[0].y)
    if (d < 900) sound('hit', 1)
    if (nighthawkHp <= 0) {
      nighthawkAlive = false
      nighthawkTimer = 0
      nighthawkDowned = true
      nighthawkHp = 0
      nighthawkDeaths++
      nighthawkGunBurst = 0
      nighthawkFlareDue = 0
      for (const m of inbound) if (m.on && m.targetNighthawk) m.lost = true
      blastAt(nj.x, nj.y, nj.z, 1.8, 'kill', 1)
      for (let k = 0; k < 10; k++) {
        addDebris(
          nj.x,
          nj.y,
          nj.z,
          nj.vx * 0.4 + (hash8(k * 41 + 9) - 128) * 0.85,
          nj.vy * 0.4 + (hash8(k * 23 + 5) - 128) * 0.85,
          32 + hash8(k * 11) * 0.35,
          k & 1,
        )
      }
      nighthawkJet = null
    }
  }
  function syncNighthawk() {
    if (isMp() || eagleShield || drill || starWars) {
      clearNighthawk(true)
    }
  }

  function syncWingmen() {
    const want = isMp() || starWars ? 1 : 1 + clamp(Math.round(p.wingmen), 0, 2)
    const lead = jets[0]
    while (jets.length < want) {
      const side = jets.length === 1 ? -1 : 1
      const j = makeJet(
        lead.x + Math.cos(lead.yaw) * side * formX() - Math.sin(lead.yaw) * formY(),
        lead.y + Math.sin(lead.yaw) * side * formX() + Math.cos(lead.yaw) * formY(),
        lead.z, lead.yaw,
      )
      jets.push(j)
    }
    if (jets.length > want) jets.length = want
    syncFoes()
  }

  rebuildPalettes()
  buildWorld()
  resetFlight()
  syncWingmen()
  syncRooster()
  syncNighthawk()
  syncAF1()
  syncHeli(true)
  const roundsMax = () => clamp(Math.round(p.ammo), 0, 9999)
  const missilesMax = () => clamp(Math.round(p.missiles), 0, 99)
  const reloadTime = () => clamp(p.reload, 0, 120)
  /** the cannon full and every rail loaded: a new jet, or the settings changed */
  function rearm() {
    roundsLeft = roundsMax()
    missilesLeft = missilesMax()
    gunLoad = 0
    missileLoad = 0
  }
  function rearmP2() {
    p2.roundsLeft = roundsMax()
    p2.missilesLeft = missilesMax()
    p2.gunLoad = 0
    p2.missileLoad = 0
  }
  rearm()
  rearmP2()
  /** the cannon's trigger is held and there is something for it to fire */
  const shooting = () => firing && armed() && gunLoad <= 0
  const p2Armed = () => isMp() && p.weapons && p2.alive && !p2.jet.away && mpWinner === 0 && introT > 1.9
  const p2Shooting = () => p2.firing && p2Armed() && p2.gunLoad <= 0
  function setParams(next) {
    const prev = p
    if (onlineMode === 'server') {
      p = {
        ...next,
        seed: prev.seed,
        land: prev.land,
        weapons: prev.weapons,
        ammo: prev.ammo,
        missiles: prev.missiles,
        reload: prev.reload,
        flares: prev.flares,
        flareCooldown: prev.flareCooldown,
        foeFire: prev.foeFire,
        foeFlares: prev.foeFlares,
        foeFlareCount: prev.foeFlareCount,
        foeFlareCooldown: prev.foeFlareCooldown,
        speed: prev.speed,
        boost: prev.boost,
        agility: prev.agility,
        bank: prev.bank,
        clearance: prev.clearance,
        ceiling: prev.ceiling,
        altitude: prev.altitude,
        crash: prev.crash,
        invertY: next.invertY,
        p2InvertY: next.p2InvertY,
        onlineKillGoal: prev.onlineKillGoal,
      }
    } else {
      p = { ...next }
      if (prev.ammo !== p.ammo || prev.missiles !== p.missiles) { rearm(); rearmP2() }
      if (prev.seed !== p.seed) { worldDirty = 0.2; reseat = true }
      if (prev.land !== p.land) worldDirty = 0.2
      if (prev.af1Health !== p.af1Health) {
        const prevMax = clamp(Math.round(prev.af1Health ?? 25), 1, 40)
        const nextMax = af1HullMax()
        if (!eagleShield || !af1Alive || af1Hp >= prevMax) af1Hp = nextMax
        else af1Hp = clamp(af1Hp, 1, nextMax)
      }
      if (prev.af1FlightTime !== p.af1FlightTime) {
        const prevDur = clamp(Number(prev.af1FlightTime ?? 5), 1, 15) * 60
        const nextDur = af1FlightDuration()
        eagleDuration = nextDur
        if (eagleShield && eagleOutcome === 'active') {
          eagleTimeLeft = clamp(eagleTimeLeft + (nextDur - prevDur), 1, nextDur)
        } else {
          eagleTimeLeft = nextDur
        }
      }
      if (prev.starscreamHealth !== p.starscreamHealth) {
        const prevMax = clamp(Math.round(starscreamActiveTier.health + ((prev.starscreamHealth ?? 15) - 15)), 1, 60)
        const nextMax = starscreamHullMax()
        const sf = foes.find((f) => f.isStarscream)
        if (sf && sf.state === 0) {
          if (sf.hp >= prevMax) sf.hp = nextMax
          else sf.hp = clamp(sf.hp, 1, nextMax)
        }
      }
      if (prev.godzillaHealth !== p.godzillaHealth) {
        const prevMax = clamp(Math.round(prev.godzillaHealth ?? 1000), 50, 2000)
        const nextMax = godzillaHullMax()
        godzilla.maxHp = nextMax
        if (godzilla.active && godzilla.state !== 'dead') {
          if (godzilla.hp >= prevMax) godzilla.hp = nextMax
          else godzilla.hp = clamp(godzilla.hp, 1, nextMax)
        } else {
          godzilla.hp = nextMax
        }
      }
      if (prev.intro !== p.intro && p.intro) { introT = 0; burn = 0 }
    }
    if (
      prev.timeOfDay !== p.timeOfDay || prev.weather !== p.weather || prev.bodyColor !== p.bodyColor ||
      prev.accentColor !== p.accentColor || prev.canopyColor !== p.canopyColor ||
      prev.roosterBodyColor !== p.roosterBodyColor || prev.roosterAccentColor !== p.roosterAccentColor ||
      prev.roosterCanopyColor !== p.roosterCanopyColor ||
      prev.af1BodyColor !== p.af1BodyColor || prev.af1AccentColor !== p.af1AccentColor ||
      prev.af1BellyColor !== p.af1BellyColor ||
      prev.p2BodyColor !== p.p2BodyColor || prev.p2AccentColor !== p.p2AccentColor ||
      prev.p2CanopyColor !== p.p2CanopyColor
    ) rebuildPalettes()
    if (prev.view !== p.view) {
      viewTarget = viewIndex(p.view)
      if (!isMp()) p2.viewTarget = viewTarget
    }
    if (onlineMode !== 'server') {
      syncWingmen()
      syncRooster()
      syncNighthawk()
      syncAF1()
      syncGodzilla()
      syncKingKong()
    }
  }

  function resize(w, h) {
    fullW = Math.max(8, w | 0)
    fullH = Math.max(8, h | 0)
    const buf = new ArrayBuffer(fullW * fullH * 4)
    fullFb = new Uint32Array(buf)
    fullBytes = new Uint8ClampedArray(buf)
    vpFb = new Uint32Array(fullW * fullH)
    W = isSplit() ? Math.max(4, Math.floor((fullW - 2) / 2)) : fullW
    H = fullH
    fb = isSplit() ? vpFb : fullFb
    bytes = fullBytes
    jetMask = new Uint8Array(fullW * fullH)
    colY = new Int32Array(fullW)
    zbuf = new Float32Array(fullW * fullH)
    // the square sheet reaches every corner of the frame however far the view is rolled
    pivotY = Math.round(H * 0.34)
    cockpit = null
    cockpitDue = 0.3
    p2.cockpit = null
    p2.cockpitDue = 0.3
    sheetSide = (Math.ceil(Math.sqrt((fullW / 2) * (fullW / 2) + fullH * fullH)) + 2) * 2 // (it may be turned about any row)
    sheet = new Uint32Array(sheetSide * sheetSide)
    sheetMask = new Uint8Array(sheetSide * sheetSide)
    sheetColY = new Int32Array(sheetSide)
    sheetZ = new Float32Array(sheetSide * sheetSide)
    backdrop = new Uint32Array(fullW * fullH)
    sheetBackdrop = new Uint32Array(sheetSide * sheetSide)
    jetZ = new Float32Array(Math.max(fullW * fullH, sheetSide * sheetSide)).fill(1e9)
    updateView()
    if (isMp()) {
      withP2View(() => { updateView() })
    }
  }

  function pointerMove(x, y) {
    keyMode = false
    pointerOn = true
    pointerX = x
    pointerY = y
    pointerIdle = 0
  }
  function pointerLeave() {
    pointerOn = false
    holding = false
    firing = false
  }
  function press() {
    holding = true
    holdT = 0
  }
  function release() {
    if (holding && holdT < HOLD) {
      if (onlineMode === 'server') srvServerRollQueued = true
      else startRoll() // a click rolls; a hold was the thrusters
    }
    holding = false
  }
  /**
   * Arrow keys / WASD or a game controller's stick: turn −1..1, climb −1..1, whether the boost
   * key is down, and how far a controller's trigger is squeezed (0..1: it opens the thrusters
   * part of the way).
   */
  function setKeys(turn, climb, boostHeld, thrust = 0, padActive = false) {
    keyTurn = clamp(turn, -1, 1)
    keyClimb = clamp(climb, -1, 1)
    boostKey = boostHeld
    padThrust = clamp(thrust, 0, 1)
    if (keyTurn !== 0 || keyClimb !== 0 || padActive) {
      keyMode = true
      if (padActive) pointerOn = false
    }
  }
  function setKeysP2(turn, climb, boostHeld, thrust = 0) {
    p2.keyTurn = clamp(turn, -1, 1)
    p2.keyClimb = clamp(climb, -1, 1)
    p2.boostKey = !!boostHeld
    p2.padThrust = clamp(thrust, 0, 1)
  }
  function startP2Roll() {
    if (!isMp() || !p2.alive || p2.jet.away || p2.jet.stunt >= 0 || introT <= 1.9 || mpWinner !== 0) return
    p2.jet.stunt = 0
    p2.jet.stuntDir = p2.jet.yawRate >= 0 ? 1 : -1
    p2.jet.stuntDelay = 0
    p2.camSpin = p2.vK > 0.5 ? 1 : 0
    sound('roll', 2)
  }
  function startP2Loop(dir = 1) {
    if (!isMp() || !p2.alive || p2.jet.away || p2.jet.loop >= 0 || p2.flipping || introT <= 1.9 || mpWinner !== 0) return
    p2.jet.loop = 0
    p2.jet.loopDir = dir < 0 ? -1 : 1
    p2.jet.loopDelay = 0
  }
  function toggleViewP2() {
    p2.viewTarget = (p2.viewTarget + 1) % 3
    sound('swish', 2)
  }
  function startRoll(mine = true) {
    const lead = jets[0]
    if (lead.stunt >= 0 || lead.away || (isMp() && (!mpP1Alive || mpWinner !== 0))) return
    if (mine) did.rolls++
    const dir = lead.yawRate >= 0 ? 1 : -1
    camSpin = vK > 0.5 ? 1 : 0
    sound('roll', 1)
    jets.forEach((j, i) => {
      j.stunt = 0
      j.stuntDir = dir
      j.stuntDelay = i * 0.16
    })
  }
  function startLoop(dir = 1, from = 0) {
    const lead = jets[0]
    if (lead.loop >= 0 || flipping || ej !== EJ_FLY || introT <= 1.9 || (isMp() && (!mpP1Alive || mpWinner !== 0))) return
    const way = dir < 0 ? -1 : 1
    // (begun with the nose already down or up, it is taken up from there, not from level)
    let lo = 0
    let hi = 0.5
    const want = Math.min(Math.PI, Math.max(0, from * way))
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2
      if (Math.PI * 2 * mid - Math.sin(Math.PI * 2 * mid) < want) lo = mid
      else hi = mid
    }
    jets.forEach((j, i) => {
      j.loop = i === 0 ? lo : 0
      j.loopDir = way
      j.loopDelay = i * 0.12
    })
  }
  /** on to the next view: overhead → behind the jet → cockpit → overhead */
  function toggleView() {
    viewTarget = (viewTarget + 1) % 3
    sound('swish', 1)
  }
  function replayIntro() {
    introT = 0
    burn = 0
  }

  // ── crash and ejection: what happens

  /** where the seat is in the world, for a jet */
  function seatOf(j) {
    const ax = axes(j)
    const sc = jetSize()
    const isXJShape = !!(j.xjet || isSr71(j))
    const b = (j.xwing ? XW_SEAT_B : isXJShape ? XJ_SEAT_B : j.batwing ? BW_SEAT_B : SEAT_B) * sc
    const h = ((j.xwing ? XW_SEAT_H : isXJShape ? XJ_SEAT_H : j.batwing ? BW_SEAT_H : SEAT_H) + 0.5) * sc
    seat.x = j.x + b * ax.fx + h * ax.ux
    seat.y = j.y + b * ax.fy + h * ax.uy
    seat.z = j.z + b * ax.fz + h * ax.uz
  }
  function addSmoke(x, y, z, size, pushX, pushY, strength, life, kind) {
    const o = smokeHead * SMOKE_F
    smoke[o] = x
    smoke[o + 1] = y
    smoke[o + 2] = z
    smoke[o + 3] = time
    smoke[o + 4] = size
    smoke[o + 5] = pushX
    smoke[o + 6] = pushY
    smoke[o + 7] = strength
    smoke[o + 8] = life
    smoke[o + 9] = kind
    smokeHead = (smokeHead + 1) % SMOKE_N
  }
  /** kind: 0 a piece of the jet, 1 a burning piece, 2 the canopy, 3 the seat */
  function addDebris(x, y, z, vx, vy, vz, kind) {
    const o = debrisHead * DEBRIS_F
    debris[o] = x
    debris[o + 1] = y
    debris[o + 2] = z
    debris[o + 3] = vx
    debris[o + 4] = vy
    debris[o + 5] = vz
    debris[o + 6] = time
    debris[o + 7] = kind
    debrisHead = (debrisHead + 1) % DEBRIS_N
  }
  function syncGhost() {
    // (the camera leaves him for the new jet little by little, so it never changes speed in a step)
    const nj = jets[0]
    const w = nj.away ? 0 : handed
    ghost.x = pilot.x + (nj.x - pilot.x) * w
    ghost.y = pilot.y + (nj.y - pilot.y) * w
    ghost.z = pilot.z + (nj.z - pilot.z) * w
    ghost.vx = pilot.vx + (nj.vx - pilot.vx) * w
    ghost.vy = pilot.vy + (nj.vy - pilot.vy) * w
    ghost.yaw = ejHead
    ghost.pitch = nj.pitch * w
  }

  // ── the cannon and the missiles
  /** true while the lead jet can fire: it is being flown, by a pilot who is in it */
  const armed = () => p.weapons && ej === EJ_FLY && introT > 1.9 && !jets[0].away && (!starWars || starWarsOutcome === 'active') && (!isMp() || (mpP1Alive && mpWinner === 0))
  /** a point on any jet, in the world: a across (right), b forward of its middle, h up, in jet pixels */
  const mount = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0 }
  function mountAt(a, b, h, j = jets[0]) {
    const ax = axes(j)
    const sc = jetSize()
    mount.x = j.x + (a * ax.rx + b * ax.fx + h * ax.ux) * sc
    mount.y = j.y + (a * ax.ry + b * ax.fy + h * ax.uy) * sc
    mount.z = j.z + (a * ax.rz + b * ax.fz + h * ax.uz) * sc
    mount.fx = ax.fx
    mount.fy = ax.fy
    mount.fz = ax.fz
    mount.rx = ax.rx
    mount.ry = ax.ry
    mount.rz = ax.rz
  }
  /**
   * A missile leaves its rail. An ordinary one (nth < 0) is let go and drops before its motor lights,
   * and goes after `target` if there is one. One of a counter-attack (nth 0, 1, 2 …) lights at once,
   * fans out from the others, and then comes round on its target however that turns.
   */
  function launchMissile(target, nth, owner = 0, targetPlayer = -1, targetHeli = false, targetMonster: '' | 'godzilla' | 'kong' = '') {
    const isP2 = owner === 2
    if (isP2 ? !p2Armed() : !armed()) return
    const m = missiles.find((o) => !o.on) || missiles.reduce((a, o) => (o.t > a.t ? o : a))
    const j = isP2 ? p2.jet : jets[0]
    const sure = nth >= 0
    const side = sure ? [-1, 1, 0][nth % 3] : isP2 ? p2.missileSide : missileSide
    if (!sure) {
      if (isP2) p2.missileSide = -p2.missileSide
      else missileSide = -missileSide
    }
    mountAt(side * RAIL_A, -3, -2, j)
    m.on = true
    m.lit = false
    m.sure = sure
    m.t = 0
    m.puff = 0
    m.x = mount.x
    m.y = mount.y
    m.z = mount.z
    m.fx = mount.fx
    m.fy = mount.fy
    m.fz = mount.fz
    if (sure) {
      // (they leave fanned out: to either side and up, the third straight over the top)
      const ax = axes(j)
      const out = side * 0.6
      const up = side === 0 ? 0.75 : 0.4
      m.fx += ax.rx * out + ax.ux * up
      m.fy += ax.ry * out + ax.uy * up
      m.fz += ax.rz * out + ax.uz * up
      const l = Math.hypot(m.fx, m.fy, m.fz) || 1
      m.fx /= l
      m.fy /= l
      m.fz /= l
    }
    // it leaves with the jet's own speed and nothing more: it is only let go
    m.s = Math.hypot(j.vx, j.vy, isP2 ? p2.riseNow : riseNow)
    m.drop = sure ? 0 : -8
    m.target = target
    m.owner = owner
    m.targetPlayer = targetPlayer
    m.rooster = false
    m.nighthawk = false
    m.af1 = false
    m.targetHeli = targetHeli
    m.targetMonster = targetMonster
    m.flare = -1
    if (!isP2) did.launched++
    if (!sure) sound('release', isP2 ? 2 : 1)
  }
  /**
   * The missile button. In the moment after one of the enemy's has been thrown off it is a
   * counter-attack: three, one after another, at whoever fired it (or, if he is gone, whoever is
   * locked on to, or nearest). Otherwise one missile, at whoever is locked on to.
   */
  function fireMissile() {
    if (!armed()) return
    if (counterT > 0 && volley === 0) {
      let at = -1
      let atP2 = false
      if (mpP1CounterIsP2 && isMp() && p2.alive) {
        atP2 = true
      } else if (counterFoe >= 0 && counterFoe < foes.length && foes[counterFoe].state === 0) {
        at = counterFoe
      } else if (lockP2 && isMp() && p2.alive && lockT >= LOCK_TIME) {
        atP2 = true
      } else if (lockOn >= 0 && lockT >= LOCK_TIME) {
        at = lockOn
      } else {
        let near = 1e9
        if (isMp() && p2.alive) {
          near = Math.hypot(p2.jet.x - jets[0].x, p2.jet.y - jets[0].y)
          atP2 = true
        }
        for (let i = 0; i < foes.length; i++) {
          if (foes[i].state !== 0) continue
          const d = Math.hypot(foes[i].j.x - jets[0].x, foes[i].j.y - jets[0].y)
          if (d < near) { near = d; at = i; atP2 = false }
        }
      }
      if (at >= 0 || atP2) {
        counterT = 0
        counters++
        volley = VOLLEY
        volleyDue = 0
        volleyAt = atP2 ? -1 : at
        mpP1VolleyP2 = atP2
        missileWait = 0.5
        return
      }
    }
    if (missileWait > 0) return
    missileWait = 0.38
    // (none left on the rails: nothing but a click until they are reloaded)
    if (missileLoad > 0) { sound('empty', 1); return }
    const lockedP2 = isMp() && lockP2 && lockT >= LOCK_TIME && p2.alive
    const lockedHeli = !lockedP2 && lockHeli && lockT >= LOCK_TIME && heli.active && heli.state !== 'down' && heli.state !== 'dead'
    const lockedGz = !lockedP2 && !lockedHeli && lockGz && lockT >= LOCK_TIME && godzilla.active && godzilla.state !== 'dead'
    const lockedKong = !lockedP2 && !lockedHeli && !lockedGz && lockKong && lockT >= LOCK_TIME && kingKong.active && kingKong.state !== 'dead'
    const lockedMonster: '' | 'godzilla' | 'kong' = lockedGz ? 'godzilla' : lockedKong ? 'kong' : ''
    const lockedFoe = !lockedP2 && !lockedHeli && !lockedMonster && lockOn >= 0 && lockT >= LOCK_TIME ? lockOn : -1
    launchMissile(lockedFoe, -1, 0, lockedP2 ? 1 : -1, lockedHeli, lockedMonster)
    if (missilesMax() > 0 && --missilesLeft <= 0) {
      missilesLeft = 0
      missileLoad = reloadTime()
      if (missileLoad <= 0) missilesLeft = missilesMax()
    }
  }
  /** something goes off: a missile's warhead, or a jet that has been hit */
  function blastAt(x, y, z, size = 1, noise = 'blast', ch = 0) {
    const b = blasts[blastHead]
    blastHead = (blastHead + 1) % BLAST_N
    b.on = true
    b.t = 0
    b.x = x
    b.y = y
    b.z = z
    b.wet = matAt(x, y) < 4 && z - groundAt(x, y) < 6
    b.size = size
    shake = Math.max(shake, 0.3 * size)
    flash = Math.max(flash, 0.3 * size)
    for (let i = 0; i < 10; i++) {
      const a = (hash8(i * 59 + blastHead * 7) / 255) * Math.PI * 2
      const out = 20 + (hash8(i * 31 + 9) / 255) * 70
      addDebris(x, y, z + 2, Math.sin(a) * out, -Math.cos(a) * out, 30 + (hash8(i * 43 + 21) / 255) * 90, 4)
    }
    if (b.wet) {
      // on the water: spray thrown out all round, that hangs and drifts down
      const sc = jetSize()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + hash8(i * 7 + blastHead) * 0.01
        const out = (26 + (hash8(i * 23 + 3) / 255) * 44) * size
        addSmoke(x, y, z + 1 + (hash8(i * 11) / 255) * 5 * size, (2 + (hash8(i * 5 + 1) / 255) * 2.5) * sc * size, Math.sin(a) * out, -Math.cos(a) * out, 0.7, 0.8 + (hash8(i * 3) / 255) * 0.8, 1)
      }
    }
    sound(noise, ch)
  }

  // ── cutting through cloud
  /**
   * A jet in the cloud layer tears a channel through it: the cloud within `r` of it is cut away
   * (ragged at its edge, and thinned a little beyond), to close up again later. Clouds drift, and
   * the cut drifts with them. Answers whether there was cloud where the jet is.
   */
  function cutCloud(x, y, z, r) {
    const cAlt = cloudAltNow()
    if (!p.cloudCut || z < cAlt - 3 || z > cAlt + CK + 3) return false
    const rankMax = effectiveRankMax()
    if (rankMax <= 0) return false
    const mx = (x - ((time * 7) % NC) + NC) | 0
    const my = (y - ((time * 3) % NC) + NC) | 0
    const here = cloudBase[((my & NCM) << NCSHIFT) | (mx & NCM)]
    const ri = Math.ceil(r) + 4
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const xx = (mx + dx) & NCM
        const yy = (my + dy) & NCM
        const oo = (yy << NCSHIFT) | xx
        const cv = cloudN[oo]
        if (cv === 0) continue
        const d = Math.sqrt(dx * dx + dy * dy) - (hash8(xx * 7 + yy * 13) / 255 - 0.5) * 3
        let next = cv
        if (d <= r) next = 0
        else if (d <= r + 3 && cv === cloudBase[oo] && (cv & 15) > 1) next = (cv & 0xf0) | Math.max(1, (cv & 15) - 2)
        if (next === cv) continue
        cloudN[oo] = next
        const full = ((cutHead + 1) & (CUT_N - 1)) === cutTail
        if (full) { cloudN[cutIdx[cutTail]] = cloudBase[cutIdx[cutTail]]; cutTail = (cutTail + 1) & (CUT_N - 1) }
        cutIdx[cutHead] = oo
        cutAt[cutHead] = time
        cutHead = (cutHead + 1) & (CUT_N - 1)
      }
    }
    return here !== 0 && here >> 4 < rankMax
  }
  function stepClouds(dt) {
    if (starWars) {
      inCloud = false
      mist = 0
      p2.inCloud = false
      p2.mist = 0
      return
    }
    // the oldest cuts close up
    while (cutTail !== cutHead && time - cutAt[cutTail] > CUT_HEAL) {
      const oo = cutIdx[cutTail]
      // (a cell still inside a newer cut stays cut: that one will put it back)
      cloudN[oo] = cloudBase[oo]
      cutTail = (cutTail + 1) & (CUT_N - 1)
    }
    const sc = jetSize()
    const r = 8 * sc + 4
    const was = inCloud
    inCloud = false
    for (let n = 0; n < jets.length; n++) {
      const j = jets[n]
      if (j.away) continue
      const hit = cutCloud(j.x, j.y, j.z, r)
      if (n === 0) inCloud = hit
      if (!hit) continue
      // vapour torn off it: curling away from the wingtips and streaming behind
      vapourDue -= dt * 60
      while (vapourDue <= 0) {
        vapourDue += 1
        const k = smokeHead
        const side = k & 1 ? 1 : -1
        const sp = Math.hypot(j.vx, j.vy) || 1
        const fx = j.vx / sp
        const fy = j.vy / sp
        const out = (5 + (hash8(k * 13 + 3) / 255) * 7) * sc * side
        addSmoke(
          j.x - fy * out - fx * 4 * sc, j.y + fx * out - fy * 4 * sc, j.z + (hash8(k * 5) / 255 - 0.5) * 4 * sc,
          (1.8 + (hash8(k * 7 + 1) / 255) * 2.2) * sc, -fy * side * 26 - fx * sp * 0.35, fx * side * 26 - fy * sp * 0.35,
          0.55, 0.5 + (hash8(k * 11 + 9) / 255) * 0.6, 1,
        )
      }
    }
    for (const f of foes) if (f.state < 2) cutCloud(f.j.x, f.j.y, f.j.z, r)
    if (roosterAlive && roosterJet) cutCloud(roosterJet.x, roosterJet.y, roosterJet.z, r)
    if (nighthawkAlive && nighthawkJet) cutCloud(nighthawkJet.x, nighthawkJet.y, nighthawkJet.z, r)
    const wasP2 = p2.inCloud
    p2.inCloud = false
    if (isMp() && p2.alive && !p2.jet.away) {
      p2.inCloud = cutCloud(p2.jet.x, p2.jet.y, p2.jet.z, r)
    }
    if (wreck) cutCloud(wreck.x, wreck.y, wreck.z, r)
    if (isMp() && p2.wreck) cutCloud(p2.wreck.x, p2.wreck.y, p2.wreck.z, r)
    if (inCloud && !was && ej === EJ_FLY && introT > 2.5) {
      // into it: the cloud bursts open round the jet in a ring of vapour
      sound('cloud', 1)
      const j = jets[0]
      const sp = Math.hypot(j.vx, j.vy) || 1
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2
        const side = Math.cos(a) * 34
        const up = Math.sin(a) * 5 * sc
        addSmoke(j.x + (j.vx / sp) * 6 * sc, j.y + (j.vy / sp) * 6 * sc, j.z + up, (2.6 + (hash8(k * 7 + smokeHead) / 255) * 2) * sc, (-j.vy / sp) * side + j.vx * 0.25, (j.vx / sp) * side + j.vy * 0.25, 0.6, 0.7 + (hash8(k * 11) / 255) * 0.5, 1)
      }
    }
    if (p2.inCloud && !wasP2 && introT > 2.5) {
      sound('cloud', 2)
      const j = p2.jet
      const sp = Math.hypot(j.vx, j.vy) || 1
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2
        const side = Math.cos(a) * 34
        const up = Math.sin(a) * 5 * sc
        addSmoke(j.x + (j.vx / sp) * 6 * sc, j.y + (j.vy / sp) * 6 * sc, j.z + up, (2.6 + (hash8(k * 7 + smokeHead) / 255) * 2) * sc, (-j.vy / sp) * side + j.vx * 0.25, (j.vx / sp) * side + j.vy * 0.25, 0.6, 0.7 + (hash8(k * 11) / 255) * 0.5, 1)
      }
    }
    // cloud over the cockpit's glass while the jet is in it
    mist += ((inCloud && ej === EJ_FLY && (!isMp() || mpP1Alive) ? 1 : 0) - mist) * (1 - Math.exp(-dt * (inCloud ? 9 : 4)))
    if (mist < 0.004) mist = 0
    if (isMp()) {
      p2.mist += ((p2.inCloud && p2.alive ? 1 : 0) - p2.mist) * (1 - Math.exp(-dt * (p2.inCloud ? 9 : 4)))
      if (p2.mist < 0.004) p2.mist = 0
    } else {
      p2.mist = 0
    }
  }

  // ── the enemy
  /** puts an enemy jet in the sky: somewhere ahead of the player to begin with, further off and anywhere round after */
  function placeFoe(i, first) {
    const f = foes[i]
    const anchor = eagleShield && af1Alive && af1Jet ? af1Jet : pilotAt()
    const n = i * 37 + ((time * 10) | 0) * 3
    const a = anchor.yaw + (hash8(n + 5) / 255 - 0.5) * (first ? 2.2 : 5.4)
    const d = (eagleShield ? (first ? 380 : 520) : starWars ? (first ? 360 : 500) : (first ? 360 : 640)) + (hash8(n + 11) / 255) * 240
    const j = f.j
    j.tie = !!starWars
    j.x = anchor.x + Math.sin(a) * d
    j.y = anchor.y - Math.cos(a) * d
    j.z = Math.max(groundAt(j.x, j.y) + 40, anchor.z + (hash8(n + 17) / 255 - 0.5) * 50)
    j.yaw = (eagleShield && af1Alive && af1Jet) || starWars
      ? Math.atan2(anchor.x - j.x, -(anchor.y - j.y)) + (hash8(n + 23) / 255 - 0.5) * 0.9
      : anchor.yaw + (hash8(n + 23) / 255 - 0.5) * 2.4
    if (drill) {
      // a training flight: the target comes in far ahead and off to one side (it is for the player to
      // turn to), flying his way; the attacker behind, after him
      const back = drill === 'attack'
      const b = anchor.yaw + (back ? Math.PI + (hash8(n + 5) / 255 - 0.5) * 0.4 : (hash8(n + 5) > 127 ? 0.58 : -0.58))
      const far = back ? 600 : 640
      j.x = anchor.x + Math.sin(b) * far
      j.y = anchor.y - Math.cos(b) * far
      j.z = Math.max(groundAt(j.x, j.y) + 40, anchor.z)
      j.yaw = anchor.yaw
      j.vx = Math.sin(j.yaw) * p.speed
      j.vy = -Math.cos(j.yaw) * p.speed
    }
    j.yawRate = 0
    j.roll = 0
    j.pitch = 0
    j.glass = true
    f.state = 0
    f.hp = f.isMegatron ? megatronHullMax() : f.isStarscream ? starscreamHullMax() : FOE_HP
    f.t = 0
    f.vz = 0
    f.flares = p.foeFlareCount
    f.flareCd = 0
    if (eagleShield) {
      f.atk = i % 3 !== 2
      f.atkT = 1.5 + (i % 3) * 1.2
    }
  }
  function clearStarscream(resetStreakGate = true) {
    for (let i = foes.length - 1; i >= 0; i--) {
      if (!foes[i].isStarscream) continue
      foes.splice(i, 1)
      if (lockOn === i) { lockOn = -1; lockT = 0 }
      else if (lockOn > i) lockOn--
      if (p2.lockOn === i) { p2.lockOn = -1; p2.lockT = 0 }
      else if (p2.lockOn > i) p2.lockOn--
      if (counterFoe === i) counterFoe = -1
      else if (counterFoe > i) counterFoe--
      if (volleyAt === i) volleyAt = -1
      else if (volleyAt > i) volleyAt--
      if (p2.counterFoe === i) p2.counterFoe = -1
      else if (p2.counterFoe > i) p2.counterFoe--
      if (p2.volleyAt === i) p2.volleyAt = -1
      else if (p2.volleyAt > i) p2.volleyAt--
      for (const m of missiles) {
        if (m.target === i) m.target = -1
        else if (m.target > i) m.target--
      }
      for (const m of inbound) {
        if (m.from === i) m.from = -1
        else if (m.from > i) m.from--
      }
    }
    if (resetStreakGate) {
      starscreamTriggeredStreak = 0
      starscreamActiveTier = STARSCREAM_TIERS[0]
      starscreamMissileCd = 0
    }
  }
  function hasActiveStarscream() {
    return foes.some((f) => f.isStarscream && f.state === 0)
  }
  function spawnStarscream(tier: (typeof STARSCREAM_TIERS)[number] = STARSCREAM_TIERS[0]) {
    if (isMp() || eagleShield || drill || hasActiveStarscream()) return
    clearStarscream(false)
    starscreamActiveTier = tier
    starscreamTriggeredStreak = tier.streak
    starscreamAlertId++
    starscreamMissileCd = 2.6
    const j = makeJet(0, 0, 0, 0)
    j.foe = true
    j.starscream = true
    foes.push({
      j,
      state: 0,
      hp: starscreamHullMax(),
      t: 0,
      wob: 1.9,
      vz: 0,
      atk: true,
      atkT: 99,
      burst: 0,
      due: 0,
      cool: 0.35,
      flares: p.foeFlareCount,
      flareCd: 0,
      isStarscream: true,
    })
    placeFoe(foes.length - 1, true)
    const baseSpd = starscreamSpeedNow()
    j.vx = Math.sin(j.yaw) * baseSpd
    j.vy = -Math.cos(j.yaw) * baseSpd
    sound('starscream', 1)
  }
  function maybeTriggerStarscream() {
    if (isMp() || eagleShield || drill) return
    const tier = starscreamTierForStreak(streak)
    if (!tier || tier.streak <= starscreamTriggeredStreak) return
    starscreamTriggeredStreak = tier.streak
    const active = foes.find((f) => f.isStarscream && f.state === 0)
    if (active) {
      if (tier.streak > starscreamActiveTier.streak) {
        const prevMax = starscreamHullMax()
        starscreamActiveTier = tier
        const nextMax = starscreamHullMax()
        active.hp = Math.min(nextMax, active.hp + Math.max(0, nextMax - prevMax))
        starscreamAlertId++
        sound('starscream', 1)
      }
      return
    }
    spawnStarscream(tier)
  }
  function clearMegatron(resetStreakGate = true) {
    for (let i = foes.length - 1; i >= 0; i--) {
      if (!foes[i].isMegatron) continue
      foes.splice(i, 1)
      if (lockOn === i) { lockOn = -1; lockT = 0 }
      else if (lockOn > i) lockOn--
      if (p2.lockOn === i) { p2.lockOn = -1; p2.lockT = 0 }
      else if (p2.lockOn > i) p2.lockOn--
      if (counterFoe === i) counterFoe = -1
      else if (counterFoe > i) counterFoe--
      if (volleyAt === i) volleyAt = -1
      else if (volleyAt > i) volleyAt--
      if (p2.counterFoe === i) p2.counterFoe = -1
      else if (p2.counterFoe > i) p2.counterFoe--
      if (p2.volleyAt === i) p2.volleyAt = -1
      else if (p2.volleyAt > i) p2.volleyAt--
      for (const m of missiles) {
        if (m.target === i) m.target = -1
        else if (m.target > i) m.target--
      }
      for (const m of inbound) {
        if (m.from === i) m.from = -1
        else if (m.from > i) m.from--
      }
    }
    if (resetStreakGate) {
      megatronTriggeredStreak = 0
      megatronActiveTier = MEGATRON_TIERS[0]
      megatronMissileCd = 0
      megatronHitT = 99
    }
  }
  function hasActiveMegatron() {
    return foes.some((f) => f.isMegatron && f.state === 0)
  }
  function spawnMegatron(tier: (typeof MEGATRON_TIERS)[number] = MEGATRON_TIERS[0]) {
    if (isMp() || eagleShield || drill || starWars || hasActiveMegatron()) return
    clearMegatron(false)
    megatronActiveTier = tier
    megatronTriggeredStreak = tier.streak
    megatronAlertId++
    megatronMissileCd = 2.2
    megatronHitT = 99
    const j = makeJet(0, 0, 0, 0)
    j.foe = true
    j.megatron = true
    foes.push({
      j,
      state: 0,
      hp: megatronHullMax(),
      t: 0,
      wob: 2.3,
      vz: 0,
      atk: true,
      atkT: 99,
      burst: 0,
      due: 0,
      cool: 0.3,
      flares: p.foeFlareCount,
      flareCd: 0,
      isStarscream: false,
      isMegatron: true,
    })
    placeFoe(foes.length - 1, true)
    const baseSpd = megatronSpeedNow()
    j.vx = Math.sin(j.yaw) * baseSpd
    j.vy = -Math.cos(j.yaw) * baseSpd
    sound('megatron', 1)
  }
  function maybeTriggerMegatron() {
    if (isMp() || eagleShield || drill || starWars) return
    const tier = megatronTierForStreak(streak)
    if (!tier || tier.streak <= megatronTriggeredStreak) return
    megatronTriggeredStreak = tier.streak
    const active = foes.find((f) => f.isMegatron && f.state === 0)
    if (active) {
      if (tier.streak > megatronActiveTier.streak) {
        const prevMax = megatronHullMax()
        megatronActiveTier = tier
        const nextMax = megatronHullMax()
        active.hp = Math.min(nextMax, active.hp + Math.max(0, nextMax - prevMax))
        megatronAlertId++
        sound('megatron', 1)
      }
      return
    }
    spawnMegatron(tier)
  }
  function spawnTieFighter(first = false) {
    let idx = -1
    for (let i = 0; i < foes.length; i++) {
      if (foes[i].state === 3) { idx = i; break }
    }
    if (idx < 0) {
      if (foes.length >= SW_FOE_MAX) return -1
      const j = makeJet(0, 0, 0, 0)
      j.foe = true
      j.tie = true
      idx = foes.length
      foes.push({ j, state: 0, hp: FOE_HP, t: 0, wob: idx * 2.4 + 0.7, vz: 0, atk: true, atkT: 99, burst: 0, due: 0, cool: 0.7, flares: 0, flareCd: 0, isStarscream: false, isMegatron: false })
    } else {
      const f = foes[idx]
      f.j.foe = true
      f.j.tie = true
      f.j.batwing = false
      f.j.xjet = false
      f.j.xwing = false
      f.j.nighthawk = false
      f.j.megatron = false
      f.j.starscream = false
      f.isStarscream = false
      f.isMegatron = false
      f.hp = FOE_HP
      f.atk = true
      f.atkT = 99
      f.burst = 0
      f.due = 0
      f.cool = 0.7
      f.flares = 0
      f.flareCd = 0
    }
    placeFoe(idx, first)
    const f = foes[idx]
    f.atk = true
    f.atkT = 99
    f.j.vx = Math.sin(f.j.yaw) * p.speed * 0.95
    f.j.vy = -Math.cos(f.j.yaw) * p.speed * 0.95
    return idx
  }
  function syncFoes() {
    if (isMp() || eagleShield || drill || starWars) {
      clearStarscream(true)
      clearMegatron(true)
    }
    if (starWars) return
    const want = drill === 'calm'
      ? 0
      : drill
        ? 1
        : eagleShield
          ? clamp(Math.round(p.enemies > 0 ? p.enemies : 4), 1, FOE_MAX)
          : clamp(Math.round(p.enemies), 0, FOE_MAX)
    let normalCount = 0
    for (const f of foes) if (!f.isStarscream && !f.isMegatron) normalCount++
    while (normalCount < want) {
      const j = makeJet(0, 0, 0, 0)
      j.foe = true
      foes.push({ j, state: 0, hp: FOE_HP, t: 0, wob: foes.length * 2.4 + 0.7, vz: 0, atk: eagleShield, atkT: eagleShield ? 1.5 + foes.length * 0.8 : 7 + foes.length * 4, burst: 0, due: 0, cool: 1, flares: p.foeFlareCount, flareCd: 0, isStarscream: false, isMegatron: false })
      placeFoe(foes.length - 1, true)
      normalCount++
    }
    while (normalCount > want) {
      let idx = -1
      for (let i = foes.length - 1; i >= 0; i--) {
        if (!foes[i].isStarscream && !foes[i].isMegatron) { idx = i; break }
      }
      if (idx < 0) break
      foes.splice(idx, 1)
      if (lockOn === idx) { lockOn = -1; lockT = 0 }
      else if (lockOn > idx) lockOn--
      if (p2.lockOn === idx) { p2.lockOn = -1; p2.lockT = 0 }
      else if (p2.lockOn > idx) p2.lockOn--
      for (const m of missiles) {
        if (m.target === idx) m.target = -1
        else if (m.target > idx) m.target--
      }
      normalCount--
    }
    if (lockOn >= foes.length) { lockOn = -1; lockT = 0 }
    for (const m of missiles) if (m.target >= foes.length) m.target = -1
  }
  const lead0 = () => jets[0]
  function rebuildSamSites() {
    samSites.length = 0
    if (starWars) return
    // find land masses on a coarse grid and place at least one SAM launcher on each
    const step = 16
    const gw = (N / step) | 0
    const gh = gw
    const land = new Uint8Array(gw * gh)
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const x = gx * step + (step >> 1)
        const y = gy * step + (step >> 1)
        const at = (((y & NM) << NSHIFT) | (x & NM))
        land[gy * gw + gx] = matMap[at] >= 4 ? 1 : 0
      }
    }
    const seen = new Uint8Array(gw * gh)
    const qx = new Int16Array(gw * gh)
    const qy = new Int16Array(gw * gh)
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const i0 = gy * gw + gx
        if (!land[i0] || seen[i0]) continue
        let head = 0, tail = 0
        qx[tail] = gx; qy[tail] = gy; tail++
        seen[i0] = 1
        let sumX = 0, sumY = 0, count = 0
        const cellsX = []
        const cellsY = []
        while (head < tail) {
          const cx = qx[head], cy = qy[head]; head++
          sumX += cx; sumY += cy; count++
          cellsX.push(cx); cellsY.push(cy)
          const nb = [[1,0],[-1,0],[0,1],[0,-1]]
          for (let n = 0; n < 4; n++) {
            const nx = (cx + nb[n][0] + gw) % gw
            const ny = (cy + nb[n][1] + gh) % gh
            const ni = ny * gw + nx
            if (seen[ni] || !land[ni]) continue
            seen[ni] = 1
            qx[tail] = nx; qy[tail] = ny; tail++
          }
        }
        if (count < 2) continue
        // place one launcher per land mass (plus extras on very large islands)
        const want = count > 220 ? 3 : count > 80 ? 2 : 1
        for (let w = 0; w < want; w++) {
          let pick = ((count / (want + 1)) * (w + 1)) | 0
          if (pick < 0) pick = 0
          if (pick >= count) pick = count - 1
          // jitter pick for variety
          pick = (pick + ((hash8((count + w * 17 + (p.seed | 0)) & 255) / 255) * Math.min(10, count - 1)) | 0) % count
          const cgx = cellsX[pick]
          const cgy = cellsY[pick]
          const jx = (cgx * step + (step >> 1)) & NM
          const jy = (cgy * step + (step >> 1)) & NM
          const at = ((jy << NSHIFT) | jx)
          if (matMap[at] < 4 || (isCityWorld() && matMap[at] === 18)) continue
          if (isCityWorld() && samSites.length >= 8) continue
          samSites.push({
            x: jx,
            y: jy,
            z: heightMap[at] + 2,
            cool: 1 + (hash8((jx + jy * 3 + w * 31) & 255) / 255) * 4,
            yaw: (hash8((jx * 13 + jy * 29 + w * 7) & 255) / 255) * Math.PI * 2,
          })
        }
      }
    }
    samSitesSeed = p.seed | 0
    samSitesLand = p.land
  }

  /** the flare a missile is after: the one it is locked on to, or a burning one that catches its eye */
  function flareLock(m, targetKind = 0) {
    const pool = targetKind === 1 ? p2.flares : targetKind === 2 ? roosterFlares : targetKind === 3 ? nighthawkFlares : flares
    const lead = targetKind === 1 ? p2.jet : targetKind === 2 ? roosterJet : targetKind === 3 ? nighthawkJet : jets[0]
    if (!lead) return null
    if (m.flare >= 0) {
      const was = pool[m.flare]
      if (was && was.on) return was
      m.flare = -1
    }
    if (targetKind !== 2 && targetKind !== 3 && !p.flares) return null
    const sc = jetSize()
    const reach2 = (FLARE_LURE * sc) ** 2
    const pd = Math.hypot(lead.x - m.x, lead.y - m.y, lead.z - m.z)
    let best = -1
    let bestScore = 0
    for (let i = 0; i < pool.length; i++) {
      const f = pool[i]
      if (!f.on || f.t > FLARE_BURN) continue
      const dx = f.x - m.x
      const dy = f.y - m.y
      const dz = f.z - m.z
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < 1 || d2 > reach2) continue
      const d = Math.sqrt(d2)
      // (it must be roughly where the seeker is looking, and not further off than the jet is)
      const aim = (m.fx * dx + m.fy * dy + m.fz * dz) / d
      if (aim < 0.35 || d > pd * 1.25 + 40) continue
      const hot = 1 - f.t / FLARE_BURN
      const score = (aim * aim * (0.6 + 0.4 * hot)) / (d + 30)
      if (score > bestScore) { bestScore = score; best = i }
    }
    if (best >= 0) m.flare = best
    return best >= 0 ? pool[best] : null
  }

  function foeFlareLock(m) {
    if (m.targetPlayer === 0 || m.targetPlayer === 1) return flareLock(m, m.targetPlayer)
    if (m.flare >= 0) {
      const was = enemyFlares[m.flare]
      if (was && was.on) return was
      m.flare = -1
    }
    if (!p.foeFlares) return null
    const sc = jetSize()
    const tgt = (m.target >= 0 && foes[m.target] && foes[m.target].state === 0) ? foes[m.target].j : null
    if (!tgt) return null
    const reach2 = (FLARE_LURE * sc) ** 2
    const pd = Math.hypot(tgt.x - m.x, tgt.y - m.y, tgt.z - m.z)
    let best = -1
    let bestScore = 0
    for (let i = 0; i < enemyFlares.length; i++) {
      const f = enemyFlares[i]
      if (!f.on || f.t > FLARE_BURN) continue
      const dx = f.x - m.x
      const dy = f.y - m.y
      const dz = f.z - m.z
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < 1 || d2 > reach2) continue
      const d = Math.sqrt(d2)
      const aim = (m.fx * dx + m.fy * dy + m.fz * dz) / d
      if (aim < 0.35 || d > pd * 1.25 + 40) continue
      const hot = 1 - f.t / FLARE_BURN
      const score = (aim * aim * (0.6 + 0.4 * hot)) / (d + 30)
      if (score > bestScore) { bestScore = score; best = i }
    }
    if (best >= 0) m.flare = best
    return best >= 0 ? enemyFlares[best] : null
  }

  /** one flare of a set: it is kicked out under the jet, lights, and falls away behind */
  function spawnFlare() {
    const lead = jets[0]
    const sc = jetSize()
    const f = flares.find((o) => !o.on) || flares.reduce((a, o) => (o.t > a.t ? o : a))
    const n = hash8((smokeHead * 31 + flareDue * 17 + flareWave * 53 + ((time * 60) | 0)) & 255) / 255
    const side = flareSide
    flareSide = -flareSide
    // (out from under the fuselage, a little differently each time: the set scatters as it falls)
    mountAt(side * (1.3 + n * 1.7), -2.2 - n * 2.4, -2.6)
    f.on = true
    f.t = 0
    f.puff = 0
    f.seed = (hash8((flareDue * 41 + flareWave * 23 + smokeHead) & 255) + ((n * 255) | 0)) & 255
    f.x = mount.x
    f.y = mount.y
    f.z = mount.z
    // (kicked down and back out of the dispenser, then the jet runs away from it)
    f.vx = lead.vx * (0.62 + n * 0.08) - mount.fx * (22 + n * 16) + mount.rx * side * (7 + n * 9)
    f.vy = lead.vy * (0.62 + n * 0.08) - mount.fy * (22 + n * 16) + mount.ry * side * (7 + n * 9)
    f.vz = riseNow * 0.5 - (52 + n * 34) - mount.fz * 22
    // the ejector's puff, and the flare lighting
    for (let k = 0; k < 2; k++) {
      addSmoke(f.x, f.y, f.z, (0.38 + n * 0.3) * sc, (hash8(k * 7 + f.seed) - 128) * 0.5, (hash8(k * 5 + f.seed) - 128) * 0.5, 0.42, 0.7, 1)
    }
    sound('flare', 1)
  }

  /** a flare set: fifteen of them, out of the dispenser one after another as fast as it can fire */
  function dropFlare() {
    if (!p.flares || !armed() || jets[0].away) return
    if (flareDue > 0) return // (the set already on its way has not finished leaving)
    if (flareSets <= 0) { sound('empty', 1); return }
    flareSets--
    if (flareSets < FLARE_SETS && flareLoad <= 0) flareLoad = Math.max(0.5, p.flareCooldown)
    flareWave++
    flareDue = FLARE_SET_N
    flareGap = 0
    sound('flareSet', 1) // (the dispenser's thunk, under the first of the pops)
    spawnFlare()
    flareDue--
  }

  function spawnP2Flare() {
    const j = p2.jet
    const sc = jetSize()
    const f = p2.flares.find((o) => !o.on) || p2.flares.reduce((a, o) => (o.t > a.t ? o : a))
    const n = hash8((smokeHead * 31 + p2.flareDue * 17 + p2.flareWave * 53 + ((time * 60) | 0)) & 255) / 255
    const side = p2.flareSide
    p2.flareSide = -p2.flareSide
    mountAt(side * (1.3 + n * 1.7), -2.2 - n * 2.4, -2.6, j)
    f.on = true
    f.t = 0
    f.puff = 0
    f.seed = (hash8((p2.flareDue * 41 + p2.flareWave * 23 + smokeHead) & 255) + ((n * 255) | 0)) & 255
    f.x = mount.x
    f.y = mount.y
    f.z = mount.z
    f.vx = j.vx * (0.62 + n * 0.08) - mount.fx * (22 + n * 16) + mount.rx * side * (7 + n * 9)
    f.vy = j.vy * (0.62 + n * 0.08) - mount.fy * (22 + n * 16) + mount.ry * side * (7 + n * 9)
    f.vz = p2.riseNow * 0.5 - (52 + n * 34) - mount.fz * 22
    for (let k = 0; k < 2; k++) {
      addSmoke(f.x, f.y, f.z, (0.38 + n * 0.3) * sc, (hash8(k * 7 + f.seed) - 128) * 0.5, (hash8(k * 5 + f.seed) - 128) * 0.5, 0.42, 0.7, 1)
    }
    sound('flare', 2)
  }

  function dropP2Flare() {
    if (!p.flares || !p2Armed() || p2.jet.away) return
    if (p2.flareDue > 0) return
    if (p2.flareSets <= 0) { sound('empty', 2); return }
    p2.flareSets--
    if (p2.flareSets < FLARE_SETS && p2.flareLoad <= 0) p2.flareLoad = Math.max(0.5, p.flareCooldown)
    p2.flareWave++
    p2.flareDue = FLARE_SET_N
    p2.flareGap = 0
    sound('flareSet', 2)
    spawnP2Flare()
    p2.flareDue--
  }

  function p2FireMissile() {
    if (!p2Armed()) return
    if (p2.counterT > 0 && p2.volley === 0) {
      let at = -1
      let atP1 = false
      if (p2.counterIsP1 && mpP1Alive) {
        atP1 = true
      } else if (p2.counterFoe >= 0 && p2.counterFoe < foes.length && foes[p2.counterFoe].state === 0) {
        at = p2.counterFoe
      } else if (p2.lockP1 && mpP1Alive && p2.lockT >= LOCK_TIME) {
        atP1 = true
      } else if (p2.lockOn >= 0 && p2.lockT >= LOCK_TIME) {
        at = p2.lockOn
      } else {
        let near = 1e9
        if (mpP1Alive) {
          near = Math.hypot(jets[0].x - p2.jet.x, jets[0].y - p2.jet.y)
          atP1 = true
        }
        for (let i = 0; i < foes.length; i++) {
          if (foes[i].state !== 0) continue
          const d = Math.hypot(foes[i].j.x - p2.jet.x, foes[i].j.y - p2.jet.y)
          if (d < near) { near = d; at = i; atP1 = false }
        }
      }
      if (at >= 0 || atP1) {
        p2.counterT = 0
        p2.volley = VOLLEY
        p2.volleyDue = 0
        p2.volleyAt = atP1 ? -1 : at
        p2.volleyP1 = atP1
        p2.missileWait = 0.5
        return
      }
    }
    if (p2.missileWait > 0) return
    p2.missileWait = 0.38
    if (p2.missileLoad > 0) { sound('empty', 2); return }
    const lockedP1 = p2.lockP1 && p2.lockT >= LOCK_TIME && mpP1Alive
    const lockedHeli = !lockedP1 && p2.lockHeli && p2.lockT >= LOCK_TIME && heli.active && heli.state !== 'down' && heli.state !== 'dead'
    const lockedFoe = !lockedP1 && !lockedHeli && p2.lockOn >= 0 && p2.lockT >= LOCK_TIME ? p2.lockOn : -1
    launchMissile(lockedFoe, -1, 2, lockedP1 ? 0 : -1, lockedHeli)
    if (missilesMax() > 0 && --p2.missilesLeft <= 0) {
      p2.missilesLeft = 0
      p2.missileLoad = reloadTime()
      if (p2.missileLoad <= 0) p2.missilesLeft = missilesMax()
    }
  }

  function spawnRoosterFlare() {
    if (!roosterAlive || !roosterJet) return
    const rj = roosterJet
    const sc = jetSize()
    const f = roosterFlares.find((o) => !o.on) || roosterFlares.reduce((a, o) => (o.t > a.t ? o : a))
    const n = hash8((smokeHead * 31 + roosterFlareDue * 17 + roosterFlareWave * 53 + ((time * 60) | 0)) & 255) / 255
    const side = roosterFlareSide
    roosterFlareSide = -roosterFlareSide
    mountAt(side * (1.3 + n * 1.7), -2.2 - n * 2.4, -2.6, rj)
    f.on = true
    f.t = 0
    f.puff = 0
    f.seed = (hash8((roosterFlareDue * 41 + roosterFlareWave * 23 + smokeHead) & 255) + ((n * 255) | 0)) & 255
    f.x = mount.x
    f.y = mount.y
    f.z = mount.z
    f.vx = rj.vx * (0.62 + n * 0.08) - mount.fx * (22 + n * 16) + mount.rx * side * (7 + n * 9)
    f.vy = rj.vy * (0.62 + n * 0.08) - mount.fy * (22 + n * 16) + mount.ry * side * (7 + n * 9)
    f.vz = roosterRiseNow * 0.5 - (52 + n * 34) - mount.fz * 22
    for (let k = 0; k < 2; k++) {
      addSmoke(f.x, f.y, f.z, (0.38 + n * 0.3) * sc, (hash8(k * 7 + f.seed) - 128) * 0.5, (hash8(k * 5 + f.seed) - 128) * 0.5, 0.42, 0.7, 1)
    }
    if (Math.hypot(rj.x - jets[0].x, rj.y - jets[0].y) < 900) sound('flare', 1)
  }

  function dropRoosterFlare() {
    if (!roosterAlive || !roosterJet || roosterFlareDue > 0 || roosterFlareSets <= 0) return false
    roosterFlareSets--
    if (roosterFlareSets < FLARE_SETS && roosterFlareLoad <= 0) roosterFlareLoad = Math.max(0.5, p.flareCooldown)
    roosterFlareWave++
    roosterFlareDue = FLARE_SET_N
    roosterFlareGap = 0
    roosterFlareCd = 1.6
    if (Math.hypot(roosterJet.x - jets[0].x, roosterJet.y - jets[0].y) < 900) sound('flareSet', 1)
    spawnRoosterFlare()
    roosterFlareDue--
    return true
  }

  function stepRoosterFlares(dt) {
    const sc = jetSize()
    if (roosterAlive && roosterJet && roosterFlareDue > 0) {
      roosterFlareGap -= dt
      let guard = 0
      while (roosterFlareDue > 0 && roosterFlareGap <= 0 && guard++ < FLARE_SET_N) {
        spawnRoosterFlare()
        roosterFlareDue--
        const j = hash8((roosterFlareDue * 13 + roosterFlareWave * 7 + smokeHead) & 255) / 255
        roosterFlareGap += FLARE_GAP * (0.7 + j * 0.6)
      }
    } else if (!roosterAlive) {
      roosterFlareDue = 0
    }
    for (const f of roosterFlares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      const drag = Math.exp(-dt * 2.4)
      f.vx *= drag
      f.vy *= drag
      f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      const ground = groundAt(f.x, f.y)
      if (f.z < ground + 1) { f.z = ground + 1; f.vz = 0; f.vx *= 0.4; f.vy *= 0.4 }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1 + (hash8(f.seed + smokeHead) / 255) * 0.06
        const hot = f.t < FLARE_BURN
        addSmoke(f.x, f.y, f.z, (0.4 + (hot ? 0.34 : 0.14)) * sc, (hash8(smokeHead * 11) - 128) * 0.3, (hash8(smokeHead * 7) - 128) * 0.3, hot ? 0.5 : 0.26, 1.2 + (hash8(smokeHead * 5) / 255) * 0.8, 1)
      }
    }
    if (roosterAlive && roosterFlareSets < FLARE_SETS) {
      roosterFlareLoad -= dt
      if (roosterFlareLoad <= 0) {
        roosterFlareSets++
        roosterFlareLoad = roosterFlareSets < FLARE_SETS ? Math.max(0.5, p.flareCooldown) : 0
      }
    } else if (roosterFlareSets >= FLARE_SETS) {
      roosterFlareLoad = 0
    }
  }

  /** Rooster: timed Solo wingman (10->7s, 15->7s, 35->10s) with normal aggro/damage and 6 non-replenishing hull bars */
  function stepRooster(dt) {
    stepRoosterFlares(dt)
    if (isMp() || eagleShield || drill || starWars) {
      clearRooster(true)
      return
    }
    maybeTriggerRooster()
    if (!roosterAlive || !roosterJet) {
      roosterMissileCd = 0
      roosterGunBurst = 0
      return
    }
    roosterTimer -= dt
    if (roosterTimer <= 0) {
      clearRooster(false)
      return
    }
    const rj = roosterJet
    const sc = jetSize()
    roosterHitT += dt
    const rAggro = roosterAggroNow()
    if (roosterFlareCd > 0) roosterFlareCd -= dt
    if (roosterMissileCd > 0) roosterMissileCd -= dt
    if (roosterGunCool > 0) roosterGunCool -= dt
    // Auto-deploy flares when an enemy missile is homing on Rooster
    if (roosterFlareSets > 0 && roosterFlareDue <= 0 && roosterFlareCd <= 0) {
      const mThreat = inbound.some(
        (m) => m.on && !m.lost && m.targetRooster && Math.hypot(m.x - rj.x, m.y - rj.y, m.z - rj.z) < 280 * Math.max(1, sc),
      )
      if (mThreat) dropRoosterFlare()
    }
    let target = null
    let bestD = 1e9
    for (let i = 0; i < foes.length; i++) {
      if (foes[i].state !== 0) continue
      const d = Math.hypot(foes[i].j.x - rj.x, foes[i].j.y - rj.y)
      if (d < bestD) { bestD = d; target = { j: foes[i].j, idx: i } }
    }
    let wantRate = 0
    const rBase = roosterSpeedNow()
    const rBoost = roosterBoostNow()
    let speed = rBase * 0.92
    let goalZ = Math.max(groundAt(rj.x, rj.y) + 34, p.altitude)
    if (target) {
      const t = target.j
      const dx = t.x - rj.x
      const dy = t.y - rj.y
      const dist = Math.hypot(dx, dy) || 1
      const tgo = dist / SHOT_SPEED
      const ax = t.x + t.vx * tgo - rj.x
      const ay = t.y + t.vy * tgo - rj.y
      const az = t.z - rj.z
      const toAim = wrapAngle(Math.atan2(ax, -ay) - rj.yaw)
      const toRaw = wrapAngle(Math.atan2(dx, -dy) - rj.yaw)
      const maxTurn = Math.min(2.6, 1.45 * rAggro * 0.8)
      wantRate = dist < 68 ? (toRaw > 0 ? -maxTurn : maxTurn) : clamp(toAim * (2.0 * rAggro), -maxTurn, maxTurn)
      speed = dist > 560 ? rBase * rBoost : dist > 190 ? rBase * Math.min(rBoost, 1.12) : rBase * 0.92
      goalZ = Math.max(groundAt(rj.x + rj.vx * 0.8, rj.y + rj.vy * 0.8) + 30, groundAt(rj.x, rj.y) + 22, t.z)
      // Missiles
      if (roosterMissileCd <= 0 && dist < 900 && dist > 100 && Math.abs(toAim) < 0.55 && !missiles.some((m) => m.on && m.target === target.idx)) {
        const slot = missiles.find((m) => !m.on)
        if (slot) {
          slot.on = true
          slot.target = target.idx
          slot.owner = 4
          slot.targetPlayer = -1
          slot.lit = false
          slot.sure = false
          slot.t = 0
          slot.drop = 0
          slot.rooster = true
          slot.nighthawk = false
          slot.af1 = false
          slot.flare = -1
          const fwd = Math.hypot(rj.vx, rj.vy) || 1
          slot.x = rj.x + (rj.vx / fwd) * 8 * sc
          slot.y = rj.y + (rj.vy / fwd) * 8 * sc
          slot.z = rj.z - 3 * sc
          slot.fx = rj.vx / fwd
          slot.fy = rj.vy / fwd
          slot.fz = 0
          slot.s = Math.max(80, fwd)
          slot.puff = 0
          roosterMissileCd = (5.8 + (hash8(((time * 10) | 0) * 13 + 1) / 255) * 2.4) / rAggro
          if (Math.hypot(rj.x - jets[0].x, rj.y - jets[0].y) < 1100) sound('missile', 1)
        }
      }
      // Guns
      const aimZ = 24 + dist * 0.3
      const gunAimed = dist < FOE_REACH * 1.15 && dist > 45 && Math.abs(toAim) < 0.22 && Math.abs(az) < aimZ
      if (gunAimed && roosterGunCool <= 0 && roosterGunBurst <= 0) {
        roosterGunBurst = 0.65
        roosterGunDue = 0
      }
      if (roosterGunBurst > 0) {
        roosterGunBurst -= dt
        if (roosterGunBurst <= 0) {
          roosterGunCool = (0.75 + (hash8(19 + ((time * 10) | 0)) / 255) * 0.55) / rAggro
        }
        roosterGunDue -= dt
        const al = Math.hypot(ax, ay, az) || 1
        while (roosterGunDue <= 0) {
          roosterGunDue += 1 / (9 * rAggro)
          const o = shotHead * SHOT_F
          const n = shotHead * 11 + ((time * 60) | 0)
          mountAt(roosterGunSide * GUN_A, GUN_B, GUN_H, rj)
          roosterGunSide = -roosterGunSide
          shots[o] = mount.x
          shots[o + 1] = mount.y
          shots[o + 2] = mount.z
          shots[o + 3] = (ax / al) * SHOT_SPEED + (hash8(n * 13) - 128) * 0.08
          shots[o + 4] = (ay / al) * SHOT_SPEED + (hash8(n * 29) - 128) * 0.08
          shots[o + 5] = (az / al) * SHOT_SPEED + (hash8(n * 43) - 128) * 0.06
          shots[o + 6] = time
          shots[o + 7] = 4
          shotHead = (shotHead + 1) % SHOT_N
        }
      }
    } else {
      roosterGunBurst = 0
      const lead = jets[0]
      if (ej === EJ_FLY && !lead.away) {
        const dx = lead.x - rj.x
        const dy = lead.y - rj.y
        const d = Math.hypot(dx, dy)
        wantRate = d > 280 ? clamp(wrapAngle(Math.atan2(dx, -dy) - rj.yaw) * 1.4, -1.1, 1.1) : 0.35 * Math.sin(time * 0.45 + 1.7)
        speed = d > 420 ? rBase * rBoost : rBase * 0.92
        goalZ = Math.max(groundAt(rj.x + rj.vx * 0.8, rj.y + rj.vy * 0.8) + 30, lead.z)
      } else {
        wantRate = 0.35 * Math.sin(time * 0.45 + 1.7)
        speed = rBase * 0.85
      }
    }
    const k = 1 - Math.exp(-dt * 2.8)
    rj.yawRate += (wantRate - rj.yawRate) * k
    rj.yaw += rj.yawRate * dt
    rj.roll += (clamp(rj.yawRate / 0.9, -1.2, 1.2) * 0.9 - rj.roll) * (1 - Math.exp(-dt * 4))
    const now = Math.hypot(rj.vx, rj.vy) || speed
    const v = now + (speed - now) * (1 - Math.exp(-dt * 1.8))
    rj.vx = Math.sin(rj.yaw) * v
    rj.vy = -Math.cos(rj.yaw) * v
    rj.x += rj.vx * dt
    rj.y += rj.vy * dt
    const dz = clamp((goalZ - rj.z) * (1 - Math.exp(-dt * 1.6)), -75 * dt, 85 * dt)
    const zNext = Math.max(rj.z + dz, groundAt(rj.x, rj.y) + 12)
    roosterRiseNow = (zNext - rj.z) / Math.max(dt, 1e-4)
    rj.z = zNext
    rj.pitch += (clamp(roosterRiseNow / Math.max(20, v), -0.5, 0.5) - rj.pitch) * (1 - Math.exp(-dt * 3))
  }

  function spawnNighthawkFlare() {
    if (!nighthawkAlive || !nighthawkJet) return
    const nj = nighthawkJet
    const sc = jetSize()
    const f = nighthawkFlares.find((o) => !o.on) || nighthawkFlares.reduce((a, o) => (o.t > a.t ? o : a))
    const n = hash8((smokeHead * 31 + nighthawkFlareDue * 17 + nighthawkFlareWave * 53 + ((time * 60) | 0)) & 255) / 255
    const side = nighthawkFlareSide
    nighthawkFlareSide = -nighthawkFlareSide
    mountAt(side * (1.3 + n * 1.7), -2.2 - n * 2.4, -2.6, nj)
    f.on = true
    f.t = 0
    f.puff = 0
    f.seed = (hash8((nighthawkFlareDue * 41 + nighthawkFlareWave * 23 + smokeHead) & 255) + ((n * 255) | 0)) & 255
    f.x = mount.x
    f.y = mount.y
    f.z = mount.z
    f.vx = nj.vx * (0.62 + n * 0.08) - mount.fx * (22 + n * 16) + mount.rx * side * (7 + n * 9)
    f.vy = nj.vy * (0.62 + n * 0.08) - mount.fy * (22 + n * 16) + mount.ry * side * (7 + n * 9)
    f.vz = nighthawkRiseNow * 0.5 - (52 + n * 34) - mount.fz * 22
    for (let k = 0; k < 2; k++) {
      addSmoke(f.x, f.y, f.z, (0.38 + n * 0.3) * sc, (hash8(k * 7 + f.seed) - 128) * 0.5, (hash8(k * 5 + f.seed) - 128) * 0.5, 0.42, 0.7, 1)
    }
    if (Math.hypot(nj.x - jets[0].x, nj.y - jets[0].y) < 900) sound('flare', 1)
  }

  function dropNighthawkFlare() {
    if (!nighthawkAlive || !nighthawkJet || nighthawkFlareDue > 0 || nighthawkFlareSets <= 0) return false
    nighthawkFlareSets--
    if (nighthawkFlareSets < FLARE_SETS && nighthawkFlareLoad <= 0) nighthawkFlareLoad = Math.max(0.5, p.flareCooldown)
    nighthawkFlareWave++
    nighthawkFlareDue = FLARE_SET_N
    nighthawkFlareGap = 0
    nighthawkFlareCd = 1.6
    if (Math.hypot(nighthawkJet.x - jets[0].x, nighthawkJet.y - jets[0].y) < 900) sound('flareSet', 1)
    spawnNighthawkFlare()
    nighthawkFlareDue--
    return true
  }

  function stepNighthawkFlares(dt) {
    const sc = jetSize()
    if (nighthawkAlive && nighthawkJet && nighthawkFlareDue > 0) {
      nighthawkFlareGap -= dt
      let guard = 0
      while (nighthawkFlareDue > 0 && nighthawkFlareGap <= 0 && guard++ < FLARE_SET_N) {
        spawnNighthawkFlare()
        nighthawkFlareDue--
        const j = hash8((nighthawkFlareDue * 13 + nighthawkFlareWave * 7 + smokeHead) & 255) / 255
        nighthawkFlareGap += FLARE_GAP * (0.7 + j * 0.6)
      }
    } else if (!nighthawkAlive) {
      nighthawkFlareDue = 0
    }
    for (const f of nighthawkFlares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      const drag = Math.exp(-dt * 2.4)
      f.vx *= drag
      f.vy *= drag
      f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      const ground = groundAt(f.x, f.y)
      if (f.z < ground + 1) { f.z = ground + 1; f.vz = 0; f.vx *= 0.4; f.vy *= 0.4 }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1 + (hash8(f.seed + smokeHead) / 255) * 0.06
        const hot = f.t < FLARE_BURN
        addSmoke(f.x, f.y, f.z, (0.4 + (hot ? 0.34 : 0.14)) * sc, (hash8(smokeHead * 11) - 128) * 0.3, (hash8(smokeHead * 7) - 128) * 0.3, hot ? 0.5 : 0.26, 1.2 + (hash8(smokeHead * 5) / 255) * 0.8, 1)
      }
    }
    if (nighthawkAlive && nighthawkFlareSets < FLARE_SETS) {
      nighthawkFlareLoad -= dt
      if (nighthawkFlareLoad <= 0) {
        nighthawkFlareSets++
        nighthawkFlareLoad = nighthawkFlareSets < FLARE_SETS ? Math.max(0.5, p.flareCooldown) : 0
      }
    } else if (nighthawkFlareSets >= FLARE_SETS) {
      nighthawkFlareLoad = 0
    }
  }

  /** F-117 Nighthawk: timed Solo stealth support wingman (streak 30 -> 60s, speed 95, boost 1.2, 15 hull bars, x3 aggro) */
  function stepNighthawk(dt) {
    stepNighthawkFlares(dt)
    if (isMp() || eagleShield || drill || starWars) {
      clearNighthawk(true)
      return
    }
    maybeTriggerNighthawk()
    if (!nighthawkAlive || !nighthawkJet) {
      nighthawkMissileCd = 0
      nighthawkGunBurst = 0
      return
    }
    nighthawkTimer -= dt
    if (nighthawkTimer <= 0) {
      clearNighthawk(false)
      return
    }
    const nj = nighthawkJet
    const sc = jetSize()
    nighthawkHitT += dt
    const nAggro = nighthawkAggroNow()
    const nBase = nighthawkSpeedNow()
    const nBoost = nighthawkBoostNow()
    if (nighthawkFlareCd > 0) nighthawkFlareCd -= dt
    if (nighthawkMissileCd > 0) nighthawkMissileCd -= dt
    if (nighthawkGunCool > 0) nighthawkGunCool -= dt
    if (nighthawkFlareSets > 0 && nighthawkFlareDue <= 0 && nighthawkFlareCd <= 0) {
      const mThreat = inbound.some(
        (m) => m.on && !m.lost && m.targetNighthawk && Math.hypot(m.x - nj.x, m.y - nj.y, m.z - nj.z) < 280 * Math.max(1, sc),
      )
      if (mThreat) dropNighthawkFlare()
    }
    let target = null
    let bestD = 1e9
    for (let i = 0; i < foes.length; i++) {
      if (foes[i].state !== 0) continue
      const d = Math.hypot(foes[i].j.x - nj.x, foes[i].j.y - nj.y)
      if (d < bestD) { bestD = d; target = { j: foes[i].j, idx: i } }
    }
    let wantRate = 0
    let speed = nBase * 0.92
    let goalZ = Math.max(groundAt(nj.x, nj.y) + 34, p.altitude)
    if (target) {
      const t = target.j
      const dx = t.x - nj.x
      const dy = t.y - nj.y
      const dist = Math.hypot(dx, dy) || 1
      const tgo = dist / SHOT_SPEED
      const ax = t.x + t.vx * tgo - nj.x
      const ay = t.y + t.vy * tgo - nj.y
      const az = t.z - nj.z
      const toAim = wrapAngle(Math.atan2(ax, -ay) - nj.yaw)
      const toRaw = wrapAngle(Math.atan2(dx, -dy) - nj.yaw)
      const maxTurn = Math.min(2.6, 1.45 * nAggro * 0.8)
      wantRate = dist < 68 ? (toRaw > 0 ? -maxTurn : maxTurn) : clamp(toAim * (2.0 * nAggro), -maxTurn, maxTurn)
      speed = dist > 560 ? nBase * nBoost : dist > 190 ? nBase * Math.min(nBoost, 1.12) : nBase * 0.92
      goalZ = Math.max(groundAt(nj.x + nj.vx * 0.8, nj.y + nj.vy * 0.8) + 30, groundAt(nj.x, nj.y) + 22, t.z)
      if (nighthawkMissileCd <= 0 && dist < 900 && dist > 100 && Math.abs(toAim) < 0.55 && !missiles.some((m) => m.on && m.target === target.idx)) {
        const slot = missiles.find((m) => !m.on)
        if (slot) {
          slot.on = true
          slot.target = target.idx
          slot.owner = 5
          slot.targetPlayer = -1
          slot.lit = false
          slot.sure = false
          slot.t = 0
          slot.drop = 0
          slot.rooster = false
          slot.nighthawk = true
          slot.af1 = false
          slot.flare = -1
          const fwd = Math.hypot(nj.vx, nj.vy) || 1
          slot.x = nj.x + (nj.vx / fwd) * 8 * sc
          slot.y = nj.y + (nj.vy / fwd) * 8 * sc
          slot.z = nj.z - 3 * sc
          slot.fx = nj.vx / fwd
          slot.fy = nj.vy / fwd
          slot.fz = 0
          slot.s = Math.max(80, fwd)
          slot.puff = 0
          nighthawkMissileCd = (5.8 + (hash8(((time * 10) | 0) * 13 + 7) / 255) * 2.4) / nAggro
          if (Math.hypot(nj.x - jets[0].x, nj.y - jets[0].y) < 1100) sound('missile', 1)
        }
      }
      const aimZ = 24 + dist * 0.3
      const gunAimed = dist < FOE_REACH * 1.15 && dist > 45 && Math.abs(toAim) < 0.22 && Math.abs(az) < aimZ
      if (gunAimed && nighthawkGunCool <= 0 && nighthawkGunBurst <= 0) {
        nighthawkGunBurst = 0.65
        nighthawkGunDue = 0
      }
      if (nighthawkGunBurst > 0) {
        nighthawkGunBurst -= dt
        if (nighthawkGunBurst <= 0) {
          nighthawkGunCool = (0.75 + (hash8(23 + ((time * 10) | 0)) / 255) * 0.55) / nAggro
        }
        nighthawkGunDue -= dt
        const al = Math.hypot(ax, ay, az) || 1
        while (nighthawkGunDue <= 0) {
          nighthawkGunDue += 1 / (9 * nAggro)
          const o = shotHead * SHOT_F
          const n = shotHead * 11 + ((time * 60) | 0)
          mountAt(nighthawkGunSide * GUN_A, GUN_B, GUN_H, nj)
          nighthawkGunSide = -nighthawkGunSide
          shots[o] = mount.x
          shots[o + 1] = mount.y
          shots[o + 2] = mount.z
          shots[o + 3] = (ax / al) * SHOT_SPEED + (hash8(n * 13) - 128) * 0.08
          shots[o + 4] = (ay / al) * SHOT_SPEED + (hash8(n * 29) - 128) * 0.08
          shots[o + 5] = (az / al) * SHOT_SPEED + (hash8(n * 43) - 128) * 0.06
          shots[o + 6] = time
          shots[o + 7] = 5
          shotHead = (shotHead + 1) % SHOT_N
        }
      }
    } else {
      nighthawkGunBurst = 0
      const lead = jets[0]
      if (ej === EJ_FLY && !lead.away) {
        const dx = lead.x - nj.x
        const dy = lead.y - nj.y
        const d = Math.hypot(dx, dy)
        wantRate = d > 280 ? clamp(wrapAngle(Math.atan2(dx, -dy) - nj.yaw) * 1.4, -1.1, 1.1) : 0.35 * Math.sin(time * 0.45 + 3.1)
        speed = d > 420 ? nBase * nBoost : nBase * 0.92
        goalZ = Math.max(groundAt(nj.x + nj.vx * 0.8, nj.y + nj.vy * 0.8) + 30, lead.z + 8)
      } else {
        wantRate = 0.35 * Math.sin(time * 0.45 + 3.1)
        speed = nBase * 0.85
      }
    }
    const k = 1 - Math.exp(-dt * 2.8)
    nj.yawRate += (wantRate - nj.yawRate) * k
    nj.yaw += nj.yawRate * dt
    nj.roll += (clamp(nj.yawRate / 0.9, -1.2, 1.2) * 0.9 - nj.roll) * (1 - Math.exp(-dt * 4))
    const now = Math.hypot(nj.vx, nj.vy) || speed
    const v = now + (speed - now) * (1 - Math.exp(-dt * 1.8))
    nj.vx = Math.sin(nj.yaw) * v
    nj.vy = -Math.cos(nj.yaw) * v
    nj.x += nj.vx * dt
    nj.y += nj.vy * dt
    const dz = clamp((goalZ - nj.z) * (1 - Math.exp(-dt * 1.6)), -75 * dt, 85 * dt)
    const zNext = Math.max(nj.z + dz, groundAt(nj.x, nj.y) + 12)
    nighthawkRiseNow = (zNext - nj.z) / Math.max(dt, 1e-4)
    nj.z = zNext
    nj.pitch += (clamp(nighthawkRiseNow / Math.max(20, v), -0.5, 0.5) - nj.pitch) * (1 - Math.exp(-dt * 3))
  }

  function damageAF1(damage = 1) {
    if (!eagleShield || eagleOutcome !== 'active' || !af1Alive || !af1Jet) return
    if (damage === 1 && af1HitT < 0.28) return
    af1HitT = 0
    af1Hp = Math.max(0, af1Hp - damage)
    af1Hits++
    const aj = af1Jet
    for (let k = 0; k < 4; k++) {
      addDebris(
        aj.x,
        aj.y,
        aj.z,
        aj.vx * 0.5 + (hash8(k * 31 + smokeHead) - 128) * 0.5,
        aj.vy * 0.5 + (hash8(k * 17 + 3) - 128) * 0.5,
        22 + hash8(k * 7 + 1) * 0.2,
        4,
      )
    }
    sound('hit', 1)
    if (af1Hp <= 0) {
      af1Alive = false
      eagleOutcome = 'lost'
      blastAt(aj.x, aj.y, aj.z, 1.9, 'kill', 1)
      for (let k = 0; k < 10; k++) {
        addDebris(
          aj.x,
          aj.y,
          aj.z,
          aj.vx * 0.4 + (hash8(k * 41 + 9) - 128) * 0.9,
          aj.vy * 0.4 + (hash8(k * 23 + 5) - 128) * 0.9,
          34 + hash8(k * 11) * 0.4,
          k & 1,
        )
      }
      af1Jet = null
    }
  }

  function stepAF1(dt) {
    if (!eagleShield || isMp()) {
      af1Jet = null
      af1Alive = false
      return
    }
    if (eagleOutcome === 'active') {
      eagleTimeLeft = Math.max(0, eagleTimeLeft - dt)
      if (eagleTimeLeft <= 0 && af1Alive) {
        eagleOutcome = 'won'
        for (const m of inbound) m.on = false
        for (const m of samInbound) m.on = false
        sound('radioIn', 1)
      }
    }
    if (!af1Alive || !af1Jet) return
    af1HitT += dt
    const aj = af1Jet
    const sc = af1Size()
    const cruise = clamp(p.af1Speed ?? 70, 20, 220)
    // Air Force 1 keeps flying strictly in a straight line (cannot attack back)
    aj.yaw = af1Heading
    aj.yawRate = 0
    aj.roll = 0
    const now = Math.hypot(aj.vx, aj.vy) || cruise
    const v = now + (cruise - now) * (1 - Math.exp(-dt * 1.5))
    aj.vx = Math.sin(aj.yaw) * v
    aj.vy = -Math.cos(aj.yaw) * v
    aj.x += aj.vx * dt
    aj.y += aj.vy * dt
    const goal = Math.max(groundAt(aj.x + aj.vx * 0.9, aj.y + aj.vy * 0.9) + 46, p.altitude + 14)
    const dz = clamp((goal - aj.z) * (1 - Math.exp(-dt * 1.1)), -24 * dt, 24 * dt)
    aj.z += dz
    aj.pitch += (clamp(dz / Math.max(dt, 1e-4) / Math.max(1, v), -0.25, 0.25) - aj.pitch) * (1 - Math.exp(-dt * 2))
    aj.z = Math.max(aj.z, groundAt(aj.x, aj.y) + 18)
    if (af1Hp > 0 && af1Hp <= af1HullMax() * 0.45 && smokeClock > 0.04) {
      addSmoke(aj.x - Math.sin(aj.yaw) * 14 * sc, aj.y + Math.cos(aj.yaw) * 14 * sc, aj.z, 1.5 * sc + 0.5, 0, 0, 0.55, 1.0, 2)
    }
  }

  // ── Autonomous AI Rescue Helicopter (roams map, lands randomly on landmasses, can be shot down)
  function heliVoxelScale() {
    return HELI_RENDER_SCALE * jetSize()
  }
  function heliAnchor() {
    const ref = jets[0]
    return ref ? { x: ref.x, y: ref.y } : { x: spawnX, y: spawnY }
  }
  function pickHeliFlySpot() {
    const anc = heliAnchor()
    const ang = heliRand() * Math.PI * 2
    const dist = 260 + heliRand() * 680
    const wx = anc.x + Math.sin(ang) * dist
    const wy = anc.y - Math.cos(ang) * dist
    const g = groundAt(wx, wy)
    const maxHeliZ = Math.max(66, cloudAltNow() - 8)
    heli.wpX = wx
    heli.wpY = wy
    heli.wpZ = clamp(Math.max(g + 34, 52 + heliRand() * 58), 44, maxHeliZ)
  }
  function pickHeliLandSpot(): boolean {
    const anc = heliAnchor()
    // Try random island/landmass locations across the world around the active area
    for (let attempt = 0; attempt < 64; attempt++) {
      const ang = heliRand() * Math.PI * 2
      const dist = 160 + heliRand() * 780
      const wx = anc.x + Math.sin(ang) * dist
      const wy = anc.y - Math.cos(ang) * dist
      if (matAt(wx, wy) < 4) continue
      const hC = groundAt(wx, wy)
      let allLand = true
      let minH = hC
      let maxH = hC
      for (const [ox, oy] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) {
        if (matAt(wx + ox, wy + oy) < 4) { allLand = false; break }
        const nh = groundAt(wx + ox, wy + oy)
        if (nh < minH) minH = nh
        if (nh > maxH) maxH = nh
      }
      if (!allLand) continue
      if (maxH - minH > (attempt < 42 ? 6 : 12)) continue
      heli.wpX = wx
      heli.wpY = wy
      heli.wpZ = hC + 0.4
      return true
    }
    // Fallback to any known SAM island site shifted onto our current tile
    if (samSites.length > 0) {
      const site = samSites[(heliRand() * samSites.length) | 0]
      const tx = anc.x + ((((site.x - anc.x) % N) + N * 1.5) % N - N * 0.5)
      const ty = anc.y + ((((site.y - anc.y) % N) + N * 1.5) % N - N * 0.5)
      if (matAt(tx, ty) >= 4) {
        heli.wpX = tx
        heli.wpY = ty
        heli.wpZ = groundAt(tx, ty) + 0.4
        return true
      }
    }
    return false
  }
  function syncHeli(forceReset = false) {
    if (starWars || onlineMode !== 'none') {
      heli.active = false
      heli.state = 'dead'
      lockHeli = false
      p2.lockHeli = false
      return
    }
    if (!forceReset && heli.active) return
    heli.active = true
    heli.seed = ((p.seed | 0) * 48271 + ((time * 1000) | 0) + 9173) >>> 0 || 1337
    const anc = heliAnchor()
    const ang = 0.65 + (heliRand() - 0.5) * 1.4
    const dist = 210 + heliRand() * 140
    heli.x = anc.x + Math.sin(ang) * dist
    heli.y = anc.y - Math.cos(ang) * dist
    const maxHeliZ = Math.max(66, cloudAltNow() - 8)
    heli.z = clamp(Math.max(groundAt(heli.x, heli.y) + 38, 62 + heliRand() * 28), 48, maxHeliZ)
    heli.yaw = wrapAngle(ang + Math.PI * 0.6)
    heli.pitch = -0.1
    heli.roll = 0
    heli.yawRate = 0
    const sp = clamp(p.speed * 0.42, 26, 56)
    heli.vx = Math.sin(heli.yaw) * sp
    heli.vy = -Math.cos(heli.yaw) * sp
    heli.vz = 0
    heli.rotorRpm = 1
    heli.hp = heli.maxHp
    heli.state = 'fly'
    heli.cruiseTimer = 10 + heliRand() * 12
    heli.landTimer = 0
    heli.respawnTimer = 0
    heli.stateTime = 0
    heli.smokeDue = 0
    lockHeli = false
    p2.lockHeli = false
    pickHeliFlySpot()
  }
  function damageHeli(damage = 1, ownerCh = 1) {
    if (!heli.active || heli.state === 'down' || heli.state === 'dead') return
    heli.hp = Math.max(0, heli.hp - damage)
    const gScale = heliVoxelScale()
    for (let k = 0; k < 4; k++) {
      addDebris(
        heli.x,
        heli.y,
        heli.z + 10 * gScale,
        heli.vx * 0.4 + (hash8(k * 29 + smokeHead) - 128) * 0.55,
        heli.vy * 0.4 + (hash8(k * 17 + 9) - 128) * 0.55,
        24 + hash8(k * 11) * 0.25,
        4,
      )
    }
    if (heli.hp > 0) {
      sound('hit', ownerCh)
      return
    }
    if (lockHeli) { lockHeli = false; lockT = 0 }
    if (p2.lockHeli) { p2.lockHeli = false; p2.lockT = 0 }
    for (const m of missiles) if (m.targetHeli) m.targetHeli = false
    const ground = groundAt(heli.x, heli.y)
    if (heli.z - ground < 7) {
      blastAt(heli.x, heli.y, ground + 2, 1.6, 'kill', ownerCh)
      for (let k = 0; k < 8; k++) {
        addDebris(heli.x, heli.y, ground + 2, (hash8(k * 41 + 3) - 128) * 0.85, (hash8(k * 23 + 7) - 128) * 0.85, 34 + hash8(k * 13) * 0.35, k & 1)
      }
      heli.state = 'dead'
      heli.respawnTimer = 18
    } else {
      blastAt(heli.x, heli.y, heli.z + 8 * gScale, 1.15, 'kill', ownerCh)
      heli.state = 'down'
      heli.vz = Math.min(heli.vz, -12)
      heli.stateTime = 0
      heli.smokeDue = 0
    }
  }
  function stepHeli(dt) {
    if (starWars || onlineMode !== 'none') {
      if (heli.active) {
        heli.active = false
        heli.state = 'dead'
      }
      return
    }
    if (!heli.active) syncHeli(true)
    if (heli.state === 'dead') {
      heli.respawnTimer -= dt
      if (heli.respawnTimer <= 0) syncHeli(true)
      return
    }

    // Spin main and tail rotors smoothly based on RPM
    heli.rotorAngle = (heli.rotorAngle + dt * (22 * heli.rotorRpm + 0.6)) % (Math.PI * 2)
    heli.tailRotorAngle = (heli.tailRotorAngle + dt * (34 * heli.rotorRpm + 0.8)) % (Math.PI * 2)

    const gScale = heliVoxelScale()
    const centerZ = heli.z + 10 * gScale
    const groundNow = groundAt(heli.x, heli.y)

    if (heli.state === 'down') {
      heli.stateTime += dt
      heli.vz -= 68 * dt
      heli.vx *= Math.exp(-dt * 0.5)
      heli.vy *= Math.exp(-dt * 0.5)
      heli.x += heli.vx * dt
      heli.y += heli.vy * dt
      heli.z += heli.vz * dt
      heli.pitch += (-0.85 - heli.pitch) * (1 - Math.exp(-dt * 2.2))
      heli.roll += 4.2 * dt
      heli.rotorRpm *= Math.exp(-dt * 1.8)
      heli.smokeDue -= dt
      if (heli.smokeDue <= 0) {
        heli.smokeDue = 0.03
        addSmoke(heli.x, heli.y, centerZ, 2.1 * gScale + 1.1, 0, 0, 0.82, 1.5, 2)
        if (smokeHead & 1) addDebris(heli.x, heli.y, centerZ, heli.vx * 0.25, heli.vy * 0.25, heli.vz + 12, 4)
      }
      const gHit = groundAt(heli.x, heli.y)
      if (heli.z <= gHit + 1.2 || heli.stateTime > 8) {
        blastAt(heli.x, heli.y, gHit + 1.5, 1.7, matAt(heli.x, heli.y) < 4 ? 'splash' : 'explosion')
        heli.state = 'dead'
        heli.respawnTimer = 18
      }
      return
    }

    // Damage smoke when low HP
    if (heli.hp <= 2) {
      heli.smokeDue -= dt
      if (heli.smokeDue <= 0) {
        heli.smokeDue = 0.075
        addSmoke(heli.x, heli.y, centerZ, 1.4 * gScale + 0.5, 0, 0, 0.52, 1.0, 2)
      }
    }

    // Subtle downwash spray/dust when hovering low over sea or land
    const agl = heli.z - groundNow
    if (agl < 22 && heli.rotorRpm > 0.65 && (smokeHead & 3) === 0 && heliRand() < dt * 16) {
      const m = matAt(heli.x, heli.y)
      const a = heliRand() * Math.PI * 2
      const out = 16 + heliRand() * 20
      addSmoke(heli.x + Math.sin(a) * 4, heli.y - Math.cos(a) * 4, groundNow + 1, 1.3 * gScale + 0.4, Math.sin(a) * out, -Math.cos(a) * out, m < 4 ? 0.55 : 0.38, 0.5, m < 4 ? 1 : 0)
    }

    // Keep helicopter in the active tiled world copy around the player
    const anc = heliAnchor()
    if (Math.abs(heli.x - anc.x) > N * 0.65) {
      const shiftX = Math.round((anc.x - heli.x) / N) * N
      heli.x += shiftX
      heli.wpX += shiftX
    }
    if (Math.abs(heli.y - anc.y) > N * 0.65) {
      const shiftY = Math.round((anc.y - heli.y) / N) * N
      heli.y += shiftY
      heli.wpY += shiftY
    }

    heli.stateTime += dt
    const cruiseSpeed = clamp(p.speed * 0.42, 26, 60)

    if (heli.state === 'landed') {
      heli.rotorRpm = Math.max(0.08, heli.rotorRpm - dt * 0.38)
      heli.vx = 0
      heli.vy = 0
      heli.vz = 0
      heli.z = groundNow + 0.4
      heli.pitch += (0 - heli.pitch) * (1 - Math.exp(-dt * 5))
      heli.roll += (0 - heli.roll) * (1 - Math.exp(-dt * 5))
      heli.yawRate = 0
      heli.landTimer -= dt
      if (heli.landTimer <= 0) {
        heli.state = 'takeoff'
        heli.stateTime = 0
      }
      return
    }

    if (heli.state === 'takeoff') {
      heli.rotorRpm = Math.min(1, heli.rotorRpm + dt * 0.55)
      if (heli.rotorRpm > 0.72) {
        const climb = 20 * clamp((heli.rotorRpm - 0.72) / 0.28, 0.2, 1)
        heli.vz += (climb - heli.vz) * (1 - Math.exp(-dt * 4))
        heli.z += heli.vz * dt
        heli.pitch += (-0.06 - heli.pitch) * (1 - Math.exp(-dt * 3))
        heli.vx = Math.sin(heli.yaw) * 10 * clamp((heli.z - groundNow) / 28, 0, 1)
        heli.vy = -Math.cos(heli.yaw) * 10 * clamp((heli.z - groundNow) / 28, 0, 1)
        heli.x += heli.vx * dt
        heli.y += heli.vy * dt
        if (heli.z >= groundNow + 34 || heli.stateTime > 5) {
          pickHeliFlySpot()
          heli.state = 'fly'
          heli.cruiseTimer = 11 + heliRand() * 12
          heli.stateTime = 0
        }
      }
      return
    }

    // 'fly' or 'approach'
    const dx = heli.wpX - heli.x
    const dy = heli.wpY - heli.y
    const dist = Math.hypot(dx, dy)
    const desiredYaw = dist > 2 ? Math.atan2(dx, -dy) : heli.yaw
    const yawErr = wrapAngle(desiredYaw - heli.yaw)
    const wantRate = clamp(yawErr * 1.6, -1.05, 1.05)
    heli.yawRate += (wantRate - heli.yawRate) * (1 - Math.exp(-dt * 3.8))
    heli.yaw = wrapAngle(heli.yaw + heli.yawRate * dt)

    let targetSpeed = cruiseSpeed
    let goalZ = Math.max(groundNow + 26, heli.wpZ)
    if (heli.state === 'approach') {
      const landGround = groundAt(heli.wpX, heli.wpY)
      if (dist < 140) targetSpeed = clamp(dist * 0.36, 5, cruiseSpeed)
      if (dist > 34) {
        goalZ = Math.max(groundNow + 18, landGround + 18)
      } else {
        goalZ = groundNow + 0.4
      }
      if (dist < 14 && Math.abs(heli.z - (groundNow + 0.4)) < 1.8 && matAt(heli.x, heli.y) >= 4) {
        heli.state = 'landed'
        heli.landTimer = 6 + heliRand() * 6
        heli.stateTime = 0
        heli.vx = 0
        heli.vy = 0
        heli.vz = 0
        heli.z = groundNow + 0.4
        return
      }
      if (heli.stateTime > 26) {
        // Timed out trying to reach landing spot; resume random cruising
        pickHeliFlySpot()
        heli.state = 'fly'
        heli.cruiseTimer = 10 + heliRand() * 8
        heli.stateTime = 0
      }
    } else {
      // 'fly': patrol randomly and occasionally land on a random landmass
      const aheadG = Math.max(
        groundNow,
        groundAt(heli.x + Math.sin(heli.yaw) * 45, heli.y - Math.cos(heli.yaw) * 45),
      )
      goalZ = Math.max(aheadG + 26, heli.wpZ)
      heli.cruiseTimer -= dt
      if (heli.cruiseTimer <= 0) {
        if (pickHeliLandSpot()) {
          heli.state = 'approach'
          heli.stateTime = 0
        } else {
          pickHeliFlySpot()
          heli.cruiseTimer = 9 + heliRand() * 8
        }
      } else if (dist < 52 || heli.stateTime > 22) {
        pickHeliFlySpot()
        heli.stateTime = 0
      }
    }

    const curSpeed = Math.hypot(heli.vx, heli.vy) || targetSpeed * 0.5
    const nextSpeed = curSpeed + (targetSpeed - curSpeed) * (1 - Math.exp(-dt * 2.2))
    heli.vx = Math.sin(heli.yaw) * nextSpeed
    heli.vy = -Math.cos(heli.yaw) * nextSpeed
    heli.x += heli.vx * dt
    heli.y += heli.vy * dt

    const climbRate = clamp((goalZ - heli.z) * 1.4, -22, 24)
    heli.vz += (climbRate - heli.vz) * (1 - Math.exp(-dt * 4))
    heli.z = Math.max(groundAt(heli.x, heli.y) + 0.4, heli.z + heli.vz * dt)

    const fwdTilt = -0.14 * clamp(nextSpeed / Math.max(1, cruiseSpeed), 0, 1)
    const targetPitch = clamp(fwdTilt + clamp(heli.vz / 48, -0.15, 0.18), -0.32, 0.22)
    const targetRoll = clamp(heli.yawRate * 0.42, -0.45, 0.45)
    heli.pitch += (targetPitch - heli.pitch) * (1 - Math.exp(-dt * 4.5))
    heli.roll += (targetRoll - heli.roll) * (1 - Math.exp(-dt * 4.5))
    heli.rotorRpm = Math.min(1, heli.rotorRpm + dt * 1.5)
  }

  // ── Weather Effects Step (Rainy / Thunderstorm / Tornado + wind turbulence)
  function stepWeather(dt: number) {
    const wNow = activeWeather()
    weatherFx.step(dt, wNow, {
      followX: follow.x,
      followY: follow.y,
      cAlt: cloudAltNow(),
      time,
      N,
      cityOn: isCityWorld(),
      groundAt,
      matAt,
      onThunder: (wx, wy, gz, isWater) => {
        sound('thunder', 0)
        for (let k = 0; k < 7; k++) {
          const a = (hash8((k * 43 + ((time * 100) | 0)) & 255) / 255) * Math.PI * 2
          const sp = 18 + (hash8((k * 19 + 5) & 255) / 255) * 38
          addDebris(wx, wy, gz + 2, Math.sin(a) * sp, -Math.cos(a) * sp, 22 + k * 6, 4)
        }
        addSmoke(wx, wy, gz + 2, isWater ? 4.5 : 3.2, 0, 0, 0.85, 0.8, isWater ? 1 : 2)
      },
    })
    if (wNow === 'tornado' && weatherFx.tornado.active && ej === EJ_FLY && !soloPreLaunch) {
      const tx = weatherFx.tornado.x
      const ty = weatherFx.tornado.y
      const baseZ = weatherFx.tornado.groundZ
      const topZ = Math.max(baseZ + 28, cloudAltNow() + 3)
      const hSpan = Math.max(1, topZ - baseZ)
      const hitsTornadoFunnel = (jx: number, jy: number, jz: number) => {
        if (jz < baseZ - 4 || jz > topZ + 4) return false
        const f = clamp((jz - baseZ) / hSpan, 0, 1)
        const swayX = Math.sin(weatherFx.tornado.swayPhase + f * 4.4) * (3 + 10 * f * (1 - f * 0.25))
        const swayY = Math.cos(weatherFx.tornado.swayPhase * 0.8 + f * 3.8) * (2.5 + 8 * f * (1 - f * 0.25))
        const funnelRad = 5.5 + Math.pow(f, 1.55) * 34 + (f < 0.08 ? (0.08 - f) * 75 : 0)
        return Math.hypot(jx - (tx + swayX), jy - (ty + swayY)) <= funnelRad + 5 * jetSize()
      }
      const lead = jets[0]
      if (lead && !lead.away && (!isMp() || mpP1Alive)) {
        if (introT > 1.9 && safeT <= 0 && hitsTornadoFunnel(lead.x, lead.y, lead.z)) {
          hull = 0
          lostJet(0)
        } else if (lead.z < cloudAltNow() + 10) {
          const dx = lead.x - tx
          const dy = lead.y - ty
          const d = Math.hypot(dx, dy)
          if (d < 64 && d > 1) {
            const pull = (1 - d / 64) * dt
            // Tangential vortex swirl + updraft inside tornado funnel
            lead.x += (-dy / d * 36 - (dx / d) * 10) * pull
            lead.y += (dx / d * 36 - (dy / d) * 10) * pull
            lead.z += 22 * pull
            shake = Math.max(shake, 0.24 * (1 - d / 64))
          }
        }
      }
      if (isLocalMp() && p2.alive && !p2.jet.away) {
        if (hitsTornadoFunnel(p2.jet.x, p2.jet.y, p2.jet.z)) {
          p2.hull = 0
          lostP2Jet(1)
        } else if (p2.jet.z < cloudAltNow() + 10) {
          const dx = p2.jet.x - tx
          const dy = p2.jet.y - ty
          const d = Math.hypot(dx, dy)
          if (d < 64 && d > 1) {
            const pull = (1 - d / 64) * dt
            p2.jet.x += (-dy / d * 34 - (dx / d) * 10) * pull
            p2.jet.y += (dx / d * 34 - (dy / d) * 10) * pull
            p2.jet.z += 20 * pull
            p2.shake = Math.max(p2.shake, 0.24 * (1 - d / 64))
          }
        }
      }
    }
  }

  // ── City Godzilla Boss (park-spawning, SAM-like target lock, 3s atomic breath beam, scream & laser SFX)
  function godzillaMouthWorld() {
    const gScale = godzillaVoxelScale()
    const cs = Math.cos(godzilla.yaw)
    const sn = Math.sin(godzilla.yaw)
    const hp = godzilla.headPitch
    const ch = Math.cos(hp)
    const sh = Math.sin(hp)
    const ly = GZ_HEAD_ATTACH[1] + ch * GZ_MOUTH_IN_HEAD[1] - sh * GZ_MOUTH_IN_HEAD[2]
    const lz = GZ_HEAD_ATTACH[2] + sh * GZ_MOUTH_IN_HEAD[1] + ch * GZ_MOUTH_IN_HEAD[2]
    return {
      x: godzilla.x + sn * ly * gScale,
      y: godzilla.y - cs * ly * gScale,
      z: godzilla.z + lz * gScale,
    }
  }

  function syncGodzilla(forceReset = false) {
    if (!isCityWorld()) {
      godzilla.active = false
      godzilla.state = 'dead'
      godzilla.beamActive = false
      lockGz = false
      return
    }
    if (!forceReset && godzilla.active) return
    godzilla.seed = ((p.seed | 0) * 65537 + ((time * 1000) | 0) + 7919) >>> 0 || 9173
    const anc = heliAnchor()
    let sx = anc.x + 180
    let sy = anc.y - 220
    if (cityParks.length > 0) {
      if (forceReset && time < 2) {
        // Initial launch: choose a park close to player spawn so Godzilla dominates the skyline right away
        let bestD = 1e9
        for (const pk of cityParks) {
          const tx = anc.x + ((((pk.x - anc.x) % N) + N * 1.5) % N - N * 0.5)
          const ty = anc.y + ((((pk.y - anc.y) % N) + N * 1.5) % N - N * 0.5)
          const d = Math.hypot(tx - anc.x, ty - anc.y)
          if (d >= 110 && d < bestD) { bestD = d; sx = tx; sy = ty }
        }
      } else {
        const pk = cityParks[(gzRand() * cityParks.length) | 0]
        sx = anc.x + ((((pk.x - anc.x) % N) + N * 1.5) % N - N * 0.5)
        sy = anc.y + ((((pk.y - anc.y) % N) + N * 1.5) % N - N * 0.5)
      }
    }
    godzilla.active = true
    godzilla.state = 'idle'
    godzilla.x = sx
    godzilla.y = sy
    godzilla.homeX = sx
    godzilla.homeY = sy
    godzilla.z = Math.max(2, groundAt(sx, sy))
    godzilla.yaw = Math.atan2(anc.x - sx, -(anc.y - sy))
    godzilla.headPitch = 0.22
    godzilla.jawOpen = 0.16
    godzilla.maxHp = godzillaHullMax()
    godzilla.hp = godzilla.maxHp
    godzilla.stateTimer = 0
    godzilla.screamCooldown = 5.5 + gzRand() * 4.0
    godzilla.attackCooldown = 4.0 + gzRand() * 2.5
    godzilla.walkPhase = 0
    godzilla.chargeGlow = 0
    godzilla.beamActive = false
    godzilla.beamT = 0
    godzilla.beamHits.clear()
    godzilla.targetKind = ''
    godzilla.targetIdx = -1
    godzilla.respawnTimer = 0
    lockGz = false
  }

  function damageGodzilla(damage = 1, ownerCh = 1) {
    if (!godzilla.active || godzilla.state === 'dead') return
    godzilla.hp = Math.max(0, godzilla.hp - damage)
    const gScale = godzillaVoxelScale()
    for (let k = 0; k < 4; k++) {
      addDebris(
        godzilla.x + (hash8(k * 19 + smokeHead) - 128) * 0.08 * gScale,
        godzilla.y + (hash8(k * 31 + 7) - 128) * 0.08 * gScale,
        godzilla.z + (18 + k * 4) * gScale,
        (hash8(k * 41 + 3) - 128) * 0.45,
        (hash8(k * 29 + 5) - 128) * 0.45,
        24 + hash8(k * 11) * 0.3,
        4,
      )
    }
    if (godzilla.hp > 0) {
      sound('hit', ownerCh)
      return
    }
    godzilla.state = 'dead'
    godzilla.beamActive = false
    godzilla.chargeGlow = 0
    godzilla.respawnTimer = 24
    if (lockGz) { lockGz = false; lockT = 0 }
    for (const m of missiles) if (m.targetMonster === 'godzilla') m.targetMonster = ''
    blastAt(godzilla.x, godzilla.y, godzilla.z + 24 * gScale, 2.4, 'kill', ownerCh)
    blastAt(godzilla.x + 10, godzilla.y - 8, godzilla.z + 12 * gScale, 1.8, 'explosion', 0)
    for (let k = 0; k < 14; k++) {
      addDebris(
        godzilla.x,
        godzilla.y,
        godzilla.z + 22 * gScale,
        (hash8(k * 53 + 9) - 128) * 0.95,
        (hash8(k * 23 + 7) - 128) * 0.95,
        36 + hash8(k * 17) * 0.45,
        k & 1 ? 4 : 1,
      )
    }
    if (!isMp() && !eagleShield && !drill && ej === EJ_FLY) {
      kills++
      did.downed++
      streak++
    }
  }

  function stepGodzilla(dt: number) {
    if (!isCityWorld()) {
      if (godzilla.active) {
        godzilla.active = false
        godzilla.state = 'dead'
        godzilla.beamActive = false
      }
      return
    }
    if (!godzilla.active) syncGodzilla(true)
    if (godzilla.state === 'dead') {
      godzilla.respawnTimer -= dt
      if (godzilla.respawnTimer <= 0) syncGodzilla(true)
      return
    }

    // Wrap into active world tile near player
    const anc = heliAnchor()
    if (Math.abs(godzilla.x - anc.x) > N * 0.65) {
      const shiftX = Math.round((anc.x - godzilla.x) / N) * N
      godzilla.x += shiftX
      godzilla.homeX += shiftX
      godzilla.beamEndX += shiftX
    }
    if (Math.abs(godzilla.y - anc.y) > N * 0.65) {
      const shiftY = Math.round((anc.y - godzilla.y) / N) * N
      godzilla.y += shiftY
      godzilla.homeY += shiftY
      godzilla.beamEndY += shiftY
    }

    // Physical collision box check against player jet -> instant death
    if (ej === EJ_FLY && !soloPreLaunch && jets[0] && !jets[0].away && (!isMp() || mpP1Alive) && introT > 1.9 && safeT <= 0) {
      const lead = jets[0]
      const gColScale = godzillaVoxelScale()
      const dx = lead.x - godzilla.x
      const dy = lead.y - godzilla.y
      const csG = Math.cos(godzilla.yaw)
      const snG = Math.sin(godzilla.yaw)
      const lx = dx * csG + dy * snG
      const ly = dx * snG - dy * csG
      const pad = 4 * jetSize()
      if (
        Math.abs(lx) <= 11.5 * gColScale + pad &&
        ly >= -14 * gColScale - pad &&
        ly <= 12.5 * gColScale + pad &&
        lead.z >= godzilla.z - 2 &&
        lead.z <= godzilla.z + 44 * gColScale + 3
      ) {
        blastAt(lead.x, lead.y, lead.z, 1.5, 'kill', 1)
        hull = 0
        lostJet(7)
        return
      }
    }

    // Pick closest live aerial target (player jet, enemy jets, helicopter, allies) just like SAM tracking
    const resolveTarget = (kind: typeof godzilla.targetKind, idx: number) => {
      if (kind === 'player') {
        const j = jets[0]
        return j && ej === EJ_FLY && !j.away && truce <= 0 ? { x: j.x, y: j.y, z: j.z } : null
      }
      if (kind === 'foe') {
        const f = foes[idx]
        return f && f.state === 0 ? { x: f.j.x, y: f.j.y, z: f.j.z } : null
      }
      if (kind === 'heli') {
        return heli.active && heli.state !== 'down' && heli.state !== 'dead' ? { x: heli.x, y: heli.y, z: heli.z + 8 * heliVoxelScale() } : null
      }
      if (kind === 'rooster') {
        return roosterAlive && roosterJet ? { x: roosterJet.x, y: roosterJet.y, z: roosterJet.z } : null
      }
      if (kind === 'nighthawk') {
        return nighthawkAlive && nighthawkJet ? { x: nighthawkJet.x, y: nighthawkJet.y, z: nighthawkJet.z } : null
      }
      return null
    }

    let bestKind: typeof godzilla.targetKind = ''
    let bestIdx = -1
    let bestPos: { x: number; y: number; z: number } | null = null
    let bestD = 1050

    // If actively firing or charging, keep tracking locked target while alive within range
    if (godzilla.state === 'beam' || godzilla.state === 'charge') {
      const keep = resolveTarget(godzilla.targetKind, godzilla.targetIdx)
      if (keep && Math.hypot(keep.x - godzilla.x, keep.y - godzilla.y) < 1200) {
        bestKind = godzilla.targetKind
        bestIdx = godzilla.targetIdx
        bestPos = keep
      }
    }

    if (!bestPos) {
      const tryCand = (kind: typeof godzilla.targetKind, idx: number, pPos: { x: number; y: number; z: number } | null) => {
        if (!pPos) return
        const d = Math.hypot(pPos.x - godzilla.x, pPos.y - godzilla.y)
        if (d < bestD) { bestD = d; bestKind = kind; bestIdx = idx; bestPos = pPos }
      }
      tryCand('player', 0, resolveTarget('player', 0))
      for (let i = 0; i < foes.length; i++) tryCand('foe', i, resolveTarget('foe', i))
      tryCand('heli', 0, resolveTarget('heli', 0))
      tryCand('rooster', 0, resolveTarget('rooster', 0))
      tryCand('nighthawk', 0, resolveTarget('nighthawk', 0))
    }

    godzilla.targetKind = bestKind
    godzilla.targetIdx = bestIdx

    const gScale = godzillaVoxelScale()
    const headBaseZ = godzilla.z + GZ_HEAD_ATTACH[2] * gScale

    // Smooth SAM-like yaw & head elevation lock onto active target
    if (bestPos) {
      const desiredYaw = Math.atan2(bestPos.x - godzilla.x, -(bestPos.y - godzilla.y))
      const yawErr = wrapAngle(desiredYaw - godzilla.yaw)
      const turnSpd = godzilla.state === 'beam' ? 1.55 : godzilla.state === 'charge' ? 1.8 : 1.15
      godzilla.yaw = wrapAngle(godzilla.yaw + clamp(yawErr, -turnSpd * dt, turnSpd * dt))
    }

    godzilla.stateTimer += dt
    godzilla.screamCooldown -= dt
    godzilla.attackCooldown -= dt

    if (godzilla.state === 'scream') {
      godzilla.chargeGlow += (0.55 - godzilla.chargeGlow) * (1 - Math.exp(-dt * 7))
      godzilla.headPitch += (0.72 - godzilla.headPitch) * (1 - Math.exp(-dt * 8))
      godzilla.jawOpen += (0.95 - godzilla.jawOpen) * (1 - Math.exp(-dt * 12))
      if (godzilla.stateTimer >= 2.1) {
        godzilla.state = 'idle'
        godzilla.stateTimer = 0
        godzilla.screamCooldown = 14 + gzRand() * 7
      }
      return
    }

    if (godzilla.state === 'charge') {
      godzilla.chargeGlow = clamp(godzilla.stateTimer / 0.95, 0, 1)
      if (bestPos) {
        const hDist = Math.max(12, Math.hypot(bestPos.x - godzilla.x, bestPos.y - godzilla.y))
        const targetPitch = clamp(Math.atan2(bestPos.z - headBaseZ, hDist), -0.18, 1.1)
        godzilla.headPitch += (targetPitch - godzilla.headPitch) * (1 - Math.exp(-dt * 8))
      }
      godzilla.jawOpen += (0.78 - godzilla.jawOpen) * (1 - Math.exp(-dt * 9))
      // PixelFX converging plasma charge wisps around mouth
      if (((godzilla.stateTimer * 24) | 0) !== (((godzilla.stateTimer - dt) * 24) | 0)) {
        const mPos = godzillaMouthWorld()
        const a = gzRand() * Math.PI * 2
        const sp = 28 + gzRand() * 24
        addDebris(mPos.x + Math.sin(a) * 14, mPos.y - Math.cos(a) * 14, mPos.z + (gzRand() - 0.5) * 10, -Math.sin(a) * sp, Math.cos(a) * sp, 4, 4)
      }
      if (godzilla.stateTimer >= 0.95) {
        godzilla.state = 'beam'
        godzilla.stateTimer = 0
        godzilla.beamT = 0
        godzilla.beamActive = true
        godzilla.beamHits.clear()
        sound('atomicBreath', 0)
      }
      return
    }

    if (godzilla.state === 'beam') {
      godzilla.beamT += dt
      godzilla.chargeGlow = 1
      godzilla.jawOpen += (0.96 - godzilla.jawOpen) * (1 - Math.exp(-dt * 14))
      const mPos = godzillaMouthWorld()
      const maxRange = 1150
      let aimX = mPos.x + Math.sin(godzilla.yaw) * maxRange * Math.cos(godzilla.headPitch)
      let aimY = mPos.y - Math.cos(godzilla.yaw) * maxRange * Math.cos(godzilla.headPitch)
      let aimZ = mPos.z + maxRange * Math.sin(godzilla.headPitch)

      if (bestPos) {
        const hDist = Math.max(12, Math.hypot(bestPos.x - godzilla.x, bestPos.y - godzilla.y))
        const targetPitch = clamp(Math.atan2(bestPos.z - mPos.z, hDist), -0.22, 1.15)
        godzilla.headPitch += (targetPitch - godzilla.headPitch) * (1 - Math.exp(-dt * 6.5))
      }

      // Compute beam direction vector from yaw + headPitch (clamped smoothly toward locked target)
      const ch = Math.cos(godzilla.headPitch)
      let bfx = Math.sin(godzilla.yaw) * ch
      let bfy = -Math.cos(godzilla.yaw) * ch
      let bfz = Math.sin(godzilla.headPitch)
      if (bestPos) {
        const dx = bestPos.x - mPos.x
        const dy = bestPos.y - mPos.y
        const dz = bestPos.z - mPos.z
        const dl = Math.hypot(dx, dy, dz) || 1
        // Only steer directly onto target if horizontally aligned within ~0.32 rad
        const yawDiff = Math.abs(wrapAngle(Math.atan2(dx, -dy) - godzilla.yaw))
        if (yawDiff < 0.36) {
          bfx = dx / dl
          bfy = dy / dl
          bfz = dz / dl
        }
      }
      godzilla.beamFx = bfx
      godzilla.beamFy = bfy
      godzilla.beamFz = bfz

      // Check segment proximity against terrain/buildings and all aircraft
      let endDist = maxRange
      const stepRay = 14
      for (let d = 28; d <= maxRange; d += stepRay) {
        const rx = mPos.x + bfx * d
        const ry = mPos.y + bfy * d
        const rz = mPos.z + bfz * d
        if (rz <= groundAt(rx, ry)) {
          endDist = d
          break
        }
      }
      aimX = mPos.x + bfx * endDist
      aimY = mPos.y + bfy * endDist
      aimZ = mPos.z + bfz * endDist
      godzilla.beamEndX = aimX
      godzilla.beamEndY = aimY
      godzilla.beamEndZ = aimZ

      // Atomic breath damage (default 5 hull bars instantly once per target per 3s blast!)
      const breathDmg = clamp(Math.round(p.godzillaBreathDamage ?? 5), 1, 20)
      const hitRadiusJet = 18 * jetSize()
      const hitRadiusHeli = 24
      const checkBeamHit = (key: string, tx: number, ty: number, tz: number, r: number): boolean => {
        if (godzilla.beamHits.has(key)) return false
        const sdx = aimX - mPos.x
        const sdy = aimY - mPos.y
        const sdz = aimZ - mPos.z
        const sl2 = sdx * sdx + sdy * sdy + sdz * sdz
        if (sl2 < 1) return false
        const u = clamp(((tx - mPos.x) * sdx + (ty - mPos.y) * sdy + (tz - mPos.z) * sdz) / sl2, 0, 1)
        const cx = mPos.x + sdx * u - tx
        const cy = mPos.y + sdy * u - ty
        const cz = mPos.z + sdz * u - tz
        if (cx * cx + cy * cy + cz * cz <= r * r) {
          godzilla.beamHits.add(key)
          return true
        }
        return false
      }

      if (ej === EJ_FLY && !jets[0].away && truce <= 0 && (!isMp() || mpP1Alive)) {
        const lead = jets[0]
        if (checkBeamHit('player', lead.x, lead.y, lead.z, hitRadiusJet)) {
          blastAt(lead.x, lead.y, lead.z, 1.35, 'blast', 1)
          hitPlayer(breathDmg, 7)
        }
      }
      for (let i = 0; i < foes.length; i++) {
        const f = foes[i]
        if (f.state !== 0) continue
        if (checkBeamHit(`foe-${i}`, f.j.x, f.j.y, f.j.z, hitRadiusJet)) {
          blastAt(f.j.x, f.j.y, f.j.z, 1.25, 'blast', 0)
          hitFoe(i, breathDmg, false, 7)
        }
      }
      if (heli.active && heli.state !== 'down' && heli.state !== 'dead') {
        const hz = heli.z + 10 * heliVoxelScale()
        if (checkBeamHit('heli', heli.x, heli.y, hz, hitRadiusHeli)) {
          blastAt(heli.x, heli.y, hz, 1.25, 'blast', 0)
          damageHeli(breathDmg, 0)
        }
      }
      if (roosterAlive && roosterJet && checkBeamHit('rooster', roosterJet.x, roosterJet.y, roosterJet.z, hitRadiusJet)) {
        blastAt(roosterJet.x, roosterJet.y, roosterJet.z, 1.2, 'blast', 0)
        damageRooster(breathDmg)
      }
      if (nighthawkAlive && nighthawkJet && checkBeamHit('nighthawk', nighthawkJet.x, nighthawkJet.y, nighthawkJet.z, hitRadiusJet)) {
        blastAt(nighthawkJet.x, nighthawkJet.y, nighthawkJet.z, 1.2, 'blast', 0)
        damageNighthawk(breathDmg)
      }

      // Continuous PixelFX spark & blue plume at beam termination / mouth
      if ((smokeHead & 1) === 0 && endDist < maxRange) {
        addSmoke(aimX, aimY, aimZ + 2, 3.2 * jetSize(), (gzRand() - 0.5) * 32, (gzRand() - 0.5) * 32, 0.78, 0.7, 2)
      }
      const camD = Math.hypot(mPos.x - cam.x, mPos.y - cam.y)
      if (camD < 360) shake = Math.max(shake, 0.14 * (1 - camD / 360))

      // Exact 3-second atomic breath beam duration
      if (godzilla.beamT >= 3.0) {
        godzilla.beamActive = false
        godzilla.state = 'idle'
        godzilla.stateTimer = 0
        godzilla.attackCooldown = 6.2 + gzRand() * 3.8
      }
      return
    }

    // 'idle' / 'roam' within park area
    godzilla.beamActive = false
    godzilla.chargeGlow *= Math.exp(-dt * 2.5)
    godzilla.jawOpen += (0.16 - godzilla.jawOpen) * (1 - Math.exp(-dt * 5))
    if (bestPos) {
      const hDist = Math.max(20, Math.hypot(bestPos.x - godzilla.x, bestPos.y - godzilla.y))
      const lookPitch = clamp(Math.atan2(bestPos.z - headBaseZ, hDist), -0.1, 0.85)
      godzilla.headPitch += (lookPitch - godzilla.headPitch) * (1 - Math.exp(-dt * 4))
    } else {
      godzilla.headPitch += (0.22 - godzilla.headPitch) * (1 - Math.exp(-dt * 4))
    }

    if (godzilla.state === 'roam') {
      const stepSpd = 6.5 * Math.min(2.2, clamp(p.godzillaSize ?? 1.4, 1, 7))
      const nx = godzilla.x + Math.sin(godzilla.yaw) * stepSpd * dt
      const ny = godzilla.y - Math.cos(godzilla.yaw) * stepSpd * dt
      if (Math.hypot(nx - godzilla.homeX, ny - godzilla.homeY) < 28 && groundAt(nx, ny) <= 8 && matAt(nx, ny) >= 4) {
        godzilla.x = nx
        godzilla.y = ny
        godzilla.z = groundAt(nx, ny)
        godzilla.walkPhase += dt * 4.5
      }
      if (godzilla.stateTimer >= 3.2) {
        godzilla.state = 'idle'
        godzilla.stateTimer = 0
      }
    } else {
      godzilla.walkPhase += dt * 1.4
      if (godzilla.stateTimer >= 3.5) {
        godzilla.state = 'roam'
        godzilla.stateTimer = 0
      }
    }

    // Trigger atomic breath attack or periodic scream
    if (godzilla.attackCooldown <= 0 && bestPos && Math.hypot(bestPos.x - godzilla.x, bestPos.y - godzilla.y) < 980) {
      godzilla.state = 'charge'
      godzilla.stateTimer = 0
      return
    }
    if (godzilla.screamCooldown <= 0) {
      godzilla.state = 'scream'
      godzilla.stateTimer = 0
      sound('godzillaScream', 0)
    }
  }

  // ── City King Kong Boss (spawns randomly on skyscraper rooftops, 200 Hull bars, chest-beat & rooftop slam)
  function syncKingKong(forceReset = false) {
    if (!isCityWorld()) {
      kingKong.active = false
      kingKong.state = 'dead'
      lockKong = false
      return
    }
    if (!forceReset && kingKong.active) return
    kingKong.seed = ((p.seed | 0) * 31337 + ((time * 1000) | 0) + 5150) >>> 0 || 5150
    const anc = heliAnchor()
    let rx = anc.x - 160
    let ry = anc.y - 260
    let rz = Math.max(18, groundAt(rx, ry))
    if (cityRoofs.length > 0) {
      if (forceReset && time < 2) {
        let bestD = 1e9
        for (const rf of cityRoofs) {
          const tx = anc.x + ((((rf.x - anc.x) % N) + N * 1.5) % N - N * 0.5)
          const ty = anc.y + ((((rf.y - anc.y) % N) + N * 1.5) % N - N * 0.5)
          const d = Math.hypot(tx - anc.x, ty - anc.y)
          if (d >= 130 && d < bestD) { bestD = d; rx = tx; ry = ty; rz = groundAt(tx, ty) || rf.z }
        }
      } else {
        const rf = cityRoofs[(kkRand() * cityRoofs.length) | 0]
        rx = anc.x + ((((rf.x - anc.x) % N) + N * 1.5) % N - N * 0.5)
        ry = anc.y + ((((rf.y - anc.y) % N) + N * 1.5) % N - N * 0.5)
        rz = groundAt(rx, ry) || rf.z
      }
    }
    kingKong.active = true
    kingKong.state = 'chestBeat'
    kingKong.x = rx
    kingKong.y = ry
    kingKong.z = rz
    kingKong.yaw = Math.atan2(anc.x - rx, -(anc.y - ry))
    kingKong.maxHp = 200
    kingKong.hp = 200
    kingKong.animT = 0
    kingKong.stateTimer = 4.2
    kingKong.slamFired = false
    kingKong.respawnTimer = 0
    lockKong = false
  }

  function damageKingKong(damage = 1, ownerCh = 1) {
    if (!kingKong.active || kingKong.state === 'dead') return
    kingKong.hp = Math.max(0, kingKong.hp - damage)
    for (let k = 0; k < 4; k++) {
      addDebris(
        kingKong.x,
        kingKong.y,
        kingKong.z + 14 * KINGKONG_VOXEL_SCALE,
        (hash8(k * 37 + smokeHead) - 128) * 0.45,
        (hash8(k * 19 + 11) - 128) * 0.45,
        22 + hash8(k * 13) * 0.28,
        4,
      )
    }
    if (kingKong.hp > 0) {
      sound('hit', ownerCh)
      return
    }
    kingKong.state = 'dead'
    kingKong.respawnTimer = 18
    if (lockKong) { lockKong = false; lockT = 0 }
    for (const m of missiles) if (m.targetMonster === 'kong') m.targetMonster = ''
    blastAt(kingKong.x, kingKong.y, kingKong.z + 14 * KINGKONG_VOXEL_SCALE, 1.9, 'kill', ownerCh)
    for (let k = 0; k < 10; k++) {
      addDebris(
        kingKong.x,
        kingKong.y,
        kingKong.z + 14 * KINGKONG_VOXEL_SCALE,
        (hash8(k * 43 + 7) - 128) * 0.85,
        (hash8(k * 29 + 5) - 128) * 0.85,
        30 + hash8(k * 17) * 0.35,
        k & 1,
      )
    }
    if (!isMp() && !eagleShield && !drill && ej === EJ_FLY) {
      kills++
      did.downed++
      streak++
    }
  }

  function stepKingKong(dt: number) {
    if (!isCityWorld()) {
      if (kingKong.active) {
        kingKong.active = false
        kingKong.state = 'dead'
      }
      return
    }
    if (!kingKong.active) syncKingKong(true)
    if (kingKong.state === 'dead') {
      kingKong.respawnTimer -= dt
      if (kingKong.respawnTimer <= 0) syncKingKong(true)
      return
    }
    const anc = heliAnchor()
    if (Math.abs(kingKong.x - anc.x) > N * 0.65) kingKong.x += Math.round((anc.x - kingKong.x) / N) * N
    if (Math.abs(kingKong.y - anc.y) > N * 0.65) kingKong.y += Math.round((anc.y - kingKong.y) / N) * N
    kingKong.z = groundAt(kingKong.x, kingKong.y)

    // Physical collision box check against player jet -> instant death
    if (ej === EJ_FLY && !soloPreLaunch && jets[0] && !jets[0].away && (!isMp() || mpP1Alive) && introT > 1.9 && safeT <= 0) {
      const lead = jets[0]
      const kScale = KINGKONG_VOXEL_SCALE
      const dx = lead.x - kingKong.x
      const dy = lead.y - kingKong.y
      const csK = Math.cos(kingKong.yaw)
      const snK = Math.sin(kingKong.yaw)
      const lx = dx * csK + dy * snK
      const ly = dx * snK - dy * csK
      const pad = 4 * jetSize()
      if (
        Math.abs(lx) <= 12 * kScale + pad &&
        Math.abs(ly) <= 8.5 * kScale + pad &&
        lead.z >= kingKong.z - 2 &&
        lead.z <= kingKong.z + 27 * kScale + 3
      ) {
        blastAt(lead.x, lead.y, lead.z, 1.5, 'kill', 1)
        hull = 0
        lostJet(7)
        return
      }
    }

    const targetYaw = Math.atan2(anc.x - kingKong.x, -(anc.y - kingKong.y))
    const yawErr = wrapAngle(targetYaw - kingKong.yaw)
    kingKong.yaw = wrapAngle(kingKong.yaw + clamp(yawErr, -1.2 * dt, 1.2 * dt))

    kingKong.animT += dt
    kingKong.stateTimer -= dt
    if (kingKong.state === 'slam' && !kingKong.slamFired && kingKong.animT >= 0.72) {
      kingKong.slamFired = true
      // PixelFX rooftop concrete dust burst
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        addSmoke(kingKong.x + Math.sin(a) * 6, kingKong.y - Math.cos(a) * 6, kingKong.z + 2, 2.2, Math.sin(a) * 24, -Math.cos(a) * 24, 0.55, 0.6, 0)
      }
    }
    if (kingKong.stateTimer <= 0) {
      const r = kkRand()
      if (r < 0.42) {
        kingKong.state = 'chestBeat'
        kingKong.stateTimer = 3.2 + kkRand() * 2.2
      } else if (r < 0.7) {
        kingKong.state = 'slam'
        kingKong.stateTimer = 1.6
        kingKong.slamFired = false
      } else {
        kingKong.state = 'idle'
        kingKong.stateTimer = 3.4 + kkRand() * 2.6
      }
      kingKong.animT = 0
    }
  }

  function stepEnemyFlares(dt) {
    const sc = jetSize()
    for (const f of enemyFlares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      const drag = Math.exp(-dt * 2.4)
      f.vx *= drag
      f.vy *= drag
      f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      const ground = groundAt(f.x, f.y)
      if (f.z < ground + 1) { f.z = ground + 1; f.vz = 0; f.vx *= 0.4; f.vy *= 0.4 }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1 + (hash8(f.seed + smokeHead) / 255) * 0.06
        const hot = f.t < FLARE_BURN
        addSmoke(f.x, f.y, f.z, (0.4 + (hot ? 0.34 : 0.14)) * sc, (hash8(smokeHead * 11) - 128) * 0.3, (hash8(smokeHead * 7) - 128) * 0.3, hot ? 0.5 : 0.26, 1.2 + (hash8(smokeHead * 5) / 255) * 0.8, 1)
      }
    }
  }

  function stepFlares(dt) {
    const sc = jetSize()
    if (flareDue > 0) {
      flareGap -= dt
      let guard = 0
      while (flareDue > 0 && flareGap <= 0 && guard++ < FLARE_SET_N) {
        spawnFlare()
        flareDue--
        const j = hash8((flareDue * 13 + flareWave * 7 + smokeHead) & 255) / 255
        flareGap += FLARE_GAP * (0.7 + j * 0.6)
      }
    }
    for (const f of flares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      const drag = Math.exp(-dt * 2.4)
      f.vx *= drag
      f.vy *= drag
      f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      const ground = groundAt(f.x, f.y)
      if (f.z < ground + 1) { f.z = ground + 1; f.vz = 0; f.vx *= 0.4; f.vy *= 0.4 }
      // each one pours out its own thin thread of white smoke
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1 + (hash8(f.seed + smokeHead) / 255) * 0.06
        const hot = f.t < FLARE_BURN
        addSmoke(f.x, f.y, f.z, (0.4 + (hot ? 0.34 : 0.14)) * sc, (hash8(smokeHead * 11) - 128) * 0.3, (hash8(smokeHead * 7) - 128) * 0.3, hot ? 0.5 : 0.26, 1.2 + (hash8(smokeHead * 5) / 255) * 0.8, 1)
      }
    }
    if (flareSets < FLARE_SETS) {
      flareLoad -= dt
      if (flareLoad <= 0) {
        flareSets++
        flareLoad = flareSets < FLARE_SETS ? Math.max(0.5, p.flareCooldown) : 0
      }
    } else flareLoad = 0
  }

  function stepSam(dt) {
    if (starWars) {
      for (const m of samInbound) m.on = false
      return
    }
    const sc = jetSize()
    const lead = jets[0]
    if (samSitesSeed !== (p.seed | 0) || samSitesLand !== p.land) rebuildSamSites()
    const p1Up = ej === EJ_FLY && truce <= 0 && (!isMp() || mpP1Alive)
    const p2Up = isMp() && p2.alive && p2.truce <= 0
    // launch from sites on land when a player is flying above land
    if (p.sam && (p1Up || p2Up) && introT > 4 && mpWinner === 0) {
      const p1OverLand = p1Up && matAt(lead.x, lead.y) >= 4
      const p2OverLand = p2Up && matAt(p2.jet.x, p2.jet.y) >= 4
      const airborne = samInbound.filter((m) => m.on).length
      const cap = Math.max(1, Math.round(p.samMax))
      if ((p1OverLand || p2OverLand) && airborne < cap) {
        samFireTimer -= dt
        if (samFireTimer <= 0) {
          samFireTimer = Math.max(0.5, p.samInterval)
          // pick nearest ready launcher on land near whichever player is over land
          let best = null
          for (const s of samSites) {
            if (p1OverLand) {
              const d = Math.hypot(lead.x - s.x, lead.y - s.y)
              if (d <= 800 && d >= 60 && (!best || d < best.d)) best = { s, d, targetPlayer: 0 }
            }
            if (p2OverLand) {
              const d = Math.hypot(p2.jet.x - s.x, p2.jet.y - s.y)
              if (d <= 800 && d >= 60 && (!best || d < best.d)) best = { s, d, targetPlayer: 1 }
            }
          }
          if (best) {
            const slot = samInbound.find((m) => !m.on)
            if (slot) {
              const s = best.s
              // SAM missiles strictly target only the player (never enemies or allies)
              const tgt = best.targetPlayer === 1 ? p2.jet : lead
              const dx = tgt.x - s.x
              const dy = tgt.y - s.y
              const d = Math.max(0.001, Math.hypot(dx, dy))
              slot.on = true
              slot.lost = false
              slot.flare = -1
              slot.targetRooster = false
              slot.targetNighthawk = false
              slot.targetAf1 = false
              slot.targetPlayer = best.targetPlayer
              slot.t = 0
              slot.lostT = 0
              slot.puff = 0
              slot.x = s.x
              slot.y = s.y
              slot.z = s.z
              slot.fx = (dx / d) * 0.65
              slot.fy = (dy / d) * 0.65
              slot.fz = 0.75
              const fl = Math.hypot(slot.fx, slot.fy, slot.fz) || 1
              slot.fx /= fl; slot.fy /= fl; slot.fz /= fl
              slot.s = Math.max(80, p.speed * 0.6)
              sound('foeMissile', best.targetPlayer === 1 ? 2 : 1)
            }
          }
        }
      } else {
        samFireTimer = Math.max(0.5, p.samInterval)
      }
    } else {
      samFireTimer = Math.max(0.5, p.samInterval || 6)
    }

    for (const m of samInbound) {
      if (!m.on) continue
      m.t += dt
      const isAllyTgt = !!(m.targetRooster || m.targetNighthawk || m.targetAf1)
      const isP2Tgt = !isAllyTgt && m.targetPlayer === 1
      const tgt = m.targetRooster && roosterAlive && roosterJet ? roosterJet : m.targetNighthawk && nighthawkAlive && nighthawkJet ? nighthawkJet : m.targetAf1 && af1Alive && af1Jet ? af1Jet : isP2Tgt ? p2.jet : lead
      const tgtAlive = m.targetRooster ? roosterAlive : m.targetNighthawk ? nighthawkAlive : m.targetAf1 ? af1Alive : isP2Tgt ? p2.alive : (ej === EJ_FLY && (!isMp() || mpP1Alive) && !lead.away)
      const decoy = isAllyTgt ? null : flareLock(m, isP2Tgt ? 1 : 0)
      const gx = (decoy ? decoy.x : tgt.x) - m.x
      const gy = (decoy ? decoy.y : tgt.y) - m.y
      const gz = (decoy ? decoy.z : tgt.z - 1 * sc) - m.z
      const far = Math.hypot(gx, gy, gz) || 1
      if (!m.lost && !tgtAlive) m.lost = true
      if (!m.lost) {
        const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / far, -1, 1)
        const off = Math.acos(cosA)
        const k = off < 1e-4 ? 1 : Math.min(1, (3.1 * dt) / off)
        m.fx += (gx / far - m.fx) * k
        m.fy += (gy / far - m.fy) * k
        m.fz += (gz / far - m.fz) * k
        const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
        m.fx /= fl; m.fy /= fl; m.fz /= fl
        const top = clamp(p.samSpeed, 120, 900)
        m.s = Math.min(top, m.s + 320 * dt)
        const tgtRise = isAllyTgt ? 0 : isP2Tgt ? p2.riseNow : riseNow
        const closing = Math.max(50, m.s - (tgt.vx * gx + tgt.vy * gy + tgtRise * gz) / far)
        const tti = far / closing
        if (!decoy && !isAllyTgt) {
          if (isP2Tgt && tti < p2.threatT) {
            p2.threatT = tti
            p2.threatFrom = wrapAngle(Math.atan2(-gx, gy) - p2.jet.yaw)
          } else if (!isP2Tgt && tti < threatT) {
            threatT = tti
            threatFrom = wrapAngle(Math.atan2(-gx, gy) - lead.yaw)
          }
        }
        if (far < (decoy ? 8 : 7) * sc + closing * dt) {
          if (decoy) {
            decoy.on = false
            m.on = false
            decoys++
            blastAt(decoy.x, decoy.y, decoy.z, 0.65, 'blast', isP2Tgt ? 2 : 1)
            continue
          }
          const rolling = !isAllyTgt && tgt.stunt >= 0 && tgt.stunt <= PARRY
          const looping = !isAllyTgt && (isP2Tgt
            ? ((p2.jet.loop >= 0 && p2.jet.loop < 0.3) || (p2.flipping && Math.abs(p2.climbCmd) < 1.9))
            : ((lead.loop >= 0 && lead.loop < 0.3) || (flipping && Math.abs(climbCmd) < 1.9)))
          if (rolling || looping) {
            m.lost = true
            m.lostT = 0
            evades++
            sound('evade', isP2Tgt ? 2 : 1)
            const pl = Math.hypot(m.fx, m.fy) || 1
            const px = -m.fy / pl
            const py = m.fx / pl
            const sideOf = (m.x - tgt.x) * px + (m.y - tgt.y) * py >= 0 ? 1 : -1
            m.x = tgt.x - m.fx * 17 * sc + px * sideOf * 12 * sc
            m.y = tgt.y - m.fy * 17 * sc + py * sideOf * 12 * sc
            m.z = tgt.z + 2.5 * sc
            m.fz *= 0.3
            if (isP2Tgt) {
              p2.counterT = COUNTER_OPEN
              p2.counterFoe = -1
              p2.counterIsP1 = false
            } else {
              const len = isMp() ? 0 : clamp(p.slowMo, 0, 3)
              if (len > 0.05) { slowT = len; sound('slowmo') }
              counterT = len + COUNTER_OPEN
              counterFoe = -1
              mpP1CounterIsP2 = false
            }
          } else {
            m.on = false
            blastAt(tgt.x, tgt.y, tgt.z, 1.1, 'blast', isP2Tgt ? 2 : 1)
            did.struck++
            if (drill) sound('hit', isP2Tgt ? 2 : 1)
            else if (m.targetRooster && roosterAlive) damageRooster(FOE_MISSILE_HIT)
            else if (m.targetNighthawk && nighthawkAlive) damageNighthawk(FOE_MISSILE_HIT)
            else if (m.targetAf1 && af1Alive && af1Jet) damageAF1(2)
            else if (isP2Tgt) hitP2(FOE_MISSILE_HIT, 1)
            else hitPlayer(FOE_MISSILE_HIT, 1)
            continue
          }
        }
      } else {
        m.lostT += dt
        if (m.lostT > 0.7) { m.on = false; blastAt(m.x, m.y, m.z, 0.9); continue }
      }
      m.puff -= dt
      if (m.puff <= 0) {
        m.puff = 0.018
        addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (1.1 + (hash8(smokeHead * 7) / 255) * 0.8) * sc, 0, 0, 0.6, 1 + (hash8(smokeHead * 5) / 255) * 0.5, 1)
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += m.fz * m.s * dt
      const ground = groundAt(m.x, m.y)
      if (m.z <= ground + 1 || m.t > 10) {
        m.on = false
        blastAt(m.x, m.y, Math.max(m.z, ground + 1))
      }
    }
  }

  /** the enemy's missiles in the air: after P1 or P2, until one is thrown off or arrives */
  function stepInbound(dt) {
    const sc = jetSize()
    const lead = jets[0]
    threatT = 99
    p2.threatT = 99
    for (const m of inbound) {
      if (!m.on) continue
      m.t += dt
      const isAllyTgt = !!(m.targetRooster || m.targetNighthawk || m.targetAf1)
      const isP2Tgt = !isAllyTgt && m.targetPlayer === 1
      const tgt = m.targetRooster && roosterAlive && roosterJet ? roosterJet : m.targetNighthawk && nighthawkAlive && nighthawkJet ? nighthawkJet : m.targetAf1 && af1Alive && af1Jet ? af1Jet : isP2Tgt ? p2.jet : lead
      const tgtAlive = m.targetRooster ? roosterAlive : m.targetNighthawk ? nighthawkAlive : m.targetAf1 ? af1Alive : isP2Tgt ? p2.alive : (ej === EJ_FLY && (!isMp() || mpP1Alive))
      const tgtRise = m.targetRooster ? roosterRiseNow : m.targetNighthawk ? nighthawkRiseNow : isAllyTgt ? 0 : isP2Tgt ? p2.riseNow : riseNow
      const mine = Math.hypot(tgt.vx, tgt.vy, tgtRise)
      m.s = Math.min(Math.max(p.speed * 1.2, mine) + 170, m.s + 260 * dt)
      const decoy = m.targetAf1 ? null : m.targetRooster ? flareLock(m, 2) : m.targetNighthawk ? flareLock(m, 3) : flareLock(m, isP2Tgt ? 1 : 0)
      const gx = (decoy ? decoy.x : tgt.x) - m.x
      const gy = (decoy ? decoy.y : tgt.y) - m.y
      const gz = (decoy ? decoy.z : tgt.z) - m.z
      const far = Math.hypot(gx, gy, gz) || 1
      if (!m.lost && !tgtAlive) m.lost = true
      if (!m.lost) {
        const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / far, -1, 1)
        const off = Math.acos(cosA)
        const k = off < 1e-4 ? 1 : Math.min(1, (2.8 * dt) / off)
        m.fx += (gx / far - m.fx) * k
        m.fy += (gy / far - m.fy) * k
        m.fz += (gz / far - m.fz) * k
        const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
        m.fx /= fl
        m.fy /= fl
        m.fz /= fl
        const closing = Math.max(50, m.s - (tgt.vx * gx + tgt.vy * gy + tgtRise * gz) / far)
        const tti = far / closing
        if (!decoy && !isAllyTgt) {
          if (isP2Tgt && tti < p2.threatT) {
            p2.threatT = tti
            p2.threatFrom = wrapAngle(Math.atan2(-gx, gy) - p2.jet.yaw)
          } else if (!isP2Tgt && tti < threatT) {
            threatT = tti
            threatFrom = wrapAngle(Math.atan2(-gx, gy) - lead.yaw)
          }
        }
        const hitReach = decoy ? 8 * sc : m.targetAf1 ? 10 * af1Size() : 7 * sc
        if (far < hitReach + closing * dt) {
          if (decoy) {
            decoy.on = false
            m.on = false
            if (!m.targetRooster && !m.targetNighthawk) decoys++
            blastAt(decoy.x, decoy.y, decoy.z, 0.65, 'blast', isP2Tgt ? 2 : (m.targetRooster || m.targetNighthawk) ? 0 : 1)
            continue
          }
          const rolling = !isAllyTgt && tgt.stunt >= 0 && tgt.stunt <= PARRY
          const looping = !isAllyTgt && (isP2Tgt
            ? ((p2.jet.loop >= 0 && p2.jet.loop < 0.3) || (p2.flipping && Math.abs(p2.climbCmd) < 1.9))
            : ((lead.loop >= 0 && lead.loop < 0.3) || (flipping && Math.abs(climbCmd) < 1.9)))
          if (rolling || looping) {
            m.lost = true
            m.lostT = 0
            evades++
            sound('evade', isP2Tgt ? 2 : 1)
            const pl = Math.hypot(m.fx, m.fy) || 1
            const px = -m.fy / pl
            const py = m.fx / pl
            const sideOf = (m.x - tgt.x) * px + (m.y - tgt.y) * py >= 0 ? 1 : -1
            m.x = tgt.x - m.fx * 17 * sc + px * sideOf * 12 * sc
            m.y = tgt.y - m.fy * 17 * sc + py * sideOf * 12 * sc
            m.z = tgt.z + 2.5 * sc
            m.fz *= 0.3
            if (isP2Tgt) {
              p2.counterT = COUNTER_OPEN
              p2.counterFoe = m.from
              p2.counterIsP1 = false
            } else {
              const len = isMp() ? 0 : clamp(p.slowMo, 0, 3)
              if (len > 0.05) {
                slowT = len
                sound('slowmo')
              }
              counterT = len + COUNTER_OPEN
              counterFoe = m.from
              mpP1CounterIsP2 = false
            }
          } else {
            m.on = false
            blastAt(tgt.x, tgt.y, tgt.z, m.targetAf1 ? 1.35 : 1.1, 'blast', isP2Tgt ? 2 : 1)
            did.struck++
            const mDmg = m.fromMegatron
              ? FOE_MISSILE_HIT * megatronMissileDmgNow()
              : m.fromStarscream
                ? FOE_MISSILE_HIT * starscreamMissileDmgNow()
                : FOE_MISSILE_HIT
            const mAttacker = m.fromMegatron ? 6 : m.fromStarscream ? 3 : 1
            if (drill) sound('hit', isP2Tgt ? 2 : 1)
            else if (m.targetRooster && roosterAlive) damageRooster(mDmg)
            else if (m.targetNighthawk && nighthawkAlive) damageNighthawk(mDmg)
            else if (m.targetAf1 && af1Alive && af1Jet) damageAF1(2)
            else if (isP2Tgt) hitP2(mDmg, mAttacker)
            else hitPlayer(mDmg, mAttacker)
            continue
          }
        }
      } else {
        m.lostT += dt
        if (m.lostT > 0.7) {
          m.on = false
          blastAt(m.x, m.y, m.z, 0.9)
          continue
        }
      }
      m.puff -= dt
      if (m.puff <= 0) {
        m.puff = 0.018
        addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (1.1 + (hash8(smokeHead * 7) / 255) * 0.8) * sc, 0, 0, 0.6, 1 + (hash8(smokeHead * 5) / 255) * 0.5, 1)
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += m.fz * m.s * dt
      const ground = groundAt(m.x, m.y)
      if (m.z <= ground + 1 || m.t > 9) {
        m.on = false
        blastAt(m.x, m.y, Math.max(m.z, ground + 1))
      }
    }
  }
  /** one of the enemy's rounds (or P2's) strikes Player 1's jet: enough of them and it is lost */
  function hitPlayer(damage = 1, attacker = 1) {
    if (ej !== EJ_FLY || truce > 0 || (starWars && starWarsOutcome === 'lost') || (isMp() && !mpP1Alive) || (damage === 1 && hullT < 0.14)) return
    const lead = jets[0]
    hull -= damage
    hullT = 0
    shake = Math.max(shake, 0.4)
    flash = Math.max(flash, 0.12)
    sound('hit', 1)
    for (let k = 0; k < 4; k++) addDebris(lead.x, lead.y, lead.z, lead.vx * 0.6 + (hash8(k * 31 + smokeHead) - 128) * 0.4, lead.vy * 0.6 + (hash8(k * 17 + 3) - 128) * 0.4, 18 + hash8(k * 7 + 1) * 0.2, 4)
    if (hull <= 0) lostJet(attacker)
  }
  function lostJet(attacker = 1) {
    const lead = jets[0]
    blastAt(lead.x, lead.y, lead.z, 1.4, 'kill', 1)
    if (starWars) {
      if (starWarsOutcome === 'active') {
        starWarsOutcome = 'lost'
        deaths++
        streak = 0
        hull = 0
        firing = false
        slowT = 0
        counterT = 0
        volley = 0
        flareSets = FLARE_SETS
        flareLoad = 0
        flareDue = 0
        for (const f of flares) f.on = false
        lead.glass = false
        lead.lid = 0
        wreck = lead
        wreckVz = Math.min(climbV, -34)
        burning = true
        const fresh = makeJet(lead.x, lead.y, lead.z, lead.yaw)
        fresh.away = true
        fresh.xwing = true
        jets[0] = fresh
      }
      return
    }
    if (!isMp() && (attacker === 3 || attacker === 6)) {
      sound('starscreamTaunt', 1)
    }
    deaths++
    streak = 0
    if (!isMp()) {
      starscreamTriggeredStreak = 0
      roosterTriggeredStreak = 0
      nighthawkTriggeredStreak = 0
      if (!hasActiveMegatron()) megatronTriggeredStreak = 0
      if (batwing || xjet) {
        batwing = false
        xjet = false
        cockpit = null
        cockpitDue = 0.05
        rebuildPalettes()
      }
    }
    flareSets = FLARE_SETS
    flareLoad = 0
    flareDue = 0
    for (const f of flares) f.on = false
    hull = playerHullMax()
    slowT = 0
    counterT = 0
    volley = 0
    if (isMp()) {
      if (attacker === 2 && mpWinner === 0) {
        p2.kills++
        if (p2.kills >= killGoal()) mpWinner = 2
      }
      mpP1Alive = false
      mpP1RespawnT = 2.4
      if (p2.lockP1) { p2.lockP1 = false; p2.lockT = 0 }
      lead.glass = false
      lead.lid = 0
      wreck = lead
      wreckVz = Math.min(climbV, -34)
      burning = true
      const fresh = makeJet(lead.x, lead.y, lead.z, lead.yaw)
      fresh.away = true
      jets[0] = fresh
      return
    }
    kills = 0
    startEject()
    burning = true
  }
  /** one of P1's or AI's rounds/missiles strikes Player 2's jet */
  function hitP2(damage = 1, attacker = 1) {
    if (!isMp() || !p2.alive || p2.truce > 0 || (damage === 1 && p2.hullT < 0.14)) return
    const j = p2.jet
    p2.hull -= damage
    p2.hullT = 0
    p2.shake = Math.max(p2.shake, 0.4)
    p2.flash = Math.max(p2.flash, 0.12)
    sound('hit', 2)
    for (let k = 0; k < 4; k++) addDebris(j.x, j.y, j.z, j.vx * 0.6 + (hash8(k * 31 + smokeHead) - 128) * 0.4, j.vy * 0.6 + (hash8(k * 17 + 3) - 128) * 0.4, 18 + hash8(k * 7 + 1) * 0.2, 4)
    if (p2.hull <= 0) lostP2Jet(attacker)
  }
  /** Player 2's jet is lost in multiplayer */
  function lostP2Jet(attacker = 1) {
    if (!isMp() || !p2.alive) return
    const j = p2.jet
    blastAt(j.x, j.y, j.z, 1.4, 'kill', 2)
    p2.deaths++
    p2.flareSets = FLARE_SETS
    p2.flareLoad = 0
    p2.flareDue = 0
    for (const f of p2.flares) f.on = false
    p2.hull = HULL
    p2.counterT = 0
    p2.volley = 0
    if (attacker === 0 && mpWinner === 0) {
      kills++
      streak++
      if (kills >= killGoal()) mpWinner = 1
    }
    p2.alive = false
    p2.respawnT = 2.4
    p2.firing = false
    if (lockP2) { lockP2 = false; lockT = 0 }
    j.glass = false
    j.lid = 0
    p2.wreck = j
    p2.wreckVz = Math.min(p2.riseNow, -34)
    p2.burning = true
    const fresh = makeJet(j.x, j.y, j.z, j.yaw)
    fresh.p2 = true
    fresh.away = true
    p2.jet = fresh
  }
  /** an enemy is hit: by a cannon round (1), or by a missile, which is the end of it */
  function hitFoe(i, damage, credit = true, owner = 0) {
    const f = foes[i]
    if (!f || f.state !== 0) return
    const j = f.j
    if (f.isMegatron && damage > 0) megatronHitT = 0
    f.hp -= damage
    for (let k = 0; k < 3; k++) addDebris(j.x, j.y, j.z, j.vx * 0.5 + (hash8(k * 31 + i) - 128) * 0.5, j.vy * 0.5 + (hash8(k * 17 + 3) - 128) * 0.5, 20 + hash8(k * 7 + 1) * 0.2, 4)
    if (f.hp > 0) return
    // shot down
    const wasStarscream = !!f.isStarscream
    const wasMegatron = !!f.isMegatron
    const wasBoss = wasStarscream || wasMegatron
    if (credit) {
      if (owner === 2) {
        if (mpWinner === 0) {
          p2.kills++
          if (isMp() && p2.kills >= killGoal()) mpWinner = 2
        }
      } else if (owner === 4) {
        roosterKills++
        if (!isMp() && !eagleShield && !drill && ej === EJ_FLY) {
          kills++
          did.downed++
          streak++
        }
      } else if (owner === 5) {
        nighthawkKills++
        if (!isMp() && !eagleShield && !drill && ej === EJ_FLY) {
          kills++
          did.downed++
          streak++
        }
      } else {
        if (mpWinner === 0) {
          kills++
          if (isMp() && kills >= killGoal()) mpWinner = 1
        }
        if (eagleShield && eagleOutcome === 'active') eagleKills++
        did.downed++
        streak++
      }
      if (!isMp() && !eagleShield && !drill && !starWars) {
        if (!wasBoss) maybeTriggerStarscream()
        if (!wasMegatron) maybeTriggerMegatron()
        maybeTriggerRooster()
        maybeTriggerNighthawk()
      }
    }
    if (wasBoss) {
      // Starscream and Megatron blow up immediately on kill and never linger on the map
      blastAt(j.x, j.y, j.z, 2.2, 'kill', owner === 2 ? 2 : 1)
      for (let k = 0; k < 12; k++) addDebris(j.x, j.y, j.z, j.vx * 0.4 + (hash8(k * 53 + 9) - 128) * 0.85, j.vy * 0.4 + (hash8(k * 29 + 5) - 128) * 0.85, 36 + hash8(k * 13) * 0.35, k & 1)
      if (lockOn === i) { lockOn = -1; lockT = 0 }
      if (p2.lockOn === i) { p2.lockOn = -1; p2.lockT = 0 }
      for (const m of missiles) if (m.target === i) m.target = -1
      if (wasMegatron) {
        clearMegatron(false)
        megatronTriggeredStreak = megatronTierForStreak(streak)?.streak ?? 0
      } else {
        clearStarscream(false)
      }
      return
    }
    f.state = 1
    f.t = 0
    f.vz = 12
    j.glass = false
    blastAt(j.x, j.y, j.z, 1.3, 'kill', owner === 2 ? 2 : 1)
    for (let k = 0; k < 6; k++) addDebris(j.x, j.y, j.z, j.vx * 0.4 + (hash8(k * 53 + 9) - 128) * 0.6, j.vy * 0.4 + (hash8(k * 29 + 5) - 128) * 0.6, 30 + hash8(k * 13) * 0.3, k & 1)
    if (lockOn === i) { lockOn = -1; lockT = 0 }
    if (p2.lockOn === i) { p2.lockOn = -1; p2.lockT = 0 }
    for (const m of missiles) if (m.target === i) m.target = -1
    if (starWars) {
      if (credit && starWarsOutcome === 'active') starWarsKills++
      if (starWarsOutcome === 'active') {
        spawnTieFighter(false)
        spawnTieFighter(false)
      }
    }
  }
  /** how squarely a target jet is in a shooter's sights (1 dead ahead … −1 behind), or −2 out of range */
  function inSightsJet(shooter, target, range) {
    if (!shooter || !target || target.away) return -2
    const dx = target.x - shooter.x
    const dy = target.y - shooter.y
    const dz = (target.z - shooter.z) * 0.6
    const d = Math.hypot(dx, dy, dz)
    if (d > range || d < 1) return -2
    const ax = axes(shooter)
    const fz = ax.fz * 0.6
    return (dx * ax.fx + dy * ax.fy + dz * fz) / (d * Math.hypot(ax.fx, ax.fy, fz))
  }
  function inSightsPoint(shooter, tx, ty, tz, range) {
    if (!shooter) return -2
    const dx = tx - shooter.x
    const dy = ty - shooter.y
    const dz = (tz - shooter.z) * 0.6
    const d = Math.hypot(dx, dy, dz)
    if (d > range || d < 1) return -2
    const ax = axes(shooter)
    const fz = ax.fz * 0.6
    return (dx * ax.fx + dy * ax.fy + dz * fz) / (d * Math.hypot(ax.fx, ax.fy, fz))
  }
  /** how squarely an enemy is in the lead jet's sights (1 dead ahead … −1 behind), or −2 if it cannot be locked on to at all */
  function inSights(i, range, shooter = jets[0]) {
    const f = foes[i]
    if (!f || f.state !== 0) return -2
    return inSightsJet(shooter, f.j, range)
  }
  function stepFoes(dt) {
    if (!isMp() && !eagleShield && !drill && !starWars) {
      maybeTriggerStarscream()
      maybeTriggerMegatron()
      maybeTriggerRooster()
      maybeTriggerNighthawk()
    }
    if (starscreamMissileCd > 0) starscreamMissileCd -= dt
    if (megatronMissileCd > 0) megatronMissileCd -= dt
    if (hasActiveMegatron()) megatronHitT += dt
    const sc = jetSize()
    const me = pilotAt()
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]
      const j = f.j
      if (f.state === 3) continue
      if (f.state === 2) {
        if (f.isStarscream || f.isMegatron || starWars) { f.state = 3; continue }
        f.t -= dt
        if (f.t <= 0) placeFoe(i, false)
        continue
      }
      if (f.state === 1) {
        // falling: nose down, turning over and over, pouring smoke, until it meets the ground
        f.vz -= 90 * dt
        j.vx *= Math.exp(-dt * 0.35)
        j.vy *= Math.exp(-dt * 0.35)
        j.x += j.vx * dt
        j.y += j.vy * dt
        j.z += f.vz * dt
        j.pitch += (-1.05 - j.pitch) * (1 - Math.exp(-dt * 1.5))
        j.roll += 3.4 * dt
        f.t -= dt
        if (f.t <= 0) {
          f.t = 0.028
          addSmoke(j.x, j.y, j.z, 2 * sc + 1, 0, 0, 0.8, 1.5, 2)
          if (smokeHead & 1) addDebris(j.x, j.y, j.z, j.vx * 0.3, j.vy * 0.3, f.vz + 14, 4)
        }
        const ground = groundAt(j.x, j.y)
        if (j.z <= ground + 1.5) {
          blastAt(j.x, j.y, ground + 1, 1.6, matAt(j.x, j.y) < 4 ? 'splash' : 'explosion')
          f.state = f.isStarscream || f.isMegatron || starWars ? 3 : 2
          f.t = drill ? 1.2 : 3 + (hash8(i * 19 + ((time * 10) | 0)) / 255) * 2.5
        }
        continue
      }
      if (f.isMegatron && megatronHitT >= 3.5 && f.hp < megatronHullMax()) {
        f.hp = Math.min(megatronHullMax(), f.hp + Math.max(1.5, megatronHullMax() * 0.08) * dt)
      }
      // flying: choose target in localMp, Eagle Shield (attacking both AF1 & player), or Solo (player & allies)
      const lead = jets[0]
      const isMG = !!f.isMegatron
      const isSS = !!f.isStarscream
      const isBoss = isMG || isSS
      const p1Targetable = !isMp()
        ? (ej === EJ_FLY && truce <= 0 && !lead.away && (!starWars || starWarsOutcome === 'active'))
        : (mpP1Alive && truce <= 0 && !lead.away)
      const p2Targetable = isMp() && p2.alive && p2.truce <= 0 && !p2.jet.away
      let tgtPlayer = 0
      let tgtIsAf1 = false
      let tgtIsRooster = false
      let tgtIsNighthawk = false
      let tgtJet = lead
      let tgtRise = riseNow
      if (isMp()) {
        if (!p1Targetable && p2Targetable) {
          tgtPlayer = 1; tgtJet = p2.jet; tgtRise = p2.riseNow
        } else if (p1Targetable && p2Targetable) {
          const d1 = Math.hypot(lead.x - j.x, lead.y - j.y)
          const d2 = Math.hypot(p2.jet.x - j.x, p2.jet.y - j.y)
          if (d2 < d1) { tgtPlayer = 1; tgtJet = p2.jet; tgtRise = p2.riseNow }
        }
      } else if (eagleShield && af1Alive && af1Jet && eagleOutcome === 'active') {
        const dPlayer = p1Targetable ? Math.hypot(lead.x - j.x, lead.y - j.y) : 1e9
        const preferPlayer = p1Targetable && ((i % 3 === 2) || dPlayer < 190)
        if (!preferPlayer) {
          tgtIsAf1 = true
          tgtPlayer = -1
          tgtJet = af1Jet
          tgtRise = 0
        }
      } else if (!drill && !starWars && ((roosterAlive && roosterJet) || (nighthawkAlive && nighthawkJet))) {
        const dPlayer = p1Targetable ? Math.hypot(lead.x - j.x, lead.y - j.y) : 1e9
        const dRooster = roosterAlive && roosterJet ? Math.hypot(roosterJet.x - j.x, roosterJet.y - j.y) : 1e9
        const dNighthawk = nighthawkAlive && nighthawkJet ? Math.hypot(nighthawkJet.x - j.x, nighthawkJet.y - j.y) : 1e9
        const pickRooster = roosterAlive && roosterJet && (!p1Targetable || (isBoss ? dRooster < dPlayer * 0.55 : (i % 3 === 1 && dRooster < dPlayer * 1.35) || dRooster < dPlayer * 0.72))
        const pickNighthawk = nighthawkAlive && nighthawkJet && (!p1Targetable || (isBoss ? dNighthawk < dPlayer * 0.55 : (i % 3 === 2 && dNighthawk < dPlayer * 1.35) || dNighthawk < dPlayer * 0.72))
        if (pickRooster && (!pickNighthawk || dRooster <= dNighthawk)) {
          tgtIsRooster = true
          tgtPlayer = -1
          tgtJet = roosterJet
          tgtRise = roosterRiseNow
        } else if (pickNighthawk) {
          tgtIsNighthawk = true
          tgtPlayer = -1
          tgtJet = nighthawkJet
          tgtRise = nighthawkRiseNow
        }
      }
      const targetAnchor = isMp() || tgtIsAf1 || tgtIsRooster || tgtIsNighthawk ? tgtJet : me
      const eagleActiveFight = eagleShield && p.foeFire && eagleOutcome === 'active' && (tgtIsAf1 || p1Targetable)
      const fight = eagleShield
        ? eagleActiveFight
        : starWars
          ? p.foeFire && starWarsOutcome === 'active' && introT > 1.9 && p.weapons && p1Targetable
          : (drill ? drill === 'attack' : p.foeFire && introT > 6) && p.weapons && (p1Targetable || p2Targetable || tgtIsRooster || tgtIsNighthawk)
      const dx = targetAnchor.x - j.x
      const dy = targetAnchor.y - j.y
      const dist = Math.hypot(dx, dy)
      const ssAgg = isMG ? megatronAggroNow() : isSS ? starscreamAggroNow() : 1
      const ssBase = isMG ? megatronSpeedNow() : isSS ? starscreamSpeedNow() : p.speed
      const ssBoost = isMG ? megatronBoostNow() : isSS ? starscreamBoostNow() : 1
      if (!f.atk || dist < 460) f.atkT -= dt * (isBoss ? ssAgg : 1)
      if (!fight) f.atk = false
      else if (drill || isBoss) f.atk = true
      else if (f.atkT <= 0) {
        const others = foes.filter((o) => o !== f && !o.isStarscream && !o.isMegatron && o.atk && o.state === 0).length
        const maxAtk = eagleShield ? Math.max(2, foes.length - 1) : starWars ? Math.min(foes.length, 8) : 2
        f.atk = !f.atk && others < maxAtk
        f.atkT = (f.atk ? (eagleShield ? 13 : starWars ? 12 : 11) : (eagleShield ? 2.5 : starWars ? 2.2 : 4)) + (hash8(i * 31 + ((time * 10) | 0)) / 255) * 4
      }
      const toMe = wrapAngle(Math.atan2(dx, -dy) - j.yaw)
      let want = 0.5 * Math.sin(time * 0.23 + f.wob) + 0.3 * Math.sin(time * 0.61 + f.wob * 2.1)
      let sp = isBoss ? ssBase : p.speed * 0.82
      let aimed = false
      let offAim = 9
      const tgo = dist / FOE_SHOT
      const ax = tgtJet.x + tgtJet.vx * tgo - j.x
      const ay = tgtJet.y + tgtJet.vy * tgo - j.y
      const az = tgtJet.z + tgtRise * tgo - j.z
      if (f.atk) {
        const toAim = wrapAngle(Math.atan2(ax, -ay) - j.yaw)
        offAim = Math.abs(toAim)
        if (isBoss) {
          const turnGain = 1.8 + ssAgg * 0.32
          const maxTurn = Math.min(1.85, 1.1 + ssAgg * 0.14)
          if (dist < 72) want = toMe > 0 ? -maxTurn : maxTurn
          else want = clamp(toAim * turnGain, -maxTurn, maxTurn)
          const mine = Math.hypot(tgtJet.vx, tgtJet.vy)
          sp = dist > 300
            ? Math.max(ssBase * ssBoost, mine * 1.45)
            : dist > 150
              ? Math.max(ssBase * Math.min(ssBoost, 1.45), mine * 1.16)
              : Math.max(ssBase, mine * 0.96)
          const aimCone = 0.14 + Math.min(0.18, ssAgg * 0.025)
          const aimZ = 22 + Math.min(18, ssAgg * 2.5) + dist * 0.32
          aimed = dist < FOE_REACH * 1.18 && dist > 90 && Math.abs(toAim) < aimCone && Math.abs(az) < aimZ
        } else {
          if (dist < (tgtIsAf1 ? 95 : 80)) want = toMe > 0 ? -1.1 : 1.1
          else want = clamp(toAim * 1.8, -1.1, 1.1)
          const mine = Math.hypot(tgtJet.vx, tgtJet.vy)
          sp = dist > 480 ? Math.max(p.speed * 1.5, mine * 1.9) : dist > 170 ? Math.max(p.speed, mine * 1.12) : mine * 0.92
          if (drill) sp = dist > 480 ? Math.max(p.speed * 1.5, mine * 1.9) : dist > 380 ? mine * 1.05 : mine * 0.8
          const aimCone = tgtIsAf1 ? 0.2 : 0.14
          const aimZ = (tgtIsAf1 ? 28 : 20) + dist * 0.3
          aimed = !drill && dist < FOE_REACH && dist > 110 && Math.abs(toAim) < aimCone && Math.abs(az) < aimZ
        }
      } else if (drill === 'target') {
        const fx = Math.sin(me.yaw)
        const fy = -Math.cos(me.yaw)
        const ahead = -(dx * fx + dy * fy)
        const off = dx * fy - dy * fx
        const side = Math.abs(off)
        const mine = Math.max(p.speed * 0.7, Math.hypot(lead.vx, lead.vy))
        if (ahead > 130 && ahead < 640 && side < ahead * 1.1) {
          want = clamp(wrapAngle(me.yaw - clamp(off / 420, -0.35, 0.35) - j.yaw) * 0.7, -0.45, 0.45) + 0.12 * Math.sin(time * 0.5 + f.wob)
          sp = mine * clamp(1 + (300 - ahead) / 420, 0.75, 1.25)
        } else {
          const lookTo = Math.max(ahead, 300) + 240
          want = clamp(wrapAngle(Math.atan2(me.x + fx * lookTo - j.x, -(me.y + fy * lookTo - j.y)) - j.yaw) * 1.8, -1.3, 1.3)
          sp = mine * (ahead > 640 ? 0.6 : ahead < 200 ? 2.2 : 1.4)
        }
      } else if (dist > (eagleShield ? 540 : 700)) {
        want = clamp(toMe * 1.3, -0.9, 0.9)
        sp = Math.max(sp, Math.hypot(tgtJet.vx, tgtJet.vy) * 1.55)
      } else if (dist < 130 && Math.abs(toMe) < 2.4) want = toMe > 0 ? -0.9 : 0.9
      const hunted = ((lockOn === i && lockT >= LOCK_TIME) || (isMp() && p2.lockOn === i && p2.lockT >= LOCK_TIME)) || missiles.some((m) => m.on && m.target === i)
      if (hunted && drill !== 'target') want += 0.75 * Math.sign(Math.sin(time * 1.9 + f.wob))
      const yawEase = isBoss ? 2.2 + ssAgg * 0.55 : 2.2
      j.yawRate += (want - j.yawRate) * (1 - Math.exp(-dt * yawEase))
      j.yaw += j.yawRate * dt
      j.roll += (clamp(j.yawRate / 0.9, -1.2, 1.2) * 0.9 - j.roll) * (1 - Math.exp(-dt * 4))
      const now = Math.hypot(j.vx, j.vy) || sp
      const accelEase = isBoss ? 2.4 : 1.2
      const v = now + (sp - now) * (1 - Math.exp(-dt * accelEase))
      j.vx = Math.sin(j.yaw) * v
      j.vy = -Math.cos(j.yaw) * v
      j.x += j.vx * dt
      j.y += j.vy * dt
      const level = f.atk || drill ? tgtJet.z : targetAnchor.z + 26 * Math.sin(time * 0.31 + f.wob)
      const goal = Math.max(groundAt(j.x + j.vx * 0.8, j.y + j.vy * 0.8) + 30, groundAt(j.x, j.y) + 22, level)
      const dz = clamp((goal - j.z) * (1 - Math.exp(-dt * (isBoss ? 1.8 : 1.2))), -(f.atk ? (isBoss ? 95 : 70) : 34) * dt, (f.atk ? (isBoss ? 105 : 80) : 46) * dt)
      j.z += dz
      j.pitch += (clamp(dz / Math.max(dt, 1e-4) / v, -0.5, 0.5) - j.pitch) * (1 - Math.exp(-dt * 3))
      const missileReady = isMG ? megatronMissileCd <= 0 : isSS ? starscreamMissileCd <= 0 : foeMissileWait <= 0
      const missileRangeOk = isBoss ? (dist > 180 && dist < 760 && offAim < 0.45) : (dist > 230 && dist < 660 && offAim < (tgtIsAf1 ? 0.36 : 0.3))
      if (!starWars && f.atk && fight && missileReady && missileRangeOk) {
        const sameAf1 = tgtIsAf1 && inbound.some((m) => m.on && m.targetAf1)
        const sameRooster = tgtIsRooster && inbound.some((m) => m.on && m.targetRooster && !!m.fromStarscream === isSS && !!m.fromMegatron === isMG)
        const sameNighthawk = tgtIsNighthawk && inbound.some((m) => m.on && m.targetNighthawk && !!m.fromStarscream === isSS && !!m.fromMegatron === isMG)
        const samePlr = !tgtIsAf1 && !tgtIsRooster && !tgtIsNighthawk && inbound.some((m) => m.on && !m.targetAf1 && !m.targetRooster && !m.targetNighthawk && m.targetPlayer === tgtPlayer && !!m.fromStarscream === isSS && !!m.fromMegatron === isMG)
        const m = !sameAf1 && !sameRooster && !sameNighthawk && !samePlr ? inbound.find((slot) => !slot.on) : null
        if (m) {
          const fwd = Math.hypot(j.vx, j.vy) || 1
          m.on = true
          m.from = i
          m.targetRooster = tgtIsRooster
          m.targetNighthawk = tgtIsNighthawk
          m.targetAf1 = tgtIsAf1
          m.targetPlayer = (tgtIsAf1 || tgtIsRooster || tgtIsNighthawk) ? -1 : tgtPlayer
          m.fromStarscream = isSS
          m.fromMegatron = isMG
          m.flare = -1
          m.lost = false
          m.t = 0
          m.lostT = 0
          m.puff = 0
          m.x = j.x + (j.vx / fwd) * 8 * sc
          m.y = j.y + (j.vy / fwd) * 8 * sc
          m.z = j.z - 3 * sc
          m.fx = j.vx / fwd
          m.fy = j.vy / fwd
          m.fz = 0
          m.s = fwd
          if (isMG) {
            megatronMissileCd = Math.max(1.8, 12 / Math.max(1, ssAgg * 0.65))
          } else if (isSS) {
            starscreamMissileCd = Math.max(1.8, 12 / Math.max(1, ssAgg * 0.65))
          } else {
            foeMissileWait = drill ? 5 : eagleShield ? 6.5 + (hash8(i * 23 + ((time * 10) | 0)) / 255) * 4.5 : 11 + (hash8(i * 23 + ((time * 10) | 0)) / 255) * 8
          }
          sound('foeMissile', tgtPlayer === 1 ? 2 : 1)
        }
      }
      if (!starWars && p.foeFlares) {
        if (f.flareCd > 0) f.flareCd -= dt
        if (hunted && f.flares > 0 && f.flareCd <= 0) {
          f.flares--
          f.flareCd = p.foeFlareCooldown
          const ef = enemyFlares.find((o) => !o.on) || enemyFlares[0]
          ef.on = true
          ef.t = 0
          ef.x = j.x
          ef.y = j.y
          ef.z = j.z
          ef.vx = -j.vx * 0.3
          ef.vy = -j.vy * 0.3
          ef.vz = -12
          ef.seed = (i * 31 + smokeHead) & 255
          ef.puff = 0
        }
      }
      f.cool -= dt
      if (aimed && f.cool <= 0 && f.burst <= 0) {
        f.burst = isBoss ? 0.6 + Math.min(0.5, ssAgg * 0.06) : 0.6
        f.due = 0
      }
      if (f.burst > 0) {
        f.burst -= dt
        if (f.burst <= 0) {
          const baseCool = 0.9 + (hash8(i * 17 + ((time * 10) | 0)) / 255) * 0.9
          f.cool = isBoss ? Math.max(0.18, baseCool / Math.max(1, ssAgg * 0.65)) : baseCool
        }
        f.due -= dt
        const al = Math.hypot(ax, ay, az) || 1
        while (f.due <= 0) {
          f.due += isBoss ? 1 / 11 : 1 / 9
          const o = shotHead * SHOT_F
          const n = shotHead * 11 + ((time * 60) | 0)
          const fwd = Math.hypot(j.vx, j.vy) || 1
          shots[o] = j.x + (j.vx / fwd) * 14 * sc
          shots[o + 1] = j.y + (j.vy / fwd) * 14 * sc
          shots[o + 2] = j.z
          shots[o + 3] = (ax / al) * FOE_SHOT + (hash8(n * 13) - 128) * 0.16
          shots[o + 4] = (ay / al) * FOE_SHOT + (hash8(n * 29) - 128) * 0.16
          shots[o + 5] = (az / al) * FOE_SHOT + (hash8(n * 43) - 128) * 0.11
          shots[o + 6] = time
          shots[o + 7] = isMG ? 6 : isSS ? 3 : 1
          shotHead = (shotHead + 1) % SHOT_N
          const d1 = Math.hypot(jets[0].x - j.x, jets[0].y - j.y)
          foeGun = Math.max(foeGun, 1 / (1 + (d1 / 300) ** 2))
          if (isMp() && p2.alive) {
            const d2 = Math.hypot(p2.jet.x - j.x, p2.jet.y - j.y)
            p2.foeGun = Math.max(p2.foeGun, 1 / (1 + (d2 / 300) ** 2))
          }
        }
      }
    }
    if (isMp() && mpP1Alive && p2.alive) {
      const d12 = Math.hypot(jets[0].x - p2.jet.x, jets[0].y - p2.jet.y)
      const near = 1 / (1 + (d12 / 260) ** 2)
      if (p2Shooting()) foeGun = Math.max(foeGun, near)
      if (shooting()) p2.foeGun = Math.max(p2.foeGun, near)
    }
    foeGun *= Math.exp(-dt * 9)
    p2.foeGun *= Math.exp(-dt * 9)
    // Exact local-frame model hitboxes for TIE Fighters (cockpit sphere + pylons + tall hexagonal solar wings)
    const tieHitTest = (j, px, py, pz, pad) => {
      const dx = px - j.x
      const dy = py - j.y
      const dz = pz - j.z
      const maxR = 23.5 * sc + pad
      if (dx * dx + dy * dy + dz * dz > maxR * maxR) return false
      const ax = axes(j)
      const across = dx * ax.rx + dy * ax.ry + dz * ax.rz
      const along = dx * ax.fx + dy * ax.fy + dz * ax.fz
      const up = dx * ax.ux + dy * ax.uy + dz * ax.uz
      const podR = 5.2 * sc + pad
      if (across * across + along * along + up * up <= podR * podR) return true
      if (Math.abs(across) <= 14.5 * sc + pad && Math.abs(along) <= 3.5 * sc + pad && Math.abs(up) <= 2.6 * sc + pad) return true
      const absA = Math.abs(across)
      const absU = Math.abs(up)
      if (absA >= 13.4 * sc - pad && absA <= 16.5 * sc + pad && absU <= 12.6 * sc + pad) {
        const ay = Math.min(1, absU / (12.6 * sc))
        const hk = (9.5 - ay * 4.7) * sc + pad
        if (Math.abs(along) <= hk) return true
      }
      return false
    }
    // mid-air collisions
    {
      const wide = 12 * sc
      const tall = 6.5 * sc
      const lead = jets[0]
      const lax = lead.xwing ? axes(lead) : null
      for (let a = 0; a < foes.length; a++) {
        const fa = foes[a]
        if (fa.state !== 0) continue
        for (let b = a + 1; b < foes.length; b++) {
          const fb2 = foes[b]
          if (fb2.state !== 0 || starWars || fa.isStarscream || fb2.isStarscream || fa.isMegatron || fb2.isMegatron || Math.abs(fa.j.z - fb2.j.z) > tall || Math.hypot(fa.j.x - fb2.j.x, fa.j.y - fb2.j.y) > wide) continue
          hitFoe(a, 999, false)
          hitFoe(b, 999, false)
          break
        }
        if (fa.state !== 0) continue
        let hitLead = false
        if (ej === EJ_FLY && (starWars || truce <= 0) && introT > (starWars ? 1.9 : 3) && !lead.away && (!starWars || starWarsOutcome === 'active') && (!isMp() || mpP1Alive)) {
          if (fa.j.tie && lax) {
            const dx = fa.j.x - lead.x
            const dy = fa.j.y - lead.y
            const dz = fa.j.z - lead.z
            const maxSpan = 44 * sc
            if (dx * dx + dy * dy + dz * dz <= maxSpan * maxSpan) {
              hitLead =
                tieHitTest(fa.j, lead.x, lead.y, lead.z, 4.5 * sc) ||
                tieHitTest(fa.j, lead.x + lax.fx * 17 * sc, lead.y + lax.fy * 17 * sc, lead.z + lax.fz * 17 * sc, 3.0 * sc) ||
                tieHitTest(fa.j, lead.x - lax.fx * 15 * sc, lead.y - lax.fy * 15 * sc, lead.z - lax.fz * 15 * sc, 3.5 * sc) ||
                tieHitTest(fa.j, lead.x + lax.rx * 16 * sc - lax.fx * 5 * sc, lead.y + lax.ry * 16 * sc - lax.fy * 5 * sc, lead.z + lax.rz * 16 * sc - lax.fz * 5 * sc, 4.5 * sc) ||
                tieHitTest(fa.j, lead.x - lax.rx * 16 * sc - lax.fx * 5 * sc, lead.y - lax.ry * 16 * sc - lax.fy * 5 * sc, lead.z - lax.rz * 16 * sc - lax.fz * 5 * sc, 4.5 * sc)
            }
          } else {
            hitLead = Math.abs(fa.j.z - lead.z) < tall && Math.hypot(fa.j.x - lead.x, fa.j.y - lead.y) < wide
          }
        }
        if (hitLead) {
          lostJet(fa.isMegatron ? 6 : fa.isStarscream ? 3 : 1)
          if (!fa.isStarscream && !fa.isMegatron) hitFoe(a, 999, !starWars)
          break
        }
        if (isMp() && p2.alive && p2.truce <= 0 && !p2.jet.away && Math.abs(fa.j.z - p2.jet.z) < tall && Math.hypot(fa.j.x - p2.jet.x, fa.j.y - p2.jet.y) < wide) {
          hitFoe(a, 99, false)
          lostP2Jet(1)
          break
        }
      }
      // Player 1 vs Player 2 mid-air collision
      if (isMp() && mpP1Alive && p2.alive && truce <= 0 && p2.truce <= 0 && !lead.away && !p2.jet.away && mpWinner === 0) {
        if (Math.abs(p2.jet.z - lead.z) < tall && Math.hypot(p2.jet.x - lead.x, p2.jet.y - lead.y) < wide) {
          lostJet(1)
          lostP2Jet(1)
        }
      }
    }
    if (foeMissileWait > 0 && ((ej === EJ_FLY && truce <= 0) || (isMp() && p2.alive && p2.truce <= 0))) foeMissileWait -= dt
    stepFlares(dt)
    stepEnemyFlares(dt)
    stepInbound(dt)
    stepSam(dt)
    if (ej !== EJ_FLY || (isMp() && !mpP1Alive)) truce = 3
    else if (truce > 0) truce -= dt
    hullT += dt
    const p1HullMax = playerHullMax()
    if (hullT > 6 && hull < p1HullMax && mpP1Alive && (!starWars || starWarsOutcome === 'active')) hull = Math.min(p1HullMax, hull + dt / 3)
    if (ej === EJ_FLY && (!isMp() || mpP1Alive) && (!starWars || starWarsOutcome === 'active') && hull <= p1HullMax / 2) {
      hurtDue -= dt
      if (hurtDue <= 0) {
        hurtDue = hull <= 1.5 ? 0.03 : 0.07
        addSmoke(lead0().x, lead0().y, lead0().z, 1.4 * sc + 0.6, 0, 0, hull <= 1.5 ? 0.7 : 0.45, 1.1, 2)
      }
    }
    // P1 sights: lock onto nearest/centered target among foes, Player 2, AI helicopter, or City Kaiju
    if (!armed()) { lockOn = -1; lockP2 = false; lockHeli = false; lockGz = false; lockKong = false; lockT = 0 } else {
      let bestType = 'none'
      let bestIdx = -1
      let bestC = Math.cos(0.4)
      if (isMp() && p2.alive && !p2.jet.away) {
        const cp2 = inSightsJet(jets[0], p2.jet, LOCK_RANGE)
        if (cp2 > bestC) { bestC = cp2; bestType = 'p2' }
      }
      if (heli.active && heli.state !== 'down' && heli.state !== 'dead') {
        const ch = inSightsJet(jets[0], heli, LOCK_RANGE)
        if (ch > bestC) { bestC = ch; bestType = 'heli' }
      }
      if (godzilla.active && godzilla.state !== 'dead') {
        const cg = inSightsPoint(jets[0], godzilla.x, godzilla.y, godzilla.z + 24 * godzillaVoxelScale(), LOCK_RANGE * 1.35)
        if (cg > bestC) { bestC = cg; bestType = 'godzilla' }
      }
      if (kingKong.active && kingKong.state !== 'dead') {
        const ck = inSightsPoint(jets[0], kingKong.x, kingKong.y, kingKong.z + 13 * KINGKONG_VOXEL_SCALE, LOCK_RANGE * 1.2)
        if (ck > bestC) { bestC = ck; bestType = 'kong' }
      }
      for (let i = 0; i < foes.length; i++) {
        const c = inSights(i, LOCK_RANGE, jets[0])
        if (c > bestC) { bestC = c; bestType = 'foe'; bestIdx = i }
      }
      const lockedAlready = lockT >= LOCK_TIME && (lockP2 || lockHeli || lockGz || lockKong || lockOn >= 0)
      if (lockedAlready) {
        const keepC = lockP2
          ? (isMp() && p2.alive ? inSightsJet(jets[0], p2.jet, LOCK_RANGE * 1.25) : -2)
          : lockHeli
            ? (heli.active && heli.state !== 'down' && heli.state !== 'dead' ? inSightsJet(jets[0], heli, LOCK_RANGE * 1.25) : -2)
            : lockGz
              ? (godzilla.active && godzilla.state !== 'dead' ? inSightsPoint(jets[0], godzilla.x, godzilla.y, godzilla.z + 24 * godzillaVoxelScale(), LOCK_RANGE * 1.5) : -2)
              : lockKong
                ? (kingKong.active && kingKong.state !== 'dead' ? inSightsPoint(jets[0], kingKong.x, kingKong.y, kingKong.z + 13 * KINGKONG_VOXEL_SCALE, LOCK_RANGE * 1.35) : -2)
                : inSights(lockOn, LOCK_RANGE * 1.25, jets[0])
        if (keepC < Math.cos(0.92)) { lockOn = -1; lockP2 = false; lockHeli = false; lockGz = false; lockKong = false; lockT = 0 }
      } else {
        const sameTarget =
          (bestType === 'p2' && lockP2) ||
          (bestType === 'heli' && lockHeli) ||
          (bestType === 'godzilla' && lockGz) ||
          (bestType === 'kong' && lockKong) ||
          (bestType === 'foe' && !lockP2 && !lockHeli && !lockGz && !lockKong && bestIdx === lockOn)
        if (!sameTarget) {
          lockP2 = bestType === 'p2'
          lockHeli = bestType === 'heli'
          lockGz = bestType === 'godzilla'
          lockKong = bestType === 'kong'
          lockOn = bestType === 'foe' ? bestIdx : -1
          lockT = 0
        } else if (bestType !== 'none') {
          lockT += dt
        }
      }
    }
  }
  function stepWeapons(dt) {
    const sc = jetSize()
    if (missileWait > 0) missileWait -= dt
    if (muzzleL > 0) muzzleL = Math.max(0, muzzleL - dt * 14)
    if (muzzleR > 0) muzzleR = Math.max(0, muzzleR - dt * 14)
    // reloading: the seconds go by, and then it is full again
    if (gunLoad > 0) {
      gunLoad -= dt
      if (gunLoad <= 0) { gunLoad = 0; roundsLeft = roundsMax(); sound('reload', 1) }
    }
    if (missileLoad > 0) {
      missileLoad -= dt
      if (missileLoad <= 0) { missileLoad = 0; missilesLeft = missilesMax(); sound('reload', 1) }
    }
    // the cannon: rounds at a steady rate for as long as the trigger is held and there are any left
    if (shooting()) {
      const j = jets[0]
      gunDue -= dt
      while (gunDue <= 0 && gunLoad <= 0) {
        gunDue += 1 / SHOT_RATE
        // X-Wing cycles its 4 wingtip laser cannons; standard jets alternate port/starboard guns
        let gSide = gunSide
        let gA = GUN_A
        let gB = GUN_B
        let gH = GUN_H
        if (j.xwing) {
          gSide = (gunQuad & 1) ? 1 : -1
          gA = XW_CANNON_A
          gB = XW_CANNON_B
          gH = gunQuad < 2 ? XW_CANNON_HI_H : XW_CANNON_LO_H
          gunQuad = (gunQuad + 1) & 3
        }
        mountAt(gSide * gA, gB, gH)
        const o = shotHead * SHOT_F
        const n = shotHead * 7 + ((time * 60) | 0)
        // (they go where the nose points, with the jet's own speed behind them, toed in a little so
        // that the two streams meet far ahead, and scatter a hair)
        const meetDist = j.xwing ? 340 : GUN_MEET
        const toe = (-gSide * gA * sc * SHOT_SPEED) / meetDist
        shots[o] = mount.x
        shots[o + 1] = mount.y
        shots[o + 2] = mount.z
        shots[o + 3] = mount.fx * SHOT_SPEED + mount.rx * toe + j.vx + (hash8(n * 13) - 128) * 0.05
        shots[o + 4] = mount.fy * SHOT_SPEED + mount.ry * toe + j.vy + (hash8(n * 29) - 128) * 0.05
        shots[o + 5] = mount.fz * SHOT_SPEED + mount.rz * toe + riseNow + (hash8(n * 43) - 128) * 0.05
        shots[o + 6] = time
        shots[o + 7] = 0
        shotHead = (shotHead + 1) % SHOT_N
        did.rounds++
        // (the last round gone: it runs dry, and is a while reloading)
        if (roundsMax() > 0 && --roundsLeft <= 0) {
          roundsLeft = 0
          gunLoad = reloadTime()
          if (gunLoad <= 0) roundsLeft = roundsMax()
          else sound('empty', 1)
        }
        if (!j.xwing) {
          // … and its spent case is thrown out of the gun: out to the side and down, left behind by the jet
          const c = caseHead * CASE_F
          const out = gSide * (22 + (hash8(n * 17) / 255) * 30)
          cases[c] = mount.x - mount.fx * 2 * sc
          cases[c + 1] = mount.y - mount.fy * 2 * sc
          cases[c + 2] = mount.z - 0.5 * sc
          cases[c + 3] = j.vx * 0.86 + mount.rx * out
          cases[c + 4] = j.vy * 0.86 + mount.ry * out
          cases[c + 5] = riseNow * 0.8 + 10 - (hash8(n * 31) / 255) * 26 // (flicked out, some of them upwards, before they fall)
          cases[c + 6] = time
          caseHead = (caseHead + 1) % CASE_N
        }
        if (gSide > 0) muzzleR = 1
        else muzzleL = 1
        if (!j.xwing) gunSide = -gunSide
      }
    } else gunDue = 0
    const shotTieHit = (j, x0, y0, z0, x1, y1, z1, pad) => {
      const sdx = x1 - x0
      const sdy = y1 - y0
      const sdz = z1 - z0
      const segLenSq = sdx * sdx + sdy * sdy + sdz * sdz
      const maxR = 24 * sc + pad
      const cx = j.x - x0
      const cy = j.y - y0
      const cz = j.z - z0
      const tClose = segLenSq > 1e-6 ? clamp((cx * sdx + cy * sdy + cz * sdz) / segLenSq, 0, 1) : 0
      const px = x0 + sdx * tClose - j.x
      const py = y0 + sdy * tClose - j.y
      const pz = z0 + sdz * tClose - j.z
      if (px * px + py * py + pz * pz > maxR * maxR) return false
      const ax = axes(j)
      const hitAt = (tx, ty, tz) => {
        const dx = tx - j.x
        const dy = ty - j.y
        const dz = tz - j.z
        const across = dx * ax.rx + dy * ax.ry + dz * ax.rz
        const along = dx * ax.fx + dy * ax.fy + dz * ax.fz
        const up = dx * ax.ux + dy * ax.uy + dz * ax.uz
        const podR = 5.3 * sc + pad
        if (across * across + along * along + up * up <= podR * podR) return true
        if (Math.abs(across) <= 14.5 * sc + pad && Math.abs(along) <= 3.6 * sc + pad && Math.abs(up) <= 2.7 * sc + pad) return true
        const absA = Math.abs(across)
        const absU = Math.abs(up)
        if (absA >= 13.4 * sc - pad && absA <= 16.6 * sc + pad && absU <= 12.6 * sc + pad) {
          const ay = Math.min(1, absU / (12.6 * sc))
          const hk = (9.5 - ay * 4.7) * sc + pad
          if (Math.abs(along) <= hk) return true
        }
        return false
      }
      if (hitAt(x0 + sdx * tClose, y0 + sdy * tClose, z0 + sdz * tClose)) return true
      for (let s = 0; s <= 4; s++) {
        const f = s * 0.25
        if (hitAt(x0 + sdx * f, y0 + sdy * f, z0 + sdz * f)) return true
      }
      return false
    }
    for (let i = 0; i < SHOT_N; i++) {
      const o = i * SHOT_F
      const age = time - shots[o + 6]
      if (age < 0 || age > SHOT_LIFE) continue
      const prevX = shots[o]
      const prevY = shots[o + 1]
      const prevZ = shots[o + 2]
      shots[o] += shots[o + 3] * dt
      shots[o + 1] += shots[o + 4] * dt
      shots[o + 2] += shots[o + 5] * dt
      const owner = shots[o + 7] // 0 = P1, 1 = AI foe, 2 = P2, 3 = Starscream, 4 = Rooster, 5 = Nighthawk, 6 = Megatron
      const reachP = 7 * sc + 2
      // hits on Air Force 1 in Eagle Shield (from AI foes)
      if (eagleShield && eagleOutcome === 'active' && owner === 1 && af1Alive && af1Jet) {
        const reachAf1 = 11 * af1Size() + 3
        if (
          Math.abs(shots[o] - af1Jet.x) < reachAf1 &&
          Math.abs(shots[o + 1] - af1Jet.y) < reachAf1 &&
          Math.abs(shots[o + 2] - af1Jet.z) < reachAf1 * 0.75
        ) {
          shots[o + 6] = -1e9
          damageAF1(1)
          continue
        }
      }
      // hits on Rooster in Solo (from AI foes, Starscream, or Megatron)
      if (!isMp() && !eagleShield && !drill && (owner === 1 || owner === 3 || owner === 6) && roosterAlive && roosterJet) {
        if (
          Math.abs(shots[o] - roosterJet.x) < reachP &&
          Math.abs(shots[o + 1] - roosterJet.y) < reachP &&
          Math.abs(shots[o + 2] - roosterJet.z) < reachP * 0.8
        ) {
          shots[o + 6] = -1e9
          const dmg = owner === 6 ? megatronGunDmgNow() : owner === 3 ? starscreamGunDmgNow() : 1
          damageRooster(dmg)
          continue
        }
      }
      // hits on Nighthawk in Solo (from AI foes, Starscream, or Megatron)
      if (!isMp() && !eagleShield && !drill && (owner === 1 || owner === 3 || owner === 6) && nighthawkAlive && nighthawkJet) {
        if (
          Math.abs(shots[o] - nighthawkJet.x) < reachP &&
          Math.abs(shots[o + 1] - nighthawkJet.y) < reachP &&
          Math.abs(shots[o + 2] - nighthawkJet.z) < reachP * 0.8
        ) {
          shots[o + 6] = -1e9
          const dmg = owner === 6 ? megatronGunDmgNow() : owner === 3 ? starscreamGunDmgNow() : 1
          damageNighthawk(dmg)
          continue
        }
      }
      // hits on Player 1 (from AI foes, Starscream, Megatron, or P2)
      if (owner === 1 || owner === 2 || owner === 3 || owner === 6) {
        const lead = jets[0]
        if (ej === EJ_FLY && !lead.away && (!isMp() || mpP1Alive) && Math.abs(shots[o] - lead.x) < reachP && Math.abs(shots[o + 1] - lead.y) < reachP && Math.abs(shots[o + 2] - lead.z) < reachP * 0.8) {
          if (lead.stunt < 0) {
            shots[o + 6] = -1e9
            const dmg = owner === 6 ? megatronGunDmgNow() : owner === 3 ? starscreamGunDmgNow() : 1
            hitPlayer(dmg, owner)
            continue
          }
        }
      }
      // hits on Player 2 (from AI foes or P1)
      if (isMp() && (owner === 0 || owner === 1) && p2.alive && !p2.jet.away) {
        if (Math.abs(shots[o] - p2.jet.x) < reachP && Math.abs(shots[o + 1] - p2.jet.y) < reachP && Math.abs(shots[o + 2] - p2.jet.z) < reachP * 0.8) {
          if (p2.jet.stunt < 0) {
            shots[o + 6] = -1e9
            hitP2(1, owner)
            continue
          }
        }
      }
      // P1, P2, Rooster, or Nighthawk rounds hitting AI foes (and Starscream/Megatron)
      let struck = false
      for (let n = 0; n < foes.length && !struck && (owner === 0 || owner === 2 || owner === 4 || owner === 5); n++) {
        const f = foes[n]
        if (f.state !== 0) continue
        if (f.j.tie) {
          if (shotTieHit(f.j, prevX, prevY, prevZ, shots[o], shots[o + 1], shots[o + 2], 2.2 * sc + 1.2)) {
            const shotDmg = owner === 5 ? nighthawkGunDmgNow() : owner === 4 ? roosterGunDmgNow() : (owner === 0 && (batwing || xjet) && !isMp() ? 3 : 1)
            hitFoe(n, shotDmg, true, owner)
            struck = true
          }
        } else {
          const reach = 9 * sc + 2
          if (Math.abs(shots[o] - f.j.x) < reach && Math.abs(shots[o + 1] - f.j.y) < reach && Math.abs(shots[o + 2] - f.j.z) < reach * 0.8) {
            const shotDmg = owner === 5 ? nighthawkGunDmgNow() : owner === 4 ? roosterGunDmgNow() : (owner === 0 && (batwing || xjet) && !isMp() ? 3 : 1)
            hitFoe(n, shotDmg, true, owner)
            struck = true
          }
        }
      }
      if (!struck && (owner === 0 || owner === 2) && heli.active && heli.state !== 'down' && heli.state !== 'dead') {
        const gScale = heliVoxelScale()
        const hcz = heli.z + 10 * gScale
        const sdx = shots[o] - prevX
        const sdy = shots[o + 1] - prevY
        const sdz = shots[o + 2] - prevZ
        const segLenSq = sdx * sdx + sdy * sdy + sdz * sdz
        const tClose = segLenSq > 1e-6 ? clamp(((heli.x - prevX) * sdx + (heli.y - prevY) * sdy + (hcz - prevZ) * sdz) / segLenSq, 0, 1) : 0
        const px = prevX + sdx * tClose
        const py = prevY + sdy * tClose
        const pz = prevZ + sdz * tClose
        const reachH = 14 * gScale + 3
        if (Math.abs(px - heli.x) < reachH && Math.abs(py - heli.y) < reachH && Math.abs(pz - hcz) < 12 * gScale + 3) {
          const shotDmg = owner === 0 && (batwing || xjet) && !isMp() ? 3 : 1
          damageHeli(shotDmg, owner === 2 ? 2 : 1)
          struck = true
        }
      }
      if (!struck && owner === 0 && godzilla.active && godzilla.state !== 'dead') {
        const gScale = godzillaVoxelScale()
        const sdx = shots[o] - prevX
        const sdy = shots[o + 1] - prevY
        const sdz = shots[o + 2] - prevZ
        const segLenSq = sdx * sdx + sdy * sdy + sdz * sdz
        const gzMidZ = godzilla.z + 22 * gScale
        const tClose = segLenSq > 1e-6 ? clamp(((godzilla.x - prevX) * sdx + (godzilla.y - prevY) * sdy + (gzMidZ - prevZ) * sdz) / segLenSq, 0, 1) : 0
        const px = prevX + sdx * tClose
        const py = prevY + sdy * tClose
        const pz = prevZ + sdz * tClose
        const gzR = 12 * gScale + 3
        if (Math.hypot(px - godzilla.x, py - godzilla.y) < gzR && pz >= godzilla.z - 2 && pz <= godzilla.z + 45 * gScale) {
          const shotDmg = (batwing || xjet) && !isMp() ? 3 : 1
          damageGodzilla(shotDmg, 1)
          struck = true
        }
      }
      if (!struck && owner === 0 && kingKong.active && kingKong.state !== 'dead') {
        const kScale = KINGKONG_VOXEL_SCALE
        const sdx = shots[o] - prevX
        const sdy = shots[o + 1] - prevY
        const sdz = shots[o + 2] - prevZ
        const segLenSq = sdx * sdx + sdy * sdy + sdz * sdz
        const kkMidZ = kingKong.z + 13 * kScale
        const tClose = segLenSq > 1e-6 ? clamp(((kingKong.x - prevX) * sdx + (kingKong.y - prevY) * sdy + (kkMidZ - prevZ) * sdz) / segLenSq, 0, 1) : 0
        const px = prevX + sdx * tClose
        const py = prevY + sdy * tClose
        const pz = prevZ + sdz * tClose
        const kkR = 10 * kScale + 3
        if (Math.hypot(px - kingKong.x, py - kingKong.y) < kkR && pz >= kingKong.z - 2 && pz <= kingKong.z + 28 * kScale) {
          const shotDmg = (batwing || xjet) && !isMp() ? 3 : 1
          damageKingKong(shotDmg, 1)
          struck = true
        }
      }
      if (struck) { shots[o + 6] = -1e9; continue }
      const gUnder = groundAt(shots[o], shots[o + 1])
      if (shots[o + 2] <= gUnder) {
        // it strikes: a spurt of water, or of dust
        const mUnder = matAt(shots[o], shots[o + 1])
        addSmoke(shots[o], shots[o + 1], gUnder + 1, (1.2 + (hash8(i * 7) / 255)) * sc, 0, 0, mUnder < 4 ? 0.7 : 0.5, 0.45, mUnder < 4 ? 1 : 0)
        shots[o + 6] = -1e9
      }
    }
    for (let i = 0; i < CASE_N; i++) {
      const o = i * CASE_F
      const age = time - cases[o + 6]
      if (age < 0 || age > CASE_LIFE) continue
      // falling: the air slows it, and the ground or the sea ends it (with a little splash, on the sea)
      cases[o + 5] -= 120 * dt
      cases[o + 3] *= Math.exp(-dt * 0.9)
      cases[o + 4] *= Math.exp(-dt * 0.9)
      cases[o] += cases[o + 3] * dt
      cases[o + 1] += cases[o + 4] * dt
      cases[o + 2] += cases[o + 5] * dt
      const gCase = groundAt(cases[o], cases[o + 1])
      if (cases[o + 2] <= gCase) {
        if (matAt(cases[o], cases[o + 1]) < 4) addSmoke(cases[o], cases[o + 1], gCase + 1, 0.8 * sc + 0.4, 0, 0, 0.6, 0.35, 1)
        cases[o + 6] = -1e9
      }
    }
    for (const m of missiles) {
      if (!m.on) continue
      m.t += dt
      const quickLight = m.sure
      const burn = m.t - (quickLight ? 0.04 : MISSILE_DROP)
      if (burn < 0) m.drop -= (quickLight ? 18 : 110) * dt
      else {
        if (!m.lit) {
          m.lit = true
          sound('missile', m.owner === 2 ? 2 : 1)
          for (let k = 0; k < 4; k++) addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (2 + k * 0.7) * sc, (hash8(k * 13 + smokeHead) - 128) * 0.1, (hash8(k * 29 + smokeHead) - 128) * 0.1, 0.7, 1 + k * 0.2, 1)
        }
        const up = clamp(burn / (m.sure ? MISSILE_RAMP * 0.4 : MISSILE_RAMP), 0, 1)
        const top = p.speed + MISSILE_TOP + (m.sure ? 140 : 0)
        if (burn < MISSILE_BURN || m.sure) m.s = Math.min(top, m.s + MISSILE_PUSH * (m.sure ? 1.7 : 1) * up * up * (3 - 2 * up) * dt)
        else m.s *= Math.exp(-dt * 0.25)
        m.drop *= Math.exp(-dt * 4)
        const tp = m.targetPlayer
        const tgtPlayerJet = tp === 1 && isMp() && p2.alive ? p2.jet : tp === 0 && isMp() && mpP1Alive ? jets[0] : null
        const f = tp >= 0 ? null : (m.target >= 0 ? foes[m.target] : null)
        const decoy = foeFlareLock(m)
        if (decoy) {
          const gx = decoy.x - m.x
          const gy = decoy.y - m.y
          const gz = decoy.z - m.z
          const far = Math.hypot(gx, gy, gz) || 1
          const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / far, -1, 1)
          const off = Math.acos(cosA)
          const turn = MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (gx / far - m.fx) * k
          m.fy += (gy / far - m.fy) * k
          m.fz += (gz / far - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl; m.fy /= fl; m.fz /= fl
          if (far < 8 * sc + m.s * dt) {
            decoy.on = false
            m.on = false
            decoys++
            blastAt(decoy.x, decoy.y, decoy.z, 0.65, 'blast', tp === 1 ? 2 : tp === 0 ? 1 : 0)
            continue
          }
        } else if (tgtPlayerJet && !tgtPlayerJet.away) {
          const gx = tgtPlayerJet.x - m.x
          const gy = tgtPlayerJet.y - m.y
          const gz = tgtPlayerJet.z - m.z
          const far = Math.hypot(gx, gy, gz) || 1
          const tgo = Math.min(1.2, far / Math.max(60, m.s))
          const ax = gx + tgtPlayerJet.vx * tgo
          const ay = gy + tgtPlayerJet.vy * tgo
          const al = Math.hypot(ax, ay, gz) || 1
          const cosA = clamp((m.fx * ax + m.fy * ay + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          const turn = m.sure ? 1.2 + 11 * clamp((burn - 0.16) / 0.45, 0, 1) : MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (ax / al - m.fx) * k
          m.fy += (ay / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl; m.fy /= fl; m.fz /= fl
          const tti = far / Math.max(50, m.s)
          if (tp === 1 && tti < p2.threatT) {
            p2.threatT = tti
            p2.threatFrom = wrapAngle(Math.atan2(-gx, gy) - p2.jet.yaw)
          } else if (tp === 0 && tti < threatT) {
            threatT = tti
            threatFrom = wrapAngle(Math.atan2(-gx, gy) - jets[0].yaw)
          }
          if (far < 9 * sc + m.s * dt) {
            const rolling = tgtPlayerJet.stunt >= 0 && tgtPlayerJet.stunt <= PARRY
            const looping = tp === 1
              ? ((p2.jet.loop >= 0 && p2.jet.loop < 0.3) || (p2.flipping && Math.abs(p2.climbCmd) < 1.9))
              : ((jets[0].loop >= 0 && jets[0].loop < 0.3) || (flipping && Math.abs(climbCmd) < 1.9))
            if (rolling || looping) {
              m.targetPlayer = -1
              evades++
              sound('evade', tp === 1 ? 2 : 1)
              if (tp === 1) { p2.counterT = COUNTER_OPEN; p2.counterIsP1 = true; p2.counterFoe = -1 }
              else { counterT = COUNTER_OPEN; mpP1CounterIsP2 = true; counterFoe = -1 }
              continue
            }
            m.on = false
            blastAt(tgtPlayerJet.x, tgtPlayerJet.y, tgtPlayerJet.z, 1.1, 'blast', tp === 1 ? 2 : 1)
            if (tp === 1) hitP2(FOE_MISSILE_HIT, 0)
            else hitPlayer(FOE_MISSILE_HIT, 2)
            continue
          }
        } else if (f && f.state === 0) {
          const gx = f.j.x - m.x
          const gy = f.j.y - m.y
          const gz = f.j.z - m.z
          const far = Math.hypot(gx, gy, gz)
          const tgo = Math.min(1.2, far / Math.max(60, m.s))
          const ax = gx + f.j.vx * tgo
          const ay = gy + f.j.vy * tgo
          const al = Math.hypot(ax, ay, gz) || 1
          const cosA = clamp((m.fx * ax + m.fy * ay + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          const turn = m.sure ? 1.2 + 11 * clamp((burn - 0.16) / 0.45, 0, 1) : MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (ax / al - m.fx) * k
          m.fy += (ay / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl
          m.fy /= fl
          m.fz /= fl
          if (far < 9 * sc + m.s * dt) {
            m.on = false
            const mOwner = m.nighthawk ? 5 : m.rooster ? 4 : (m.owner || 0)
            if (m.sure && missiles.some((o) => o !== m && o.on && o.sure && o.target === m.target)) {
              blastAt(f.j.x, f.j.y, f.j.z, 0.8)
              hitFoe(m.target, 0, true, mOwner)
            } else {
              const mMult = mOwner === 0 && (batwing || xjet) && !isMp() ? 3 : 1
              const baseDmg = f.isMegatron ? Math.max(4, Math.ceil(megatronHullMax() / 3)) : f.isStarscream ? Math.max(3, Math.ceil(starscreamHullMax() / 2)) : 99
              const mHitDmg = m.nighthawk ? nighthawkMissileDmgNow() : m.rooster ? roosterMissileDmgNow() : baseDmg * mMult
              hitFoe(m.target, mHitDmg, true, mOwner)
            }
            continue
          }
        } else if (m.targetHeli && heli.active && heli.state !== 'down' && heli.state !== 'dead') {
          const gScale = heliVoxelScale()
          const gx = heli.x - m.x
          const gy = heli.y - m.y
          const gz = heli.z + 10 * gScale - m.z
          const far = Math.hypot(gx, gy, gz)
          const tgo = Math.min(1.2, far / Math.max(60, m.s))
          const ax = gx + heli.vx * tgo
          const ay = gy + heli.vy * tgo
          const al = Math.hypot(ax, ay, gz) || 1
          const cosA = clamp((m.fx * ax + m.fy * ay + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          const turn = MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (ax / al - m.fx) * k
          m.fy += (ay / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl; m.fy /= fl; m.fz /= fl
          if (far < 10 * sc + m.s * dt) {
            m.on = false
            damageHeli(99, m.owner === 2 ? 2 : 1)
            continue
          }
        } else if (m.targetMonster === 'godzilla' && godzilla.active && godzilla.state !== 'dead') {
          const gScale = godzillaVoxelScale()
          const gx = godzilla.x - m.x
          const gy = godzilla.y - m.y
          const gz = godzilla.z + 24 * gScale - m.z
          const far = Math.hypot(gx, gy, gz)
          const al = far || 1
          const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          const turn = MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (gx / al - m.fx) * k
          m.fy += (gy / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl; m.fy /= fl; m.fz /= fl
          if (far < 14 * gScale + m.s * dt) {
            m.on = false
            const mMult = (batwing || xjet) && !isMp() ? 3 : 1
            blastAt(godzilla.x, godzilla.y, godzilla.z + 24 * gScale, 1.4, 'explosion', 1)
            damageGodzilla(18 * mMult, 1)
            continue
          }
        } else if (m.targetMonster === 'kong' && kingKong.active && kingKong.state !== 'dead') {
          const kScale = KINGKONG_VOXEL_SCALE
          const gx = kingKong.x - m.x
          const gy = kingKong.y - m.y
          const gz = kingKong.z + 13 * kScale - m.z
          const far = Math.hypot(gx, gy, gz)
          const al = far || 1
          const cosA = clamp((m.fx * gx + m.fy * gy + m.fz * gz) / al, -1, 1)
          const off = Math.acos(cosA)
          const turn = MISSILE_TURN * up
          const k = off < 1e-4 ? 1 : Math.min(1, (turn * dt) / off)
          m.fx += (gx / al - m.fx) * k
          m.fy += (gy / al - m.fy) * k
          m.fz += (gz / al - m.fz) * k
          const fl = Math.hypot(m.fx, m.fy, m.fz) || 1
          m.fx /= fl; m.fy /= fl; m.fz /= fl
          if (far < 12 * kScale + m.s * dt) {
            m.on = false
            const mMult = (batwing || xjet) && !isMp() ? 3 : 1
            blastAt(kingKong.x, kingKong.y, kingKong.z + 13 * kScale, 1.3, 'explosion', 1)
            damageKingKong(15 * mMult, 1)
            continue
          }
        } else {
          if (m.target >= 0) m.target = -1
          if (m.targetPlayer >= 0) m.targetPlayer = -1
          if (m.targetHeli) m.targetHeli = false
          if (m.targetMonster) m.targetMonster = ''
        }
        m.puff -= dt
        if (m.puff <= 0 && (burn < MISSILE_BURN || m.sure)) {
          m.puff = 0.016
          addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, (1.1 + (hash8(smokeHead * 7) / 255) * 0.8) * sc, 0, 0, 0.6, 1.1 + (hash8(smokeHead * 5) / 255) * 0.5, 1)
        }
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += (m.fz * m.s + m.drop) * dt
      const ground = groundAt(m.x, m.y)
      if (m.z <= ground + 1 || m.t > (m.target >= 0 || m.targetPlayer >= 0 || m.targetHeli || m.targetMonster ? (m.sure ? 8 : 6.5) : 3.4)) {
        m.on = false
        blastAt(m.x, m.y, Math.max(m.z, ground + 1))
      }
    }
    for (const b of blasts) {
      if (!b.on) continue
      b.t += dt
      // (smoke hangs where one went off over land)
      if (!b.wet && b.t < 0.9 && ((b.t * 30) | 0) % 3 === 0) addSmoke(b.x + (hash8(smokeHead * 13) - 128) * 0.04, b.y + (hash8(smokeHead * 29) - 128) * 0.04, b.z + 2, 2.4 * jetSize() + 1.5, 0, 0, 0.6, 1.6, 2)
      if (b.t > 1.5) b.on = false
    }
  }
  /** how hard a jet is tearing at the water under it: 0 unless it is low over the sea */
  function wakeOf(j) {
    if (j.away || starWars) return 0
    if (matAt(j.x, j.y) >= 4) return 0
    const low = (WAKE_REACH - (j.z - groundAt(j.x, j.y))) / (WAKE_REACH - 7)
    return clamp(low, 0, 1) * clamp(Math.hypot(j.vx, j.vy) / 50, 0, 1) * clamp(p.wake, 0, 2)
  }
  function stepWake(dt) {
    const sc = jetSize()
    let lead = 0
    let moved = 0
    for (let n = 0; n < jets.length; n++) {
      const j = jets[n]
      const s = wakeOf(j)
      if (n === 0) { lead = s; moved = Math.hypot(j.vx, j.vy) * dt }
      if (s < 0.03) continue
      const sp = Math.hypot(j.vx, j.vy) || 1
      const fx = j.vx / sp
      const fy = j.vy / sp
      // spray, thrown up and out behind it
      sprayDue -= dt * (40 + 70 * s)
      while (sprayDue <= 0) {
        sprayDue += 1
        const k = smokeHead
        const side = k & 1 ? 1 : -1
        const out = (20 + (hash8(k * 13 + 3) / 255) * 90) * side
        const back = (4 + (hash8(k * 29 + 7) / 255) * 12) * sc
        addSmoke(
          j.x - fx * back - fy * out * 0.03, j.y - fy * back + fx * out * 0.03, groundAt(j.x - fx * back, j.y - fy * back) + 1 + (hash8(k * 3 + 11) / 255) * 3 * sc,
          (1.4 + (hash8(k * 7 + 1) / 255) * 2) * sc * (0.7 + 0.5 * s), -fy * out - fx * sp * 0.25, fx * out - fy * sp * 0.25,
          0.62 * s, 0.5 + (hash8(k * 5 + 9) / 255) * 0.6, 1,
        )
      }
    }
    // the lead jet's foam: a mark every few px it flies (the others only throw spray)
    if (lead >= 0.03) {
      wakeDue -= moved
      if (wakeDue <= 0) {
        wakeDue = 2.4
        const j = jets[0]
        const sp = Math.hypot(j.vx, j.vy) || 1
        const o = wakeHead * WAKE_F
        wake[o] = j.x - (j.vx / sp) * 6 * sc
        wake[o + 1] = j.y - (j.vy / sp) * 6 * sc
        wake[o + 2] = time
        wake[o + 3] = lead
        wake[o + 4] = -j.vy / sp
        wake[o + 5] = j.vx / sp
        wakeHead = (wakeHead + 1) % WAKE_N
      }
    }
    spray += (lead - spray) * (1 - Math.exp(-dt * 6))
    if (spray < 0.002) spray = 0
    if (isMp() && p2.alive) {
      const s2 = wakeOf(p2.jet)
      if (s2 >= 0.03) {
        const j2 = p2.jet
        const sp2 = Math.hypot(j2.vx, j2.vy) || 1
        const fx2 = j2.vx / sp2
        const fy2 = j2.vy / sp2
        p2.sprayDue -= dt * (40 + 70 * s2)
        while (p2.sprayDue <= 0) {
          p2.sprayDue += 1
          const k = smokeHead
          const side = k & 1 ? 1 : -1
          const out = (20 + (hash8(k * 13 + 3) / 255) * 90) * side
          const back = (4 + (hash8(k * 29 + 7) / 255) * 12) * sc
          addSmoke(
            j2.x - fx2 * back - fy2 * out * 0.03, j2.y - fy2 * back + fx2 * out * 0.03, groundAt(j2.x - fx2 * back, j2.y - fy2 * back) + 1 + (hash8(k * 3 + 11) / 255) * 3 * sc,
            (1.4 + (hash8(k * 7 + 1) / 255) * 2) * sc * (0.7 + 0.5 * s2), -fy2 * out - fx2 * sp2 * 0.25, fx2 * out - fy2 * sp2 * 0.25,
            0.62 * s2, 0.5 + (hash8(k * 5 + 9) / 255) * 0.6, 1,
          )
        }
      }
      p2.spray += (s2 - p2.spray) * (1 - Math.exp(-dt * 6))
      if (p2.spray < 0.002) p2.spray = 0
    } else {
      p2.spray = 0
    }
  }
  /** the pilot leaves the jet */
  function startEject() {
    const old = jets[0]
    rearm() // (the jet that comes for the pilot is a new one, fully armed)
    ej = EJ_ROCKET
    ejT = 0
    ejAt = 0
    ejHead = old.yaw
    sound('eject')
    seatOf(old)
    pilot.x = seat.x
    pilot.y = seat.y
    pilot.z = seat.z
    pilot.vx = old.vx * 0.5
    pilot.vy = old.vy * 0.5
    pilot.vz = 118
    pilot.swing = 0
    pilot.swingV = 0
    chute.on = false
    chute.free = false
    // the canopy goes first, tumbling away behind
    addDebris(seat.x, seat.y, seat.z + 2, old.vx * 0.3, old.vy * 0.3, 76, 2)
    old.glass = false
    old.lid = 0
    wreck = old
    wreckVz = Math.min(climbV, -34)
    burning = false
    // a new jet is already on its way; it takes its place in the scene once the parachute is open
    const fresh = applyPlayerModelToJet(makeJet(old.x + N * 2, old.y, old.z, old.yaw))
    fresh.away = true
    fresh.lid = 1
    jets[0] = fresh
    boost = 0
    kick = 0
    handed = 0
    flipping = false
    climbCmd = 0
    climbNow = 0
    diveHold = 0
    syncGhost()
  }
  function openChute() {
    ej = EJ_CHUTE
    ejAt = ejT
    chute.on = true
    chute.free = false
    chute.open = 0
    chute.t = 0
    pilot.swingV = 2.6
    meetT = ejT + MEET
    sound('chute')
    // the seat falls away
    addDebris(pilot.x, pilot.y, pilot.z - 2, pilot.vx * 0.8, pilot.vy * 0.8, pilot.vz - 24, 3)
  }
  /** how far above the pilot the hem of his open parachute is, px in the world */
  const hemAbove = () => ((PILOT_RISER[2] - PILOT_PIVOT[2]) * PILOT_SIZE + LINES * CHUTE) * jetSize()
  function cutChute() {
    ej = EJ_DROP
    ejAt = ejT
    seatOf(jets[0])
    dropZ = pilot.z - seat.z
    chute.free = true
    chute.t = 0
    chute.x = pilot.x
    chute.y = pilot.y
    chute.z = pilot.z + hemAbove()
    chute.vx = pilot.vx
    chute.vy = pilot.vy
    chute.vz = 4
  }
  /** how fast the new jet is flying as he lands in it, px per second: it never stops for him */
  const catchSpeed = () => Math.max(DRIFT + 12, p.speed * 0.5)
  /**
   * How far behind him the new jet's seat is, tau seconds before he lands in it. It comes in
   * fast and eases off the throttle all the way, so that it is at its slowest (and neither
   * slowing nor gathering speed) as it passes under him.
   */
  function gapBehind(tau) {
    const ease = (Math.max(p.speed * 1.15, catchSpeed() + 20) - catchSpeed()) / (MEET * MEET)
    return (catchSpeed() - DRIFT) * tau + (ease * tau * tau * tau) / 3
  }
  /** the jet he left meets the ground */
  function explode(x, y, ground, vx, vy) {
    boom.on = true
    boom.wet = matAt(x, y) < 4
    sound(boom.wet ? 'splash' : 'explosion', 1)
    boom.t = 0
    boom.x = x
    boom.y = y
    boom.z = ground
    boom.puff = 0
    shake = 1
    flash = 1
    wreck = null
    for (let i = 0; i < 14; i++) {
      const a = (hash8(i * 37 + 11) / 255) * Math.PI * 2
      const out = 16 + (hash8(i * 53 + 5) / 255) * 60
      addDebris(x, y, ground + 2, Math.sin(a) * out + vx * 0.3, -Math.cos(a) * out + vy * 0.3, 46 + (hash8(i * 71 + 3) / 255) * 110, i % 3 === 0 ? 1 : 0)
    }
    // and a shower of sparks, thrown higher and farther, that burn out in the air
    const sparks = Math.round(30 * clamp(p.flash, 0, 1))
    for (let i = 0; i < sparks; i++) {
      const a = (hash8(i * 59 + 17) / 255) * Math.PI * 2
      const out = 20 + (hash8(i * 31 + 9) / 255) * 110
      addDebris(x, y, ground + 3, Math.sin(a) * out + vx * 0.4, -Math.cos(a) * out + vy * 0.4, 70 + (hash8(i * 43 + 21) / 255) * 150, 4)
    }
  }

  /** everything left in the air by a crash, whatever the pilot is doing */
  function stepWreckage(dt) {
    if (shake > 0) {
      shake *= Math.exp(-dt * 4.5)
      if (shake < 0.02) shake = 0
    }
    if (flash > 0) {
      flash *= Math.exp(-dt * 9)
      if (flash < 0.01) flash = 0
    }
    if (p2.shake > 0) {
      p2.shake *= Math.exp(-dt * 4.5)
      if (p2.shake < 0.02) p2.shake = 0
    }
    if (p2.flash > 0) {
      p2.flash *= Math.exp(-dt * 9)
      if (p2.flash < 0.01) p2.flash = 0
    }
    if (wreck) {
      // pilotless, it noses over and keeps going
      wreckVz -= 70 * dt
      wreck.x += wreck.vx * dt
      wreck.y += wreck.vy * dt
      wreck.z += wreckVz * dt
      wreck.pitch += (-0.95 - wreck.pitch) * (1 - Math.exp(-dt * 2.6))
      wreck.roll += (burning ? 3 : 1.3) * dt
      if (burning && ((time * 40) | 0) % 2 === 0) {
        addSmoke(wreck.x, wreck.y, wreck.z, 2 * jetSize() + 1, 0, 0, 0.8, 1.4, 2)
        if (smokeHead % 3 === 0) addDebris(wreck.x, wreck.y, wreck.z, wreck.vx * 0.3, wreck.vy * 0.3, wreckVz + 16, 4)
      }
      const ground = groundAt(wreck.x, wreck.y)
      if (wreck.z <= ground + 1.5) explode(wreck.x, wreck.y, ground, wreck.vx, wreck.vy)
    }
    if (p2.wreck) {
      const w2 = p2.wreck
      p2.wreckVz -= 70 * dt
      w2.x += w2.vx * dt
      w2.y += w2.vy * dt
      w2.z += p2.wreckVz * dt
      w2.pitch += (-0.95 - w2.pitch) * (1 - Math.exp(-dt * 2.6))
      w2.roll += (p2.burning ? 3 : 1.3) * dt
      if (p2.burning && ((time * 40) | 0) % 2 === 0) {
        addSmoke(w2.x, w2.y, w2.z, 2 * jetSize() + 1, 0, 0, 0.8, 1.4, 2)
        if (smokeHead % 3 === 0) addDebris(w2.x, w2.y, w2.z, w2.vx * 0.3, w2.vy * 0.3, p2.wreckVz + 16, 4)
      }
      const g2 = groundAt(w2.x, w2.y)
      if (w2.z <= g2 + 1.5) {
        p2.boom.on = true
        p2.boom.wet = matAt(w2.x, w2.y) < 4
        sound(p2.boom.wet ? 'splash' : 'explosion', 2)
        p2.boom.t = 0
        p2.boom.x = w2.x
        p2.boom.y = w2.y
        p2.boom.z = g2
        p2.boom.puff = 0
        p2.shake = 1
        p2.flash = 1
        p2.wreck = null
        for (let i = 0; i < 14; i++) {
          const a = (hash8(i * 37 + 11) / 255) * Math.PI * 2
          const out = 16 + (hash8(i * 53 + 5) / 255) * 60
          addDebris(w2.x, w2.y, g2 + 2, Math.sin(a) * out + w2.vx * 0.3, -Math.cos(a) * out + w2.vy * 0.3, 46 + (hash8(i * 71 + 3) / 255) * 110, i % 3 === 0 ? 1 : 0)
        }
      }
    }
    if (boom.on) {
      boom.t += dt
      // black smoke pours from the wreck for a while (steam, where it went into the sea)
      boom.puff -= dt
      if (boom.t < 5 && boom.puff <= 0) {
        boom.puff = 0.045 + boom.t * 0.022
        const n = smokeHead
        addSmoke(
          boom.x + (hash8(n * 13 + 1) - 128) * 0.05, boom.y + (hash8(n * 29 + 7) - 128) * 0.05, boom.z + 2,
          3 + (hash8(n * 7) / 255) * 3, (hash8(n * 17 + 3) - 128) * 0.03, (hash8(n * 19 + 9) - 128) * 0.03,
          boom.wet ? 0.5 : 0.82, 2.2 + (hash8(n * 5) / 255) * 1.4, boom.wet ? 1 : 2,
        )
      }
      if (boom.t > 7) boom.on = false
    }
    if (p2.boom.on) {
      p2.boom.t += dt
      p2.boom.puff -= dt
      if (p2.boom.t < 5 && p2.boom.puff <= 0) {
        p2.boom.puff = 0.045 + p2.boom.t * 0.022
        const n = smokeHead
        addSmoke(
          p2.boom.x + (hash8(n * 13 + 1) - 128) * 0.05, p2.boom.y + (hash8(n * 29 + 7) - 128) * 0.05, p2.boom.z + 2,
          3 + (hash8(n * 7) / 255) * 3, (hash8(n * 17 + 3) - 128) * 0.03, (hash8(n * 19 + 9) - 128) * 0.03,
          p2.boom.wet ? 0.5 : 0.82, 2.2 + (hash8(n * 5) / 255) * 1.4, p2.boom.wet ? 1 : 2,
        )
      }
      if (p2.boom.t > 7) p2.boom.on = false
    }
    for (let i = 0; i < DEBRIS_N; i++) {
      const o = i * DEBRIS_F
      if (debris[o + 6] < 0) continue
      debris[o + 5] -= 150 * dt
      debris[o] += debris[o + 3] * dt
      debris[o + 1] += debris[o + 4] * dt
      debris[o + 2] += debris[o + 5] * dt
      const age = time - debris[o + 6]
      // a burning piece leaves a thread of smoke
      if (debris[o + 7] === 1 && ((age * 30) | 0) % 2 === 0) addSmoke(debris[o], debris[o + 1], debris[o + 2], 1.1, 0, 0, 0.5, 0.5, 2)
      // (a spark burns out in a second or so, each in its own time)
      const life = debris[o + 7] === 4 ? 0.7 + (hash8(i * 67 + 5) / 255) * 0.9 : 4
      const down = age > 0.15 && debris[o + 2] <= groundAt(debris[o], debris[o + 1])
      // (a piece that falls in the sea makes its own small splash)
      if (down && debris[o + 7] !== 4 && matAt(debris[o], debris[o + 1]) < 4) {
        addSmoke(debris[o], debris[o + 1], debris[o + 2] + 1, 1.6 * jetSize() + 0.8, 0, 0, 0.75, 0.55, 1)
        addSmoke(debris[o], debris[o + 1], debris[o + 2] + 4, 1.1 * jetSize() + 0.5, 0, 0, 0.6, 0.4, 1)
      }
      if (age > life || down) debris[o + 6] = -1
    }
    if (chute.on && chute.free) {
      // let go, the parachute lifts a little, tips, and drifts off down the wind, slowly folding
      chute.t += dt
      const fx = Math.sin(ejHead)
      const fy = -Math.cos(ejHead)
      const k = 1 - Math.exp(-dt * 0.9)
      chute.vx += (-fx * 8 + -fy * 15 - chute.vx) * k
      chute.vy += (-fy * 8 + fx * 15 - chute.vy) * k
      chute.vz += (10 - chute.t * 4.5 - chute.vz) * (1 - Math.exp(-dt * 1.6))
      chute.x += chute.vx * dt
      chute.y += chute.vy * dt
      chute.z += chute.vz * dt
      if (chute.t > 5.2) chute.on = false
    }
  }

  /** the pilot out of the jet: up on the seat's rocket, down under the parachute, into the new jet */
  function stepEject(dt) {
    ejT += dt
    const sc = jetSize()
    const fx = Math.sin(ejHead)
    const fy = -Math.cos(ejHead)
    const nj = jets[0]
    if (ej === EJ_ROCKET) {
      // the seat's rocket: a hard shove for a quarter of a second, then he coasts to the top
      const burning = ejT < 0.26
      pilot.vz += (burning ? 70 : -215) * dt
      const k = 1 - Math.exp(-dt * 1.5)
      pilot.vx += (fx * DRIFT - pilot.vx) * k
      pilot.vy += (fy * DRIFT - pilot.vy) * k
      pilot.x += pilot.vx * dt
      pilot.y += pilot.vy * dt
      pilot.z += pilot.vz * dt
      if (ejT < 0.46) {
        const n = smokeHead
        addSmoke(pilot.x, pilot.y, pilot.z - 4 * sc, (1.5 + (hash8(n * 7 + 1) / 255) * 1.3) * sc, (hash8(n * 11) - 128) * 0.04, (hash8(n * 23) - 128) * 0.04, 0.78, 0.8 + (hash8(n * 3) / 255) * 0.6, 1)
      }
      if (!burning && pilot.vz < 30) openChute()
    } else {
      // Under the parachute he comes down slowly, swinging, carried along a little; the new jet
      // closes from behind and below, easing off, and passes under him without stopping. He lets
      // go a moment before it is there and falls into its open cockpit as it goes by.
      const tau = meetT - ejT // seconds until he lands (negative once he has)
      if (tau <= 1.7 && tau + dt > 1.7) sound('flyby') // (the roar of the jet coming in swells as it arrives)
      if (tau <= 2.3 && tau + dt > 2.3) sound('radioIn') // (its pilot, on the radio)
      const hanging = ej === EJ_CHUTE
      const k = 1 - Math.exp(-dt * 2)
      if (tau > 0) {
        pilot.vx += (fx * DRIFT - pilot.vx) * k
        pilot.vy += (fy * DRIFT - pilot.vy) * k
        pilot.x += pilot.vx * dt
        pilot.y += pilot.vy * dt
      }
      if (hanging) {
        const ahead = groundAt(pilot.x + fx * 30, pilot.y + fy * 30)
        const sink = pilot.z > ahead + 44 * sc + 16 ? -SINK : 8 // (never down into a hillside)
        pilot.vz += (sink - pilot.vz) * (1 - Math.exp(-dt * 3.5))
        pilot.z += pilot.vz * dt
        hangZ = pilot.z
        chute.open = Math.min(1, chute.open + dt / 0.55)
        pilot.swingV += (-pilot.swing * 16 - pilot.swingV * 1.1) * dt
        pilot.swing += pilot.swingV * dt
      } else {
        hangZ += pilot.vz * dt // (the jet keeps to the line it was flying when he let go)
        pilot.swing *= Math.exp(-dt * 9)
      }
      const first = nj.away
      const ox = nj.x
      const oy = nj.y
      const oz = nj.z
      nj.away = false
      nj.yaw = ejHead
      nj.yawRate = 0
      nj.roll = 0
      if (tau > 0) {
        // the new jet, on its way in: a little nose up, levelling as it arrives
        const lift = clamp(tau / 1.6, 0, 1)
        nj.pitch = 0.13 * lift * lift * (3 - 2 * lift)
        seatOf(nj)
        const sx = seat.x - nj.x
        const sy = seat.y - nj.y
        const sz = seat.z - nj.z
        const behind = gapBehind(tau)
        const below = (10 + 30 * Math.pow(clamp(tau / MEET, 0, 1), 1.5)) * sc
        nj.x = pilot.x - fx * behind - sx
        nj.y = pilot.y - fy * behind - sy
        nj.z = hangZ - below - sz
        if (first) {
          nj.trailLen = 0
          nj.lastTrailX = nj.x
          nj.lastTrailY = nj.y
          nj.vx = fx * (DRIFT + (gapBehind(tau + 0.01) - behind) / 0.01)
          nj.vy = fy * (DRIFT + (gapBehind(tau + 0.01) - behind) / 0.01)
          riseV = pilot.vz
        } else if (dt > 0) {
          nj.vx = (nj.x - ox) / dt
          nj.vy = (nj.y - oy) / dt
          riseV = (nj.z - oz) / dt
        }
        ejSpeed = Math.hypot(nj.vx, nj.vy)
        if (hanging && tau <= FALL) cutChute()
        if (ej === EJ_DROP) {
          // falling, faster and faster, onto the seat as it comes under him
          seatOf(nj)
          const u = clamp(1 - tau / FALL, 0, 1)
          pilot.z = seat.z + dropZ * (1 - u * u)
        }
      } else {
        // he is in: the jet flies on with him, opening up again as gently as it eased off, and
        // levels out; the canopy comes down over him
        if (ej === EJ_DROP) {
          ej = EJ_SEAL
          ejAt = ejT
          sound('seat')
        }
        const since = ejT - ejAt
        if (since >= 0.4 && since - dt < 0.4) sound('radioOut')
        const open = clamp(since / 0.5, 0, 1)
        ejSpeed += (p.speed - ejSpeed) * (1 - Math.exp(-dt * 1.5 * open * open * (3 - 2 * open)))
        nj.vx = fx * ejSpeed
        nj.vy = fy * ejSpeed
        nj.x += nj.vx * dt
        nj.y += nj.vy * dt
        riseV *= Math.exp(-dt * 5)
        nj.z += riseV * dt
        nj.pitch += (0 - nj.pitch) * (1 - Math.exp(-dt * 6))
        seatOf(nj)
        pilot.x = seat.x
        pilot.y = seat.y
        pilot.z = seat.z
        pilot.vx = nj.vx
        pilot.vy = nj.vy
        const u = clamp((since - 0.12) / 0.6, 0, 1)
        if (u > 0 && nj.lid === 1) sound('canopy')
        nj.lid = u > 0 ? Math.min(0.999, 1 - u * u * (3 - 2 * u)) : 1
        if (u >= 1) {
          // sealed in: the jet is his to fly again, and the thrusters push it away
          nj.lid = 0
          ej = EJ_FLY
          hull = playerHullMax()
          speedEase = ejSpeed / Math.max(1, p.speed)
          kick = 1
          climbV = 0
          climbTilt = 0
          floorS = 0
          safeT = 1.4
          sound('kick')
        }
      }
      // the camera goes over to the jet as it arrives
      const h = clamp(1 - tau / HANDOVER, 0, 1)
      handed = h * h * (3 - 2 * h)
    }
    syncGhost()
  }

  // ── crash and ejection: how it is drawn. Each piece is placed in the world and drawn facing
  // the camera, at the size of the jet's own pixels, behind the same hills and clouds as a jet.

  /** a filled box */
  function box(x0, y0, x1, y1, col, V) {
    if (x0 < 0) x0 = 0
    if (y0 < 0) y0 = 0
    if (x1 > W) x1 = W
    if (y1 > H) y1 = H
    for (let y = y0; y < y1; y++) {
      let o = y * W + x0
      for (let x = x0; x < x1; x++, o++) if (zbuf[o] >= V - 1) fb[o] = col
    }
  }
  /** a z-writing filled box so 3D canyon structures occlude jets & smoke cleanly */
  function zbox(x0, y0, x1, y1, col, V) {
    x0 = Math.max(0, Math.round(x0))
    y0 = Math.max(0, Math.round(y0))
    x1 = Math.min(W, Math.round(x1))
    y1 = Math.min(H, Math.round(y1))
    for (let y = y0; y < y1; y++) {
      let o = y * W + x0
      for (let x = x0; x < x1; x++, o++) if (zbuf[o] >= V - 1) { fb[o] = col; zbuf[o] = V }
    }
  }
  /** a disc; k is its strength out of 256, and ragged breaks its edge up into pixels */
  function ball(cx, cy, r, col, V, k, ragged) {
    if (r < 0.5 || k <= 0) return
    const x0 = Math.max(0, Math.floor(cx - r))
    const x1 = Math.min(W - 1, Math.ceil(cx + r))
    const y0 = Math.max(0, Math.floor(cy - r))
    const y1 = Math.min(H - 1, Math.ceil(cy + r))
    const inv = 1 / (r * r)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) * inv
        if (d2 > 1) continue
        const at = y * W + x
        if (zbuf[at] < V - 1) continue
        if (ragged && d2 > 0.6 && BAYER[((y & 3) << 2) | (x & 3)] < (d2 - 0.6) * 40) continue
        fb[at] = k >= 256 ? col : blend(fb[at], col, k)
      }
    }
  }
  /** a line one pixel wide */
  function thread(xa, ya, xb, yb, col, V, k) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya))))
    for (let i = 0; i <= n; i++) {
      const x = Math.round(xa + ((xb - xa) * i) / n)
      const y = Math.round(ya + ((yb - ya) * i) / n)
      if (x < 0 || y < 0 || x >= W || y >= H) continue
      const at = y * W + x
      if (zbuf[at] >= V - 1) fb[at] = k >= 256 ? col : blend(fb[at], col, k)
    }
  }
  // The pilot and his seat are voxel models, turned the way they face and inked by the painter.
  const pose = new Float64Array(9)
  const lightIn = [0, 0, 1]
  const inkPals = [jetPalDim, jetPal, jetPalLit]
  /**
   * Stands a model at the point last projected: g is the size of one of its voxels (world px),
   * yaw the way it faces, pitch how far it is tipped back, lean a turn in the picture's own plane.
   * Answers the size of a voxel on screen.
   */
  function stand(g, yaw, pitch, lean) {
    const sn = Math.sin(yaw)
    const cs = Math.cos(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const k = Math.max(0.32 / prM, g) // (never so small that he is lost)
    const cl = Math.cos(lean)
    const sl = Math.sin(lean)
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1
    // its axes in the world: to its right, the way it faces, up through its head
    for (let n = 0; n < 3; n++) {
      const ex = n === 0 ? cs : n === 1 ? sn * cp : -sn * sp
      const ey = n === 0 ? sn : n === 1 ? -cs * cp : cs * sp
      const ez = n === 0 ? 0 : n === 1 ? sp : cp
      const eV = -(ex * vSin + ey * vCos)
      const x = prM * k * (ex * vCos - ey * vSin)
      const y = -prM * k * (ez + vTan * eV)
      pose[n * 3] = x * cl - y * sl
      pose[n * 3 + 1] = x * sl + y * cl
      pose[n * 3 + 2] = k * eV
      lightIn[n] = ex * lx + ey * ly + ez * lz
    }
    return prM * k
  }

  /**
   * The parachute's canopy: (cx, cy) is the middle of its hem, u the size of a jet pixel,
   * open how far it has filled (0 a streamer … 1 a dome), tilt how far it leans, k its strength.
   */
  function canopy(cx, cy, u, open, tilt, k, V) {
    const o = 1 - (1 - open) * (1 - open)
    const pop = open < 1 ? Math.sin(open * Math.PI) * 0.1 : 0 // it bulges as it snaps open
    const rw = 12.5 * (0.2 + 0.8 * o) * (1 + pop) * u
    const hh = 9.5 * (1.55 - 0.55 * o) * u
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const reach = Math.max(rw, hh) + 2 * u
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(W - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(H - 1, Math.ceil(cy + reach))
    const hem = 1.3 * u
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dy = y - cy
        const lx = c * dx + s * dy
        const ly = -s * dx + c * dy // up is negative
        if (ly < -hh || ly > hem) continue
        const w = ly < 0 ? rw * Math.sqrt(1 - (ly / hh) * (ly / hh)) : rw
        const ax = Math.abs(lx)
        if (ax > w) continue
        // eight gores across the half that shows, narrowing towards the sides as on a dome
        const g = (Math.asin(clamp(lx / (w + 0.001), -1, 1)) / Math.PI + 0.5) * 8
        const gore = Math.min(7, Math.floor(g))
        const within = g - gore
        if (ly > Math.sin(within * Math.PI) * hem - 0.3 * u) continue // the scalloped hem
        const at = y * W + x
        if (zbuf[at] < V - 1) continue
        const low = ly > -hh * 0.3 // its skirt, in its own shade
        const far = g > 5.6
        let col
        if (ax > w - 1 || ly < -hh + 1) col = jetPal[17 + 1]
        else if (within < 0.09 && gore > 0) col = gore % 2 === 0 ? jetPal[17 + 2] : SILK[2]
        else if (gore % 2 === 0) col = low || far ? jetPal[17 + 2] : ly < -hh * 0.72 ? jetPal[17 + 4] : jetPal[17 + 3]
        else col = low || far ? SILK[1] : SILK[0]
        fb[at] = k >= 256 ? col : blend(fb[at], col, k)
      }
    }
  }

  /** the explosion and the wreckage in the air */
  function drawWreckage() {
    const sc = jetSize()
    const booms = isMp() ? [boom, p2.boom] : [boom]
    for (const bm of booms) {
      if (!bm.on || !project(bm.x, bm.y, bm.z)) continue
      const m = prM
      const px = prX
      const py = prY
      const V = prV - 4 // (a touch nearer, so the slope it hit does not hide it)
      const t = bm.t
      // a ring racing out over the ground or the water
      if (t < 1.4) {
        const rx = 74 * (1 - Math.exp(-t * 2.4)) * m
        const ry = rx * clamp(Math.abs(vTan), 0.12, 1)
        const n = Math.max(24, Math.round(rx * 2.4))
        const k = Math.round(256 * (1 - t / 1.4))
        const col = bm.wet ? SPRAY[0] : DUST
        for (let i = 0; i < n; i++) {
          if (hash8(i * 7 + ((t * 20) | 0)) < 70) continue
          const a = (i / n) * Math.PI * 2
          const x = Math.round(px + Math.cos(a) * rx)
          const y = Math.round(py - Math.sin(a) * ry)
          if (x < 0 || y < 0 || x >= W - 1 || y >= H) continue
          const at = y * W + x
          if (zbuf[at] < V - 6) continue
          fb[at] = blend(fb[at], col, k)
          fb[at + 1] = blend(fb[at + 1], col, k)
        }
      }
      // the sea thrown up
      if (bm.wet && t < 1.2) {
        for (let i = 0; i < 9; i++) {
          const up = Math.sin(Math.PI * Math.min(1, t / (0.8 + (hash8(i * 19 + 3) / 255) * 0.4))) * (16 + (hash8(i * 43 + 1) / 255) * 26)
          const ox = (hash8(i * 13 + 9) / 255 - 0.5) * 30
          ball(px + ox * m, py - up * m, (2.2 + (hash8(i * 5 + 2) / 255) * 2.6) * m, SPRAY[i & 1], V, 256, true)
          ball(px + ox * m, py - up * 0.5 * m, 2.4 * m, SPRAY[1], V, 200, true)
        }
      }
      // the first flash
      if (t < 0.09) ball(px, py - 5 * m, (8 + t * 90) * m, FIRE[0], V, 256, true)
      // balls of fire that swell, rise, and turn to soot
      const size = bm.wet ? 0.7 : 1
      for (let i = 0; i < 10; i++) {
        const a = (t - (hash8(i * 31 + 7) / 255) * 0.24) / (0.75 + (hash8(i * 17 + 3) / 255) * 0.55)
        if (a <= 0 || a >= 1) continue
        const ox = (hash8(i * 13 + 1) / 255 - 0.5) * 24
        const up = (hash8(i * 29 + 5) / 255) * 9 + a * 26
        const r = (5 + (hash8(i * 41 + 9) / 255) * 7) * (0.35 + 0.65 * (1 - (1 - a) * (1 - a) * (1 - a))) * size * m
        const k = a < 0.62 ? 256 : Math.round(256 * (1 - (a - 0.62) / 0.38))
        ball(px + ox * m, py - up * m, r, a < 0.12 ? FIRE[1] : a < 0.34 ? FIRE[2] : a < 0.62 ? FIRE[3] : FIRE[4], V, k, true)
        if (a < 0.42) ball(px + ox * m, py - up * m, r * 0.56, a < 0.2 ? FIRE[0] : FIRE[1], V, 256, true)
      }
    }
    for (let i = 0; i < DEBRIS_N; i++) {
      const o = i * DEBRIS_F
      if (debris[o + 6] < 0 || !project(debris[o], debris[o + 1], debris[o + 2])) continue
      const kind = debris[o + 7]
      const u = Math.max(1, prM * sc)
      const turn = ((time - debris[o + 6]) * 9 + i) | 0 // it tumbles: wide, then tall
      const x = Math.round(prX)
      const y = Math.round(prY)
      if (kind === 2) {
        // the canopy: a curved piece of glass with a glint on it
        const w = Math.round((turn & 1 ? 2 : 4) * u)
        const h = Math.round((turn & 1 ? 4 : 2) * u)
        box(x - (w >> 1), y - (h >> 1), x - (w >> 1) + w, y - (h >> 1) + h, jetPal[33 + 3], prV)
        box(x - (w >> 1), y - (h >> 1), x - (w >> 1) + Math.max(1, Math.round(u)), y - (h >> 1) + Math.max(1, Math.round(u)), jetPal[33 + 5], prV)
      } else if (kind === 3) {
        // the seat, tumbling end over end as it falls
        const g = sc * PILOT_SIZE
        const gs = stand(g, ejHead + (time - debris[o + 6]) * 1.3, 0.5 + (time - debris[o + 6]) * 5.5, 0)
        painter.begin(prX, prY, seatModel.reach * gs)
        painter.add(seatModel, pose, prX, prY, 0, lightIn)
        painter.end(fb, zbuf, W, H, prV, inkPals, outlineCol, (1.6 * gs) / prM)
      } else if (kind === 4) {
        // a spark: white hot, yellowing, then orange as it dies; a pixel or two, with a short tail
        const age = (time - debris[o + 6]) / (0.7 + (hash8(i * 67 + 5) / 255) * 0.9)
        const col = FIRE[age < 0.3 ? 0 : age < 0.7 ? 1 : 2]
        const w = Math.max(1, Math.round(0.7 * u))
        box(x - (w >> 1), y - (w >> 1), x - (w >> 1) + w, y - (w >> 1) + w, col, prV)
        if (project(debris[o] - debris[o + 3] * 0.03, debris[o + 1] - debris[o + 4] * 0.03, debris[o + 2] - debris[o + 5] * 0.03)) thread(x, y, prX, prY, FIRE[2], prV, 200)
      } else {
        const w = Math.max(1, Math.round((1 + (i % 3) * 0.6) * u))
        box(x - (w >> 1), y - (w >> 1), x - (w >> 1) + w, y - (w >> 1) + w, kind === 1 ? FIRE[1 + (turn & 1)] : jetPal[1 + (i % 4)], prV)
      }
    }
  }

  /** decoy flares: each a white-hot point with a short ragged trail, scattered behind the jet */
  function drawFlares() {
    const sc = jetSize()
    const pools = onlineMode === 'server' ? [flares, enemyFlares] : isLocalMp() ? [flares, enemyFlares, p2.flares] : [flares, enemyFlares, roosterFlares, nighthawkFlares]
    for (const pool of pools) {
      for (let i = 0; i < pool.length; i++) {
        const f = pool[i]
        if (!f.on) continue
        if (!project(f.x, f.y, f.z)) continue
        const px = prX
        const py = prY
        const V = Math.floor(prV)
        const u = prM * sc
        const burn = clamp(1 - f.t / FLARE_BURN, 0, 1)
        const flick = hash8((((time * 60) | 0) * 19 + f.seed) & 255) / 255
        if (burn <= 0.02) {
          // the last of it: a dull ember falling away
          if (u > 0.6) ball(px, py, Math.max(1, u * 0.7), FIRE[3], V, 150, true)
          continue
        }
        // the short tail it leaves, opposite to the way it is falling
        let tx = px
        let ty = py + 2
        if (project(f.x - f.vx * 0.03, f.y - f.vy * 0.03, f.z - f.vz * 0.03)) { tx = prX; ty = prY }
        const size = Math.max(0.9, (0.45 + 0.7 * burn + flick * 0.25) * u)
        for (let k = 0; k < 3; k++) {
          const q = (k + 1) / 3
          const w = Math.sin(time * 47 + k * 2.3 + f.seed) * 0.7 * u * q
          const cx = px + (tx - px) * q + w
          const cy = py + (ty - py) * q + Math.cos(time * 39 + k * 1.7) * 0.4 * u * q
          ball(cx, cy, size * (1 - q * 0.6), k === 0 ? FIRE[2] : FIRE[3], V - 1, Math.round(200 * (1 - q * 0.6)), true)
        }
        // the star itself: a warm halo, a yellow flame and a white-hot core
        ball(px, py, size * 1.9, FIRE[3], V - 1, 70, true)
        ball(px, py, size * 1.15, FIRE[1], V, 190, true)
        ball(px, py, Math.max(0.8, size * 0.7), FIRE[0], V, 256, false)
        if (f.t < 0.05) ball(px, py, size * 2.8, FIRE[0], V, 140, true)
      }
    }
  }

  /** SAM launchers on land: 3D voxel rotating 4-rail SAM battery modeled after SAM Launcher.png */
  function drawSamSites() {
    const gSam = 0.56 * clamp(p.samScale ?? 0.6, 0.25, 4)
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1
    const lead = jets[0]
    for (const s of samSites) {
      const dxs = s.x - follow.x, dys = s.y - follow.y
      if (dxs * dxs + dys * dys > 900 * 900) continue
      const baseH = s.z - 2
      if (!project(s.x, s.y, baseH)) continue
      const voxPx = prM * gSam
      if (voxPx < 0.14) continue
      const samYaw = lead
        ? Math.atan2(lead.x - s.x, -(lead.y - s.y))
        : (s.yaw || 0)
      const sn = Math.sin(samYaw)
      const cs = Math.cos(samYaw)
      for (let n = 0; n < 3; n++) {
        const ex = n === 0 ? cs : n === 1 ? sn : 0
        const ey = n === 0 ? sn : n === 1 ? -cs : 0
        const ez = n === 0 || n === 1 ? 0 : 1
        const eV = -(ex * vSin + ey * vCos)
        pose[n * 3] = prM * gSam * (ex * vCos - ey * vSin)
        pose[n * 3 + 1] = -prM * gSam * (ez + vTan * eV)
        pose[n * 3 + 2] = gSam * eV
        lightIn[n] = ex * lx + ey * ly + ez * lz
      }
      painter.begin(prX, prY, samModel.reach * voxPx)
      painter.add(samModel, pose, prX, prY, 0, lightIn)
      painter.end(fb, zbuf, W, H, prV, samInkPals, outlineCol, 1.6 * gSam)
    }
  }

  /** the cannon's rounds, the missiles and their explosions */
  function drawWeapons() {
    const sc = jetSize()
    for (const b of blasts) {
      if (!b.on || !project(b.x, b.y, b.z)) continue
      const m = prM
      const px = prX
      const py = prY
      const V = prV - 3
      const t = b.t
      if (b.wet) {
        // a splash: a ring of foam racing out over the water, and the sea thrown up in columns that fall back
        if (t < 1.3) {
          const rx = 40 * b.size * (1 - Math.exp(-t * 2.6)) * m
          const ry = rx * clamp(Math.abs(vTan), 0.12, 1)
          const n = Math.max(20, Math.round(rx * 2.4))
          const k = Math.round(256 * (1 - t / 1.3))
          for (let i = 0; i < n; i++) {
            if (hash8(i * 7 + ((t * 20) | 0)) < 70) continue
            const a = (i / n) * Math.PI * 2
            const x = Math.round(px + Math.cos(a) * rx)
            const y = Math.round(py - Math.sin(a) * ry)
            if (x < 0 || y < 0 || x >= W - 1 || y >= H) continue
            const at = y * W + x
            if (zbuf[at] < V - 6) continue
            fb[at] = blend(fb[at], SPRAY[0], k)
            fb[at + 1] = blend(fb[at + 1], SPRAY[0], k)
          }
        }
        for (let i = 0; i < 9; i++) {
          const life = 0.7 + (hash8(i * 19 + 3) / 255) * 0.5
          if (t >= life) continue
          const up = Math.sin(Math.PI * (t / life)) * (10 + (hash8(i * 43 + 1) / 255) * 22) * b.size
          const ox = (hash8(i * 13 + 9) / 255 - 0.5) * 22 * b.size
          ball(px + ox * m, py - up * m, (1.8 + (hash8(i * 5 + 2) / 255) * 2.2) * m * b.size, SPRAY[i & 1], V, 256, true)
          ball(px + ox * m, py - up * 0.5 * m, 2 * m * b.size, SPRAY[1], V, 200, true)
        }
      }
      if (t < 0.07) ball(px, py, (5 + t * 70) * m * b.size, FIRE[0], V, 256, true)
      for (let i = 0; i < 6; i++) {
        const a = (t - (hash8(i * 31 + 7) / 255) * 0.12) / (0.5 + (hash8(i * 17 + 3) / 255) * 0.4)
        if (a <= 0 || a >= 1) continue
        const ox = (hash8(i * 13 + 1) / 255 - 0.5) * 13 * b.size
        const up = ((hash8(i * 29 + 5) / 255 - 0.3) * 8 + a * 10) * b.size
        const r = (3 + (hash8(i * 41 + 9) / 255) * 4.5) * (0.35 + 0.65 * (1 - (1 - a) * (1 - a) * (1 - a))) * m * b.size
        const k = a < 0.6 ? 256 : Math.round(256 * (1 - (a - 0.6) / 0.4))
        const col = b.wet && a > 0.3 ? SPRAY[i & 1] : a < 0.14 ? FIRE[1] : a < 0.36 ? FIRE[2] : a < 0.6 ? FIRE[3] : FIRE[4]
        ball(px + ox * m, py - up * m, r, col, V, k, true)
        if (a < 0.4 && !(b.wet && a > 0.3)) ball(px + ox * m, py - up * m, r * 0.55, a < 0.2 ? FIRE[0] : FIRE[1], V, 256, true)
      }
    }
    for (const m of missiles) {
      if (!m.on || !project(m.x - m.fx * 3.2 * sc, m.y - m.fy * 3.2 * sc, m.z - m.fz * 3.2 * sc)) continue
      const tx = prX
      const ty = prY
      const tm = prM
      if (!project(m.x + m.fx * 3.2 * sc, m.y + m.fy * 3.2 * sc, m.z + m.fz * 3.2 * sc)) continue
      // a pale body, a dark line under it so it reads over cloud, and (once it is alight) its motor's flame behind
      const w = Math.max(1, Math.round(prM * sc * 0.7))
      for (let k = 0; k < w; k++) {
        thread(tx + k, ty + 1, prX + k, prY + 1, outlineCol, prV, 256)
        thread(tx + k, ty, prX + k, prY, SILK[0], prV, 256)
      }
      const burn = m.t - (m.sure ? 0.04 : MISSILE_DROP)
      if (m.lit && (burn < MISSILE_BURN || m.sure)) {
        const big = burn < 0.12 ? 2.4 : 1 // (it flares as it lights)
        ball(tx, ty, (1.5 + 0.5 * Math.sin(time * 70)) * tm * sc * big, FIRE[1], prV, 256, true)
        ball(tx, ty, 0.8 * tm * sc * big, FIRE[0], prV, 256, false)
      }
    }
    for (const m of inbound) {
      if (!m.on) continue
      // the enemy's: a long streak of flame behind it, a red body, and the glare of its motor
      if (project(m.x - m.fx * 15 * sc, m.y - m.fy * 15 * sc, m.z - m.fz * 15 * sc)) {
        const fx0 = prX
        const fy0 = prY
        if (project(m.x - m.fx * 8 * sc, m.y - m.fy * 8 * sc, m.z - m.fz * 8 * sc)) {
          const fx1 = prX
          const fy1 = prY
          if (project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) {
            thread(fx0, fy0, fx1, fy1, FIRE[3], prV, 170)
            thread(fx1, fy1, prX, prY, FIRE[2], prV, 256)
            thread(fx1, fy1 + 1, prX, prY + 1, FIRE[2], prV, 200)
          }
        }
      }
      if (!project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) continue
      const tx = prX
      const ty = prY
      const tm = prM
      if (!project(m.x + m.fx * 4 * sc, m.y + m.fy * 4 * sc, m.z + m.fz * 4 * sc)) continue
      const w = Math.max(2, Math.round(prM * sc * 0.9))
      for (let k = 0; k < w; k++) {
        thread(tx + k, ty + 1, prX + k, prY + 1, outlineCol, prV, 256)
        thread(tx + k, ty, prX + k, prY, m.fromMegatron ? HUD_MEGATRON : m.fromStarscream ? HUD_STARSCREAM : HUD_FOE, prV, 256)
      }
      ball(tx, ty, (1.5 + 0.5 * Math.sin(time * 70)) * tm * sc, FIRE[1], prV, 256, true)
      ball(tx, ty, 0.8 * tm * sc, FIRE[0], prV, 256, false)
    }
    for (const m of samInbound) {
      if (!m.on) continue
      if (project(m.x - m.fx * 15 * sc, m.y - m.fy * 15 * sc, m.z - m.fz * 15 * sc)) {
        const fx0 = prX
        const fy0 = prY
        if (project(m.x - m.fx * 8 * sc, m.y - m.fy * 8 * sc, m.z - m.fz * 8 * sc)) {
          const fx1 = prX
          const fy1 = prY
          if (project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) {
            thread(fx0, fy0, fx1, fy1, FIRE[3], prV, 170)
            thread(fx1, fy1, prX, prY, FIRE[2], prV, 256)
            thread(fx1, fy1 + 1, prX, prY + 1, FIRE[2], prV, 200)
          }
        }
      }
      if (!project(m.x - m.fx * 4 * sc, m.y - m.fy * 4 * sc, m.z - m.fz * 4 * sc)) continue
      const tx = prX
      const ty = prY
      const tm = prM
      if (!project(m.x + m.fx * 4 * sc, m.y + m.fy * 4 * sc, m.z + m.fz * 4 * sc)) continue
      const w = Math.max(2, Math.round(prM * sc * 0.9))
      for (let k = 0; k < w; k++) {
        thread(tx + k, ty + 1, prX + k, prY + 1, outlineCol, prV, 256)
        thread(tx + k, ty, prX + k, prY, HUD_FOE, prV, 256)
      }
      ball(tx, ty, (1.5 + 0.5 * Math.sin(time * 70)) * tm * sc, FIRE[1], prV, 256, true)
      ball(tx, ty, 0.8 * tm * sc, FIRE[0], prV, 256, false)
    }
    for (let i = 0; i < SHOT_N; i++) {
      const o = i * SHOT_F
      const age = time - shots[o + 6]
      if (age < 0 || age > SHOT_LIFE) continue
      // a tracer: a short bright streak along the way it is going
      const tail = Math.min(age, 0.04)
      if (!project(shots[o] - shots[o + 3] * tail, shots[o + 1] - shots[o + 4] * tail, shots[o + 2] - shots[o + 5] * tail)) continue
      const tx = prX
      const ty = prY
      if (!project(shots[o], shots[o + 1], shots[o + 2])) continue
      const k = age > SHOT_LIFE - 0.2 ? Math.round(256 * ((SHOT_LIFE - age) / 0.2)) : 256
      const owner = shots[o + 7]
      const theirs = owner === 1 || owner === 3 || owner === 6
      const palTr = starWars
        ? (owner === 0 ? SW_RED_TRACER : SW_GREEN_TRACER)
        : (owner === 6 ? MEGATRON_TRACER : owner === 3 ? STARSCREAM_TRACER : owner === 5 ? NIGHTHAWK_TRACER : owner === 4 ? ROOSTER_TRACER : FOE_TRACER)
      const tr0 = (starWars || theirs || owner === 4 || owner === 5) ? palTr[0] : FIRE[0]
      const tr1 = (starWars || theirs || owner === 4 || owner === 5) ? palTr[1] : FIRE[1]
      thread(tx, ty, prX, prY, tr1, prV, k)
      if (prM * sc > 1.6 || theirs || starWars) thread(tx + 1, ty, prX + 1, prY, tr1, prV, k)
      const hx = Math.round(prX)
      const hy = Math.round(prY)
      if (hx >= 0 && hy >= 0 && hx < W && hy < H && zbuf[hy * W + hx] >= prV - 1) fb[hy * W + hx] = tr0
    }
    // the spent cases, tumbling: seen end on and side on by turns, catching the light now and then
    for (let i = 0; i < CASE_N; i++) {
      const o = i * CASE_F
      const age = time - cases[o + 6]
      if (age < 0 || age > CASE_LIFE || !project(cases[o], cases[o + 1], cases[o + 2])) continue
      const u = prM * sc
      const turn = ((age * 22 + i * 1.7) | 0) & 3
      const long = Math.max(2, Math.round(u * 1.2))
      const thin = Math.max(1, Math.round(u * 0.55))
      const w = turn & 1 ? thin : long
      const h = turn & 1 ? long : thin
      const x = Math.round(prX) - (w >> 1)
      const y = Math.round(prY) - (h >> 1)
      if (age > CASE_LIFE - 0.25 && ((time * 30) | 0) % 2 === 0) continue // (it flickers out of sight)
      box(x, y + 1, x + w, y + h + 1, outlineCol, prV) // (a dark edge under it, so it shows against anything)
      box(x, y, x + w, y + h, BRASS[turn === 0 ? 0 : turn === 3 ? 2 : 1], prV)
    }
    // the flash at each gun's muzzle, under the wing (not from the seat: the wings are behind the pilot)
    if (armed() && !((camOwnerJet === jets[0] || !camOwnerJet) && vK >= 0.5)) {
      if (jets[0]?.xwing) {
        for (let side = -1; side <= 1; side += 2) {
          const hot = side < 0 ? muzzleL : muzzleR
          if (hot <= 0.3) continue
          const col = SW_RED_TRACER[hot > 0.7 ? 0 : 1]
          for (const ch of [XW_CANNON_HI_H, XW_CANNON_LO_H]) {
            mountAt(side * XW_CANNON_A, XW_CANNON_B + 2, ch, jets[0])
            if (project(mount.x, mount.y, mount.z)) ball(prX, prY, (0.7 + hot * 0.75) * prM * sc, col, prV - 1, 256, true)
          }
        }
      } else {
        for (let side = -1; side <= 1; side += 2) {
          const hot = side < 0 ? muzzleL : muzzleR
          if (hot <= 0.3) continue
          mountAt(side * GUN_A, GUN_B + 2.5, GUN_H, jets[0])
          if (project(mount.x, mount.y, mount.z)) ball(prX, prY, (0.8 + hot * 0.9) * prM * sc, FIRE[hot > 0.7 ? 0 : 1], prV - 1, 256, true)
        }
      }
    }
    if (onlineMode === 'server') {
      for (const sp of srvPlayers) {
        if (!sp.alive || sp.ghost || sp.jet.away) continue
        for (let side = -1; side <= 1; side += 2) {
          const hot = side < 0 ? sp.muzzleL : sp.muzzleR
          if (hot <= 0.3) continue
          mountAt(side * GUN_A, GUN_B + 2.5, GUN_H, sp.jet)
          if (project(mount.x, mount.y, mount.z)) ball(prX, prY, (0.8 + hot * 0.9) * prM * sc, FIRE[hot > 0.7 ? 0 : 1], prV - 1, 256, true)
        }
      }
    } else if (p2Armed() && !(camOwnerJet === p2.jet && vK >= 0.5)) {
      for (let side = -1; side <= 1; side += 2) {
        const hot = side < 0 ? p2.muzzleL : p2.muzzleR
        if (hot <= 0.3) continue
        mountAt(side * GUN_A, GUN_B + 2.5, GUN_H, p2.jet)
        if (project(mount.x, mount.y, mount.z)) ball(prX, prY, (0.8 + hot * 0.9) * prM * sc, FIRE[hot > 0.7 ? 0 : 1], prV - 1, 256, true)
      }
    }
  }

  /** the sights: a mark over each enemy & rival player, brackets closing while locking on, a diamond when locked */
  function drawSights(framed, viewerIdx = 0) {
    if (!p.weapons) return
    const sc = jetSize()
    const far = -1e9 // (the marks are on the glass, not in the world: nothing hides them)
    const isP2View = viewerIdx === 1
    const vArmed = isP2View ? p2Armed() : armed()
    const vLockOn = isP2View ? p2.lockOn : lockOn
    const vLockT = isP2View ? p2.lockT : lockT
    const vLockRival = isP2View ? p2.lockP1 : lockP2
    const drawMarker = (tj, isLocking, colBase, attacking) => {
      const seen = project(tj.x, tj.y, tj.z)
      const x = Math.round(prX)
      const y = Math.round(prY)
      const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
      if (!on) {
        if (!framed) return
        const dx = tj.x - cam.x
        const dy = tj.y - cam.y
        let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
        let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
        const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
        vx = Math.round((W >> 1) + vx * k)
        vy = Math.round((H >> 1) + vy * k)
        box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
        box(vx - 2, vy - 2, vx + 3, vy + 3, isLocking ? HUD_SEEK : attacking && ((time * 6) | 0) % 2 === 0 ? HUD_LOCK : colBase, far)
        return
      }
      const size = Math.max(7, Math.round(JET_L * 0.42 * sc * prM))
      if (isLocking && vArmed) {
        const locked = vLockT >= LOCK_TIME
        const u = clamp(vLockT / LOCK_TIME, 0, 1)
        const h = Math.round(size * (locked ? 1 : 2 - u))
        const c = Math.max(3, Math.round(h * 0.45))
        const col = locked ? HUD_LOCK : HUD_SEEK
        if (locked || ((time * 14) | 0) % 2 === 0) {
          for (let sx = -1; sx <= 1; sx += 2) {
            for (let sy = -1; sy <= 1; sy += 2) {
              thread(x + sx * h, y + sy * h, x + sx * (h - c), y + sy * h, col, far, 256)
              thread(x + sx * h, y + sy * h, x + sx * h, y + sy * (h - c), col, far, 256)
            }
          }
        }
        if (locked) {
          const d = Math.round(h * (0.55 + 0.1 * Math.sin(time * 14)))
          thread(x - d, y, x, y - d, col, far, 256)
          thread(x, y - d, x + d, y, col, far, 256)
          thread(x + d, y, x, y + d, col, far, 256)
          thread(x, y + d, x - d, y, col, far, 256)
        }
      } else {
        const top = y - size - 2
        thread(x - 3, top - 3, x, top, colBase, far, 256)
        thread(x + 3, top - 3, x, top, colBase, far, 256)
        if (attacking && ((time * 6) | 0) % 2 === 0) {
          thread(x - 3, top - 7, x, top - 4, HUD_LOCK, far, 256)
          thread(x + 3, top - 7, x, top - 4, HUD_LOCK, far, 256)
        }
      }
    }
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]
      if (f.state !== 0) continue
      const isSrvBotLocked = onlineMode === 'server' ? (srvLockTargetType === 1 && i === srvLockTargetId) : (!vLockRival && i === vLockOn)
      drawMarker(f.j, isSrvBotLocked, f.isMegatron ? HUD_MEGATRON : f.isStarscream ? HUD_STARSCREAM : HUD_FOE, f.atk)
    }
    if (onlineMode === 'server') {
      for (const sp of srvPlayers) {
        if (!sp.alive || sp.ghost || sp.jet.away) continue
        drawMarker(sp.jet, srvLockTargetType === 0 && sp.id === srvLockTargetId, HUD_P2, false)
      }
    } else if (isLocalMp()) {
      if (isP2View && mpP1Alive && !jets[0].away) {
        drawMarker(jets[0], vLockRival, FIRE[1], false)
      } else if (!isP2View && p2.alive && !p2.jet.away) {
        drawMarker(p2.jet, vLockRival, HUD_P2, false)
      }
    }
  }

function drawRoosterSight(framed) {
  if (!roosterAlive || !roosterJet) return
  const rj = roosterJet
  const sc = jetSize()
  const seen = project(rj.x, rj.y, rj.z)
  const x = Math.round(prX)
  const y = Math.round(prY)
  const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
  const col = 0x4cff6a
  const far = -1e9
  if (!on) {
    if (!framed) return
    const dx = rj.x - cam.x
    const dy = rj.y - cam.y
    let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
    let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
    const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
    vx = Math.round((W >> 1) + vx * k)
    vy = Math.round((H >> 1) + vy * k)
    box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
    box(vx - 2, vy - 2, vx + 3, vy + 3, col, far)
  } else {
    const size = Math.max(7, Math.round(JET_L * 0.42 * sc * prM))
    const top = y - size - 2
    thread(x - 3, top - 3, x, top, col, far, 256)
    thread(x + 3, top - 3, x, top, col, far, 256)
  }
}

function drawNighthawkSight(framed) {
  if (!nighthawkAlive || !nighthawkJet) return
  const nj = nighthawkJet
  const sc = jetSize()
  const seen = project(nj.x, nj.y, nj.z)
  const x = Math.round(prX)
  const y = Math.round(prY)
  const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
  const col = pack(96, 196, 255)
  const far = -1e9
  if (!on) {
    if (!framed) return
    const dx = nj.x - cam.x
    const dy = nj.y - cam.y
    let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
    let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
    const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
    vx = Math.round((W >> 1) + vx * k)
    vy = Math.round((H >> 1) + vy * k)
    box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
    box(vx - 2, vy - 2, vx + 3, vy + 3, col, far)
  } else {
    const size = Math.max(7, Math.round(NH_L * 0.42 * sc * prM))
    const top = y - size - 2
    thread(x - 3, top - 3, x, top, col, far, 256)
    thread(x + 3, top - 3, x, top, col, far, 256)
  }
}

function drawAF1Sight(framed) {
  if (!af1Alive || !af1Jet) return
  const aj = af1Jet
  const sc = af1Size()
  const seen = project(aj.x, aj.y, aj.z)
  const x = Math.round(prX)
  const y = Math.round(prY)
  const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
  const col = 0x7fb2ff
  const far = -1e9
  if (!on) {
    if (!framed) return
    const dx = aj.x - cam.x
    const dy = aj.y - cam.y
    let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
    let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
    const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
    vx = Math.round((W >> 1) + vx * k)
    vy = Math.round((H >> 1) + vy * k)
    box(vx - 4, vy - 4, vx + 5, vy + 5, outlineCol, far)
    box(vx - 3, vy - 3, vx + 4, vy + 4, col, far)
    box(vx - 1, vy - 1, vx + 2, vy + 2, outlineCol, far)
  } else {
    const size = Math.max(9, Math.round(JET_L * 0.48 * sc * prM))
    const top = y - size - 3
    thread(x - 4, top - 3, x, top, col, far, 256)
    thread(x + 4, top - 3, x, top, col, far, 256)
    box(x - 1, top + 2, x + 1, top + 4, col, far)
  }
}

  function drawHelicopter() {
    if (!heli.active || heli.state === 'dead') return
    if (!project(heli.x, heli.y, heli.z)) return
    const baseX = prX
    const baseY = prY
    const baseM = prM
    const baseV = prV
    const gHeli = heliVoxelScale()
    const voxPx = baseM * gHeli
    if (voxPx < 0.08) return
    const ax = axes(heli)
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1

    const setPartPose = (
      rx: number, ry: number, rz: number,
      fx: number, fy: number, fz: number,
      ux: number, uy: number, uz: number,
      mScale: number,
    ) => {
      const xs = [rx, fx, ux]
      const ys = [ry, fy, uy]
      const zs = [rz, fz, uz]
      for (let n = 0; n < 3; n++) {
        const ex = xs[n]
        const ey = ys[n]
        const ez = zs[n]
        const eV = -(ex * vSin + ey * vCos)
        pose[n * 3] = mScale * gHeli * (ex * vCos - ey * vSin)
        pose[n * 3 + 1] = -mScale * gHeli * (ez + vTan * eV)
        pose[n * 3 + 2] = gHeli * eV
        lightIn[n] = ex * lx + ey * ly + ez * lz
      }
    }

    painter.begin(baseX, baseY, (heliRotorModel.reach + 16) * voxPx)

    // 1. Body cabin, skids & tail boom
    setPartPose(ax.rx, ax.ry, ax.rz, ax.fx, ax.fy, ax.fz, ax.ux, ax.uy, ax.uz, baseM)
    const b0 = pose[0], b1 = pose[1], b2 = pose[2]
    const b3 = pose[3], b4 = pose[4], b5 = pose[5]
    const b6 = pose[6], b7 = pose[7], b8 = pose[8]
    painter.add(heliBodyModel, pose, baseX, baseY, 0, lightIn)

    // 2. Spinning 5-blade main rotor on mast (locked to body's affine frame)
    {
      const [mlx, mly, mlz] = HELI_MAST_LOCAL
      const mxPx = baseX + mlx * b0 + mly * b3 + mlz * b6
      const myPx = baseY + mlx * b1 + mly * b4 + mlz * b7
      const md = mlx * b2 + mly * b5 + mlz * b8
      const ca = Math.cos(heli.rotorAngle)
      const sa = Math.sin(heli.rotorAngle)
      const rrX = ax.rx * ca + ax.fx * sa
      const rrY = ax.ry * ca + ax.fy * sa
      const rrZ = ax.rz * ca + ax.fz * sa
      const rfX = ax.fx * ca - ax.rx * sa
      const rfY = ax.fy * ca - ax.ry * sa
      const rfZ = ax.fz * ca - ax.rz * sa
      setPartPose(rrX, rrY, rrZ, rfX, rfY, rfZ, ax.ux, ax.uy, ax.uz, baseM)
      painter.add(heliRotorModel, pose, mxPx, myPx, md, lightIn)
    }

    // 3. Spinning 4-blade red/charcoal tail rotor on port tail fin (locked to body's affine frame)
    {
      const [tlx, tly, tlz] = HELI_TAIL_LOCAL
      const txPx = baseX + tlx * b0 + tly * b3 + tlz * b6
      const tyPx = baseY + tlx * b1 + tly * b4 + tlz * b7
      const td = tlx * b2 + tly * b5 + tlz * b8
      const ct = Math.cos(heli.tailRotorAngle)
      const st = Math.sin(heli.tailRotorAngle)
      const tfX = ax.fx * ct + ax.ux * st
      const tfY = ax.fy * ct + ax.uy * st
      const tfZ = ax.fz * ct + ax.uz * st
      const tuX = ax.ux * ct - ax.fx * st
      const tuY = ax.uy * ct - ax.fy * st
      const tuZ = ax.uz * ct - ax.fz * st
      setPartPose(ax.rx, ax.ry, ax.rz, tfX, tfY, tfZ, tuX, tuY, tuZ, baseM)
      painter.add(heliTailRotorModel, pose, txPx, tyPx, td, lightIn)
    }

    painter.end(fb, zbuf, W, H, baseV - 0.5, heliInkPals, outlineCol, 1.5 * gHeli, null, baseV)

    // Subtle high-RPM rotor motion blur disc arcs
    if (heli.rotorRpm > 0.7 && voxPx > 0.25) {
      const blurCol = heliPal[8]
      const [mlx, mly, mlz] = HELI_MAST_LOCAL
      const mxPx = baseX + mlx * b0 + mly * b3 + mlz * b6
      const myPx = baseY + mlx * b1 + mly * b4 + mlz * b7
      const md = mlx * b2 + mly * b5 + mlz * b8
      for (const radVox of [43, 36]) {
        const nPts = 36
        for (let i = 0; i < nPts; i++) {
          const a = (i / nPts) * Math.PI * 2 + heli.rotorAngle
          const cs = Math.cos(a)
          const sn = Math.sin(a)
          const px = Math.round(mxPx + (cs * b0 + sn * b3) * radVox)
          const py = Math.round(myPx + (cs * b1 + sn * b4) * radVox)
          const pv = baseV + md + (cs * b2 + sn * b5) * radVox
          if (px < 0 || py < 0 || px >= W || py >= H) continue
          const at = py * W + px
          if (zbuf[at] < pv - 1) continue
          fb[at] = blend(fb[at], blurCol, radVox === 43 ? 48 : 34)
        }
      }
    }
  }

  function drawHeliSight(framed, viewerIdx = 0) {
    if (!heli.active || heli.state === 'down' || heli.state === 'dead') return
    const gScale = heliVoxelScale()
    const cz = heli.z + 10 * gScale
    const seen = project(heli.x, heli.y, cz)
    const x = Math.round(prX)
    const y = Math.round(prY)
    const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6
    const far = -1e9
    const isP2View = viewerIdx === 1
    const vArmed = isP2View ? p2Armed() : armed()
    const isLocking = isP2View ? p2.lockHeli : lockHeli
    const vLockT = isP2View ? p2.lockT : lockT

    if (!on) {
      if (!framed) return
      const dx = heli.x - cam.x
      const dy = heli.y - cam.y
      let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
      let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
      const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
      vx = Math.round((W >> 1) + vx * k)
      vy = Math.round((H >> 1) + vy * k)
      box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
      box(vx - 2, vy - 2, vx + 3, vy + 3, HUD_HELI, far)
      return
    }

    const size = Math.max(8, Math.round(HELI_L * 0.36 * gScale * prM))
    const top = y - size - 3
    thread(x - 4, top - 4, x, top, HUD_HELI, far, 256)
    thread(x + 4, top - 4, x, top, HUD_HELI, far, 256)
    thread(x - 4, top - 5, x, top - 1, HUD_HELI, far, 256)
    thread(x + 4, top - 5, x, top - 1, HUD_HELI, far, 256)

    if (isLocking && vArmed) {
      const locked = vLockT >= LOCK_TIME
      const u = clamp(vLockT / LOCK_TIME, 0, 1)
      const h = Math.round(size * (locked ? 1 : 2 - u))
      const c = Math.max(3, Math.round(h * 0.45))
      const col = locked ? HUD_LOCK : HUD_SEEK
      if (locked || ((time * 14) | 0) % 2 === 0) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sy = -1; sy <= 1; sy += 2) {
            thread(x + sx * h, y + sy * h, x + sx * (h - c), y + sy * h, col, far, 256)
            thread(x + sx * h, y + sy * h, x + sx * h, y + sy * (h - c), col, far, 256)
          }
        }
      }
      if (locked) {
        const d = Math.round(h * (0.55 + 0.1 * Math.sin(time * 14)))
        thread(x - d, y, x, y - d, col, far, 256)
        thread(x, y - d, x + d, y, col, far, 256)
        thread(x + d, y, x, y + d, col, far, 256)
        thread(x, y + d, x - d, y, col, far, 256)
      }
    }
  }

  function drawGodzilla() {
    if (!godzilla.active || godzilla.state === 'dead') return
    const gScale = godzillaVoxelScale()
    if (!project(godzilla.x, godzilla.y, godzilla.z + 22 * gScale)) return
    const midX = prX
    const midY = prY
    const midM = prM
    const midV = prV
    const voxPx = midM * gScale
    if (voxPx < 0.08) return

    const cs = Math.cos(godzilla.yaw)
    const sn = Math.sin(godzilla.yaw)
    const rx = cs, ry = sn, rz = 0
    const fx = sn, fy = -cs, fz = 0
    const ux = 0, uy = 0, uz = 1
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1

    const setPartPose = (
      px: number, py: number, pz: number,
      qx: number, qy: number, qz: number,
      wx: number, wy: number, wz: number,
    ) => {
      const xs = [px, qx, wx]
      const ys = [py, qy, wy]
      const zs = [pz, qz, wz]
      for (let n = 0; n < 3; n++) {
        const ex = xs[n]
        const ey = ys[n]
        const ez = zs[n]
        const eV = -(ex * vSin + ey * vCos)
        pose[n * 3] = voxPx * (ex * vCos - ey * vSin)
        pose[n * 3 + 1] = -voxPx * (ez + vTan * eV)
        pose[n * 3 + 2] = gScale * eV
        lightIn[n] = ex * lx + ey * ly + ez * lz
      }
    }

    const pulseCharge = godzilla.state === 'beam' || (godzilla.chargeGlow > 0.35 && (((time * 14) | 0) & 1) === 0)
    const pal = pulseCharge ? gzChargeInkPals : gzInkPals

    painter.begin(midX, midY, Math.min(480, 32 * voxPx))

    // 1. Torso & legs (feet anchored at -22 voxels below visual center)
    setPartPose(rx, ry, rz, fx, fy, fz, ux, uy, uz)
    const b0 = pose[0], b1 = pose[1], b2 = pose[2]
    const b3 = pose[3], b4 = pose[4], b5 = pose[5]
    const b6 = pose[6], b7 = pose[7], b8 = pose[8]
    const feetX = midX - 22 * b6
    const feetY = midY - 22 * b7
    const feetD = -22 * b8
    painter.add(gzTorsoModel, pose, feetX, feetY, feetD, lightIn)

    // 2. Swaying Tail
    {
      const [tlx, tly, tlz] = GZ_TAIL_ATTACH
      const txPx = feetX + tlx * b0 + tly * b3 + tlz * b6
      const tyPx = feetY + tlx * b1 + tly * b4 + tlz * b7
      const td = feetD + tlx * b2 + tly * b5 + tlz * b8
      const tailSway = Math.sin(godzilla.walkPhase * 1.15 + time * 1.4) * 0.24
      const ct = Math.cos(tailSway)
      const st = Math.sin(tailSway)
      setPartPose(
        rx * ct + fx * st, ry * ct + fy * st, rz * ct + fz * st,
        fx * ct - rx * st, fy * ct - ry * st, fz * ct - rz * st,
        ux, uy, uz,
      )
      painter.add(gzTailModel, pose, txPx, tyPx, td, lightIn)
    }

    // 3. Left & Right Clawed Arms
    const armConfigs: Array<[typeof gzArmLModel, readonly [number, number, number], number]> = [
      [gzArmLModel, GZ_ARM_L_ATTACH, -1],
      [gzArmRModel, GZ_ARM_R_ATTACH, 1],
    ]
    for (const [armModel, [alx, aly, alz], side] of armConfigs) {
      const axPx = feetX + alx * b0 + aly * b3 + alz * b6
      const ayPx = feetY + alx * b1 + aly * b4 + alz * b7
      const ad = feetD + alx * b2 + aly * b5 + alz * b8
      const armPitch =
        godzilla.state === 'scream' || godzilla.state === 'charge'
          ? 0.48 + 0.14 * Math.sin(time * 9 + side)
          : 0.16 * Math.sin(godzilla.walkPhase + side * 1.5)
      const cap = Math.cos(armPitch)
      const sap = Math.sin(armPitch)
      setPartPose(
        rx, ry, rz,
        fx * cap + ux * sap, fy * cap + uy * sap, fz * cap + uz * sap,
        ux * cap - fx * sap, uy * cap - fy * sap, uz * cap - fz * sap,
      )
      painter.add(armModel, pose, axPx, ayPx, ad, lightIn)
    }

    // 4. Articulated Upper Skull & Hinged Roaring Lower Jaw
    {
      const [hlx, hly, hlz] = GZ_HEAD_ATTACH
      const hxPx = feetX + hlx * b0 + hly * b3 + hlz * b6
      const hyPx = feetY + hlx * b1 + hly * b4 + hlz * b7
      const hd = feetD + hlx * b2 + hly * b5 + hlz * b8

      const ch = Math.cos(godzilla.headPitch)
      const sh = Math.sin(godzilla.headPitch)
      const hfx = fx * ch + ux * sh
      const hfy = fy * ch + uy * sh
      const hfz = fz * ch + uz * sh
      const hux = ux * ch - fx * sh
      const huy = uy * ch - fy * sh
      const huz = uz * ch - fz * sh
      setPartPose(rx, ry, rz, hfx, hfy, hfz, hux, huy, huz)
      const hb0 = pose[0], hb1 = pose[1], hb2 = pose[2]
      const hb3 = pose[3], hb4 = pose[4], hb5 = pose[5]
      const hb6 = pose[6], hb7 = pose[7], hb8 = pose[8]
      painter.add(gzHeadModel, pose, hxPx, hyPx, hd, lightIn)

      const [jlx, jly, jlz] = GZ_JAW_IN_HEAD
      const jxPx = hxPx + jlx * hb0 + jly * hb3 + jlz * hb6
      const jyPx = hyPx + jlx * hb1 + jly * hb4 + jlz * hb7
      const jd = hd + jlx * hb2 + jly * hb5 + jlz * hb8
      const jawAngle = godzilla.headPitch - godzilla.jawOpen * 0.72
      const cj = Math.cos(jawAngle)
      const sj = Math.sin(jawAngle)
      setPartPose(
        rx, ry, rz,
        fx * cj + ux * sj, fy * cj + uy * sj, fz * cj + uz * sj,
        ux * cj - fx * sj, uy * cj - fy * sj, uz * cj - fz * sj,
      )
      painter.add(gzJawModel, pose, jxPx, jyPx, jd, lightIn)
    }

    painter.end(fb, zbuf, W, H, midV - 4 * gScale, pal, outlineCol, 1.6 * gScale, null, midV)

    // Converging PixelFX atomic charge orb at Godzilla's jaws during charge-up
    if (godzilla.state === 'charge' && godzilla.chargeGlow > 0.08) {
      const mPos = godzillaMouthWorld()
      if (project(mPos.x, mPos.y, mPos.z)) {
        const mx = prX
        const my = prY
        const mv = prV - 3
        const rad = Math.max(2, Math.round((3 + 7 * godzilla.chargeGlow) * Math.min(2.2, prM * gScale * 0.55)))
        ball(mx, my, rad * 1.45, pack(28, 152, 255), mv, Math.round(135 * godzilla.chargeGlow), true)
        ball(mx, my, rad * 0.72, pack(220, 248, 255), mv, Math.round(230 * godzilla.chargeGlow), false)
      }
    }
  }

  function drawAtomicBreath() {
    if (!godzilla.active || !godzilla.beamActive || godzilla.state !== 'beam') return
    const mPos = godzillaMouthWorld()
    const ex = godzilla.beamEndX
    const ey = godzilla.beamEndY
    const ez = godzilla.beamEndZ
    const colOuter = pack(24, 148, 255)
    const colMid = pack(96, 224, 255)
    const colCore = pack(242, 252, 255)
    const gScale = godzillaVoxelScale()
    const pulse = 0.85 + 0.15 * Math.sin(time * 38)
    const segs = 26

    for (let i = 0; i < segs; i++) {
      const u0 = i / segs
      const u1 = (i + 1) / segs
      const wx0 = mPos.x + (ex - mPos.x) * u0
      const wy0 = mPos.y + (ey - mPos.y) * u0
      const wz0 = mPos.z + (ez - mPos.z) * u0
      const wx1 = mPos.x + (ex - mPos.x) * u1
      const wy1 = mPos.y + (ey - mPos.y) * u1
      const wz1 = mPos.z + (ez - mPos.z) * u1
      if (!project(wx0, wy0, wz0)) continue
      const x0 = prX, y0 = prY, v0 = prV, m0 = prM
      if (!project(wx1, wy1, wz1)) continue
      const x1 = prX, y1 = prY, v1 = prV
      const vMin = Math.min(v0, v1) - 3
      const rad = clamp(Math.round((2.6 * gScale * m0 * 0.42 + 1.5) * pulse), 2, 16)

      // Outer electric-cyan aura
      for (let off = -rad; off <= rad; off++) {
        thread(x0 + off, y0, x1 + off, y1, colOuter, vMin, Math.abs(off) >= rad ? 130 : 210)
        thread(x0, y0 + off, x1, y1 + off, colOuter, vMin, Math.abs(off) >= rad ? 130 : 210)
      }
      // Bright azure inner body
      const midR = Math.max(1, Math.round(rad * 0.58))
      for (let off = -midR; off <= midR; off++) {
        thread(x0 + off, y0, x1 + off, y1, colMid, vMin, 245)
        thread(x0, y0 + off, x1, y1 + off, colMid, vMin, 245)
      }
      // White-hot plasma core
      thread(x0, y0, x1, y1, colCore, vMin, 256)

      // PixelFX animated energy rings traveling outward along the beam
      const flowU = ((u0 - time * 2.4) % 0.18 + 0.18) % 0.18
      if (flowU < 0.036) {
        ball(x0, y0, Math.max(2, rad * 1.45), colMid, vMin, 155, true)
        ball(x0, y0, Math.max(1, rad * 0.72), colCore, vMin, 225, false)
      }
    }

    // Muzzle blast & impact flare
    if (project(mPos.x, mPos.y, mPos.z)) {
      const rM = clamp(Math.round(5 * gScale * prM * 0.45 * pulse), 3, 18)
      ball(prX, prY, rM * 1.35, colOuter, prV - 3, 185, true)
      ball(prX, prY, rM * 0.7, colCore, prV - 3, 256, false)
    }
    if (project(ex, ey, ez)) {
      const rE = clamp(Math.round(6.5 * gScale * prM * 0.45 * pulse), 4, 22)
      ball(prX, prY, rE * 1.5, colOuter, prV - 3, 170, true)
      ball(prX, prY, rE * 0.85, colCore, prV - 3, 245, true)
    }
  }

  function drawKingKong() {
    if (!kingKong.active || kingKong.state === 'dead') return
    const kScale = KINGKONG_VOXEL_SCALE
    if (!project(kingKong.x, kingKong.y, kingKong.z + 13 * kScale)) return
    const midX = prX
    const midY = prY
    const midM = prM
    const midV = prV
    const voxPx = midM * kScale
    if (voxPx < 0.08) return

    const cs = Math.cos(kingKong.yaw)
    const sn = Math.sin(kingKong.yaw)
    const rx = cs, ry = sn, rz = 0
    const fx = sn, fy = -cs, fz = 0
    const ux = 0, uy = 0, uz = 1
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1

    const setPartPose = (
      px: number, py: number, pz: number,
      qx: number, qy: number, qz: number,
      wx: number, wy: number, wz: number,
    ) => {
      const xs = [px, qx, wx]
      const ys = [py, qy, wy]
      const zs = [pz, qz, wz]
      for (let n = 0; n < 3; n++) {
        const ex = xs[n]
        const ey = ys[n]
        const ez = zs[n]
        const eV = -(ex * vSin + ey * vCos)
        pose[n * 3] = voxPx * (ex * vCos - ey * vSin)
        pose[n * 3 + 1] = -voxPx * (ez + vTan * eV)
        pose[n * 3 + 2] = kScale * eV
        lightIn[n] = ex * lx + ey * ly + ez * lz
      }
    }

    painter.begin(midX, midY, Math.min(400, 22 * voxPx))

    // Subtle idle crouch bounce / roar sway
    const sway = kingKong.state === 'chestBeat' ? Math.sin(kingKong.animT * 11) * 0.08 : Math.sin(time * 2.1) * 0.03
    const cb = Math.cos(sway), sb = Math.sin(sway)
    setPartPose(
      rx * cb + ux * sb, ry * cb + uy * sb, rz * cb + uz * sb,
      fx, fy, fz,
      ux * cb - rx * sb, uy * cb - ry * sb, uz * cb - rz * sb,
    )
    const b0 = pose[0], b1 = pose[1], b2 = pose[2]
    const b3 = pose[3], b4 = pose[4], b5 = pose[5]
    const b6 = pose[6], b7 = pose[7], b8 = pose[8]
    const feetX = midX - 13 * b6
    const feetY = midY - 13 * b7
    const feetD = -13 * b8
    painter.add(kkTorsoModel, pose, feetX, feetY, feetD, lightIn)

    // Head tilt during roar / chest-beat / slam
    {
      const [hlx, hly, hlz] = KK_HEAD_ATTACH
      const hxPx = feetX + hlx * b0 + hly * b3 + hlz * b6
      const hyPx = feetY + hlx * b1 + hly * b4 + hlz * b7
      const hd = feetD + hlx * b2 + hly * b5 + hlz * b8
      const hPitch =
        kingKong.state === 'chestBeat'
          ? 0.28 + 0.14 * Math.sin(kingKong.animT * 10)
          : kingKong.state === 'slam'
            ? (kingKong.animT < 0.72 ? 0.42 : -0.22)
            : 0.08 * Math.sin(time * 1.9)
      const ch = Math.cos(hPitch)
      const sh = Math.sin(hPitch)
      setPartPose(
        rx * cb + ux * sb, ry * cb + uy * sb, rz * cb + uz * sb,
        fx * ch + ux * sh, fy * ch + uy * sh, fz * ch + uz * sh,
        ux * ch - fx * sh, uy * ch - fy * sh, uz * ch - fz * sh,
      )
      painter.add(kkHeadModel, pose, hxPx, hyPx, hd, lightIn)
    }

    // Left & Right Arms: chest-beating vs rooftop slam vs idle
    const kkArms: Array<[typeof kkArmLModel, readonly [number, number, number], number]> = [
      [kkArmLModel, KK_ARM_L_ATTACH, -1],
      [kkArmRModel, KK_ARM_R_ATTACH, 1],
    ]
    for (const [armModel, [alx, aly, alz], side] of kkArms) {
      const axPx = feetX + alx * b0 + aly * b3 + alz * b6
      const ayPx = feetY + alx * b1 + aly * b4 + alz * b7
      const ad = feetD + alx * b2 + aly * b5 + alz * b8
      let armPitch = 0.08 * Math.sin(time * 2.4 + side)
      let armInward = 0
      if (kingKong.state === 'chestBeat') {
        const beat = Math.max(0, Math.sin(kingKong.animT * 12 + (side < 0 ? 0 : Math.PI)))
        armPitch = 0.55 + beat * 0.45
        armInward = 0.25 + beat * 0.48
      } else if (kingKong.state === 'slam') {
        if (kingKong.animT < 0.55) {
          armPitch = (kingKong.animT / 0.55) * 1.55
        } else if (kingKong.animT < 0.78) {
          const u = (kingKong.animT - 0.55) / 0.23
          armPitch = 1.55 - u * 2.05
        } else {
          const u = clamp((kingKong.animT - 0.78) / 0.82, 0, 1)
          armPitch = -0.5 * (1 - u)
        }
      }
      const ca = Math.cos(armPitch)
      const sa = Math.sin(armPitch)
      const pfx = fx * ca + ux * sa
      const pfy = fy * ca + uy * sa
      const pfz = fz * ca + uz * sa
      const pux = ux * ca - fx * sa
      const puy = uy * ca - fy * sa
      const puz = uz * ca - fz * sa
      const ci = Math.cos(armInward)
      const si = Math.sin(armInward) * -side
      setPartPose(
        rx * ci - pux * si, ry * ci - puy * si, rz * ci - puz * si,
        pfx, pfy, pfz,
        pux * ci + rx * si, puy * ci + ry * si, puz * ci + rz * si,
      )
      painter.add(armModel, pose, axPx, ayPx, ad, lightIn)
    }

    painter.end(fb, zbuf, W, H, midV - 3 * kScale, kkInkPals, outlineCol, 1.5 * kScale, null, midV)
  }

  function drawMonsterSights(framed: boolean) {
    const far = -1e9
    const vArmed = armed()
    const monsters: Array<{
      on: boolean
      x: number
      y: number
      z: number
      col: number
      sizePx: number
      locking: boolean
    }> = [
      {
        on: godzilla.active && godzilla.state !== 'dead',
        x: godzilla.x,
        y: godzilla.y,
        z: godzilla.z + 24 * godzillaVoxelScale(),
        col: HUD_GODZILLA,
        sizePx: Math.max(12, 22 * godzillaVoxelScale()),
        locking: lockGz,
      },
      {
        on: kingKong.active && kingKong.state !== 'dead',
        x: kingKong.x,
        y: kingKong.y,
        z: kingKong.z + 13 * KINGKONG_VOXEL_SCALE,
        col: HUD_KINGKONG,
        sizePx: Math.max(9, 14 * KINGKONG_VOXEL_SCALE),
        locking: lockKong,
      },
    ]

    for (const mon of monsters) {
      if (!mon.on) continue
      const seen = project(mon.x, mon.y, mon.z)
      const x = Math.round(prX)
      const y = Math.round(prY)
      const on = seen && x > 6 && y > 6 && x < W - 6 && y < H - 6

      if (!on) {
        if (!framed) continue
        const dx = mon.x - cam.x
        const dy = mon.y - cam.y
        let vx = seen ? prX - (W >> 1) : dx * vCos - dy * vSin
        let vy = seen ? prY - (H >> 1) : dx * vSin + dy * vCos
        const k = Math.min((W / 2 - 7) / Math.max(1, Math.abs(vx)), (H / 2 - 7) / Math.max(1, Math.abs(vy)))
        vx = Math.round((W >> 1) + vx * k)
        vy = Math.round((H >> 1) + vy * k)
        box(vx - 3, vy - 3, vx + 4, vy + 4, outlineCol, far)
        box(vx - 2, vy - 2, vx + 3, vy + 3, mon.col, far)
        continue
      }

      const size = Math.max(8, Math.round(mon.sizePx * prM * 0.48))
      const top = y - size - 3
      thread(x - 4, top - 4, x, top, mon.col, far, 256)
      thread(x + 4, top - 4, x, top, mon.col, far, 256)
      thread(x - 4, top - 5, x, top - 1, mon.col, far, 256)
      thread(x + 4, top - 5, x, top - 1, mon.col, far, 256)

      if (mon.locking && vArmed) {
        const locked = lockT >= LOCK_TIME
        const u = clamp(lockT / LOCK_TIME, 0, 1)
        const h = Math.round(size * (locked ? 1 : 2 - u))
        const c = Math.max(3, Math.round(h * 0.45))
        const col = locked ? HUD_LOCK : HUD_SEEK
        if (locked || ((time * 14) | 0) % 2 === 0) {
          for (let sx = -1; sx <= 1; sx += 2) {
            for (let sy = -1; sy <= 1; sy += 2) {
              thread(x + sx * h, y + sy * h, x + sx * (h - c), y + sy * h, col, far, 256)
              thread(x + sx * h, y + sy * h, x + sx * h, y + sy * (h - c), col, far, 256)
            }
          }
        }
        if (locked) {
          const d = Math.round(h * (0.55 + 0.1 * Math.sin(time * 14)))
          thread(x - d, y, x, y - d, col, far, 256)
          thread(x, y - d, x + d, y, col, far, 256)
          thread(x + d, y, x, y + d, col, far, 256)
          thread(x, y + d, x - d, y, col, far, 256)
        }
      }
    }
  }

  /**
   * A missile is coming: two rings round the jet (round the middle of the glass, from the seat).
   * The outer one closes on the inner as the missile closes on the jet, with a mark on it on the
   * side the missile is coming from; when they meet, it is here. It turns from yellow to a red
   * flash for the moment in which a roll will throw the missile off.
   */
  function drawThreat() {
    if (threatT > 90 || ej !== EJ_FLY) return
    if (isMp() && ((camOwnerJet === p2.jet && !p2.alive) || (camOwnerJet !== p2.jet && !mpP1Alive))) return
    const sc = jetSize()
    let cx = W >> 1
    let cy = Math.round(H * 0.34)
    let jm = 1
    if (vK < 0.5) {
      const lead = pilotAt()
      if (!project(lead.x, lead.y, lead.z)) return
      cx = Math.round(prX)
      cy = Math.round(prY)
      jm = prM
    } else {
      // cockpit/first-person: approximate jet scale on screen
      jm = Math.max(0.5, (Math.min(W, H) * 0.22) / Math.max(1, JET_W * sc))
    }
    const far = -1e9
    const now = threatT <= PARRY * 0.85
    // rings sized to the jet, not the screen
    const inner = Math.max(6, Math.round(JET_W * sc * jm * 0.55))
    const outer = inner + Math.round(clamp(threatT - PARRY * 0.4, 0, 2.6) * inner * 0.9)
    const flashOn = ((time * 16) | 0) % 2 === 0
    const col = now ? (flashOn ? HUD_LOCK : FOE_TRACER[0]) : HUD_SEEK
    const ring = (r, c, gaps) => {
      const n = Math.max(16, Math.round(r * 1.1))
      for (let i = 0; i < n; i++) {
        if (gaps && (i & 3) === 3) continue
        const a0 = (i / n) * Math.PI * 2
        const a1 = ((i + 1) / n) * Math.PI * 2
        thread(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, c, far, 256)
      }
    }
    ring(inner, now ? col : HUD_FOE, false)
    if (now) ring(inner + 1, col, false)
    ring(outer, col, true)
    // where it is coming from: a wedge on the outer ring (dead ahead is the top of it)
    const a = threatFrom - Math.PI / 2
    const wx = cx + Math.cos(a) * (outer + 3)
    const wy = cy + Math.sin(a) * (outer + 3)
    for (let k = -2; k <= 2; k++) thread(wx + Math.cos(a + Math.PI / 2) * k * 1.4, wy + Math.sin(a + Math.PI / 2) * k * 1.4, cx + Math.cos(a) * (outer + 1), cy + Math.sin(a) * (outer + 1), col, far, 256)
  }

  /** the pilot while he is out of the jet (or sitting in it under an open canopy), and his parachute */
  function drawPilot() {
    const sc = jetSize()
    // a parachute that has been cut loose, drifting off
    if (chute.on && chute.free && project(chute.x, chute.y, chute.z)) {
      const u = Math.max(1, prM * sc * CHUTE)
      const t = chute.t
      const tilt = Math.sin(t * 1.9) * 0.28 + Math.min(0.5, t * 0.22)
      const k = t < 2.6 ? 256 : Math.round(256 * clamp(1 - (t - 2.6) / 2.4, 0, 1))
      const open = 1 - 0.42 * Math.min(1, t / 2.6)
      // its lines trail beneath it, swinging
      const sway = tilt + Math.sin(t * 2.6) * 0.45
      const ex = prX + Math.sin(sway) * 10 * u
      const ey = prY + Math.cos(sway) * 10 * u
      const rw = 12.5 * (0.2 + 0.8 * (1 - (1 - open) * (1 - open))) * u
      for (let i = 0; i < 5; i++) {
        const lx = rw * Math.sin((i / 4 - 0.5) * Math.PI * 0.92)
        thread(prX + Math.cos(tilt) * lx, prY + Math.sin(tilt) * lx, ex, ey, SILK[1], prV, k >> 1)
      }
      canopy(prX, prY, u, open, tilt, k, prV)
    }
    if (ej === EJ_FLY) return // he is in the jet, under its glass
    if (vK > 0.2) return // the camera is still at his own eyes (the cockpit view): he is not in front of it
    if (!project(pilot.x, pilot.y, pilot.z)) return
    // (he is the same size against the jet all the way through: it is the camera that comes closer)
    const g = sc * PILOT_SIZE
    const px = prX
    const py = prY
    const V = prV - 2
    if (ej === EJ_ROCKET) {
      const gs = stand(g, ejHead, 0.1, 0)
      // the seat's rocket, burning under it for a moment
      if (ejT < 0.3) {
        const fx = px + (PILOT_SEAT_BASE[1] - PILOT_PIVOT[1]) * -pose[3] + (PILOT_SEAT_BASE[2] - PILOT_PIVOT[2]) * pose[6]
        const fy = py + (PILOT_SEAT_BASE[1] - PILOT_PIVOT[1]) * -pose[4] + (PILOT_SEAT_BASE[2] - PILOT_PIVOT[2]) * pose[7]
        const u = Math.max(1, gs * 1.7)
        const len = (7 + 5 * Math.sin(time * 61)) * (1 - ejT / 0.36)
        for (let i = 0; i < len; i++) {
          const w = Math.max(1, Math.round((2.4 - (i / len) * 2) * u))
          const col = i < len * 0.3 ? FIRE[0] : i < len * 0.62 ? FIRE[1] : FIRE[2]
          box(Math.round(fx) - (w >> 1), Math.round(fy + i * u), Math.round(fx) - (w >> 1) + w, Math.round(fy + (i + 1) * u) + 1, col, V)
        }
      }
      painter.begin(px, py, pilotSeated.reach * gs)
      painter.add(seatModel, pose, px, py, 0, lightIn)
      painter.add(pilotSeated, pose, px, py, 0, lightIn)
      painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / prM)
      return
    }
    if (ej === EJ_CHUTE) {
      const u = Math.max(1, prM * sc * CHUTE)
      const sw = pilot.swing
      const body = px - Math.sin(sw) * 2.4 * u // he swings one way, the canopy leans the other
      const tilt = sw * 0.3
      const fill = chute.open
      const up = (PILOT_RISER[2] - PILOT_PIVOT[2]) * prM * g
      const cx = px + Math.sin(sw) * 1.6 * u
      const cy = py - up - LINES * (0.55 + 0.45 * fill) * u
      // he hangs in line with the canopy
      const gs = stand(g, ejHead, 0, Math.atan2(cx - body, py - cy))
      const rw = 12.5 * (0.2 + 0.8 * (1 - (1 - fill) * (1 - fill))) * u
      // he holds a riser in each fist: the lines go to whichever is on their side
      const ax = PILOT_RISER[0]
      const ab = PILOT_PIVOT[1] - PILOT_RISER[1]
      const ah = PILOT_RISER[2] - PILOT_PIVOT[2]
      const side = pose[0] >= 0 ? 1 : -1
      for (let i = 0; i < 6; i++) {
        const lx = rw * Math.sin((i / 5 - 0.5) * Math.PI * 0.92)
        const a = (i < 3 ? -ax : ax) * side
        thread(cx + Math.cos(tilt) * lx, cy + Math.sin(tilt) * lx, body + a * pose[0] + ab * pose[3] + ah * pose[6], py + a * pose[1] + ab * pose[4] + ah * pose[7], SILK[1], V, 190)
      }
      canopy(cx, cy, u, fill, tilt, 256, V)
      painter.begin(body, py, pilotHanging.reach * gs)
      painter.add(pilotHanging, pose, body, py, 0, lightIn)
      painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / prM)
      return
    }
    // (seen from in front, where the glass is behind him, he is simply gone once it is nearly shut)
    if (!aboardDone && !(ej === EJ_SEAL && jets[0].lid < 0.3)) pilotAboard(null)
  }
  /**
   * The pilot falling into the seat, or sitting in it: whatever of him is below the cockpit's
   * sill is inside. Drawn from the jet's own drawing when its open canopy stands between him and
   * the camera (so that the glass goes over him), and after the jets otherwise.
   */
  let aboardDone = false
  function pilotAboard(mask) {
    if (!project(pilot.x, pilot.y, pilot.z)) return
    aboardDone = true
    const sc = jetSize()
    const g = sc * PILOT_SIZE
    const px = prX
    const py = prY
    const V = prV - 2
    seatOf(jets[0])
    const over = Math.hypot(pilot.x - seat.x, pilot.y - seat.y) < 5 * sc
    const high = (pilot.z - seat.z) / g // how far he has still to fall, in his own voxels
    // (as the canopy comes down he settles: only his helmet is left above the sill)
    const tuck = ej === EJ_SEAL ? 4.5 * (1 - jets[0].lid) : 0
    const floor = ej === EJ_SEAL || over ? PILOT_SILL + 0.5 - PILOT_PIVOT[2] - high + tuck : -1e9
    const gs = stand(g, jets[0].yaw, jets[0].pitch, 0)
    // (he lets go of the risers and tucks up as he reaches it)
    const model = ej === EJ_SEAL || high < 7 ? pilotSeated : pilotHanging
    painter.begin(px, py, model.reach * gs)
    painter.add(model, pose, px, py, 0, lightIn, floor)
    painter.end(fb, zbuf, W, H, V, inkPals, outlineCol, (1.6 * gs) / prM, mask)
  }

  // ── simulation

  function respawnMpP1() {
    const ref = p2.alive ? p2.jet : p2.jet
    const ang = ((time * 1.7 + deaths * 2.1) % (Math.PI * 2))
    const dist = 540
    const nx = ref.x + Math.sin(ang) * dist
    const ny = ref.y - Math.cos(ang) * dist
    const g = groundAt(nx, ny)
    const nz = Math.max(p.altitude, g + 60)
    const yaw = Math.atan2(ref.x - nx, -(ref.y - ny))
    const fresh = applyPlayerModelToJet(makeJet(nx, ny, nz, yaw))
    fresh.vx = Math.sin(yaw) * p.speed
    fresh.vy = -Math.cos(yaw) * p.speed
    jets[0] = fresh
    mpP1Alive = true
    mpP1RespawnT = 0
    truce = 2.5
    safeT = 1.4
    hull = HULL
    hullT = 99
    boost = 0
    speedEase = 1
    energy = 1
    climbV = 0
    climbTilt = 0
    climbCmd = 0
    climbNow = 0
    diveHold = 0
    flipping = false
    lockOn = -1
    lockP2 = false
    lockT = 0
    rearm()
    follow.x = nx
    follow.y = ny
    follow.alt = nz
    cam.x = nx
    cam.y = ny
    cam.alt = nz
    camFix = 0
    camFloor = 0
    camSpin = 0
    mist = 0
    cam.yaw = -yaw * clamp(p.cameraFollow, 0, 1)
    chaseYaw = -yaw
    yawDiff = wrapAngle(chaseYaw - cam.yaw)
    updateView()
  }

  function stepP2Flares(dt) {
    const sc = jetSize()
    if (p2.flareDue > 0) {
      p2.flareGap -= dt
      let guard = 0
      while (p2.flareDue > 0 && p2.flareGap <= 0 && guard++ < FLARE_SET_N) {
        spawnP2Flare()
        p2.flareDue--
        const j = hash8((p2.flareDue * 13 + p2.flareWave * 7 + smokeHead) & 255) / 255
        p2.flareGap += FLARE_GAP * (0.7 + j * 0.6)
      }
    }
    if (p2.flareSets < FLARE_SETS) {
      p2.flareLoad -= dt
      if (p2.flareLoad <= 0) {
        p2.flareSets++
        p2.flareLoad = p2.flareSets < FLARE_SETS ? Math.max(0.5, p.flareCooldown) : 0
        sound('flareReady', 2)
      }
    }
    for (const f of p2.flares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      const drag = Math.exp(-dt * 2.4)
      f.vx *= drag
      f.vy *= drag
      f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      const ground = groundAt(f.x, f.y)
      if (f.z < ground + 1) { f.z = ground + 1; f.vz = 0; f.vx *= 0.4; f.vy *= 0.4 }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.09 + (hash8(f.seed + smokeHead) / 255) * 0.06
        const hot = f.t < FLARE_BURN
        addSmoke(
          f.x, f.y, f.z,
          (0.42 + (hot ? 0.36 : 0.16)) * sc,
          (hash8(smokeHead * 11) - 128) * 0.3, (hash8(smokeHead * 7) - 128) * 0.3,
          hot ? 0.54 : 0.28, 1.3 + (hash8(smokeHead * 5) / 255) * 0.9, 1,
        )
      }
    }
  }

  const p2ViewWidth = () => {
    const leftW = Math.max(4, Math.floor((fullW - 2) / 2))
    return fullW > 0 ? Math.max(4, fullW - 2 - leftW) : W
  }

  function withP2View(fn) {
    const sW = W
    const sCam = cam, sFollow = follow, sWChase = wChase, sWCock = wCock
    const sVC = vC, sVK = vK, sJetFade = jetFade, sCamSpin = camSpin
    const sChaseYaw = chaseYaw, sYawDiff = yawDiff, sViewTarget = viewTarget
    const sCamFix = camFix, sCamFloor = camFloor, sBoost = boost, sSpeedNow = speedNow
    const sClimbTilt = climbTilt, sRiseNow = riseNow, sShake = shake, sFlash = flash
    const sThreatT = threatT, sThreatFrom = threatFrom, sLockOn = lockOn, sLockT = lockT
    const sHeadX = headX, sHeadY = headY, sCockpit = cockpit, sCockpitDue = cockpitDue
    const sVQ = vQ, sVTan = vTan, sVLean = vLean, sVS = vS
    const sVCx = vCx, sVCy = vCy, sVSteerY = vSteerY, sVRoll = vRoll
    const sVYaw = vYaw, sVCos = vCos, sVSin = vSin, sVIn = vIn, sMist = mist
    const sEj = ej, sCine = cine, sWide = wide, sNear = near, sCentred = centred
    const sRig = rig, sHanded = handed, sCamOwner = camOwnerJet
    if (isSplit() && fullW > 0) W = p2ViewWidth()
    cam = p2.cam; follow = p2.follow; wChase = p2.wChase; wCock = p2.wCock
    vC = p2.vC; vK = p2.vK; jetFade = p2.jetFade; camSpin = p2.camSpin
    chaseYaw = p2.chaseYaw; yawDiff = p2.yawDiff; viewTarget = p2.viewTarget
    camFix = p2.camFix; camFloor = p2.camFloor; boost = p2.boost; speedNow = p2.speedNow
    climbTilt = p2.climbTilt; riseNow = p2.riseNow; shake = p2.shake; flash = p2.flash
    threatT = p2.threatT; threatFrom = p2.threatFrom; lockOn = p2.lockOn; lockT = p2.lockT
    headX = p2.headX; headY = p2.headY; cockpit = p2.cockpit; cockpitDue = p2.cockpitDue
    vQ = p2.vQ; vTan = p2.vTan; vLean = p2.vLean; vS = p2.vS
    vCx = p2.vCx; vCy = p2.vCy; vSteerY = p2.vSteerY; vRoll = p2.vRoll
    vYaw = p2.vYaw; vCos = p2.vCos; vSin = p2.vSin; vIn = p2.vIn; mist = p2.mist
    ej = EJ_FLY; cine = 0; wide = 0; near = 0; centred = 0; rig = 0; handed = 0
    camOwnerJet = p2.jet
    try {
      return fn()
    } finally {
      p2.vC = vC; p2.vK = vK; p2.jetFade = jetFade; p2.camSpin = camSpin
      p2.chaseYaw = chaseYaw; p2.yawDiff = yawDiff; p2.camFix = camFix; p2.camFloor = camFloor
      p2.cockpit = cockpit; p2.cockpitDue = cockpitDue
      p2.vQ = vQ; p2.vTan = vTan; p2.vLean = vLean; p2.vS = vS
      p2.vCx = vCx; p2.vCy = vCy; p2.vSteerY = vSteerY; p2.vRoll = vRoll
      p2.vYaw = vYaw; p2.vCos = vCos; p2.vSin = vSin; p2.vIn = vIn; p2.mist = mist
      W = sW
      cam = sCam; follow = sFollow; wChase = sWChase; wCock = sWCock
      vC = sVC; vK = sVK; jetFade = sJetFade; camSpin = sCamSpin
      chaseYaw = sChaseYaw; yawDiff = sYawDiff; viewTarget = sViewTarget
      camFix = sCamFix; camFloor = sCamFloor; boost = sBoost; speedNow = sSpeedNow
      climbTilt = sClimbTilt; riseNow = sRiseNow; shake = sShake; flash = sFlash
      threatT = sThreatT; threatFrom = sThreatFrom; lockOn = sLockOn; lockT = sLockT
      headX = sHeadX; headY = sHeadY; cockpit = sCockpit; cockpitDue = sCockpitDue
      vQ = sVQ; vTan = sVTan; vLean = sVLean; vS = sVS
      vCx = sVCx; vCy = sVCy; vSteerY = sVSteerY; vRoll = sVRoll
      vYaw = sVYaw; vCos = sVCos; vSin = sVSin; vIn = sVIn; mist = sMist
      ej = sEj; cine = sCine; wide = sWide; near = sNear; centred = sCentred
      rig = sRig; handed = sHanded; camOwnerJet = sCamOwner
    }
  }

  function stepP2(dt, real) {
    if (!isMp()) return
    if (p2.counterT > 0) p2.counterT -= real
    if (p2.volley > 0) {
      p2.volleyDue -= real
      if (p2.volleyDue <= 0) {
        launchMissile(p2.volleyAt, VOLLEY - p2.volley, 2, p2.volleyP1 ? 0 : -1)
        p2.volley--
        p2.volleyDue = VOLLEY_GAP
      }
    }
    if (onlineMode === 'none' && !p2.cockpit && W > 0) {
      p2.cockpitDue -= dt
      if (p2.cockpitDue <= 0) {
        withP2View(() => { cockpitArt() })
      }
    }
    p2.warn = false
    if (!p2.alive) {
      p2.firing = false
      if (mpWinner === 0) {
        p2.respawnT -= dt
        if (p2.respawnT <= 0) {
          const ref = jets[0]
          const ang = ((time * 2.3 + p2.deaths * 1.9 + 1.2) % (Math.PI * 2))
          const dist = 540
          const nx = ref.x + Math.sin(ang) * dist
          const ny = ref.y - Math.cos(ang) * dist
          const g = groundAt(nx, ny)
          const nz = Math.max(p.altitude, g + 60)
          const yaw = Math.atan2(ref.x - nx, -(ref.y - ny))
          const fresh = makeJet(nx, ny, nz, yaw)
          fresh.p2 = true
          fresh.vx = Math.sin(yaw) * p.speed
          fresh.vy = -Math.cos(yaw) * p.speed
          p2.jet = fresh
          p2.alive = true
          p2.respawnT = 0
          p2.truce = 2.5
          p2.safeT = 1.4
          p2.hull = HULL
          p2.hullT = 99
          p2.boost = 0
          p2.speedEase = 1
          p2.energy = 1
          p2.climbV = 0
          p2.climbTilt = 0
          p2.climbCmd = 0
          p2.climbNow = 0
          p2.diveHold = 0
          p2.flipping = false
          p2.lockOn = -1
          p2.lockP1 = false
          p2.lockT = 0
          rearmP2()
          p2.follow.x = nx
          p2.follow.y = ny
          p2.follow.alt = nz
          p2.cam.x = nx
          p2.cam.y = ny
          p2.cam.alt = nz
          p2.camFix = 0
          p2.camFloor = 0
          p2.camSpin = 0
          p2.mist = 0
          p2.cam.yaw = -yaw * clamp(p.cameraFollow, 0, 1)
          p2.chaseYaw = -yaw
          p2.yawDiff = wrapAngle(p2.chaseYaw - p2.cam.yaw)
          withP2View(() => { updateView() })
        }
      }
    } else {
      const introDone = introT > 1.9
      const j = p2.jet
      const pushing = introDone && p2.boostKey
      const boostGoal = pushing ? 1 : introDone ? p2.padThrust : 0
      p2.boost += (boostGoal - p2.boost) * (1 - Math.exp(-dt * (boostGoal > p2.boost ? 5 : 2.4)))
      if (p2.boost < 0.0005 && boostGoal === 0) p2.boost = 0
      p2.speedEase += (1 - p2.speedEase) * (1 - Math.exp(-dt * 1.5))
      if (p2.safeT > 0) p2.safeT -= dt
      if (p2.truce > 0) p2.truce -= dt
      p2.hullT += dt
      const slope = Math.sin(p2.climbNow)
      const bleed = p2.flipping ? 0.42 : 0
      p2.energy += (1 - 0.2 * slope * (slope > 0 ? 1 - p2.boost : 1) - bleed - p2.energy) * (1 - Math.exp(-dt * (p2.flipping ? 2.6 : 1.1)))
      const speed = p.speed * (1 + (clamp(p.boost, 1, 4) - 1) * p2.boost) * p2.speedEase * p2.energy
      p2.speedNow = speed
      const maxRate = Math.max(0.1, p.agility)
      const clearance = clamp(p.clearance, 2, 60)
      const floorNow = groundAhead(j, speed) + clearance
      if (p2.floorS === 0) p2.floorS = floorNow
      p2.floorS += (floorNow - p2.floorS) * (1 - Math.exp(-dt * (floorNow > p2.floorS ? 9 : 3)))
      const altLo = p2.floorS
      const altHi = Math.max(altLo, p.altitude, clamp(p.ceiling, 20, 6000))
      const climbMax = speed
      const crashOn = p.crash && p2.safeT <= 0
      const stick = p.p2InvertY ? -1 : 1
      let commit = false
      let ask = 0
      let want = 0
      let flown = false
      if (introDone) {
        if (p2.keyTurn !== 0 || p2.keyClimb !== 0) {
          want = p2.keyTurn * maxRate
          ask = p2.keyClimb * stick * (p2.keyClimb * stick > 0 ? STEEP : DIVE)
          flown = true
          if (crashOn && p2.boost <= 0.3 && p2.keyClimb * stick < -0.8 && j.z <= altLo + 3) p2.diveHold += dt
          else p2.diveHold = 0
          commit = p2.diveHold > 0.4
        } else {
          p2.diveHold = 0
        }
      }
      j.yawRate += (want - j.yawRate) * (1 - Math.exp(-dt * 2.6))
      j.yaw += j.yawRate * dt
      const bankMax = (p.bank * Math.PI) / 180
      const rollTarget = clamp(j.yawRate / maxRate, -1, 1) * bankMax
      j.roll += (rollTarget - j.roll) * (1 - Math.exp(-dt * 5))
      const trick = j.loop >= 0 && j.loopDelay <= 0
      const turnRate = ((Math.PI * 2) / LOOP_T) * (1 + 0.15 * p2.boost)
      const pushRate = turnRate * 0.85
      const hardBack = ask >= STEEP * 0.97 && !commit
      const hardFwd = ask <= -DIVE * 0.97 && !commit
      const thrusting = p2.boost > 0.3 && (pushing || p2.padThrust > 0.3)
      if (!flown) ask = clamp((p.altitude - j.z) * 0.012, -0.3, 0.35)
      if (trick) {
        p2.flipping = false
        p2.climbCmd = 0
      } else if (p2.flipping) {
        const held = p2.flipDir > 0 ? hardBack : hardFwd
        const on = held || Math.abs(p2.climbCmd) > Math.PI / 2
        p2.climbCmd += p2.flipDir * (on ? 1 : -1) * (p2.flipDir > 0 ? turnRate : pushRate) * dt
        if (Math.abs(p2.climbCmd) >= Math.PI * 2) {
          p2.climbCmd -= p2.flipDir * Math.PI * 2
          j.pitch -= p2.flipDir * Math.PI * 2
          if (!held || !thrusting) p2.flipping = false
        } else if (!on && Math.abs(p2.climbCmd) <= (p2.flipDir > 0 ? STEEP : DIVE)) p2.flipping = false
      } else if (thrusting && hardBack) {
        p2.climbCmd += turnRate * dt
        if (p2.climbCmd >= STEEP) { p2.flipping = true; p2.flipDir = 1 }
      } else if (thrusting && hardFwd) {
        p2.climbCmd -= pushRate * dt
        if (p2.climbCmd <= -DIVE) { p2.flipping = true; p2.flipDir = -1 }
      } else {
        p2.climbCmd += clamp(((commit ? -0.9 : ask) - p2.climbCmd) * (1 - Math.exp(-dt * 8)), -pushRate * dt, turnRate * dt)
      }
      const inLoop = trick || p2.flipping
      const round = trick ? loopOf(j) : p2.climbCmd
      const zWas = j.z
      let dz = speed * Math.sin(round) * dt
      if (!inLoop && !commit) {
        if (dz < 0) dz *= clamp((j.z - altLo) / 14, 0, 1)
        else dz *= clamp((altHi - j.z) / 14, 0, 1)
      }
      const along = inLoop ? Math.cos(round) : Math.sqrt(Math.max(0.03, 1 - clamp(dz / Math.max(speed * dt, 1e-6), -1, 1) ** 2))
      j.vx = Math.sin(j.yaw) * speed * along
      j.vy = -Math.cos(j.yaw) * speed * along
      j.x += j.vx * dt
      j.y += j.vy * dt
      const hard = groundAt(j.x, j.y) + clearance * 0.7
      j.z += dz + (inLoop ? 0 : Math.cos(time * 0.9 + 1.4) * 1.35 * dt)
      let struck = false
      if (inLoop) {
        const ground = Math.max(groundAt(j.x, j.y), groundAt(j.x + j.vx * 0.12, j.y + j.vy * 0.12))
        if (crashOn) struck = dz < 0 && j.z - ground < Math.max(3.4, (-dz / Math.max(dt, 1e-4)) * 0.1)
        else if (j.z < hard) j.z = hard
        commit = false
      } else if (!commit) {
        if (j.z < altLo) j.z += Math.min(climbMax * dt, (altLo - j.z) * (1 - Math.exp(-dt * 4)))
        if (j.z < hard) j.z += (hard - j.z) * (1 - Math.exp(-dt * 22))
      }
      dz = j.z - zWas
      p2.riseNow = dz / Math.max(dt, 1e-4)
      p2.warn = commit || p2.diveHold > 0.05 || (inLoop && crashOn && p2.riseNow < -6 && (j.z - hard) / -p2.riseNow < 1.1)
      p2.climbV += (p2.riseNow - p2.climbV) * (1 - Math.exp(-dt * 6))
      const climbing = Math.sign(p2.climbV) * Math.max(0, Math.abs(p2.climbV) - 3)
      p2.climbTilt = clamp((climbing / Math.max(20, speed)) * 1.25, -0.5, 0.5)
      const rising = Math.sign(p2.riseNow) * Math.max(0, Math.abs(p2.riseNow) - 2)
      p2.climbNow = inLoop ? 0 : Math.asin(clamp(rising / Math.max(20, speed), -0.995, 0.995))
      if (inLoop) j.pitch += (round - j.pitch) * (1 - Math.exp(-dt * 14))
      else {
        if (j.pitch > Math.PI) j.pitch -= Math.PI * 2
        else if (j.pitch < -Math.PI) j.pitch += Math.PI * 2
        const pitchTarget = Math.abs(j.yawRate / maxRate) * 0.1 + p2.climbNow
        j.pitch += (pitchTarget - j.pitch) * (1 - Math.exp(-dt * 14))
      }
      const hxGoal = clamp(j.yawRate / maxRate, -1, 1) * 6.4 + Math.sin(time * 0.53) * 0.3
      const hyGoal = clamp(p2.climbTilt / 0.5, -1, 1) * 3.4 + p2.boost * 1.6 + Math.sin(time * 0.71 + 1) * 0.25
      p2.headVX += ((hxGoal - p2.headX) * 64 - p2.headVX * 11) * dt
      p2.headVY += ((hyGoal - p2.headY) * 64 - p2.headVY * 11) * dt
      p2.headX = clamp(p2.headX + p2.headVX * dt, -8, 8)
      p2.headY = clamp(p2.headY + p2.headVY * dt, -5, 5)
      if (commit) {
        const under = Math.max(
          groundAt(j.x, j.y),
          groundAt(j.x + j.vx * 0.2, j.y + j.vy * 0.2),
          groundAt(j.x + j.vx * 0.4, j.y + j.vy * 0.4),
        )
        const gap = j.z - under
        if (gap < 3.4 || gap < Math.max(8, -p2.climbV) * 0.4) lostP2Jet(1)
      } else if (struck) lostP2Jet(1)

      if (p2.alive) {
        const gNow = clamp(Math.abs(j.yawRate) / maxRate + (j.stunt >= 0 || j.loop >= 0 ? 0.7 : 0) + p2.boost * 0.9 + Math.abs(p2.climbTilt), 0, 1)
        j.g += (gNow - j.g) * (1 - Math.exp(-dt * 2.5))
        if (j.stunt >= 0) {
          if (j.stuntDelay > 0) j.stuntDelay -= dt
          else {
            j.stunt += dt / 0.85
            if (j.stunt >= 1) j.stunt = -1
          }
        }
        if (j.loop >= 0) {
          if (j.loopDelay > 0) j.loopDelay -= dt
          else {
            j.loop += dt / LOOP_T
            if (j.loop >= 1) j.loop = -1
          }
        }
        const ddx = j.x - j.lastTrailX
        const ddy = j.y - j.lastTrailY
        if (ddx * ddx + ddy * ddy > 6.25) {
          j.lastTrailX = j.x
          j.lastTrailY = j.y
          const ax = axes(j)
          const sc = jetSize()
          for (let w = 0; w < 2; w++) {
            const a = (w === 0 ? -WINGTIP_A : WINGTIP_A) * sc
            const b = (PIV_K - WINGTIP_K) * sc
            const hy = (WINGTIP_Y - PIV_Y) * sc
            const o = j.trailHead * 4
            j.trail[w][o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
            j.trail[w][o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
            j.trail[w][o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
            j.trail[w][o + 3] = time
          }
          j.trailHead = (j.trailHead + 1) % TRAIL_N
          if (j.trailLen < TRAIL_N) j.trailLen++
        }
        // P2 hull regen & damage smoke
        if (p2.hullT > 6 && p2.hull < HULL) p2.hull = Math.min(HULL, p2.hull + dt / 3)
        if (p2.hull <= HULL / 2) {
          p2.hurtDue -= dt
          if (p2.hurtDue <= 0) {
            p2.hurtDue = 0.045
            const sc = jetSize()
            addSmoke(j.x + (hash8(smokeHead * 7) - 128) * 0.02 * sc, j.y + (hash8(smokeHead * 11) - 128) * 0.02 * sc, j.z, (1.8 + (hash8(smokeHead * 3) / 255)) * sc, -j.vx * 0.25, -j.vy * 0.25, 0.72, 1.3, 2)
          }
        }
        // P2 weapons & cannon
        if (p2.missileWait > 0) p2.missileWait -= dt
        if (p2.muzzleL > 0) p2.muzzleL = Math.max(0, p2.muzzleL - dt * 14)
        if (p2.muzzleR > 0) p2.muzzleR = Math.max(0, p2.muzzleR - dt * 14)
        if (p2.gunLoad > 0) {
          p2.gunLoad -= dt
          if (p2.gunLoad <= 0) { p2.gunLoad = 0; p2.roundsLeft = roundsMax(); sound('reload', 2) }
        }
        if (p2.missileLoad > 0) {
          p2.missileLoad -= dt
          if (p2.missileLoad <= 0) { p2.missileLoad = 0; p2.missilesLeft = missilesMax(); sound('reload', 2) }
        }
        if (p2Shooting()) {
          const sc = jetSize()
          p2.gunDue -= dt
          while (p2.gunDue <= 0 && p2.gunLoad <= 0) {
            p2.gunDue += 1 / SHOT_RATE
            mountAt(p2.gunSide * GUN_A, GUN_B, GUN_H, j)
            const o = shotHead * SHOT_F
            const n = shotHead * 7 + ((time * 60) | 0)
            const toe = (-p2.gunSide * GUN_A * sc * SHOT_SPEED) / GUN_MEET
            shots[o] = mount.x
            shots[o + 1] = mount.y
            shots[o + 2] = mount.z
            shots[o + 3] = mount.fx * SHOT_SPEED + mount.rx * toe + j.vx + (hash8(n * 13) - 128) * 0.05
            shots[o + 4] = mount.fy * SHOT_SPEED + mount.ry * toe + j.vy + (hash8(n * 29) - 128) * 0.05
            shots[o + 5] = mount.fz * SHOT_SPEED + mount.rz * toe + p2.riseNow + (hash8(n * 43) - 128) * 0.05
            shots[o + 6] = time
            shots[o + 7] = 2
            shotHead = (shotHead + 1) % SHOT_N
            if (roundsMax() > 0 && --p2.roundsLeft <= 0) {
              p2.roundsLeft = 0
              p2.gunLoad = reloadTime()
              if (p2.gunLoad <= 0) p2.roundsLeft = roundsMax()
              else sound('empty', 2)
            }
            const c = caseHead * CASE_F
            const out = p2.gunSide * (22 + (hash8(n * 17) / 255) * 30)
            cases[c] = mount.x - mount.fx * 2 * sc
            cases[c + 1] = mount.y - mount.fy * 2 * sc
            cases[c + 2] = mount.z - 0.5 * sc
            cases[c + 3] = j.vx * 0.86 + mount.rx * out
            cases[c + 4] = j.vy * 0.86 + mount.ry * out
            cases[c + 5] = p2.riseNow * 0.8 + 10 - (hash8(n * 31) / 255) * 26
            cases[c + 6] = time
            caseHead = (caseHead + 1) % CASE_N
            if (p2.gunSide > 0) p2.muzzleR = 1
            else p2.muzzleL = 1
            p2.gunSide = -p2.gunSide
          }
        } else p2.gunDue = 0
        // P2 target lock (onto P1, AI helicopter, or foes)
        if (!p2Armed()) { p2.lockOn = -1; p2.lockP1 = false; p2.lockHeli = false; p2.lockT = 0 } else {
          let bestType = 'none'
          let bestIdx = -1
          let bestC = Math.cos(0.4)
          if (mpP1Alive && !jets[0].away) {
            const cp1 = inSightsJet(j, jets[0], LOCK_RANGE)
            if (cp1 > bestC) { bestC = cp1; bestType = 'p1' }
          }
          if (heli.active && heli.state !== 'down' && heli.state !== 'dead') {
            const ch = inSightsJet(j, heli, LOCK_RANGE)
            if (ch > bestC) { bestC = ch; bestType = 'heli' }
          }
          for (let i = 0; i < foes.length; i++) {
            const c = inSights(i, LOCK_RANGE, j)
            if (c > bestC) { bestC = c; bestType = 'foe'; bestIdx = i }
          }
          const lockedAlready = p2.lockT >= LOCK_TIME && (p2.lockP1 || p2.lockHeli || p2.lockOn >= 0)
          if (lockedAlready) {
            const keepC = p2.lockP1
              ? (mpP1Alive ? inSightsJet(j, jets[0], LOCK_RANGE * 1.25) : -2)
              : p2.lockHeli
                ? (heli.active && heli.state !== 'down' && heli.state !== 'dead' ? inSightsJet(j, heli, LOCK_RANGE * 1.25) : -2)
                : inSights(p2.lockOn, LOCK_RANGE * 1.25, j)
            if (keepC < Math.cos(0.9)) { p2.lockOn = -1; p2.lockP1 = false; p2.lockHeli = false; p2.lockT = 0 }
          } else {
            const sameTarget =
              (bestType === 'p1' && p2.lockP1) ||
              (bestType === 'heli' && p2.lockHeli) ||
              (bestType === 'foe' && !p2.lockP1 && !p2.lockHeli && bestIdx === p2.lockOn)
            if (!sameTarget) {
              p2.lockP1 = bestType === 'p1'
              p2.lockHeli = bestType === 'heli'
              p2.lockOn = bestType === 'foe' ? bestIdx : -1
              p2.lockT = 0
            } else if (bestType !== 'none') {
              p2.lockT += dt
            }
          }
        }
      }
    }
    stepP2Flares(dt)

    // P2 camera weights & tracking
    const p2CockOut = !p2.alive && p2.viewTarget === 2
    const goC = p2CockOut || p2.viewTarget === 1 ? 1 : 0
    const goK = !p2CockOut && p2.viewTarget === 2 ? 1 : 0
    const ease = 1 - Math.exp((-dt * 7.6) / clamp(p.transition, 0.2, 8))
    let settled = true
    for (let i = 0; i < 3; i++) {
      p2.wChase[i] += ((i === 0 ? goC : p2.wChase[i - 1]) - p2.wChase[i]) * ease
      p2.wCock[i] += ((i === 0 ? goK : p2.wCock[i - 1]) - p2.wCock[i]) * ease
      if (Math.abs(p2.wChase[i] - goC) > 0.0004 || Math.abs(p2.wCock[i] - goK) > 0.0004) settled = false
    }
    if (settled) { p2.wChase.fill(goC); p2.wCock.fill(goK) }
    p2.vC = p2.wChase[2]
    p2.vK = p2.wCock[2]
    const cl = p2.alive ? p2.jet : p2.wreck || p2.jet
    const look = (22 + 16 * p2.boost) * (1 - p2.vC - p2.vK)
    const tx = cl.x + Math.sin(cl.yaw) * look
    const ty = cl.y - Math.cos(cl.yaw) * look
    const kc = 1 - Math.exp(-dt * 3.5)
    p2.follow.x += cl.vx * dt + (tx - (p2.follow.x + cl.vx * dt)) * kc
    p2.follow.y += cl.vy * dt + (ty - (p2.follow.y + cl.vy * dt)) * kc
    p2.cam.yaw += (-cl.yaw * clamp(p.cameraFollow, 0, 1) - p2.cam.yaw) * (1 - Math.exp(-dt * 1.6))
    if (p2.alive) p2.follow.alt += p2.riseNow * dt * (0.6 + 0.37 * clamp((Math.abs(p2.riseNow) / Math.max(20, p2.speedNow)) * 1.5, 0, 1))
    p2.follow.alt += (cl.z - p2.follow.alt) * (1 - Math.exp(-dt * 3))
    withP2View(() => {
      let fix = 0
      camFloor = 0
      if (vC > 0.3 && vQ > 1e-4) {
        const back = 1 / vQ
        const gx = cam.x + vSin * back
        const gy = cam.y + vCos * back
        let top = 0
        for (let iy = -1; iy <= 1; iy++) for (let ix = -1; ix <= 1; ix++) top = Math.max(top, groundAt(gx + ix * 9, gy + iy * 9))
        camFloor = top + 5
        const nominal = follow.alt + vLean * back
        let want = Math.max(nominal, camFloor)
        const cAlt = cloudAltNow()
        const zTopC = cAlt + CK
        if (want > cAlt - 3 && want < zTopC + 3) want = cl.z < cAlt - 8 ? Math.max(camFloor, cAlt - 3) : zTopC + 3
        fix = want - nominal
      }
      camFix += (fix - camFix) * (1 - Math.exp(-dt * 7))
      chaseYaw += (-cl.yaw - chaseYaw) * (1 - Math.exp(-dt * 3.4))
      const raw = chaseYaw - cam.yaw
      if (vC === 0 && vK === 0) yawDiff = wrapAngle(raw)
      else yawDiff += wrapAngle(raw - yawDiff)
      updateView()
    })
  }

  function step(dtRaw) {
    // the clock, and the time things happen in: the same, but for the moment after a missile is thrown off
    const real = clamp(dtRaw, 0, 0.05)
    if (slowT > 0) slowT -= real
    const slowGoal = slowT > 0.32 ? 1 : 0 // (it eases back to speed over the last third of a second)
    slowAmt += (slowGoal - slowAmt) * (1 - Math.exp(-real * (slowGoal ? 30 : 8)))
    if (slowAmt < 0.003 && slowT <= 0) slowAmt = 0
    const dt = real * (1 - (1 - SLOW_RATE) * slowAmt)
    if (counterT > 0) counterT -= real
    if (volley > 0) {
      volleyDue -= real
      if (volleyDue <= 0) {
        launchMissile(volleyAt, VOLLEY - volley, 0, mpP1VolleyP2 ? 1 : -1)
        volley--
        volleyDue = VOLLEY_GAP
      }
    }
    time += dt
    if (starWars && starWarsOutcome === 'active' && ej === EJ_FLY && !jets[0].away && onlineMode !== 'server') {
      starWarsTime += real
    }
    if (onlineMode === 'server') {
      stepServerView(dt, real)
      return
    }
    if (soloPreLaunch && !eagleShield && !starWars && !isMp() && !drill) {
      introT = Math.min(introT + dt, 0.5)
    } else {
      introT += dt
    }
    pointerIdle += dt
    if (holding) holdT += dt
    if (worldDirty > 0) {
      worldDirty -= dt
      if (worldDirty <= 0) {
        buildWorld()
        syncGodzilla(true)
        syncKingKong(true)
        if (reseat) {
          const dx = spawnX - jets[0].x
          const dy = spawnY - jets[0].y
          for (const j of jets) { j.x += dx; j.y += dy; j.trailLen = 0; j.lastTrailX = j.x; j.lastTrailY = j.y }
          for (const f of foes) { f.j.x += dx; f.j.y += dy }
          follow.x += dx
          follow.y += dy
          reseat = false
        }
      }
    }
    if (!cockpit && W > 0) {
      cockpitDue -= dt
      if (cockpitDue <= 0) cockpitArt()
    }
    const introDone = introT > 1.9
    burn += ((introDone ? 1 : 0) - burn) * (1 - Math.exp(-dt * 5))

    // holding down opens the thrusters: longer flames, more speed
    const pushing = introDone && ((holding && holdT >= HOLD) || boostKey)
    // (flying off with the pilot, the thrusters swell and die away again by themselves)
    if (kick > 0) kick = Math.max(0, kick - dt / 1.8)
    const surge = 0.6 * Math.sin(Math.PI * kick) ** 2
    const boostGoal = Math.max(pushing ? 1 : introDone ? padThrust : 0, surge)
    boost += (boostGoal - boost) * (1 - Math.exp(-dt * (boostGoal > boost ? 5 : 2.4)))
    if (boost < 0.0005 && boostGoal === 0) boost = 0
    speedEase += (1 - speedEase) * (1 - Math.exp(-dt * 1.5))
    if (safeT > 0) safeT -= dt
    // (a dive lends it a little speed; a steep climb costs it some, unless the thrusters are open)
    const slope = ej === EJ_FLY ? Math.sin(climbNow) : 0
    // (and a hard turn right round costs it a good deal: the thrusters are spent on the turning)
    const bleed = flipping ? 0.42 : 0
    energy += (1 - 0.2 * slope * (slope > 0 ? 1 - boost : 1) - bleed - energy) * (1 - Math.exp(-dt * (flipping ? 2.6 : 1.1)))
    const boostMult = clamp(p.boost, 1, 5)
    const speed = p.speed * (1 + (boostMult - 1) * boost) * speedEase * energy
    speedNow = speed
    spreadNow += (p.spread - spreadNow) * (1 - Math.exp(-dt * 11))

    const lead = jets[0]
    const maxRate = Math.max(0.1, p.agility)
    // how low and how high it may fly: it skims whatever ground lies ahead, with a little
    // room to spare, so it can get close but never hit anything; the ceiling is a setting
    const clearance = clamp(p.clearance, 2, 60)
    const floorNow = groundAhead(lead, speed) + clearance
    if (floorS === 0) floorS = floorNow
    floorS += (floorNow - floorS) * (1 - Math.exp(-dt * (floorNow > floorS ? 9 : 3)))
    const altLo = floorS
    const altHi = Math.max(altLo, p.altitude, clamp(p.ceiling, 20, 6000))
    const climbMax = speed // (it can climb all but straight up)
    const chase = vC + vK > 0.5 // flying from behind or from the seat

    warn = false
    riseNow = 0
    if (isMp() && !mpP1Alive) {
      if (mpWinner === 0) {
        mpP1RespawnT -= dt
        if (mpP1RespawnT <= 0) respawnMpP1()
      }
    } else if (starWars && starWarsOutcome === 'lost') {
      // Wait for restart on Mission Failed
    } else if (ej !== EJ_FLY) stepEject(dt)
    else {
    // where to turn and, from behind, how high to fly
    const crashOn = p.crash && safeT <= 0
    let commit = false // true while a dive is being pushed past the safe height: it will crash
    let ask = 0 // the climb angle the stick is asking for, rad
    let want = 0
    let flown = false // true while the player is choosing the height
    const stick = p.invertY ? -1 : 1 // like a flight stick, down climbs and up dives
    const steering = p.followPointer && pointerOn && pointerIdle < 5
    if (!introDone) {
      want = 0
    } else if (keyMode) {
      want = keyTurn * maxRate
      ask = keyClimb * stick * (keyClimb * stick > 0 ? STEEP : DIVE)
      flown = true
      // held hard down against the safe height for a moment, the dive is meant: let it through
      // (not with the thrusters open: that is the way into a loop forward, not into the ground)
      if (crashOn && boost <= 0.3 && keyClimb * stick < -0.8 && lead.z <= altLo + 3) diveHold += dt
      else diveHold = 0
      commit = diveHold > 0.4
    } else if (steering && (chase || project(lead.x, lead.y, lead.z))) {
      const vx = pointerX - prX
      const vy = pointerY - prY
      if (chase) {
        // from behind: point left or right of the jet to turn, above or below it to climb or dive
        const t = clamp((pointerX - vCx) / (W * 0.26), -1, 1)
        if (Math.abs(t) > 0.06) want = t * maxRate
        const raw = pointerY < vSteerY ? (vSteerY - pointerY) / Math.max(1, vSteerY) : -(pointerY - vSteerY) / Math.max(1, H - vSteerY)
        const up = stick * Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.08) / 0.92
        // (the last of the way down is past the safe height: pointing there is a dive into the ground)
        if (crashOn && up < -0.84 && boost <= 0.3) {
          commit = true
          ask = -0.9
        } else {
          // the farther from the middle, the steeper: gentle near it, all but straight up at the top
          const a = up >= 0 ? Math.min(1, up / 0.86) : up / (crashOn ? 0.84 : 1) // (the top of the frame is the stick hard back)
          ask = Math.sign(a) * Math.pow(Math.abs(a), 1.25) * (a > 0 ? STEEP : DIVE)
        }
        flown = true
      } else {
        flown = true // overhead: keep the height it was flown to
        if (vx * vx + vy * vy > 18 * 18) {
        const fx = vx * vCos + vy * vSin
        const fy = -vx * vSin + vy * vCos
          const err = wrapAngle(Math.atan2(fx, -fy) - lead.yaw)
          want = clamp(err * 2.6, -maxRate, maxRate)
        }
      }
    } else {
      want = maxRate * (0.62 * Math.sin(time * 0.31 + 1.3) + 0.38 * Math.sin(time * 0.73 + 0.4) + 0.22 * Math.sin(time * 0.17))
      want = clamp(want, -maxRate, maxRate)
      if (p.stunts && !drill) {
        autoStunt -= dt
        if (autoStunt <= 0) {
          // (a roll, or now and then a loop)
          startRoll(false)
          autoStunt = 9 + (hash8((time * 10) | 0) / 255) * 7
        }
      }
    }
    lead.yawRate += (want - lead.yawRate) * (1 - Math.exp(-dt * 2.6))
    lead.yaw += lead.yawRate * dt
    const bankMax = (p.bank * Math.PI) / 180
    const rollTarget = clamp(lead.yawRate / maxRate, -1, 1) * bankMax
    lead.roll += (rollTarget - lead.roll) * (1 - Math.exp(-dt * 5))
    // in a loop it goes where its nose points, all the way round; otherwise it climbs at the angle
    // asked for, and what it puts into climbing it does not have for covering ground
    // The nose goes where the stick sends it, at one steady rate, and the jet goes where its nose
    // points: that is all there is to climbing, diving and looping. Back, it comes up to all but
    // straight up and holds there; forward, down into a dive and holds there. With the thrusters
    // open it does not stop at either: it carries on round at the same rate, over the top or
    // under, for as long as the stick is held. Let go before it is past the vertical and it eases
    // back; after, and it finishes the loop itself.
    const trick = lead.loop >= 0 && lead.loopDelay <= 0
    const turnRate = ((Math.PI * 2) / LOOP_T) * (1 + 0.15 * boost)
    const pushRate = turnRate * 0.85 // (a pilot can pull a little harder than he can push)
    const hardBack = ask >= STEEP * 0.97 && !commit
    const hardFwd = ask <= -DIVE * 0.97 && !commit
    // (the thrusters, opened by the pilot: not the push the jet gives itself as it flies off after a rescue)
    const thrusting = boost > 0.3 && (pushing || padThrust > 0.3)
    // (left to itself, it makes its own way back to its cruising height)
    if (!flown) {
      ask = clamp((p.altitude - lead.z) * 0.02, -0.38, 0.38)
    }
    if (trick) {
      flipping = false
      climbCmd = 0 // (a loop flown for him ends level, wherever it began)
    } else if (flipping) {
      const held = flipDir > 0 ? hardBack : hardFwd
      const on = held || Math.abs(climbCmd) > Math.PI / 2
      climbCmd += flipDir * (on ? 1 : -1) * (flipDir > 0 ? turnRate : pushRate) * dt
      if (Math.abs(climbCmd) >= Math.PI * 2) {
        // right round: a whole turn is no turn
        if (flipDir > 0) did.back++
        else did.fwd++
        climbCmd -= flipDir * Math.PI * 2
        lead.pitch -= flipDir * Math.PI * 2
        if (!held || !thrusting) flipping = false
      } else if (!on && Math.abs(climbCmd) <= (flipDir > 0 ? STEEP : DIVE)) flipping = false
    } else if (thrusting && hardBack) {
      climbCmd += turnRate * dt
      if (climbCmd >= STEEP) { flipping = true; flipDir = 1 }
    } else if (thrusting && hardFwd) {
      climbCmd -= pushRate * dt
      if (climbCmd <= -DIVE) { flipping = true; flipDir = -1 }
    } else {
      // (it settles gently on the angle asked for; a dive that is meant goes steeper than the stick alone will)
      climbCmd += clamp(((commit ? -0.9 : ask) - climbCmd) * (1 - Math.exp(-dt * 8)), -pushRate * dt, turnRate * dt)
    }
    hands = flown
    const inLoop = trick || flipping
    const round = trick ? loopOf(lead) : climbCmd
    const zWas = lead.z
    // up or down by as much as its nose points up or down …
    let dz = speed * Math.sin(round) * dt
    if (!inLoop && !commit) {
      // … flattening out as it comes to the ground, or to its ceiling
      if (dz < 0) dz *= clamp((lead.z - altLo) / 14, 0, 1)
      else dz *= clamp((altHi - lead.z) / 14, 0, 1)
    }
    // … and along by the rest
    const along = inLoop ? Math.cos(round) : Math.sqrt(Math.max(0.03, 1 - clamp(dz / Math.max(speed * dt, 1e-6), -1, 1) ** 2))
    lead.vx = Math.sin(lead.yaw) * speed * along
    lead.vy = -Math.cos(lead.yaw) * speed * along
    lead.x += lead.vx * dt
    lead.y += lead.vy * dt
    const hard = groundAt(lead.x, lead.y) + clearance * 0.7
    lead.z += dz + (inLoop ? 0 : Math.cos(time * 0.9) * 1.35 * dt) // (level, it is never quite still)
    let struck = false
    if (inLoop) {
      // a loop is flown as it is: without the air for it under the jet, it ends in the ground.
      // (The pilot is thrown clear a moment before, as from any crash.)
      const ground = Math.max(groundAt(lead.x, lead.y), groundAt(lead.x + lead.vx * 0.12, lead.y + lead.vy * 0.12))
      if (crashOn) struck = dz < 0 && lead.z - ground < Math.max(3.4, (-dz / Math.max(dt, 1e-4)) * 0.1)
      else if (lead.z < hard) lead.z = hard // (with crashes turned off, the ground only stops it)
      commit = false
    } else if (!commit) {
      // the ground rising under it lifts it, and keeps it up off it
      if (lead.z < altLo) lead.z += Math.min(climbMax * dt, (altLo - lead.z) * (1 - Math.exp(-dt * 4)))
      if (lead.z < hard) lead.z += (hard - lead.z) * (1 - Math.exp(-dt * 22))
    }
    dz = lead.z - zWas
    riseNow = dz / Math.max(dt, 1e-4)
    // the warning: a dive that is meant, or a loop that is about to meet the ground
    warn = commit || diveHold > 0.05 || (inLoop && crashOn && riseNow < -6 && (lead.z - hard) / -riseNow < 1.1)
    climbV += (riseNow - climbV) * (1 - Math.exp(-dt * 6))
    // nose up in a climb, down in a dive (the gentle cruise bob does not count)
    const climbing = Math.sign(climbV) * Math.max(0, Math.abs(climbV) - 3)
    climbTilt = clamp((climbing / Math.max(20, speed)) * 1.25, -0.5, 0.5)
    const rising = Math.sign(riseNow) * Math.max(0, Math.abs(riseNow) - 2)
    climbNow = inLoop ? 0 : Math.asin(clamp(rising / Math.max(20, speed), -0.995, 0.995))
    if (inLoop) lead.pitch += (round - lead.pitch) * (1 - Math.exp(-dt * 14))
    else {
      // (coming out of a loop its nose is already where it should be: a whole turn is no turn)
      if (lead.pitch > Math.PI) lead.pitch -= Math.PI * 2
      else if (lead.pitch < -Math.PI) lead.pitch += Math.PI * 2
      const pitchTarget = Math.abs(lead.yawRate / maxRate) * 0.1 + climbNow
      lead.pitch += (pitchTarget - lead.pitch) * (1 - Math.exp(-dt * 14))
    }
    // the pilot's head: it leans into a turn, sinks in a climb and under thrust, lifts in a
    // dive, and is never quite still. On a soft spring, so it overshoots a little and settles.
    const hxGoal = clamp(lead.yawRate / maxRate, -1, 1) * 6.4 + Math.sin(time * 0.53) * 0.3
    const hyGoal = clamp(climbTilt / 0.5, -1, 1) * 3.4 + boost * 1.6 + Math.sin(time * 0.71 + 1) * 0.25
    headVX += ((hxGoal - headX) * 64 - headVX * 11) * dt
    headVY += ((hyGoal - headY) * 64 - headVY * 11) * dt
    headX = clamp(headX + headVX * dt, -8, 8)
    headY = clamp(headY + headVY * dt, -5, 5)
    // a dive that was meant: a moment before the jet meets the ground, the pilot is thrown clear
    if (commit) {
      const under = Math.max(
        groundAt(lead.x, lead.y),
        groundAt(lead.x + lead.vx * 0.2, lead.y + lead.vy * 0.2),
        groundAt(lead.x + lead.vx * 0.4, lead.y + lead.vy * 0.4),
      )
      const gap = lead.z - under
      if (gap < 3.4 || gap < Math.max(8, -climbV) * 0.4) {
        if (isMp() || starWars) lostJet(1)
        else startEject()
      }
    } else if (struck) {
      if (isMp() || starWars) lostJet(1)
      else startEject()
    }
    }
    stepP2(dt, real)
    stepWreckage(dt)
    stepFoes(dt)
    stepRooster(dt)
    stepNighthawk(dt)
    stepAF1(dt)
    stepHeli(dt)
    stepGodzilla(dt)
    stepKingKong(dt)
    stepWeather(dt)
    stepClouds(dt)
    stepWeapons(dt)
    stepWake(dt)
    // (it watches until the canopy is shut, then glides back to where it flies from)
    const watching = ej === EJ_ROCKET ? ejT > 0.12 : ej !== EJ_FLY
    cine += ((watching ? 1 : 0) - cine) * (1 - Math.exp(-dt * (watching ? 2.4 : 1.3)))
    if (cine < 0.001 && !watching) cine = 0
    const back = ej === EJ_ROCKET || (ej === EJ_CHUTE && ejT - ejAt < 0.5)
    wide += ((back ? 1 : 0) - wide) * (1 - Math.exp(-dt * (back ? 6 : 1.5)))
    if (wide < 0.001 && !back) wide = 0
    // once the crash is over it comes in close on him, and stays there until he is back in a jet
    const close = (ej === EJ_CHUTE && !back) || ej === EJ_DROP || ej === EJ_SEAL
    near += ((close ? 1 : 0) - near) * (1 - Math.exp(-dt * (close ? 1.7 : 1.3)))
    if (near < 0.001 && !close) near = 0
    const mid = ej === EJ_CHUTE || ej === EJ_DROP || ej === EJ_SEAL
    centred += ((mid ? 1 : 0) - centred) * (1 - Math.exp(-dt * (mid ? 1.8 : 1.1)))
    if (centred < 0.001 && !mid) centred = 0
    const canopyUp = ej === EJ_CHUTE ? chute.open * (1 - handed) : 0
    rig += (canopyUp - rig) * (1 - Math.exp(-dt * 2.2))
    if (ej === EJ_FLY) handed = 0

    // wingmen hold formation
    for (let i = 1; i < jets.length; i++) {
      const j = jets[i]
      const side = i === 1 ? -1 : 1
      const lead = pilotAt() // (they keep station on the pilot while he has no jet)
      const tx = lead.x + Math.cos(lead.yaw) * side * formX() - Math.sin(lead.yaw) * formY()
      const ty = lead.y + Math.sin(lead.yaw) * side * formX() + Math.cos(lead.yaw) * formY()
      const k = 1 - Math.exp(-dt * 3.2)
      const ox = j.x
      const oy = j.y
      j.x += lead.vx * dt + (tx - (j.x + lead.vx * dt)) * k
      j.y += lead.vy * dt + (ty - (j.y + lead.vy * dt)) * k
      j.vx = (j.x - ox) / Math.max(dt, 1e-4)
      j.vy = (j.y - oy) / Math.max(dt, 1e-4)
      j.yaw += wrapAngle(lead.yaw - j.yaw) * (1 - Math.exp(-dt * 4))
      j.roll += (lead.roll - j.roll) * (1 - Math.exp(-dt * 3.2))
      j.pitch = j.loop >= 0 ? loopOf(j) : wrapAngle(lead.pitch)
      j.z += (lead.z + Math.sin(time * 1.1 + i * 2) * 1.2 - j.z) * (1 - Math.exp(-dt * 3))
      j.z = Math.max(j.z, groundAt(j.x, j.y) + clearance * 0.7)
    }

    for (const j of jets) {
      if (j.away) continue
      const gNow = clamp(Math.abs(lead.yawRate) / maxRate + (j.stunt >= 0 || j.loop >= 0 ? 0.7 : 0) + boost * 0.9 + Math.abs(climbTilt), 0, 1)
      j.g += (gNow - j.g) * (1 - Math.exp(-dt * 2.5))
      if (j.stunt >= 0) {
        if (j.stuntDelay > 0) j.stuntDelay -= dt
        else {
          j.stunt += dt / 0.85
          if (j.stunt >= 1) j.stunt = -1
        }
      }
      if (j.loop >= 0) {
        if (j.loopDelay > 0) j.loopDelay -= dt
        else {
          j.loop += dt / LOOP_T
          if (j.loop >= 1) {
            j.loop = -1
            if (j === jets[0]) { if (j.loopDir > 0) did.back++; else did.fwd++ }
          }
        }
      }
      // wingtip trails
      const ddx = j.x - j.lastTrailX
      const ddy = j.y - j.lastTrailY
      if (ddx * ddx + ddy * ddy > 6.25) {
        j.lastTrailX = j.x
        j.lastTrailY = j.y
        const ax = axes(j)
        const isNH = !!j.nighthawk
        const isMG = !!j.megatron
        const isXW = !!j.xwing
        const isTIE = !!j.tie
        const isBW = !!j.batwing
        const isXJ = !!(j.xjet || isSr71(j))
        const wtA = isXW ? XW_WINGTIP_A : isTIE ? TIE_WINGTIP_A : isNH ? NH_WINGTIP_A : isMG ? MG_WINGTIP_A : isXJ ? XJ_WINGTIP_A : isBW ? BW_WINGTIP_A : WINGTIP_A
        const wtK = isXW ? XW_WINGTIP_K : isTIE ? TIE_WINGTIP_K : isNH ? NH_WINGTIP_K : isMG ? MG_WINGTIP_K : isXJ ? XJ_WINGTIP_K : isBW ? BW_WINGTIP_K : WINGTIP_K
        const wtY = isXW ? XW_WINGTIP_Y : isTIE ? TIE_WINGTIP_Y : isNH ? NH_WINGTIP_Y : isMG ? MG_WINGTIP_Y : isXJ ? XJ_WINGTIP_Y : isBW ? BW_WINGTIP_Y : WINGTIP_Y
        const pvK = isXW ? XW_PIV_K : isTIE ? TIE_PIV_K : isNH ? NH_PIV_K : isMG ? MG_PIV_K : isXJ ? XJ_PIV_K : isBW ? BW_PIV_K : PIV_K
        const pvY = isXW ? XW_PIV_Y : isTIE ? TIE_PIV_Y : isNH ? NH_PIV_Y : isMG ? MG_PIV_Y : isXJ ? XJ_PIV_Y : isBW ? BW_PIV_Y : PIV_Y
        for (let w = 0; w < 2; w++) {
          const sc = jetSize()
          const a = (w === 0 ? -wtA : wtA) * sc
          const b = (pvK - wtK) * sc
          const hy = (wtY - pvY) * sc
          const o = j.trailHead * 4
          j.trail[w][o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
          j.trail[w][o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
          j.trail[w][o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
          j.trail[w][o + 3] = time
        }
        j.trailHead = (j.trailHead + 1) % TRAIL_N
        if (j.trailLen < TRAIL_N) j.trailLen++
      }
    }

    // a little dark smoke off the end of each flame, left hanging in the air behind the jet
    smokeClock += dt
    const every = 0.034 - 0.012 * boost
    if (smokeClock >= every && burn > 0.6 && p.afterburner > 0.05 && spreadNow < 2) {
      smokeClock = 0
      const len = flameLength()
      const sc = jetSize()
      for (let i = 0; i < jets.length; i++) {
        const j = jets[i]
        if (j.away || j.tie || j.xwing) continue
        const ax = axes(j)
        const side = (smokeHead + i) & 1 ? 1 : -1
        const t = len * 0.78
        const isNH = !!j.nighthawk
        const isMG = !!j.megatron
        const isBW = !!j.batwing
        const isXJ = !!(j.xjet || isSr71(j))
        const eA = isNH ? NH_ENGINE_A : isMG ? MG_ENGINE_A : isXJ ? XJ_ENGINE_A : isBW ? BW_ENGINE_A : ENGINE_A
        const eY = isNH ? NH_ENGINE_Y : isMG ? MG_ENGINE_Y : isXJ ? XJ_ENGINE_Y : isBW ? BW_ENGINE_Y : ENGINE_Y
        const pvK = isNH ? NH_PIV_K : isMG ? MG_PIV_K : isXJ ? XJ_PIV_K : isBW ? BW_PIV_K : PIV_K
        const pvY = isNH ? NH_PIV_Y : isMG ? MG_PIV_Y : isXJ ? XJ_PIV_Y : isBW ? BW_PIV_Y : PIV_Y
        const nK = isNH ? NH_NOZZLE_K : isMG ? MG_NOZZLE_K : isXJ ? XJ_NOZZLE_K : isBW ? BW_NOZZLE_K : NOZZLE_K
        const a = (side * eA + flameBend() * ((t * t) / Math.max(1, len))) * sc
        const b = (pvK - nK - t) * sc
        const hy = (eY - pvY) * sc
        const o = smokeHead * SMOKE_F
        smoke[o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
        smoke[o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
        smoke[o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
        smoke[o + 3] = time
        smoke[o + 4] = (1.3 + (hash8(smokeHead * 31 + 7) / 255) * 1.2) * sc
        smoke[o + 5] = -lead.vx * 0.3 + (hash8(smokeHead * 17 + 3) - 128) * 0.05
        smoke[o + 6] = -lead.vy * 0.3 + (hash8(smokeHead * 13 + 5) - 128) * 0.05
        smoke[o + 7] = (0.46 + 0.36 * boost) * clamp(p.afterburner * 1.4, 0, 1)
        smoke[o + 8] = 0.75 + 0.5 * boost + (hash8(smokeHead * 5) / 255) * 0.3
        smoke[o + 9] = 0
        smokeHead = (smokeHead + 1) % SMOKE_N
      }
    }

    // the view weights glide to their goals (three soft stages each)
    // (while the pilot is out of the jet, the camera goes behind to watch, whatever view it was in)
    const out = ej !== EJ_FLY || (((isMp() && !mpP1Alive) || (starWars && starWarsOutcome === 'lost')) && viewTarget === 2)
    const goC = out || viewTarget === 1 ? 1 : 0
    const goK = !out && viewTarget === 2 ? 1 : 0
    const ease = 1 - Math.exp((-dt * 7.6) / (clamp(p.transition, 0.2, 8) * (ej !== EJ_FLY ? 0.6 : 1)))
    let settled = true
    for (let i = 0; i < 3; i++) {
      wChase[i] += ((i === 0 ? goC : wChase[i - 1]) - wChase[i]) * ease
      wCock[i] += ((i === 0 ? goK : wCock[i - 1]) - wCock[i]) * ease
      if (Math.abs(wChase[i] - goC) > 0.0004 || Math.abs(wCock[i] - goK) > 0.0004) settled = false
    }
    if (settled) {
      wChase.fill(goC)
      wCock.fill(goK)
    }
    vC = wChase[2]
    vK = wCock[2]

    // camera: ahead of the leader, turning part of the way with it
    const cl = focus()
    const look = (22 + 16 * boost) * (1 - vC - vK)
    const tx = cl.x + Math.sin(cl.yaw) * look
    const ty = cl.y - Math.cos(cl.yaw) * look
    const kc = 1 - Math.exp(-dt * (3.5 + (ej !== EJ_FLY ? 4.5 * handed : 0))) // (it keeps up closely as it goes over to the new jet)
    follow.x += cl.vx * dt + (tx - (follow.x + cl.vx * dt)) * kc
    follow.y += cl.vy * dt + (ty - (follow.y + cl.vy * dt)) * kc
    cam.yaw += (-cl.yaw * clamp(p.cameraFollow, 0, 1) - cam.yaw) * (1 - Math.exp(-dt * 1.6))
    // (while the seat's rocket burns it hangs back, so the pilot climbs the picture above the crash)
    // (it goes most of the way with the jet as it climbs or dives, and all but all of it when that
    // is steep, or the jet would leave the frame)
    if (ej === EJ_FLY && (!isMp() || mpP1Alive)) follow.alt += riseNow * dt * (0.6 + 0.37 * clamp((Math.abs(riseNow) / Math.max(20, speedNow)) * 1.5, 0, 1))
    follow.alt += (cl.z - follow.alt) * (1 - Math.exp(-dt * (3 + 5 * cine) * (1 - 0.8 * wide)))
    // the chase camera keeps clear of the hills behind the jet, and stays out of the cloud
    // layer: under it while the jet is low, over it otherwise
    let fix = 0
    camFloor = 0
    if (vC > 0.3 && vQ > 1e-4) {
      const back = 1 / vQ
      const gx = cam.x + vSin * back
      const gy = cam.y + vCos * back
      let top = 0
      for (let iy = -1; iy <= 1; iy++) for (let ix = -1; ix <= 1; ix++) top = Math.max(top, groundAt(gx + ix * 9, gy + iy * 9))
      camFloor = top + 5
      const nominal = follow.alt + vLean * back
      let want = Math.max(nominal, camFloor)
      const cAlt = cloudAltNow()
      const zTopC = cAlt + CK
      if (want > cAlt - 3 && want < zTopC + 3) want = cl.z < cAlt - 8 ? Math.max(camFloor, cAlt - 3) : zTopC + 3
      fix = want - nominal
    }
    camFix += (fix - camFix) * (1 - Math.exp(-dt * 7))
    // the chase camera sits behind the jet and swings round a beat late in turns
    chaseYaw += (-cl.yaw + 0.95 * cine - chaseYaw) * (1 - Math.exp(-dt * 3.4)) // (it swings round to one side to watch a pick-up)
    const raw = chaseYaw - cam.yaw
    if (vC === 0 && vK === 0) yawDiff = wrapAngle(raw)
    else yawDiff += wrapAngle(raw - yawDiff)
    updateView()
  }

  // the jet's own axes in the world (x right, y down the map, z up)
  function axes(j) {
    const cs = Math.cos(j.yaw)
    const sn = Math.sin(j.yaw)
    const roll = rollOf(j)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    // right wing dips for a positive roll
    const rx = cs * cr
    const ry = sn * cr
    const rz = -sr
    const u2x = cs * sr
    const u2y = sn * sr
    const u2z = cr
    const cp = Math.cos(j.pitch)
    const sp = Math.sin(j.pitch)
    const fx = sn * cp + u2x * sp
    const fy = -cs * cp + u2y * sp
    const fz = u2z * sp
    const ux = u2x * cp - sn * sp
    const uy = u2y * cp + cs * sp
    const uz = u2z * cp
    return { rx, ry, rz, fx, fy, fz, ux, uy, uz, cr }
  }

  // ── drawing
  //
  // One camera covers both views. A world point lands on screen at
  //   scale = S / (1 + q·depth)     x = Cx + scale·across     y = Cy − scale·(height + slope·depth)
  // With q = 0 this is the flat sprite-stack view: every layer is drawn one pixel above the last.
  // Raising q brings the camera in behind the jet: far things shrink and a horizon appears.
  // Switching views only slides q, the slope, the scale and the heading, so there is no cut.
  const sjx = new Float64Array(8)
  const sjy = new Float64Array(8)
  const srx = new Float64Array(8)
  const sry = new Float64Array(8)
  const sfx = new Float64Array(8)
  const sfy = new Float64Array(8)
  const sic = new Float64Array(8)
  const sModel = new Uint8Array(8)
  const rowNow = new Int32Array(320) // screen row of every height at this depth step
  const rowPrev = new Int32Array(320) // … and at the step before
  const offX = new Float32Array(512)
  const offY = new Float32Array(512)
  const sliceOrder = new Int32Array(Math.max(JET_H, BW_H, XJ_H, XW_H, TIE_H, NH_H, MG_H))
  const sliceKey = new Float64Array(Math.max(JET_H, BW_H, XJ_H, XW_H, TIE_H, NH_H, MG_H))
  let prX = 0
  let prY = 0
  let prM = 0
  let prV = 0

  /** world point → screen (prX, prY) and its scale (prM); false when it is behind the camera */
  function project(x, y, z) {
    const dx = x - cam.x
    const dy = y - cam.y
    const depth = -(dx * vSin + dy * vCos)
    const den = 1 + vQ * depth
    if (den < 0.12) return false
    prV = depth
    prM = vS / den
    prX = vCx + prM * (dx * vCos - dy * vSin)
    prY = vCy - prM * (z - cam.alt + vTan * depth)
    return true
  }

  // The islands and clouds, drawn from the nearest ground to the farthest. Every ground pixel
  // is a column of stacked layers: its top is drawn where the column ends and its wall where it
  // starts, and a pixel that is already taken stays taken (nearer things win).
  function drawWorld() {
    const _fb = fb
    const _zb = zbuf
    if (rowLo === 0 && rowHi === H && colLo === 0 && colHi === W) {
      _fb.fill(0)
      _zb.fill(1e9)
    } else {
      for (let y = rowLo; y < rowHi; y++) {
        _fb.fill(0, y * W + colLo, y * W + colHi)
        _zb.fill(1e9, y * W + colLo, y * W + colHi)
      }
    }
    colY.fill(rowHi)
    const c = vCos
    const s = vSin
    const q = vQ
    const S = vS
    const tn = vTan
    const Cx = vCx
    const Cy = vCy
    const A = cam.alt
    const bx = cam.x - Math.floor(cam.x / N) * N + N * 2
    const by = cam.y - Math.floor(cam.y / N) * N + N * 2
    const rankMax = effectiveRankMax()
    const cloudsOn = !starWars && rankMax > 0
    const cityOn = isCityWorld()
    const todNow = activeTod()
    const cAlt = cloudAltNow()
    const zTop = cAlt + CK
    const cdx = (time * 7) % NC
    const cdy = (time * 3) % NC
    const csx = sunX * cAlt - cdx + NC
    const csy = sunY * cAlt - cdy + NC
    const tW1 = ((time * 6) | 0) & 1023
    const tW2 = ((time * 4) | 0) & 1023
    const tF = (time * 36) | 0
    const sx = sunX
    const sy = sunY
    const isc = 1 / jetSize()
    const reach = Math.max(JET_L, BW_L, XJ_L, XW_L, TIE_L, NH_L, MG_L) * 0.75 * jetSize() + 3
    let nShadow = 0
    if (p.shadow && introT > 0.3) {
      const casting = wreck ? [wreck, ...jets] : [...jets]
      if (onlineMode === 'server') {
        for (const sp of srvPlayers) if (sp.alive && !sp.ghost && !sp.jet.away) casting.push(sp.jet)
      } else if (isLocalMp() && p2.alive && !p2.jet.away) casting.push(p2.jet)
      if (isLocalMp() && p2.wreck) casting.push(p2.wreck)
      if (heli.active && heli.state !== 'dead' && !starWars && onlineMode === 'none') casting.push(heli)
      for (let i = 0; i < casting.length && nShadow < 8; i++) {
        const jet = casting[i]
        if (jet.away) continue
        const j = nShadow
        const ax = axes(jet)
        const isHeliShadow = jet === heli
        const scShadow = isHeliShadow ? heliVoxelScale() : jetSize()
        sjx[j] = bx + (jet.x - cam.x) + sx * jet.z
        sjy[j] = by + (jet.y - cam.y) + sy * jet.z
        const cs = Math.cos(jet.yaw)
        const sn = Math.sin(jet.yaw)
        srx[j] = cs
        sry[j] = sn
        sfx[j] = sn
        sfy[j] = -cs
        sic[j] = 1 / (Math.max(0.3, Math.abs(ax.cr)) * scShadow)
        sModel[j] = isHeliShadow ? 7 : jet.nighthawk ? 5 : jet.megatron ? 6 : jet.xwing ? 2 : jet.tie ? 3 : (jet.xjet || isSr71(jet)) ? 4 : jet.batwing ? 1 : 0
        nShadow++
      }
    }
    const _h = heightMap
    const _m = matMap
    const _cn = cloudN
    const _nz = nz
    const _cy = colY
    const hzR = hazeCol & 255
    const hzG = (hazeCol >> 8) & 255
    const hzB = (hazeCol >> 16) & 255
    const mixHaze = (col, keep, fog) =>
      ((255 << 24) |
        (((((col >> 16) & 255) * keep + hzB * fog) >> 8) << 16) |
        (((((col >> 8) & 255) * keep + hzG * fog) >> 8) << 8) |
        (((col & 255) * keep + hzR * fog) >> 8)) >>> 0

    // start where the tallest thing sits on the bottom row; stop when the sea leaves the top
    // of the frame, or at the view distance once there is a horizon
    // (a camera down among the hills and clouds starts right in front of itself instead)
    const below = rowHi - Cy
    const nearest = q > 0 ? -0.85 / q : -1e9
    const camHigh = q > 0 ? A + tn / q : 1e9
    const dn = S * tn + q * below
    let v = camHigh > zTop + 1 && dn > 1e-6 ? Math.max(nearest, (S * (A - zTop) - below) / dn - 2) : nearest
    // from higher up it sees further, and the haze starts further out
    const viewDist = VIEW_DIST + 3 * A
    const fogStart = FOG_START + 2 * A
    const above = Cy - rowLo + 2
    let vEnd = viewDist
    if (S * tn > q * above) vEnd = Math.min(viewDist, (S * A + above) / (S * tn - q * above))
    let den = 1 + q * v
    let m = S / den
    let R = Cy - m * (tn * v - A) + EPS
    for (let z = 0; z <= zTop; z++) rowNow[z] = Math.floor(R - m * z)
    const rowsK = S * (tn + q * A)
    for (let guard = 0; v < vEnd && guard < 4000; guard++) {
      // one step deeper: about one screen row of sea, never coarser than a few pixels across
      let dv = (den * den) / rowsK
      const cap = (2.5 * den) / S
      if (dv > cap) dv = cap
      if (dv < 0.5) dv = 0.5
      v += dv
      den = 1 + q * v
      m = S / den
      R = Cy - m * (tn * v - A) + EPS
      for (let z = 0; z <= zTop; z++) {
        rowPrev[z] = rowNow[z]
        rowNow[z] = Math.floor(R - m * z)
      }
      const inv = den / S
      const ax = c * inv
      const ay = -s * inv
      let wx = bx - Cx * ax - v * s
      let wy = by - Cx * ay - v * c
      // distance haze: colours step towards the horizon colour, a few shades at a time
      let fog = 0
      if (q > 0 && v > fogStart) {
        const f = (v - fogStart) / (viewDist - fogStart)
        fog = Math.min(256, ((Math.sqrt(f) * FOG_STEPS + 0.5) | 0) * (256 / FOG_STEPS)) | 0
      }
      const keep = 256 - fog
      const fine = inv < 1.8
      wx += ax * colLo
      wy += ay * colLo
      for (let px = colLo; px < colHi; px++, wx += ax, wy += ay) {
        // clouds: a stack of up to CK layers floating at cAlt
        if (cloudsOn) {
          const cv = _cn[((((wy - cdy + NC) | 0) & NCM) << NCSHIFT) | (((wx - cdx + NC) | 0) & NCM)]
          if (cv !== 0 && cv >> 4 < rankMax) {
            const tk = cv & 15
            const zt = cAlt + tk - 1
            let y0 = rowNow[zt]
            let y1 = rowPrev[zt]
            if (y0 < rowLo) y0 = rowLo
            if (y1 > rowHi) y1 = rowHi
            if (y0 < y1) {
              let col = cloudTop[tk - 1]
              if (fog > 0) col = mixHaze(col, keep, fog)
              for (let y = y0, o = y0 * W + px; y < y1; y++, o += W) {
                // the thinnest rim is a checker, so the cloud edge is soft
                if (_fb[o] !== 0 || (tk === 1 && ((px + y) & 1) === 0)) continue
                _fb[o] = col
                _zb[o] = v
              }
            }
            // its underside, when the camera is below the clouds
            let u0 = rowPrev[cAlt]
            let u1 = rowNow[cAlt]
            if (u0 < u1) {
              if (u0 < rowLo) u0 = rowLo
              if (u1 > rowHi) u1 = rowHi
              const col = fog > 0 ? mixHaze(cloudUnder, keep, fog) : cloudUnder
              for (let y = u0, o = u0 * W + px; y < u1; y++, o += W) {
                if (_fb[o] !== 0 || (tk === 1 && ((px + y) & 1) === 0)) continue
                _fb[o] = col
                _zb[o] = v
              }
            }
            for (let k = tk - 2; k >= 0; k--) {
              let ya = rowPrev[cAlt + k + 1]
              let yb = rowPrev[cAlt + k]
              if (ya < rowLo) ya = rowLo
              if (yb > rowHi) yb = rowHi
              if (ya >= yb) continue
              let col = cloudSide[k]
              if (fog > 0) col = mixHaze(col, keep, fog)
              for (let y = ya, o = ya * W + px; y < yb; y++, o += W) {
                if (_fb[o] === 0) { _fb[o] = col; _zb[o] = v }
              }
            }
          }
        }
        // terrain
        const gx = wx | 0
        const gy = wy | 0
        const idx = ((gy & NM) << NSHIFT) | (gx & NM)
        const h = _h[idx]
        let cY = _cy[px]
        const yT = rowNow[h]
        let yR = rowPrev[h]
        if (yT >= cY && yR >= cY) continue
        const mat = _m[idx]
        // shadows: clouds, then the jets
        let shade = 0
        if (cloudsOn) {
          const sv = _cn[((((gy + csy) | 0) & NCM) << NCSHIFT) | (((gx + csx) | 0) & NCM)]
          if ((sv & 15) > 1 && sv >> 4 < rankMax) shade = 1
        }
        if (shade === 0 && nShadow > 0) {
          for (let j = 0; j < nShadow; j++) {
            const dx = gx - sjx[j] + sx * h
            const dy = gy - sjy[j] + sy * h
            if (dx > -reach && dx < reach && dy > -reach && dy < reach) {
              const a = (dx * srx[j] + dy * sry[j]) * sic[j]
              const b = (dx * sfx[j] + dy * sfy[j]) * isc
              if (sModel[j] === 1) {
                const i = Math.floor(a + BW_W / 2)
                const k = Math.floor(BW_PIV_K - b + 0.5)
                if (i >= 0 && i < BW_W && k >= 0 && k < BW_L && bwShadowMask[k * BW_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 2) {
                const i = Math.floor(a + XW_W / 2)
                const k = Math.floor(XW_PIV_K - b + 0.5)
                if (i >= 0 && i < XW_W && k >= 0 && k < XW_L && xwShadowMask[k * XW_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 3) {
                const i = Math.floor(a + TIE_W / 2)
                const k = Math.floor(TIE_PIV_K - b + 0.5)
                if (i >= 0 && i < TIE_W && k >= 0 && k < TIE_L && tieShadowMask[k * TIE_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 4) {
                const i = Math.floor(a + XJ_W / 2)
                const k = Math.floor(XJ_PIVOT_K - b + 0.5)
                if (i >= 0 && i < XJ_W && k >= 0 && k < XJ_L && xjShadowMask[k * XJ_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 5) {
                const i = Math.floor(a + NH_W / 2)
                const k = Math.floor(NH_PIV_K - b + 0.5)
                if (i >= 0 && i < NH_W && k >= 0 && k < NH_L && nhShadowMask[k * NH_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 6) {
                const i = Math.floor(a + MG_W / 2)
                const k = Math.floor(MG_PIV_K - b + 0.5)
                if (i >= 0 && i < MG_W && k >= 0 && k < MG_L && mgShadowMask[k * MG_W + i] === 1) { shade = 1; break }
              } else if (sModel[j] === 7) {
                const bh = b / HELI_RENDER_SCALE
                const i = Math.floor(a + HELI_W / 2)
                const k = Math.floor(HELI_PIVOT[1] - bh + 0.5)
                if (i >= 0 && i < HELI_W && k >= 0 && k < HELI_L && heliShadowMask[k * HELI_W + i] === 1) { shade = 1; break }
              } else {
                const i = Math.floor(a + JET_W / 2)
                const k = Math.floor(PIV_K - b + 0.5)
                if (i >= 0 && i < JET_W && k >= 0 && k < JET_L && shadowMask[k * JET_W + i] === 1) { shade = 1; break }
              }
            }
          }
        }
        let top
        let side
        if (mat < 4) {
          top = shade ? topShade[mat] : topLit[mat]
          if (mat === 3) {
            if (((_nz[((gy & 255) << 8) | (gx & 255)] + tF) & 255) < 120) top = shade ? topShade[2] : foamCol
          } else if (shade === 0 && fine && activeWeather() === 'calm') {
            const n1 = _nz[((gy & 255) << 8) | (((gx + tW1) >> 2) & 255)]
            if (n1 > 243) {
              const n2 = _nz[(((gy + 91) & 255) << 8) | (((gx + 1024 - tW2) >> 2) & 255)]
              if (n2 > 128) top = n1 > 252 ? sparkB : sparkA
            }
          }
          side = top
        } else if (!cityOn && (mat === 17 || mat === 18)) {
          const anim = hash8(((gx & 31) * 7 + (((gy - ((time * 26) | 0)) & 63) * 19)) & 255) < 68
          const mEff = anim ? (mat === 17 ? 18 : 17) : mat
          top = shade ? topShade[mEff] : topLit[mEff]
          side = shade ? sideShade[mEff] : sideLit[mEff]
        } else {
          top = shade ? topShade[mat] : topLit[mat]
          side = shade ? sideShade[mat] : sideLit[mat]
        }
        if (fog > 0) {
          top = mixHaze(top, keep, fog)
          side = mixHaze(side, keep, fog)
        }
        // the wall of this column, where it starts …
        if (yR < cY) {
          if (yR < rowLo) yR = rowLo
          if (cityOn && fine && m >= 0.65 && mat >= 9 && mat <= 14) {
            const winCol = ((gx ^ gy) & 1) === 0
            const floorPx = Math.max(2, (m * 2.4 + 0.5) | 0)
            let winLitCol = todNow === 'night' ? topLit[17] : mat >= 13 ? sideLit[14] : sideShade[12]
            let winDimCol = sideShade[12]
            if (fog > 0) {
              winLitCol = mixHaze(winLitCol, keep, fog)
              winDimCol = mixHaze(winDimCol, keep, fog)
            }
            for (let y = yR, o = yR * W + px; y < cY; y++, o += W) {
              if (_fb[o] !== 0) continue
              let col = side
              if (winCol) {
                const relY = y - yR
                if (relY % floorPx > 0) {
                  if (todNow !== 'night') {
                    col = mat >= 12 ? winLitCol : winDimCol
                  } else {
                    const flIdx = (relY / floorPx) | 0
                    const wh = (gx * 37 + gy * 73 + flIdx * 19) & 15
                    col = wh < 6 ? winLitCol : winDimCol
                  }
                }
              }
              _fb[o] = col
              _zb[o] = v
            }
          } else {
            for (let y = yR, o = yR * W + px; y < cY; y++, o += W) {
              if (_fb[o] === 0) { _fb[o] = side; _zb[o] = v }
            }
          }
          cY = yR
        }
        // … and its top, up to where it ends (unless the camera is below it)
        if (yT < cY) {
          const y0 = yT < rowLo ? rowLo : yT
          for (let y = y0, o = y0 * W + px; y < cY; y++, o += W) {
            if (_fb[o] === 0) { _fb[o] = top; _zb[o] = v }
          }
          cY = yT
        }
        _cy[px] = cY
      }
    }
  }

  // whatever the ground left empty: sky above the horizon, haze below it
  function drawSky() {
    if (vC === 0 && vK === 0) return
    const _fb = fb
    const q = vQ
    const horizon = q > 1e-7 ? vCy - (vS * vTan) / q : -1e9
    const hz = horizon > H ? H : Math.floor(horizon)
    const focal = q > 1e-7 ? vS / q : 1e9
    const tod = activeTod()
    const span = frameH * 0.75
    // sun or moon, low over the horizon, opposite the shadows
    if (hz > 0 && tod !== 'day') {
      const sl = Math.sqrt(sunX * sunX + sunY * sunY) || 1
      const dx = -sunX / sl
      const dy = -sunY / sl
      const du = dx * vCos - dy * vSin
      const dv = -(dx * vSin + dy * vCos)
      if (dv > 0.2) {
        const rad = tod === 'sunset' ? W * 0.05 : W * 0.022
        const cxs = vCx + (focal * du) / dv
        const cys = horizon - (focal * (tod === 'sunset' ? 0.12 : 0.3)) / dv
        const reach = rad * 1.9
        const xa = Math.max(0, Math.floor(cxs - reach))
        const xb = Math.min(W - 1, Math.ceil(cxs + reach))
        const ya = Math.max(0, Math.floor(cys - reach))
        const yb = Math.min(hz - 1, Math.ceil(cys + reach))
        for (let y = ya; y <= yb; y++) {
          for (let x = xa; x <= xb; x++) {
            const o = y * W + x
            if (_fb[o] !== 0) continue
            const d = Math.sqrt((x - cxs) * (x - cxs) + (y - cys) * (y - cys)) / rad
            if (d < 1) _fb[o] = sunCol
            else if (d < 1.9 && (1.9 - d) * 14 > BAYER[((y & 3) << 2) | (x & 3)]) _fb[o] = sunGlow
          }
        }
      }
      const drawSkySprite = (sp: { w: number; h: number; data: Uint8ClampedArray }, dxSp: number, dySp: number, elev: number, rx: number) => {
        const duSp = dxSp * vCos - dySp * vSin
        const dvSp = -(dxSp * vSin + dySp * vCos)
        if (dvSp <= 0.2) return
        const ry = rx * (sp.h / Math.max(1, sp.w))
        const cxsSp = vCx + (focal * duSp) / dvSp
        const cysSp = horizon - (focal * elev) / dvSp
        const xa = Math.max(0, Math.floor(cxsSp - rx))
        const xb = Math.min(W - 1, Math.ceil(cxsSp + rx))
        const ya = Math.max(0, Math.floor(cysSp - ry))
        const yb = Math.min(hz - 1, Math.ceil(cysSp + ry))
        const bw = sp.w
        const bh = sp.h
        const bdata = sp.data
        const inv2Rx = 1 / Math.max(1, 2 * rx)
        const inv2Ry = 1 / Math.max(1, 2 * ry)
        for (let y = ya; y <= yb; y++) {
          const tv = (y - (cysSp - ry)) * inv2Ry
          if (tv < 0 || tv >= 1) continue
          const sy = Math.min(bh - 1, Math.max(0, Math.floor(tv * bh)))
          const tGrad = ((hz - y) / span) * (NSKY - 1)
          const bBase = tGrad | 0
          const edgeGrad = (tGrad - bBase - 0.7) * 3.4
          for (let x = xa; x <= xb; x++) {
            const o = y * W + x
            if (_fb[o] !== 0) continue
            const tu = (x - (cxsSp - rx)) * inv2Rx
            if (tu < 0 || tu >= 1) continue
            const sx = Math.min(bw - 1, Math.max(0, Math.floor(tu * bw)))
            const si = (sy * bw + sx) * 4
            const a = bdata[si + 3]
            if (a < 8) continue
            const fg = pack(bdata[si], bdata[si + 1], bdata[si + 2])
            if (a >= 248) {
              _fb[o] = fg
            } else {
              let bb = bBase
              if (edgeGrad > 0 && edgeGrad * 16 > BAYER[((y & 3) << 2) | (x & 3)]) bb++
              if (bb < 0) bb = 0
              if (bb >= NSKY) bb = NSKY - 1
              _fb[o] = blend(skyPal[bb], fg, a)
            }
          }
        }
      }
      if (batwing && !isMp() && tod === 'night' && batSignSprite) {
        // Bat-Signal projected on the opposite side of the night moon sky, 2.5x larger than the moon
        drawSkySprite(batSignSprite, -dx, -dy, 0.3, W * 0.022 * 2.5)
      }
      if (starWars) {
        // Tatooine binary sunset: second smaller, farther sun higher and offset
        const rot = 0.24
        const cr = Math.cos(rot)
        const sr = Math.sin(rot)
        const dx2 = dx * cr - dy * sr
        const dy2 = dx * sr + dy * cr
        const du2 = dx2 * vCos - dy2 * vSin
        const dv2 = -(dx2 * vSin + dy2 * vCos)
        if (dv2 > 0.2) {
          const rad2 = W * 0.022
          const cxs2 = vCx + (focal * du2) / dv2
          const cys2 = horizon - (focal * 0.21) / dv2
          const reach2 = rad2 * 1.9
          const xa = Math.max(0, Math.floor(cxs2 - reach2))
          const xb = Math.min(W - 1, Math.ceil(cxs2 + reach2))
          const ya = Math.max(0, Math.floor(cys2 - reach2))
          const yb = Math.min(hz - 1, Math.ceil(cys2 + reach2))
          for (let y = ya; y <= yb; y++) {
            for (let x = xa; x <= xb; x++) {
              const o = y * W + x
              if (_fb[o] !== 0) continue
              const d = Math.sqrt((x - cxs2) * (x - cxs2) + (y - cys2) * (y - cys2)) / rad2
              if (d < 1) _fb[o] = sunCol2
              else if (d < 1.9 && (1.9 - d) * 14 > BAYER[((y & 3) << 2) | (x & 3)]) _fb[o] = sunGlow2
            }
          }
        }
        if (tod === 'sunset' && starDestroyerSprite) {
          // Imperial Star Destroyer projected opposite the sunset sun at 5x the sun's radius
          drawSkySprite(starDestroyerSprite, -dx, -dy, 0.24, W * 0.05 * 5)
        }
      }
    }
    const starOff = ((vYaw * focal) | 0) & 4095
    const stars = tod === 'night'
    for (let y = rowLo; y < rowHi; y++) {
      let o = y * W
      o += colLo
      if (y < hz) {
        const t = ((hz - y) / span) * (NSKY - 1)
        for (let x = colLo; x < colHi; x++, o++) {
          if (_fb[o] !== 0) continue
          let b = t | 0
          const edge = (t - b - 0.7) * 3.4
          if (edge > 0 && edge * 16 > BAYER[((y & 3) << 2) | (x & 3)]) b++
          if (b >= NSKY) b = NSKY - 1
          _fb[o] = stars && b > 1 && hash8(((x + starOff) & 4095) * 73 + y * 9973) < 2 ? sunCol : skyPal[b]
        }
      } else {
        for (let x = colLo; x < colHi; x++, o++) if (_fb[o] === 0) _fb[o] = hazeCol
      }
    }
  }

  function drawTrails() {
    if (!p.trails) return
    const LIFE = 2.6
    const _fb = fb
    const _zb = zbuf
    const trailJets = wreck ? [...jets, wreck] : [...jets]
    if (onlineMode === 'server') {
      for (const sp of srvPlayers) if (sp.alive && !sp.ghost && !sp.jet.away) trailJets.push(sp.jet)
    } else {
      if (isLocalMp() && p2.alive && !p2.jet.away) trailJets.push(p2.jet)
      if (isLocalMp() && p2.wreck) trailJets.push(p2.wreck)
    }
    for (const j of trailJets) {
      if ((j === camOwnerJet || (!camOwnerJet && j === jets[0])) && jetFade < 0.5) continue
      const g = j.g
      for (let w = 0; w < 2; w++) {
        const tr = j.trail[w]
        let prevX = 0
        let prevY = 0
        let has = false
        for (let n = 0; n < j.trailLen; n++) {
          const o = ((j.trailHead - 1 - n + TRAIL_N * 2) % TRAIL_N) * 4
          const age = (time - tr[o + 3]) / (LIFE * (0.3 + 0.7 * g))
          if (age >= 1) break
          if (!project(tr[o], tr[o + 1], tr[o + 2])) { has = false; continue }
          const sxp = prX
          const syp = prY
          if (has) {
            // short line from the previous point, thicker when it is close to the camera
            const span = Math.max(Math.abs(sxp - prevX), Math.abs(syp - prevY))
            if (span < 600) {
              const steps = Math.max(1, Math.ceil(span))
              const alpha = age < 0.5 ? 1 : (1 - age) * 2
              const col = age < 0.25 ? trailPal[0] : age < 0.6 ? trailPal[1] : trailPal[2]
              const thick = prM > 2.4 ? 2 : 1
              for (let k = 0; k < steps; k++) {
                const x0 = Math.round(prevX + ((sxp - prevX) * k) / steps)
                const y0 = Math.round(prevY + ((syp - prevY) * k) / steps)
                for (let yy = y0; yy < y0 + thick; yy++) {
                  for (let xx = x0; xx < x0 + thick; xx++) {
                    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
                    if (_zb[yy * W + xx] < prV - 1) continue // behind a hill or a cloud
                    if (alpha * 16 > BAYER[((yy & 3) << 2) | (xx & 3)]) _fb[yy * W + xx] = col
                  }
                }
              }
            }
          }
          prevX = sxp
          prevY = syp
          has = true
        }
      }
    }
  }

  // dark exhaust smoke: soft round puffs that swell, pale and thin out as they hang in the air
  /** the foam of a wake, lying on the water: a V that opens and fades behind the jet that made it */
  function drawWake() {
    const sc = jetSize()
    // (seen from behind, what lies flat on the sea is squashed; from overhead it is not)
    const flat = vQ > 1e-6 ? clamp(vTan / Math.sqrt(1 + vTan * vTan), 0.22, 1) : 1
    for (let i = 0; i < WAKE_N; i++) {
      const o = i * WAKE_F
      const age = time - wake[o + 2]
      if (age < 0 || age >= WAKE_LIFE) continue
      const u = age / WAKE_LIFE
      const s = wake[o + 3]
      const wide = (3 + 27 * Math.pow(u, 0.7)) * sc * (0.7 + 0.3 * s)
      for (let side = -1; side <= 1; side++) {
        if (side === 0 && u > 0.45) continue // (the churned strip down its middle settles first)
        const x = wake[o] + wake[o + 4] * wide * side
        const y = wake[o + 1] + wake[o + 5] * wide * side
        if (matAt(x, y) >= 4 || !project(x, y, groundAt(x, y) + 0.6)) continue
        const rx = Math.max(1, (side === 0 ? 2.6 - 2 * u : 1.7 + 3.4 * u) * sc * prM * (0.7 + 0.5 * s))
        const ry = Math.max(0.7, rx * flat)
        const k = Math.min(1, s * 1.25) * (side === 0 ? 0.75 * (1 - u / 0.45) : Math.pow(1 - u, 1.3)) * (u < 0.03 ? u / 0.03 : 1)
        const strength = Math.round(235 * k)
        if (strength < 8) continue
        const x0 = Math.max(0, Math.floor(prX - rx))
        const x1 = Math.min(W - 1, Math.ceil(prX + rx))
        const y0 = Math.max(0, Math.floor(prY - ry))
        const y1 = Math.min(H - 1, Math.ceil(prY + ry))
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            const d2 = ((xx - prX) / rx) ** 2 + ((yy - prY) / ry) ** 2
            if (d2 > 1) continue
            const to = yy * W + xx
            if (zbuf[to] < prV - 2) continue
            // broken up at its edge, and more and more as it fades: foam, not paint
            if (BAYER[((yy & 3) << 2) | (xx & 3)] < d2 * 7 + u * 12 - 5) continue
            fb[to] = blend(fb[to], foamCol, strength)
          }
        }
      }
    }
  }
  function drawSmoke() {
    const _fb = fb
    const _zb = zbuf
    const night = activeTod() === 'night' ? 0.55 : 1
    for (let i = 0; i < SMOKE_N; i++) {
      const o = i * SMOKE_F
      const life = smoke[o + 8]
      const kind = smoke[o + 9] // 0 exhaust, 1 white (a rocket's trail, steam), 2 the black smoke of a wreck
      if (life <= 0) continue
      const age = time - smoke[o + 3]
      if (age < 0 || age >= life) continue
      const u = age / life
      // the exhaust shoves it backwards at first; then it just hangs and rises a little
      const push = (1 - Math.exp(-age * 5)) / 5
      if (!project(smoke[o] + smoke[o + 5] * push, smoke[o + 1] + smoke[o + 6] * push, smoke[o + 2] + age * (kind === 2 ? 15 : kind === 1 ? 5 : 2.5))) continue
      const rad = Math.max(0.8, smoke[o + 4] * (1 + 2.4 * u) * prM)
      if (rad > 60) continue
      const alpha = smoke[o + 7] * (1 - u) * (1 - u) * (u < 0.08 ? u / 0.08 : 1) * night
      const shade = kind === 1 ? 238 - 44 * u : kind === 2 ? 16 + 58 * u : 26 + 70 * u
      const cr = shade
      const cg = shade + 1
      const cb = shade + 7
      const x0 = Math.max(0, Math.floor(prX - rad))
      const x1 = Math.min(W - 1, Math.ceil(prX + rad))
      const y0 = Math.max(0, Math.floor(prY - rad))
      const y1 = Math.min(H - 1, Math.ceil(prY + rad))
      const inv = 1 / (rad * rad)
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d2 = ((x - prX) * (x - prX) + (y - prY) * (y - prY)) * inv
          if (d2 > 1) continue
          const at = y * W + x
          if (_zb[at] < prV - 1) continue
          const k = (alpha * (1 - d2 * 0.7) * 256) | 0
          const bg = _fb[at]
          const r = ((bg & 255) * (256 - k) + cr * k) >> 8
          const g = (((bg >> 8) & 255) * (256 - k) + cg * k) >> 8
          const b = (((bg >> 16) & 255) * (256 - k) + cb * k) >> 8
          _fb[at] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
        }
      }
    }
  }

  function drawJet(j, index, viewerPass = 0) {
    if (j.away) return
    const isAF1 = !!j.af1
    const isNH = !!j.nighthawk
    const isMG = !!j.megatron
    const isXW = !!j.xwing
    const isTIE = !!j.tie
    const isBW = !!j.batwing
    const isXJ = !!j.xjet
    const isSR = isSr71(j)
    const isXJShape = isXJ || isSR
    const jL = isNH ? NH_L : isMG ? MG_L : isXW ? XW_L : isTIE ? TIE_L : isXJShape ? XJ_L : isBW ? BW_L : JET_L
    const jH = isNH ? NH_H : isMG ? MG_H : isXW ? XW_H : isTIE ? TIE_H : isXJShape ? XJ_H : isBW ? BW_H : JET_H
    const jPivK = isNH ? NH_PIV_K : isMG ? MG_PIV_K : isXW ? XW_PIV_K : isTIE ? TIE_PIV_K : isXJShape ? XJ_PIVOT_K : isBW ? BW_PIVOT_K : PIV_K
    const jPivY = isNH ? NH_PIV_Y : isMG ? MG_PIV_Y : isXW ? XW_PIV_Y : isTIE ? TIE_PIV_Y : isXJShape ? XJ_PIVOT_Y : isBW ? BW_PIVOT_Y : PIV_Y
    const jEngA = isNH ? NH_ENGINE_A : isMG ? MG_ENGINE_A : isXW ? XW_ENGINE_A : isXJShape ? XJ_ENGINE_A : isBW ? BW_ENGINE_A : ENGINE_A
    const jEngY = isNH ? NH_ENGINE_Y : isMG ? MG_ENGINE_Y : isXW ? XW_ENGINE_LO_Y : isXJShape ? XJ_ENGINE_Y : isBW ? BW_ENGINE_Y : ENGINE_Y
    const jEngR = isNH ? NH_ENGINE_R : isMG ? MG_ENGINE_R : isXW ? XW_ENGINE_R : isXJShape ? XJ_ENGINE_R : isBW ? BW_ENGINE_R : ENGINE_R
    const jNozK = isNH ? NH_NOZZLE_K : isMG ? MG_NOZZLE_K : isXW ? XW_NOZZLE_K : isXJShape ? XJ_NOZZLE_K : isBW ? BW_NOZZLE_K : NOZZLE_K
    const jFirstSlice = isNH ? nhFirstSlice : isMG ? mgFirstSlice : isXW ? xwFirstSlice : isTIE ? tieFirstSlice : isXJShape ? xjFirstSlice : isBW ? bwFirstSlice : firstSlice
    const jLidY0 = isXW ? xwLidY0 : isXJShape ? xjLidY0 : isBW ? bwLidY0 : lidY0
    const jLidB0 = isXW ? xwLidB0 : isXJShape ? xjLidB0 : isBW ? bwLidB0 : lidB0
    const jLidB1 = isXW ? xwLidB1 : isXJShape ? xjLidB1 : isBW ? bwLidB1 : lidB1
    const jSeatB = isXW ? XW_SEAT_B : isXJShape ? XJ_SEAT_B : isBW ? BW_SEAT_B : SEAT_B
    const jSeatH = isXW ? XW_SEAT_H : isXJShape ? XJ_SEAT_H : isBW ? BW_SEAT_H : SEAT_H
    const SA = isAF1 ? af1SliceA : isNH ? nhSliceA : isMG ? mgSliceA : isXW ? xwSliceA : isTIE ? tieSliceA : isXJ ? xjSliceA : isSR ? sr71SliceA : isBW ? bwSliceA : sliceA
    const SB = isAF1 ? af1SliceB : isNH ? nhSliceB : isMG ? mgSliceB : isXW ? xwSliceB : isTIE ? tieSliceB : isXJ ? xjSliceB : isSR ? sr71SliceB : isBW ? bwSliceB : sliceB
    const SC = isAF1 ? af1SliceC : isNH ? nhSliceC : isMG ? mgSliceC : isXW ? xwSliceC : isTIE ? tieSliceC : isXJ ? xjSliceC : isSR ? sr71SliceC : isBW ? bwSliceC : sliceC
    const lidUp = !isAF1 && !isTIE && !isNH && !isMG && (!j.glass || j.lid > 0) // the canopy is off or open: its glass is not in its usual place
    const c = vCos
    const s = vSin
    const q = vQ
    const S = vS
    const tn = vTan
    const ax = axes(j)
    const sc = isAF1 ? af1Size() : jetSize()
    // the jet's own axes in view space, per voxel: across the screen (U), into it (V), up (W)
    const rU = (ax.rx * c - ax.ry * s) * sc
    const rV = -(ax.rx * s + ax.ry * c) * sc
    const rW = ax.rz * sc
    const fU = (ax.fx * c - ax.fy * s) * sc
    const fV = -(ax.fx * s + ax.fy * c) * sc
    const fW = ax.fz * sc
    const uU = (ax.ux * c - ax.uy * s) * sc
    const uV = -(ax.ux * s + ax.uy * c) * sc
    const uW = ax.uz * sc
    const dx = j.x - cam.x
    const dy = j.y - cam.y
    const cU = dx * c - dy * s
    const cV = -(dx * s + dy * c)
    const cW = j.z - cam.alt
    // going into the cockpit, the camera moves into the viewed jet, which fades away
    const isViewer = j === camOwnerJet || (!camOwnerJet && index <= 0)
    const fade = isViewer ? jetFade : 1
    if (fade < 0.004) return
    const fading = fade < 1
    const _bg = backdrop
    const den0 = 1 + q * cV
    if (den0 < 0.2) return
    const m0 = S / den0
    const cx = vCx + m0 * cU
    const cy = vCy - m0 * (cW + tn * cV)
    const far = jL * sc * m0 + 40
    if (cx < -far || cy < -far - H || cx > W + far || cy > H + far) return
    // screen steps for one voxel along the wing and along the fuselage, at the jet's centre
    const prx = m0 * rU
    const pry = -m0 * (rW + tn * rV)
    const pfx = m0 * fU
    const pfy = -m0 * (fW + tn * fV)
    const _fb = fb
    const _mk = jetMask
    const _zb = zbuf
    const _jz = jetZ
    // light: which way each half of the jet faces the sun
    const lx = -sunX
    const ly = -sunY
    const lz = 1.1
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz)
    const night = activeTod() === 'night'
    const litAt = night ? 0.74 : 0.9
    const dimAt = night ? 0.4 : 0.66
    const lit = (side) => {
      const nx = ax.ux + side * 0.4 * ax.rx
      const ny = ax.uy + side * 0.4 * ax.ry
      const nz2 = ax.uz + side * 0.4 * ax.rz
      const b = (nx * lx + ny * ly + nz2 * lz) / (ll * Math.sqrt(nx * nx + ny * ny + nz2 * nz2))
      if (typeof j.srvPal === 'number') {
        const sp = srvPals[j.srvPal % srvPals.length]
        return b > litAt ? sp.lit : b < dimAt ? sp.dim : sp.pal
      }
      if (j.megatron) return b > litAt ? megatronPalLit : b < dimAt ? megatronPalDim : megatronPal
      if (j.starscream) return b > litAt ? starscreamPalLit : b < dimAt ? starscreamPalDim : starscreamPal
      if (j.nighthawk) return b > litAt ? nighthawkPalLit : b < dimAt ? nighthawkPalDim : nighthawkPal
      if (j.tie) return b > litAt ? tiePalLit : b < dimAt ? tiePalDim : tiePal
      if (j.foe) return b > litAt ? foePalLit : b < dimAt ? foePalDim : foePal
      if (j.rooster) return b > litAt ? roosterPalLit : b < dimAt ? roosterPalDim : roosterPal
      if (j.af1) return b > litAt ? af1PalLit : b < dimAt ? af1PalDim : af1Pal
      if (j.p2) return b > litAt ? p2PalLit : b < dimAt ? p2PalDim : p2Pal
      if (j.xwing) return b > litAt ? xwingPalLit : b < dimAt ? xwingPalDim : xwingPal
      if (j.xjet) return b > litAt ? xjetPalLit : b < dimAt ? xjetPalDim : xjetPal
      if (j.batwing) return b > litAt ? batwingPalLit : b < dimAt ? batwingPalDim : batwingPal
      return b > litAt ? jetPalLit : b < dimAt ? jetPalDim : jetPal
    }
    const palL = lit(-1)
    const palR = lit(1)
    let x0 = W
    let y0 = H
    let x1 = -1
    let y1 = -1
    // several samples per voxel, more the larger it is drawn, so a turned slice has no pin-holes
    const big = (sc * S) / Math.max(0.2, den0 - q * jL * 0.6 * sc)
    const ns = clamp(Math.ceil(big * 2 - 0.24), 2, 8)
    // … and each voxel is as thick as it is wide: where the slices would come apart on screen (the
    // jet seen from its side, climbing or diving steeply), the gap between one and the next is filled
    const pux = m0 * uU
    const puy = -m0 * (uW + tn * uV)
    const nu = clamp(Math.ceil(Math.hypot(pux, puy) * 1.15), 1, 8)
    let nOff = 0
    for (let i = 0; i < ns; i++) {
      for (let k = 0; k < ns; k++) {
        const oi = (i + 0.5) / ns - 0.5
        const ok = (k + 0.5) / ns - 0.5
        for (let e = 0; e < nu; e++) {
          const ou = (e + 0.5) / nu - 0.5
          offX[nOff] = oi * prx + ok * pfx + ou * pux
          offY[nOff] = oi * pry + ok * pfy + ou * puy
          nOff++
        }
      }
    }
    // slices are drawn from the one farthest from eye level to the nearest, so nearer ones cover
    let eye
    if (q < 1e-6) eye = tn * uW - uV >= 0 ? 1e9 : -1e9
    else eye = (-cU * uU + (-1 / q - cV) * uV + (tn / q - cW) * uW) / (sc * sc)
    for (let y = 0; y < jH; y++) {
      sliceOrder[y] = y
      sliceKey[y] = Math.abs((y - jPivY) * spreadNow - eye)
    }
    for (let i = 1; i < jH; i++) {
      const y = sliceOrder[i]
      const key = sliceKey[y]
      let k = i - 1
      while (k >= 0 && sliceKey[sliceOrder[k]] < key) { sliceOrder[k + 1] = sliceOrder[k]; k-- }
      sliceOrder[k + 1] = y
    }
    const jBoost = typeof j.srvBoost === 'number' ? j.srvBoost : j.p2 ? p2.boost : boost
    const jClimbTilt = typeof j.srvClimbTilt === 'number' ? j.srvClimbTilt : j.p2 ? p2.climbTilt : climbTilt
    const it = j.foe || j.p2 || isAF1 || typeof j.srvPal === 'number' ? 99 : introT - index * 0.25
    const flameOn = !isAF1 && !isTIE && burn > 0.02 && p.afterburner > 0.01 && spreadNow < 2.6
    const flick = 0.82 + 0.18 * Math.sin(time * 47 + index * 2) * Math.sin(time * 31)
    const flameLen = (j.foe && j.megatron) ? flameLength(1.05) * flick : (j.foe && j.starscream) ? flameLength(0.95) * flick : j.foe ? flameLength(0) * flick : flameLength(jBoost) * flick
    const flameWide = 1.15 * (1 + 0.22 * ((j.foe && j.megatron) ? 1.05 : (j.foe && j.starscream) ? 0.95 : j.foe ? 0 : jBoost))
    const behind = vC + vK > 0.5 // seen from behind, the flames sit in front of the whole tail
    const bend = flameBend(j)
    const arch = jClimbTilt * 0.35
    const smooth = !isBW && !isXW && !isTIE && p.flameStyle === 'realistic' && !j.foe && (isViewer || j.p2)
    const activeFlamePal = isBW || isXW ? blueFlamePal : flamePal
    const dropOf = (_y) => 0
    // afterburner, sliced the same way so it stacks with the jet
    const flames = (y, bU, bV, bW, drop) => {
      if (flameLen <= 0.5) return
      const engRows = isXW ? [XW_ENGINE_LO_Y, XW_ENGINE_HI_Y] : [jEngY]
      for (let ri = 0; ri < engRows.length; ri++) {
        const dyv = (y + 0.5 - engRows[ri]) / (jEngR * 1.25)
        if (dyv <= -1 || dyv >= 1) continue
        const prof = Math.sqrt(1 - dyv * dyv)
        for (let e = -1; e <= 1; e += 2) {
          for (let t = 0; t < flameLen; t += 0.5) {
            const u = t / flameLen
            const rad = jEngR * flameWide * Math.pow(1 - u, 0.75) * prof * (0.9 + 0.2 * Math.sin(t * 1.9 - time * 40 + e))
            if (rad < 0.2) continue
            const b = jPivK - jNozK - t
            // the plume trails round the inside of a turn, and along the arc of a climb or dive
            const curl = (t * t) / flameLen
            const swing = bend * curl
            const lift = arch * curl
            for (let a = -rad; a <= rad; a += 0.5) {
              const aa = e * jEngA + a + swing
              const V = bV + aa * rV + b * fV + lift * uV
              const den = 1 + q * V
              if (den < 0.2) continue
              const m = S / den
              const heat = u * 0.9 + (Math.abs(a) / (rad + 0.01)) * 0.55 + Math.abs(dyv) * 0.3 - 0.16 * jBoost
              const col = activeFlamePal[heat < 0.28 ? 0 : heat < 0.5 ? 1 : heat < 0.75 ? 2 : heat < 1.0 ? 3 : heat < 1.25 ? 4 : 5]
              const fx = Math.round(vCx + m * (bU + aa * rU + b * fU + lift * uU))
              const fy = Math.round(vCy - m * (bW + aa * rW + b * fW + lift * uW + tn * V) + drop)
              const size = Math.max(1, Math.ceil(m * sc * 0.55))
              const deep = Math.max(size, Math.ceil(Math.abs(puy) * (m / m0) * 1.1)) // (as tall as the gap to the next slice of it)
              for (let yy = fy - ((deep - size) >> 1); yy < fy + size + ((deep - size + 1) >> 1); yy++) {
                for (let xx = fx; xx < fx + size; xx++) {
                  if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
                  const at = yy * W + xx
                  if (_zb[at] < V - 1) continue
                  if (fading && _mk[at] === 0) _bg[at] = _fb[at]
                  _fb[at] = col
                  _mk[at] = 2 // flame: never outlined
                  if (V < _jz[at]) _jz[at] = V
                }
              }
              if (fx < x0) x0 = fx
              if (fx + size > x1) x1 = fx + size
              if (fy < y0) y0 = fy
              if (fy + size > y1) y1 = fy + size
            }
          }
        }
      }
    }
    // a smooth flame is only measured here: where its nozzle, a point straight behind it and its
    // tip (which swings out in a turn) fall in the frame, and how much of it the world hides
    const smoothFlames = () => {
      // (the fire flickers by itself, so its length is held much steadier than the pixel flames')
      const L = flameLength(jBoost) * (0.94 + 0.3 * (flick - 0.82)) * FLAME_GROW
      const wide = jEngR * (1 + 0.12 * jBoost) * 1.5
      const show = fade * (isViewer ? 1 - cockpitIn() : 1)
      if (L <= 0.6 || show < 0.01) return
      const hgt = (jEngY - 0.5 - jPivY) * spreadNow
      const bU = cU + hgt * uU
      const bV = cV + hgt * uV
      const bW = cW + hgt * uW
      for (let e = -1; e <= 1; e += 2) {
        if (flameOut.count >= FLAME_MAX) return
        const o = flameOut.count * FLAME_F
        let inView = true
        let mA = 0
        let mC = 0
        for (let n = 0; n < 3; n++) {
          const curl = n === 2 ? L : 0
          const aa = e * jEngA + bend * curl
          const b = jPivK - jNozK - n * 0.5 * L
          const lift = arch * curl
          const V = bV + aa * rV + b * fV + lift * uV
          const den = 1 + q * V
          if (den < 0.2) { inView = false; break }
          const m = S / den
          flameData[o + n * 2] = vCx + m * (bU + aa * rU + b * fU + lift * uU)
          flameData[o + n * 2 + 1] = vCy - m * (bW + aa * rW + b * fW + lift * uW + tn * V)
          flameV[n] = V
          if (n === 0) mA = m
          else if (n === 2) mC = m
        }
        if (!inView) continue
        const rad = wide * sc * mA
        const slot = ((viewerPass * 6 + (j.p2 ? 4 : index < 0 ? 2 : index % 3)) * 2 + (e > 0 ? 1 : 0)) % FLAME_MAX
        for (let n = 0; n < 3; n++) {
          const mid = n === 1
          const px = mid ? 0.25 * flameData[o] + 0.5 * flameData[o + 2] + 0.25 * flameData[o + 4] : flameData[o + n * 2]
          const py = mid ? 0.25 * flameData[o + 1] + 0.5 * flameData[o + 3] + 0.25 * flameData[o + 5] : flameData[o + n * 2 + 1]
          const V = mid ? 0.25 * flameV[0] + 0.5 * flameV[1] + 0.25 * flameV[2] : flameV[n]
          let open = 0
          for (let k = 0; k < 5; k++) {
            const xx = Math.round(px + (k === 1 ? -rad : k === 2 ? rad : 0))
            const yy = Math.round(py + (k === 3 ? -rad : k === 4 ? rad : 0))
            if (xx < 0 || yy < 0 || xx >= W || yy >= H || _zb[yy * W + xx] >= V - 1) open++
          }
          // eased, so a flame slips behind a cloud rather than blinking out
          const at = slot * 3 + n
          flameSeen[at] += (open / 5 - flameSeen[at]) * 0.3
          flameData[o + 10 + n] = flameSeen[at]
        }
        flameData[o + 6] = rad
        flameData[o + 7] = mC / mA
        flameData[o + 8] = jBoost
        flameData[o + 9] = show
        flameData[o + 13] = slot
        flameData[o + 14] = clamp(p.afterburner, 0, 1)
        flameData[o + 15] = L / wide
        flameOut.count++
      }
    }
    const af1Blk = isAF1 && (p.af1PixelSize | 0) > 1 ? Math.min(12, p.af1PixelSize | 0) : 0
    for (let n = 0; n < jH; n++) {
      const y = sliceOrder[n]
      const cnt = SC[y].length
      if (cnt === 0) continue
      const drop = dropOf(y)
      if (drop !== drop) continue
      const hgt = (y - jPivY) * spreadNow
      const bU = cU + hgt * uU
      const bV = cV + hgt * uV
      const bW = cW + hgt * uW
      const A = SA[y]
      const B = SB[y]
      const C = SC[y]
      for (let v = 0; v < cnt; v++) {
        const a = A[v]
        const b = B[v]
        if (lidUp && (C[v] - 1) >> 4 === 2) continue
        const V = bV + a * rV + b * fV
        const den = 1 + q * V
        if (den < 0.2) continue
        const m = S / den
        const col = a < 0 ? palL[C[v]] : palR[C[v]]
        const px = vCx + m * (bU + a * rU + b * fU)
        const py = vCy - m * (bW + a * rW + b * fW + tn * V) + drop
        const k = m / m0
        let x = 0
        let yy = 0
        if (af1Blk > 1) {
          let lastBx = -99999
          let lastBy = -99999
          for (let o = 0; o < nOff; o++) {
            const sx = Math.round(px + offX[o] * k)
            const sy = Math.round(py + offY[o] * k)
            const bx = Math.floor(sx / af1Blk) * af1Blk
            const by = Math.floor(sy / af1Blk) * af1Blk
            if (bx === lastBx && by === lastBy) continue
            lastBx = bx
            lastBy = by
            const ex = Math.min(W - 1, bx + af1Blk - 1)
            const ey = Math.min(H - 1, by + af1Blk - 1)
            const sx0 = Math.max(0, bx)
            const sy0 = Math.max(0, by)
            if (sx0 > ex || sy0 > ey) continue
            for (let byy = sy0; byy <= ey; byy++) {
              let at = byy * W + sx0
              for (let bxx = sx0; bxx <= ex; bxx++, at++) {
                if (_zb[at] < V - 1) continue
                if (fading && _mk[at] === 0) _bg[at] = _fb[at]
                _fb[at] = col
                _mk[at] = 1
                if (V < _jz[at]) _jz[at] = V
              }
            }
            if (sx0 < x0) x0 = sx0
            if (ex > x1) x1 = ex
            if (sy0 < y0) y0 = sy0
            if (ey > y1) y1 = ey
          }
        } else {
          for (let o = 0; o < nOff; o++) {
            x = Math.round(px + offX[o] * k)
            yy = Math.round(py + offY[o] * k)
            if (x < 0 || yy < 0 || x >= W || yy >= H) continue
            const at = yy * W + x
            if (_zb[at] < V - 1) continue // a hill or a cloud is in front
            if (fading && _mk[at] === 0) _bg[at] = _fb[at]
            _fb[at] = col
            _mk[at] = 1
            if (V < _jz[at]) _jz[at] = V
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (yy < y0) y0 = yy
            if (yy > y1) y1 = yy
          }
        }
      }
      if (flameOn && !smooth && !behind) flames(y, bU, bV, bW, drop)
    }
    if (flameOn && smooth) smoothFlames()
    if (flameOn && !smooth && behind) {
      for (let y = 0; y < jH; y++) {
        const drop = dropOf(y)
        if (drop !== drop) continue
        const hgt = (y - jPivY) * spreadNow
        flames(y, cU + hgt * uU, cV + hgt * uV, cW + hgt * uW, drop)
      }
    }
    // the canopy standing open: its glass, swung up about its back edge
    if (!isAF1 && !isNH && !isMG && j.glass && j.lid > 0) {
      const th = j.lid * 1.15
      const ct = Math.cos(th)
      const st = Math.sin(th)
      // the pilot, if he is in this jet (or falling into it) and its raised canopy is nearer the
      // camera than he is: he goes in first, and the glass over him
      const half = (jLidB1 - jLidB0) / 2
      const glaze = Math.round(150 + 106 * (1 - j.lid) * (1 - j.lid)) // (clear while it is up; as it shuts, the sky on it hides him)
      const lidV = cV + (jLidY0 - jPivY + half * st) * uV + (jLidB0 + half * ct) * fV
      const seatV = cV + (jSeatH + 0.5) * uV + jSeatB * fV
      if (j === jets[0] && !isMp() && !fading && (ej === EJ_DROP || ej === EJ_SEAL) && vK <= 0.2 && lidV < seatV) {
        pilotAboard(_mk)
        if (painter.right >= painter.left) {
          x0 = Math.min(x0, Math.max(0, painter.left))
          y0 = Math.min(y0, Math.max(0, painter.top))
          x1 = Math.max(x1, Math.min(W - 1, painter.right))
          y1 = Math.max(y1, Math.min(H - 1, painter.bottom))
        }
      }
      for (let y = jLidY0; y < jH; y++) {
        const A = SA[y]
        const B = SB[y]
        const C = SC[y]
        for (let v = 0; v < C.length; v++) {
          if ((C[v] - 1) >> 4 !== 2) continue
          const db = B[v] - jLidB0
          const dh = y - jLidY0
          const a = A[v]
          const b = jLidB0 + db * ct - dh * st
          const hgt = (jLidY0 - jPivY + db * st + dh * ct) * spreadNow
          const V = cV + hgt * uV + a * rV + b * fV
          const den = 1 + q * V
          if (den < 0.2) continue
          const m = S / den
          const col = a < 0 ? palL[C[v]] : palR[C[v]]
          const frame = ((C[v] - 1) & 15) <= 1
          const px = vCx + m * (cU + hgt * uU + a * rU + b * fU)
          const py = vCy - m * (cW + hgt * uW + a * rW + b * fW + tn * V)
          const k = m / m0
          let x = 0
          let yy = 0
          for (let o = 0; o < nOff; o++) {
            x = Math.round(px + offX[o] * k)
            yy = Math.round(py + offY[o] * k)
            if (x < 0 || yy < 0 || x >= W || yy >= H) continue
            const at = yy * W + x
            if (_zb[at] < V - 1) continue
            if (fading && _mk[at] === 0) _bg[at] = _fb[at]
            // its frame is solid; the glass itself is seen through (once: a pixel is glazed one pane deep)
            if (frame) { _fb[at] = col; _mk[at] = 1 } else if (_mk[at] !== 5) { _fb[at] = blend(_fb[at], col, glaze); _mk[at] = 5 }
            if (V < _jz[at]) _jz[at] = V
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (yy < y0) y0 = yy
            if (yy > y1) y1 = yy
          }
        }
      }
    }
    // a dark 1 px outline around the whole stack, so it reads over any ground
    if (x1 >= x0 && y1 >= y0) {
      x0 = Math.max(1, x0 - 4)
      y0 = Math.max(1, y0 - 4)
      x1 = Math.min(W - 2, x1 + 4)
      y1 = Math.min(H - 2, y1 + 4)
      const writeZ = !fading || fade >= 0.5
      for (let yy = y0; yy <= y1; yy++) {
        let o = yy * W + x0
        for (let x = x0; x <= x1; x++, o++) {
          if (fading) {
            // let what was behind show through
            if (_mk[o] !== 0) {
              const bg = _bg[o]
              const fg = _fb[o]
              const k = (fade * 256) | 0
              const r = ((bg & 255) * (256 - k) + (fg & 255) * k) >> 8
              const g = (((bg >> 8) & 255) * (256 - k) + ((fg >> 8) & 255) * k) >> 8
              const b = (((bg >> 16) & 255) * (256 - k) + ((fg >> 16) & 255) * k) >> 8
              _fb[o] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
              if (writeZ) {
                const dv = _jz[o] < 1e8 ? _jz[o] : cV
                if (dv < _zb[o]) _zb[o] = dv
              }
            }
          } else {
            if (_mk[o] !== 0) {
              const dv = _jz[o] < 1e8 ? _jz[o] : cV
              if (dv < _zb[o]) _zb[o] = dv
            } else if (((_mk[o - 1] | _mk[o + 1] | _mk[o - W] | _mk[o + W]) & 1) === 1 && _zb[o] >= cV - 2) {
              _fb[o] = outlineCol
              if (cV < _zb[o]) _zb[o] = cV
            }
          }
        }
      }
      for (let yy = y0 - 1; yy <= y1 + 1; yy++) {
        _mk.fill(0, yy * W + x0 - 1, yy * W + x1 + 2)
        _jz.fill(1e9, yy * W + x0 - 1, yy * W + x1 + 2)
      }
    }
  }

  // ── the cockpit view
  //
  // The world is drawn on a larger square sheet and then turned, so the horizon tilts as the
  // jet banks. On top of that come the head-up display, the canopy frame and the instruments.

  /** turn the square sheet by the camera's roll into the frame */
  function turnSheet() {
    const c = Math.cos(vRoll)
    const s = Math.sin(vRoll)
    const half = sheetSide >> 1
    const cx = W >> 1
    const _fb = fb
    const _sh = sheet
    const side = sheetSide
    for (let y = 0; y < H; y++) {
      const dy = y - turnY
      let sx = half - c * cx - s * dy + 0.5
      let sy = half - s * cx + c * dy + 0.5
      let o = y * W
      for (let x = 0; x < W; x++, o++, sx += c, sy += s) _fb[o] = _sh[(sy | 0) * side + (sx | 0)]
    }
  }

  // the cockpit's fixed metalwork is painted once per size and colour scheme
  function cockpitArt() {
    if (!cockpit || cockpit.W !== W || cockpit.H !== H) {
      const lead = jets[0]
      const pal = camOwnerJet === p2.jet
        ? p2Pal
        : lead?.xwing ? xwingPal
        : lead?.tie ? tiePal
        : lead?.nighthawk ? nighthawkPal
        : lead?.megatron ? megatronPal
        : lead?.starscream ? starscreamPal
        : lead?.xjet ? xjetPal
        : lead?.batwing ? batwingPal
        : jetPal
      const body = []
      const hot = []
      for (let t = 0; t < 9; t++) body.push(pal[1 + t])
      for (let t = 0; t < 6; t++) hot.push(pal[17 + t])
      cockpit = buildCockpit(W, H, { body, hot })
    }
    return cockpit
  }
  const radarLand = (right, ahead) => {
    const lead = pilotAt()
    const sn = Math.sin(lead.yaw)
    const cs = Math.cos(lead.yaw)
    const m = matAt(lead.x + right * cs + ahead * sn, lead.y + right * sn - ahead * cs)
    return m >= 12 ? 3 : m >= 4 ? 2 : m >= 2 ? 1 : 0
  }
  const blips = []
  function drawCockpitView() {
    const lead = pilotAt()
    // the panel and the hoop slide into place over the later part of the move
    const inPlace = cockpitIn()
    if (inPlace <= 0) return
    const h = clamp((vK - 0.72) / 0.28, 0, 1)
    const sn = Math.sin(lead.yaw)
    const cs = Math.cos(lead.yaw)
    blips.length = 0
    for (let i = 1; i < jets.length; i++) {
      const ex = jets[i].x - lead.x
      const ey = jets[i].y - lead.y
      blips.push(ex * cs + ey * sn, ex * sn - ey * cs)
    }
    for (const f of foes) {
      if (f.state !== 0) continue
      const ex = f.j.x - lead.x
      const ey = f.j.y - lead.y
      blips.push(ex * cs + ey * sn, ex * sn - ey * cs)
    }
    if (onlineMode === 'server') {
      for (const sp of srvPlayers) {
        if (!sp.alive || sp.ghost || sp.jet.away) continue
        const ex = sp.jet.x - lead.x
        const ey = sp.jet.y - lead.y
        blips.push(ex * cs + ey * sn, ex * sn - ey * cs)
      }
    } else if (isLocalMp()) {
      const rival = camOwnerJet === p2.jet ? (mpP1Alive ? jets[0] : null) : (p2.alive ? p2.jet : null)
      if (rival) {
        const ex = rival.x - lead.x
        const ey = rival.y - lead.y
        blips.push(ex * cs + ey * sn, ex * sn - ey * cs)
      }
    }
    if (heli.active && heli.state !== 'down' && heli.state !== 'dead') {
      const ex = heli.x - lead.x
      const ey = heli.y - lead.y
      blips.push(ex * cs + ey * sn, ex * sn - ey * cs)
    }
    // where the sun is from the seat: to one side or the other, ahead or behind
    const tod = activeTod()
    const sl = Math.sqrt(sunX * sunX + sunY * sunY) || 1
    const sunFront = (-sunX * sn + sunY * cs) / sl
    const sunSide = (-sunX * cs - sunY * sn) / sl
    drawCockpit(fb, cockpitArt(), {
      time,
      inPlace,
      hud: h * h * (3 - 2 * h),
      roll: vRoll,
      pitch: lead.pitch,
      heading: lead.yaw,
      speed: speedNow,
      speedMax: p.speed * clamp(p.boost, 1, 5) * 1.08,
      alt: lead.z,
      altMax: Math.max(p.altitude, clamp(p.ceiling, 20, 6000)),
      climb: clamp(climbTilt / 0.5, -1, 1),
      turn: clamp(lead.yawRate / Math.max(0.1, p.agility), -1, 1),
      boost,
      pivotY,
      horizonY: vCy,
      focal: vS / vQ,
      // the head sways with the flying, and shudders while the thrusters are open
      headX,
      headY: headY + (boost > 0.2 ? ((((time * 30) | 0) & 1) - 0.5) * 1.5 * boost : 0),
      // light pours over the pilot's shoulder with the sun behind; the hood shades the panel with it ahead
      sunSide,
      sunReach: 0.72 - 0.28 * sunFront,
      sunColor: tod === 'sunset' ? SUN_SUNSET : tod === 'night' ? SUN_NIGHT : SUN_DAY,
      sunPower: tod === 'sunset' ? 1.1 : tod === 'night' ? 0.45 : 1,
      land: radarLand,
      blips,
      jet: camOwnerJet !== p2.jet && jets[0]?.xwing ? xwTop
        : camOwnerJet !== p2.jet && jets[0]?.tie ? tieTop
        : camOwnerJet !== p2.jet && jets[0]?.nighthawk ? nhTop
        : camOwnerJet !== p2.jet && jets[0]?.megatron ? mgTop
        : camOwnerJet !== p2.jet && jets[0]?.xjet ? xjTop
        : camOwnerJet !== p2.jet && isSr71(jets[0]) ? sr71Top
        : camOwnerJet !== p2.jet && jets[0]?.batwing ? bwTop
        : jetTop,
    })
  }

  function renderPass(viewerIdx) {
    if (W === 0) return
    updateView()
    frameH = H
    const flameStart = flameOut.count
    aboardDone = false
    // in the cockpit the view rolls with the jet, so the world goes onto the square sheet first
    const rolled = vK > 0 || vRoll !== 0
    const w0 = W
    const h0 = H
    const f0 = fb
    const c0 = colY
    const m0 = jetMask
    const z0 = zbuf
    const b0 = backdrop
    const y0 = vCy
    if (rolled) {
      W = sheetSide
      H = sheetSide
      fb = sheet
      colY = sheetColY
      jetMask = sheetMask
      zbuf = sheetZ
      backdrop = sheetBackdrop
      const half = sheetSide >> 1
      vCx = half
      turnY = clamp(Math.round(pivotY * vK + y0 * (1 - vK)), 0, h0)
      vCy = half + (y0 - turnY)
      // only the part of the sheet the turned frame can see is drawn
      const c = Math.abs(Math.cos(vRoll))
      const s = Math.abs(Math.sin(vRoll))
      colLo = Math.max(0, half - Math.ceil(c * (w0 / 2) + s * Math.max(turnY, h0 - turnY)) - 2)
      colHi = Math.min(sheetSide, half + Math.ceil(c * (w0 / 2) + s * Math.max(turnY, h0 - turnY)) + 2)
      // (the frame may be turned right over, so either end of it may be on either side of the pivot)
      const tall = Math.max(turnY, h0 - turnY)
      rowLo = Math.max(0, half - Math.ceil(c * tall + s * (w0 / 2)) - 2)
      rowHi = Math.min(sheetSide, half + Math.ceil(c * tall + s * (w0 / 2)) + 2)
    } else {
      colLo = 0
      colHi = W
      rowLo = 0
      rowHi = H
    }
    drawWorld()
    drawSky()
    drawTrails()
    drawWake()
    drawSmoke()
    // far jets first
    drawWreckage()
    if (wreck) drawJet(wreck, -1, viewerIdx)
    if (isLocalMp() && p2.wreck) drawJet(p2.wreck, -1, viewerIdx)
    const order = jets.map((j, i) => ({ j, i, d: (j.x - cam.x) * vSin + (j.y - cam.y) * vCos }))
    if (onlineMode === 'server') {
      for (let si = 0; si < srvPlayers.length; si++) {
        const sp = srvPlayers[si]
        if (sp.alive && !sp.ghost && !sp.jet.away) {
          order.push({ j: sp.jet, i: 10 + si, d: (sp.jet.x - cam.x) * vSin + (sp.jet.y - cam.y) * vCos })
        }
      }
    } else if (isLocalMp() && p2.alive && !p2.jet.away) {
      order.push({ j: p2.jet, i: 10, d: (p2.jet.x - cam.x) * vSin + (p2.jet.y - cam.y) * vCos })
    }
    for (let i = 0; i < foes.length; i++) {
      const j = foes[i].j
      if (foes[i].state < 2) order.push({ j, i: 3 + i, d: (j.x - cam.x) * vSin + (j.y - cam.y) * vCos })
    }
    if (roosterAlive && roosterJet) order.push({ j: roosterJet, i: 99, d: (roosterJet.x - cam.x) * vSin + (roosterJet.y - cam.y) * vCos })
    if (nighthawkAlive && nighthawkJet) order.push({ j: nighthawkJet, i: 98, d: (nighthawkJet.x - cam.x) * vSin + (nighthawkJet.y - cam.y) * vCos })
    if (af1Alive && af1Jet) order.push({ j: af1Jet, i: 100, d: (af1Jet.x - cam.x) * vSin + (af1Jet.y - cam.y) * vCos })
    if (heli.active && heli.state !== 'dead') order.push({ j: heli, i: 101, d: (heli.x - cam.x) * vSin + (heli.y - cam.y) * vCos })
    if (godzilla.active && godzilla.state !== 'dead') order.push({ j: godzilla, i: 102, d: (godzilla.x - cam.x) * vSin + (godzilla.y - cam.y) * vCos })
    if (kingKong.active && kingKong.state !== 'dead') order.push({ j: kingKong, i: 103, d: (kingKong.x - cam.x) * vSin + (kingKong.y - cam.y) * vCos })
    drawFlares()
    drawSamSites()
    order.sort((a, b) => a.d - b.d)
    for (const e of order) {
      if (e.i === 101) drawHelicopter()
      else if (e.i === 102) drawGodzilla()
      else if (e.i === 103) drawKingKong()
      else drawJet(e.j, e.i, viewerIdx)
    }
    drawAtomicBreath()
    drawWeapons()
    drawPilot()
    weatherFx.draw({
      W,
      H,
      N,
      NM,
      fb,
      zbuf,
      camX: cam.x,
      camY: cam.y,
      camZ: cam.alt,
      followX: follow.x,
      followY: follow.y,
      cAlt: cloudAltNow(),
      weather: activeWeather(),
      cityOn: isCityWorld(),
      time,
      vK,
      groundAt,
      matAt,
      project,
      getPrX: () => prX,
      getPrY: () => prY,
      getPrM: () => prM,
      getPrV: () => prV,
      pack,
      blend,
      thread: (x0, y0, x1, y1, col, V, alpha = 256) => thread(x0, y0, x1, y1, col, V, alpha),
    })
    drawSights(!rolled, viewerIdx)
    drawRoosterSight(!rolled)
    drawNighthawkSight(!rolled)
    drawAF1Sight(!rolled)
    drawHeliSight(!rolled, viewerIdx)
    drawMonsterSights(!rolled)
    if (rolled) {
      W = w0
      H = h0
      fb = f0
      colY = c0
      jetMask = m0
      zbuf = z0
      backdrop = b0
      vCx = W >> 1
      vCy = y0
      turnSheet()
      // the smooth flames were placed on the sheet: turn them with it
      const half = sheetSide >> 1
      const rc = Math.cos(vRoll)
      const rs = Math.sin(vRoll)
      for (let i = flameStart; i < flameOut.count; i++) {
        for (let n = 0; n < 3; n++) {
          const o = i * FLAME_F + n * 2
          const dx = flameData[o] - half
          const dy = flameData[o + 1] - half
          flameData[o] = (W >> 1) + rc * dx + rs * dy
          flameData[o + 1] = turnY - rs * dx + rc * dy
        }
      }
      // from the seat, cloud streams past the glass while the jet is in one (the cockpit is drawn over it)
      if (mist > 0.01 && vK > 0.5) {
        const k = Math.round(215 * mist * (0.85 + 0.15 * Math.sin(time * 23)))
        for (let o = 0; o < W * H; o++) fb[o] = blend(fb[o], MIST, k)
      }
      drawCockpitView()
    }
    drawThreat()
    // the finish: an explosion's flash, glow, colour, darkened corners, grain
    look.bloom = p.bloom
    look.vivid = p.vivid + 0.35 * slowAmt
    look.vignette = p.vignette + 0.6 * slowAmt
    look.grain = p.grain
    look.flash = clamp(Math.max(flash, weatherFx.stormFlash * 0.45) * clamp(p.flash, 0, 1), 0, 1)
    post.apply(fb, W, H, look)
  }

  function render() {
    if (fullW === 0 && W === 0) return bytes
    flameOut.count = 0
    if (!isSplit()) {
      W = fullW
      H = fullH
      fb = fullFb
      pivotY = Math.round(H * 0.34)
      camOwnerJet = null
      renderPass(0)
      return fullBytes
    }
    const leftW = Math.max(4, Math.floor((fullW - 2) / 2))
    const rightW = Math.max(4, fullW - 2 - leftW)
    const divCol = pack(14, 18, 28)

    // Viewport 1 (left): Player 1
    W = leftW
    H = fullH
    fb = vpFb
    pivotY = Math.round(H * 0.34)
    camOwnerJet = null
    renderPass(0)
    for (let y = 0; y < fullH; y++) {
      fullFb.set(vpFb.subarray(y * leftW, y * leftW + leftW), y * fullW)
      fullFb[y * fullW + leftW] = divCol
      fullFb[y * fullW + leftW + 1] = divCol
    }

    // Viewport 2 (right): Player 2
    const p2FlameStart = flameOut.count
    withP2View(() => {
      W = rightW
      H = fullH
      fb = vpFb
      pivotY = Math.round(H * 0.34)
      renderPass(1)
    })
    for (let i = p2FlameStart; i < flameOut.count; i++) {
      for (let n = 0; n < 3; n++) {
        flameData[i * FLAME_F + n * 2] += leftW + 2
      }
    }
    for (let y = 0; y < fullH; y++) {
      fullFb.set(vpFb.subarray(y * rightW, y * rightW + rightW), y * fullW + leftW + 2)
    }

    // Restore P1 viewport dimensions for pointer mapping and next step
    W = leftW
    H = fullH
    fb = vpFb
    pivotY = Math.round(H * 0.34)
    camOwnerJet = null
    return fullBytes
  }

  function resetMpMatch() {
    mpWinner = 0
    kills = 0
    deaths = 0
    streak = 0
    af1Hp = af1HullMax()
    eagleOutcome = 'active'
    eagleKills = 0
    eagleDuration = af1FlightDuration()
    eagleTimeLeft = eagleDuration
    p2.kills = 0
    p2.deaths = 0
    mpP1Alive = true
    mpP1RespawnT = 0
    p2.alive = true
    p2.respawnT = 0
    hull = HULL
    hullT = 99
    p2.hull = HULL
    p2.hullT = 99
    truce = 3
    p2.truce = 3
    safeT = 1.5
    p2.safeT = 1.5
    slowT = 0
    slowAmt = 0
    counterT = 0
    volley = 0
    p2.counterT = 0
    p2.volley = 0
    lockOn = -1
    lockP2 = false
    lockHeli = false
    lockGz = false
    lockKong = false
    lockT = 0
    p2.lockOn = -1
    p2.lockP1 = false
    p2.lockHeli = false
    p2.lockT = 0
    wreck = null
    p2.wreck = null
    boom.on = false
    p2.boom.on = false
    firing = false
    p2.firing = false
    p2.warn = false
    p2.inCloud = false
    p2.spray = 0
    p2.foeGun = 0
    foeGun = 0
    warn = false
    inCloud = false
    spray = 0
    flareSets = FLARE_SETS
    flareLoad = 0
    flareDue = 0
    p2.flareSets = FLARE_SETS
    p2.flareLoad = 0
    p2.flareDue = 0
    for (const f of flares) f.on = false
    for (const f of p2.flares) f.on = false
    for (const f of enemyFlares) f.on = false
    for (const m of missiles) m.on = false
    for (const m of inbound) m.on = false
    for (const m of samInbound) m.on = false
    for (const b of blasts) b.on = false
    boom.on = false
    p2.boom.on = false
    wreck = null
    p2.wreck = null
    debris.fill(-1)
    smoke.fill(-1e9)
    shots.fill(-1e9)
    cases.fill(-1e9)
    heard.length = 0
    rearm()
    rearmP2()

    // Position P1 and P2 ~560 units apart facing each other over spawn
    const baseYaw = 0.85
    const alt1 = Math.max(p.altitude, groundAt(spawnX, spawnY) + 60)
    jets = [applyPlayerModelToJet(makeJet(spawnX, spawnY, alt1, baseYaw))]
    jets[0].vx = Math.sin(baseYaw) * p.speed
    jets[0].vy = -Math.cos(baseYaw) * p.speed
    ej = EJ_FLY
    burning = false
    boost = 0
    speedEase = 1
    energy = 1
    climbV = 0
    climbTilt = 0
    climbCmd = 0
    climbNow = 0
    diveHold = 0
    flipping = false
    camSpin = 0
    shake = 0
    flash = 0
    mist = 0
    cine = 0
    wide = 0
    near = 0
    rig = 0
    handed = 0
    centred = 0
    chute.on = false
    wChase.fill(viewTarget === 1 ? 1 : 0)
    wCock.fill(viewTarget === 2 ? 1 : 0)
    vC = wChase[2]
    vK = wCock[2]
    cam.x = follow.x = spawnX
    cam.y = follow.y = spawnY
    cam.alt = follow.alt = alt1
    cam.yaw = -baseYaw * clamp(p.cameraFollow, 0, 1)
    chaseYaw = -baseYaw
    yawDiff = wrapAngle(chaseYaw - cam.yaw)

    const px2 = spawnX + Math.sin(baseYaw) * 560
    const py2 = spawnY - Math.cos(baseYaw) * 560
    const alt2 = Math.max(p.altitude, groundAt(px2, py2) + 60)
    const yaw2 = wrapAngle(baseYaw + Math.PI)
    p2.jet = makeJet(px2, py2, alt2, yaw2)
    p2.jet.p2 = true
    p2.jet.vx = Math.sin(yaw2) * p.speed
    p2.jet.vy = -Math.cos(yaw2) * p.speed
    p2.burning = false
    p2.boost = 0
    p2.speedEase = 1
    p2.energy = 1
    p2.climbV = 0
    p2.climbTilt = 0
    p2.climbCmd = 0
    p2.climbNow = 0
    p2.diveHold = 0
    p2.flipping = false
    p2.camFix = 0
    p2.camFloor = 0
    p2.mist = 0
    p2.camSpin = 0
    p2.shake = 0
    p2.flash = 0
    p2.viewTarget = viewTarget
    p2.wChase.fill(p2.viewTarget === 1 ? 1 : 0)
    p2.wCock.fill(p2.viewTarget === 2 ? 1 : 0)
    p2.vC = p2.wChase[2]
    p2.vK = p2.wCock[2]
    p2.cam.x = p2.follow.x = px2
    p2.cam.y = p2.follow.y = py2
    p2.cam.alt = p2.follow.alt = alt2
    p2.cam.yaw = -yaw2 * clamp(p.cameraFollow, 0, 1)
    p2.chaseYaw = -yaw2
    p2.yawDiff = wrapAngle(p2.chaseYaw - p2.cam.yaw)
    introT = 99
    burn = 1
    updateView()
    withP2View(() => { updateView() })
    syncWingmen()
    syncRooster()
    syncNighthawk()
    clearMegatron(true)
    syncAF1()
    syncHeli(true)
    syncFoes()
  }

  function resetSoloMatch() {
    const hadSpecial = batwing || xjet
    batwing = false
    xjet = false
    cockpit = null
    if (hadSpecial) rebuildPalettes()
    mpWinner = 0
    mpP1Alive = true
    mpP1RespawnT = 0
    mpP1CounterIsP2 = false
    mpP1VolleyP2 = false
    kills = 0
    deaths = 0
    streak = 0
    clearRooster(true)
    clearNighthawk(true)
    clearStarscream(true)
    clearMegatron(true)
    af1Hp = af1HullMax()
    eagleDuration = af1FlightDuration()
    eagleTimeLeft = eagleDuration
    eagleOutcome = 'active'
    eagleKills = 0
    af1HitT = 99
    af1Hits = 0
    hull = HULL
    hullT = 99
    truce = 3
    safeT = 1.5
    slowT = 0
    slowAmt = 0
    counterT = 0
    volley = 0
    lockOn = -1
    lockP2 = false
    lockHeli = false
    lockGz = false
    lockKong = false
    lockT = 0
    foeGun = 0
    warn = false
    inCloud = false
    spray = 0
    mist = 0
    firing = false
    burning = false
    flareSets = FLARE_SETS
    flareLoad = 0
    flareDue = 0

    p2.alive = false
    p2.respawnT = 0
    p2.firing = false
    p2.burning = false
    p2.warn = false
    p2.inCloud = false
    p2.spray = 0
    p2.foeGun = 0
    p2.mist = 0
    p2.camFix = 0
    p2.camFloor = 0
    p2.wreck = null
    p2.boom.on = false
    p2.lockP1 = false
    p2.lockHeli = false
    p2.lockOn = -1
    p2.lockT = 0
    p2.counterT = 0
    p2.volley = 0
    for (const f of p2.flares) f.on = false

    for (const f of flares) f.on = false
    for (const f of enemyFlares) f.on = false
    for (const m of missiles) m.on = false
    for (const m of inbound) m.on = false
    for (const m of samInbound) m.on = false
    for (const b of blasts) b.on = false
    shots.fill(-1e9)
    cases.fill(-1e9)
    heard.length = 0
    rearm()

    resetFlight()
    introT = 99
    burn = 1
    wChase.fill(viewTarget === 1 ? 1 : 0)
    wCock.fill(viewTarget === 2 ? 1 : 0)
    vC = wChase[2]
    vK = wCock[2]
    syncWingmen()
    syncRooster()
    syncNighthawk()
    syncAF1()
    syncHeli(true)
    syncGodzilla(true)
    syncKingKong(true)
    clearStarscream(true)
    clearMegatron(true)
    syncFoes()
  }

  function stepServerView(dt, real) {
    const sc = jetSize()
    introT += dt
    pointerIdle += dt
    if (holding) holdT += dt
    if (!cockpit && W > 0) {
      cockpitDue -= dt
      if (cockpitDue <= 0) cockpitArt()
    }
    muzzleL = Math.max(0, muzzleL - dt * 14)
    muzzleR = Math.max(0, muzzleR - dt * 14)
    shake = Math.max(0, shake - dt * 2.2)
    flash = Math.max(0, flash - dt * 3.8)
    foeGun *= Math.exp(-dt * 12)
    spreadNow += (p.spread - spreadNow) * (1 - Math.exp(-dt * 11))

    const recordTrail = (j) => {
      const ddx = j.x - j.lastTrailX
      const ddy = j.y - j.lastTrailY
      if (ddx * ddx + ddy * ddy > 6.25) {
        j.lastTrailX = j.x
        j.lastTrailY = j.y
        const ax = axes(j)
        const isXW = !!j.xwing
        const isTIE = !!j.tie
        const isNH = !!j.nighthawk
        const isMG = !!j.megatron
        const isBW = !!j.batwing
        const isXJ = !!(j.xjet || isSr71(j))
        const wtA = isXW ? XW_WINGTIP_A : isTIE ? TIE_WINGTIP_A : isNH ? NH_WINGTIP_A : isMG ? MG_WINGTIP_A : isXJ ? XJ_WINGTIP_A : isBW ? BW_WINGTIP_A : WINGTIP_A
        const wtK = isXW ? XW_WINGTIP_K : isTIE ? TIE_WINGTIP_K : isNH ? NH_WINGTIP_K : isMG ? MG_WINGTIP_K : isXJ ? XJ_WINGTIP_K : isBW ? BW_WINGTIP_K : WINGTIP_K
        const wtY = isXW ? XW_WINGTIP_Y : isTIE ? TIE_WINGTIP_Y : isNH ? NH_WINGTIP_Y : isMG ? MG_WINGTIP_Y : isXJ ? XJ_WINGTIP_Y : isBW ? BW_WINGTIP_Y : WINGTIP_Y
        const pvK = isXW ? XW_PIV_K : isTIE ? TIE_PIV_K : isNH ? NH_PIV_K : isMG ? MG_PIV_K : isXJ ? XJ_PIV_K : isBW ? BW_PIV_K : PIV_K
        const pvY = isXW ? XW_PIV_Y : isTIE ? TIE_PIV_Y : isNH ? NH_PIV_Y : isMG ? MG_PIV_Y : isXJ ? XJ_PIV_Y : isBW ? BW_PIV_Y : PIV_Y
        for (let w = 0; w < 2; w++) {
          const a = (w === 0 ? -wtA : wtA) * sc
          const b = (pvK - wtK) * sc
          const hy = (wtY - pvY) * sc
          const o = j.trailHead * 4
          j.trail[w][o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
          j.trail[w][o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
          j.trail[w][o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
          j.trail[w][o + 3] = time
        }
        j.trailHead = (j.trailHead + 1) % TRAIL_N
        if (j.trailLen < TRAIL_N) j.trailLen++
      }
    }

    const lead = jets[0]
    if (lead && mpP1Alive && !lead.away) {
      const maxRate = Math.max(0.1, p.agility)
      const gNow = clamp(Math.abs(lead.yawRate) / maxRate + (lead.stunt >= 0 || lead.loop >= 0 ? 0.7 : 0) + boost * 0.9 + Math.abs(climbTilt), 0, 1)
      lead.g += (gNow - lead.g) * (1 - Math.exp(-dt * 2.5))
      recordTrail(lead)
    }
    for (const sp of srvPlayers) {
      if (!sp.alive || sp.ghost || sp.jet.away) continue
      sp.muzzleL = Math.max(0, sp.muzzleL - dt * 14)
      sp.muzzleR = Math.max(0, sp.muzzleR - dt * 14)
      recordTrail(sp.jet)
    }

    for (const b of blasts) {
      if (!b.on) continue
      b.t += dt
      if (b.t > 0.9) b.on = false
    }
    for (let i = 0; i < DEBRIS_N; i++) {
      const o = i * DEBRIS_F
      if (debris[o + 6] < 0) continue
      debris[o + 5] -= 150 * dt
      debris[o] += debris[o + 3] * dt
      debris[o + 1] += debris[o + 4] * dt
      debris[o + 2] += debris[o + 5] * dt
      const age = time - debris[o + 6]
      const life = debris[o + 7] === 4 ? 0.45 + (hash8(i * 67 + 5) / 255) * 0.45 : 1.5
      const down = age > 0.12 && debris[o + 2] <= groundAt(debris[o], debris[o + 1])
      if (age < 0 || age > life || down) debris[o + 6] = -1
    }
    for (const f of enemyFlares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1
        addSmoke(f.x, f.y, f.z, 0.7 * sc, 0, 0, f.t < FLARE_BURN ? 0.5 : 0.26, 1.1, 1)
      }
    }
    for (const f of flares) {
      if (!f.on) continue
      f.t += dt
      if (f.t >= FLARE_LIFE) { f.on = false; continue }
      f.puff -= dt
      if (f.puff <= 0 && f.t < FLARE_LIFE - 0.4) {
        f.puff = 0.1
        addSmoke(f.x, f.y, f.z, 0.7 * sc, 0, 0, f.t < FLARE_BURN ? 0.5 : 0.26, 1.1, 1)
      }
    }
    for (const list of [missiles, inbound]) {
      for (const m of list) {
        if (!m.on) continue
        m.t += dt
        m.puff -= dt
        if (m.puff <= 0 && (list === inbound || m.lit)) {
          m.puff = 0.022
          addSmoke(m.x - m.fx * 3 * sc, m.y - m.fy * 3 * sc, m.z - m.fz * 3 * sc, 1.3 * sc, 0, 0, 0.58, 1.1, 1)
        }
      }
    }

    smokeClock += dt
    const every = 0.036 - 0.012 * boost
    if (smokeClock >= every && burn > 0.6 && p.afterburner > 0.05 && spreadNow < 2) {
      smokeClock = 0
      const emitSmokeFor = (j, bVal) => {
        if (j.tie || j.xwing) return
        const len = flameLength(bVal)
        const ax = axes(j)
        const side = smokeHead & 1 ? 1 : -1
        const t = len * 0.78
        const isNH = !!j.nighthawk
        const isMG = !!j.megatron
        const isBW = !!j.batwing
        const isXJ = !!(j.xjet || isSr71(j))
        const eA = isNH ? NH_ENGINE_A : isMG ? MG_ENGINE_A : isXJ ? XJ_ENGINE_A : isBW ? BW_ENGINE_A : ENGINE_A
        const eY = isNH ? NH_ENGINE_Y : isMG ? MG_ENGINE_Y : isXJ ? XJ_ENGINE_Y : isBW ? BW_ENGINE_Y : ENGINE_Y
        const pvK = isNH ? NH_PIV_K : isMG ? MG_PIV_K : isXJ ? XJ_PIV_K : isBW ? BW_PIV_K : PIV_K
        const pvY = isNH ? NH_PIV_Y : isMG ? MG_PIV_Y : isXJ ? XJ_PIV_Y : isBW ? BW_PIV_Y : PIV_Y
        const nK = isNH ? NH_NOZZLE_K : isMG ? MG_NOZZLE_K : isXJ ? XJ_NOZZLE_K : isBW ? BW_NOZZLE_K : NOZZLE_K
        const a = (side * eA + flameBend(j) * ((t * t) / Math.max(1, len))) * sc
        const b = (pvK - nK - t) * sc
        const hy = (eY - pvY) * sc
        const o = smokeHead * SMOKE_F
        smoke[o] = j.x + a * ax.rx + b * ax.fx + hy * ax.ux
        smoke[o + 1] = j.y + a * ax.ry + b * ax.fy + hy * ax.uy
        smoke[o + 2] = j.z + a * ax.rz + b * ax.fz + hy * ax.uz
        smoke[o + 3] = time
        smoke[o + 4] = 1.6 * sc
        smoke[o + 5] = -j.vx * 0.3
        smoke[o + 6] = -j.vy * 0.3
        smoke[o + 7] = (0.46 + 0.36 * bVal) * clamp(p.afterburner * 1.4, 0, 1)
        smoke[o + 8] = 0.8 + 0.45 * bVal
        smoke[o + 9] = 0
        smokeHead = (smokeHead + 1) % SMOKE_N
      }
      if (lead && mpP1Alive && !lead.away) emitSmokeFor(lead, boost)
      for (const sp of srvPlayers) {
        if (sp.alive && !sp.ghost && !sp.jet.away) emitSmokeFor(sp.jet, sp.srvBoost)
      }
    }

    stepWeather(dt)
    stepClouds(dt)
    stepWake(dt)

    if (lead) {
      const maxRate = Math.max(0.1, p.agility)
      const hxGoal = clamp(lead.yawRate / maxRate, -1, 1) * 6.4 + Math.sin(time * 0.53) * 0.3
      const hyGoal = clamp(climbTilt / 0.5, -1, 1) * 3.4 + boost * 1.6 + Math.sin(time * 0.71 + 1) * 0.25
      headVX += ((hxGoal - headX) * 64 - headVX * 11) * real
      headVY += ((hyGoal - headY) * 64 - headVY * 11) * real
      headX = clamp(headX + headVX * real, -8, 8)
      headY = clamp(headY + headVY * real, -5, 5)
    }

    const out = (!mpP1Alive && viewTarget === 2)
    const goC = out || viewTarget === 1 ? 1 : 0
    const goK = !out && viewTarget === 2 ? 1 : 0
    const ease = 1 - Math.exp((-real * 7.6) / clamp(p.transition, 0.2, 8))
    let settled = true
    for (let i = 0; i < 3; i++) {
      wChase[i] += ((i === 0 ? goC : wChase[i - 1]) - wChase[i]) * ease
      wCock[i] += ((i === 0 ? goK : wCock[i - 1]) - wCock[i]) * ease
      if (Math.abs(wChase[i] - goC) > 0.0004 || Math.abs(wCock[i] - goK) > 0.0004) settled = false
    }
    if (settled) { wChase.fill(goC); wCock.fill(goK) }
    vC = wChase[2]
    vK = wCock[2]

    const cl = lead || jets[0]
    const look = (22 + 16 * boost) * (1 - vC - vK)
    const tx = cl.x + Math.sin(cl.yaw) * look
    const ty = cl.y - Math.cos(cl.yaw) * look
    const kc = 1 - Math.exp(-real * 3.5)
    follow.x += cl.vx * dt + (tx - (follow.x + cl.vx * dt)) * kc
    follow.y += cl.vy * dt + (ty - (follow.y + cl.vy * dt)) * kc
    cam.yaw += (-cl.yaw * clamp(p.cameraFollow, 0, 1) - cam.yaw) * (1 - Math.exp(-real * 1.6))
    if (mpP1Alive) follow.alt += riseNow * dt * (0.6 + 0.37 * clamp((Math.abs(riseNow) / Math.max(20, speedNow)) * 1.5, 0, 1))
    follow.alt += (cl.z - follow.alt) * (1 - Math.exp(-real * 3))

    let fix = 0
    camFloor = 0
    if (vC > 0.3 && vQ > 1e-4) {
      const back = 1 / vQ
      const gx = cam.x + vSin * back
      const gy = cam.y + vCos * back
      let top = 0
      for (let iy = -1; iy <= 1; iy++) for (let ix = -1; ix <= 1; ix++) top = Math.max(top, groundAt(gx + ix * 9, gy + iy * 9))
      camFloor = top + 5
      const nominal = follow.alt + vLean * back
      let want = Math.max(nominal, camFloor)
      const cAlt = cloudAltNow()
      const zTopC = cAlt + CK
      if (want > cAlt - 3 && want < zTopC + 3) want = cl.z < cAlt - 8 ? Math.max(camFloor, cAlt - 3) : zTopC + 3
      fix = want - nominal
    }
    camFix += (fix - camFix) * (1 - Math.exp(-real * 7))
    chaseYaw += (-cl.yaw - chaseYaw) * (1 - Math.exp(-real * 3.4))
    const raw = chaseYaw - cam.yaw
    if (vC === 0 && vK === 0) yawDiff = wrapAngle(raw)
    else yawDiff += wrapAngle(raw - yawDiff)
    updateView()
  }

  function applyServerState(sv) {
    if (!sv || onlineMode !== 'server') return
    srvOwnPlayerId = sv.ownPlayerId
    mpWinner = sv.matchState === 1 ? (sv.winnerId === sv.ownPlayerId ? 1 : 2) : 0
    p.onlineKillGoal = sv.killGoal

    const o = sv.own
    const wasAlive = mpP1Alive
    const prevLead = jets[0]
    mpP1Alive = !!o.alive
    hull = o.hull
    truce = o.truce
    boost = o.boost
    speedNow = o.speedNow
    riseNow = o.riseNow
    climbTilt = o.climbTilt
    burn = o.burn
    roundsLeft = o.roundsLeft
    gunLoad = o.gunLoad
    missilesLeft = o.missilesLeft
    missileLoad = o.missileLoad
    flareSets = o.flareSets
    flareLoad = o.flareLoad
    counterT = o.counterT
    srvLockTargetType = o.lockTargetType
    srvLockTargetId = o.lockTargetId
    lockOn = o.lockTargetId
    lockP2 = o.lockTargetType === 0
    lockT = o.lockT
    threatT = o.threatT
    threatFrom = o.threatFrom
    muzzleL = Math.max(muzzleL, o.muzzleL || 0)
    muzzleR = Math.max(muzzleR, o.muzzleR || 0)
    if (prevLead) {
      const distJump = (!wasAlive && o.alive) || Math.hypot(o.x - prevLead.x, o.y - prevLead.y) > 90
      prevLead.x = o.x
      prevLead.y = o.y
      prevLead.z = o.z
      prevLead.vx = o.vx
      prevLead.vy = o.vy
      prevLead.yaw = o.yaw
      prevLead.yawRate = o.yawRate
      prevLead.pitch = o.pitch
      prevLead.roll = o.roll
      prevLead.stunt = o.stunt
      prevLead.stuntDir = o.stuntDir
      prevLead.stuntDelay = o.stuntDelay
      prevLead.loop = o.loop
      prevLead.loopDir = o.loopDir
      prevLead.loopDelay = o.loopDelay
      prevLead.away = !o.alive || o.ghost
      if (!o.alive) {
        prevLead.trailLen = 0
        muzzleL = 0
        muzzleR = 0
      }
      if (distJump) {
        prevLead.trailLen = 0
        prevLead.lastTrailX = o.x
        prevLead.lastTrailY = o.y
        follow.x = cam.x = o.x
        follow.y = cam.y = o.y
        follow.alt = cam.alt = o.z
        cam.yaw = -o.yaw * clamp(p.cameraFollow, 0, 1)
        chaseYaw = -o.yaw
        yawDiff = wrapAngle(chaseYaw - cam.yaw)
        updateView()
      }
    }

    // Remote human players
    const seenIds = new Set()
    for (const sp of sv.players) {
      seenIds.add(sp.id)
      let entry = srvPlayers.find((e) => e.id === sp.id)
      if (!entry) {
        const j = makeJet(sp.x, sp.y, sp.z, sp.yaw)
        j.srvPal = sp.id % srvPals.length
        j.srvBoost = sp.boosting ? 1 : 0
        j.srvClimbTilt = 0
        entry = { id: sp.id, jet: j, alive: sp.alive, ghost: sp.ghost, muzzleL: 0, muzzleR: 0, srvBoost: 0 }
        srvPlayers.push(entry)
      }
      const distJump = Math.hypot(sp.x - entry.jet.x, sp.y - entry.jet.y) > 90 || (!entry.alive && sp.alive)
      entry.alive = sp.alive
      entry.ghost = sp.ghost
      entry.srvBoost = sp.boosting ? 1 : 0
      entry.jet.srvBoost = entry.srvBoost
      if (sp.muzzleL) entry.muzzleL = 1
      if (sp.muzzleR) entry.muzzleR = 1
      entry.jet.x = sp.x
      entry.jet.y = sp.y
      entry.jet.z = sp.z
      entry.jet.vx = Math.sin(sp.yaw) * sp.speed
      entry.jet.vy = -Math.cos(sp.yaw) * sp.speed
      entry.jet.yaw = sp.yaw
      entry.jet.pitch = sp.pitch
      entry.jet.roll = sp.roll
      entry.jet.stunt = sp.stunt
      entry.jet.stuntDir = sp.stuntDir
      entry.jet.loop = sp.loop
      entry.jet.away = !sp.alive || sp.ghost
      if (!sp.alive) {
        entry.jet.trailLen = 0
        entry.muzzleL = 0
        entry.muzzleR = 0
      }
      if (distJump) {
        entry.jet.trailLen = 0
        entry.jet.lastTrailX = sp.x
        entry.jet.lastTrailY = sp.y
      }
    }
    for (let i = srvPlayers.length - 1; i >= 0; i--) {
      if (!seenIds.has(srvPlayers[i].id)) srvPlayers.splice(i, 1)
    }

    // Bots
    while (foes.length < sv.bots.length) {
      const fj = makeJet(0, 0, 0, 0)
      fj.foe = true
      foes.push({ j: fj, state: 0, hp: FOE_HP, t: 0, wob: foes.length * 2.4 + 0.7, vz: 0, atk: false, atkT: 7, burst: 0, due: 0, cool: 1, flares: 0, flareCd: 0 })
    }
    if (foes.length > sv.bots.length) foes.length = sv.bots.length
    for (let i = 0; i < sv.bots.length; i++) {
      const bd = sv.bots[i]
      const f = foes[i]
      f.state = bd.state
      f.atk = bd.atk
      f.hp = bd.hp
      f.j.x = bd.x
      f.j.y = bd.y
      f.j.z = bd.z
      f.j.vx = Math.sin(bd.yaw) * bd.speed
      f.j.vy = -Math.cos(bd.yaw) * bd.speed
      f.j.yaw = bd.yaw
      f.j.pitch = bd.pitch
      f.j.roll = bd.roll
      f.j.away = bd.state >= 2
    }

    // Missiles (split bot inbound red missiles vs player white missiles)
    for (const m of missiles) m.on = false
    for (const m of inbound) m.on = false
    let mi = 0
    let ii = 0
    for (const md of sv.missiles) {
      if (md.ownerType === 1 && ii < inbound.length) {
        const m = inbound[ii++]
        m.on = true
        m.x = md.x; m.y = md.y; m.z = md.z
        m.fx = md.fx; m.fy = md.fy; m.fz = md.fz
        m.s = md.speed
        m.lost = md.lost
      } else if (mi < missiles.length) {
        const m = missiles[mi++]
        m.on = true
        m.x = md.x; m.y = md.y; m.z = md.z
        m.fx = md.fx; m.fy = md.fy; m.fz = md.fz
        m.s = md.speed
        m.lit = md.lit
        m.sure = md.sure
        m.t = md.lit ? MISSILE_DROP + 0.1 : 0.1
      }
    }

    // Flares
    for (const f of flares) f.on = false
    for (const f of enemyFlares) f.on = false
    let fi = 0
    let efi = 0
    for (const fd of sv.flares) {
      if (fd.ownerType === 1 && efi < enemyFlares.length) {
        const f = enemyFlares[efi++]
        f.on = true
        f.x = fd.x; f.y = fd.y; f.z = fd.z
        f.vx = 0; f.vy = 0; f.vz = -12
        f.t = fd.t
      } else if (fi < flares.length) {
        const f = flares[fi++]
        f.on = true
        f.x = fd.x; f.y = fd.y; f.z = fd.z
        f.vx = 0; f.vy = 0; f.vz = -18
        f.t = fd.t
      }
    }

    // Shots
    shots.fill(-1e9)
    let si = 0
    for (const sd of sv.shots) {
      if (si >= SHOT_N) break
      const o = si * SHOT_F
      shots[o] = sd.x; shots[o + 1] = sd.y; shots[o + 2] = sd.z
      shots[o + 3] = sd.vx; shots[o + 4] = sd.vy; shots[o + 5] = sd.vz
      shots[o + 6] = time - sd.age
      shots[o + 7] = sd.ownerType === 1 ? 1 : (sd.ownerId === srvOwnPlayerId ? 0 : 1)
      si++
    }
    shotHead = si % SHOT_N
  }

  function getSteerInput() {
    let turn = 0
    let climb = 0
    let flown = false
    let commit = false
    const lead = jets[0]
    const chase = vC + vK > 0.5
    const stick = p.invertY ? -1 : 1
    const steering = p.followPointer && pointerOn && pointerIdle < 5
    const pushing = (holding && holdT >= HOLD) || boostKey
    if (keyMode) {
      turn = clamp(keyTurn, -1, 1)
      climb = clamp(keyClimb * stick, -1, 1)
      flown = turn !== 0 || climb !== 0
    } else if (steering && lead && (chase || project(lead.x, lead.y, lead.z))) {
      flown = true
      if (chase) {
        const t = clamp((pointerX - vCx) / (W * 0.26), -1, 1)
        if (Math.abs(t) > 0.06) turn = t
        const raw = pointerY < vSteerY ? (vSteerY - pointerY) / Math.max(1, vSteerY) : -(pointerY - vSteerY) / Math.max(1, H - vSteerY)
        const up = stick * Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.08) / 0.92
        if (p.crash && up < -0.84 && boost <= 0.3) {
          commit = true
          climb = -0.95
        } else {
          const a = up >= 0 ? Math.min(1, up / 0.86) : up / (p.crash ? 0.84 : 1)
          climb = clamp(Math.sign(a) * Math.pow(Math.abs(a), 1.25), -1, 1)
        }
      } else {
        const vx = pointerX - prX
        const vy = pointerY - prY
        if (vx * vx + vy * vy > 18 * 18) {
          const fx = vx * vCos + vy * vSin
          const fy = -vx * vSin + vy * vCos
          const err = wrapAngle(Math.atan2(fx, -fy) - lead.yaw)
          turn = clamp((err * 2.6) / Math.max(0.1, p.agility), -1, 1)
        }
      }
    }
    return {
      turn,
      climb,
      boost: !!pushing,
      thrust: clamp(padThrust, 0, 1),
      flown,
      commit,
    }
  }

  function triggerServerEffect(eff) {
    if (!eff) return
    if (eff.blast) {
      blastAt(eff.blast.x, eff.blast.y, eff.blast.z, eff.blast.size / 10, eff.blast.wet ? 'splash' : 'explosion', 0)
    } else if (eff.sound === 'hit' && eff.hitWho === 'own') {
      shake = Math.max(shake, 0.5)
      flash = Math.max(flash, 0.5)
      sound('hit', 0)
    } else if (eff.sound) {
      sound(eff.sound, 0)
    }
  }

  function setSoloWorld(nextWorld: SoloWorldId) {
    const normalized: SoloWorldId = nextWorld === 'city' ? 'city' : 'default'
    const wasCity = isCityWorld()
    soloWorld = normalized
    const nowCity = isCityWorld()
    if (wasCity === nowCity) return
    rebuildPalettes()
    buildWorld()
    rebuildSamSites()
    syncGodzilla(true)
    syncKingKong(true)
    if (!isMp() && !eagleShield && !starWars && !drill) {
      resetSoloMatch()
    }
    if (fullW > 0 && fullH > 0) resize(fullW, fullH)
  }

  function setLocalMp(on) {
    const next = !!on
    const wasStarWars = starWars
    const wasCity = isCityWorld()
    const wasSpecial = batwing || xjet
    if (next) {
      eagleShield = false
      starWars = false
      if (batwing || xjet) { batwing = false; xjet = false; cockpit = null }
    }
    if (next && onlineMode !== 'none') {
      onlineMode = 'none'
      srvPlayers.length = 0
    }
    if (next === localMp && !wasStarWars && !wasCity && !wasSpecial) return
    localMp = next
    if (wasStarWars || wasCity) {
      rebuildPalettes()
      buildWorld()
      rebuildSamSites()
    } else if (wasSpecial) {
      rebuildPalettes()
    }
    if (localMp) {
      resetMpMatch()
    } else {
      resetSoloMatch()
    }
    if (fullW > 0 && fullH > 0) resize(fullW, fullH)
  }

  function setOnlineMode(mode, cfg) {
    const next = mode === 'server' ? 'server' : 'none'
    const wasStarWars = starWars
    const wasCity = isCityWorld()
    const wasSpecial = batwing || xjet
    const prevSeed = p.seed
    const prevLand = p.land
    const prevInvertY = p.invertY
    const prevP2InvertY = p.p2InvertY
    if (next !== 'none') {
      localMp = false
      eagleShield = false
      starWars = false
      if (batwing || xjet) { batwing = false; xjet = false; cockpit = null }
      if (cfg && typeof cfg === 'object') {
        p = { ...p, ...cfg, invertY: prevInvertY, p2InvertY: prevP2InvertY, onlineKillGoal: cfg.killGoal ?? cfg.onlineKillGoal ?? p.onlineKillGoal }
      }
    }
    const changed = next !== onlineMode
    onlineMode = next
    heard.length = 0
    srvPlayers.length = 0
    srvServerRollQueued = false
    if (next === 'server') {
      p2.alive = false
      p2.wreck = null
      wreck = null
      boom.on = false
      p2.boom.on = false
      debris.fill(-1)
      smoke.fill(-1e9)
      foes.length = 0
      syncWingmen()
      if (wasStarWars || wasCity || prevSeed !== p.seed || prevLand !== p.land || changed) {
        rebuildPalettes()
        buildWorld()
        rebuildSamSites()
      } else if (wasSpecial) {
        rebuildPalettes()
      }
      resetMpMatch()
      samSites.length = 0
    } else if (changed && !localMp) {
      debris.fill(-1)
      smoke.fill(-1e9)
      if (wasStarWars || wasCity) {
        rebuildPalettes()
        buildWorld()
        rebuildSamSites()
      }
      resetSoloMatch()
    }
    if (fullW > 0 && fullH > 0) resize(fullW, fullH)
  }

  function resetEagleShieldMatch() {
    const wasStarWars = starWars
    const wasCity = isCityWorld()
    starWars = false
    eagleShield = true
    localMp = false
    onlineMode = 'none'
    srvPlayers.length = 0
    if (wasStarWars || wasCity) {
      rebuildPalettes()
      buildWorld()
      rebuildSamSites()
    }
    resetSoloMatch()
    foeMissileWait = 4
    for (let i = 0; i < foes.length; i++) {
      foes[i].atk = i % 3 !== 2
      foes[i].atkT = 1.5 + (i % 3) * 1.2
    }
  }

  function setEagleShield(on) {
    const next = !!on
    if (next) {
      resetEagleShieldMatch()
    } else {
      const was = eagleShield
      eagleShield = false
      eagleOutcome = 'active'
      af1Jet = null
      af1Alive = false
      if (was && isCityWorld()) {
        rebuildPalettes()
        buildWorld()
        rebuildSamSites()
      }
      if (!isMp()) resetSoloMatch()
    }
    if (fullW > 0 && fullH > 0) resize(fullW, fullH)
  }

  function resetStarWarsMatch() {
    starWars = true
    eagleShield = false
    eagleOutcome = 'active'
    af1Jet = null
    af1Alive = false
    localMp = false
    onlineMode = 'none'
    srvPlayers.length = 0
    batwing = false
    xjet = false
    drill = ''
    starWarsTime = 0
    starWarsKills = 0
    starWarsOutcome = 'active'
    gunQuad = 0
    foes.length = 0
    samSites.length = 0
    rebuildPalettes()
    buildWorld()
    resetSoloMatch()
    if (jets[0]) {
      jets[0].xwing = true
      jets[0].batwing = false
      jets[0].xjet = false
    }
    foes.length = 0
    for (let i = 0; i < 3; i++) spawnTieFighter(true)
    cockpit = null
    cockpitDue = 0.05
  }

  function setStarWars(on) {
    const next = !!on
    if (next) {
      resetStarWarsMatch()
    } else {
      const was = starWars
      starWars = false
      starWarsTime = 0
      starWarsKills = 0
      starWarsOutcome = 'active'
      foes.length = 0
      if (was) {
        rebuildPalettes()
        buildWorld()
        rebuildSamSites()
      }
      if (!isMp()) resetSoloMatch()
    }
    if (fullW > 0 && fullH > 0) resize(fullW, fullH)
  }

  function activateBatwing() {
    if (ej !== EJ_FLY || soloPreLaunch || isMp() || drill || starWars || !jets[0] || jets[0].away) return false
    const old = jets[0]
    introT = Math.max(introT, 2)
    burn = 1
    firing = false
    blastAt(old.x, old.y, old.z, 1.8, 'kill', 1)
    for (let k = 0; k < 10; k++) {
      const a = (hash8(k * 43 + 7) / 255) * Math.PI * 2
      const out = 18 + (hash8(k * 29 + 3) / 255) * 65
      addDebris(old.x, old.y, old.z, old.vx * 0.4 + Math.sin(a) * out, old.vy * 0.4 - Math.cos(a) * out, 36 + (hash8(k * 17) / 255) * 60, k & 1 ? 4 : 1)
    }
    shake = Math.max(shake, 0.9)
    flash = Math.max(flash, 0.85)
    batwing = true
    xjet = false
    cockpit = null
    cockpitDue = 0.05
    rebuildPalettes()
    startEject()
    burning = true
    hull = playerHullMax()
    applyPlayerModelToJet(jets[0])
    return true
  }

  function activateXJet() {
    if (ej !== EJ_FLY || soloPreLaunch || isMp() || drill || starWars || !jets[0] || jets[0].away) return false
    const old = jets[0]
    introT = Math.max(introT, 2)
    burn = 1
    firing = false
    blastAt(old.x, old.y, old.z, 1.8, 'kill', 1)
    for (let k = 0; k < 10; k++) {
      const a = (hash8(k * 43 + 7) / 255) * Math.PI * 2
      const out = 18 + (hash8(k * 29 + 3) / 255) * 65
      addDebris(old.x, old.y, old.z, old.vx * 0.4 + Math.sin(a) * out, old.vy * 0.4 - Math.cos(a) * out, 36 + (hash8(k * 17) / 255) * 60, k & 1 ? 4 : 1)
    }
    shake = Math.max(shake, 0.9)
    flash = Math.max(flash, 0.85)
    batwing = false
    xjet = true
    cockpit = null
    cockpitDue = 0.05
    rebuildPalettes()
    startEject()
    burning = true
    hull = playerHullMax()
    applyPlayerModelToJet(jets[0])
    return true
  }

  return {
    setParams,
    resize,
    pointerMove,
    pointerLeave,
    press,
    release,
    replayIntro,
    setSoloWorld,
    get soloWorld() { return soloWorld },
    setSoloPreLaunch(on: boolean) {
      soloPreLaunch = !!on
      if (soloPreLaunch) {
        introT = 0
        burn = 0
      }
    },
    setPlayerModel(nextModel: JetModelId) {
      if (nextModel === playerModel) return
      playerModel = nextModel
      if (jets[0] && !starWars) {
        applyPlayerModelToJet(jets[0])
        cockpit = null
        cockpitDue = 0.05
      }
    },
    transformPlayerModel(nextModel?: JetModelId): JetModelId | null {
      const order: readonly JetModelId[] = ['f22', 'sr71', 'xjet', 'batwing', 'nighthawk', 'starscream', 'megatron', 'tie', 'xwing']
      if (starWars || soloPreLaunch || ej !== EJ_FLY || !jets[0] || jets[0].away) return null
      const curIdx = order.indexOf(playerModel)
      const targetModel = nextModel ?? order[(curIdx + 1) % order.length]
      const old = jets[0]
      introT = Math.max(introT, 2)
      burn = 1
      blastAt(old.x, old.y, old.z, 1.75, 'kill', 1)
      for (let k = 0; k < 10; k++) {
        const a = (hash8((k * 43 + 7 + ((time * 60) | 0)) & 255) / 255) * Math.PI * 2
        const out = 18 + (hash8((k * 29 + 3) & 255) / 255) * 65
        addDebris(old.x, old.y, old.z, old.vx * 0.4 + Math.sin(a) * out, old.vy * 0.4 - Math.cos(a) * out, 28 + (hash8((k * 17) & 255) / 255) * 52, k & 1 ? 4 : 1)
      }
      addSmoke(old.x, old.y, old.z, 3.2 * jetSize(), old.vx * 0.25, old.vy * 0.25, 0.85, 0.9, 1)
      shake = Math.max(shake, 0.75)
      flash = Math.max(flash, 0.65)
      if (batwing || xjet) {
        batwing = false
        xjet = false
        rebuildPalettes()
      }
      playerModel = targetModel
      cockpit = null
      cockpitDue = 0.05
      const fresh = applyPlayerModelToJet(makeJet(old.x, old.y, old.z, old.yaw))
      fresh.vx = old.vx
      fresh.vy = old.vy
      fresh.pitch = old.pitch
      fresh.roll = old.roll
      fresh.lid = 0
      fresh.glass = old.glass
      jets[0] = fresh
      hull = playerHullMax()
      safeT = Math.max(safeT, 0.55)
      kick = Math.max(kick, 0.6)
      syncGhost()
      return targetModel
    },
    get playerModel() { return playerModel },
    toggleView,
    activateBatwing,
    activateXJet,
    get batwing() { return batwing && !isMp() },
    get xjet() { return xjet && !isMp() },
    /** a roll, as a click gives (for a game controller's button) */
    roll() { if (introT > 1.9) startRoll() },
    /** where everyone is, for a map or a test: the lead jet, each enemy (state 0 is flying), and the lock */
    get radar() {
      const lead = jets[0]
      return {
        me: { x: lead.x, y: lead.y, z: lead.z, yaw: lead.yaw, pitch: lead.pitch },
        foes: foes.map((f) => ({ x: f.j.x, y: f.j.y, z: f.j.z, state: f.state, hp: f.hp, atk: f.atk })),
        lock: lockOn,
        locked: lockOn >= 0 && lockT >= LOCK_TIME,
        attackers: foes.filter((f) => f.atk && f.state === 0).length,
      }
    },
    /** enemies shot down so far (since the player was last shot down himself) */
    get kills() { return kills },
    /** times the player's jet has been lost */
    get deaths() { return deaths },
    /** kill streak: player + Rooster kills since the last death */
    get streak() { return streak },
    /** enemies Rooster has shot down so far */
    get roosterKills() { return roosterKills },
    /** how many times Rooster has been shot down */
    get roosterDeaths() { return roosterDeaths },
    /** Rooster's hull (hits left before it goes down) and its maximum */
    get roosterHull() { return Math.ceil(roosterHp) },
    get roosterHullMax() { return roosterHullMax() },
    /** whether Rooster is currently in the air */
    get roosterAlive() { return roosterAlive },
    get roosterState() {
      return {
        alive: !isMp() && !eagleShield && !drill && roosterAlive,
        hp: roosterAlive ? Math.max(0, Math.ceil(roosterHp)) : 0,
        hpMax: roosterHullMax(),
        kills: roosterKills,
        deaths: roosterDeaths,
        flares: roosterFlareSets,
        flaresMax: FLARE_SETS,
        alertId: roosterAlertId,
        timeLeft: roosterAlive ? Math.max(0, roosterTimer) : 0,
        downed: roosterDowned,
      }
    },
    get nighthawkState() {
      return {
        alive: !isMp() && !eagleShield && !drill && !starWars && nighthawkAlive,
        hp: nighthawkAlive ? Math.max(0, Math.ceil(nighthawkHp)) : 0,
        hpMax: nighthawkHullMax(),
        kills: nighthawkKills,
        deaths: nighthawkDeaths,
        flares: nighthawkFlareSets,
        flaresMax: FLARE_SETS,
        alertId: nighthawkAlertId,
        timeLeft: nighthawkAlive ? Math.max(0, nighthawkTimer) : 0,
        downed: nighthawkDowned,
      }
    },
    /** Air Force One's hull (hits left before it goes down) and its maximum */
    get af1Hull() { return af1Hp },
    get af1HullMax() { return af1HullMax() },
    get af1Hits() { return af1Hits },
    /** whether Air Force One is currently in the air */
    get af1Alive() { return af1Alive },
    setEagleShield,
    resetEagleShieldMatch,
    get eagleShield() { return eagleShield },
    get starscreamState() {
      const sf = foes.find((f) => f.isStarscream)
      const active = !isMp() && !eagleShield && !drill && !!sf && sf.state === 0
      const hpMax = starscreamHullMax()
      const hp = sf && sf.state === 0 ? Math.max(0, Math.ceil(sf.hp)) : 0
      return {
        active,
        hp,
        hpMax,
        alertId: starscreamAlertId,
      }
    },
    get megatronState() {
      const mf = foes.find((f) => f.isMegatron)
      const active = !isMp() && !eagleShield && !drill && !starWars && !!(mf && mf.state === 0)
      const hpMax = megatronHullMax()
      const hp = mf && mf.state === 0 ? Math.max(0, Math.ceil(mf.hp)) : 0
      return {
        active,
        hp,
        hpMax,
        alertId: megatronAlertId,
        aggression: megatronAggroNow(),
        speed: megatronSpeedNow(),
        tierStreak: megatronActiveTier.streak,
      }
    },
    get godzillaState() {
      const active = isCityWorld() && godzilla.active && godzilla.state !== 'dead'
      return {
        active,
        hp: godzilla.state !== 'dead' ? Math.max(0, Math.ceil(godzilla.hp)) : 0,
        hpMax: godzilla.maxHp,
        state: godzilla.state,
        beamActive: godzilla.beamActive,
      }
    },
    get kingKongState() {
      const active = isCityWorld() && kingKong.active && kingKong.state !== 'dead'
      return {
        active,
        hp: kingKong.state !== 'dead' ? Math.max(0, Math.ceil(kingKong.hp)) : 0,
        hpMax: kingKong.maxHp,
        state: kingKong.state,
      }
    },
    setStarWars,
    resetStarWarsMatch,
    get starWars() { return starWars },
    get starWarsState() {
      let foesActive = 0
      for (const f of foes) if (f.state === 0) foesActive++
      return {
        active: starWars,
        outcome: starWarsOutcome,
        time: starWarsTime,
        kills: starWarsKills,
        foesActive,
      }
    },
    get eagleState() {
      return {
        active: eagleShield,
        outcome: eagleOutcome,
        timeLeft: eagleTimeLeft,
        duration: eagleDuration,
        kills: eagleKills,
        af1Hull: af1Hp,
        af1HullMax: af1HullMax(),
        af1Alive,
        af1Hits,
      }
    },
    /** how many more hits the player's jet will take, and how many it takes when whole */
    get hull() { return Math.ceil(hull) },
    get hullMax() { return playerHullMax() },
    /** the enemy's missiles thrown off by a roll so far */
    get evades() { return evades },
    /** counter-attacks made so far, and whether one may be made right now */
    get counters() { return counters },
    get counterOpen() { return counterT > 0 && armed() },
    /** 0..1: how far into the slow motion of a missile thrown off things are */
    get slow() { return slowAmt },
    /** seconds until a missile arrives (99 when none is coming) */
    get threat() { return threatT },
    /** the cannon's trigger, held or let go */
    setFire(on) {
      if (on && !firing && gunLoad > 0 && armed()) sound('empty', 1) // (the trigger pulled on an empty gun)
      firing = on
    },
    /**
     * What is left to fire: rounds and missiles, how many of each when full (0: no limit), and how
     * far through reloading each is (0 while it is not reloading, then up towards 1).
     */
    get ammo() {
      const t = reloadTime()
      ammoOut.rounds = roundsLeft
      ammoOut.roundsMax = roundsMax()
      ammoOut.gunLoad = gunLoad > 0 ? clamp(1 - gunLoad / Math.max(t, 1e-3), 0.001, 1) : 0
      ammoOut.missiles = missilesLeft
      ammoOut.missilesMax = missilesMax()
      ammoOut.missileLoad = missileLoad > 0 ? clamp(1 - missileLoad / Math.max(t, 1e-3), 0.001, 1) : 0
      return ammoOut
    },
    /** a missile */
    missile() { fireMissile() },
    /** a loop: over the top and round again */
    loop(dir = 1) { startLoop(dir) },
    /** a decoy flare: F, or the left trigger on a game controller */
    flare() { dropFlare() },
    /** flares left, how many the jet carries, and how far through recharging the next is (0..1) */
    get flareState() {
      flareOut.left = flareSets
      flareOut.max = FLARE_SETS
      flareOut.load = flareSets < FLARE_SETS ? clamp(1 - flareLoad / Math.max(0.5, p.flareCooldown), 0, 1) : 0
      return flareOut
    },
    /** missiles that have gone for a flare so far */
    get decoys() { return decoys },
    /**
     * A training flight begins, changes or ends (''): see Drill. It begins and ends with a clear
     * sky: nothing of the enemy's is left in the air, and the jet is whole.
     */
    drill(mode) {
      if (mode === drill) return
      const wasCity = isCityWorld()
      if (!drill || !mode) {
        foes.length = 0
        clearStarscream(true)
        clearMegatron(true)
        clearRooster(true)
        clearNighthawk(true)
        if (batwing || xjet) {
          batwing = false
          xjet = false
          cockpit = null
          rebuildPalettes()
          if (jets[0]) {
            jets[0].batwing = false
            jets[0].xjet = false
          }
        }
        hull = HULL
        flareSets = FLARE_SETS
        flareLoad = 0
        flareDue = 0
        slowT = 0
        counterT = 0
        volley = 0
        lockOn = -1
        lockT = 0
        for (const m of missiles) m.target = -1
      }
      if (!mode || mode === 'calm') {
        for (const m of inbound) m.on = false
        for (const m of samInbound) m.on = false
        for (const f of flares) f.on = false
        flareDue = 0
        threatT = 99
      }
      if (mode === 'attack') foeMissileWait = 2.5
      else if (!mode) foeMissileWait = 16
      drill = mode
      if (wasCity !== isCityWorld()) {
        rebuildPalettes()
        buildWorld()
        rebuildSamSites()
      }
      syncFoes()
      for (const f of foes) if (!mode) f.atkT = 9 + f.wob * 2
    },
    /** what the player has done so far (counts that only go up) and how things stand, for the tutorial */
    get did() {
      const lead = jets[0]
      did.evades = evades
      did.counters = counters
      did.yaw = lead.yaw
      did.z = lead.z
      did.height = lead.z - groundAt(lead.x, lead.y)
      did.boost = boost
      did.lock = (lockOn === -1 && !lockP2 && !lockHeli && !lockGz && !lockKong) || !armed() ? 0 : Math.min(1, lockT / LOCK_TIME)
      did.threat = threatT
      did.hands = hands
      did.out = ej !== EJ_FLY
      did.counterOpen = counterT > 0 && armed()
      did.foe = foes.some((f) => f.state === 0)
      did.gunDry = gunLoad > 0
      did.missilesDry = missileLoad > 0
      return did
    },
    setKeys,
    setKeysP2,
    rollP2: startP2Roll,
    loopP2: startP2Loop,
    toggleViewP2,
    missileP2: p2FireMissile,
    flareP2: dropP2Flare,
    setFireP2(on) {
      if (on && !p2.firing && p2.gunLoad > 0 && p2Armed()) sound('empty', 2)
      p2.firing = !!on
    },
    setLocalMp,
    setOnlineMode,
    applyServerState,
    getSteerInput,
    triggerServerEffect,
    resetMpMatch,
    get localMp() { return localMp },
    get onlineMode() { return onlineMode },
    get isMp() { return isMp() },
    takeServerRoll() {
      const q = srvServerRollQueued
      srvServerRollQueued = false
      return q
    },
    get mp() {
      const t = reloadTime()
      p2.ammoOut.rounds = p2.roundsLeft
      p2.ammoOut.roundsMax = roundsMax()
      p2.ammoOut.gunLoad = p2.gunLoad > 0 ? clamp(1 - p2.gunLoad / Math.max(t, 1e-3), 0.001, 1) : 0
      p2.ammoOut.missiles = p2.missilesLeft
      p2.ammoOut.missilesMax = missilesMax()
      p2.ammoOut.missileLoad = p2.missileLoad > 0 ? clamp(1 - p2.missileLoad / Math.max(t, 1e-3), 0.001, 1) : 0
      p2.flareOut.left = p2.flareSets
      p2.flareOut.max = FLARE_SETS
      p2.flareOut.load = p2.flareSets < FLARE_SETS ? clamp(1 - p2.flareLoad / Math.max(0.5, p.flareCooldown), 0, 1) : 0
      return {
        winner: mpWinner,
        goal: killGoal(),
        p1: {
          alive: mpP1Alive,
          kills,
          deaths,
          hull: Math.ceil(hull),
          hullMax: HULL,
          ammo: ammoOut,
          flareState: flareOut,
          view: viewTarget === 2 ? 'cockpit' : viewTarget === 1 ? 'chase' : 'top',
        },
        p2: {
          alive: p2.alive,
          kills: p2.kills,
          deaths: p2.deaths,
          hull: Math.ceil(p2.hull),
          hullMax: HULL,
          ammo: p2.ammoOut,
          flareState: p2.flareOut,
          view: p2.viewTarget === 2 ? 'cockpit' : p2.viewTarget === 1 ? 'chase' : 'top',
        },
      }
    },
    step,
    render,
    get width() { return fullW || W },
    get height() { return fullH || H },
    /** the smooth flames to lay over this frame (none while the flames are drawn in pixels) */
    get flames() { return flameOut },
    /** the view the camera is in, or heading for */
    get view() {
      return viewTarget === 2 ? 'cockpit' : viewTarget === 1 ? 'chase' : 'top'
    },
    /**
     * How things stand, for the sound: the thrusters (0..1), the jet's speed against its cruising
     * speed, how far into the cockpit the camera is, how near the jet is to it (1 = flying it),
     * how much open air is rushing past the pilot (he is out of the jet), and the dive warning.
     */
    get audio() {
      const lead = jets[0]
      const deadP1 = (isMp() && !mpP1Alive) || (starWars && starWarsOutcome === 'lost')
      const out = ej === EJ_ROCKET || ej === EJ_CHUTE || ej === EJ_DROP
      audio.boost = deadP1 ? 0 : boost
      audio.speed = deadP1 ? 0 : (ej === EJ_FLY ? speedNow : lead.away ? 0 : Math.hypot(lead.vx, lead.vy)) / Math.max(1, p.speed)
      audio.cockpit = vK
      const refJet = deadP1 ? (wreck || lead) : lead
      const far = refJet.away && !deadP1 ? 1e9 : Math.hypot(refJet.x - cam.x, refJet.y - cam.y, refJet.z - cam.alt)
      audio.jet = !deadP1 && ej === EJ_FLY ? 1 : 1 / (1 + (far / (46 * jetSize())) ** 2)
      audio.air = out ? 1 : 0
      audio.alarm = deadP1 ? 0 : warn ? 1 : 0
      audio.spray = deadP1 ? 0 : spray
      audio.gun = !deadP1 && shooting() ? 1 : (starWars ? 0 : foeGun * 0.6)
      audio.foeGun = !deadP1 && starWars ? foeGun : 0
      audio.starWars = starWars
      audio.cloud = !deadP1 && inCloud && ej === EJ_FLY ? 1 : 0
      // (a missile on its way: 0 none … towards 1 as it closes; 1 while a roll would throw it off)
      audio.slow = slowAmt
      audio.threat = deadP1 || threatT > 90 ? 0 : threatT <= PARRY * 0.85 ? 1 : clamp(1 - threatT / 3.5, 0.05, 0.95)
      audio.lock = (lockOn === -1 && !lockP2 && !lockHeli && !lockGz && !lockKong) || !armed() ? 0 : Math.max(0.02, Math.min(1, lockT / LOCK_TIME))
      const wMode = activeWeather()
      let stormLvl = wMode === 'tornado' ? 0.92 : wMode === 'thunderstorm' ? 0.72 : wMode === 'rainy' ? 0.45 : 0
      if (wMode === 'tornado' && weatherFx.tornado.active) {
        const td = Math.hypot(weatherFx.tornado.x - cam.x, weatherFx.tornado.y - cam.y)
        if (td < 320) stormLvl = Math.min(1, stormLvl + 0.25 * (1 - td / 320))
      }
      audio.storm = stormLvl
      return audio
    },
    get audioP2() {
      const j = p2.alive ? p2.jet : p2.wreck || p2.jet
      p2.audio.boost = p2.alive ? p2.boost : 0
      p2.audio.speed = p2.alive ? p2.speedNow / Math.max(1, p.speed) : 0
      p2.audio.cockpit = p2.vK
      const far = !p2.alive ? Math.hypot(j.x - p2.cam.x, j.y - p2.cam.y, j.z - p2.cam.alt) : 0
      p2.audio.jet = p2.alive ? 1 : 1 / (1 + (far / (46 * jetSize())) ** 2)
      p2.audio.air = 0
      p2.audio.alarm = p2.alive && p2.warn ? 1 : 0
      p2.audio.spray = p2.alive ? p2.spray : 0
      const p2Gun = p2Shooting() ? 1 : 0
      p2.audio.gun = Math.max(p2Gun, p2.foeGun * 0.6)
      p2.audio.foeGun = 0
      p2.audio.starWars = false
      p2.audio.cloud = p2.alive && p2.inCloud ? 1 : 0
      p2.audio.slow = slowAmt
      p2.audio.threat = !p2.alive || p2.threatT > 90 ? 0 : p2.threatT <= PARRY * 0.85 ? 1 : clamp(1 - p2.threatT / 3.5, 0.05, 0.95)
      p2.audio.lock = (p2.lockOn < 0 && !p2.lockP1 && !p2.lockHeli) || !p2Armed() ? 0 : Math.max(0.02, Math.min(1, p2.lockT / LOCK_TIME))
      const wMode2 = activeWeather()
      p2.audio.storm = wMode2 === 'tornado' ? 0.92 : wMode2 === 'thunderstorm' ? 0.72 : wMode2 === 'rainy' ? 0.45 : 0
      return p2.audio
    },
    /** the things that have happened since this was last asked, for the sound; asking empties the list */
    takeSounds() {
      const list = heard.slice()
      heard.length = 0
      return list
    },
  }
}

 
