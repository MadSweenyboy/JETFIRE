// Pure deterministic terrain generator + LRU cache matching src/lib/eject/scene.ts bit-for-bit.
// Zero Node/DOM imports, zero Math.random/Date.now.

import { WORLD_N, WORLD_NM, WORLD_NSHIFT } from './constants.ts'

export interface TerrainData {
  readonly seed: number
  readonly land: number
  readonly heightMap: Uint8Array
  readonly matMap: Uint8Array
  readonly spawnX: number
  readonly spawnY: number
  readonly maxHeight: number
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}

export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
}

export function mulberry32(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash8(o: number): number {
  let h = Math.imul(o ^ (o >>> 13), 0x5bd1e995)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  return (h >>> 24) & 255
}

function addOctave(field: Float32Array, n: number, cell: number, amp: number, rnd: () => number): void {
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

function normalise(field: Float32Array): void {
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

export function buildTerrain(seed: number, landRaw: number): TerrainData {
  const N = WORLD_N
  const NM = WORLD_NM
  const NSHIFT = WORLD_NSHIFT
  const cleanSeed = seed | 0
  const land = clamp(landRaw, 0.02, 0.9)

  const heightMap = new Uint8Array(N * N)
  const matMap = new Uint8Array(N * N)
  const rnd = mulberry32(cleanSeed * 7919 + 13)
  // Consume the 256x256 nz table identically to scene.ts buildWorld() so RNG stream stays bit-aligned
  for (let i = 0; i < 256 * 256; i++) {
    rnd()
  }

  const E = new Float32Array(N * N)
  addOctave(E, N, 512, 0.55, rnd)
  addOctave(E, N, 256, 1, rnd)
  addOctave(E, N, 128, 0.5, rnd)
  addOctave(E, N, 64, 0.25, rnd)
  addOctave(E, N, 32, 0.11, rnd)
  addOctave(E, N, 16, 0.05, rnd)
  normalise(E)

  const bins = new Uint32Array(1024)
  for (let o = 0; o < E.length; o++) bins[(E[o] * 1023) | 0]++
  let acc = 0
  let sea = 1
  const target = (1 - land) * E.length
  for (let b = 0; b < 1024; b++) {
    acc += bins[b]
    if (acc >= target) {
      sea = (b + 1) / 1023
      break
    }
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

  let spawnX = 0
  let spawnY = 0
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
    if (landNear > best && landNear <= 5) {
      best = landNear
      spawnX = x
      spawnY = y
    }
  }

  let maxHeight = 0
  for (let o = 0; o < heightMap.length; o++) {
    if (heightMap[o] > maxHeight) maxHeight = heightMap[o]
  }

  return {
    seed: cleanSeed,
    land,
    heightMap,
    matMap,
    spawnX,
    spawnY,
    maxHeight,
  }
}

const TERRAIN_CACHE_CAP = 8
const terrainCache = new Map<string, TerrainData>()

export function getTerrain(seed: number, landRaw: number): TerrainData {
  const cleanSeed = seed | 0
  const land = clamp(landRaw, 0.02, 0.9)
  const key = `${cleanSeed}:${Math.round(land * 10000)}`
  const cached = terrainCache.get(key)
  if (cached) {
    terrainCache.delete(key)
    terrainCache.set(key, cached)
    return cached
  }
  const built = buildTerrain(cleanSeed, land)
  if (terrainCache.size >= TERRAIN_CACHE_CAP) {
    const oldestKey = terrainCache.keys().next().value
    if (oldestKey !== undefined) terrainCache.delete(oldestKey)
  }
  terrainCache.set(key, built)
  return built
}

export function prewarmTerrain(seed = 7, land = 0.33): TerrainData {
  return getTerrain(seed, land)
}

export function groundAt(terrain: TerrainData, x: number, y: number): number {
  return terrain.heightMap[(((y | 0) & WORLD_NM) << WORLD_NSHIFT) | ((x | 0) & WORLD_NM)]
}

export function matAt(terrain: TerrainData, x: number, y: number): number {
  return terrain.matMap[(((y | 0) & WORLD_NM) << WORLD_NSHIFT) | ((x | 0) & WORLD_NM)]
}

export function groundAhead(terrain: TerrainData, x: number, y: number, yaw: number, speed: number): number {
  const sn = Math.sin(yaw)
  const cs = Math.cos(yaw)
  let top = 0
  for (let i = 0; i <= 4; i++) {
    const d = speed * 0.16 * i
    for (let side = -1; side <= 1; side++) {
      const h = groundAt(terrain, x + sn * d + cs * side * 7, y - cs * d + sn * side * 7)
      if (h > top) top = h
    }
  }
  return top
}
