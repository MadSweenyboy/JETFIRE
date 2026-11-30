// @ts-nocheck
// Sprite-stack voxel model of MEGATRON Cybertronian stealth-heavy jet (48 x 50 x 15),
// modeled faithfully after MEGATRON.png:
//   - Long sharp angular gunmetal slate-navy fuselage & faceted lower ventral chin keel
//   - Fiery glowing amber-orange forward cockpit canopy
//   - Bold yellow leading-edge stripes running the full length of the wide trapezoidal swept-forward wings
//   - Yellow intake shoulder chevrons & exposed yellow dorsal turbine/spine mechanism behind cockpit
//   - Twin huge flanking circular/hexagonal engine intake nacelles with top silver weapon barrels
//   - Twin dorsal rear stabilizer fins flanking the main & central thruster exhausts

export const MG_W = 48
export const MG_L = 50
export const MG_H = 15

export const MG_PIVOT_K = 26.0
export const MG_PIVOT_Y = 5.0
export const MG_ENGINE_A = 6.0
export const MG_ENGINE_Y = 5.0
export const MG_ENGINE_R = 2.2
export const MG_NOZZLE_K = 46.5
export const MG_WINGTIP_A = 22.5
export const MG_WINGTIP_K = 26.5
export const MG_WINGTIP_Y = 5.0

/**
 * Palette indices per family:
 *   family 0 ( 1.. 9): deep slate seam -> dark steel-navy -> heavy Cybertronian gunmetal armor
 *   family 1 (17..24): 17..19 bright Decepticon yellow wing/spine/collar accents, 20..21 dark intake throats/nozzles, 22..23 silver cannon barrels
 *   family 2 (33..38): fiery glowing amber-orange cockpit canopy glass
 *   family 3 (49..53): glowing fire thruster cores
 */
export const MEGATRON_PALETTE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1, 18, 22, 32, 0],
  [2, 32, 38, 54, 0],
  [3, 46, 54, 76, 0],
  [4, 62, 72, 98, 0],
  [5, 82, 94, 124, 0],
  [6, 104, 118, 152, 0],
  [7, 130, 145, 178, 0],
  [8, 160, 174, 204, 0],
  [9, 196, 208, 232, 0],
  // Family 1: Yellow wing/spine stripes + dark bezels + silver cannon barrels
  [17, 154, 102, 10, 1],
  [18, 226, 164, 20, 1],
  [19, 255, 214, 58, 1],
  [20, 20, 23, 32, 1],
  [21, 52, 58, 74, 1],
  [22, 148, 158, 178, 1],
  [23, 214, 222, 238, 1],
  // Family 2: Fiery amber-orange cockpit canopy
  [33, 78, 24, 6, 2],
  [34, 136, 48, 10, 2],
  [35, 194, 76, 14, 2],
  [36, 240, 116, 24, 2],
  [37, 255, 168, 52, 2],
  [38, 255, 226, 132, 2],
  // Family 3: Thruster flame cores
  [49, 70, 22, 14, 3],
  [50, 176, 48, 10, 3],
  [51, 248, 110, 16, 3],
  [52, 255, 178, 54, 3],
  [53, 255, 236, 170, 3],
]

const M_SEAM = 1
const M_DK = 2
const M_LO = 3
const M_MID = 4
const M_PL = 5
const M_HI = 6
const M_EDGE = 7
const M_RIM = 8

const YEL_DK = 17
const YEL = 18
const YEL_HI = 19
const STL_DK = 20
const STL_MID = 21
const SIL_LO = 22
const SIL_HI = 23

const GL_FRM = 34
const GL_MID = 36
const GL_HI = 37
const GL_SPEC = 38

const TH_EDGE = 50
const TH_MID = 51
const TH_CORE = 53

export function decodeMegatron(): Uint8Array[] {
  const W = MG_W
  const L = MG_L
  const H = MG_H
  const ci = (W - 1) / 2 // 23.5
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

    // 1. Central gunmetal nose cone, shoulder blocks, ventral keel & aft fuselage (y = 2..8, k = 0..47)
    if (y >= 2 && y <= 8) {
      for (let k = 0; k <= 47; k++) {
        let hullW = 3.2
        if (k <= 2) hullW = 0.65
        else if (k <= 14) hullW = 0.65 + ((k - 2) / 12) * 2.75
        else if (k <= 20) hullW = 4.2 // bold angular forward cheek shoulders flanking cockpit
        else if (k <= 42) hullW = 3.6
        else hullW = Math.max(1.8, 3.6 - (k - 42) * 0.35)

        let yMin = 3
        let yMax = 7
        if (k <= 3) { yMin = 4; yMax = 5 }
        else if (k <= 7) { yMin = 3; yMax = 5 }
        else if (k <= 13) { yMin = 3; yMax = 6 }
        else if (k <= 38) { yMin = 2; yMax = 8 }
        else if (k <= 44) { yMin = 3; yMax = 7 }
        else { yMin = 4; yMax = 6 }

        if (y < yMin || y > yMax) continue

        // Ventral lower keel at y=2 is a narrow centerline spine
        const layerW =
          y === 2
            ? Math.min(1.8, hullW * 0.45)
            : y === 8
              ? Math.min(2.2, hullW * 0.62)
              : y === 7
                ? Math.min(2.9, hullW * 0.78)
                : hullW
        if (layerW < 0.35) continue

        const nSteps = Math.floor(layerW)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > layerW + 0.1) continue
          if (y >= 6 && k >= 8 && k <= 15 && d < 1.65) continue

          let v = y <= 3 ? M_DK : y === 4 ? M_LO : y === 5 ? M_MID : y === 6 ? M_PL : y === 7 ? M_HI : M_EDGE
          if (d >= layerW - 0.75 || k === 0 || k === 47) v = y >= 6 ? M_RIM : M_SEAM
          if (k === 5 || k === 14 || k === 20 || k === 29 || k === 37 || k === 43) v = M_SEAM

          // Bold yellow shoulder collar chevrons ahead of main engine intakes (k = 15..18, d = 2.0..4.2, y = 4..6)
          if (y >= 4 && y <= 6 && k >= 15 && k <= 18 && d >= 2.2) {
            v = k <= 16 ? YEL_HI : YEL
          }

          // Intricate exposed yellow dorsal mechanical turbine/spine behind cockpit (k = 19..28, d <= 2.4, y = 6..8)
          if (y >= 6 && k >= 19 && k <= 28 && d <= 2.3) {
            const rib = (k % 2 === 0) !== (Math.floor(d) % 2 === 0)
            v = rib ? YEL_HI : YEL_DK
          }

          // Central aft thruster aperture (k = 45..47, y = 4..6)
          if (k >= 45 && d <= 1.6 && y >= 4 && y <= 6) {
            if (k === 47 && d <= 0.9 && y === 5) v = TH_CORE
            else if (k >= 46 && d <= 1.2) v = TH_EDGE
            else v = STL_DK
          }

          putSym(d, k, v)
        }
      }
    }

    // 2. Fiery amber-orange faceted cockpit canopy (y = 6..8, k = 8..15)
    if (y >= 6 && y <= 8) {
      for (let k = 8; k <= 15; k++) {
        const t = (k - 8) / 7
        const arch = Math.sin(t * Math.PI)
        if (y === 8 && (k < 10 || k > 14)) continue
        const hw = y === 6 ? 1.75 * (0.45 + 0.55 * arch) : y === 7 ? 1.25 * (0.5 + 0.5 * arch) : 0.65
        const nSteps = Math.floor(hw)
        for (let step = 0; step <= nSteps; step++) {
          const d = step + 0.5
          if (d > hw + 0.05) continue
          const isFrame = k === 8 || k === 15 || k === 12 || d >= hw - 0.5
          const v = isFrame ? GL_FRM : y === 8 ? GL_SPEC : y === 7 ? GL_HI : GL_MID
          putSym(d, k, v)
        }
      }
    }

    // 3. Twin massive flanking intake/thruster engine pods (|d| = 6.0, y = 3..7, k = 19..46)
    if (y >= 3 && y <= 7) {
      for (let k = 19; k <= 46; k++) {
        const dy = Math.abs(y + 0.5 - MG_ENGINE_Y)
        const baseR = k === 19 ? 2.1 : k >= 43 ? (k === 46 ? 1.7 : 1.95) : MG_ENGINE_R
        if (dy > baseR + 0.2) continue
        const rowR = Math.sqrt(Math.max(0, baseR * baseR - dy * dy * 0.7))
        for (let dx = -2.5; dx <= 2.5; dx += 0.5) {
          const adx = Math.abs(dx)
          if (adx > rowR + 0.15) continue
          const rDist = Math.hypot(adx, dy)
          let v = y > MG_ENGINE_Y + 0.5 ? M_HI : y < MG_ENGINE_Y - 0.8 ? M_DK : M_PL
          if (k <= 20) {
            // Front circular jet intake throat & metallic bezel
            v = rDist <= 1.35 ? STL_DK : STL_MID
          } else if (k === 46) {
            v = rDist < 0.9 ? TH_CORE : rDist < 1.35 ? TH_EDGE : STL_DK
          } else if (k === 45) {
            v = rDist < 0.95 ? TH_MID : STL_DK
          } else if (k >= 43) {
            v = k === 44 ? STL_MID : STL_DK
          } else if (k === 25 || k === 32 || k === 39) {
            v = M_SEAM
          } else if (y === 7 && adx < 1.0) {
            v = M_RIM
          } else if (adx >= rowR - 0.45 && y >= 5) {
            v = M_EDGE
          }
          putSym(MG_ENGINE_A + dx, k, v)
        }
      }
    }

    // 4. Twin light-silver mechanical weapon barrels mounted upper-outboard on nacelles (|d| = 7.5..8.5, y = 6..7, k = 18..29)
    if (y === 6 || y === 7) {
      for (let k = 18; k <= 29; k++) {
        const v = k === 18 || y === 7 ? SIL_HI : SIL_LO
        putSym(7.5, k, v)
        if (y === 6) putSym(8.0, k, SIL_LO)
      }
    }

    // 5. Inner pylon bridge connecting fuselage spine & engine nacelles (y = 4..5, k = 21..41, d = 3.5..4.5)
    if (y === 4 || y === 5) {
      for (let k = 21; k <= 41; k++) {
        for (let d = 3.5; d <= 4.5; d += 0.5) {
          putSym(d, k, y === 5 ? M_PL : M_DK)
        }
      }
    }

    // 6. Signature wide trapezoidal wings with BOLD YELLOW LEADING EDGE (y = 4..5, d = 8.5..22.5)
    // Almost straight slightly-swept leading edge (k=22..24) + steeply forward-swept trailing edge (k=40 -> k=29)
    if (y === 4 || y === 5) {
      for (let d = 8.5; d <= 22.5; d += 0.5) {
        const u = (d - 8.5) / 14.0
        let kLead = Math.round(22 + u * 2.0)
        let kTrail = Math.round(40 - u * 11.0)
        if (y === 5 && d > 19.5) {
          kLead += 1
          kTrail -= 1
        }
        if (kLead > kTrail) continue
        for (let k = kLead; k <= kTrail; k++) {
          const onLeadStripe = k <= kLead + 1
          const onTrail = k === kTrail
          let v = y === 4 ? M_MID : M_HI
          if (onLeadStripe) {
            v = k === kLead ? YEL_HI : YEL
          } else if (onTrail || d >= 22.0) {
            v = M_SEAM
          } else if (k === 29 || Math.abs(d - 13.5) < 0.35 || Math.abs(d - 18.0) < 0.35) {
            v = M_LO
          }
          putSym(d, k, v)
        }
      }
    }

    // Underwing hardpoint pylons/missiles visible in front & back views (y = 3, |d| = 14.5, k = 26..33)
    if (y === 3) {
      for (let k = 26; k <= 33; k++) {
        putSym(14.5, k, k <= 27 ? STL_MID : M_DK)
      }
    }

    // 7. Twin rugged dorsal stabilizer fins flanking rear deck (y = 7..12, k = 30..45)
    if (y >= 7 && y <= 12) {
      const rise = y - 7 // 0..5
      const k0 = 30 + Math.round(rise * 1.9)
      const k1 = Math.min(45, 41 + Math.round(rise * 0.7))
      const dFin = 4.6 + rise * 0.16
      for (let k = k0; k <= k1; k++) {
        let v = y >= 11 ? M_EDGE : M_PL
        if (k === k0) v = M_RIM
        else if (k === k1) v = M_DK
        putSym(dFin, k, v)
      }
    }

    slices.push(s)
  }

  return slices
}
