// @ts-nocheck
// 3D voxel model of the mobile/turret SAM Missile Launcher (28 x 24 x 26),
// modeled after the 10-view SAM_Launcher sprite sheet:
//   - Stepped circular olive-drab armored turntable base & pedestal collar
//   - Rotating turret cradle with elevating crossbeam yoke & hydraulic struts
//   - 4 parallel inclined side-by-side white-and-black-banded SAM missiles
//   - Cruciform rear fins, dark charcoal conical warhead nose cones, and olive guide rails

export const SAM_W = 28
export const SAM_L = 24
export const SAM_H = 26
export const SAM_PIVOT: readonly [number, number, number] = [0, 12, 0]

/**
 * Palette indices per family:
 *   family 0 ( 1.. 8): olive-drab armored base, pedestal, cradle & launch rails
 *   family 1 (17..23): dark steel nose cones/bands (17..19), white/light-grey missile tubes (20..22), amber stud (23)
 */
export const SAM_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 24, 28, 18, 0],
  [2, 42, 50, 32, 0],
  [3, 60, 71, 44, 0],
  [4, 82, 95, 58, 0],
  [5, 106, 121, 74, 0],
  [6, 132, 148, 94, 0],
  [7, 152, 168, 112, 0],
  // Missiles & hardware
  [17, 26, 29, 34, 1],
  [18, 48, 53, 62, 1],
  [19, 82, 90, 102, 1],
  [20, 156, 164, 174, 1],
  [21, 208, 214, 222, 1],
  [22, 238, 242, 246, 1],
  [23, 226, 154, 44, 1],
]

const O_SEAM = 1
const O_DK = 2
const O_LO = 3
const O_MID = 4
const O_HI = 5
const O_RIM = 6

const ST_DK = 17
const ST_MID = 18
const ST_HI = 19
const MS_LO = 20
const MS_MID = 21
const MS_HI = 22
const AMBER = 23

export function decodeSamLauncher(): Uint8Array {
  const W = SAM_W
  const L = SAM_L
  const H = SAM_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2 // 13.5
  const ck = 12.0

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  // 1. Stepped circular olive-drab armored turntable base (z = 0..2)
  for (let z = 0; z <= 2; z++) {
    const rad = z === 0 ? 8.8 : z === 1 ? 8.1 : 7.0
    for (let k = 0; k < L; k++) {
      for (let i = 0; i < W; i++) {
        const d = Math.hypot(i - ci, k - ck)
        if (d > rad) continue
        let v = z === 0 ? O_DK : z === 1 ? O_MID : O_HI
        if (d >= rad - 0.95) v = z === 0 ? O_SEAM : O_LO
        else if (z === 2 && Math.abs(d - 5.2) < 0.7) v = O_DK
        put(i, k, z, v)
      }
    }
  }
  // Base deck bolts / amber indicator stud
  put(ci + 3.5, ck - 4.2, 2, AMBER)
  put(ci - 3.5, ck - 4.2, 2, O_RIM)

  // 2. Central rotating turret pedestal & mechanical collar (z = 3..7)
  for (let z = 3; z <= 7; z++) {
    const rad = z <= 4 ? 4.4 : z <= 6 ? 3.8 : 4.2
    for (let k = Math.floor(ck - 5); k <= Math.ceil(ck + 5); k++) {
      for (let i = Math.floor(ci - 5); i <= Math.ceil(ci + 5); i++) {
        const d = Math.hypot(i - ci, k - ck)
        if (d > rad) continue
        let v = z === 4 ? O_SEAM : z === 5 ? O_MID : z === 7 ? O_HI : O_LO
        if (d >= rad - 0.85 && z !== 4) v = O_DK
        put(i, k, z, v)
      }
    }
  }

  // 3. Turret trunnion yoke & wide crossbeam rack (x = -10..+10, k = 10..14, z = 7..11)
  for (let z = 7; z <= 11; z++) {
    // Side yoke arms supporting the missile crossbar
    for (const side of [-1, 1]) {
      for (let dx = 3.5; dx <= 6.0; dx += 0.5) {
        for (let k = 10; k <= 14; k++) {
          put(ci + side * dx, k, z, z === 11 ? O_RIM : O_MID)
        }
      }
    }
  }
  // Horizontal crossbeam boom connecting all 4 missile stations
  for (let dx = -9.5; dx <= 9.5; dx += 0.5) {
    for (let k = 10.5; k <= 12.5; k += 0.5) {
      for (let z = 9.5; z <= 11.5; z += 0.5) {
        const edge = Math.abs(dx) > 8.7 || z > 11.1
        put(ci + dx, k, z, edge ? O_HI : O_LO)
      }
    }
  }

  // 4. Four parallel inclined side-by-side SAM missiles & olive launcher rails
  // Missile vector in (k, z): k runs back->front as k decreases, z increases upward (~42 deg pitch)
  const dirK = -0.74
  const dirZ = 0.67
  const perpK = dirZ // perpendicular up-back vector for rail offsets & fins
  const perpZ = -dirK
  const stations = [-7.5, -2.5, 2.5, 7.5]

  for (const xOff of stations) {
    const mx = ci + xOff
    const kStart = 18.2
    const zStart = 5.8

    // Inclined olive-drab launcher rail boom + cradle shoes underneath missile
    for (let t = 0.5; t <= 13.5; t += 0.45) {
      const ckRail = kStart + dirK * t + perpK * 1.45
      const czRail = zStart + dirZ * t + perpZ * 1.45
      for (let wx = -0.6; wx <= 0.6; wx += 0.5) {
        put(mx + wx, ckRail, czRail, t < 2 || t > 12 ? O_DK : O_MID)
        put(mx + wx, ckRail + perpK * 0.6, czRail + perpZ * 0.6, O_LO)
      }
      // Support saddle collar at t ~ 4 and t ~ 10
      if (Math.abs(t - 4.0) < 0.6 || Math.abs(t - 10.0) < 0.6) {
        for (let wx = -1.2; wx <= 1.2; wx += 0.5) {
          put(mx + wx, ckRail - perpK * 0.6, czRail - perpZ * 0.6, O_HI)
        }
      }
    }

    // Missile body along t = 0 .. 17.5
    for (let t = 0; t <= 17.5; t += 0.35) {
      const mk = kStart + dirK * t
      const mz = zStart + dirZ * t

      let rad = 1.05
      if (t >= 13.5) {
        // Pointed conical dark warhead nose cone
        const u = (t - 13.5) / 4.0
        rad = Math.max(0.25, 1.05 * (1 - u * 0.85))
      } else if (t < 1.2) {
        rad = 0.9
      }

      // Determine surface tone along missile length
      let toneTop = MS_HI
      let toneSide = MS_MID
      let toneLow = MS_LO
      if (t >= 13.5) {
        // Dark steel warhead cone
        toneTop = ST_HI
        toneSide = ST_MID
        toneLow = ST_DK
      } else if (t < 1.3 || (t >= 6.0 && t <= 7.2) || (t >= 12.1 && t <= 13.4)) {
        // Dark ring bands & exhaust collar (matching SAM Launcher.png)
        toneTop = ST_HI
        toneSide = ST_MID
        toneLow = ST_DK
      }

      for (let dx = -rad; dx <= rad; dx += 0.45) {
        for (let dp = -rad; dp <= rad; dp += 0.45) {
          if (dx * dx + dp * dp > rad * rad + 0.12) continue
          const kk = mk + perpK * dp
          const zz = mz + perpZ * dp
          const col = dp < -0.3 ? toneTop : dp > 0.3 ? toneLow : toneSide
          put(mx + dx, kk, zz, col)
        }
      }

      // Rear cruciform fins (t = 1.6 .. 4.0) & mid guidance fins (t = 8.4 .. 9.6)
      if ((t >= 1.6 && t <= 4.0) || (t >= 8.4 && t <= 9.6)) {
        const span = t <= 4.0 ? 2.1 - (4.0 - t) * 0.25 : 1.55
        for (let f = -span; f <= span; f += 0.5) {
          if (Math.abs(f) < 0.9) continue
          // Horizontal fins
          put(mx + f, mk, mz, ST_HI)
          // Vertical/perpendicular fins
          put(mx, mk + perpK * f, mz + perpZ * f, ST_HI)
        }
      }
    }
  }

  return grid
}
