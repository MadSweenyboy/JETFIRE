// @ts-nocheck
// Sprite-stack voxel model of the secret BATWING aircraft (42 x 46 x 13),
// modeled after the 6-view batwing sprite sheet (top, bottom, side, back, 3/4):
//   - Twin split forward nose prongs with warm-white headlights
//   - Dark obsidian/charcoal armored fuselage, flanked shoulder intake pods & scalloped tail
//   - Deep sapphire-cobalt glass cockpit canopy (hinged to open during pilot capture/rescue)
//   - Wide swept crescent bat-wings with red wingtip navigation strobes
//   - Twin outward-canted tall vertical tail fins with red tip lights
//   - Twin rear circular electric-blue thrusters

export const BW_W = 42
export const BW_L = 46
export const BW_H = 13

export const BW_PIVOT_K = 24.5
export const BW_PIVOT_Y = 5
export const BW_ENGINE_A = 2.2
export const BW_ENGINE_Y = 4.5
export const BW_ENGINE_R = 1.55
export const BW_NOZZLE_K = 43.2
export const BW_WINGTIP_A = 19.5
export const BW_WINGTIP_K = 24
export const BW_WINGTIP_Y = 4

/**
 * Palette indices per family:
 *   family 0 ( 1.. 9): obsidian / slate-charcoal armor plating & dark seams
 *   family 1 (17..22): fixed lights — 17..19 red wing/fin strobes, 20..22 warm-white nose headlights
 *   family 2 (33..38): sapphire-cobalt canopy glass (33..34 solid frame, 35..38 glazed panes)
 *   family 3 (49..53): electric-blue rear thruster glow
 */
export const BATWING_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 14, 15, 22, 0],
  [2, 24, 26, 36, 0],
  [3, 36, 38, 50, 0],
  [4, 48, 51, 66, 0],
  [5, 64, 68, 86, 0],
  [6, 84, 88, 108, 0],
  [7, 108, 112, 134, 0],
  [8, 136, 140, 164, 0],
  [9, 174, 178, 202, 0],
  // Family 1: 17..19 Red strobes, 20..22 Warm-white headlights
  [17, 138, 18, 24, 1],
  [18, 218, 34, 40, 1],
  [19, 255, 76, 76, 1],
  [20, 228, 208, 158, 1],
  [21, 250, 240, 202, 1],
  [22, 255, 255, 242, 1],
  // Family 2: Deep sapphire-cobalt cockpit canopy
  [33, 14, 22, 42, 2],
  [34, 22, 44, 84, 2],
  [35, 32, 74, 136, 2],
  [36, 48, 108, 186, 2],
  [37, 86, 154, 232, 2],
  [38, 178, 222, 255, 2],
  // Family 3: Electric-blue thruster cores
  [49, 14, 42, 128, 3],
  [50, 28, 86, 212, 3],
  [51, 56, 148, 255, 3],
  [52, 132, 212, 255, 3],
  [53, 226, 248, 255, 3],
]

// Armor tone shortcuts
const A_SEAM = 1
const A_DK = 2
const A_LO = 3
const A_MID = 4
const A_PL = 5
const A_HI = 6
const A_EDGE = 7
const A_RIM = 8

// Lights
const RED_DK = 17
const RED = 18
const RED_HI = 19
const HL_LO = 20
const HL_HI = 22

// Glass (family 2)
const GL_FRM = 34
const GL_MID = 36
const GL_HI = 37
const GL_SPEC = 38

// Thrusters (family 3)
const BL_EDGE = 50
const BL_MID = 51
const BL_CORE = 53

/**
 * Procedurally constructs the 13 horizontal voxel slices for the Batwing.
 * Row k runs 0 (nose) -> BW_L - 1 (tail); column i runs 0 (left tip) -> BW_W - 1 (right tip).
 */
export function decodeBatwing(): Uint8Array[] {
  const W = BW_W
  const L = BW_L
  const H = BW_H
  const ci = (W - 1) / 2 // 20.5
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
      if (d < 0.25) {
        put(Math.floor(ci), k, v)
        put(Math.ceil(ci), k, v)
      } else {
        put(ci - d, k, v)
        put(ci + d, k, v)
      }
    }

    // 1. Central fuselage & twin forward nose prongs (y = 2..8)
    if (y >= 2 && y <= 8) {
      for (let k = 2; k <= 42; k++) {
        // Nose prong channel in k = 2..8
        const inForkZone = k <= 8
        let outerD = 4.2
        if (k <= 11) {
          outerD = 2.6 + ((k - 2) / 9) * 1.9 // 2.6 at k=2 -> 4.5 at k=11
        } else if (k <= 34) {
          outerD = 4.5
        } else {
          outerD = Math.max(1.2, 4.5 - (k - 34) * 0.42)
        }
        // Taper height vertically
        let yTrim = 0
        if (y === 2) yTrim = 1.1
        else if (y === 6) yTrim = 0.6
        else if (y === 7) yTrim = 1.4
        else if (y === 8) yTrim = 2.4
        const maxD = outerD - yTrim
        if (maxD < 0.3) continue

        // Nose height taper forward of cockpit
        if (k < 10 && y > 3 + Math.floor((k - 1) * 0.4)) continue
        // Rear dorsal spine height taper
        if (k >= 37 && y > 6) continue
        if (k >= 40 && y > 5) continue

        for (let i = Math.ceil(ci - maxD); i <= Math.floor(ci + maxD); i++) {
          const ad = Math.abs(i - ci)
          // Hollow channel between the twin front nose prongs
          if (inForkZone && ad < 1.25 && (k <= 6 || y >= 4)) continue
          // Hollow cockpit tub under the canopy (k = 10..20, y = 6..7)
          if (y >= 6 && y <= 7 && k >= 10 && k <= 19 && ad < 1.35) continue

          const edge = ad >= maxD - 0.8 || k === 2
          let v = y <= 3 ? A_DK : y === 4 ? A_LO : y <= 6 ? A_MID : y === 7 ? A_PL : A_HI
          if (edge) v = y >= 5 ? A_EDGE : A_SEAM
          // Panel ribs & center spine seam
          if (y >= 5 && ad < 0.7 && k >= 21 && k <= 36) v = k % 4 === 0 ? A_SEAM : A_EDGE
          if (y >= 5 && (k === 14 || k === 21 || k === 27 || k === 33)) v = A_SEAM
          // Twin nose headlights on k = 2..3 prongs
          if (y >= 3 && y <= 4 && k >= 2 && k <= 3 && ad >= 1.5 && ad <= 2.8) {
            v = k === 2 ? HL_HI : HL_LO
          }
          put(i, k, v)
        }
      }
    }

    // 2. Shoulder intake / weapon pods flanking fuselage (y = 3..6, k = 15..35)
    if (y >= 3 && y <= 6) {
      for (let k = 15; k <= 35; k++) {
        const dMin = 3.8
        const dMax = k < 18 ? 4.8 + (k - 15) * 0.5 : k > 31 ? 6.4 - (k - 31) * 0.35 : 6.4
        const trim = y === 3 ? 0.5 : y === 6 ? 0.6 : 0
        for (const side of [-1, 1]) {
          for (let d = dMin + trim * 0.4; d <= dMax - trim; d += 0.5) {
            const i = Math.round(ci + side * d)
            let v = y === 3 ? A_DK : y === 4 ? A_LO : y === 5 ? A_PL : A_HI
            // Intake recess at k = 16..18
            if (k >= 16 && k <= 17 && y >= 4 && y <= 5 && d >= 4.4 && d <= 5.6) v = A_SEAM
            else if (k === 15 || k === 22 || k === 28 || k === 35 || Math.abs(d - dMax) < 0.6) {
              v = y >= 5 ? A_EDGE : A_SEAM
            }
            put(i, k, v)
          }
        }
      }
    }

    // 3. Sapphire-cobalt canopy glass (y = 6..9, k = 10..20)
    // Uses family 2 indices (33..38) so drawJet swings it open automatically during eject/capture!
    if (y >= 6 && y <= 8) {
      for (let k = 10; k <= 20; k++) {
        const t = (k - 10) / 10 // 0 nose -> 1 back hinge
        const arch = Math.sin(t * Math.PI)
        if (y === 8 && arch < 0.45) continue
        const hw = y === 6 ? 1.85 : y === 7 ? 1.55 * (0.65 + 0.35 * arch) : 0.95
        for (let i = Math.ceil(ci - hw); i <= Math.floor(ci + hw); i++) {
          const ad = Math.abs(i - ci)
          const isFrame = k === 10 || k === 20 || k === 14 || k === 17 || ad >= hw - 0.55
          let v = isFrame ? GL_FRM : y === 8 ? GL_SPEC : y === 7 ? GL_HI : GL_MID
          put(i, k, v)
        }
      }
    }

    // 4. Swept crescent Bat-Wings (y = 3..5)
    if (y >= 3 && y <= 5) {
      // Inner wing bridge (d = 5..12, k = 19..28)
      for (let d = 5; d <= 12; d += 0.5) {
        const k0 = y === 5 ? 20 : 19
        const k1 = y === 5 ? 26 : y === 3 ? 27 : 28
        for (let k = k0; k <= k1; k++) {
          let v = y === 3 ? A_DK : y === 4 ? A_MID : A_PL
          if (k === k0) v = y >= 4 ? A_EDGE : A_SEAM
          else if (k === k1) v = A_SEAM
          else if (k === 23 || Math.abs(d - 8.5) < 0.3 || Math.abs(d - 11.5) < 0.3) v = A_LO
          putSym(d, k, v)
        }
      }

      // Outer crescent sickle blades (k = 10..36)
      for (let k = 10; k <= 36; k++) {
        const tn = (k - 23) / 13.4 // -0.97 .. +0.97
        let dOut = 10.6 + 10.0 * Math.sqrt(Math.max(0, 1 - tn * tn))
        if (y === 3) dOut -= 0.7 // beveled belly
        if (y === 5) dOut -= 1.2 // stepped upper armor bevel

        // Inner crescent cutout above/below bridge (k < 20 or k > 26)
        let dIn = 9.8
        if (k >= 20 && k <= 26) {
          dIn = 9.5 // merges seamlessly with wing bridge
        } else if (k < 20) {
          const u = (20 - k) / 10 // 0 at bridge -> 1 at front tip
          dIn = 11.2 + Math.sin(u * Math.PI * 0.85) * 3.8 - u * 1.4
        } else {
          const u = (k - 26) / 10 // 0 at bridge -> 1 at rear tip
          dIn = 11.2 + Math.sin(u * Math.PI * 0.85) * 3.8 - u * 1.2
        }
        if (y === 5) dIn += 0.6
        if (dOut < dIn) continue

        for (const side of [-1, 1]) {
          for (let d = dIn; d <= dOut; d += 0.5) {
            const i = Math.round(ci + side * d)
            const onOuterEdge = d >= dOut - 0.85
            const onInnerEdge = d <= dIn + 0.75
            let v = y === 3 ? A_DK : y === 4 ? A_MID : A_PL
            if (onOuterEdge) v = y === 4 ? A_RIM : y === 5 ? A_EDGE : A_LO
            else if (onInnerEdge) v = y === 4 ? A_EDGE : A_SEAM
            // Sculpted panel ribs across the crescent
            else if (k === 16 || k === 20 || k === 26 || k === 30) v = A_SEAM
            else if (d >= 15.5 && d <= 16.5 && k >= 18 && k <= 28) v = A_HI
            // Red wingtip nav strobes on outermost midpoint
            if (k >= 22 && k <= 24 && d >= dOut - 1.3 && y >= 4) {
              v = y === 5 ? RED_HI : RED
            }
            put(i, k, v)
          }
        }
      }
    }

    // 5. Scalloped rear stabilizer fins & twin electric-blue thrusters (y = 3..6, k = 34..44)
    if (y >= 3 && y <= 6) {
      // Twin main engine barrels at |d| = 2.2, y = 3..6, k = 34..43
      for (const side of [-1, 1]) {
        const ec = ci + side * BW_ENGINE_A
        const er = y === 4 || y === 5 ? 1.55 : 0.95
        for (let k = 34; k <= 43; k++) {
          for (let i = Math.round(ec - er); i <= Math.round(ec + er); i++) {
            const adCenter = Math.abs(i - ec)
            let v = y === 6 ? A_EDGE : y === 3 ? A_DK : A_MID
            if (k === 43) {
              // Glowing electric-blue exhaust aperture!
              v = adCenter < 0.8 && (y === 4 || y === 5) ? BL_CORE : BL_EDGE
            } else if (k === 42) {
              v = adCenter < 0.8 && (y === 4 || y === 5) ? BL_MID : A_RIM
            } else if (k === 38) {
              v = A_SEAM
            }
            put(i, k, v)
          }
        }
      }
      // Small rear outboard tail winglets / nozzle shrouds (y = 3..5, k = 36..41)
      if (y <= 5) {
        for (const side of [-1, 1]) {
          for (let k = 36; k <= 41; k++) {
            const dMin = 3.8
            const dMax = 5.4 - (k - 36) * 0.25
            for (let d = dMin; d <= dMax; d += 0.5) {
              const i = Math.round(ci + side * d)
              put(i, k, k === 36 || d >= dMax - 0.5 ? A_EDGE : A_LO)
            }
          }
        }
      }
    }

    // 6. Twin tall outward-canted swept vertical tail fins (y = 6..12)
    if (y >= 6) {
      const rise = y - 6 // 0..6
      const k0 = 31 + Math.round(rise * 1.15)
      const k1 = Math.min(43, 40 + Math.round(rise * 0.35))
      const dFin = 3.2 + rise * 0.28 // subtly canted outward as in back view
      for (const side of [-1, 1]) {
        for (let k = k0; k <= k1; k++) {
          const i = Math.round(ci + side * dFin)
          let v = y >= 10 ? A_HI : A_MID
          if (k === k0) v = A_RIM
          else if (k === k1) v = A_DK
          // Red strobe tip at top of each vertical fin (y = 11..12)
          if (y >= 11 && k >= k1 - 1) v = y === 12 ? RED_HI : RED
          put(i, k, v)
          if (rise <= 2) put(Math.round(ci + side * (dFin - 0.6)), k, A_LO)
        }
      }
    }

    slices.push(s)
  }

  return slices
}
