// @ts-nocheck
// Sprite-stack voxel model of the secret X-JET aircraft (46 x 50 x 14),
// modeled accurately after the SR-71 Blackbird X-JET 6-view reference sheet:
//   - Long needle-sharp SR-71 cobalt-blue fuselage with blended horizontal chine strakes & aft beaver tail
//   - Streamlined vivid magenta-pink forward cockpit canopy rising cleanly above a level dorsal spine (opens on rescue)
//   - Twin huge mid-mounted cylindrical nacelles bulging above & below the wing with pointed metallic shock-cone spikes
//   - Twin swept outer delta wings with circular black-ringed red & black X insignia + rear outboard tailerons
//   - Twin tall INWARD-canted swept vertical tail stabilizers atop the nacelles in matching body blue
//   - Twin glowing fire-orange rear thruster exhausts in ribbed gunmetal nozzles

export const XJ_W = 46
export const XJ_L = 50
export const XJ_H = 14

export const XJ_PIVOT_K = 28.0
export const XJ_PIVOT_Y = 5.0
export const XJ_ENGINE_A = 7.5
export const XJ_ENGINE_Y = 5.0
export const XJ_ENGINE_R = 2.15
export const XJ_NOZZLE_K = 47.4
export const XJ_WINGTIP_A = 21.5
export const XJ_WINGTIP_K = 39.0
export const XJ_WINGTIP_Y = 4.5

/**
 * Palette indices per family:
 *   family 0 ( 1.. 9): dark navy seams -> deep royal blue -> vibrant cobalt-azure body panels
 *   family 1 (17..24): fixed decals — 17..19 crimson wing X badge & fin tips, 20..21/24 gunmetal/silver cones & nozzles, 22..23 gold panel vents
 *   family 2 (33..38): vivid magenta-pink cockpit canopy glass (33..34 frame, 35..38 glazed panes)
 *   family 3 (49..53): glowing electric cyan-blue rear thruster exhaust cores
 */
export const XJET_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 10, 20, 48, 0],
  [2, 16, 40, 96, 0],
  [3, 22, 64, 150, 0],
  [4, 28, 88, 192, 0],
  [5, 38, 118, 228, 0],
  [6, 58, 148, 248, 0],
  [7, 92, 178, 255, 0],
  [8, 138, 206, 255, 0],
  [9, 188, 232, 255, 0],
  // Family 1: Crimson X-emblem & fin tips (17..19), dark gunmetal intakes/nozzles & steel spike tip (20..21, 24), gold dorsal vents (22..23)
  [17, 136, 18, 24, 1],
  [18, 214, 34, 38, 1],
  [19, 255, 68, 62, 1],
  [20, 18, 23, 32, 1],
  [21, 50, 60, 76, 1],
  [22, 224, 166, 28, 1],
  [23, 255, 214, 72, 1],
  [24, 102, 118, 140, 1],
  // Family 2: Magenta/pink canopy glass
  [33, 72, 10, 56, 2],
  [34, 118, 18, 92, 2],
  [35, 168, 28, 128, 2],
  [36, 218, 44, 166, 2],
  [37, 252, 90, 206, 2],
  [38, 255, 172, 238, 2],
  // Family 3: Glowing fire-theme rear thruster cores (matches normal jet)
  [49, 70, 22, 14, 3],
  [50, 176, 48, 10, 3],
  [51, 248, 110, 16, 3],
  [52, 255, 178, 54, 3],
  [53, 255, 236, 170, 3],
]

// Armor tone shortcuts
const B_SEAM = 1
const B_DK = 2
const B_LO = 3
const B_MID = 4
const B_PL = 5
const B_HI = 6
const B_EDGE = 7
const B_RIM = 8

// Decals & hardware
const RED = 18
const RED_HI = 19
const STL_DK = 20
const STL_HI = 21
const GOLD_LO = 22
const GOLD_HI = 23
const STL_LT = 24

// Magenta canopy (family 2)
const GL_FRM = 34
const GL_MID = 36
const GL_HI = 37
const GL_SPEC = 38

// Thrusters (family 3)
const TH_EDGE = 50
const TH_MID = 51
const TH_CORE = 53

/**
 * Procedurally constructs the 14 horizontal voxel slices for the SR-71 Blackbird X-JET
 * (or, when `blackbird` is true, the stealth dark US Military SR-71 Blackbird mapped to JET_PALETTE).
 * Row k runs 0 (nose) -> XJ_L - 1 (tail); column i runs 0 (left tip) -> XJ_W - 1 (right tip).
 * Every symmetric feature uses exact mirror placement around ci = (W - 1) / 2.
 */
export function decodeXJet(blackbird = false): Uint8Array[] {
  const stlDk = blackbird ? 17 : STL_DK
  const stlHi = blackbird ? 20 : STL_HI
  const stlLt = blackbird ? 22 : STL_LT
  const trimLo = blackbird ? 18 : GOLD_LO
  const trimHi = blackbird ? 21 : GOLD_HI
  const W = XJ_W
  const L = XJ_L
  const H = XJ_H
  const ci = (W - 1) / 2 // 22.5
  const slices: Uint8Array[] = []

  for (let y = 0; y < H; y++) {
    const s = new Uint8Array(W * L)
    const put = (i: number, k: number, v: number) => {
      const ii = Math.round(i)
      const kk = Math.round(k)
      if (ii >= 0 && ii < W && kk >= 0 && kk < L) s[kk * W + ii] = v
    }
    const putSym = (d: number, k: number, v: number) => {
      if (d < 0) return
      const iR = Math.round(ci + d)
      const iL = W - 1 - iR
      put(iR, k, v)
      if (iL !== iR) put(iL, k, v)
    }

    // 1. Long tapering SR-71 Blackbird fuselage, sharp blended chine strakes & aft beaver tail (y = 3..7, k = 0..47)
    if (y >= 3 && y <= 7) {
      for (let k = 0; k <= 47; k++) {
        // Horizontal chine profile matching top view:
        //   k = 0..19: long sharp triangular dart nose & forward chine strakes (0.55 -> 4.35)
        //   k = 20..26: flares smoothly to cradle intake nacelle pylon (4.35 -> 5.65)
        //   k = 27..41: steady blended mid-fuselage / inner wing shelf (5.65)
        //   k = 42..47: stepped-in rear SR-71 beaver tail between the twin nozzles (3.1 -> 1.7)
        let chineW = 5.65
        if (k <= 1) chineW = 0.55
        else if (k <= 19) chineW = 0.55 + ((k - 1) / 18) * 3.8
        else if (k <= 26) chineW = 4.35 + ((k - 19) / 7) * 1.3
        else if (k >= 42) chineW = Math.max(1.7, 3.1 - (k - 42) * 0.28)

        // Vertical profile matching side view:
        //   needle tip at y=4..5, smoothly builds belly (y=3) & spine (y=7), tapers tail at y=4..6
        let yMin = 3
        let yMax = 7
        if (k <= 2) { yMin = 4; yMax = 5 }
        else if (k <= 6) { yMin = 3; yMax = 5 }
        else if (k <= 9) { yMin = 3; yMax = 6 }
        else if (k >= 46) { yMin = 4; yMax = 5 }
        else if (k >= 43) { yMin = 4; yMax = 6 }
        if (y < yMin || y > yMax) continue

        // Spine cylinder rises in the middle (y=6..7) while wide sharp chine shelves sit at y=4..5
        const hullMaxD =
          y === 7
            ? Math.min(chineW - 0.5, 1.8)
            : y === 6
              ? Math.min(chineW - 0.25, 2.55)
              : y === 5
                ? (k <= 19 ? Math.max(0.55, chineW - 0.5) : chineW - 0.25)
                : y === 3
                  ? Math.min(chineW - 0.9, 2.55)
                  : chineW
        if (hullMaxD < 0.3) continue

        const nSteps = Math.floor(hullMaxD)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > hullMaxD + 0.05) continue

          // Hollow cockpit tub completely clear for canopy glazing & rescue pilot boarding (k = 10..17, y >= 6)
          if (y >= 6 && k >= 10 && k <= 17 && d < 1.65) continue

          const onEdge = d >= hullMaxD - 0.85 || k === 0 || k === 47
          let v = y === 3 ? B_DK : y === 4 ? B_LO : y === 5 ? B_MID : y === 6 ? B_PL : B_HI
          if (onEdge) v = y >= 5 ? B_EDGE : B_SEAM

          // Crisp transverse fuselage panel seams (as seen in top, side & 3/4 views)
          if (k === 5 || k === 9 || k === 18 || k === 24 || k === 30 || k === 36 || k === 41 || k === 45) {
            v = y >= 6 ? B_LO : B_SEAM
          }
          // Dorsal spine centerline highlight ridge
          if (y === 7 && d < 0.8 && k >= 18 && k <= 42) v = B_RIM
          if (y === 6 && d < 0.8 && k >= 43 && k <= 45) v = B_EDGE

          // Signature twin dorsal vent panels ahead of nacelles & behind canopy
          if (y === 6 && (k === 19 || k === 20) && d >= 1.2 && d <= 2.1) {
            v = trimHi
          }
          if (y === 5 && (k === 23 || k === 24) && d >= 3.2 && d <= 4.3) {
            v = k === 23 ? trimHi : trimLo
          }

          putSym(d, k, v)
        }
      }
    }

    // 2. Vivid magenta-pink streamlined forward cockpit canopy (y = 6..8, k = 10..17)
    // Uses family 2 indices (33..38) so drawJet swings it cleanly open on pilot capture!
    if (y >= 6 && y <= 8) {
      for (let k = 10; k <= 17; k++) {
        const t = (k - 10) / 7 // 0 nose -> 1 rear sill
        const arch = Math.sin(t * Math.PI)
        if (y === 8 && (k < 11 || k > 15 || arch < 0.45)) continue
        if (y === 7 && k === 17) continue
        const hw = y === 6 ? 1.65 * (0.45 + 0.55 * arch) : y === 7 ? 1.25 * (0.52 + 0.48 * arch) : 0.65
        const nSteps = Math.floor(hw)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > hw + 0.05) continue
          // Center spine strut + front/mid/rear cross-ribs create the 4 glazed magenta panes
          const isFrame = k === 10 || k === 17 || k === 13 || (d < 0.65 && k <= 13) || d >= hw - 0.55
          const v = isFrame ? GL_FRM : y === 8 ? GL_SPEC : y === 7 ? GL_HI : GL_MID
          putSym(d, k, v)
        }
      }
    }

    // 3. Twin massive mid-wing cylindrical engine nacelles & pointed shock-cone spikes (|d| = 7.5, k = 19..46, y = 3..7)
    if (y >= 3 && y <= 7) {
      for (let k = 19; k <= 46; k++) {
        const dy = Math.abs(y + 0.5 - XJ_ENGINE_Y)

        // Conical intake shock spike protruding ahead of cowl lip (k = 19..23)
        if (k <= 23) {
          const spikeR = 0.25 + (k - 19) * 0.22 // 0.25 at k=19 -> 1.13 at k=23
          if (dy <= spikeR + 0.1) {
            for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
              const dist = Math.hypot(dx, dy)
              if (dist <= spikeR + 0.15) {
                const v = k === 19 ? stlLt : k === 20 ? stlHi : stlDk
                putSym(XJ_ENGINE_A + dx, k, v)
              }
            }
          }
        }

        // Main cylindrical blue nacelle cowling (k = 23..42) + ribbed dark exhaust nozzle (k = 43..46)
        if (k < 23) continue
        const baseR =
          k === 23
            ? 2.0
            : k === 24
              ? 2.1
              : k === 42
                ? 1.9
                : k >= 43
                  ? (k === 46 ? 1.5 : 1.7)
                  : XJ_ENGINE_R // 2.15 cylinder
        if (dy > baseR + 0.15) continue
        const rowR = Math.sqrt(Math.max(0, baseR * baseR - dy * dy * 0.72))

        for (let dx = -2.5; dx <= 2.5; dx += 0.5) {
          const adx = Math.abs(dx)
          if (adx > rowR + 0.15) continue
          const rDist = Math.hypot(adx, dy)
          let v = y > XJ_ENGINE_Y + 0.5 ? B_HI : y < XJ_ENGINE_Y - 0.8 ? B_DK : B_PL

          if (k === 23 || k === 24) {
            // Sharp metallic central shock cone inside dark throat & bright outer cowl rim
            if (k === 23 && rDist <= 0.65) v = stlHi
            else if (rDist <= 1.4) v = stlDk
            else v = y >= 5 ? B_EDGE : B_SEAM
          } else if (k === 46) {
            // Glowing fire-theme rear thruster aperture inside dark nozzle bezel
            v = rDist < 0.85 ? TH_CORE : rDist < 1.25 ? TH_EDGE : stlDk
          } else if (k === 45) {
            v = rDist < 0.85 ? TH_MID : stlDk
          } else if (k >= 43) {
            // Ribbed dark gunmetal afterburner nozzle barrel
            v = k === 44 ? stlHi : stlDk
          } else if (k === 26 || k === 31 || k === 37 || k === 41) {
            // Prominent dark nacelle collar rings seen in side, top & 3/4 views
            v = B_SEAM
          } else if (y === 7 && adx < 0.9) {
            v = B_RIM
          } else if (adx >= rowR - 0.45 && y >= 5) {
            v = B_EDGE
          }

          putSym(XJ_ENGINE_A + dx, k, v)
        }
      }
    }

    // Inner nacelle pylon web bridging fuselage chine & nacelle (k = 24..40, y = 4..5)
    if (y === 4 || y === 5) {
      for (let k = 24; k <= 40; k++) {
        for (let d = 5.0; d <= 6.0; d += 0.5) {
          const v = k === 24 || k === 40 || k === 31 ? B_SEAM : y === 5 ? B_PL : B_DK
          putSym(d, k, v)
        }
      }
    }

    // 4. Swept outer delta wings with circular Red & Black X insignia + rear tailerons (y = 4..5)
    if (y === 4 || y === 5) {
      for (let d = 9.0; d <= 21.5; d += 0.5) {
        const u = (d - 9.0) / 12.5 // 0 at nacelle -> 1 at wingtip
        let kLead = Math.round(24 + u * 13.5) // sweeps sharply back to k=37.5
        let kTrail = Math.round(41 - u * 1.0) // nearly straight trailing edge to k=40
        if (y === 5) {
          kLead += 1
          kTrail -= 1
        }
        if (kLead > kTrail) continue

        const dActual = Math.round(ci + d) - ci
        for (let k = kLead; k <= kTrail; k++) {
          const onLead = k === kLead || d >= 21.0
          const onTrail = k === kTrail
          let v = y === 4 ? B_MID : B_HI
          if (onLead) v = y === 5 ? B_RIM : B_EDGE
          else if (onTrail) v = B_SEAM
          else if (k === 32 || k === 37 || Math.abs(d - 12.5) < 0.35 || Math.abs(d - 18.0) < 0.35) {
            v = B_LO
          }

          // Crisp circular black-ringed Red + Black X emblem centered on each outer delta wing (X-JET only)
          if (!blackbird && y === 5) {
            const dx = dActual - 14.5
            const dk = k - 35.5
            const rBadge = Math.hypot(dx, dk)
            if (rBadge <= 3.05) {
              const onBorder = rBadge >= 2.3
              const onXBar = Math.abs(Math.abs(dx) - Math.abs(dk)) <= 0.52 && rBadge <= 2.25
              if (onBorder || onXBar) v = B_SEAM
              else v = rBadge < 1.25 ? RED_HI : RED
            }
          }

          putSym(d, k, v)
        }
      }

      // Small outboard aft horizontal taileron / flap flanking rear nacelle nozzle (k = 41..44, |d| = 9.0..11.5)
      for (let d = 9.0; d <= 11.5; d += 0.5) {
        const u = (d - 9.0) / 2.5
        const k0 = Math.round(41 + u * 1.5)
        const k1 = Math.round(44 - u * 1.0)
        if (k0 > k1) continue
        for (let k = k0; k <= k1; k++) {
          const v = k === k0 || d >= 11.0 ? B_EDGE : k === k1 ? B_SEAM : B_PL
          putSym(d, k, v)
        }
      }
    }

    // 5. Twin tall INWARD-canted swept vertical tail stabilizers atop nacelles in matching body blue (y = 7..13)
    if (y >= 7) {
      const rise = y - 7 // 0..6
      const k0 = 31 + Math.round(rise * 1.55) // sweeps smoothly aft: 31 -> 40
      const k1 = Math.min(44, 41 + Math.round(rise * 0.45)) // 41 -> 44
      const dFin = XJ_ENGINE_A - rise * 0.32 // iconic SR-71 inward cant: 7.5 -> 5.58
      const prevStep = rise > 0 ? Math.round(ci + (XJ_ENGINE_A - (rise - 1) * 0.32)) : Math.round(ci + dFin)
      const curStep = Math.round(ci + dFin)
      const shiftedInward = rise > 0 && curStep < prevStep
      for (let k = k0; k <= k1; k++) {
        let v = y >= 11 ? B_EDGE : B_PL
        if (k === k0) v = B_RIM
        else if (k === k1) v = B_DK
        // Matching body-blue upper tip cap (top 2 slices)
        if (y >= 12) v = y === 13 ? B_RIM : k === k0 ? B_RIM : k === k1 ? B_DK : B_HI
        putSym(dFin, k, v)
        // Stitch diagonal step when cant crosses column boundary so vertical fin never splits during rolls
        if (shiftedInward) {
          putSym(dFin + 1.0, k, y >= 11 ? B_PL : B_LO)
        }
      }
    }

    slices.push(s)
  }

  return slices
}
