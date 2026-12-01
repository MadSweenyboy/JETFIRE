// @ts-nocheck
// Articulated 3D Voxel King Kong model (Torso/Legs, Peaked Gorilla Head, Massive Swinging/Pounding Arms)
// Modeled after the uploaded pixel-art King Kong reference & animation sheets:
//   - Dark charcoal-slate layered fur (indices 1..5)
//   - Silver-grey muscular chest, segmented abs, muzzle, knuckles & toes (indices 17..21)
//   - Crimson roaring mouth (22..23), sharp white fangs (24), fierce amber eyes (25)

export const KK_W = 20
export const KK_L = 16
export const KK_H = 22
export const KK_PIVOT: readonly [number, number, number] = [0, 8, 0]

export const KK_HEAD_W = 12
export const KK_HEAD_L = 12
export const KK_HEAD_H = 10
export const KK_HEAD_PIVOT: readonly [number, number, number] = [0, 7.5, 1.5]

export const KK_ARM_W = 9
export const KK_ARM_L = 11
export const KK_ARM_H = 17
export const KK_ARM_PIVOT: readonly [number, number, number] = [0, 6.0, 14.5]

// Attachment offsets in Torso local voxel space
export const KK_HEAD_ATTACH: readonly [number, number, number] = [0, 1.6, 19.6]
export const KK_ARM_L_ATTACH: readonly [number, number, number] = [-8.4, 0.2, 17.5]
export const KK_ARM_R_ATTACH: readonly [number, number, number] = [8.4, 0.2, 17.5]

export const KK_BASE_HEIGHT_VOX = 27

export const KINGKONG_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  // Charcoal gorilla fur
  [1, 20, 20, 26, 0],
  [2, 34, 34, 44, 0],
  [3, 50, 52, 66, 0],
  [4, 68, 70, 86, 0],
  [5, 88, 90, 108, 0],
  // Silver-grey skin (chest, abs, face, knuckles, toes)
  [17, 82, 84, 96, 1],
  [18, 110, 112, 126, 1],
  [19, 138, 140, 154, 1],
  [20, 166, 168, 182, 1],
  [21, 196, 198, 212, 1],
  // Roaring mouth, fangs & amber eyes
  [22, 148, 30, 34, 2],
  [23, 216, 56, 58, 2],
  [24, 244, 242, 234, 2],
  [25, 246, 158, 36, 2],
]

const FUR_SEAM = 1
const FUR_DK = 2
const FUR_MID = 3
const FUR_HI = 4
const FUR_RIM = 5

const SKN_DK = 17
const SKN_LO = 18
const SKN_MID = 19
const SKN_HI = 20
const SKN_RIM = 21

const MOUTH_DK = 22
const MOUTH_HI = 23
const FANG = 24
const EYE_AMBER = 25

function furTone(i: number, k: number, z: number, edge: boolean): number {
  if (edge) return FUR_DK
  const tuft = ((Math.round(i) * 3 + Math.round(k) * 5 + Math.round(z) * 7) & 3)
  return tuft === 0 ? FUR_HI : tuft === 1 ? FUR_MID : FUR_DK
}

export function decodeKingKongTorso(): Uint8Array {
  const W = KK_W
  const L = KK_L
  const H = KK_H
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

  // 1. Wide crouched gorilla feet & toes (z = 0..2)
  for (const side of [-1, 1]) {
    const fx = ci + side * 4.8
    const fk = 7.8
    for (let z = 0; z <= 2; z++) {
      for (let dk = -3.0; dk <= 3.0; dk += 0.5) {
        for (let di = -2.6; di <= 2.6; di += 0.5) {
          if ((di * di) / 6.76 + (dk * dk) / 9 > 1) continue
          const isToe = dk < -1.8
          put(fx + di, fk + dk, z, isToe ? SKN_MID : z === 0 ? FUR_SEAM : FUR_MID)
        }
      }
    }
    for (const tOff of [-1.5, -0.5, 0.5, 1.5]) {
      put(fx + tOff, fk - 2.9, 0, SKN_HI)
    }
  }

  // 2. Heavy squat muscular legs (z = 2..9)
  for (let z = 2; z <= 9; z++) {
    const u = (z - 2) / 7
    const lx = 4.8 - u * 1.1
    const lk = 7.8 + Math.sin(u * Math.PI) * 1.0
    for (const side of [-1, 1]) {
      for (let dk = -3.2; dk <= 3.2; dk += 0.5) {
        for (let di = -2.9; di <= 2.9; di += 0.5) {
          const d = (di * di) / 7.8 + (dk * dk) / 9.5
          if (d > 1) continue
          put(ci + side * lx + di, lk + dk, z, furTone(ci + side * lx + di, lk + dk, z, d > 0.78))
        }
      }
    }
  }

  // 3. Massive broad silverback torso & shoulders with silver-grey pecs/abs (z = 8..21)
  for (let z = 8; z < H; z++) {
    const u = (z - 8) / (H - 8)
    const widthR = z < 17 ? 5.6 + u * 2.6 : 8.2 - (z - 17) * 0.75
    const depthR = z < 17 ? 4.4 + u * 1.2 : 5.6 - (z - 17) * 0.45
    const centerK = 8.2 - u * 1.2

    for (let dk = -6.5; dk <= 6.5; dk += 0.5) {
      for (let di = -8.5; di <= 8.5; di += 0.5) {
        const ell = (di * di) / (widthR * widthR) + (dk * dk) / (depthR * depthR)
        if (ell > 1) continue
        const ii = ci + di
        const kk = centerK + dk
        const frontSkin = dk < -depthR * 0.35 && Math.abs(di) < widthR * 0.66 && z >= 9 && z <= 18
        let v: number
        if (frontSkin) {
          // Segmented pecs & 6-pack abs crease lines
          const centerCrease = Math.abs(di) < 0.7 && z <= 17
          const abSeam = z <= 14 && (z === 10 || z === 12 || z === 14)
          const pecRidge = z >= 15 && z <= 18
          if (centerCrease || abSeam) v = SKN_DK
          else if (pecRidge) v = Math.abs(di) < widthR * 0.4 ? SKN_RIM : SKN_HI
          else v = SKN_MID
        } else {
          // Broad silverback fur gradient
          const backHighlight = dk > depthR * 0.45 && z >= 14 && z <= 19
          v = backHighlight ? FUR_RIM : furTone(ii, kk, z, ell > 0.82)
        }
        put(ii, kk, z, v)
      }
    }
  }

  return grid
}

export function decodeKingKongHead(): Uint8Array {
  const W = KK_HEAD_W
  const L = KK_HEAD_L
  const H = KK_HEAD_H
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

  // Cranium + sagittal crest
  for (let z = 1; z <= 9; z++) {
    const u = (z - 1) / 8
    const rw = z > 7 ? 2.6 : 4.2 - u * 0.6
    const rk = z > 7 ? 3.2 : 4.2 - u * 0.5
    for (let dk = -4.5; dk <= 4.5; dk += 0.5) {
      for (let di = -4.5; di <= 4.5; di += 0.5) {
        const d = (di * di) / (rw * rw) + (dk * dk) / (rk * rk)
        if (d > 1) continue
        const onFace = dk < -rk * 0.35 && z >= 2 && z <= 7
        put(ci + di, 7.0 + dk, z, onFace ? SKN_MID : furTone(ci + di, 7.0 + dk, z, d > 0.8))
      }
    }
  }

  // Heavy protruding brow ridge (z = 6.2..7.2) + fierce amber eyes
  for (let di = -3.4; di <= 3.4; di += 0.5) {
    put(ci + di, 2.5, 6.6, SKN_LO)
    put(ci + di, 2.2, 7.2, FUR_DK)
  }
  put(ci - 1.7, 2.3, 5.7, EYE_AMBER)
  put(ci + 1.7, 2.3, 5.7, EYE_AMBER)

  // Roaring snout & open fanged jaw (k = 0..3.5, z = 1..5)
  for (let k = 1.0; k <= 3.2; k += 0.5) {
    for (let z = 1; z <= 5; z += 0.5) {
      for (let di = -2.8; di <= 2.8; di += 0.5) {
        const inMaw = z >= 2.0 && z <= 3.8 && Math.abs(di) < 2.0 && k <= 2.4
        if (inMaw) {
          put(ci + di, k, z, z < 2.8 ? MOUTH_HI : MOUTH_DK)
        } else {
          put(ci + di, k, z, SKN_HI)
        }
      }
    }
  }
  // Upper & lower canine fangs
  for (const side of [-1, 1]) {
    put(ci + side * 1.4, 1.0, 3.6, FANG)
    put(ci + side * 1.4, 1.0, 2.0, FANG)
  }
  put(ci - 0.5, 1.0, 3.7, FANG)
  put(ci + 0.5, 1.0, 3.7, FANG)
  put(ci - 0.5, 1.0, 1.9, FANG)
  put(ci + 0.5, 1.0, 1.9, FANG)

  return grid
}

export function decodeKingKongArm(side: -1 | 1): Uint8Array {
  const W = KK_ARM_W
  const L = KK_ARM_L
  const H = KK_ARM_H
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

  // Massive bicep & forearm sweeping downward & slightly forward (z = 4..15)
  for (let z = 4; z <= 15; z += 0.5) {
    const u = (15 - z) / 11
    const rad = 2.6 + Math.sin(u * Math.PI * 0.8) * 0.65
    const ck = 6.2 - u * 2.2
    const cx = ci + side * Math.sin(u * Math.PI * 0.6) * 0.6
    for (let dk = -rad; dk <= rad; dk += 0.5) {
      for (let di = -rad; di <= rad; di += 0.5) {
        const d2 = di * di + dk * dk
        if (d2 > rad * rad) continue
        put(cx + di, ck + dk, z, furTone(cx + di, ck + dk, z, d2 > rad * rad * 0.78))
      }
    }
  }

  // Heavy silver-grey knuckle fist (z = 0..4)
  for (let z = 0; z <= 4; z += 0.5) {
    const rad = z < 1.5 ? 2.4 : 2.9
    for (let dk = -rad; dk <= rad; dk += 0.5) {
      for (let di = -rad; di <= rad; di += 0.5) {
        if (di * di + dk * dk > rad * rad) continue
        const knk = dk < -rad * 0.35 || z <= 1.2
        put(ci + di, 3.6 + dk, z, knk ? SKN_HI : SKN_LO)
      }
    }
  }

  return grid
}
