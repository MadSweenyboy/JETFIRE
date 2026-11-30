import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { createScene, DEFAULT_PARAMS } from '../src/lib/eject/scene.ts'

const TICK_RATE = 30
const SUBSTEPS = 2
const SUBSTEP_DT = 1 / (TICK_RATE * SUBSTEPS) // 1/60 s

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

function makeBaseParams(seed = 7) {
  return {
    ...DEFAULT_PARAMS,
    seed,
    intro: false,
    stunts: false,
    weapons: true,
    foeFire: false,
    sam: false,
    enemies: 0,
    wingmen: 0,
    crash: true,
    view: 'chase',
  }
}

function stepTick(scene: any) {
  for (let s = 0; s < SUBSTEPS; s++) {
    scene.step(SUBSTEP_DT)
  }
}

function sampleScene(scene: any, tick: number, includeP2 = false): TraceSample {
  const me = scene.radar.me
  const did = scene.did
  const ammo = scene.ammo
  const fl = scene.flareState
  const out: TraceSample = {
    tick,
    time: tick / TICK_RATE,
    x: me.x,
    y: me.y,
    z: me.z,
    yaw: me.yaw,
    pitch: me.pitch,
    ground: did.z - did.height,
    hull: scene.hull,
    rounds: ammo.rounds,
    missiles: ammo.missiles,
    flares: fl.left,
  }
  if (includeP2) {
    const net = scene.exportNetState?.()
    if (net && net.p2) {
      out.p2 = {
        x: net.p2.x,
        y: net.p2.y,
        z: net.p2.z,
        yaw: net.p2.yaw,
        pitch: net.p2.pitch,
        alive: !!net.p2.alive,
      }
    }
  }
  return out
}

function benchmarkBuildWorld() {
  const times: number[] = []
  const scene = createScene(makeBaseParams(7))
  for (let i = 0; i < 5; i++) {
    scene.setParams({ seed: 100 + i * 7, land: 0.33 })
    // worldDirty starts at 0.14s (8 frames at 60Hz). Step until rebuild triggers, measuring peak tick.
    let peak = 0
    for (let k = 0; k < 20; k++) {
      const t0 = performance.now()
      scene.step(SUBSTEP_DT)
      const dt = performance.now() - t0
      if (dt > peak) peak = dt
    }
    times.push(Number(peak.toFixed(2)))
  }
  const sorted = [...times].sort((a, b) => a - b)
  const avg = times.reduce((a, b) => a + b, 0) / times.length
  return { runsMs: times, avgMs: Number(avg.toFixed(2)), maxMs: sorted[sorted.length - 1] }
}

function recordStraight(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  const ticks = 300 // 10 s
  const samples: TraceSample[] = []
  scene.setKeys(0, 0, false, 0, true)
  for (let t = 0; t < ticks; t++) {
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1))
  }
  fs.writeFileSync(path.join(outDir, 'straight.json'), JSON.stringify({ name: 'straight', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordBoostClimbDive(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  const ticks = 300 // 10 s
  const samples: TraceSample[] = []
  for (let t = 0; t < ticks; t++) {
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
    scene.setKeys(turn, climb, boost)
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1))
  }
  fs.writeFileSync(path.join(outDir, 'boost-climb-dive.json'), JSON.stringify({ name: 'boost-climb-dive', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordTurnRoll(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  const ticks = 300 // 10 s
  const samples: TraceSample[] = []
  for (let t = 0; t < ticks; t++) {
    const turn = t < 150 ? 1 : -1
    const climb = t >= 60 && t < 200 ? 0.2 : 0
    const boost = t >= 30 && t < 120
    scene.setKeys(turn, climb, boost)
    if (t === 45 || t === 170) scene.roll()
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1))
  }
  fs.writeFileSync(path.join(outDir, 'turn-roll.json'), JSON.stringify({ name: 'turn-roll', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordLoops(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  const ticks = 300 // 10 s
  const samples: TraceSample[] = []
  for (let t = 0; t < ticks; t++) {
    // 0..100 explicit loop(1), 100..210 explicit loop(-1), 210..300 thrusting hard back climb
    if (t === 10) scene.loop(1)
    if (t === 110) scene.loop(-1)
    if (t >= 210) scene.setKeys(0, 1, true)
    else scene.setKeys(0.25, 0, false)
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1))
  }
  fs.writeFileSync(path.join(outDir, 'loops.json'), JSON.stringify({ name: 'loops', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordP1VsP2(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  scene.setLocalMp(true)
  // Force P2 to match P1 initial position/yaw? In localMp P2 spawns at offset. Let's capture P1 and P2 divergence under identical turn/climb/boost inputs from t=0..300
  const ticks = 300
  const samples: TraceSample[] = []
  for (let t = 0; t < ticks; t++) {
    const turn = Math.sin(t * 0.04) * 0.7
    const climb = Math.cos(t * 0.03) * 0.6
    const boost = (t % 120) < 40
    scene.setKeys(turn, climb, boost)
    scene.setKeysP2(turn, climb, boost)
    if (t === 50) { scene.roll(); scene.rollP2() }
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1, true))
  }
  fs.writeFileSync(path.join(outDir, 'p1-vs-p2.json'), JSON.stringify({ name: 'p1-vs-p2', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordWeapons(outDir: string) {
  const scene = createScene(makeBaseParams(7))
  const ticks = 180 // 6 s
  const samples: TraceSample[] = []
  for (let t = 0; t < ticks; t++) {
    scene.setKeys(0.2, 0.1, t < 60)
    scene.setFire(t >= 10 && t < 70)
    if (t === 20 || t === 50) scene.missile()
    if (t === 35) scene.flare()
    stepTick(scene)
    samples.push(sampleScene(scene, t + 1))
  }
  fs.writeFileSync(path.join(outDir, 'weapons.json'), JSON.stringify({ name: 'weapons', seed: 7, land: 0.33, ticks, samples }, null, 2))
}

function recordBotsTerrain(outDir: string) {
  const seeds = [7, 13, 42]
  const terrainProbes: Record<number, Array<{ x: number; y: number; z: number; ground: number }>> = {}
  for (const seed of seeds) {
    const scene = createScene({ ...makeBaseParams(seed), enemies: 0 })
    const pts: Array<{ x: number; y: number; z: number; ground: number }> = []
    scene.setKeys(0.45, 0.1, false)
    for (let t = 0; t < 150; t++) {
      stepTick(scene)
      if (t % 15 === 0) {
        const did = scene.did
        const me = scene.radar.me
        pts.push({ x: me.x, y: me.y, z: me.z, ground: did.z - did.height })
      }
    }
    terrainProbes[seed] = pts
  }

  const botScene = createScene({ ...makeBaseParams(7), enemies: 4, foeFire: true })
  const botTicks = 180 // 6 s
  const botSamples: Array<{ tick: number; foes: Array<{ x: number; y: number; z: number; state: number; hp: number; atk: boolean }> }> = []
  botScene.setKeys(0.3, 0, false)
  for (let t = 0; t < botTicks; t++) {
    stepTick(botScene)
    botSamples.push({
      tick: t + 1,
      foes: botScene.radar.foes.map((f: any) => ({ x: f.x, y: f.y, z: f.z, state: f.state, hp: f.hp, atk: f.atk })),
    })
  }
  fs.writeFileSync(
    path.join(outDir, 'bots-terrain.json'),
    JSON.stringify({ name: 'bots-terrain', seeds, terrainProbes, botTicks, botSamples }, null, 2),
  )
}

const outDir = path.resolve('tools/traces')
fs.mkdirSync(outDir, { recursive: true })

const bench = benchmarkBuildWorld()
console.log('buildWorld() benchmark:', JSON.stringify(bench))

recordStraight(outDir)
recordBoostClimbDive(outDir)
recordTurnRoll(outDir)
recordLoops(outDir)
recordP1VsP2(outDir)
recordWeapons(outDir)
recordBotsTerrain(outDir)

console.log('Recorded golden traces to', outDir)
