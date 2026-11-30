// A sprite-stack model of a four-engined, wide-bodied airliner in the Air Force One
// livery. It uses the same 34 x 46 x 13 grid and the same palette families as the
// fighter in jet-model.ts, so the scene's sprite-stack renderer can draw it unchanged:
//   family 0 (indices  1.. 9)  fuselage   -> "Fuselage"        #e2e7f0
//   family 1 (indices 17..22)  blue paint -> "Tail & cheat line" #285ab4
//   family 2 (indices 33..38)  grey metal -> "Belly, wings & nacelles" #929aa8
//   family 3 (indices 49..53)  engine glow
// Slice 0 is the belly, slice 12 the top of the swept fin; row 0 is the nose.

export const AF1_W = 34;
export const AF1_L = 46;
export const AF1_H = 13;

/** palette indices, named for the parts they paint */
const B_DK = 1; // dark: cockpit glass and panel lines
const B_SH = 5; // shaded white
const BODY = 7; // the main silver-white fuselage
const B_HI = 8; // sunlit
const B_TOP = 9; // the brightest highlight
const BLUE_DK = 19;
const BLUE = 20;
const BLUE_HI = 21;
const G_DK = 35; // the underside of a wing or a nacelle
const GREY = 36; // wings, belly and engine nacelles
const G_HI = 37;
const GLOW = 51;
const GLOW_HI = 53;

/**
 * Build the thirteen horizontal slices procedurally. It is only run once, when a
 * scene opens, and keeps the shape in readable code instead of a wall of base64.
 */
export function decodeAF1(): Uint8Array[] {
  const W = AF1_W;
  const L = AF1_L;
  const H = AF1_H;
  const ci = (W - 1) / 2; // centre line of the fuselage
  const slices: Uint8Array[] = [];

  for (let y = 0; y < H; y++) {
    const s = new Uint8Array(W * L);
    const put = (i: number, k: number, v: number) => {
      const ii = Math.round(i);
      const kk = Math.round(k);
      if (ii >= 0 && ii < W && kk >= 0 && kk < L) s[kk * W + ii] = v;
    };

    // half width of the fuselage at a given station: a rounded nose and tail
    const bodyHW = (k: number) => {
      if (k <= 3) return 1.5 + k * 0.75;
      if (k >= 41) return Math.max(0.8, 4 - (k - 40) * 1.05);
      return 4;
    };

    // ── the fuselage: a rounded tube from nose to tail, y = 2..8
    if (y >= 2 && y <= 8) {
      for (let k = 0; k < L; k++) {
        let hw = bodyHW(k);
        if (y === 2) hw -= 2;
        else if (y === 3 || y === 8) hw -= 1;
        if (hw <= 0) continue;
        const lo = Math.ceil(ci - hw);
        const hi = Math.floor(ci + hw);
        for (let i = lo; i <= hi; i++) {
          const edge = Math.abs(i - ci) >= hw - 0.6;
          let v: number;
          if (y <= 3) v = G_DK; // grey belly
          else if (y === 4) v = B_SH; // shaded lower flanks
          else if (y === 8) v = B_TOP; // the white upper surface
          else v = BODY;

          // the cheat line runs the length of the flanks, just under the windows
          if (y === 6 && edge && k >= 4 && k <= 40) v = BLUE;
          // on top, a fine blue line along each edge; it sweeps up over the rear fuselage
          if (y === 8 && edge && k >= 4 && k <= 33) v = BLUE;
          if (y === 8 && k >= 34) v = k >= 38 ? BLUE : edge ? BLUE : BODY;
          // the cockpit windows and a row of cabin windows
          if (y === 7 && k >= 2 && k <= 5 && Math.abs(i - ci) <= hw - 0.5) v = B_DK;
          if (y === 6 && !edge && k >= 7 && k <= 33 && k % 3 === 0 && Math.abs(i - ci) < 1) v = B_DK;
          put(i, k, v);
        }
      }
    }

    // ── the upper deck: the 747's distinctive hump, y = 9..10
    if (y === 9 || y === 10) {
      for (let k = 3; k <= 19; k++) {
        const t = (k - 3) / 16;
        const hw = y === 9 ? 3.3 - t * 1.0 : 2.3 - t * 0.8;
        if (hw <= 0) continue;
        for (let i = Math.ceil(ci - hw); i <= Math.floor(ci + hw); i++) {
          let v = y === 10 ? B_HI : BODY;
          if (y === 9 && k <= 5 && Math.abs(i - ci) <= 1.5) v = B_DK; // upper-deck cockpit
          if (y === 9 && Math.abs(i - ci) >= hw - 0.6) v = BLUE; // blue trim along the hump
          put(i, k, v);
        }
      }
    }

    // ── the swept wings, y = 4..5, four engines slung beneath them
    if (y === 4 || y === 5) {
      for (const side of [-1, 1]) {
        for (let d = 4; d <= 16; d++) {
          const i = ci + side * d;
          const sweep = Math.round((d - 4) * 1.15); // the further out, the further back
          const rootK = 15 + sweep;
          const tipK = 26 + sweep;
          const chord = tipK - rootK;
          for (let k = rootK; k <= tipK; k++) {
            let v = y === 5 ? G_HI : GREY;
            if (k === rootK) v = BODY; // a white leading edge
            if (d >= 15 && k > rootK + chord * 0.45) v = BLUE; // blue wingtip
            put(i, k, v);
          }
        }
      }
    }

    // ── the horizontal stabilisers, y = 5..6
    if (y === 5 || y === 6) {
      for (const side of [-1, 1]) {
        for (let d = 4; d <= 13; d++) {
          const i = ci + side * d;
          const sweep = Math.round((d - 4) * 0.45);
          for (let k = 39 + sweep; k <= 44 + sweep; k++) {
            put(i, k, y === 6 ? G_HI : GREY);
          }
        }
      }
    }

    // ── the tall, swept vertical fin, blue with a white flash, y = 6..12
    if (y >= 6) {
      const rise = y - 6;
      const k0 = 39 + Math.round(rise * 0.85);
      const hw = rise <= 2 ? 1.7 : 0.9;
      for (let k = k0; k <= 45; k++) {
        for (let i = Math.ceil(ci - hw); i <= Math.floor(ci + hw); i++) {
          let v = y >= 11 ? BLUE_HI : BLUE;
          if (y === 7 && k <= 42) v = B_TOP; // the white band across the tail
          if (y === 6 && k === 45) v = BLUE_DK;
          put(i, k, v);
        }
      }
    }

    // ── four engine nacelles under the wings, y = 1..3
    if (y >= 1 && y <= 3) {
      for (const side of [-1, 1]) {
        for (const d of [8, 13]) {
          const i = ci + side * d;
          const k0 = d === 8 ? 24 : 27;
          for (let k = k0; k <= k0 + 8; k++) {
            const v = k >= k0 + 7 ? (y === 2 ? GLOW_HI : GLOW) : y === 3 ? G_HI : GREY;
            put(i, k, v);
            if (y === 2) {
              put(i - 1, k, GREY);
              put(i + 1, k, GREY);
            }
          }
        }
      }
    }

    slices.push(s);
  }
  return slices;
}
