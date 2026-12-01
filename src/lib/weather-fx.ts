// @ts-nocheck
// Procedural Pixel-Art Weather FX Engine (inspired by patch-gg/pixelfx):
//   - Rainy: 3D wind-slanted rain streaks below cloud deck + land/water impact splashes & ripples
//   - Thunderstorm: Heavy storm rain + midpoint-displacement forked lightning bolts + ground strike bursts & sheet flash
//   - Tornado: Land-tracking rotating voxel-ribbon vortex funnel + terrain/water-aware orbiting debris & dust collar

export type WeatherMode = 'calm' | 'rainy' | 'thunderstorm' | 'tornado'

const RAIN_MAX = 320
const SPLASH_MAX = 72
const DEBRIS_MAX = 40

interface RainDrop {
  rx: number
  ry: number
  z: number
  len: number
  speed: number
}

interface RainSplash {
  on: boolean
  t: number
  dur: number
  x: number
  y: number
  z: number
  wet: boolean
}

interface BoltSeg {
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  thick: number
}

interface TornadoDebris {
  hFrac: number
  angle: number
  omega: number
  radScale: number
  size: number
  kind: number // 0 dark splinter, 1 mid concrete/leaf, 2 spark/foam
}

export interface WeatherContext {
  W: number
  H: number
  N: number
  NM: number
  fb: Uint32Array
  zbuf: Float32Array
  camX: number
  camY: number
  camZ: number
  followX: number
  followY: number
  cAlt: number
  weather: WeatherMode
  cityOn: boolean
  time: number
  vK: number
  groundAt: (x: number, y: number) => number
  matAt: (x: number, y: number) => number
  project: (wx: number, wy: number, wz: number) => boolean
  getPrX: () => number
  getPrY: () => number
  getPrM: () => number
  getPrV: () => number
  pack: (r: number, g: number, b: number) => number
  blend: (bg: number, fg: number, alpha256: number) => number
  thread: (x0: number, y0: number, x1: number, y1: number, col: number, V: number, alpha?: number) => void
  onThunder?: (worldX: number, worldY: number, groundZ: number, isWater: boolean) => void
}

export function createWeatherFX() {
  let seed = 1337
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return ((seed >>> 0) / 4294967296)
  }

  const drops: RainDrop[] = Array.from({ length: RAIN_MAX }, () => ({
    rx: (rnd() - 0.5) * 640,
    ry: (rnd() - 0.5) * 640,
    z: rnd() * 90,
    len: 7 + rnd() * 7,
    speed: 195 + rnd() * 65,
  }))

  const splashes: RainSplash[] = Array.from({ length: SPLASH_MAX }, () => ({
    on: false, t: 0, dur: 0.24, x: 0, y: 0, z: 0, wet: false,
  }))
  let splashHead = 0

  // Thunderstorm lightning state
  let lightningTimer = 1.6
  let lightningLife = 0
  let lightningDur = 0.26
  let stormFlash = 0
  let boltSegs: BoltSeg[] = []
  let strikeX = 0
  let strikeY = 0
  let strikeZ = 0
  let strikeWet = false

  // Tornado state
  const tornado = {
    active: false,
    x: 0,
    y: 0,
    vx: 14,
    vy: 6,
    heading: 0.4,
    swayPhase: 0,
    groundZ: 2,
    mat: 7,
    dustT: 0,
  }
  const debris: TornadoDebris[] = Array.from({ length: DEBRIS_MAX }, (_, i) => ({
    hFrac: (i + 0.3) / DEBRIS_MAX,
    angle: rnd() * Math.PI * 2,
    omega: 4.5 + rnd() * 5.5,
    radScale: 0.85 + rnd() * 0.65,
    size: 1 + (i & 1),
    kind: i % 3,
  }))

  function addSplash(x: number, y: number, z: number, wet: boolean) {
    const s = splashes[splashHead]
    splashHead = (splashHead + 1) % SPLASH_MAX
    s.on = true
    s.t = 0
    s.dur = wet ? 0.28 : 0.18
    s.x = x
    s.y = y
    s.z = z
    s.wet = wet
  }

  function spawnLightning(ctx: WeatherContext) {
    // Prefer nearby high landmarks / skyscrapers / mountain peaks just like real cloud-to-ground lightning
    let bestX = ctx.followX + (rnd() - 0.5) * 420
    let bestY = ctx.followY + (rnd() - 0.5) * 420
    let bestH = ctx.groundAt(bestX, bestY)
    for (let i = 0; i < 12; i++) {
      const ang = rnd() * Math.PI * 2
      const dist = 65 + rnd() * 360
      const cx = ctx.followX + Math.cos(ang) * dist
      const cy = ctx.followY + Math.sin(ang) * dist
      const ch = ctx.groundAt(cx, cy)
      if (ch > bestH + 2 || (rnd() < 0.2 && ch >= 4)) {
        bestX = cx
        bestY = cy
        bestH = ch
      }
    }

    strikeX = bestX
    strikeY = bestY
    strikeZ = bestH
    strikeWet = ctx.matAt(bestX, bestY) < 4
    lightningDur = 0.22 + rnd() * 0.14
    lightningLife = lightningDur
    stormFlash = 0.85

    // Midpoint-displacement jagged bolt from cloud deck down to strike point
    const topZ = Math.max(bestH + 24, ctx.cAlt + 2)
    const steps = 10
    const pts: Array<{ x: number; y: number; z: number }> = []
    let ox = bestX + (rnd() - 0.5) * 26
    let oy = bestY + (rnd() - 0.5) * 26
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      const jitter = i === 0 || i === steps ? 0 : (1 - Math.abs(f - 0.5) * 0.4) * 14
      pts.push({
        x: ox + (bestX - ox) * f + (rnd() - 0.5) * jitter,
        y: oy + (bestY - oy) * f + (rnd() - 0.5) * jitter,
        z: topZ + (bestH - topZ) * f,
      })
    }

    boltSegs = []
    for (let i = 0; i < pts.length - 1; i++) {
      boltSegs.push({
        x0: pts[i].x, y0: pts[i].y, z0: pts[i].z,
        x1: pts[i + 1].x, y1: pts[i + 1].y, z1: pts[i + 1].z,
        thick: 2,
      })
      // Forked side branches in mid-air (PixelFX chain-lightning look)
      if (i >= 2 && i <= 7 && rnd() < 0.48) {
        let bx = pts[i].x
        let by = pts[i].y
        let bz = pts[i].z
        const dirX = (rnd() - 0.5) * 24
        const dirY = (rnd() - 0.5) * 24
        const bLen = 2 + ((rnd() * 2) | 0)
        for (let b = 0; b < bLen; b++) {
          const nx = bx + dirX * (0.45 + rnd() * 0.35)
          const ny = by + dirY * (0.45 + rnd() * 0.35)
          const nz = Math.max(bestH + 2, bz - (topZ - bestH) * (0.09 + rnd() * 0.08))
          boltSegs.push({ x0: bx, y0: by, z0: bz, x1: nx, y1: ny, z1: nz, thick: 1 })
          bx = nx; by = ny; bz = nz
        }
      }
    }

    ctx.onThunder?.(strikeX, strikeY, strikeZ, strikeWet)
  }

  function placeTornadoOnLand(ctx: WeatherContext) {
    let bestX = ctx.followX + 180
    let bestY = ctx.followY - 140
    let bestScore = -1e9
    for (let i = 0; i < 48; i++) {
      const ang = rnd() * Math.PI * 2
      const dist = 160 + rnd() * 320
      const tx = ctx.followX + Math.sin(ang) * dist
      const ty = ctx.followY - Math.cos(ang) * dist
      const m = ctx.matAt(tx, ty)
      const h = ctx.groundAt(tx, ty)
      const sc = (m >= 4 ? 100 : -50) - Math.abs(dist - 250) * 0.12 - (h > 35 ? 20 : 0)
      if (sc > bestScore) {
        bestScore = sc
        bestX = tx
        bestY = ty
      }
    }
    tornado.active = true
    tornado.x = bestX
    tornado.y = bestY
    tornado.heading = rnd() * Math.PI * 2
    tornado.vx = Math.sin(tornado.heading) * 16
    tornado.vy = -Math.cos(tornado.heading) * 16
    tornado.groundZ = ctx.groundAt(bestX, bestY)
    tornado.mat = ctx.matAt(bestX, bestY)
  }

  function step(
    dt: number,
    weather: WeatherMode,
    ctx: Pick<WeatherContext, 'followX' | 'followY' | 'cAlt' | 'time' | 'N' | 'cityOn' | 'groundAt' | 'matAt' | 'onThunder'>
  ) {
    if (stormFlash > 0) stormFlash = Math.max(0, stormFlash - dt * 3.8)
    if (lightningLife > 0) lightningLife = Math.max(0, lightningLife - dt)

    if (weather === 'calm') {
      tornado.active = false
      for (let i = 0; i < SPLASH_MAX; i++) splashes[i].on = false
      return
    }

    // Step splashes
    for (let i = 0; i < SPLASH_MAX; i++) {
      const s = splashes[i]
      if (!s.on) continue
      s.t += dt
      if (s.t >= s.dur) s.on = false
    }

    // Step 3D rain particles around follow point
    const activeCount = weather === 'rainy' ? 185 : RAIN_MAX
    const windVx = weather === 'tornado' ? 68 : weather === 'thunderstorm' ? 54 : 34
    const windVy = weather === 'tornado' ? 32 : weather === 'thunderstorm' ? 24 : 14
    const span = 640
    const half = 320
    const ceilZ = Math.max(12, ctx.cAlt)

    for (let i = 0; i < activeCount; i++) {
      const d = drops[i]
      d.rx += windVx * dt
      d.ry += windVy * dt
      d.z -= d.speed * (weather === 'rainy' ? 0.92 : 1.15) * dt

      // Wrap horizontally inside follow window
      if (d.rx > half) d.rx -= span
      else if (d.rx < -half) d.rx += span
      if (d.ry > half) d.ry -= span
      else if (d.ry < -half) d.ry += span

      const wx = ctx.followX + d.rx
      const wy = ctx.followY + d.ry
      const gz = ctx.groundAt(wx, wy)
      if (d.z <= gz) {
        if ((i & 3) === 0 && Math.abs(d.rx) < 220 && Math.abs(d.ry) < 220) {
          addSplash(wx, wy, gz, ctx.matAt(wx, wy) < 4)
        }
        d.z = gz + Math.max(8, ceilZ - gz) * (0.75 + rnd() * 0.25)
        if (d.z > ceilZ) d.z = ceilZ
      } else if (d.z > ceilZ + 2) {
        d.z = gz + rnd() * Math.max(8, ceilZ - gz)
      }
    }

    // Thunderstorm lightning timer
    if (weather === 'thunderstorm') {
      lightningTimer -= dt
      if (lightningTimer <= 0) {
        lightningTimer = 1.6 + rnd() * 2.8
        spawnLightning(ctx as WeatherContext)
      }
    }

    // Tornado tracking & orbiting debris
    if (weather === 'tornado') {
      if (!tornado.active || Math.hypot(tornado.x - ctx.followX, tornado.y - ctx.followY) > 950) {
        placeTornadoOnLand(ctx as WeatherContext)
      }
      tornado.swayPhase += dt * 2.6
      // Gentle random walk that biases back toward land when approaching open ocean
      tornado.heading += (rnd() - 0.5) * 1.4 * dt
      const lookX = tornado.x + Math.sin(tornado.heading) * 44
      const lookY = tornado.y - Math.cos(tornado.heading) * 44
      if (ctx.matAt(lookX, lookY) < 4 && ctx.matAt(tornado.x, tornado.y) >= 4) {
        tornado.heading += 2.2 * dt
      }
      // Also steer back gently if drifting too far from action
      const distToFollow = Math.hypot(tornado.x - ctx.followX, tornado.y - ctx.followY)
      if (distToFollow > 520) {
        const backAng = Math.atan2(ctx.followX - tornado.x, -(ctx.followY - tornado.y))
        const diff = Math.atan2(Math.sin(backAng - tornado.heading), Math.cos(backAng - tornado.heading))
        tornado.heading += diff * 0.8 * dt
      }
      const speed = 18
      tornado.vx = Math.sin(tornado.heading) * speed
      tornado.vy = -Math.cos(tornado.heading) * speed
      tornado.x += tornado.vx * dt
      tornado.y += tornado.vy * dt
      tornado.groundZ = ctx.groundAt(tornado.x, tornado.y)
      tornado.mat = ctx.matAt(tornado.x, tornado.y)

      for (let i = 0; i < DEBRIS_MAX; i++) {
        const db = debris[i]
        db.angle = (db.angle + db.omega * dt) % (Math.PI * 2)
        db.hFrac += (0.28 + 0.25 * db.hFrac) * dt
        if (db.hFrac > 1.0) db.hFrac -= 1.0
      }
    } else {
      tornado.active = false
    }
  }

  function draw(ctx: WeatherContext) {
    if (ctx.weather === 'calm') return

    const { W, H, fb, zbuf, pack, blend, thread } = ctx

    // 1. Tornado 3D Vortex Funnel + Landmass-Aware Debris
    if (ctx.weather === 'tornado' && tornado.active) {
      const baseZ = tornado.groundZ
      const topZ = Math.max(baseZ + 28, ctx.cAlt + 3)
      const hSpan = topZ - baseZ
      const isWater = tornado.mat < 4

      const colCore = pack(46, 56, 68)
      const colMid = pack(78, 94, 110)
      const colEdge = pack(124, 144, 162)
      const colSpray = pack(214, 238, 250)
      const colDust = isWater
        ? pack(190, 224, 242)
        : ctx.cityOn
          ? pack(128, 128, 136)
          : pack(132, 116, 86)

      // Collect & depth-sort rotating funnel patches farthest-to-nearest so back wall never draws over front
      const patches: Array<{
        sx: number
        sy: number
        pv: number
        rw: number
        rh: number
        col: number
        alpha: number
      }> = []
      const numRings = 34
      for (let r = 0; r <= numRings; r++) {
        const f = r / numRings
        const rz = baseZ + f * hSpan
        const swayX = Math.sin(tornado.swayPhase + f * 4.4) * (3 + 10 * f * (1 - f * 0.25))
        const swayY = Math.cos(tornado.swayPhase * 0.8 + f * 3.8) * (2.5 + 8 * f * (1 - f * 0.25))
        const cx = tornado.x + swayX
        const cy = tornado.y + swayY
        const radius = 5.5 + Math.pow(f, 1.55) * 34 + (f < 0.08 ? (0.08 - f) * 75 : 0)

        const pts = f > 0.6 ? 20 : 14
        const spin = tornado.swayPhase * 2.2 + f * 7.5
        for (let p = 0; p < pts; p++) {
          const a = spin + (p / pts) * Math.PI * 2
          const pxW = cx + Math.cos(a) * radius
          const pyW = cy + Math.sin(a) * radius
          if (!ctx.project(pxW, pyW, rz)) continue
          const sx = Math.round(ctx.getPrX())
          const sy = Math.round(ctx.getPrY())
          const pv = ctx.getPrV()
          const m = ctx.getPrM()
          const rw = Math.max(1, Math.round(radius * 0.34 * m))
          const rh = Math.max(1, Math.round((hSpan / numRings) * 1.1 * m))
          if (sx + rw < 0 || sx - rw >= W || sy + rh < 0 || sy - rh >= H) continue
          const band = (p + r) % 3
          const baseCol = f < 0.09 && isWater
            ? colSpray
            : band === 0
              ? colCore
              : band === 1
                ? colMid
                : colEdge
          const alpha = f > 0.85 ? 165 : f < 0.1 ? 195 : 225
          patches.push({ sx, sy, pv, rw, rh, col: baseCol, alpha })
        }
      }

      patches.sort((a, b) => b.pv - a.pv)
      for (let i = 0; i < patches.length; i++) {
        const pt = patches[i]
        const x0 = Math.max(0, pt.sx - pt.rw)
        const x1 = Math.min(W - 1, pt.sx + pt.rw)
        const y0 = Math.max(0, pt.sy - pt.rh)
        const y1 = Math.min(H - 1, pt.sy + pt.rh)
        for (let yy = y0; yy <= y1; yy++) {
          const row = yy * W
          for (let xx = x0; xx <= x1; xx++) {
            const o = row + xx
            if (zbuf[o] < pt.pv) continue
            fb[o] = pt.alpha >= 220 ? pt.col : blend(fb[o], pt.col, pt.alpha)
            if (pt.alpha >= 210 && pt.pv < zbuf[o]) zbuf[o] = pt.pv
          }
        }
      }

      // Ground debris & dust collar orbiting the funnel
      const debDark = isWater ? pack(134, 186, 224) : ctx.cityOn ? pack(72, 76, 84) : pack(62, 108, 52)
      const debSpark = isWater ? pack(238, 250, 255) : ctx.cityOn ? pack(248, 198, 92) : pack(162, 140, 102)
      for (let i = 0; i < DEBRIS_MAX; i++) {
        const db = debris[i]
        const f = db.hFrac
        const rz = baseZ + f * hSpan * 0.88
        const swayX = Math.sin(tornado.swayPhase + f * 4.4) * (3 + 10 * f * (1 - f * 0.25))
        const swayY = Math.cos(tornado.swayPhase * 0.8 + f * 3.8) * (2.5 + 8 * f * (1 - f * 0.25))
        const radius = (8.5 + Math.pow(f, 1.45) * 38) * db.radScale
        const wx = tornado.x + swayX + Math.cos(db.angle) * radius
        const wy = tornado.y + swayY + Math.sin(db.angle) * radius
        if (!ctx.project(wx, wy, rz)) continue
        const sx = Math.round(ctx.getPrX())
        const sy = Math.round(ctx.getPrY())
        const pv = ctx.getPrV()
        if (sx < 1 || sy < 1 || sx >= W - 1 || sy >= H - 1) continue
        const at = sy * W + sx
        if (zbuf[at] < pv) continue
        const col = db.kind === 0 ? debDark : db.kind === 1 ? colDust : debSpark
        fb[at] = col
        if (db.size > 1) {
          if (zbuf[at + 1] >= pv) fb[at + 1] = col
          if (zbuf[at + W] >= pv) fb[at + W] = col
        }
      }
    }

    // 2. 3D Pixel Rain Streaks & Ground/Water Impact Splashes (below cloud deck!)
    const activeCount = ctx.weather === 'rainy' ? 185 : RAIN_MAX
    const rainCol = ctx.weather === 'rainy' ? pack(172, 212, 246) : pack(190, 224, 255)
    const windRatioX = ctx.weather === 'tornado' ? 0.28 : ctx.weather === 'thunderstorm' ? 0.21 : 0.14
    const windRatioY = ctx.weather === 'tornado' ? 0.14 : ctx.weather === 'thunderstorm' ? 0.1 : 0.06
    const rainAlpha = ctx.weather === 'rainy' ? 132 : 168

    for (let i = 0; i < activeCount; i++) {
      const d = drops[i]
      const wx = ctx.followX + d.rx
      const wy = ctx.followY + d.ry
      const gz = ctx.groundAt(wx, wy)
      if (d.z <= gz + 0.5 || d.z > ctx.cAlt + 1) continue
      if (!ctx.project(wx, wy, d.z)) continue
      const x1 = ctx.getPrX()
      const y1 = ctx.getPrY()
      const pv = ctx.getPrV()
      if (x1 < -8 || y1 < -8 || x1 >= W + 8 || y1 >= H + 8) continue
      const topZ = Math.min(ctx.cAlt, d.z + d.len)
      if (!ctx.project(wx - d.len * windRatioX, wy - d.len * windRatioY, topZ)) continue
      const x0 = ctx.getPrX()
      const y0 = ctx.getPrY()
      thread(x0, y0, x1, y1, rainCol, pv, rainAlpha)
    }

    // Rain splash ripples (water) and splash crowns (land/rooftops)
    const splashWaterCol = pack(220, 244, 255)
    const splashLandCol = pack(196, 226, 248)
    for (let i = 0; i < SPLASH_MAX; i++) {
      const s = splashes[i]
      if (!s.on) continue
      if (!ctx.project(s.x, s.y, s.z + 0.3)) continue
      const sx = Math.round(ctx.getPrX())
      const sy = Math.round(ctx.getPrY())
      const pv = ctx.getPrV() - 1
      if (sx < 3 || sy < 3 || sx >= W - 3 || sy >= H - 3) continue
      const u = s.t / s.dur
      const alpha = Math.round(210 * (1 - u))
      if (alpha < 12) continue
      if (s.wet) {
        const rad = Math.max(1, Math.round((1 + u * 3.5) * Math.min(1.6, Math.max(0.4, ctx.getPrM()))))
        for (const [ox, oy] of [[-rad, 0], [rad, 0], [0, -Math.max(1, rad >> 1)], [0, Math.max(1, rad >> 1)]]) {
          const px = sx + ox
          const py = sy + oy
          if (px < 0 || py < 0 || px >= W || py >= H) continue
          const o = py * W + px
          if (zbuf[o] < pv) continue
          fb[o] = blend(fb[o], splashWaterCol, alpha)
        }
      } else {
        const up = Math.max(1, Math.round(Math.sin(u * Math.PI) * 2.5))
        for (const [ox, oy] of [[-1, -up], [1, -up], [0, -up - 1]]) {
          const px = sx + ox
          const py = sy + oy
          if (px < 0 || py < 0 || px >= W || py >= H) continue
          const o = py * W + px
          if (zbuf[o] < pv) continue
          fb[o] = blend(fb[o], splashLandCol, alpha)
        }
      }
    }

    // 3. Thunderstorm Forked Lightning Bolt + Ground/Water Impact Burst
    if (ctx.weather === 'thunderstorm' && lightningLife > 0 && boltSegs.length > 0) {
      const fade = lightningLife / Math.max(0.01, lightningDur)
      const flicker = ((Math.floor(ctx.time * 42) & 1) === 0 ? 1 : 0.72) * fade
      const outerAlpha = Math.round(215 * flicker)
      const coreAlpha = Math.round(255 * Math.min(1, flicker * 1.25))
      const colOuter = pack(78, 178, 255)
      const colCore = pack(244, 252, 255)

      for (let i = 0; i < boltSegs.length; i++) {
        const seg = boltSegs[i]
        if (!ctx.project(seg.x0, seg.y0, seg.z0)) continue
        const x0 = ctx.getPrX()
        const y0 = ctx.getPrY()
        const v0 = ctx.getPrV()
        if (!ctx.project(seg.x1, seg.y1, seg.z1)) continue
        const x1 = ctx.getPrX()
        const y1 = ctx.getPrY()
        const vMin = Math.min(v0, ctx.getPrV()) - 2

        if (seg.thick > 1) {
          thread(x0 - 1, y0, x1 - 1, y1, colOuter, vMin, outerAlpha)
          thread(x0 + 1, y0, x1 + 1, y1, colOuter, vMin, outerAlpha)
        } else {
          thread(x0, y0, x1, y1, colOuter, vMin, outerAlpha)
        }
        thread(x0, y0, x1, y1, colCore, vMin, coreAlpha)
      }

      // Ground strike glow & PixelFX impact flash burst
      if (ctx.project(strikeX, strikeY, strikeZ + 1)) {
        const bx = Math.round(ctx.getPrX())
        const by = Math.round(ctx.getPrY())
        const bv = ctx.getPrV() - 3
        const rad = Math.max(2, Math.round(6 * flicker * Math.min(2, Math.max(0.5, ctx.getPrM()))))
        for (let dy = -rad; dy <= rad; dy++) {
          const py = by + dy
          if (py < 0 || py >= H) continue
          for (let dx = -rad; dx <= rad; dx++) {
            const px = bx + dx
            if (px < 0 || px >= W) continue
            const d2 = dx * dx + dy * dy
            if (d2 > rad * rad) continue
            const o = py * W + px
            if (zbuf[o] < bv) continue
            const c = d2 <= rad * rad * 0.35 ? colCore : colOuter
            fb[o] = blend(fb[o], c, Math.round(230 * flicker * (1 - d2 / (rad * rad + 1))))
          }
        }
      }
    }

    // 4. Cockpit glass rain streaks when inside cockpit view
    if (ctx.vK > 0.55) {
      const streaks = ctx.weather === 'rainy' ? 14 : 26
      const glassCol = pack(196, 228, 255)
      for (let i = 0; i < streaks; i++) {
        const rx = ((i * 97 + ((ctx.time * 24) | 0)) % Math.max(16, W - 16)) + 8
        const ry = ((i * 53 + Math.floor(ctx.time * 165)) % Math.max(16, H - 16)) + 8
        const len = 3 + (i % 4)
        for (let k = 0; k < len; k++) {
          const py = ry + k
          if (py >= H) break
          const o = py * W + rx
          fb[o] = blend(fb[o], glassCol, 110)
        }
      }
    }
  }

  return {
    step,
    draw,
    get stormFlash() {
      return stormFlash
    },
    get tornado() {
      return tornado
    },
  }
}
