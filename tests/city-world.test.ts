import { describe, expect, it } from 'vitest';
import { resolveSoloWorldFromSwitches } from '../src/components/SoloLaunchConsole.tsx';
import { generateCityWorld } from '../src/lib/city-world.ts';
import { createScene, DEFAULT_PARAMS } from '../src/lib/eject/scene.ts';

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash8(o: number): number {
  let x = (o ^ (o >>> 13)) * 0x45d9f3b;
  x = x ^ (x >>> 16);
  return x & 255;
}

describe('Cityscape solo world & launch console switch selector', () => {
  it('maps all 4 switch combinations with LOCK/LOCK -> default and LOCK/RELEASE -> city', () => {
    expect(resolveSoloWorldFromSwitches(false, false)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 01',
      leftState: 'LOCK',
      rightState: 'LOCK',
    });
    expect(resolveSoloWorldFromSwitches(false, true)).toMatchObject({
      world: 'city',
      sectorCode: 'WORLD 02',
      leftState: 'LOCK',
      rightState: 'RELEASE',
    });
    expect(resolveSoloWorldFromSwitches(true, false)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 03',
      leftState: 'RELEASE',
      rightState: 'LOCK',
    });
    expect(resolveSoloWorldFromSwitches(true, true)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 04',
      leftState: 'RELEASE',
      rightState: 'RELEASE',
    });
  });

  it('generates tileable streets, bridges, parks, mid-rises, and skyscrapers within height bounds', () => {
    const N = 2048;
    const NSHIFT = 11;
    const NM = N - 1;
    const E = new Float32Array(N * N);
    const heightMap = new Uint8Array(N * N);
    const matMap = new Uint8Array(N * N);

    // Smooth periodic synthetic elevation field for harbor/river carving
    const twoPi = (Math.PI * 2) / N;
    for (let y = 0; y < N; y++) {
      const sy = Math.sin(y * twoPi);
      const row = y << NSHIFT;
      for (let x = 0; x < N; x++) {
        E[row | x] = 0.45 + 0.35 * Math.sin(x * twoPi) * sy;
      }
    }

    const { spawnX, spawnY } = generateCityWorld({
      N,
      NSHIFT,
      NM,
      E,
      heightMap,
      matMap,
      seed: 42,
      hash8,
      mulberry32,
      clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    });

    expect(spawnX).toBeGreaterThanOrEqual(0);
    expect(spawnX).toBeLessThan(N);
    expect(spawnY).toBeGreaterThanOrEqual(0);
    expect(spawnY).toBeLessThan(N);

    let water = 0;
    let street = 0;
    let parks = 0;
    let midRises = 0;
    let skyscrapers = 0;
    let beacons = 0;
    let maxH = 0;

    for (let i = 0; i < heightMap.length; i++) {
      const h = heightMap[i];
      const m = matMap[i];
      if (h > maxH) maxH = h;
      if (h === 0) water++;
      else if (h <= 3 && (m === 4 || m === 5 || m === 6)) street++;
      if (m === 7 || m === 8) parks++;
      if (h >= 6 && h <= 23) midRises++;
      if (h >= 24) skyscrapers++;
      if (m === 18) beacons++;
    }

    expect(water).toBeGreaterThan(10000);
    expect(street).toBeGreaterThan(50000);
    expect(parks).toBeGreaterThan(1000);
    expect(midRises).toBeGreaterThan(10000);
    expect(skyscrapers).toBeGreaterThan(10000);
    expect(beacons).toBeGreaterThan(10);
    expect(maxH).toBeLessThanOrEqual(65);
  });

  it('steps and renders city world across times of day, camera views, and mode transitions', () => {
    const s = createScene({ ...DEFAULT_PARAMS });
    s.resize(240, 135);
    s.setSoloWorld('city');
    expect(s.soloWorld).toBe('city');

    for (const time of ['day', 'sunset', 'night'] as const) {
      s.setParams({ ...DEFAULT_PARAMS, time });
      for (let v = 0; v < 3; v++) {
        if (v > 0) s.toggleView();
        for (let i = 0; i < 20; i++) s.step(1 / 60);
        const px = s.render();
        expect(px.length).toBe(240 * 135 * 4);
        let nonZero = 0;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] || px[i + 1] || px[i + 2]) nonZero++;
        }
        expect(nonZero).toBeGreaterThan(1000);
      }
    }

    s.setSoloPreLaunch(true);
    s.step(1 / 60);
    expect(s.render().length).toBe(240 * 135 * 4);
    s.setSoloPreLaunch(false);

    s.drill('calm');
    s.step(1 / 60);
    s.render();
    s.drill('');
    s.step(1 / 60);
    s.render();

    s.setSoloWorld('default');
    expect(s.soloWorld).toBe('default');
    s.step(1 / 60);
    expect(s.render().length).toBe(240 * 135 * 4);
  });
});
