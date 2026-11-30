// @ts-nocheck
// 3D voxel model of the autonomous Rescue Helicopter:
//   - White fuselage cabin with beltline trim, red rescue collar, and dark cockpit glass
//   - Twin-turbine top cowling, landing skids & struts, red/white tapered tail boom & vertical fin
//   - Spinning 5-blade main rotor (95x95) and 4-blade red/charcoal tail rotor (13x13)

export const HELI_W = 26
export const HELI_L = 64
export const HELI_H = 22
export const HELI_PIVOT: readonly [number, number, number] = [0, 20, 0]

export const HELI_ROTOR_W = 95
export const HELI_ROTOR_L = 95
export const HELI_ROTOR_H = 1
export const HELI_ROTOR_PIVOT: readonly [number, number, number] = [0, 47.5, 0.5]

export const HELI_TR_W = 2
export const HELI_TR_L = 13
export const HELI_TR_H = 13
export const HELI_TR_PIVOT: readonly [number, number, number] = [0, 6.5, 6.5]

export const HELI_MAST_LOCAL: readonly [number, number, number] = [0, 0, 21.8]
export const HELI_TAIL_LOCAL: readonly [number, number, number] = [-2.0, -38.5, 17.5]

/**
 * Palette indices per family:
 *   family 0 ( 1.. 8): neutral outline, skids, charcoal, mid-grey & bright white ramp (dark -> bright)
 *   family 1 (17..19): rescue red trim ramp (dark -> bright)
 *   family 2 (33..34): cockpit & cabin windshield glass (unshaded crisp highlights)
 */
export const HELI_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 16, 24, 32, 0],     // OUTLINE     #101820
  [2, 22, 28, 38, 0],     // SKID_DARK   #161c26
  [3, 51, 65, 85, 0],     // SKID_MID    #334155
  [4, 71, 85, 105, 0],    // GRAY_DARK   #475569
  [5, 148, 163, 184, 0],  // GRAY_MID    #94a3b8
  [6, 203, 213, 225, 0],  // WHITE_SHADE #cbd5e1
  [7, 238, 243, 248, 0],  // WHITE_MID   #eef3f8
  [8, 255, 255, 255, 0],  // WHITE_HI    #ffffff
  // Rescue red trim
  [17, 127, 29, 29, 1],   // RED_DARK    #7f1d1d
  [18, 185, 28, 28, 1],   // RED_MID     #b91c1c
  [19, 220, 38, 38, 1],   // RED_BRIGHT  #dc2626
  // Glass
  [33, 20, 27, 38, 2],    // GLASS_DARK  #141b26
  [34, 59, 78, 104, 2],   // GLASS_SPEC  #3b4e68
]

const H_OUTLINE = 1
const H_SKID_DARK = 2
const H_SKID_MID = 3
const H_GRAY_DARK = 4
const H_GRAY_MID = 5
const H_WHITE_SHADE = 6
const H_WHITE_MID = 7
const H_WHITE_HI = 8

const H_RED_DARK = 17
const H_RED_MID = 18
const H_RED_BRIGHT = 19

const H_GLASS_DARK = 33
const H_GLASS_SPEC = 34

export function decodeHelicopter(): Uint8Array {
  const W = HELI_W
  const L = HELI_L
  const H = HELI_H
  const grid = new Uint8Array(W * L * H)
  const cx = 12.5

  const set = (x: number, y: number, z: number, col: number) => {
    const ix = Math.round(x)
    const iy = Math.round(y)
    const iz = Math.round(z)
    if (ix >= 0 && ix < W && iy >= 0 && iy < L && iz >= 0 && iz < H) {
      grid[(iz * L + iy) * W + ix] = col
    }
  }

  // 1. Landing Skids (z = 0..4)
  for (let y = 8; y <= 30; y++) {
    const tipCurve = y < 10 ? 1 : 0
    const z = tipCurve
    set(cx - 7.5, y, z, H_SKID_DARK)
    set(cx - 6.5, y, z, H_SKID_MID)
    set(cx + 6.5, y, z, H_SKID_MID)
    set(cx + 7.5, y, z, H_SKID_DARK)
    if (y === 8) {
      set(cx - 7.5, y - 1, z + 1, H_SKID_DARK)
      set(cx + 7.5, y - 1, z + 1, H_SKID_DARK)
    }
  }
  const strutYs = [13, 14, 25, 26]
  for (const sy of strutYs) {
    for (let step = 1; step <= 4; step++) {
      const xOff = 7 - step * 0.65
      set(cx - xOff, sy, step, H_SKID_DARK)
      set(cx + xOff, sy, step, H_SKID_DARK)
    }
  }

  // 2. Main White Fuselage Cabin (y = 5..35, z = 4..16)
  for (let z = 4; z <= 16; z++) {
    const zNorm = (z - 10) / 6.5
    const zWidthFactor = Math.sqrt(Math.max(0.15, 1 - 0.52 * zNorm * zNorm))
    const yStart = z <= 5 ? 7 : z >= 15 ? 9 : 5
    const yEnd = z >= 15 ? 32 : 35
    for (let y = yStart; y <= yEnd; y++) {
      let halfW = 0
      if (y < 14) {
        const t = (y - 4) / 10
        halfW = 8.4 * Math.sin(Math.min(1, Math.max(0.15, t)) * (Math.PI / 2))
      } else if (y <= 25) {
        halfW = 8.4
      } else {
        const t = (y - 25) / 11
        halfW = 8.4 * (1 - 0.72 * t * t)
      }
      if (z >= 11 && y < 12) {
        const noseCut = (z - 10) * 0.85
        if (y < 5 + noseCut) continue
      }
      const hw = Math.max(1.2, halfW * zWidthFactor)
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const dx = Math.abs(x - cx)
        if (dx > hw) continue
        let col = H_WHITE_HI
        if (z === 4) {
          col = dx > hw - 1.0 || y <= yStart || y >= yEnd ? H_GRAY_DARK : H_WHITE_SHADE
        } else if (z === 7) {
          col = dx > hw - 0.9 || y === yStart || y === yEnd ? H_OUTLINE : H_WHITE_MID
        } else if (z <= 6) {
          col = dx > hw - 1.1 ? H_WHITE_SHADE : H_WHITE_MID
        } else if (z <= 13) {
          col = dx > hw - 1.0 ? H_WHITE_SHADE : H_WHITE_HI
        } else if (z <= 15) {
          col = dx > hw - 1.0 ? H_WHITE_MID : H_WHITE_HI
        } else {
          col = H_WHITE_HI
        }
        // Red rescue collar band
        if (y >= 29 && y <= 34 && z >= 6 && z <= 14) {
          col = z <= 8 ? H_RED_DARK : z <= 11 ? H_RED_MID : H_RED_BRIGHT
        }
        // Cockpit windshield
        const isFrontGlass =
          y >= 5 &&
          y <= 10 &&
          z >= 8 &&
          z <= 12 &&
          (y <= 8 || dx > hw - 2.0)
        if (isFrontGlass) {
          col = z === 11 && x < cx && y <= 8 ? H_GLASS_SPEC : H_GLASS_DARK
        }
        // Side cabin windows
        const isSideWindow =
          z >= 9 &&
          z <= 12 &&
          dx >= hw - 1.3 &&
          ((y >= 13 && y <= 17) || (y >= 20 && y <= 25))
        if (isSideWindow) {
          col = H_GLASS_DARK
        }
        if (y === 18 && z >= 7 && z <= 13 && dx >= hw - 1.1) {
          col = H_GRAY_MID
        }
        if (z === 6 && y >= 14 && y <= 25 && dx >= hw - 0.9) {
          col = H_GRAY_DARK
        }
        set(x, y, z, col)
      }
    }
  }

  // 3. Top Twin-Turbine Cowling (z = 17..19)
  for (let z = 17; z <= 19; z++) {
    const hw = z === 19 ? 2.8 : z === 18 ? 3.8 : 4.6
    const yStart = z === 19 ? 15 : 13
    const yEnd = z === 19 ? 28 : 30
    for (let y = yStart; y <= yEnd; y++) {
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const dx = Math.abs(x - cx)
        if (dx > hw) continue
        let col = z === 19 ? H_WHITE_HI : dx > hw - 0.9 ? H_WHITE_SHADE : H_WHITE_MID
        if (y <= yStart + 1 && dx >= 1 && dx <= 2.8) {
          col = H_GLASS_DARK
        }
        if (y >= yEnd - 1 && dx >= 1 && dx <= 2.4) {
          col = H_SKID_DARK
        }
        if (y >= 26 && y <= 28 && z === 17) {
          col = H_RED_BRIGHT
        }
        set(x, y, z, col)
      }
    }
  }

  // 4. Tail Boom (y = 35..59, z = 10..13)
  for (let y = 35; y <= 59; y++) {
    const t = (y - 35) / 24
    const halfW = 2.4 - t * 1.1
    const zMin = Math.round(10 + t * 1.5)
    const zMax = Math.round(13 - t * 0.5)
    for (let z = zMin; z <= zMax; z++) {
      for (let x = Math.floor(cx - halfW); x <= Math.ceil(cx + halfW); x++) {
        const dx = Math.abs(x - cx)
        if (dx > halfW) continue
        let col = H_RED_BRIGHT
        if (y >= 50) {
          col = z === zMax ? H_SKID_MID : H_SKID_DARK
        } else if (y >= 39 && y <= 41) {
          col = H_WHITE_HI
        } else if (z === zMin) {
          col = H_RED_DARK
        } else if (z === zMax) {
          col = H_RED_BRIGHT
        } else {
          col = H_RED_MID
        }
        set(x, y, z, col)
      }
    }
  }

  // Horizontal Stabilizers
  for (let y = 51; y <= 55; y++) {
    for (let z = 11; z <= 12; z++) {
      for (let dx = 2; dx <= 6; dx++) {
        const col = dx === 6 ? H_SKID_DARK : y === 51 || y === 55 ? H_RED_MID : H_RED_BRIGHT
        set(cx - dx, y, z, col)
        set(cx + dx, y, z, col)
      }
    }
  }

  // Vertical Tail Fin
  for (let z = 13; z <= 20; z++) {
    const sweep = (z - 13) * 0.55
    const yStart = Math.round(54 + sweep)
    const yEnd = Math.round(59 + sweep * 0.75)
    for (let y = yStart; y <= yEnd; y++) {
      const col =
        z >= 16 && z <= 19
          ? H_RED_BRIGHT
          : z === 20
            ? H_RED_MID
            : H_SKID_DARK
      set(cx - 0.5, y, z, col)
      set(cx + 0.5, y, z, col)
    }
  }

  // Tail Rotor Gearbox Pod & Drive Shaft (port side of vertical fin at y = 58, z = 17)
  set(cx - 0.5, 57, 17, H_GRAY_DARK)
  set(cx - 0.5, 59, 17, H_GRAY_DARK)
  set(cx - 0.5, 58, 16, H_GRAY_DARK)
  set(cx - 0.5, 58, 18, H_GRAY_DARK)
  set(cx - 0.5, 58, 17, H_SKID_DARK)
  set(cx - 1.5, 58, 17, H_GRAY_DARK)

  // Tail Skid Bumper
  set(cx - 0.5, 59, 9, H_SKID_DARK)
  set(cx + 0.5, 59, 9, H_SKID_DARK)
  set(cx - 0.5, 60, 8, H_OUTLINE)
  set(cx + 0.5, 60, 8, H_OUTLINE)

  // 5. Main Rotor Mast
  for (let z = 20; z <= 21; z++) {
    for (let y = 19; y <= 21; y++) {
      for (let x = 11; x <= 14; x++) {
        const dist = Math.hypot(x - cx, y - 20)
        if (dist <= 1.8) {
          set(x, y, z, dist > 1.1 ? H_OUTLINE : H_GRAY_DARK)
        }
      }
    }
  }

  return grid
}

export function decodeHeliMainRotor(): Uint8Array {
  const size = HELI_ROTOR_W
  const center = (size - 1) / 2
  const grid = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - center
      const dy = y - center
      const r = Math.hypot(dx, dy)
      if (r <= 4.3) {
        grid[y * size + x] = r > 3.1 ? H_OUTLINE : r < 1.5 ? H_GRAY_MID : H_SKID_DARK
        continue
      }
      if (r > 45.5) continue
      const angle = Math.atan2(dy, dx)
      for (let b = 0; b < 5; b++) {
        const bAngle = (b * Math.PI * 2) / 5 - Math.PI / 2
        let da = angle - bAngle
        while (da > Math.PI) da -= Math.PI * 2
        while (da < -Math.PI) da += Math.PI * 2
        if (Math.abs(da) < 0.45) {
          const perp = r * Math.sin(da)
          const along = r * Math.cos(da)
          const halfBladeW = along < 9 ? 1.1 : 1.75
          if (along >= 3.5 && along <= 45.2 && Math.abs(perp) <= halfBladeW) {
            let col = H_WHITE_SHADE
            const isEdge = Math.abs(perp) > halfBladeW - 0.85 || along > 44.1
            if (isEdge) {
              col = H_OUTLINE
            } else if (along >= 40.5 && along <= 43.2) {
              col = H_SKID_DARK
            } else if (along > 43.2) {
              col = H_WHITE_HI
            } else if (perp < 0) {
              col = H_WHITE_HI
            } else {
              col = H_GRAY_MID
            }
            grid[y * size + x] = col
            break
          }
        }
      }
    }
  }
  return grid
}

export function decodeHeliTailRotor(): Uint8Array {
  const W = HELI_TR_W
  const L = HELI_TR_L
  const H = HELI_TR_H
  const grid = new Uint8Array(W * L * H)
  const mid = 6
  const set = (x: number, k: number, z: number, col: number) => {
    if (x >= 0 && x < W && k >= 0 && k < L && z >= 0 && z < H) {
      grid[(z * L + k) * W + x] = col
    }
  }
  // Outer slice (x = 0, port side): 4 alternating blades + hub cap
  for (let d = 1; d <= 6; d++) {
    set(0, mid, mid + d, H_RED_BRIGHT)
    set(0, mid, mid - d, H_RED_BRIGHT)
    set(0, mid + d, mid, H_SKID_DARK)
    set(0, mid - d, mid, H_SKID_DARK)
  }
  // Central hub cap (x = 0) & inner drive collar bridging directly to fin gearbox (x = 1)
  for (let z = mid - 1; z <= mid + 1; z++) {
    for (let k = mid - 1; k <= mid + 1; k++) {
      if (Math.hypot(k - mid, z - mid) <= 1.2) {
        set(0, k, z, H_OUTLINE)
        set(1, k, z, H_SKID_DARK)
      }
    }
  }
  return grid
}
