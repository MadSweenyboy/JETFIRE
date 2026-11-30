import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BOTS,
  BTN_BOOST,
  BTN_FIRE,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_LOOP_BACK,
  BTN_LOOP_FWD,
  BTN_MISSILE,
  BTN_ROLL,
  DEFAULT_WORLD_CONFIG,
  TICK_DT,
} from '../shared/constants.ts'
import { createPlayerState, createWorldState, stepWorld } from '../shared/sim.ts'
import { getTerrain, groundAt, wrapAngle } from '../shared/terrain.ts'
import type { InputFrame } from '../shared/types.ts'

interface TraceSample {
  tick: number
  time: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  ground: number
  hull: number
  rounds: number
  missiles: number
  flares: number
  p2?: { x: number; y: number; z: number; yaw: number; pitch: number; alive: boolean }
}

interface TraceFile {
  name: string
  seed: number
  land: number
  ticks: number
  samples: TraceSample[]
}

function loadTrace<T = TraceFile>(filename: string): T {
  const fullPath = path.resolve('tools/traces', filename)
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T
}

function runSinglePlayerParity(
  trace: TraceFile,
  inputAtTick: (t: number) => Omit<InputFrame, 'seq' | 'clientTimeMs'>,
  checkWeapons = false,
): { maxPosErr: number; maxHeadingDeg: number; maxPitchDeg: number } {
  const terrain = getTerrain(trace.seed, trace.land)
  const world = createWorldState(terrain, {
    ...DEFAULT_WORLD_CONFIG,
    seed: trace.seed,
    land: trace.land,
    altitude: 64,
    ceiling: 300,
    jetScale: 1,
    flareCooldown: 7,
    invertY: false,
    foeFire: false,
    crash: true,
    weapons: true,
  })
  const p = createPlayerState(0, 'P1', world.config, terrain.spawnX, terrain.spawnY, world.config.altitude, 0.9, 0)
  world.players.push(p)

  let maxPosErr = 0
  let maxHeadingDeg = 0
  let maxPitchDeg = 0

  for (let t = 0; t < trace.ticks; t++) {
    const raw = inputAtTick(t)
    const inputs = new Map<number, InputFrame>([
      [0, { seq: t + 1, clientTimeMs: t * 33, ...raw }],
    ])
    stepWorld(world, inputs, terrain, TICK_DT)

    const expected = trace.samples[t]
    const posErr = Math.hypot(p.x - expected.x, p.y - expected.y, p.z - expected.z)
    const headingDeg = (Math.abs(wrapAngle(p.yaw - expected.yaw)) * 180) / Math.PI
    const pitchDeg = (Math.abs(wrapAngle(p.pitch - expected.pitch)) * 180) / Math.PI

    if (posErr > maxPosErr) maxPosErr = posErr
    if (headingDeg > maxHeadingDeg) maxHeadingDeg = headingDeg
    if (pitchDeg > maxPitchDeg) maxPitchDeg = pitchDeg

    expect(posErr).toBeLessThan(6)
    expect(headingDeg).toBeLessThan(1.5)
    // (the golden traces come from solo scene.ts, which still has the ambient vertical bob; the online sim
    // deliberately does not: that is worth up to ~2 units of height, a little pitch, one terrain step)
    expect(pitchDeg).toBeLessThan(3.5)
    expect(Math.abs(groundAt(terrain, p.x, p.y) - expected.ground)).toBeLessThanOrEqual(3)

    if (checkWeapons) {
      expect(p.roundsLeft).toBe(expected.rounds)
      expect(p.missilesLeft).toBe(expected.missiles)
      expect(p.flareSets).toBe(expected.flares)
    }
  }

  return { maxPosErr, maxHeadingDeg, maxPitchDeg }
}

describe('shared/sim vs golden traces parity gate (< 6 px, < 1.5 deg)', () => {
  it('matches straight.json over 300 ticks (10s)', () => {
    const trace = loadTrace('straight.json')
    const res = runSinglePlayerParity(trace, () => ({
      turn: 0,
      climb: 0,
      thrust: 0,
      buttons: BTN_FLOWN,
    }))
    expect(res.maxPosErr).toBeLessThan(6)
    expect(res.maxHeadingDeg).toBeLessThan(1.5)
  })

  it('matches boost-climb-dive.json over 300 ticks (10s)', () => {
    const trace = loadTrace('boost-climb-dive.json')
    const res = runSinglePlayerParity(trace, (t) => {
      let turn = 0
      let climb = 0
      let boost = false
      if (t < 90) {
        climb = 0.8
        boost = true
      } else if (t < 180) {
        climb = -0.55
        boost = false
      } else if (t < 240) {
        turn = 0.5
        climb = 0.25
        boost = true
      } else {
        turn = -0.3
        climb = 0
        boost = false
      }
      return {
        turn,
        climb,
        thrust: 0,
        buttons: BTN_FLOWN | (boost ? BTN_BOOST : 0),
      }
    })
    expect(res.maxPosErr).toBeLessThan(6)
    expect(res.maxHeadingDeg).toBeLessThan(1.5)
  })

  it('matches turn-roll.json over 300 ticks (10s)', () => {
    const trace = loadTrace('turn-roll.json')
    const res = runSinglePlayerParity(trace, (t) => {
      const turn = t < 150 ? 1 : -1
      const climb = t >= 60 && t < 200 ? 0.2 : 0
      const boost = t >= 30 && t < 120
      const roll = t === 45 || t === 170
      return {
        turn,
        climb,
        thrust: 0,
        buttons: BTN_FLOWN | (boost ? BTN_BOOST : 0) | (roll ? BTN_ROLL : 0),
      }
    })
    expect(res.maxPosErr).toBeLessThan(6)
    expect(res.maxHeadingDeg).toBeLessThan(1.5)
  })

  it('matches loops.json over 300 ticks (10s)', () => {
    const trace = loadTrace('loops.json')
    const res = runSinglePlayerParity(trace, (t) => {
      let buttons = BTN_FLOWN
      if (t === 10) buttons |= BTN_LOOP_BACK
      if (t === 110) buttons |= BTN_LOOP_FWD
      if (t >= 210) {
        buttons |= BTN_BOOST
        return { turn: 0, climb: 1, thrust: 0, buttons }
      }
      return { turn: 0.25, climb: 0, thrust: 0, buttons }
    })
    expect(res.maxPosErr).toBeLessThan(6)
    expect(res.maxHeadingDeg).toBeLessThan(1.5)
  })

  it('matches weapons.json over 180 ticks (6s) including ammo, missiles, and flares', () => {
    const trace = loadTrace('weapons.json')
    const res = runSinglePlayerParity(
      trace,
      (t) => {
        let buttons = BTN_FLOWN
        if (t < 60) buttons |= BTN_BOOST
        if (t >= 10 && t < 70) buttons |= BTN_FIRE
        if (t === 20 || t === 50) buttons |= BTN_MISSILE
        if (t === 35) buttons |= BTN_FLARE
        return { turn: 0.2, climb: 0.1, thrust: 0, buttons }
      },
      true,
    )
    expect(res.maxPosErr).toBeLessThan(6)
    expect(res.maxHeadingDeg).toBeLessThan(1.5)
  })

  it('matches terrain elevation probes across seeds 7, 13, 42 and simulates 4 persistent bots cleanly', () => {
    const data = loadTrace<{
      name: string
      seeds: number[]
      terrainProbes: Record<string, Array<{ x: number; y: number; z: number; ground: number }>>
      botTicks: number
    }>('bots-terrain.json')

    for (const seed of data.seeds) {
      const terrain = getTerrain(seed, 0.33)
      const probes = data.terrainProbes[String(seed)]
      expect(probes.length).toBeGreaterThan(0)
      for (const pt of probes) {
        expect(groundAt(terrain, pt.x, pt.y)).toBe(pt.ground)
      }
    }

    const terrain7 = getTerrain(7, 0.33)
    const world = createWorldState(terrain7, { ...DEFAULT_WORLD_CONFIG, seed: 7, land: 0.33, foeFire: true })
    const p = createPlayerState(0, 'P1', world.config, terrain7.spawnX, terrain7.spawnY, world.config.altitude, 0.9, 0)
    world.players.push(p)

    for (let t = 0; t < data.botTicks; t++) {
      const inputs = new Map<number, InputFrame>([
        [0, { seq: t + 1, turn: 0.3, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: t * 33 }],
      ])
      stepWorld(world, inputs, terrain7, TICK_DT)
    }

    expect(world.bots).toHaveLength(BOTS)
    for (const bot of world.bots) {
      expect(Number.isFinite(bot.x)).toBe(true)
      expect(Number.isFinite(bot.y)).toBe(true)
      expect(Number.isFinite(bot.z)).toBe(true)
      if (bot.state === 0) {
        expect(bot.z).toBeGreaterThan(groundAt(terrain7, bot.x, bot.y))
      }
    }
  })

  it('documents original P1 vs P2 divergence in p1-vs-p2.json (validating unified P1 physics choice)', () => {
    const trace = loadTrace('p1-vs-p2.json')
    const last = trace.samples[trace.samples.length - 1]
    expect(last.p2).toBeDefined()
    const posGap = Math.hypot(last.x - last.p2!.x, last.y - last.p2!.y, last.z - last.p2!.z)
    expect(posGap).toBeGreaterThan(20)
  })
})
