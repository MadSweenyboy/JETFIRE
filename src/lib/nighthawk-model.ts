// @ts-nocheck
// Sprite-stack voxel model of the F-117 Nighthawk stealth attack aircraft (46 x 46 x 14),
// modeled faithfully after F117 NIGHTHAWK.png:
//   - Faceted matte black/charcoal flying-wing delta with sharp stepped leading edges & W-notched trailing edge
//   - Diamond-faceted pyramid upper fuselage & sawtooth dark recessed intake cheeks flanking the nose
//   - 4-pane angular faceted steel-blue stealth cockpit canopy
//   - Outward-canted twin V-tail stabilizers with 37 TFW light gray trim
//   - White/silver USAF star-and-bar insignia on flanks & upper wings
//   - Concealed slotted rear exhaust deck tucked inside the central notch

export const NH_W = 46
export const NH_L = 46
export const NH_H = 14

export const NH_PIVOT_K = 25.0
export const NH_PIVOT_Y = 4.0
export const NH_ENGINE_A = 2.5
export const NH_ENGINE_Y = 4.0
export const NH_ENGINE_R = 1.25
export const NH_NOZZLE_K = 40.2
export const NH_WINGTIP_A = 21.5
export const NH_WINGTIP_K = 35.5
export const NH_WINGTIP_Y = 3.5

/**
 * Palette indices per family:
 *   family 0 ( 1.. 9): faceted matte stealth charcoal-black panels with crisp ridge highlights
 *   family 1 (17..21): 17 intake mesh black, 18..19 crisp silver-white USAF insignia & 37 TFW trim, 20..21 exhaust shroud
 *   family 2 (33..38): faceted steel-blue cockpit glass & sawtooth framing
 *   family 3 (49..53): concealed low-key rear exhaust glow
 */
export const NIGHTHAWK_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 10, 11, 15, 0],
  [2, 18, 20, 26, 0],
  [3, 26, 29, 36, 0],
  [4, 35, 39, 48, 0],
  [5, 46, 51, 62, 0],
  [6, 59, 65, 78, 0],
  [7, 74, 82, 98, 0],
  [8, 94, 102, 120, 0],
  [9, 118, 128, 148, 0],
  // Family 1: Intake grill, USAF markings, tail lettering & stealth exhaust baffles
  [17, 8, 9, 12, 1],
  [18, 186, 194, 208, 1],
  [19, 236, 242, 248, 1],
  [20, 28, 32, 42, 1],
  [21, 56, 62, 76, 1],
  // Family 2: Steel-blue faceted cockpit glass
  [33, 20, 24, 34, 2],
  [34, 38, 46, 62, 2],
  [35, 76, 100, 134, 2],
  [36, 106, 136, 174, 2],
  [37, 140, 172, 210, 2],
  [38, 188, 214, 240, 2],
  // Family 3: Tucked stealth exhaust glow
  [49, 48, 20, 12, 3],
  [50, 128, 46, 14, 3],
  [51, 212, 92, 22, 3],
  [52, 246, 154, 52, 3],
  [53, 255, 224, 148, 3],
]

const S_VOID = 1
const S_BELLY = 2
const S_DK = 3
const S_MAIN = 4
const S_MID = 5
const S_LIT = 6
const S_HI = 7
const S_EDGE = 8
const S_RIM = 9

const GRILL = 17
const INS_DIM = 18
const INS_HI = 19
const SHD_DK = 20
const SHD_HI = 21

const GL_FRM = 34
const GL_LO = 35
const GL_MID = 36
const GL_HI = 37
const GL_SPEC = 38

const TH_EDGE = 51
const TH_CORE = 53

export function decodeNighthawk(): Uint8Array[] {
  const W = NH_W
  const L = NH_L
  const H = NH_H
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

    // 1. Broad faceted delta wing planform (y = 2..4, k = 1..40)
    // Sharp swept leading edge from k=1 nose to d=21.5 at k=35; W-notched trailing edge
    if (y >= 2 && y <= 4) {
      for (let d = 0.5; d <= 21.5; d += 0.5) {
        let kLead = Math.round(1 + d * 1.56) // k=2 near nose -> k=35 at wingtip
        let kTrail: number
        if (d <= 5.0) {
          kTrail = 40 // central beaver tail deck
        } else if (d <= 11.5) {
          // inner W-notch dipping forward from k=38 down to k=33 at d=11.5
          kTrail = Math.round(38 - ((d - 5.0) / 6.5) * 5.0)
        } else {
          // outer wing panel sweeping smoothly back to beveled tip at k=39
          kTrail = Math.round(33 + ((d - 11.5) / 10.0) * 6.0)
        }
        if (y === 2) {
          // belly slightly inset inside wingtip and leading bevel
          kLead += 1
          kTrail -= 1
          if (d > 18.5) continue
        } else if (y === 4) {
          kLead += 1
        }
        if (kLead > kTrail) continue

        const dActual = Math.round(ci + d) - ci
        for (let k = kLead; k <= kTrail; k++) {
          const onLead = k <= kLead + 1
          const onTrail = k === kTrail
          // Alternating subtle angular facet planes characteristic of F-117 stealth skin
          const facetBit = ((Math.floor(d / 4.2) + Math.floor(k / 5.5)) & 1) === 0
          let v = y === 2 ? S_BELLY : y === 3 ? S_MAIN : facetBit ? S_MID : S_LIT
          if (onLead) v = y >= 4 ? S_EDGE : S_DK
          else if (onTrail) v = y === 2 ? S_VOID : S_DK
          else if (d >= 20.5) v = S_EDGE

          // Crisp facet crease lines running diagonally
          if (y === 4 && (Math.abs((k - kLead) - dActual * 0.35) < 0.65 || k === 26 || k === 32)) {
            v = S_HI
          }

          // USAF star-and-bar wing insignia on upper deck (y = 4, d ~ 13..16, k ~ 30..32)
          if (y === 4 && k >= 30 && k <= 32 && dActual >= 12.5 && dActual <= 16.5) {
            if (k === 31 && Math.abs(dActual - 14.5) <= 1.6) {
              v = Math.abs(dActual - 14.5) <= 0.6 ? INS_HI : INS_DIM
            } else if (Math.abs(dActual - 14.5) <= 0.6) {
              v = INS_HI
            }
          }

          putSym(d, k, v)
        }
      }
    }

    // 2. Faceted central pyramid fuselage, sawtooth cheek intakes & aft beaver tail (y = 3..8, k = 0..42)
    if (y >= 3 && y <= 8) {
      for (let k = 0; k <= 41; k++) {
        // Width tapers sharply from nose needle (k=0..8) -> broad faceted shoulder (k=15..27) -> tapered tail (k=28..41)
        let hullW = 0
        if (k <= 2) hullW = 0.7
        else if (k <= 15) hullW = 0.7 + ((k - 2) / 13) * 6.8
        else if (k <= 27) hullW = 7.5 - ((k - 15) / 12) * 1.2
        else hullW = Math.max(2.4, 6.3 - ((k - 27) / 14) * 3.9)

        let yMax = 7
        if (k <= 3) yMax = 4
        else if (k <= 7) yMax = 5
        else if (k <= 10) yMax = 6
        else if (k <= 14) yMax = 7
        else if (k <= 27) yMax = 8
        else if (k <= 34) yMax = 7
        else yMax = 5

        if (y > yMax) continue

        // Pyramid slope: higher slices narrow sharply toward centerline crest
        const yFrac = (y - 3) / Math.max(1, yMax - 2)
        const layerW = hullW * (1 - yFrac * 0.68)
        if (layerW < 0.35) continue

        const nSteps = Math.floor(layerW)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > layerW + 0.1) continue

          // Hollow cockpit seat zone for canopy panes (k = 8..15, y >= 6)
          if (y >= 6 && k >= 8 && k <= 15 && d < 2.2) continue

          let v = y <= 3 ? S_BELLY : y === 4 ? S_MAIN : y === 5 ? S_MID : y === 6 ? S_LIT : y === 7 ? S_HI : S_EDGE
          if (d >= layerW - 0.75 && y >= 5) v = S_EDGE
          if (d < 0.8 && y >= 7 && k >= 16 && k <= 32) v = S_RIM

          // Signature recessed dark air intake vents flanking forward shoulders (k = 12..17, d = 2.8..5.5, y = 4..5)
          if ((y === 4 || y === 5) && k >= 12 && k <= 17 && d >= 2.8 && d <= 5.4) {
            v = k <= 14 ? GRILL : S_VOID
          }

          // USAF insignia on outer fuselage flank (y = 5, k = 18..22, on outer wall)
          if (y === 5 && k >= 19 && k <= 21 && d >= layerW - 1.1) {
            v = k === 20 ? INS_HI : INS_DIM
          }

          // Tucked rear stealth exhaust baffle slots (y = 3..4, k = 39..41, d = 1.5..3.5)
          if ((y === 3 || y === 4) && k >= 39 && d >= 1.2 && d <= 3.6) {
            if (k === 41 && y === 4 && d >= 1.8 && d <= 3.0) v = TH_CORE
            else if (k >= 40 && d >= 1.5 && d <= 3.2) v = TH_EDGE
            else v = SHD_DK
          }

          putSym(d, k, v)
        }
      }
    }

    // 3. Faceted 4-pane steel-blue stealth cockpit canopy (y = 6..8, k = 8..15)
    if (y >= 6 && y <= 8) {
      for (let k = 8; k <= 15; k++) {
        const t = (k - 8) / 7
        const arch = Math.sin(t * Math.PI)
        if (y === 8 && (k < 10 || k > 14)) continue
        const hw = y === 6 ? 2.2 * (0.4 + 0.6 * arch) : y === 7 ? 1.55 * (0.45 + 0.55 * arch) : 0.75
        const nSteps = Math.floor(hw)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > hw + 0.05) continue
          const isFrame = k === 8 || k === 15 || k === 12 || d < 0.6 || d >= hw - 0.5
          const v = isFrame ? GL_FRM : y === 8 ? GL_SPEC : y === 7 ? GL_HI : k < 12 ? GL_MID : GL_LO
          putSym(d, k, v)
        }
      }
    }

    // 4. Twin OUTWARD-canted V-tail stabilizers (y = 6..12, k = 31..45)
    // Clearly diverges OUTWARD in front & rear views matching F117 NIGHTHAWK.png!
    if (y >= 6 && y <= 12) {
      const rise = y - 6 // 0..6
      const k0 = 31 + Math.round(rise * 1.35) // sweeps smoothly aft: 31 -> 39
      const k1 = Math.min(L - 1, 38 + Math.round(rise * 1.15)) // 38 -> 45
      const dFin = 2.0 + rise * 0.88 // angles outward from 2.0 to 7.28
      const prevStep = rise > 0 ? Math.round(ci + (2.0 + (rise - 1) * 0.88)) : Math.round(ci + dFin)
      const curStep = Math.round(ci + dFin)
      const shiftedOut = rise > 0 && curStep > prevStep
      for (let k = k0; k <= k1; k++) {
        let v = y >= 11 ? S_EDGE : S_MID
        if (k === k0) v = S_HI
        else if (k === k1) v = S_DK
        // "37 TFW" light gray trim streak across upper-mid tail fin (y = 9..10)
        if ((y === 9 || y === 10) && k >= k0 + 2 && k <= k1 - 2 && ((k + y) & 1) === 0) {
          v = INS_DIM
        }
        putSym(dFin, k, v)
        if (shiftedOut) {
          putSym(dFin - 1.0, k, S_DK)
        }
      }
    }

    slices.push(s)
  }

  return slices
}
