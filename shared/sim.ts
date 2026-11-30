// Pure deterministic multiplayer simulation engine.
// Zero Node/DOM imports, zero Math.random/Date.now, zero module globals.
// Step order iterates ascending entity IDs and stores PRNG state in WorldState.

import {
  BOTS,
  BTN_BOOST,
  BTN_COMMIT,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_FIRE,
  BTN_LOOP_BACK,
  BTN_LOOP_FWD,
  BTN_MISSILE,
  BTN_ROLL,
  COUNTER_OPEN,
  DEFAULT_WORLD_CONFIG,
  DIVE,
  EVT_BLAST,
  EVT_DECOY,
  EVT_EVADE,
  EVT_FLARE,
  EVT_HIT,
  EVT_KILL,
  EVT_MATCH_END,
  EVT_MISSILE,
  EVT_RESPAWN,
  EVT_SHOT,
  FLARE_BURN,
  FLARE_GAP,
  FLARE_LIFE,
  FLARE_LURE,
  FLARE_SETS,
  FLARE_SET_N,
  FOE_HP,
  FOE_MISSILE_HIT,
  FOE_REACH,
  FOE_SHOT,
  GUN_A,
  GUN_B,
  GUN_H,
  GUN_MEET,
  HISTORY_TICKS,
  HULL,
  INTERP_DELAY_MS,
  LAG_COMP_MAX_MS,
  LOCK_RANGE,
  LOCK_TIME,
  LOOP_T,
  MAX_FLARES_PER_OWNER,
  MAX_MISSILES,
  MAX_PLAYERS,
  MAX_SHOTS,
  MISSILE_BURN,
  MISSILE_DROP,
  MISSILE_PUSH,
  MISSILE_RAMP,
  MISSILE_TOP,
  MISSILE_TURN,
  PARRY,
  RAIL_A,
  ROLL_T,
  SHOT_LIFE,
  SHOT_RATE,
  SHOT_SPEED,
  STEEP,
  SUBSTEPS,
  SUBSTEP_DT,
  TICK_RATE,
  VOLLEY,
  VOLLEY_GAP,
} from './constants.ts'
import { clamp, groundAhead, groundAt, matAt, wrapAngle, type TerrainData } from './terrain.ts'
import type {
  BotState,
  EntityPoseSample,
  FlareState,
  InputFrame,
  MissileState,
  PlayerState,
  ReliableEvent,
  ShotState,
  WorldConfig,
  WorldState,
} from './types.ts'

export function nextRand(world: WorldState): number {
  const a = (world.prngState + 0x6d2b79f5) | 0
  world.prngState = a
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function sanitizeConfig(partial?: Partial<WorldConfig>): WorldConfig {
  const base = DEFAULT_WORLD_CONFIG
  if (!partial) return { ...base }
  return {
    seed: Number.isFinite(partial.seed) ? Math.round(clamp(partial.seed as number, 1, 999999)) : base.seed,
    land: Number.isFinite(partial.land) ? clamp(partial.land as number, 0.02, 0.9) : base.land,
    speed: Number.isFinite(partial.speed) ? clamp(partial.speed as number, 40, 220) : base.speed,
    boost: Number.isFinite(partial.boost) ? clamp(partial.boost as number, 1, 5) : base.boost,
    agility: Number.isFinite(partial.agility) ? clamp(partial.agility as number, 0.3, 4) : base.agility,
    altitude: Number.isFinite(partial.altitude) ? clamp(partial.altitude as number, 20, 400) : base.altitude,
    ceiling: Number.isFinite(partial.ceiling) ? clamp(partial.ceiling as number, 40, 6000) : base.ceiling,
    clearance: Number.isFinite(partial.clearance) ? clamp(partial.clearance as number, 2, 60) : base.clearance,
    bank: Number.isFinite(partial.bank) ? clamp(partial.bank as number, 10, 85) : base.bank,
    jetScale: Number.isFinite(partial.jetScale) ? clamp(partial.jetScale as number, 0.4, 2) : base.jetScale,
    weapons: typeof partial.weapons === 'boolean' ? partial.weapons : base.weapons,
    ammo: Number.isFinite(partial.ammo) ? Math.round(clamp(partial.ammo as number, 0, 9999)) : base.ammo,
    missiles: Number.isFinite(partial.missiles) ? Math.round(clamp(partial.missiles as number, 0, 99)) : base.missiles,
    reload: Number.isFinite(partial.reload) ? clamp(partial.reload as number, 0, 120) : base.reload,
    flares: typeof partial.flares === 'boolean' ? partial.flares : base.flares,
    flareCooldown: Number.isFinite(partial.flareCooldown) ? clamp(partial.flareCooldown as number, 0.5, 60) : base.flareCooldown,
    foeFire: typeof partial.foeFire === 'boolean' ? partial.foeFire : base.foeFire,
    foeFlares: typeof partial.foeFlares === 'boolean' ? partial.foeFlares : base.foeFlares,
    foeFlareCount: Number.isFinite(partial.foeFlareCount) ? Math.round(clamp(partial.foeFlareCount as number, 0, 20)) : base.foeFlareCount,
    foeFlareCooldown: Number.isFinite(partial.foeFlareCooldown) ? clamp(partial.foeFlareCooldown as number, 0.5, 60) : base.foeFlareCooldown,
    crash: typeof partial.crash === 'boolean' ? partial.crash : base.crash,
    invertY: typeof partial.invertY === 'boolean' ? partial.invertY : base.invertY,
    killGoal: Number.isFinite(partial.killGoal) ? Math.round(clamp(partial.killGoal as number, 1, 30)) : base.killGoal,
  }
}

export interface JetAxes {
  rx: number
  ry: number
  rz: number
  fx: number
  fy: number
  fz: number
  ux: number
  uy: number
  uz: number
}

export function spinOf(stunt: number, stuntDir: number, stuntDelay: number): number {
  if (stunt < 0 || stuntDelay > 0) return 0
  return stuntDir * Math.PI * 2 * (stunt < 0.5 ? 2 * stunt * stunt : 1 - Math.pow(-2 * stunt + 2, 2) / 2)
}

export function loopOf(loop: number, loopDir: number, loopDelay: number): number {
  if (loop < 0 || loopDelay > 0) return 0
  return loopDir * (Math.PI * 2 * loop - Math.sin(Math.PI * 2 * loop))
}

export function computeAxes(
  yaw: number,
  pitch: number,
  roll: number,
  stunt: number,
  stuntDir: number,
  stuntDelay: number,
  out?: JetAxes,
): JetAxes {
  const cs = Math.cos(yaw)
  const sn = Math.sin(yaw)
  const totalRoll = roll + spinOf(stunt, stuntDir, stuntDelay)
  const cr = Math.cos(totalRoll)
  const sr = Math.sin(totalRoll)
  const rx = cs * cr
  const ry = sn * cr
  const rz = -sr
  const u2x = cs * sr
  const u2y = sn * sr
  const u2z = cr
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const fx = sn * cp + u2x * sp
  const fy = -cs * cp + u2y * sp
  const fz = u2z * sp
  const ux = u2x * cp - sn * sp
  const uy = u2y * cp + cs * sp
  const uz = u2z * cp
  if (out) {
    out.rx = rx; out.ry = ry; out.rz = rz
    out.fx = fx; out.fy = fy; out.fz = fz
    out.ux = ux; out.uy = uy; out.uz = uz
    return out
  }
  return { rx, ry, rz, fx, fy, fz, ux, uy, uz }
}

export interface MountPoint extends JetAxes {
  x: number
  y: number
  z: number
}

export function mountPointInto(
  player: Pick<PlayerState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll' | 'stunt' | 'stuntDir' | 'stuntDelay'>,
  jetScale: number,
  a: number,
  b: number,
  h: number,
  out: MountPoint,
): MountPoint {
  computeAxes(player.yaw, player.pitch, player.roll, player.stunt, player.stuntDir, player.stuntDelay, out)
  const sc = clamp(jetScale || 1, 0.4, 2)
  out.x = player.x + (a * out.rx + b * out.fx + h * out.ux) * sc
  out.y = player.y + (a * out.ry + b * out.fy + h * out.uy) * sc
  out.z = player.z + (a * out.rz + b * out.fz + h * out.uz) * sc
  return out
}

export function createPlayerState(
  id: number,
  callsign: string,
  config: WorldConfig,
  x: number,
  y: number,
  z: number,
  yaw: number,
  joinedTick: number,
): PlayerState {
  const roundsMax = Math.round(clamp(config.ammo, 0, 9999))
  const missilesMax = Math.round(clamp(config.missiles, 0, 99))
  return {
    id,
    callsign,
    connected: true,
    ghost: false,
    graceRemainingMs: 0,
    joinedTick,
    alive: true,
    away: false,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    yaw,
    yawRate: 0,
    pitch: 0,
    roll: 0,
    stunt: -1,
    stuntDir: 1,
    stuntDelay: 0,
    loop: -1,
    loopDir: 1,
    loopDelay: 0,
    boost: 0,
    energy: 1,
    speedNow: config.speed,
    speedEase: 1,
    climbV: 0,
    climbTilt: 0,
    climbCmd: 0,
    climbNow: 0,
    riseNow: 0,
    floorS: 0,
    flipping: false,
    flipDir: 1,
    diveHold: 0,
    safeT: 0,
    respawnT: 0,
    truce: 3,
    introT: 99,
    burn: 1,
    hull: HULL,
    hullT: 99,
    firing: false,
    roundsLeft: roundsMax,
    gunLoad: 0,
    gunDue: 0,
    gunSide: 1,
    muzzleL: 0,
    muzzleR: 0,
    missilesLeft: missilesMax,
    missileLoad: 0,
    missileWait: 0,
    missileSide: 1,
    flareSets: FLARE_SETS,
    flareLoad: 0,
    flareDue: 0,
    flareGap: 0,
    flareWave: 0,
    flareSide: 1,
    counterT: 0,
    counterTargetType: -1,
    counterTargetId: -1,
    volley: 0,
    volleyDue: 0,
    volleyTargetType: -1,
    volleyTargetId: -1,
    lockTargetType: -1,
    lockTargetId: -1,
    lockT: 0,
    threatT: 99,
    threatFrom: 0,
    kills: 0,
    deaths: 0,
    botKills: 0,
    lastProcessedInputSeq: 0,
    rttMs: 0,
    history: [{ tick: joinedTick, x, y, z, yaw, pitch: 0, roll: 0 }],
  }
}

export function clonePlayerState(p: PlayerState): PlayerState {
  return {
    ...p,
    history: p.history.map((h) => ({ ...h })),
  }
}

function makeBot(id: number, terrain: TerrainData, config: WorldConfig, prng: () => number, center: { x: number; y: number; z: number }): BotState {
  const ang = prng() * Math.PI * 2
  const dist = 300 + prng() * 280
  const x = center.x + Math.sin(ang) * dist
  const y = center.y - Math.cos(ang) * dist
  const z = Math.max(config.altitude + prng() * 26, groundAt(terrain, x, y) + 28)
  const yaw = wrapAngle(ang + Math.PI + (prng() - 0.5) * 0.9)
  return {
    id,
    state: 0,
    x,
    y,
    z,
    vx: Math.sin(yaw) * config.speed * 0.85,
    vy: -Math.cos(yaw) * config.speed * 0.85,
    vz: 0,
    yaw,
    yawRate: 0,
    pitch: 0,
    roll: 0,
    hp: FOE_HP,
    t: 0,
    wob: id * 2.4 + 0.7,
    atk: false,
    atkT: 7 + id * 4,
    burst: 0,
    due: 0,
    cool: 1,
    flares: config.foeFlareCount,
    flareCd: 0,
    history: [{ tick: 0, x, y, z, yaw, pitch: 0, roll: 0 }],
  }
}

export function createWorldState(terrain: TerrainData, partialConfig?: Partial<WorldConfig>): WorldState {
  const config = sanitizeConfig(partialConfig)
  const missiles: MissileState[] = []
  for (let i = 0; i < MAX_MISSILES; i++) {
    missiles.push({
      id: i,
      on: false,
      lit: false,
      lost: false,
      sure: false,
      t: 0,
      lostT: 0,
      x: 0,
      y: 0,
      z: 0,
      fx: 0,
      fy: 0,
      fz: 0,
      s: 0,
      drop: 0,
      puff: 0,
      ownerType: 0,
      ownerId: 0,
      targetType: -1,
      targetId: -1,
      flareId: -1,
    })
  }
  const shots: ShotState[] = []
  for (let i = 0; i < MAX_SHOTS; i++) {
    shots.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      ownerType: 0,
      ownerId: 0,
      hitApplied: false,
    })
  }

  const world: WorldState = {
    tick: 0,
    time: 0,
    prngState: (config.seed * 7919 + 101) | 0,
    config,
    matchState: 0,
    winnerId: 255,
    nextEventSeq: 1,
    shotHead: 0,
    flareSeq: 1,
    foeMissileWait: 16,
    players: [],
    bots: [],
    missiles,
    shots,
    flares: [],
    pendingEvents: [],
    evalTicks: new Float64Array(MAX_PLAYERS),
  }

  const center = { x: terrain.spawnX, y: terrain.spawnY, z: config.altitude }
  for (let i = 0; i < BOTS; i++) {
    world.bots.push(makeBot(i, terrain, config, () => nextRand(world), center))
  }

  return world
}

function pushEvent(
  world: WorldState,
  type: number,
  actorType: number,
  actorId: number,
  targetType: number,
  targetId: number,
  value: number,
  x: number,
  y: number,
  z: number,
): void {
  const evt: ReliableEvent = {
    eventSeq: world.nextEventSeq++,
    tick: world.tick,
    type,
    actorType,
    actorId,
    targetType,
    targetId,
    value,
    x,
    y,
    z,
  }
  world.pendingEvents.push(evt)
}

export function triggerOwnStunts(player: PlayerState, buttons: number): void {
  if (!player.alive || player.away || player.ghost || player.introT <= 1.9) return
  if ((buttons & BTN_ROLL) !== 0 && player.stunt < 0) {
    player.stunt = 0
    player.stuntDir = player.yawRate >= 0 ? 1 : -1
    player.stuntDelay = 0
  }
  if ((buttons & BTN_LOOP_BACK) !== 0 && player.loop < 0 && !player.flipping) {
    player.loop = 0
    player.loopDir = 1
    player.loopDelay = 0
  } else if ((buttons & BTN_LOOP_FWD) !== 0 && player.loop < 0 && !player.flipping) {
    player.loop = 0
    player.loopDir = -1
    player.loopDelay = 0
  }
}

export interface StepOwnResult {
  crashed: boolean
}

// Pure flight kinematics matching src/lib/eject/scene.ts P1 physics verbatim.
// Called at SUBSTEP_DT (1/60 s), 2 substeps per 30 Hz tick, both on client prediction and server.
export function stepOwnSubstep(
  player: PlayerState,
  input: InputFrame,
  config: WorldConfig,
  terrain: TerrainData,
  dt: number,
  simTimeAfterDt: number,
): StepOwnResult {
  return { crashed: stepOwnSubstepBool(player, input, config, terrain, dt, simTimeAfterDt) }
}

function stepOwnSubstepBool(
  player: PlayerState,
  input: InputFrame,
  config: WorldConfig,
  terrain: TerrainData,
  dt: number,
  _simTimeAfterDt: number, // (kept for the call signature: nothing in flight depends on the clock any more)
): boolean {
  if (!player.alive || player.away || player.ghost) {
    return false
  }

  player.introT += dt
  const introDone = player.introT > 1.9
  player.burn += ((introDone ? 1 : 0) - player.burn) * (1 - Math.exp(-dt * 5))

  const buttons = input.buttons | 0
  const boostKey = (buttons & BTN_BOOST) !== 0
  const padThrust = clamp(input.thrust, 0, 1)
  const pushing = introDone && boostKey
  const boostGoal = pushing ? 1 : introDone ? padThrust : 0
  player.boost += (boostGoal - player.boost) * (1 - Math.exp(-dt * (boostGoal > player.boost ? 5 : 2.4)))
  if (player.boost < 0.0005 && boostGoal === 0) player.boost = 0

  player.speedEase += (1 - player.speedEase) * (1 - Math.exp(-dt * 1.5))
  if (player.safeT > 0) player.safeT -= dt

  const slope = Math.sin(player.climbNow)
  const bleed = player.flipping ? 0.42 : 0
  player.energy +=
    (1 - 0.2 * slope * (slope > 0 ? 1 - player.boost : 1) - bleed - player.energy) *
    (1 - Math.exp(-dt * (player.flipping ? 2.6 : 1.1)))
  const boostMult = clamp(config.boost, 1, 5)
  const speed = config.speed * (1 + (boostMult - 1) * player.boost) * player.speedEase * player.energy
  player.speedNow = speed

  const maxRate = Math.max(0.1, config.agility)
  const clearance = clamp(config.clearance, 2, 60)
  const floorNow = groundAhead(terrain, player.x, player.y, player.yaw, speed) + clearance
  if (player.floorS === 0) player.floorS = floorNow
  player.floorS += (floorNow - player.floorS) * (1 - Math.exp(-dt * (floorNow > player.floorS ? 9 : 3)))
  const altLo = player.floorS
  const altHi = Math.max(altLo, config.altitude, clamp(config.ceiling, 20, 6000))
  const climbMax = speed

  const crashOn = config.crash && player.safeT <= 0
  const stick = config.invertY ? -1 : 1
  const turnIn = clamp(input.turn, -1, 1)
  const climbIn = clamp(input.climb, -1, 1)

  let commit = false
  let ask = 0
  let want = 0

  // Online jets are only ever flown by their pilot: no stick means a neutral stick (hold the heading,
  // level out), never a self-flown weave or a pull back to cruising height.
  if (introDone) {
    want = turnIn * maxRate
    ask = climbIn * stick * (climbIn * stick > 0 ? STEEP : DIVE)
    if (crashOn && player.boost <= 0.3 && ((climbIn * stick < -0.8 && player.z <= altLo + 3) || (buttons & BTN_COMMIT) !== 0)) {
      player.diveHold += dt
    } else {
      player.diveHold = 0
    }
    commit = player.diveHold > 0.4 || (buttons & BTN_COMMIT) !== 0
  }

  player.yawRate += (want - player.yawRate) * (1 - Math.exp(-dt * 2.6))
  player.yaw += player.yawRate * dt
  const bankMax = (config.bank * Math.PI) / 180
  const rollTarget = clamp(player.yawRate / maxRate, -1, 1) * bankMax
  player.roll += (rollTarget - player.roll) * (1 - Math.exp(-dt * 5))

  const trick = player.loop >= 0 && player.loopDelay <= 0
  const turnRate = ((Math.PI * 2) / LOOP_T) * (1 + 0.15 * player.boost)
  const pushRate = turnRate * 0.85
  const hardBack = ask >= STEEP * 0.97 && !commit
  const hardFwd = ask <= -DIVE * 0.97 && !commit
  const thrusting = player.boost > 0.3 && (pushing || padThrust > 0.3)

  if (trick) {
    player.flipping = false
    player.climbCmd = 0
  } else if (player.flipping) {
    const held = player.flipDir > 0 ? hardBack : hardFwd
    const on = held || Math.abs(player.climbCmd) > Math.PI / 2
    player.climbCmd += player.flipDir * (on ? 1 : -1) * (player.flipDir > 0 ? turnRate : pushRate) * dt
    if (Math.abs(player.climbCmd) >= Math.PI * 2) {
      player.climbCmd -= player.flipDir * Math.PI * 2
      player.pitch -= player.flipDir * Math.PI * 2
      if (!held || !thrusting) player.flipping = false
    } else if (!on && Math.abs(player.climbCmd) <= (player.flipDir > 0 ? STEEP : DIVE)) {
      player.flipping = false
    }
  } else if (thrusting && hardBack) {
    player.climbCmd += turnRate * dt
    if (player.climbCmd >= STEEP) {
      player.flipping = true
      player.flipDir = 1
    }
  } else if (thrusting && hardFwd) {
    player.climbCmd -= pushRate * dt
    if (player.climbCmd <= -DIVE) {
      player.flipping = true
      player.flipDir = -1
    }
  } else {
    player.climbCmd += clamp(((commit ? -0.9 : ask) - player.climbCmd) * (1 - Math.exp(-dt * 8)), -pushRate * dt, turnRate * dt)
  }

  const inLoop = trick || player.flipping
  const round = trick ? loopOf(player.loop, player.loopDir, player.loopDelay) : player.climbCmd
  const zWas = player.z
  let dz = speed * Math.sin(round) * dt
  if (!inLoop && !commit) {
    if (dz < 0) dz *= clamp((player.z - altLo) / 14, 0, 1)
    else dz *= clamp((altHi - player.z) / 14, 0, 1)
  }
  const along = inLoop ? Math.cos(round) : Math.sqrt(Math.max(0.03, 1 - clamp(dz / Math.max(speed * dt, 1e-6), -1, 1) ** 2))
  player.vx = Math.sin(player.yaw) * speed * along
  player.vy = -Math.cos(player.yaw) * speed * along
  player.x += player.vx * dt
  player.y += player.vy * dt
  const hard = groundAt(terrain, player.x, player.y) + clearance * 0.7
  player.z += dz

  let struck = false
  if (inLoop) {
    const gLoop = Math.max(groundAt(terrain, player.x, player.y), groundAt(terrain, player.x + player.vx * 0.12, player.y + player.vy * 0.12))
    if (crashOn) struck = dz < 0 && player.z - gLoop < Math.max(3.4, (-dz / Math.max(dt, 1e-4)) * 0.1)
    else if (player.z < hard) player.z = hard
    commit = false
  } else if (!commit) {
    if (player.z < altLo) player.z += Math.min(climbMax * dt, (altLo - player.z) * (1 - Math.exp(-dt * 4)))
    if (player.z < hard) player.z += (hard - player.z) * (1 - Math.exp(-dt * 22))
  }

  dz = player.z - zWas
  player.riseNow = dz / Math.max(dt, 1e-4)
  player.climbV += (player.riseNow - player.climbV) * (1 - Math.exp(-dt * 6))
  const rising = Math.sign(player.riseNow) * Math.max(0, Math.abs(player.riseNow) - 2)
  player.climbNow = inLoop ? 0 : Math.asin(clamp(rising / Math.max(20, speed), -0.995, 0.995))
  const climbing = Math.sign(player.climbV) * Math.max(0, Math.abs(player.climbV) - 3)
  player.climbTilt = clamp((climbing / Math.max(20, speed)) * 1.25, -0.5, 0.5)

  if (inLoop) {
    player.pitch += (round - player.pitch) * (1 - Math.exp(-dt * 14))
  } else {
    if (player.pitch > Math.PI) player.pitch -= Math.PI * 2
    else if (player.pitch < -Math.PI) player.pitch += Math.PI * 2
    const pitchTarget = Math.abs(player.yawRate / maxRate) * 0.1 + player.climbNow
    player.pitch += (pitchTarget - player.pitch) * (1 - Math.exp(-dt * 14))
  }

  let crashed = false
  if (commit) {
    const under = Math.max(
      groundAt(terrain, player.x, player.y),
      groundAt(terrain, player.x + player.vx * 0.2, player.y + player.vy * 0.2),
      groundAt(terrain, player.x + player.vx * 0.4, player.y + player.vy * 0.4),
    )
    const gap = player.z - under
    if (gap < 3.4 || gap < Math.max(8, -player.climbV) * 0.4) crashed = true
  } else if (struck) {
    crashed = true
  }

  if (player.stunt >= 0) {
    if (player.stuntDelay > 0) player.stuntDelay -= dt
    else {
      player.stunt += dt / ROLL_T
      if (player.stunt >= 1) player.stunt = -1
    }
  }
  if (player.loop >= 0) {
    if (player.loopDelay > 0) player.loopDelay -= dt
    else {
      player.loop += dt / LOOP_T
      if (player.loop >= 1) player.loop = -1
    }
  }

  return crashed
}

function stepOwnTickBool(
  player: PlayerState,
  input: InputFrame,
  config: WorldConfig,
  terrain: TerrainData,
  startTime: number,
): boolean {
  triggerOwnStunts(player, input.buttons)
  let crashed = false
  let simT = startTime
  for (let s = 0; s < SUBSTEPS; s++) {
    simT += SUBSTEP_DT
    if (stepOwnSubstepBool(player, input, config, terrain, SUBSTEP_DT, simT)) {
      crashed = true
      break
    }
  }
  return crashed
}

export function stepOwnTick(
  player: PlayerState,
  input: InputFrame,
  config: WorldConfig,
  terrain: TerrainData,
  startTime: number,
): { crashed: boolean } {
  return { crashed: stepOwnTickBool(player, input, config, terrain, startTime) }
}

function respawnPlayer(world: WorldState, player: PlayerState, terrain: TerrainData): void {
  const active = world.players.filter((p) => p.id !== player.id && p.alive && !p.ghost)
  let refX = terrain.spawnX
  let refY = terrain.spawnY
  if (active.length > 0) {
    const idx = Math.floor(nextRand(world) * active.length) % active.length
    refX = active[idx].x
    refY = active[idx].y
  }
  const ang = nextRand(world) * Math.PI * 2
  const dist = 540
  const nx = refX + Math.sin(ang) * dist
  const ny = refY - Math.cos(ang) * dist
  const g = groundAt(terrain, nx, ny)
  const nz = Math.max(world.config.altitude, g + 60)
  const yaw = Math.atan2(refX - nx, -(refY - ny))

  player.x = nx
  player.y = ny
  player.z = nz
  player.yaw = yaw
  player.yawRate = 0
  player.pitch = 0
  player.roll = 0
  player.vx = Math.sin(yaw) * world.config.speed
  player.vy = -Math.cos(yaw) * world.config.speed
  player.stunt = -1
  player.stuntDir = 1
  player.stuntDelay = 0
  player.loop = -1
  player.loopDir = 1
  player.loopDelay = 0
  player.alive = true
  player.away = false
  player.respawnT = 0
  player.truce = 2.5
  player.safeT = 1.4
  player.hull = HULL
  player.hullT = 99
  player.boost = 0
  player.energy = 1
  player.speedNow = world.config.speed
  player.speedEase = 1
  player.climbV = 0
  player.climbTilt = 0
  player.climbCmd = 0
  player.climbNow = 0
  player.riseNow = 0
  player.floorS = 0
  player.flipping = false
  player.diveHold = 0
  player.roundsLeft = Math.round(clamp(world.config.ammo, 0, 9999))
  player.gunLoad = 0
  player.gunDue = 0
  player.missilesLeft = Math.round(clamp(world.config.missiles, 0, 99))
  player.missileLoad = 0
  player.missileWait = 0
  player.flareSets = FLARE_SETS
  player.flareLoad = 0
  player.flareDue = 0
  player.counterT = 0
  player.volley = 0
  player.lockTargetType = -1
  player.lockTargetId = -1
  player.lockT = 0
  player.threatT = 99
  player.history = [{ tick: world.tick, x: nx, y: ny, z: nz, yaw, pitch: 0, roll: 0 }]

  pushEvent(world, EVT_RESPAWN, 0, player.id, 2, 0, 0, nx, ny, nz)
}

function killPlayer(
  world: WorldState,
  victim: PlayerState,
  attackerType: number,
  attackerId: number,
): void {
  if (!victim.alive || victim.ghost) return
  pushEvent(world, EVT_BLAST, 2, 0, 0, victim.id, 14, victim.x, victim.y, victim.z)
  pushEvent(world, EVT_KILL, attackerType, attackerId, 0, victim.id, 0, victim.x, victim.y, victim.z)

  victim.deaths++
  victim.alive = false
  victim.away = true
  victim.respawnT = 2.4
  victim.firing = false
  victim.counterT = 0
  victim.volley = 0
  victim.flareDue = 0
  victim.hull = HULL
  victim.lockTargetType = -1
  victim.lockTargetId = -1
  victim.lockT = 0

  for (const p of world.players) {
    if (p.lockTargetType === 0 && p.lockTargetId === victim.id) {
      p.lockTargetType = -1
      p.lockTargetId = -1
      p.lockT = 0
    }
  }
  for (const m of world.missiles) {
    if (m.on && m.targetType === 0 && m.targetId === victim.id) {
      m.lost = true
      m.targetType = -1
      m.targetId = -1
    }
  }

  if (attackerType === 0 && attackerId !== victim.id && world.matchState === 0) {
    const killer = world.players.find((p) => p.id === attackerId)
    if (killer) {
      killer.kills++
      if (killer.kills >= world.config.killGoal) {
        world.matchState = 1
        world.winnerId = killer.id
        pushEvent(world, EVT_MATCH_END, 0, killer.id, 2, 0, killer.kills, killer.x, killer.y, killer.z)
      }
    }
  }
}

function damagePlayer(
  world: WorldState,
  victim: PlayerState,
  damage: number,
  attackerType: number,
  attackerId: number,
): void {
  if (!victim.alive || victim.ghost || victim.truce > 0) return
  if (damage === 1 && victim.hullT < 0.14) return
  victim.hull -= damage
  victim.hullT = 0
  pushEvent(world, EVT_HIT, attackerType, attackerId, 0, victim.id, Math.round(damage), victim.x, victim.y, victim.z)
  if (victim.hull <= 0) {
    killPlayer(world, victim, attackerType, attackerId)
  }
}

function killBot(
  world: WorldState,
  bot: BotState,
  terrain: TerrainData,
  attackerType: number,
  attackerId: number,
): void {
  if (bot.state !== 0) return
  bot.state = 1
  bot.t = 0
  bot.vz = 12
  pushEvent(world, EVT_BLAST, 2, 0, 1, bot.id, 13, bot.x, bot.y, bot.z)
  pushEvent(world, EVT_KILL, attackerType, attackerId, 1, bot.id, 0, bot.x, bot.y, bot.z)

  if (attackerType === 0) {
    const killer = world.players.find((p) => p.id === attackerId)
    if (killer) {
      // Bot kills NEVER count toward human PvP killGoal!
      killer.botKills++
    }
  }

  for (const p of world.players) {
    if (p.lockTargetType === 1 && p.lockTargetId === bot.id) {
      p.lockTargetType = -1
      p.lockTargetId = -1
      p.lockT = 0
    }
  }
  for (const m of world.missiles) {
    if (m.on && m.targetType === 1 && m.targetId === bot.id) {
      m.targetType = -1
      m.targetId = -1
    }
  }
  // Keep reference to terrain parameter used cleanly when bot hits ground
  void groundAt(terrain, bot.x, bot.y)
}

function damageBot(
  world: WorldState,
  bot: BotState,
  terrain: TerrainData,
  damage: number,
  attackerType: number,
  attackerId: number,
): void {
  if (bot.state !== 0) return
  bot.hp -= damage
  if (damage === 1) {
    pushEvent(world, EVT_HIT, attackerType, attackerId, 1, bot.id, 1, bot.x, bot.y, bot.z)
  }
  if (bot.hp <= 0) {
    killBot(world, bot, terrain, attackerType, attackerId)
  }
}

function inSightsCoords(
  shooter: PlayerState,
  ax: JetAxes,
  fNorm: number,
  tx: number,
  ty: number,
  tz: number,
  range: number,
): number {
  const dx = tx - shooter.x
  const dy = ty - shooter.y
  if (dx > range || dx < -range || dy > range || dy < -range) return -2
  const dz = (tz - shooter.z) * 0.6
  const d = Math.hypot(dx, dy, dz)
  if (d > range || d < 1) return -2
  return (dx * ax.fx + dy * ax.fy + dz * ax.fz * 0.6) / (d * fNorm)
}

function allocMissileSlot(world: WorldState): MissileState {
  for (let i = 0; i < world.missiles.length; i++) {
    if (!world.missiles[i].on) return world.missiles[i]
  }
  let oldest = world.missiles[0]
  for (let i = 1; i < world.missiles.length; i++) {
    if (world.missiles[i].t > oldest.t) oldest = world.missiles[i]
  }
  return oldest
}

function launchPlayerMissile(
  world: WorldState,
  player: PlayerState,
  targetType: number,
  targetId: number,
  nth: number,
): void {
  if (!world.config.weapons || !player.alive || player.away || player.ghost || world.matchState !== 0) return
  const m = allocMissileSlot(world)
  const sure = nth >= 0
  const side = sure ? [-1, 1, 0][nth % 3] : player.missileSide
  if (!sure) player.missileSide = -player.missileSide

  const mt = mountPointInto(player, world.config.jetScale, side * RAIL_A, -3, -2, {
    x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0,
  })
  m.on = true
  m.lit = false
  m.lost = false
  m.sure = sure
  m.t = 0
  m.lostT = 0
  m.puff = 0
  m.x = mt.x
  m.y = mt.y
  m.z = mt.z
  m.fx = mt.fx
  m.fy = mt.fy
  m.fz = mt.fz
  if (sure) {
    const out = side * 0.6
    const up = side === 0 ? 0.75 : 0.4
    m.fx += mt.rx * out + mt.ux * up
    m.fy += mt.ry * out + mt.uy * up
    m.fz += mt.rz * out + mt.uz * up
    const l = Math.hypot(m.fx, m.fy, m.fz) || 1
    m.fx /= l
    m.fy /= l
    m.fz /= l
  }
  m.s = Math.hypot(player.vx, player.vy, player.riseNow)
  m.drop = sure ? 0 : -8
  m.ownerType = 0
  m.ownerId = player.id
  m.targetType = targetType
  m.targetId = targetId
  m.flareId = -1
  pushEvent(world, EVT_MISSILE, 0, player.id, targetType < 0 ? 2 : targetType, targetId < 0 ? 0 : targetId, sure ? 1 : 0, m.x, m.y, m.z)
}

function triggerPlayerMissileButton(world: WorldState, player: PlayerState): void {
  if (!world.config.weapons || !player.alive || player.away || player.ghost || world.matchState !== 0) return
  if (player.counterT > 0 && player.volley === 0) {
    let atType = -1
    let atId = -1
    if (player.counterTargetType === 0) {
      const tp = world.players.find((p) => p.id === player.counterTargetId && p.alive && !p.ghost)
      if (tp) { atType = 0; atId = tp.id }
    } else if (player.counterTargetType === 1) {
      const tb = world.bots.find((b) => b.id === player.counterTargetId && b.state === 0)
      if (tb) { atType = 1; atId = tb.id }
    }
    if (atType < 0 && player.lockT >= LOCK_TIME && player.lockTargetType >= 0) {
      atType = player.lockTargetType
      atId = player.lockTargetId
    }
    if (atType < 0) {
      let bestDist = 1e9
      for (const p of world.players) {
        if (p.id === player.id || !p.alive || p.ghost) continue
        const d = Math.hypot(p.x - player.x, p.y - player.y)
        if (d < bestDist) { bestDist = d; atType = 0; atId = p.id }
      }
      for (const b of world.bots) {
        if (b.state !== 0) continue
        const d = Math.hypot(b.x - player.x, b.y - player.y)
        if (d < bestDist) { bestDist = d; atType = 1; atId = b.id }
      }
    }
    if (atType >= 0) {
      player.counterT = 0
      player.volley = VOLLEY
      player.volleyDue = 0
      player.volleyTargetType = atType
      player.volleyTargetId = atId
      player.missileWait = 0.5
      return
    }
  }
  if (player.missileWait > 0) return
  player.missileWait = 0.38
  if (player.missileLoad > 0) return
  const locked = player.lockT >= LOCK_TIME && player.lockTargetType >= 0
  launchPlayerMissile(world, player, locked ? player.lockTargetType : -1, locked ? player.lockTargetId : -1, -1)
  const maxM = Math.round(clamp(world.config.missiles, 0, 99))
  if (maxM > 0 && --player.missilesLeft <= 0) {
    player.missilesLeft = 0
    player.missileLoad = clamp(world.config.reload, 0, 120)
    if (player.missileLoad <= 0) player.missilesLeft = maxM
  }
}

function spawnPlayerFlare(world: WorldState, player: PlayerState): void {
  const n = nextRand(world)
  const side = player.flareSide
  player.flareSide = -player.flareSide
  const mt = mountPointInto(player, world.config.jetScale, side * (1.3 + n * 1.7), -2.2 - n * 2.4, -2.6, {
    x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0,
  })
  const ownerFlares = world.flares.filter((f) => f.on && f.ownerType === 0 && f.ownerId === player.id)
  if (ownerFlares.length >= MAX_FLARES_PER_OWNER) {
    let oldest = ownerFlares[0]
    for (const f of ownerFlares) if (f.t > oldest.t) oldest = f
    oldest.on = false
  }
  const f: FlareState = {
    id: world.flareSeq++,
    on: true,
    t: 0,
    x: mt.x,
    y: mt.y,
    z: mt.z,
    vx: player.vx * (0.62 + n * 0.08) - mt.fx * (22 + n * 16) + mt.rx * side * (7 + n * 9),
    vy: player.vy * (0.62 + n * 0.08) - mt.fy * (22 + n * 16) + mt.ry * side * (7 + n * 9),
    vz: player.riseNow * 0.5 - (52 + n * 34) - mt.fz * 22,
    seed: (n * 255) | 0,
    ownerType: 0,
    ownerId: player.id,
  }
  const deadSlot = world.flares.find((o) => !o.on)
  if (deadSlot) Object.assign(deadSlot, f)
  else world.flares.push(f)
}

function triggerPlayerFlare(world: WorldState, player: PlayerState): void {
  if (!world.config.flares || !world.config.weapons || !player.alive || player.away || player.ghost || world.matchState !== 0) return
  if (player.flareDue > 0 || player.flareSets <= 0) return
  player.flareSets--
  if (player.flareSets < FLARE_SETS && player.flareLoad <= 0) {
    player.flareLoad = Math.max(0.5, world.config.flareCooldown)
  }
  player.flareWave++
  player.flareDue = FLARE_SET_N
  player.flareGap = 0
  pushEvent(world, EVT_FLARE, 0, player.id, 2, 0, 0, player.x, player.y, player.z)
  spawnPlayerFlare(world, player)
  player.flareDue--
}

function flareLock(world: WorldState, m: MissileState): FlareState | null {
  if (m.targetType < 0) return null
  if (m.flareId >= 0) {
    const existing = world.flares.find((f) => f.id === m.flareId && f.on)
    if (existing) return existing
    m.flareId = -1
  }
  if (m.targetType === 0 && !world.config.flares) return null
  if (m.targetType === 1 && !world.config.foeFlares) return null

  const tgt =
    m.targetType === 0
      ? world.players.find((p) => p.id === m.targetId && p.alive && !p.ghost)
      : world.bots.find((b) => b.id === m.targetId && b.state === 0)
  if (!tgt) return null

  const sc = clamp(world.config.jetScale || 1, 0.4, 2)
  const reach2 = (FLARE_LURE * sc) ** 2
  const pd = Math.hypot(tgt.x - m.x, tgt.y - m.y, tgt.z - m.z)
  let best: FlareState | null = null
  let bestScore = 0
  for (const f of world.flares) {
    if (!f.on || f.t > FLARE_BURN || f.ownerType !== m.targetType || f.ownerId !== m.targetId) continue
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
    if (score > bestScore) {
      bestScore = score
      best = f
    }
  }
  if (best) m.flareId = best.id
  return best
}

function sampleHistoryXYZ(
  history: EntityPoseSample[],
  targetTick: number,
  out: { x: number; y: number; z: number },
): boolean {
  if (history.length === 0) return false
  if (targetTick <= history[0].tick) {
    const h = history[0]
    out.x = h.x; out.y = h.y; out.z = h.z
    return true
  }
  const last = history[history.length - 1]
  if (targetTick >= last.tick) {
    out.x = last.x; out.y = last.y; out.z = last.z
    return true
  }
  for (let i = history.length - 1; i >= 1; i--) {
    const b = history[i]
    const a = history[i - 1]
    if (targetTick >= a.tick && targetTick <= b.tick) {
      const span = b.tick - a.tick || 1
      const t = clamp((targetTick - a.tick) / span, 0, 1)
      out.x = a.x + (b.x - a.x) * t
      out.y = a.y + (b.y - a.y) * t
      out.z = a.z + (b.z - a.z) * t
      return true
    }
  }
  out.x = last.x; out.y = last.y; out.z = last.z
  return true
}

function pushPoseHistory(
  history: EntityPoseSample[],
  tick: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
): void {
  if (history.length >= HISTORY_TICKS) {
    const recycled = history.shift()!
    recycled.tick = tick
    recycled.x = x
    recycled.y = y
    recycled.z = z
    recycled.yaw = yaw
    recycled.pitch = pitch
    recycled.roll = roll
    history.push(recycled)
  } else {
    history.push({ tick, x, y, z, yaw, pitch, roll })
  }
}

function stepPlayersPhase(
  world: WorldState,
  inputsByPlayerId: ReadonlyMap<number, InputFrame>,
  terrain: TerrainData,
  dt: number,
  sc: number,
  roundsMax: number,
  missilesMax: number,
  reloadT: number,
  mountScratch: MountPoint,
  idleInputScratch: InputFrame,
): void {
  // 1. Step human players (inputs, flight, respawn, weapons, flares, lock-on)
  for (const player of world.players) {
    if (player.ghost) continue
    player.threatT = 99
    if (player.muzzleL > 0) player.muzzleL = Math.max(0, player.muzzleL - dt * 14)
    if (player.muzzleR > 0) player.muzzleR = Math.max(0, player.muzzleR - dt * 14)

    if (!player.alive) {
      player.firing = false
      player.truce = 3
      if (world.matchState === 0) {
        player.respawnT -= dt
        if (player.respawnT <= 0) {
          respawnPlayer(world, player, terrain)
        }
      }
      continue
    }

    let input = inputsByPlayerId.get(player.id)
    if (!input) {
      idleInputScratch.seq = player.lastProcessedInputSeq
      input = idleInputScratch
    }
    player.lastProcessedInputSeq = input.seq >>> 0

    if (player.truce > 0) player.truce = Math.max(0, player.truce - dt)
    player.hullT += dt
    if (player.hullT > 6 && player.hull < HULL) {
      player.hull = Math.min(HULL, player.hull + dt / 3)
    }

    // Flight substeps (2 * 1/60s matching scene.ts)
    if (stepOwnTickBool(player, input, world.config, terrain, world.time - dt) && world.matchState === 0) {
      killPlayer(world, player, 2, 0)
      continue
    }

    // Cooldowns & reloads
    if (player.counterT > 0) player.counterT -= dt
    if (player.volley > 0) {
      player.volleyDue -= dt
      if (player.volleyDue <= 0) {
        launchPlayerMissile(world, player, player.volleyTargetType, player.volleyTargetId, VOLLEY - player.volley)
        player.volley--
        player.volleyDue = VOLLEY_GAP
      }
    }
    if (player.missileWait > 0) player.missileWait -= dt
    if (player.gunLoad > 0) {
      player.gunLoad -= dt
      if (player.gunLoad <= 0) {
        player.gunLoad = 0
        player.roundsLeft = roundsMax
      }
    }
    if (player.missileLoad > 0) {
      player.missileLoad -= dt
      if (player.missileLoad <= 0) {
        player.missileLoad = 0
        player.missilesLeft = missilesMax
      }
    }

    // Flare salvo stepping & recharge
    if (player.flareDue > 0) {
      player.flareGap -= dt
      let guard = 0
      while (player.flareDue > 0 && player.flareGap <= 0 && guard++ < FLARE_SET_N) {
        spawnPlayerFlare(world, player)
        player.flareDue--
        player.flareGap += FLARE_GAP * (0.7 + nextRand(world) * 0.6)
      }
    }
    if (player.flareSets < FLARE_SETS) {
      player.flareLoad -= dt
      if (player.flareLoad <= 0) {
        player.flareSets++
        player.flareLoad = player.flareSets < FLARE_SETS ? Math.max(0.5, world.config.flareCooldown) : 0
      }
    } else {
      player.flareLoad = 0
    }

    // Trigger fire / missile / flare
    player.firing = (input.buttons & BTN_FIRE) !== 0 && world.config.weapons && world.matchState === 0
    if ((input.buttons & BTN_MISSILE) !== 0) {
      triggerPlayerMissileButton(world, player)
    }
    if ((input.buttons & BTN_FLARE) !== 0) {
      triggerPlayerFlare(world, player)
    }

    // Cannon emission
    if (player.firing && player.gunLoad <= 0) {
      player.gunDue -= dt
      while (player.gunDue <= 0 && player.gunLoad <= 0) {
        player.gunDue += 1 / SHOT_RATE
        const gSide = player.gunSide
        const mt = mountPointInto(player, world.config.jetScale, gSide * GUN_A, GUN_B, GUN_H, mountScratch)
        const toe = (-gSide * GUN_A * sc * SHOT_SPEED) / GUN_MEET
        const s = world.shots[world.shotHead]
        s.active = true
        s.hitApplied = false
        s.x = mt.x
        s.y = mt.y
        s.z = mt.z
        s.vx = mt.fx * SHOT_SPEED + mt.rx * toe + player.vx + (nextRand(world) - 0.5) * 12.8
        s.vy = mt.fy * SHOT_SPEED + mt.ry * toe + player.vy + (nextRand(world) - 0.5) * 12.8
        s.vz = mt.fz * SHOT_SPEED + mt.rz * toe + player.riseNow + (nextRand(world) - 0.5) * 12.8
        s.age = 0
        s.ownerType = 0
        s.ownerId = player.id
        world.shotHead = (world.shotHead + 1) % MAX_SHOTS
        pushEvent(world, EVT_SHOT, 0, player.id, 2, 0, gSide > 0 ? 1 : 0, s.x, s.y, s.z)
        if (gSide > 0) player.muzzleR = 1
        else player.muzzleL = 1
        player.gunSide = -player.gunSide
        if (roundsMax > 0 && --player.roundsLeft <= 0) {
          player.roundsLeft = 0
          player.gunLoad = reloadT
          if (player.gunLoad <= 0) player.roundsLeft = roundsMax
        }
      }
    } else {
      player.gunDue = 0
    }

    // Target lock-on
    if (!world.config.weapons || world.matchState !== 0) {
      player.lockTargetType = -1
      player.lockTargetId = -1
      player.lockT = 0
    } else {
      computeAxes(player.yaw, player.pitch, player.roll, player.stunt, player.stuntDir, player.stuntDelay, mountScratch)
      const fNorm = Math.hypot(mountScratch.fx, mountScratch.fy, mountScratch.fz * 0.6) || 1
      let bestType = -1
      let bestId = -1
      let bestC = Math.cos(0.4)
      for (const other of world.players) {
        if (other.id === player.id || !other.alive || other.away || other.ghost) continue
        const c = inSightsCoords(player, mountScratch, fNorm, other.x, other.y, other.z, LOCK_RANGE)
        if (c > bestC) {
          bestC = c
          bestType = 0
          bestId = other.id
        }
      }
      for (const b of world.bots) {
        if (b.state !== 0) continue
        const c = inSightsCoords(player, mountScratch, fNorm, b.x, b.y, b.z, LOCK_RANGE)
        if (c > bestC) {
          bestC = c
          bestType = 1
          bestId = b.id
        }
      }
      const alreadyLocked = player.lockT >= LOCK_TIME && player.lockTargetType >= 0
      if (alreadyLocked) {
        let tx = 0
        let ty = 0
        let tz = 0
        let hasTgt = false
        if (player.lockTargetType === 0) {
          for (const p of world.players) {
            if (p.id === player.lockTargetId && p.alive && !p.ghost) { tx = p.x; ty = p.y; tz = p.z; hasTgt = true; break }
          }
        } else {
          for (const b of world.bots) {
            if (b.id === player.lockTargetId && b.state === 0) { tx = b.x; ty = b.y; tz = b.z; hasTgt = true; break }
          }
        }
        const keepC = hasTgt ? inSightsCoords(player, mountScratch, fNorm, tx, ty, tz, LOCK_RANGE * 1.25) : -2
        if (keepC < Math.cos(0.92)) {
          player.lockTargetType = -1
          player.lockTargetId = -1
          player.lockT = 0
        }
      } else {
        const sameTarget = bestType === player.lockTargetType && bestId === player.lockTargetId
        if (!sameTarget) {
          player.lockTargetType = bestType
          player.lockTargetId = bestId
          player.lockT = 0
        } else if (bestType >= 0) {
          player.lockT += dt
        }
      }
    }
  }
}

function stepBotsPhase(world: WorldState, terrain: TerrainData, dt: number, sc: number): void {
  if (world.bots.length === 0) return
  // Step persistent AI bots in ascending id order
  if (world.foeMissileWait > 0) {
    let anyTarget = false
    for (const p of world.players) {
      if (p.alive && !p.ghost && p.truce <= 0) { anyTarget = true; break }
    }
    if (anyTarget) world.foeMissileWait -= dt
  }

  let firstActiveHuman: PlayerState | null = null
  let firstConnectedHuman: PlayerState | null = null
  for (const p of world.players) {
    if (!firstConnectedHuman && !p.ghost) firstConnectedHuman = p
    if (!firstActiveHuman && p.alive && !p.ghost) firstActiveHuman = p
  }

  for (const bot of world.bots) {
    if (bot.state === 2) {
      bot.t -= dt
      if (bot.t <= 0) {
        const refX = firstActiveHuman ? firstActiveHuman.x : terrain.spawnX
        const refY = firstActiveHuman ? firstActiveHuman.y : terrain.spawnY
        const ang = nextRand(world) * Math.PI * 2
        const dist = 340 + nextRand(world) * 260
        bot.x = refX + Math.sin(ang) * dist
        bot.y = refY - Math.cos(ang) * dist
        bot.z = Math.max(world.config.altitude + nextRand(world) * 24, groundAt(terrain, bot.x, bot.y) + 28)
        bot.yaw = wrapAngle(ang + Math.PI + (nextRand(world) - 0.5) * 0.9)
        bot.vx = Math.sin(bot.yaw) * world.config.speed * 0.85
        bot.vy = -Math.cos(bot.yaw) * world.config.speed * 0.85
        bot.vz = 0
        bot.yawRate = 0
        bot.pitch = 0
        bot.roll = 0
        bot.hp = FOE_HP
        bot.state = 0
        bot.atk = false
        bot.atkT = 7 + bot.id * 4
        bot.burst = 0
        bot.cool = 1
        bot.flares = world.config.foeFlareCount
        bot.flareCd = 0
        bot.history.length = 0
        pushPoseHistory(bot.history, world.tick, bot.x, bot.y, bot.z, bot.yaw, 0, 0)
      }
      continue
    }

    if (bot.state === 1) {
      bot.vz -= 90 * dt
      const drag = Math.exp(-dt * 0.35)
      bot.vx *= drag
      bot.vy *= drag
      bot.x += bot.vx * dt
      bot.y += bot.vy * dt
      bot.z += bot.vz * dt
      bot.pitch += (-1.05 - bot.pitch) * (1 - Math.exp(-dt * 1.5))
      bot.roll += 3.4 * dt
      const ground = groundAt(terrain, bot.x, bot.y)
      if (bot.z <= ground + 1.5) {
        pushEvent(world, EVT_BLAST, 2, 0, 1, bot.id, matAt(terrain, bot.x, bot.y) < 4 ? 17 : 16, bot.x, bot.y, ground + 1)
        bot.state = 2
        bot.t = 3 + nextRand(world) * 2.5
      }
      continue
    }

    // Pick nearest living non-ghost non-truce human player (tie-break by lowest id)
    let tgt: PlayerState | null = null
    let bestD = 1e9
    for (const p of world.players) {
      if (!p.alive || p.ghost || p.truce > 0 || p.away) continue
      const d = Math.hypot(p.x - bot.x, p.y - bot.y)
      if (d < bestD) {
        bestD = d
        tgt = p
      }
    }

    const anchorX = tgt ? tgt.x : firstConnectedHuman ? firstConnectedHuman.x : terrain.spawnX
    const anchorY = tgt ? tgt.y : firstConnectedHuman ? firstConnectedHuman.y : terrain.spawnY
    const anchorZ = tgt ? tgt.z : firstConnectedHuman ? firstConnectedHuman.z : world.config.altitude
    const anchorVx = tgt ? tgt.vx : firstConnectedHuman ? firstConnectedHuman.vx : 0
    const anchorVy = tgt ? tgt.vy : firstConnectedHuman ? firstConnectedHuman.vy : 0
    const anchorRise = tgt ? tgt.riseNow : firstConnectedHuman ? firstConnectedHuman.riseNow : 0
    const dx = anchorX - bot.x
    const dy = anchorY - bot.y
    const dist = Math.hypot(dx, dy)
    const fight = world.config.foeFire && world.config.weapons && world.matchState === 0 && tgt !== null

    if (!bot.atk || dist < 460) bot.atkT -= dt
    if (!fight) {
      bot.atk = false
    } else if (bot.atkT <= 0) {
      let others = 0
      for (const o of world.bots) {
        if (o !== bot && o.atk && o.state === 0) others++
      }
      bot.atk = !bot.atk && others < 2
      bot.atkT = (bot.atk ? 11 : 4) + nextRand(world) * 4
    }

    const toMe = wrapAngle(Math.atan2(dx, -dy) - bot.yaw)
    let want = 0.5 * Math.sin(world.time * 0.23 + bot.wob) + 0.3 * Math.sin(world.time * 0.61 + bot.wob * 2.1)
    let sp = world.config.speed * 0.82
    let aimed = false
    let offAim = 9
    const tgo = dist / FOE_SHOT
    const ax = anchorX + anchorVx * tgo - bot.x
    const ay = anchorY + anchorVy * tgo - bot.y
    const az = anchorZ + anchorRise * tgo - bot.z

    if (bot.atk && tgt) {
      const toAim = wrapAngle(Math.atan2(ax, -ay) - bot.yaw)
      offAim = Math.abs(toAim)
      if (dist < 80) want = toMe > 0 ? -1.1 : 1.1
      else want = clamp(toAim * 1.8, -1.1, 1.1)
      const mine = Math.hypot(anchorVx, anchorVy)
      sp = dist > 480 ? Math.max(world.config.speed * 1.5, mine * 1.9) : dist > 170 ? Math.max(world.config.speed, mine * 1.12) : mine * 0.92
      aimed = dist < FOE_REACH && dist > 110 && Math.abs(toAim) < 0.14 && Math.abs(az) < 20 + dist * 0.3
    } else if (dist > 700) {
      want = clamp(toMe * 1.3, -0.9, 0.9)
      sp = Math.max(sp, Math.hypot(anchorVx, anchorVy) * 1.55)
    } else if (dist < 130 && Math.abs(toMe) < 2.4) {
      want = toMe > 0 ? -0.9 : 0.9
    }

    let hunted = false
    for (const p of world.players) {
      if (p.lockTargetType === 1 && p.lockTargetId === bot.id && p.lockT >= LOCK_TIME) { hunted = true; break }
    }
    if (!hunted) {
      for (const m of world.missiles) {
        if (m.on && m.targetType === 1 && m.targetId === bot.id) { hunted = true; break }
      }
    }
    if (hunted) want += 0.75 * Math.sign(Math.sin(world.time * 1.9 + bot.wob))

    bot.yawRate += (want - bot.yawRate) * (1 - Math.exp(-dt * 2.2))
    bot.yaw += bot.yawRate * dt
    bot.roll += (clamp(bot.yawRate / 0.9, -1.2, 1.2) * 0.9 - bot.roll) * (1 - Math.exp(-dt * 4))
    const now = Math.hypot(bot.vx, bot.vy) || sp
    const v = now + (sp - now) * (1 - Math.exp(-dt * 1.2))
    bot.vx = Math.sin(bot.yaw) * v
    bot.vy = -Math.cos(bot.yaw) * v
    bot.x += bot.vx * dt
    bot.y += bot.vy * dt
    const level = bot.atk ? anchorZ : anchorZ + 26 * Math.sin(world.time * 0.31 + bot.wob)
    const goal = Math.max(groundAt(terrain, bot.x + bot.vx * 0.8, bot.y + bot.vy * 0.8) + 30, groundAt(terrain, bot.x, bot.y) + 22, level)
    const dz = clamp((goal - bot.z) * (1 - Math.exp(-dt * 1.2)), -(bot.atk ? 70 : 34) * dt, (bot.atk ? 80 : 46) * dt)
    bot.z += dz
    bot.pitch += (clamp(dz / Math.max(dt, 1e-4) / v, -0.5, 0.5) - bot.pitch) * (1 - Math.exp(-dt * 3))

    // Bot missile
    if (bot.atk && fight && tgt && world.foeMissileWait <= 0 && dist > 230 && dist < 660 && offAim < 0.3) {
      let samePlr = false
      for (const m of world.missiles) {
        if (m.on && m.ownerType === 1 && m.targetType === 0 && m.targetId === tgt.id) { samePlr = true; break }
      }
      if (!samePlr) {
        const m = allocMissileSlot(world)
        const fwd = Math.hypot(bot.vx, bot.vy) || 1
        m.on = true
        m.lit = true
        m.lost = false
        m.sure = false
        m.t = 0
        m.lostT = 0
        m.puff = 0
        m.x = bot.x + (bot.vx / fwd) * 8 * sc
        m.y = bot.y + (bot.vy / fwd) * 8 * sc
        m.z = bot.z - 3 * sc
        m.fx = bot.vx / fwd
        m.fy = bot.vy / fwd
        m.fz = 0
        m.s = fwd
        m.drop = 0
        m.ownerType = 1
        m.ownerId = bot.id
        m.targetType = 0
        m.targetId = tgt.id
        m.flareId = -1
        world.foeMissileWait = 11 + nextRand(world) * 8
        pushEvent(world, EVT_MISSILE, 1, bot.id, 0, tgt.id, 0, m.x, m.y, m.z)
      }
    }

    // Bot flares
    if (world.config.foeFlares) {
      if (bot.flareCd > 0) bot.flareCd -= dt
      if (hunted && bot.flares > 0 && bot.flareCd <= 0) {
        bot.flares--
        bot.flareCd = world.config.foeFlareCooldown
        const f: FlareState = {
          id: world.flareSeq++,
          on: true,
          t: 0,
          x: bot.x,
          y: bot.y,
          z: bot.z,
          vx: -bot.vx * 0.3,
          vy: -bot.vy * 0.3,
          vz: -12,
          seed: (nextRand(world) * 255) | 0,
          ownerType: 1,
          ownerId: bot.id,
        }
        let reused = false
        for (const o of world.flares) {
          if (!o.on) { Object.assign(o, f); reused = true; break }
        }
        if (!reused) world.flares.push(f)
        pushEvent(world, EVT_FLARE, 1, bot.id, 2, 0, 0, bot.x, bot.y, bot.z)
      }
    }

    // Bot gun bursts
    bot.cool -= dt
    if (aimed && bot.cool <= 0 && bot.burst <= 0) {
      bot.burst = 0.6
      bot.due = 0
    }
    if (bot.burst > 0) {
      bot.burst -= dt
      if (bot.burst <= 0) {
        bot.cool = 0.9 + nextRand(world) * 0.9
      }
      bot.due -= dt
      const al = Math.hypot(ax, ay, az) || 1
      while (bot.due <= 0) {
        bot.due += 1 / 9
        const s = world.shots[world.shotHead]
        const fwd = Math.hypot(bot.vx, bot.vy) || 1
        s.active = true
        s.hitApplied = false
        s.x = bot.x + (bot.vx / fwd) * 14 * sc
        s.y = bot.y + (bot.vy / fwd) * 14 * sc
        s.z = bot.z
        s.vx = (ax / al) * FOE_SHOT + (nextRand(world) - 0.5) * 40.96
        s.vy = (ay / al) * FOE_SHOT + (nextRand(world) - 0.5) * 40.96
        s.vz = (az / al) * FOE_SHOT + (nextRand(world) - 0.5) * 28.16
        s.age = 0
        s.ownerType = 1
        s.ownerId = bot.id
        world.shotHead = (world.shotHead + 1) % MAX_SHOTS
        pushEvent(world, EVT_SHOT, 1, bot.id, 2, 0, 0, s.x, s.y, s.z)
      }
    }
  }
}

function stepFlaresPhase(world: WorldState, terrain: TerrainData, dt: number): void {
  // 3. Step flares
  for (const f of world.flares) {
    if (!f.on) continue
    f.t += dt
    if (f.t >= FLARE_LIFE) {
      f.on = false
      continue
    }
    const drag = Math.exp(-dt * 2.4)
    f.vx *= drag
    f.vy *= drag
    f.vz = f.vz * Math.exp(-dt * 1.3) - 46 * dt
    f.x += f.vx * dt
    f.y += f.vy * dt
    f.z += f.vz * dt
    const ground = groundAt(terrain, f.x, f.y)
    if (f.z < ground + 1) {
      f.z = ground + 1
      f.vz = 0
      f.vx *= 0.4
      f.vy *= 0.4
    }
  }
}

function stepShotsPhase(world: WorldState, terrain: TerrainData, dt: number, sc: number): void {
  // 4. Step cannon shots with lag-compensated hit detection for human shooters
  const reachP = 7 * sc + 2
  const reachFoe = 9 * sc + 2
  const tickMs = 1000 / TICK_RATE
  const poseScratch = { x: 0, y: 0, z: 0 }
  const broadphaseLimit = Math.max(300, world.config.speed * world.config.boost * 0.35 + reachFoe)
  const evalTicks = world.evalTicks
  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi]
    if (p.id >= 0 && p.id < MAX_PLAYERS) {
      evalTicks[p.id] = world.tick - clamp(INTERP_DELAY_MS + p.rttMs * 0.5, 0, LAG_COMP_MAX_MS) / tickMs
    }
  }

  for (let si = 0; si < world.shots.length; si++) {
    const s = world.shots[si]
    if (!s.active) continue
    s.age += dt
    if (s.age > SHOT_LIFE) {
      s.active = false
      continue
    }
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.z += s.vz * dt

    const evalTick = s.ownerType === 0 && s.ownerId >= 0 && s.ownerId < MAX_PLAYERS ? evalTicks[s.ownerId] : world.tick

    let struck = false
    for (let pi = 0; pi < world.players.length; pi++) {
      const p = world.players[pi]
      if (!p.alive || p.ghost) continue
      if (s.ownerType === 0 && s.ownerId === p.id) continue
      if (p.stunt >= 0) continue // barrel roll evades cannon rounds as in scene.ts
      if (
        Math.abs(s.x - p.x) > broadphaseLimit ||
        Math.abs(s.y - p.y) > broadphaseLimit ||
        Math.abs(s.z - p.z) > broadphaseLimit
      ) {
        continue
      }
      const hasPose = s.ownerType === 0 && sampleHistoryXYZ(p.history, evalTick, poseScratch)
      const tx = hasPose ? poseScratch.x : p.x
      const ty = hasPose ? poseScratch.y : p.y
      const tz = hasPose ? poseScratch.z : p.z
      if (Math.abs(s.x - tx) < reachP && Math.abs(s.y - ty) < reachP && Math.abs(s.z - tz) < reachP * 0.8) {
        s.active = false
        damagePlayer(world, p, 1, s.ownerType, s.ownerId)
        struck = true
        break
      }
    }
    if (struck) continue

    if (s.ownerType === 0) {
      for (let bi = 0; bi < world.bots.length; bi++) {
        const b = world.bots[bi]
        if (b.state !== 0) continue
        if (
          Math.abs(s.x - b.x) > broadphaseLimit ||
          Math.abs(s.y - b.y) > broadphaseLimit ||
          Math.abs(s.z - b.z) > broadphaseLimit
        ) {
          continue
        }
        const hasPose = sampleHistoryXYZ(b.history, evalTick, poseScratch)
        const tx = hasPose ? poseScratch.x : b.x
        const ty = hasPose ? poseScratch.y : b.y
        const tz = hasPose ? poseScratch.z : b.z
        if (Math.abs(s.x - tx) < reachFoe && Math.abs(s.y - ty) < reachFoe && Math.abs(s.z - tz) < reachFoe * 0.8) {
          s.active = false
          damageBot(world, b, terrain, 1, s.ownerType, s.ownerId)
          struck = true
          break
        }
      }
    }
    if (struck) continue

    if (s.z <= terrain.maxHeight) {
      const gUnder = groundAt(terrain, s.x, s.y)
      if (s.z <= gUnder) {
        s.active = false
      }
    }
  }
}

function stepMissilesPhase(world: WorldState, terrain: TerrainData, dt: number, sc: number): void {
  // 5. Step missiles (NOT lag-compensated — always live positions + parry + flares)
  for (const m of world.missiles) {
    if (!m.on) continue
    m.t += dt
    if (m.ownerType === 1) {
      // Bot missile kinematics (matches scene.ts stepInbound)
      let tgt: PlayerState | undefined
      if (m.targetType === 0) {
        for (let pi = 0; pi < world.players.length; pi++) {
          if (world.players[pi].id === m.targetId) { tgt = world.players[pi]; break }
        }
      }
      const tgtAlive = !!(tgt && tgt.alive && !tgt.ghost && !tgt.away)
      const mine = tgt ? Math.hypot(tgt.vx, tgt.vy, tgt.riseNow) : world.config.speed
      m.s = Math.min(Math.max(world.config.speed * 1.2, mine) + 170, m.s + 260 * dt)
      const decoy = flareLock(world, m)
      const gx = (decoy ? decoy.x : tgt ? tgt.x : m.x) - m.x
      const gy = (decoy ? decoy.y : tgt ? tgt.y : m.y) - m.y
      const gz = (decoy ? decoy.z : tgt ? tgt.z : m.z) - m.z
      const far = Math.hypot(gx, gy, gz) || 1
      if (!m.lost && !tgtAlive) m.lost = true
      if (!m.lost && (decoy || tgt)) {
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
        const tgtRise = tgt ? tgt.riseNow : 0
        const closing = Math.max(50, m.s - ((tgt ? tgt.vx : 0) * gx + (tgt ? tgt.vy : 0) * gy + tgtRise * gz) / far)
        const tti = far / closing
        if (!decoy && tgt && tti < tgt.threatT) {
          tgt.threatT = tti
          tgt.threatFrom = wrapAngle(Math.atan2(-gx, gy) - tgt.yaw)
        }
        const hitReach = decoy ? 8 * sc : 7 * sc
        if (far < hitReach + closing * dt) {
          if (decoy) {
            decoy.on = false
            m.on = false
            pushEvent(world, EVT_DECOY, 0, tgt ? tgt.id : 0, 1, m.ownerId, 0, decoy.x, decoy.y, decoy.z)
            pushEvent(world, EVT_BLAST, 2, 0, 2, 0, 6, decoy.x, decoy.y, decoy.z)
            continue
          }
          if (tgt) {
            const rolling = tgt.stunt >= 0 && tgt.stunt <= PARRY
            const looping = (tgt.loop >= 0 && tgt.loop < 0.3) || (tgt.flipping && Math.abs(tgt.climbCmd) < 1.9)
            if (rolling || looping) {
              m.lost = true
              m.lostT = 0
              tgt.counterT = COUNTER_OPEN
              tgt.counterTargetType = 1
              tgt.counterTargetId = m.ownerId
              pushEvent(world, EVT_EVADE, 0, tgt.id, 1, m.ownerId, 0, tgt.x, tgt.y, tgt.z)
              continue
            }
            m.on = false
            pushEvent(world, EVT_BLAST, 1, m.ownerId, 0, tgt.id, 11, tgt.x, tgt.y, tgt.z)
            damagePlayer(world, tgt, FOE_MISSILE_HIT, 1, m.ownerId)
            continue
          }
        }
      } else if (m.lost) {
        m.lostT += dt
        if (m.lostT > 0.7) {
          m.on = false
          pushEvent(world, EVT_BLAST, 2, 0, 2, 0, 9, m.x, m.y, m.z)
          continue
        }
      }
      m.x += m.fx * m.s * dt
      m.y += m.fy * m.s * dt
      m.z += m.fz * m.s * dt
      const ground = groundAt(terrain, m.x, m.y)
      if (m.z <= ground + 1 || m.t > 9) {
        m.on = false
        pushEvent(world, EVT_BLAST, 2, 0, 2, 0, 10, m.x, m.y, Math.max(m.z, ground + 1))
      }
      continue
    }

    // Player missile kinematics (matches scene.ts stepWeapons)
    const burn = m.t - (m.sure ? 0.04 : MISSILE_DROP)
    if (burn < 0) {
      m.drop -= (m.sure ? 18 : 110) * dt
    } else {
      if (!m.lit) m.lit = true
      const up = clamp(burn / (m.sure ? MISSILE_RAMP * 0.4 : MISSILE_RAMP), 0, 1)
      const top = world.config.speed + MISSILE_TOP + (m.sure ? 140 : 0)
      if (burn < MISSILE_BURN || m.sure) {
        m.s = Math.min(top, m.s + MISSILE_PUSH * (m.sure ? 1.7 : 1) * up * up * (3 - 2 * up) * dt)
      } else {
        m.s *= Math.exp(-dt * 0.25)
      }
      m.drop *= Math.exp(-dt * 4)

      let tgtPlayer: PlayerState | undefined
      if (m.targetType === 0) {
        for (let pi = 0; pi < world.players.length; pi++) {
          const cp = world.players[pi]
          if (cp.id === m.targetId && cp.alive && !cp.ghost) { tgtPlayer = cp; break }
        }
      }
      let tgtBot: BotState | undefined
      if (m.targetType === 1) {
        for (let bi = 0; bi < world.bots.length; bi++) {
          const cb = world.bots[bi]
          if (cb.id === m.targetId && cb.state === 0) { tgtBot = cb; break }
        }
      }
      const decoy = flareLock(world, m)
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
        m.fx /= fl
        m.fy /= fl
        m.fz /= fl
        if (far < 8 * sc + m.s * dt) {
          decoy.on = false
          m.on = false
          pushEvent(world, EVT_DECOY, m.targetType, m.targetId, 0, m.ownerId, 0, decoy.x, decoy.y, decoy.z)
          pushEvent(world, EVT_BLAST, 2, 0, 2, 0, 6, decoy.x, decoy.y, decoy.z)
          continue
        }
      } else if (tgtPlayer && !tgtPlayer.away) {
        const gx = tgtPlayer.x - m.x
        const gy = tgtPlayer.y - m.y
        const gz = tgtPlayer.z - m.z
        const far = Math.hypot(gx, gy, gz) || 1
        const tgo = Math.min(1.2, far / Math.max(60, m.s))
        const ax = gx + tgtPlayer.vx * tgo
        const ay = gy + tgtPlayer.vy * tgo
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
        const tti = far / Math.max(50, m.s)
        if (tti < tgtPlayer.threatT) {
          tgtPlayer.threatT = tti
          tgtPlayer.threatFrom = wrapAngle(Math.atan2(-gx, gy) - tgtPlayer.yaw)
        }
        if (far < 9 * sc + m.s * dt) {
          const rolling = tgtPlayer.stunt >= 0 && tgtPlayer.stunt <= PARRY
          const looping = (tgtPlayer.loop >= 0 && tgtPlayer.loop < 0.3) || (tgtPlayer.flipping && Math.abs(tgtPlayer.climbCmd) < 1.9)
          if (rolling || looping) {
            m.targetType = -1
            m.targetId = -1
            tgtPlayer.counterT = COUNTER_OPEN
            tgtPlayer.counterTargetType = 0
            tgtPlayer.counterTargetId = m.ownerId
            pushEvent(world, EVT_EVADE, 0, tgtPlayer.id, 0, m.ownerId, 0, tgtPlayer.x, tgtPlayer.y, tgtPlayer.z)
            continue
          }
          m.on = false
          pushEvent(world, EVT_BLAST, 0, m.ownerId, 0, tgtPlayer.id, 11, tgtPlayer.x, tgtPlayer.y, tgtPlayer.z)
          damagePlayer(world, tgtPlayer, FOE_MISSILE_HIT, 0, m.ownerId)
          continue
        }
      } else if (tgtBot) {
        const gx = tgtBot.x - m.x
        const gy = tgtBot.y - m.y
        const gz = tgtBot.z - m.z
        const far = Math.hypot(gx, gy, gz)
        const tgo = Math.min(1.2, far / Math.max(60, m.s))
        const ax = gx + tgtBot.vx * tgo
        const ay = gy + tgtBot.vy * tgo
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
          let hasSiblingSure = false
          if (m.sure) {
            for (let mi = 0; mi < world.missiles.length; mi++) {
              const o = world.missiles[mi]
              if (o !== m && o.on && o.sure && o.targetType === 1 && o.targetId === m.targetId) {
                hasSiblingSure = true
                break
              }
            }
          }
          if (hasSiblingSure) {
            pushEvent(world, EVT_BLAST, 0, m.ownerId, 1, tgtBot.id, 8, tgtBot.x, tgtBot.y, tgtBot.z)
          } else {
            damageBot(world, tgtBot, terrain, 99, 0, m.ownerId)
          }
          continue
        }
      } else {
        m.targetType = -1
        m.targetId = -1
      }
    }
    m.x += m.fx * m.s * dt
    m.y += m.fy * m.s * dt
    m.z += (m.fz * m.s + m.drop) * dt
    const ground = groundAt(terrain, m.x, m.y)
    if (m.z <= ground + 1 || m.t > (m.targetType >= 0 ? (m.sure ? 8 : 6.5) : 3.4)) {
      m.on = false
      pushEvent(world, EVT_BLAST, 2, 0, 2, 0, 10, m.x, m.y, Math.max(m.z, ground + 1))
    }
  }
}

function stepCollisionsAndHistoryPhase(world: WorldState, terrain: TerrainData, sc: number): void {
  // 6. Mid-air collisions in ascending entity ID order
  const wide = 12 * sc
  const tall = 6.5 * sc
  for (let i = 0; i < world.players.length; i++) {
    const pa = world.players[i]
    if (!pa.alive || pa.ghost || pa.truce > 0 || pa.away || world.matchState !== 0) continue
    // Human vs Human
    for (let j = i + 1; j < world.players.length; j++) {
      const pb = world.players[j]
      if (!pb.alive || pb.ghost || pb.truce > 0 || pb.away) continue
      if (Math.abs(pa.z - pb.z) < tall && Math.hypot(pa.x - pb.x, pa.y - pb.y) < wide) {
        killPlayer(world, pa, 2, 0)
        killPlayer(world, pb, 2, 0)
        break
      }
    }
    if (!pa.alive) continue
    // Human vs Bot
    for (const bot of world.bots) {
      if (bot.state !== 0) continue
      if (Math.abs(pa.z - bot.z) < tall && Math.hypot(pa.x - bot.x, pa.y - bot.y) < wide) {
        killPlayer(world, pa, 1, bot.id)
        killBot(world, bot, terrain, 2, 0)
        break
      }
    }
  }

  // 7. Record lag-comp pose history after tick completes
  for (const p of world.players) {
    if (p.alive && !p.ghost) {
      pushPoseHistory(p.history, world.tick, p.x, p.y, p.z, p.yaw, p.pitch, p.roll)
    }
  }
  for (const b of world.bots) {
    if (b.state === 0) {
      pushPoseHistory(b.history, world.tick, b.x, b.y, b.z, b.yaw, b.pitch, b.roll)
    }
  }
}

export function stepWorld(
  world: WorldState,
  inputsByPlayerId: ReadonlyMap<number, InputFrame>,
  terrain: TerrainData,
  dt: number,
): ReliableEvent[] {
  world.pendingEvents.length = 0
  world.tick++
  world.time += dt

  const sc = clamp(world.config.jetScale || 1, 0.4, 2)
  const roundsMax = Math.round(clamp(world.config.ammo, 0, 9999))
  const missilesMax = Math.round(clamp(world.config.missiles, 0, 99))
  const reloadT = clamp(world.config.reload, 0, 120)

  // Ensure ascending by player ID without allocating/sorting when already ordered
  for (let i = 1; i < world.players.length; i++) {
    if (world.players[i].id < world.players[i - 1].id) {
      world.players.sort((a, b) => a.id - b.id)
      break
    }
  }

  const mountScratch: MountPoint = {
    x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0,
  }
  const idleInputScratch: InputFrame = {
    seq: 0,
    turn: 0,
    climb: 0,
    thrust: 0,
    buttons: BTN_FLOWN,
    clientTimeMs: 0,
  }

  stepPlayersPhase(world, inputsByPlayerId, terrain, dt, sc, roundsMax, missilesMax, reloadT, mountScratch, idleInputScratch)
  stepBotsPhase(world, terrain, dt, sc)
  stepFlaresPhase(world, terrain, dt)
  stepShotsPhase(world, terrain, dt, sc)
  stepMissilesPhase(world, terrain, dt, sc)
  stepCollisionsAndHistoryPhase(world, terrain, sc)

  return world.pendingEvents
}

export function spawnPointForSlot(
  world: WorldState,
  terrain: TerrainData,
  slotIndex: number,
): { x: number; y: number; z: number; yaw: number } {
  const angle = (slotIndex / MAX_PLAYERS) * Math.PI * 2 + 0.45
  const radius = slotIndex === 0 ? 0 : 260
  const x = terrain.spawnX + Math.sin(angle) * radius
  const y = terrain.spawnY - Math.cos(angle) * radius
  const g = groundAt(terrain, x, y)
  const z = Math.max(world.config.altitude, g + 45)
  const yaw = slotIndex === 0 ? 0.9 : wrapAngle(angle + Math.PI)
  return { x, y, z, yaw }
}
