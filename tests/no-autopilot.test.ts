import { describe, expect, it } from 'vitest'
import { BTN_BOOST, BTN_FLOWN, DEFAULT_WORLD_CONFIG, TICK_DT } from '../shared/constants.ts'
import { createPlayerState, createWorldState, stepOwnTick, stepWorld } from '../shared/sim.ts'
import { getTerrain } from '../shared/terrain.ts'
import type { InputFrame } from '../shared/types.ts'

const frame = (seq: number, turn: number, climb: number, buttons: number): InputFrame => ({
  seq,
  turn,
  climb,
  thrust: 0,
  buttons,
  clientTimeMs: seq * 33,
})

describe('online jets have no autopilot', () => {
  it('holds heading, pitch and height with a neutral stick, for any clock value', () => {
    const cfg = { ...DEFAULT_WORLD_CONFIG, crash: true }
    const terrain = getTerrain(cfg.seed, cfg.land)
    // two runs with wildly different clocks must be identical: nothing in flight depends on time
    const run = (t0: number) => {
      const p = createPlayerState(0, 'P', cfg, terrain.spawnX, terrain.spawnY, cfg.altitude + 40, 0.9, 0)
      let t = t0
      for (let i = 0; i < 30 * 20; i++) {
        stepOwnTick(p, frame(i + 1, 0, 0, 0), cfg, terrain, t)
        t += TICK_DT
      }
      return p
    }
    const a = run(0)
    const b = run(12345.6)
    expect(a.yaw).toBeCloseTo(0.9, 9)
    expect(a.yawRate).toBeCloseTo(0, 9)
    expect(a.pitch).toBeCloseTo(0, 6)
    expect(b.x).toBeCloseTo(a.x, 9)
    expect(b.y).toBeCloseTo(a.y, 9)
    expect(b.z).toBeCloseTo(a.z, 9)
    expect(b.yaw).toBeCloseTo(a.yaw, 12)
  })

  it('does not start weaving the moment the player lets go of the controls', () => {
    const cfg = { ...DEFAULT_WORLD_CONFIG, crash: true }
    const terrain = getTerrain(cfg.seed, cfg.land)
    const world = createWorldState(terrain, cfg)
    const p = createPlayerState(0, 'P', world.config, terrain.spawnX, terrain.spawnY, world.config.altitude + 40, 0.9, 0)
    world.players.push(p)
    let seq = 0
    // 3 s of turning hard with the stick held, then hands off for 20 s
    for (let i = 0; i < 90; i++) {
      stepWorld(world, new Map([[0, frame(++seq, 1, 0, BTN_FLOWN | BTN_BOOST)]]), terrain, TICK_DT)
    }
    const yawAtRelease = p.yaw
    let minZ = Infinity
    let maxZ = -Infinity
    for (let i = 0; i < 600; i++) {
      stepWorld(world, new Map([[0, frame(++seq, 0, 0, 0)]]), terrain, TICK_DT)
      if (i > 60) {
        minZ = Math.min(minZ, p.z)
        maxZ = Math.max(maxZ, p.z)
      }
    }
    // yaw rate eases to zero and the heading then stays put (no sine-wave steering)
    expect(Math.abs(p.yawRate)).toBeLessThan(1e-6)
    expect(Math.abs(p.yaw - yawAtRelease)).toBeLessThan(1.0) // the turn's own tail only
    const yawA = p.yaw
    for (let i = 0; i < 300; i++) {
      stepWorld(world, new Map([[0, frame(++seq, 0, 0, 0)]]), terrain, TICK_DT)
    }
    expect(p.yaw).toBeCloseTo(yawA, 9)
    expect(maxZ - minZ).toBeLessThan(1) // no vertical bob / altitude hunting
  })

  it('treats a missing input the same way (no BTN_FLOWN, no queued frame)', () => {
    const cfg = { ...DEFAULT_WORLD_CONFIG, crash: true }
    const terrain = getTerrain(cfg.seed, cfg.land)
    const world = createWorldState(terrain, cfg)
    const p = createPlayerState(0, 'P', world.config, terrain.spawnX, terrain.spawnY, world.config.altitude + 40, 0.3, 0)
    world.players.push(p)
    for (let i = 0; i < 900; i++) stepWorld(world, new Map(), terrain, TICK_DT)
    expect(p.yaw).toBeCloseTo(0.3, 9)
    expect(Math.abs(p.yawRate)).toBeLessThan(1e-9)
  })
})
