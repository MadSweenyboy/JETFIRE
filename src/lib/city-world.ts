// @ts-nocheck
// Procedural 2048x2048 tileable Cityscape world generator + city material palette
// Matches the retro voxel-column visual style of JETFIRE (lit/shaded top & side faces,
// harbor water glints, streets, crosswalks, bridges, parks, mid-rises & supertall skyscrapers).

export const CLOUD_ALT_CITY = 82

// index: 0..3 harbor/river water, 4 asphalt, 5 lane/crosswalk white, 6 concrete sidewalk/plaza,
//        7 park dark/tree, 8 park light/tree, 9 brick / bridge steel, 10 limestone mid-rise,
//        11 concrete tower / helipad deck, 12 dark steel skyscraper, 13 blue glass tower,
//        14 teal glass tower, 15 rooftop terrace / bridge rail, 16 yellow median / helipad H,
//        17 warm lit window gold, 18 red rooftop beacon / spire
export const CITY_MAT_TOP = [
  [30, 92, 164], [38, 114, 182], [56, 146, 198], [92, 186, 210],
  [50, 54, 62], [226, 232, 238],
  [164, 170, 178], [62, 138, 54], [102, 178, 70],
  [176, 86, 62], [198, 186, 160], [140, 148, 158],
  [84, 96, 112], [80, 134, 182], [116, 168, 192],
  [204, 212, 222], [238, 190, 52],
  [248, 220, 132], [238, 58, 52],
]

export const CITY_MAT_SIDE = [
  [30, 92, 164], [38, 114, 182], [56, 146, 198], [92, 186, 210],
  [38, 42, 50], [154, 160, 170],
  [116, 122, 132], [38, 90, 38], [56, 116, 46],
  [128, 56, 42], [148, 138, 118], [98, 106, 116],
  [56, 66, 82], [52, 98, 146], [74, 122, 148],
  [142, 150, 164], [172, 132, 34],
  [222, 184, 88], [168, 38, 38],
]

export interface CityBuildInput {
  N: number
  NSHIFT: number
  NM: number
  E: Float32Array
  heightMap: Uint8Array
  matMap: Uint8Array
  seed: number
  hash8: (o: number) => number
  mulberry32: (seed: number) => () => number
  clamp: (v: number, a: number, b: number) => number
}

export interface CityWorldResult {
  spawnX: number
  spawnY: number
  parks: Array<{ x: number; y: number }>
  tallRoofs: Array<{ x: number; y: number; z: number }>
}

export function generateCityWorld(input: CityBuildInput): CityWorldResult {
  const { N, NSHIFT, NM, E, heightMap, matMap, seed, hash8, mulberry32, clamp } = input
  const rnd = mulberry32((seed | 0) * 104729 + 317)
  const parks: Array<{ x: number; y: number }> = []
  const tallRoofs: Array<{ x: number; y: number; z: number }> = []

  // 1. Sculpt tileable harbor bay + winding city river using smooth periodic wave + E
  const isWater = new Uint8Array(N * N)
  const twoPiOverN = (Math.PI * 2) / N

  for (let y = 0; y < N; y++) {
    const row = y << NSHIFT
    const wy = y * twoPiOverN
    for (let x = 0; x < N; x++) {
      const o = row | x
      const e = E[o]
      const hs = hash8(o)
      const river = Math.abs(Math.sin(x * twoPiOverN + wy * 0.5 + e * 2.5))
      const bayDepth = 0.21 - e
      const riverDepth = (0.072 - river) * 1.4
      const waterDepth = Math.max(bayDepth, e < 0.62 ? riverDepth : -1)
      if (waterDepth > 0) {
        isWater[o] = 1
        const dd = waterDepth + (hs - 128) * 0.00004
        matMap[o] = dd > 0.065 ? 0 : dd > 0.028 ? 1 : dd > 0.009 ? 2 : 3
        heightMap[o] = 0
      } else {
        heightMap[o] = 2
        matMap[o] = 6 // concrete city base / waterfront seawall
      }
    }
  }

  const stampRect = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    h: number,
    mat: number,
    cornerMat?: number
  ) => {
    for (let y = y0; y <= y1; y++) {
      const yy = y & NM
      const row = yy << NSHIFT
      const isYEdge = y === y0 || y === y1
      for (let x = x0; x <= x1; x++) {
        const xx = x & NM
        const o = row | xx
        if (isWater[o]) continue
        heightMap[o] = h
        if (cornerMat !== undefined && isYEdge && (x === x0 || x === x1)) {
          matMap[o] = cornerMat
        } else {
          matMap[o] = mat
        }
      }
    }
  }

  const stampTree = (cx: number, cy: number, radius: number, baseH: number, crownH: number) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dy)
        if (dist > radius + 0.25) continue
        const xx = (cx + dx) & NM
        const yy = (cy + dy) & NM
        const o = (yy << NSHIFT) | xx
        if (isWater[o]) continue
        const nh = baseH + Math.max(1, Math.round((1 - dist / (radius + 0.5)) * crownH))
        if (nh > heightMap[o]) {
          heightMap[o] = nh
          matMap[o] = dist < radius * 0.55 ? 8 : 7
        }
      }
    }
  }

  const stampHelipadH = (cx: number, cy: number, roofH: number) => {
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const o = (((cy + dy) & NM) << NSHIFT) | ((cx + dx) & NM)
        if (isWater[o]) continue
        heightMap[o] = roofH
        const adx = Math.abs(dx)
        const ady = Math.abs(dy)
        const isRing = adx === 5 || ady === 5
        const isH =
          (ady <= 3 && (adx === 2 || adx === 3)) ||
          (ady === 0 && adx <= 2)
        if (isH) matMap[o] = 16
        else if (isRing) matMap[o] = (adx === 5 && ady === 5) ? 18 : 15
        else matMap[o] = 11
      }
    }
  }

  const stampBuildingLot = (
    lx0: number,
    ly0: number,
    lx1: number,
    ly1: number,
    density: number,
    lotSeed: number,
    allowTall: boolean
  ) => {
    const w = lx1 - lx0 + 1
    const hgt = ly1 - ly0 + 1
    if (w < 8 || hgt < 8) return
    const bh = hash8(lotSeed & 255)
    const bh2 = hash8((lotSeed * 37 + 19) & 255)

    // Choose material archetype: glass towers in dense cores, brick/limestone in outer & mid-rise areas
    const tallMats = [12, 13, 14, 13, 14, 11, 10]
    const midMats = [9, 10, 11, 12, 13, 9, 10]
    const mat = density > 0.48
      ? tallMats[bh % tallMats.length]
      : midMats[bh % midMats.length]
    const pierMat = mat === 13 || mat === 14 ? 12 : mat === 12 ? 15 : mat

    if (allowTall && density > 0.54 && bh > 145 && w >= 18 && hgt >= 18) {
      // Modern / Art-Deco Stepped Skyscraper
      const hBase = 8 + (bh2 % 5)
      const hShaft = 24 + Math.round(density * 18) + (bh % 10)
      const hUpper = hShaft + 6 + (bh2 % 7)
      const hCrown = Math.min(60, hUpper + 4)

      stampRect(lx0, ly0, lx1, ly1, hBase, mat, pierMat)
      stampRect(lx0 + 2, ly0 + 2, lx1 - 2, ly1 - 2, hShaft, mat, pierMat)
      stampRect(lx0 + 4, ly0 + 4, lx1 - 4, ly1 - 4, hUpper, mat === 12 ? 13 : mat, 15)
      stampRect(lx0 + 6, ly0 + 6, lx1 - 6, ly1 - 6, hCrown, 15)

      const mx = (lx0 + lx1) >> 1
      const my = (ly0 + ly1) >> 1
      if (bh2 > 140) {
        // Spire + red aviation beacon
        stampRect(mx, my, mx, my, Math.min(64, hCrown + 4), 15)
        stampRect(mx, my, mx, my, Math.min(65, hCrown + 5), 18)
      } else if (w >= 22 && hgt >= 22) {
        stampHelipadH(mx, my, hCrown)
        const rOff = ((my & NM) << NSHIFT) | (mx & NM)
        if (!isWater[rOff]) tallRoofs.push({ x: mx & NM, y: my & NM, z: heightMap[rOff] })
      } else {
        const rOff = ((my & NM) << NSHIFT) | (mx & NM)
        if (!isWater[rOff]) tallRoofs.push({ x: mx & NM, y: my & NM, z: heightMap[rOff] })
      }
      return
    }

    if (allowTall && bh > 75 && w >= 12 && hgt >= 12) {
      // Mid-to-High Rise Tower with rooftop HVAC or helipad
      const baseFloor = density > 0.45 ? 16 : 9
      const heightVar = density > 0.45 ? 24 : 14
      const bH = Math.min(48, baseFloor + ((bh * heightVar) >> 8))
      const inset = bh2 & 1
      const bx0 = lx0 + inset
      const by0 = ly0 + inset
      const bx1 = lx1 - inset
      const by1 = ly1 - inset
      stampRect(bx0, by0, bx1, by1, bH, mat, pierMat)

      // Parapet / bright roof edge or mechanical box
      if (bH >= 20 && (bh2 & 2)) {
        stampRect(bx0 + 2, by0 + 2, bx1 - 2, by1 - 2, bH, 15)
        stampRect(bx0 + 3, by0 + 3, bx1 - 3, by1 - 3, bH + 2, 11)
      } else if (bH >= 22 && (bh2 & 4) && bx1 - bx0 >= 14 && by1 - by0 >= 14) {
        stampHelipadH((bx0 + bx1) >> 1, (by0 + by1) >> 1, bH)
      } else if (bh2 > 190) {
        // Twin-stepped L/offset tower wing
        stampRect(bx0, by0, bx0 + ((bx1 - bx0) >> 1), by1, Math.min(50, bH + 6), mat, pierMat)
      }
      if (bH >= 18 && bx1 - bx0 >= 10 && by1 - by0 >= 10) {
        const rx = (bx0 + bx1) >> 1
        const ry = (by0 + by1) >> 1
        const rOff = ((ry & NM) << NSHIFT) | (rx & NM)
        if (!isWater[rOff]) {
          tallRoofs.push({ x: rx & NM, y: ry & NM, z: heightMap[rOff] })
        }
      }
      return
    }

    // Low-Rise Brick / Limestone Courtyard Building or Warehouse
    const lowH = 6 + (bh % 8)
    stampRect(lx0, ly0, lx1, ly1, lowH, mat)
    if (w >= 14 && hgt >= 14 && (bh2 & 3) === 0) {
      // Interior courtyard
      stampRect(lx0 + 4, ly0 + 4, lx1 - 4, ly1 - 4, 2, 8)
      stampTree((lx0 + lx1) >> 1, (ly0 + ly1) >> 1, 2, 2, 4)
    } else if (w >= 10 && hgt >= 10 && (bh2 & 3) === 1) {
      // Rooftop terrace / water tower box
      stampRect(lx0 + 2, ly0 + 2, lx0 + 4, ly0 + 4, lowH + 3, 9)
    }
  }

  // 2. Build all 32 x 32 city blocks (64x64 spacing)
  const BLOCKS = N >> 6 // 32
  for (let by = 0; by < BLOCKS; by++) {
    for (let bx = 0; bx < BLOCKS; bx++) {
      const startX = bx * 64 + ((bx & 3) === 0 ? 18 : 10)
      const startY = by * 64 + ((by & 3) === 0 ? 18 : 10)
      const endX = bx * 64 + 63
      const endY = by * 64 + 63
      const cx = (startX + endX) >> 1
      const cy = (startY + endY) >> 1

      // Check how much of the block is water
      let waterHits = 0
      for (const [tx, ty] of [
        [startX + 4, startY + 4],
        [endX - 4, startY + 4],
        [startX + 4, endY - 4],
        [endX - 4, endY - 4],
        [cx, cy],
      ]) {
        if (isWater[((ty & NM) << NSHIFT) | (tx & NM)]) waterHits++
      }
      if (waterHits >= 3) {
        // Mostly water block: leave waterfront land edges as boardwalk promenade
        continue
      }

      const density = E[(cy << NSHIFT) | cx]
      const bHash = hash8((by * 97 + bx * 193 + (seed | 0) * 31) & 255)
      const bHash2 = hash8((by * 53 + bx * 127 + (seed | 0) * 13) & 255)

      if (bHash < 36) {
        // Urban Park with lawns, cross paths, central fountain pond, and trees
        for (let y = startY; y <= endY; y++) {
          const row = y << NSHIFT
          const stripe = ((y >> 2) & 1) === 0 ? 8 : 7
          for (let x = startX; x <= endX; x++) {
            const o = row | x
            if (isWater[o]) continue
            const onPath = Math.abs(x - cx) <= 1 || Math.abs(y - cy) <= 1
            heightMap[o] = 2
            matMap[o] = onPath ? 6 : stripe
          }
        }
        // Central park pond / plaza
        for (let dy = -6; dy <= 6; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            const d = Math.hypot(dx, dy)
            if (d > 6.2) continue
            const o = (((cy + dy) & NM) << NSHIFT) | ((cx + dx) & NM)
            if (isWater[o]) continue
            if (d <= 4.3) {
              heightMap[o] = 0
              matMap[o] = d < 2.2 ? 1 : 2
            } else {
              heightMap[o] = 2
              matMap[o] = 6
            }
          }
        }
        // Clusters of park trees
        for (let t = 0; t < 10; t++) {
          const th = hash8((bHash * 17 + t * 43) & 255)
          const th2 = hash8((bHash2 * 23 + t * 61) & 255)
          const tx = startX + 4 + (th % Math.max(8, endX - startX - 8))
          const ty = startY + 4 + (th2 % Math.max(8, endY - startY - 8))
          if (Math.hypot(tx - cx, ty - cy) < 8) continue
          stampTree(tx, ty, 2 + (t & 1), 2, 4 + (t % 3))
        }
        // Record park lawn clearing offset slightly from central fountain pond so kaiju stands solidly on grass/path
        const parkSpotX = (cx + 12) & NM
        const parkSpotY = (cy + 10) & NM
        if (!isWater[(parkSpotY << NSHIFT) | parkSpotX]) {
          parks.push({ x: parkSpotX, y: parkSpotY })
        } else if (!isWater[((cy & NM) << NSHIFT) | (cx & NM)]) {
          parks.push({ x: cx & NM, y: cy & NM })
        }
        continue
      }

      if (bHash < 54) {
        // City Heliport Plaza or Athletic Sports Field
        if (bHash2 & 1) {
          // Ground Heliport Terminal
          stampRect(startX + 1, startY + 1, endX - 1, endY - 1, 2, 6)
          stampHelipadH(cx, cy, 2)
          stampBuildingLot(startX + 2, startY + 2, startX + 14, endY - 2, density, bHash * 11, false)
        } else {
          // Athletic Field
          for (let y = startY; y <= endY; y++) {
            const row = y << NSHIFT
            for (let x = startX; x <= endX; x++) {
              const o = row | x
              if (isWater[o]) continue
              heightMap[o] = 2
              const inField = x >= startX + 4 && x <= endX - 4 && y >= startY + 6 && y <= endY - 6
              const isLine = inField && (
                x === startX + 4 || x === endX - 4 || y === startY + 6 || y === endY - 6 || Math.abs(x - cx) <= 0
              )
              matMap[o] = isLine ? 5 : inField ? (((x >> 2) & 1) ? 8 : 7) : 6
            }
          }
          stampRect(startX + 2, startY + 1, endX - 2, startY + 4, 5, 10)
        }
        continue
      }

      // Downtown Landmark Supertall Tower Block (~25% of dense blocks)
      if (density > 0.56 && bHash >= 54 && bHash < 110 && waterHits === 0) {
        stampRect(startX, startY, endX, endY, 3, 6) // granite plaza
        // Corner trees on plaza
        stampTree(startX + 3, startY + 3, 2, 3, 3)
        stampTree(endX - 3, startY + 3, 2, 3, 3)
        stampTree(startX + 3, endY - 3, 2, 3, 3)
        stampTree(endX - 3, endY - 3, 2, 3, 3)
        stampBuildingLot(startX + 6, startY + 6, endX - 6, endY - 6, density + 0.14, by * 41 + bx * 73 + seed, true)
        continue
      }

      // Dense 2x2 Subdivided Lots with 2-voxel dark service alleys
      const midX = cx
      const midY = cy
      stampRect(startX, midY - 1, endX, midY + 1, 2, 4)
      stampRect(midX - 1, startY, midX + 1, endY, 2, 4)

      const lots: [number, number, number, number][] = [
        [startX + 1, startY + 1, midX - 2, midY - 2],
        [midX + 2, startY + 1, endX - 1, midY - 2],
        [startX + 1, midY + 2, midX - 2, endY - 1],
        [midX + 2, midY + 2, endX - 1, endY - 1],
      ]
      for (let q = 0; q < 4; q++) {
        const [lx0, ly0, lx1, ly1] = lots[q]
        const lotH = (by * 131 + bx * 251 + q * 59 + (seed | 0) * 19) & 0xffff
        stampBuildingLot(lx0, ly0, lx1, ly1, density, lotH, true)
      }
    }
  }

  // 3. Stamp Streets, Crosswalks, 4-Lane Boulevards & Cross-Water Suspension Bridges
  for (let y = 0; y < N; y++) {
    const row = y << NSHIFT
    const by = y & 255
    const sy = y & 63
    const onBlvdH = by < 18
    const onStreetH = sy < 10

    for (let x = 0; x < N; x++) {
      const bx = x & 255
      const sx = x & 63
      const onBlvdV = bx < 18
      const onStreetV = sx < 10

      if (!onBlvdH && !onBlvdV && !onStreetH && !onStreetV) continue

      const o = row | x
      const water = isWater[o] === 1

      // Bridge over water ONLY on major 256-boulevards
      if (water) {
        if (!onBlvdH && !onBlvdV) continue
        // Bridge deck (h = 6), parapet edges (h = 7), suspension pylons every 64 px
        const edgeH = onBlvdH && (by <= 1 || by >= 16)
        const edgeV = onBlvdV && (bx <= 1 || bx >= 16)
        if ((edgeH && !onBlvdV) || (edgeV && !onBlvdH) || (edgeH && edgeV)) {
          const spanPos = onBlvdV && !onBlvdH ? (y & 63) : (x & 63)
          if (spanPos >= 29 && spanPos <= 32) {
            heightMap[o] = 20
            matMap[o] = spanPos === 30 || spanPos === 31 ? 18 : 9
          } else {
            heightMap[o] = 7
            matMap[o] = 15
          }
        } else {
          heightMap[o] = 6
          const isCenterH = onBlvdH && (by === 8 || by === 9) && !onBlvdV
          const isCenterV = onBlvdV && (bx === 8 || bx === 9) && !onBlvdH
          const isLaneH = onBlvdH && (by === 5 || by === 12) && !onBlvdV && ((x & 7) < 4)
          const isLaneV = onBlvdV && (bx === 5 || bx === 12) && !onBlvdH && ((y & 7) < 4)
          matMap[o] = (isCenterH || isCenterV) ? 16 : (isLaneH || isLaneV) ? 5 : 4
        }
        continue
      }

      // Land roads: Major 256-Boulevards take precedence over 64-Streets
      if (onBlvdH || onBlvdV) {
        const inInter = (onBlvdH || onStreetH) && (onBlvdV || onStreetV)
        const swH = onBlvdH && (by <= 1 || by >= 16) && !onBlvdV && !onStreetV
        const swV = onBlvdV && (bx <= 1 || bx >= 16) && !onBlvdH && !onStreetH
        if (swH || swV) {
          heightMap[o] = 2
          matMap[o] = 6
          // Boulevard sidewalk trees every 32 units
          if (!inInter && ((swH && (x & 31) === 16) || (swV && (y & 31) === 16))) {
            heightMap[o] = 5
            matMap[o] = 8
          }
        } else {
          heightMap[o] = 1
          if (inInter) {
            matMap[o] = 4
          } else {
            const cwH = onBlvdH && (sx === 10 || sx === 11 || sx === 62 || sx === 63) && ((y & 1) === 0)
            const cwV = onBlvdV && (sy === 10 || sy === 11 || sy === 62 || sy === 63) && ((x & 1) === 0)
            const medH = onBlvdH && (by === 8 || by === 9)
            const medV = onBlvdV && (bx === 8 || bx === 9)
            const laneH = onBlvdH && (by === 5 || by === 12) && ((x & 7) < 4)
            const laneV = onBlvdV && (bx === 5 || bx === 12) && ((y & 7) < 4)
            matMap[o] = (cwH || cwV) ? 5 : (medH || medV) ? 16 : (laneH || laneV) ? 5 : 4
          }
        }
      } else {
        // 64-Grid Standard City Streets
        const inInter = onStreetH && onStreetV
        const swH = onStreetH && (sy === 0 || sy === 9) && !onStreetV
        const swV = onStreetV && (sx === 0 || sx === 9) && !onStreetH
        if (swH || swV) {
          heightMap[o] = 2
          matMap[o] = 6
        } else {
          heightMap[o] = 1
          if (inInter) {
            matMap[o] = 4
          } else {
            const cwH = onStreetH && (sx === 10 || sx === 11 || sx === 62 || sx === 63) && ((y & 1) === 0)
            const cwV = onStreetV && (sy === 10 || sy === 11 || sy === 62 || sy === 63) && ((x & 1) === 0)
            const dashH = onStreetH && sy === 4 && ((x & 7) < 3)
            const dashV = onStreetV && sx === 4 && ((y & 7) < 3)
            matMap[o] = (cwH || cwV || dashH || dashV) ? 5 : 4
          }
        }
      }
    }
  }

  // 4. Pick an open harbor / boulevard spawn looking over dense downtown towers
  let spawnX = N / 2
  let spawnY = N / 2
  let bestScore = -1e9
  for (let tries = 0; tries < 420; tries++) {
    const tx = (rnd() * N) | 0
    const ty = (rnd() * N) | 0
    const h0 = heightMap[(ty << NSHIFT) | tx]
    if (h0 > 3) continue
    let tallNear = 0
    let lowNear = 0
    for (let a = 0; a < 8; a++) {
      const ang = a * (Math.PI / 4)
      const hx = heightMap[(((ty + Math.round(Math.sin(ang) * 140)) & NM) << NSHIFT) | ((tx + Math.round(Math.cos(ang) * 140)) & NM)]
      if (hx >= 22) tallNear++
      const cx2 = heightMap[(((ty + Math.round(Math.sin(ang) * 24)) & NM) << NSHIFT) | ((tx + Math.round(Math.cos(ang) * 24)) & NM)]
      if (cx2 <= 6) lowNear++
    }
    const score = tallNear * 4 + lowNear * 2 - h0 * 3
    if (score > bestScore) {
      bestScore = score
      spawnX = tx
      spawnY = ty
    }
  }

  return { spawnX: clamp(spawnX, 0, NM), spawnY: clamp(spawnY, 0, NM), parks, tallRoofs }
}
