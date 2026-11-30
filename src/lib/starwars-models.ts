// @ts-nocheck
// Sprite-stack voxel models for STARWARS mode:
//   1. X-WING starfighter (42 x 46 x 14) modeled from the 6-view X-Wing sprite sheet:
//      - Long tapering off-white hull with dark seams & Rebel red nose/wing markings
//      - Sapphire-blue forward cockpit canopy + rear R2 astromech dome & dorsal vents
//      - 4 splayed S-foil wings forming an X cross with 4 long wingtip laser cannons
//      - 4 wing-root cylindrical turbine engines with glowing electric-blue rear vents
//   2. TIE FIGHTER (34 x 28 x 26) modeled from the 6-view TIE Fighter sprite sheet:
//      - Central steel-grey spherical ball pod with spoked dark circular viewport
//      - Twin red chin cannon studs & glowing emerald-green circular rear ion engine
//      - Tapered horizontal ribbed pylons connecting to twin vertical hexagonal solar wings

export const XW_W = 42
export const XW_L = 46
export const XW_H = 14
export const XW_PIVOT_K = 24.5
export const XW_PIVOT_Y = 6.5
export const XW_ENGINE_A = 3.2
export const XW_ENGINE_LO_Y = 4.5
export const XW_ENGINE_HI_Y = 8.5
export const XW_ENGINE_R = 1.35
export const XW_NOZZLE_K = 43.2
export const XW_WINGTIP_A = 18.5
export const XW_WINGTIP_K = 33
export const XW_WINGTIP_Y = 10.5
export const XW_CANNON_A = 18.5
export const XW_CANNON_B = 15.5
export const XW_CANNON_LO_H = -4.0
export const XW_CANNON_HI_H = 4.0

export const TIE_W = 34
export const TIE_L = 28
export const TIE_H = 26
export const TIE_PIVOT_K = 14.0
export const TIE_PIVOT_Y = 12.5
export const TIE_WINGTIP_A = 15.5
export const TIE_WINGTIP_K = 14.0
export const TIE_WINGTIP_Y = 24.0

/**
 * X-Wing palette indices per family:
 *   family 0 ( 1.. 9): dark outlines/seams -> cool slate shadow -> crisp off-white hull
 *   family 1 (17..22): fixed decals — 17..19 Rebel crimson red, 20..22 droid silver/blue accents
 *   family 2 (33..38): sapphire-cobalt canopy glass
 *   family 3 (49..53): glowing electric-blue rear turbine exhaust apertures
 */
export const XWING_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 18, 21, 30, 0],
  [2, 54, 62, 76, 0],
  [3, 92, 102, 118, 0],
  [4, 132, 140, 152, 0],
  [5, 168, 173, 182, 0],
  [6, 198, 202, 208, 0],
  [7, 220, 222, 226, 0],
  [8, 236, 237, 240, 0],
  [9, 250, 250, 252, 0],
  // Family 1: Rebel red markings + astromech silver/blue accents
  [17, 132, 24, 24, 1],
  [18, 192, 36, 34, 1],
  [19, 228, 56, 48, 1],
  [20, 42, 92, 178, 1],
  [21, 168, 178, 196, 1],
  [22, 228, 236, 248, 1],
  // Family 2: Sapphire cockpit canopy
  [33, 16, 28, 54, 2],
  [34, 24, 52, 102, 2],
  [35, 36, 86, 154, 2],
  [36, 56, 124, 204, 2],
  [37, 98, 172, 238, 2],
  [38, 186, 228, 255, 2],
  // Family 3: Glowing blue sublight engines
  [49, 14, 48, 142, 3],
  [50, 32, 98, 226, 3],
  [51, 64, 164, 255, 3],
  [52, 142, 220, 255, 3],
  [53, 232, 250, 255, 3],
]

/**
 * TIE Fighter palette indices per family:
 *   family 0 ( 1.. 9): dark panel seams -> Imperial steel-grey hull & hex wing frames
 *   family 1 (17..25): fixed — 17..19 red chin cannon studs, 22..25 dark ribbed solar panels & cockpit glass
 *   family 3 (49..53): glowing emerald-green rear twin-ion engine
 */
export const TIE_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 14, 17, 24, 0],
  [2, 42, 48, 60, 0],
  [3, 72, 80, 96, 0],
  [4, 102, 112, 128, 0],
  [5, 132, 142, 158, 0],
  [6, 162, 172, 188, 0],
  [7, 190, 200, 214, 0],
  [8, 216, 224, 236, 0],
  [9, 240, 244, 252, 0],
  // Family 1: Red chin cannon tips & dark solar cells / viewport
  [17, 146, 20, 22, 1],
  [18, 218, 36, 36, 1],
  [19, 255, 76, 68, 1],
  [22, 18, 21, 28, 1],
  [23, 26, 30, 40, 1],
  [24, 36, 42, 54, 1],
  [25, 48, 56, 70, 1],
  // Family 3: Glowing emerald-green rear ion port
  [49, 10, 72, 28, 3],
  [50, 24, 136, 52, 3],
  [51, 56, 212, 92, 3],
  [52, 134, 248, 152, 3],
  [53, 224, 255, 228, 3],
]

// X-Wing palette shortcuts
const X_SEAM = 1
const X_DK = 2
const X_SH = 3
const X_MD = 4
const X_PL = 6
const X_WH = 7
const X_HI = 8
const X_TOP = 9
const X_RED_D = 17
const X_RED = 18
const X_RED_H = 19
const X_DR_B = 20
const X_DR_S = 21
const X_DR_H = 22
const X_GL_F = 34
const X_GL_M = 36
const X_GL_H = 37
const X_GL_S = 38
const X_BL_E = 50
const X_BL_M = 51
const X_BL_C = 53

/**
 * Procedurally constructs the 14 horizontal voxel slices for the Rebel X-Wing.
 * Row k runs 0 (nose) -> XW_L - 1 (tail); column i runs 0 (left tip) -> XW_W - 1 (right tip).
 */
export function decodeXWing(): Uint8Array[] {
  const W = XW_W
  const L = XW_L
  const H = XW_H
  const ci = (W - 1) / 2 // 20.5
  const slices: Uint8Array[] = []

  for (let y = 0; y < H; y++) {
    const s = new Uint8Array(W * L)
    const put = (i: number, k: number, v: number) => {
      const ii = Math.round(i)
      const kk = Math.round(k)
      if (ii >= 0 && ii < W && kk >= 0 && kk < L) s[kk * W + ii] = v
    }

    // 1. Sleek tapering fuselage (y = 4..8, k = 1..40)
    if (y >= 4 && y <= 8) {
      for (let k = 1; k <= 40; k++) {
        // Long narrow tapering nose cone (k=1..20), fuller mid-body (k=21..37), stepped rear (38..40)
        let maxW = 2.6
        if (k <= 20) maxW = 0.75 + ((k - 1) / 19) * 1.85
        else if (k > 37) maxW = Math.max(1.2, 2.6 - (k - 37) * 0.45)

        let yMin = 4
        let yMax = 8
        if (k < 5) { yMin = 5; yMax = 7 }
        else if (k < 12) { yMin = 4; yMax = 7 }
        else if (k >= 38) { yMin = 5; yMax = 7 }
        if (y < yMin || y > yMax) continue

        const bevel = y === 4 ? 0.55 : y === 8 ? 0.85 : y === 7 ? 0.35 : 0
        const hw = maxW - bevel
        if (hw < 0.25) continue

        for (let i = Math.ceil(ci - hw); i <= Math.floor(ci + hw); i++) {
          const ad = Math.abs(i - ci)
          // Hollow cockpit seat pit under canopy
          if (y >= 7 && y <= 8 && k >= 18 && k <= 25 && ad < 1.1) continue

          let v = y === 4 ? X_DK : y === 5 ? X_MD : y === 6 ? X_PL : y === 7 ? X_WH : X_HI
          const onEdge = ad >= hw - 0.65 || k === 1 || k === 40
          if (onEdge) v = y >= 6 ? X_MD : X_SEAM
          // Nose tip dark cap
          if (k <= 2 && y === 6) v = X_PL
          if (k === 1) v = X_SEAM
          // Panel seams across nose & mid-hull
          if (k === 7 || k === 13 || k === 17 || k === 26 || k === 32 || k === 37) {
            if (y >= 6) v = X_SH
          }
          // Dorsal spine & top nose stripe red marking (visible in top/3-4 views)
          if (y === 7 && k >= 10 && k <= 15 && ad <= 0.75) v = X_RED_H
          // Side fuselage Rebel red stripe (visible in side & iso views)
          if ((y === 5 || y === 6) && k >= 7 && k <= 19 && ad >= hw - 1.1) v = y === 6 ? X_RED_H : X_RED
          // Side mechanical cooling intake bay behind canopy (k = 27..33)
          if (y >= 5 && y <= 7 && k >= 27 && k <= 33 && ad >= hw - 0.9) v = k % 2 === 0 ? X_DK : X_SH
          // Dorsal mechanical vents behind astromech (k = 30..36, y = 8)
          if (y === 8 && k >= 30 && k <= 36 && ad <= 1.1) v = k % 2 === 0 ? X_DK : X_MD

          put(i, k, v)
        }
      }
    }

    // 2. Sapphire-blue angular canopy (y = 8..10, k = 17..26) — family 2
    if (y >= 8 && y <= 10) {
      for (let k = 17; k <= 26; k++) {
        const hw = y === 8 ? 1.45 : y === 9 ? 1.15 : 0.75
        if (y === 10 && (k < 19 || k > 24)) continue
        for (let i = Math.ceil(ci - hw); i <= Math.floor(ci + hw); i++) {
          const ad = Math.abs(i - ci)
          const frame = k === 17 || k === 26 || k === 21 || ad >= hw - 0.45
          put(i, k, frame ? X_GL_F : y === 10 ? X_GL_S : y === 9 ? X_GL_H : X_GL_M)
        }
      }
    }

    // 3. Astromech droid socket behind canopy (y = 8..10, k = 27..29)
    if (y >= 8 && y <= 10) {
      for (let k = 27; k <= 29; k++) {
        const dr = y === 10 ? 0.65 : 1.05
        for (let i = Math.ceil(ci - dr); i <= Math.floor(ci + dr); i++) {
          const ad = Math.abs(i - ci)
          put(i, k, y === 10 ? X_DR_B : k === 28 && ad < 0.7 ? X_DR_B : X_DR_S)
        }
      }
      if (y === 10) put(ci, 28, X_DR_H)
    }

    // 4. Four wing-root cylindrical turbine engines (|d| = 3.2, y = 4.5 & y = 8.5, k = 25..43)
    const engCentersY = [XW_ENGINE_LO_Y, XW_ENGINE_HI_Y]
    for (const ey of engCentersY) {
      const dy = Math.abs(y + 0.5 - ey)
      if (dy > 1.75) continue
      const rad = dy <= 0.75 ? 1.35 : 0.85
      for (const side of [-1, 1]) {
        const ec = ci + side * XW_ENGINE_A
        for (let k = 25; k <= 43; k++) {
          // Slight front intake bevel & narrower rear exhaust nozzle (k=38..43)
          const rNow = k >= 39 ? rad * 0.78 : rad
          for (let i = Math.round(ec - rNow); i <= Math.round(ec + rNow); i++) {
            const ad = Math.abs(i - ec)
            let v = y > ey ? X_TOP : y < ey - 0.5 ? X_DK : X_WH
            if (k === 25) {
              // Dark turbine front intake cavity
              v = ad < 0.6 && dy < 0.75 ? X_SEAM : X_MD
            } else if (k === 43) {
              // Glowing electric-blue exhaust aperture
              v = ad < 0.65 && dy < 0.75 ? X_BL_C : X_BL_E
            } else if (k === 42) {
              v = ad < 0.65 && dy < 0.75 ? X_BL_M : X_SH
            } else if (k === 29 || k === 34 || k === 38) {
              // Metallic barrel intake rings
              v = X_SH
            } else if (ad >= rNow - 0.45) {
              v = X_MD
            }
            put(i, k, v)
          }
        }
      }
    }

    // 5. Four splayed S-foil wings forming an X cross (d = 3.5..18.0)
    //    Upper foil rises from y = 6.5 (root) -> y = 10.5 (tip)
    //    Lower foil drops from y = 6.5 (root) -> y = 2.5 (tip)
    for (const side of [-1, 1]) {
      for (const foil of [-1, 1]) {
        for (let d = 3.5; d <= 18.0; d += 0.5) {
          const u = (d - 3.5) / 14.5 // 0 root -> 1 wingtip
          const targetY = 6.5 + foil * u * 4.0
          if (Math.abs(y + 0.5 - targetY) > 0.72) continue

          const kLead = 26 + u * 4.5
          const kTrail = 36 + u * 0.8
          const i = Math.round(ci + side * d)
          for (let k = Math.round(kLead); k <= Math.round(kTrail); k++) {
            let v = foil > 0 ? X_HI : X_PL
            if (k <= Math.round(kLead)) v = foil > 0 ? X_TOP : X_MD
            else if (k >= Math.round(kTrail)) v = X_SH
            else if (Math.abs(d - 8.5) < 0.35 || Math.abs(d - 13.5) < 0.35) v = X_SH

            // Red squadron markings on the S-foils (near outer chord + small triple stripes)
            if (u >= 0.58 && u <= 0.82 && k >= 31 && k <= 34) v = X_RED_H
            else if (u >= 0.32 && u <= 0.48 && k >= 34 && k <= 35 && Math.round(d * 2) % 2 === 0) v = X_RED

            put(i, k, v)
          }
        }
      }
    }

    // 6. Four wingtip laser cannons (|d| = 18.5, lower y = 2..3, upper y = 10..11, k = 9..40)
    const cannonBands = [
      { yMin: 2, yMax: 3, yc: 2.5 },
      { yMin: 10, yMax: 11, yc: 10.5 },
    ]
    for (const band of cannonBands) {
      if (y < band.yMin || y > band.yMax) continue
      for (const side of [-1, 1]) {
        const cx = ci + side * XW_CANNON_A
        // Bulky wingtip housing pod (k = 27..40)
        for (let k = 27; k <= 40; k++) {
          const hw = k >= 38 ? 0.55 : 0.85
          for (let i = Math.round(cx - hw); i <= Math.round(cx + hw); i++) {
            let v = y > band.yc ? X_HI : X_PL
            if (k === 27 || k === 33) v = X_SH
            if (k >= 39) v = X_DK
            put(i, k, v)
          }
        }
        // Long thin forward laser barrel + forked flash suppressor muzzle tip (k = 9..26)
        if (y === Math.floor(band.yc) || y === Math.ceil(band.yc)) {
          for (let k = 9; k <= 26; k++) {
            let v = k <= 12 ? X_WH : k >= 22 ? X_MD : X_PL
            if (k === 9 || k === 10 || k === 16) v = X_SH
            put(Math.round(cx), k, v)
            // Forked muzzle collar at k=10..12
            if ((k === 10 || k === 12) && y === Math.round(band.yc)) {
              put(Math.round(cx - side * 0.6), k, X_DK)
              put(Math.round(cx + side * 0.6), k, X_DK)
            }
          }
        }
      }
    }

    slices.push(s)
  }

  return slices
}

// TIE Fighter palette shortcuts
const T_SEAM = 1
const T_DK = 2
const T_SH = 3
const T_MD = 4
const T_PL = 5
const T_LI = 6
const T_HI = 7
const T_TOP = 8
const T_RED_D = 17
const T_RED = 18
const T_RED_H = 19
const T_SOL_A = 22
const T_SOL_B = 23
const T_GL = 24
const T_GL_R = 25
const T_GRN_E = 50
const T_GRN_M = 51
const T_GRN_C = 53

/**
 * Procedurally constructs the 26 horizontal voxel slices for the Imperial TIE Fighter.
 * Row k runs 0 (front) -> TIE_L - 1 (rear); column i runs 0 (left wing) -> TIE_W - 1 (right wing).
 */
export function decodeTieFighter(): Uint8Array[] {
  const W = TIE_W
  const L = TIE_L
  const H = TIE_H
  const ci = (W - 1) / 2 // 16.5
  const ck = TIE_PIVOT_K // 14.0
  const cy = TIE_PIVOT_Y // 12.5
  const slices: Uint8Array[] = []

  for (let y = 0; y < H; y++) {
    const s = new Uint8Array(W * L)
    const put = (i: number, k: number, v: number) => {
      const ii = Math.round(i)
      const kk = Math.round(k)
      if (ii >= 0 && ii < W && kk >= 0 && kk < L) s[kk * W + ii] = v
    }

    // 1. Central spherical ball cockpit pod (radius ~4.9 around (ci, ck, cy))
    const dyBall = y + 0.5 - cy
    if (Math.abs(dyBall) <= 5.0) {
      for (let k = 8; k <= 20; k++) {
        const dk = k - ck
        for (let i = 11; i <= 22; i++) {
          const di = i - ci
          const r2 = di * di + dk * dk + dyBall * dyBall
          if (r2 > 24.5) continue
          const r = Math.sqrt(r2)
          const onShell = r >= 3.55

          // Front circular spoked viewport opening (k < 10.6, radial distance from front centerline)
          const rFront = Math.hypot(di, dyBall)
          if (k <= 10 && rFront <= 3.1) {
            if (rFront >= 2.55) {
              put(i, k, T_HI) // circular cockpit bezel ring
            } else if (rFront <= 1.05 && rFront >= 0.65) {
              put(i, k, T_LI) // inner viewport ring
            } else {
              // 8 radial window spokes matching front/iso reference
              const ang = Math.atan2(dyBall, di)
              const spoke = Math.abs(Math.sin(ang * 4)) < 0.22 && rFront > 1.05
              put(i, k, spoke ? T_LI : T_GL)
            }
            continue
          }

          // Rear glowing emerald-green twin-ion engine aperture (k >= 17.8)
          if (k >= 18 && rFront <= 2.3) {
            if (rFront <= 0.85) put(i, k, T_GRN_C)
            else if (rFront <= 1.45) put(i, k, T_GRN_M)
            else if (rFront <= 1.9) put(i, k, T_GRN_E)
            else put(i, k, T_SEAM)
            continue
          }

          if (!onShell && k > 10 && k < 18) continue

          // Segmented Imperial hull shading & panel seams
          let v = dyBall > 2.2 ? T_HI : dyBall > 0 ? T_LI : dyBall > -2.5 ? T_PL : T_MD
          if (Math.abs(di) < 0.7 || Math.abs(dk) < 0.6 || (y === 12 && k === 14)) v = T_SEAM
          // Dorsal top hatch cap (y = 17..18, |di| <= 1.8, k = 12..16)
          if (dyBall >= 4.0 && Math.abs(di) <= 1.6 && Math.abs(dk) <= 1.8) v = Math.abs(dk) >= 1.3 ? T_SEAM : T_TOP
          // Ventral bottom sensor/hatch collar
          if (dyBall <= -4.0 && Math.abs(di) <= 1.5 && Math.abs(dk) <= 1.6) v = T_DK
          put(i, k, v)
        }
      }
      // Twin red lower chin laser cannon studs (y = 8..9, |di| = 1.4, k = 8..9)
      if (y === 8 || y === 9) {
        for (const side of [-1, 1]) {
          put(Math.round(ci + side * 1.4), 9, T_RED)
          put(Math.round(ci + side * 1.4), 8, y === 9 ? T_RED_H : T_RED_D)
        }
      }
    }

    // 2. Tapered horizontal ribbed wing pylons (|d| = 4.5..14.2, y = 10..15, k = 11..17)
    if (y >= 10 && y <= 15) {
      for (const side of [-1, 1]) {
        for (let d = 4.5; d <= 14.2; d += 0.5) {
          const u = (d - 4.5) / 9.7 // 0 at ball -> 1 at solar wing hub
          const halfThick = 2.3 - u * 1.05 // 2.3 near ball -> 1.25 near wing
          const halfChord = 3.2 - u * 0.95 // 3.2 near ball -> 2.25 near wing
          if (Math.abs(y + 0.5 - cy) > halfThick) continue

          const i = Math.round(ci + side * d)
          for (let k = Math.round(ck - halfChord); k <= Math.round(ck + halfChord); k++) {
            const onEdgeK = k <= Math.round(ck - halfChord) || k >= Math.round(ck + halfChord)
            const rib = Math.round(d) % 2 === 0 && !onEdgeK
            let v = y >= 13 ? T_HI : y >= 11 ? T_PL : T_MD
            if (onEdgeK) v = T_SH
            else if (rib) v = T_DK
            // Outer hub collar ring where pylon meets solar wing
            if (d >= 13.4) v = T_HI
            put(i, k, v)
          }
        }
      }
    }

    // 3. Twin large vertical hexagonal solar-panel wings (|d| = 14.5..16.2, y = 0..25, k = 4..24)
    {
      const ay = Math.abs(y + 0.5 - cy) / 12.2 // 0 equator -> ~1 top/bottom
      if (ay <= 1.02) {
        const hkMax = 9.5
        const hkTop = 4.8
        const hk = hkMax - ay * (hkMax - hkTop)
        for (const side of [-1, 1]) {
          for (let k = Math.round(ck - hk); k <= Math.round(ck + hk); k++) {
            const dk = k - ck
            const ak = Math.abs(dk)
            const inRim = ay > 0.87 || ak > hk - 1.25
            const inHub = Math.max(ay * 4.0, ak / 3.1) <= 1.0
            const inHorizSpoke = Math.abs(y + 0.5 - cy) <= 0.85
            const inDiagSpoke = Math.abs(ak - ay * (hkTop + 0.35)) <= 0.85
            const isFrame = inRim || inHub || inHorizSpoke || inDiagSpoke

            for (const dw of [14.6, 15.6]) {
              const i = Math.round(ci + side * dw)
              let v: number
              if (isFrame) {
                const isOuterHighlight = ay > 0.94 || ak > hk - 0.55 || dw > 15.2
                v = inHub
                  ? (Math.max(ay * 4.0, ak / 3.1) > 0.76 ? T_SH : T_HI)
                  : isOuterHighlight
                    ? (y > cy ? T_TOP : T_LI)
                    : T_PL
              } else {
                // Dark ribbed photovoltaic solar panels
                const cellRib = ((k + y) & 1) === 0 && (k % 2 === 0)
                v = cellRib ? T_SOL_B : T_SOL_A
              }
              put(i, k, v)
            }
          }
        }
      }
    }

    slices.push(s)
  }

  return slices
}
