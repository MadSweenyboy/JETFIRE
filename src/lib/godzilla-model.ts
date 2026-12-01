// @ts-nocheck
// Articulated 3D Voxel Godzilla model (Torso/Legs, Tail, Left/Right Clawed Arms, Upper Head, Hinged Lower Jaw)
// Modeled after the uploaded pixel/voxel Godzilla reference sheets:
//   - Deep navy-charcoal scaly hide (indices 1..5)
//   - Segmented teal-cyan chest & abdominal plates (indices 17..20)
//   - Bone-white toe/hand claws & sharp fangs (indices 21..22)
//   - Crimson roaring mouth & tongue (indices 23..24)
//   - Glowing electric-blue / cyan-white dorsal plates & eyes (indices 33..37)

export const GZ_W = 24
export const GZ_L = 22
export const GZ_H = 34
export const GZ_PIVOT: readonly [number, number, number] = [0, 11, 0]

export const GZ_TAIL_W = 12
export const GZ_TAIL_L = 26
export const GZ_TAIL_H = 18
export const GZ_TAIL_PIVOT: readonly [number, number, number] = [0, 2, 4]

export const GZ_ARM_W = 9
export const GZ_ARM_L = 12
export const GZ_ARM_H = 13
export const GZ_ARM_PIVOT: readonly [number, number, number] = [0, 9.5, 10]

export const GZ_HEAD_W = 12
export const GZ_HEAD_L = 16
export const GZ_HEAD_H = 12
export const GZ_HEAD_PIVOT: readonly [number, number, number] = [0, 12.5, 3.0]

export const GZ_JAW_W = 10
export const GZ_JAW_L = 12
export const GZ_JAW_H = 5
export const GZ_JAW_PIVOT: readonly [number, number, number] = [0, 10.5, 3.0]

// Attachment offsets in Torso local voxel units (x=right, y=forward, z=up)
export const GZ_TAIL_ATTACH: readonly [number, number, number] = [0, -6.5, 7.5]
export const GZ_ARM_L_ATTACH: readonly [number, number, number] = [-7.8, 2.2, 24.5]
export const GZ_ARM_R_ATTACH: readonly [number, number, number] = [7.8, 2.2, 24.5]
export const GZ_HEAD_ATTACH: readonly [number, number, number] = [0, 2.8, 32.0]
export const GZ_JAW_IN_HEAD: readonly [number, number, number] = [0, 0.2, -0.2]
export const GZ_MOUTH_IN_HEAD: readonly [number, number, number] = [0, 7.8, -0.3]

// Default tall height is ~44 voxels from soles to skull crown; 44 * 2.51 = ~110.5 world units (~1.7x tallest 65u skyscraper)
export const GZ_BASE_HEIGHT_VOX = 44

/**
 * Palette format: [idx, r, g, b, family]
 * family 0 (1..5): scaly charcoal-navy hide (graded with time of day)
 * family 1 (17..20): segmented teal-cyan belly plates (graded slightly)
 * family 2 (21..22): bone claws & white fangs
 * family 3 (23..24): crimson mouth & tongue
 * family 4 (33..37): electric-blue dorsal spines & glowing cyan eyes (emissive!)
 */
export const GODZILLA_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 18, 26, 38, 0],
  [2, 30, 44, 62, 0],
  [3, 44, 64, 88, 0],
  [4, 62, 88, 118, 0],
  [5, 84, 116, 150, 0],
  // Belly / chest plates
  [17, 22, 92, 122, 1],
  [18, 36, 128, 166, 1],
  [19, 56, 166, 206, 1],
  [20, 92, 202, 236, 1],
  // Claws & fangs
  [21, 186, 180, 164, 2],
  [22, 242, 238, 228, 2],
  // Roaring mouth
  [23, 138, 30, 36, 3],
  [24, 206, 58, 62, 3],
  // Dorsal crystals & eyes
  [33, 16, 86, 210, 4],
  [34, 28, 136, 248, 4],
  [35, 58, 192, 255, 4],
  [36, 136, 232, 255, 4],
  [37, 226, 250, 255, 4],
]

const SK_SEAM = 1
const SK_DK = 2
const SK_MID = 3
const SK_HI = 4
const SK_RIM = 5

const BL_DK = 17
const BL_MID = 18
const BL_HI = 19
const BL_RIM = 20

const CLAW_BASE = 21
const CLAW_TIP = 22
const MAW_DK = 23
const MAW_HI = 24

const SP_DK = 33
const SP_MID = 34
const SP_HI = 35
const SP_CORE = 36
const SP_WHITE = 37

function scaleTone(i: number, k: number, z: number, edge: boolean): number {
  if (edge) return SK_DK
  const checker = ((Math.round(i) + Math.round(k) + Math.round(z)) & 1) === 0
  const rib = (Math.round(z) % 3) === 0
  return checker || rib ? SK_HI : SK_MID
}

export function decodeGodzillaTorso(): Uint8Array {
  const W = GZ_W
  const L = GZ_L
  const H = GZ_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  // 1. Massive planted 3-toed kaiju feet & claws (z = 0..3)
  for (const side of [-1, 1]) {
    const fx = ci + side * 6.0
    const fk = 10.2
    for (let z = 0; z <= 3; z++) {
      const rw = z === 0 ? 3.5 : z === 1 ? 3.2 : 2.7
      const rl = z === 0 ? 4.4 : z === 1 ? 4.0 : 3.4
      for (let dk = -4.5; dk <= 4.5; dk += 0.5) {
        for (let di = -4; di <= 4; di += 0.5) {
          if ((di * di) / (rw * rw) + (dk * dk) / (rl * rl) > 1) continue
          const isEdge = Math.abs(di) > rw - 0.8
          put(fx + di, fk + dk, z, z === 0 ? SK_SEAM : scaleTone(fx + di, fk + dk, z, isEdge))
        }
      }
    }
    // 3 stout forward toe claws per foot
    for (const tOff of [-2.0, 0, 2.0]) {
      for (let t = 0; t <= 2.4; t += 0.4) {
        put(fx + tOff, fk - 3.6 - t, 0, t > 1.2 ? CLAW_TIP : CLAW_BASE)
        put(fx + tOff, fk - 3.4 - t * 0.7, 1, t > 1.0 ? CLAW_TIP : CLAW_BASE)
      }
    }
  }

  // 2. Muscular thighs & calves (z = 3..15)
  for (let z = 3; z <= 15; z++) {
    const u = (z - 3) / 12
    const legOff = 6.0 - u * 1.4
    const legK = 10.8 + Math.sin(u * Math.PI) * 1.2
    const rx = 2.6 + Math.sin(u * Math.PI * 0.85) * 1.8
    const rk = 3.1 + Math.sin(u * Math.PI * 0.85) * 2.1
    for (const side of [-1, 1]) {
      for (let dk = -6; dk <= 6; dk += 0.5) {
        for (let di = -5; di <= 5; di += 0.5) {
          const d = (di * di) / (rx * rx) + (dk * dk) / (rk * rk)
          if (d > 1) continue
          const col = scaleTone(ci + side * legOff + di, legK + dk, z, d > 0.78)
          put(ci + side * legOff + di, legK + dk, z, col)
        }
      }
    }
  }

  // 3. Heavy torso, hips, chest & neck base (z = 6..33)
  for (let z = 6; z < H; z++) {
    const u = (z - 6) / (H - 6)
    // Broad at hips/belly (u ~ 0.25), tapering up to chest & neck (u ~ 1.0)
    const widthR = z < 16 ? 5.6 + Math.sin(((z - 6) / 10) * Math.PI * 0.5) * 2.0 : 7.6 - (z - 16) * 0.23
    const depthR = z < 16 ? 5.2 + Math.sin(((z - 6) / 10) * Math.PI * 0.5) * 1.8 : 7.0 - (z - 16) * 0.18
    const centerK = 11.2 - u * 2.8 // leans forward slightly toward upper chest & neck
    const plateBand = (Math.floor(z / 2) & 1) === 0

    for (let dk = -8; dk <= 8; dk += 0.5) {
      for (let di = -9; di <= 9; di += 0.5) {
        const ell = (di * di) / (widthR * widthR) + (dk * dk) / (depthR * depthR)
        if (ell > 1) continue
        const ii = ci + di
        const kk = centerK + dk
        // Front segmented teal-cyan belly/chest armor
        const isFront = dk < -depthR * 0.42 && Math.abs(di) < widthR * 0.56 && z >= 8
        let v: number
        if (isFront) {
          if ((z & 1) === 0 && dk < -depthR * 0.65) v = BL_DK
          else v = Math.abs(di) < widthR * 0.26 ? (plateBand ? BL_RIM : BL_HI) : BL_MID
        } else {
          v = scaleTone(ii, kk, z, ell > 0.82)
        }
        put(ii, kk, z, v)
      }
    }
  }

  // 4. Jagged glowing electric-blue dorsal spine plates along back (z = 8..33)
  const spineCenters = [9, 13, 17, 21, 25, 29, 32]
  for (let s = 0; s < spineCenters.length; s++) {
    const cz = spineCenters[s]
    const u = (cz - 6) / (H - 6)
    const depthR = cz < 16 ? 5.2 + Math.sin(((cz - 6) / 10) * Math.PI * 0.5) * 1.8 : 7.0 - (cz - 16) * 0.18
    const backK = 11.2 - u * 2.8 + depthR * 0.85
    // Middle spines are tallest/most dramatic (like MonsterVerse / pixel reference sheets)
    const finLen = cz >= 16 && cz <= 26 ? 5.2 : 3.8
    const finH = cz >= 16 && cz <= 26 ? 2.4 : 1.8

    for (const rowOff of [-1.4, 0, 1.4]) {
      const sideScale = rowOff === 0 ? 1.0 : 0.72
      for (let t = 0; t <= finLen * sideScale; t += 0.4) {
        const taper = 1 - t / (finLen * sideScale + 0.1)
        const hSpan = finH * taper
        for (let dz = -hSpan; dz <= hSpan; dz += 0.45) {
          const v =
            t > finLen * sideScale * 0.68
              ? SP_WHITE
              : t > finLen * sideScale * 0.4
                ? SP_CORE
                : Math.abs(dz) < hSpan * 0.5
                  ? SP_HI
                  : SP_MID
          put(ci + rowOff, backK + t, cz + dz + t * 0.35, v)
          if (rowOff === 0 && taper > 0.35) {
            put(ci - 0.5, backK + t, cz + dz + t * 0.35, SP_MID)
            put(ci + 0.5, backK + t, cz + dz + t * 0.35, SP_MID)
          }
        }
      }
    }
  }

  return grid
}

export function decodeGodzillaTail(): Uint8Array {
  const W = GZ_TAIL_W
  const L = GZ_TAIL_L
  const H = GZ_TAIL_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  // Sweeping muscular tail curving down toward ground then upward at tip
  for (let k = 0; k < L; k++) {
    const t = k / (L - 1)
    const rad = Math.max(0.9, 4.4 * Math.pow(1 - t, 0.72))
    const zCenter = 4.2 - Math.sin(t * Math.PI * 0.75) * 2.5 + Math.pow(Math.max(0, t - 0.42) / 0.58, 1.55) * 11.5

    for (let dz = -rad; dz <= rad; dz += 0.45) {
      for (let di = -rad; di <= rad; di += 0.45) {
        const d2 = di * di + dz * dz
        if (d2 > rad * rad) continue
        const col = dz < -rad * 0.45 && t < 0.7
          ? BL_DK
          : scaleTone(ci + di, k, zCenter + dz, d2 > rad * rad * 0.75)
        put(ci + di, k, zCenter + dz, col)
      }
    }

    // Tail dorsal spine fins every 3 units
    if (k >= 2 && k <= L - 3 && k % 3 === 0) {
      const spH = Math.max(1.4, 3.6 * (1 - t * 0.62))
      for (let s = 0; s <= spH; s += 0.45) {
        const v = s > spH * 0.65 ? SP_WHITE : s > spH * 0.35 ? SP_CORE : SP_HI
        put(ci, k + s * 0.25, zCenter + rad + s, v)
        if (s < spH * 0.6) {
          put(ci - 0.6, k + s * 0.2, zCenter + rad + s * 0.8, SP_MID)
          put(ci + 0.6, k + s * 0.2, zCenter + rad + s * 0.8, SP_MID)
        }
      }
    }
  }

  return grid
}

export function decodeGodzillaArm(side: -1 | 1): Uint8Array {
  const W = GZ_ARM_W
  const L = GZ_ARM_L
  const H = GZ_ARM_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  // Segment 1: Muscular shoulder & upper arm descending/angled slightly outward
  for (let t = 0; t <= 1; t += 0.08) {
    const ax = ci + side * t * 0.8
    const ak = 9.5 - t * 2.5
    const az = 10.0 - t * 5.2
    const rad = 2.2 - t * 0.45
    for (let dz = -rad; dz <= rad; dz += 0.45) {
      for (let dk = -rad; dk <= rad; dk += 0.45) {
        for (let di = -rad; di <= rad; di += 0.45) {
          if (di * di + dk * dk + dz * dz > rad * rad) continue
          put(ax + di, ak + dk, az + dz, scaleTone(ax + di, ak + dk, az + dz, false))
        }
      }
    }
  }

  // Segment 2: Forearm reaching forward & slightly inward with clawed hand
  for (let t = 0; t <= 1; t += 0.08) {
    const ax = ci + side * (0.8 - t * 0.6)
    const ak = 7.0 - t * 4.5
    const az = 4.8 + t * 1.4
    const rad = 1.75 - t * 0.25
    for (let dz = -rad; dz <= rad; dz += 0.45) {
      for (let dk = -rad; dk <= rad; dk += 0.45) {
        for (let di = -rad; di <= rad; di += 0.45) {
          if (di * di + dk * dk + dz * dz > rad * rad) continue
          put(ax + di, ak + dk, az + dz, t > 0.72 ? SK_HI : scaleTone(ax + di, ak + dk, az + dz, false))
        }
      }
    }
  }

  // 3 Razor Claws at hand tip (k = 0..2)
  for (const cOff of [-1.2, 0, 1.2]) {
    put(ci + cOff, 1.6, 6.2, CLAW_BASE)
    put(ci + cOff, 0.7, 5.9, CLAW_TIP)
  }

  return grid
}

export function decodeGodzillaHeadUpper(): Uint8Array {
  const W = GZ_HEAD_W
  const L = GZ_HEAD_L
  const H = GZ_HEAD_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  // Skull cranium + tapered snout from back (k=14) forward to nose tip (k=1)
  for (let k = 1; k <= 14; k++) {
    const t = (k - 1) / 13 // 0 = nose tip, 1 = back of neck/skull
    const rw = 1.9 + t * 3.1
    const zBot = k < 9 ? 3.2 : 1.0
    const zTop = 6.2 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5) * 3.0

    for (let z = zBot; z <= zTop; z += 0.5) {
      for (let di = -rw; di <= rw; di += 0.5) {
        const edge = Math.abs(di) > rw - 0.8 || z > zTop - 0.7
        // Crimson inner roof of mouth along front snout underside
        if (k < 8 && z <= 3.7 && Math.abs(di) < rw - 0.8) {
          put(ci + di, k, z, MAW_DK)
        } else {
          put(ci + di, k, z, scaleTone(ci + di, k, z, edge))
        }
      }
    }
  }

  // Fierce armored brow ridges + glowing electric-cyan eyes (k = 6..8, z = 6..8)
  for (const side of [-1, 1]) {
    put(ci + side * 2.8, 7, 6.8, SP_WHITE)
    put(ci + side * 2.8, 6, 6.8, SP_CORE)
    put(ci + side * 3.0, 7, 7.6, SK_RIM)
    put(ci + side * 3.0, 6, 7.5, SK_RIM)
  }

  // Sharp white upper fangs (along snout rim k = 2..7, z = 2.6..3.2)
  for (let k = 2; k <= 7; k += 2) {
    const rw = 1.9 + ((k - 1) / 13) * 3.1 - 0.5
    put(ci - rw, k, 2.5, CLAW_TIP)
    put(ci + rw, k, 2.5, CLAW_TIP)
  }
  put(ci - 0.8, 1.5, 2.5, CLAW_TIP)
  put(ci + 0.8, 1.5, 2.5, CLAW_TIP)

  // Glowing blue neck/crown dorsal crests at back of skull
  for (let k = 10; k <= 14; k += 2) {
    for (let dz = 0; dz <= 2.4; dz += 0.5) {
      put(ci, k + dz * 0.3, 8.8 + dz, dz > 1.4 ? SP_WHITE : SP_HI)
    }
  }

  return grid
}

export function decodeGodzillaJawLower(): Uint8Array {
  const W = GZ_JAW_W
  const L = GZ_JAW_L
  const H = GZ_JAW_H
  const grid = new Uint8Array(W * L * H)
  const ci = (W - 1) / 2

  const put = (i: number, k: number, z: number, v: number) => {
    const ii = Math.round(i)
    const kk = Math.round(k)
    const zz = Math.round(z)
    if (ii >= 0 && ii < W && kk >= 0 && kk < L && zz >= 0 && zz < H) {
      grid[(zz * L + kk) * W + ii] = v
    }
  }

  for (let k = 1; k <= 10; k++) {
    const t = (k - 1) / 9
    const rw = 1.6 + t * 2.4
    for (let z = 1; z <= 3; z += 0.5) {
      for (let di = -rw; di <= rw; di += 0.5) {
        const inner = z >= 2.5 && k < 8 && Math.abs(di) < rw - 0.8
        const v = inner ? (k < 6 ? MAW_HI : MAW_DK) : z <= 1.5 ? BL_DK : SK_MID
        put(ci + di, k, z, v)
      }
    }
    if (k >= 2 && k <= 7 && (k & 1) === 0) {
      put(ci - rw + 0.3, k, 3.6, CLAW_TIP)
      put(ci + rw - 0.3, k, 3.6, CLAW_TIP)
    }
  }
  put(ci - 0.7, 1.4, 3.6, CLAW_TIP)
  put(ci + 0.7, 1.4, 3.6, CLAW_TIP)

  return grid
}
