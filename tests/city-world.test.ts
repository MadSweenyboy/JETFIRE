import { describe, expect, it } from 'vitest';
import { resolveSoloWorldFromSwitches } from '../src/components/SoloLaunchConsole.tsx';
import { generateCityWorld } from '../src/lib/city-world.ts';
import { createScene, DEFAULT_PARAMS } from '../src/lib/eject/scene.ts';
import { INITIAL_SETTINGS, SETTINGS_SECTIONS } from '../src/settings/schema.ts';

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
  it('maps all 4 switch combinations with LOCK/LOCK -> ISLANDS (default) and RELEASE/RELEASE -> city', () => {
    expect(resolveSoloWorldFromSwitches(false, false)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 01',
      label: 'ISLANDS',
      leftState: 'LOCK',
      rightState: 'LOCK',
    });
    expect(resolveSoloWorldFromSwitches(false, true)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 02',
      label: 'ISLANDS // STANDBY',
      leftState: 'LOCK',
      rightState: 'RELEASE',
    });
    expect(resolveSoloWorldFromSwitches(true, false)).toMatchObject({
      world: 'default',
      sectorCode: 'WORLD 03',
      label: 'ISLANDS // STANDBY',
      leftState: 'RELEASE',
      rightState: 'LOCK',
    });
    expect(resolveSoloWorldFromSwitches(true, true)).toMatchObject({
      world: 'city',
      sectorCode: 'WORLD 04',
      label: 'CITY // NEW YORK',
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

    const { spawnX, spawnY, parks, tallRoofs } = generateCityWorld({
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
    expect(parks.length).toBeGreaterThan(0);
    expect(tallRoofs.length).toBeGreaterThan(0);
    expect(tallRoofs.every((r) => r.z >= 18)).toBe(true);

    let water = 0;
    let street = 0;
    let parkTiles = 0;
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
      if (m === 7 || m === 8) parkTiles++;
      if (h >= 6 && h <= 23) midRises++;
      if (h >= 24) skyscrapers++;
      if (m === 18) beacons++;
    }

    expect(water).toBeGreaterThan(10000);
    expect(street).toBeGreaterThan(50000);
    expect(parkTiles).toBeGreaterThan(1000);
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

  it('supports high cloudHeight and all 4 weather modes without buffer errors', () => {
    const s = createScene({ ...DEFAULT_PARAMS });
    s.resize(240, 135);
    s.setSoloWorld('city');

    const stormLevels: Record<string, number> = {};
    for (const weather of ['calm', 'rainy', 'thunderstorm', 'tornado'] as const) {
      s.setParams({ ...DEFAULT_PARAMS, cloudHeight: 200, weather, clouds: 0.65 });
      for (let i = 0; i < 45; i++) s.step(1 / 30);
      const px = s.render();
      expect(px.length).toBe(240 * 135 * 4);
      stormLevels[weather] = s.audio.storm;
    }

    expect(stormLevels.calm).toBe(0);
    expect(stormLevels.rainy).toBeGreaterThan(0.3);
    expect(stormLevels.thunderstorm).toBeGreaterThan(stormLevels.rainy);
    expect(stormLevels.tornado).toBeGreaterThanOrEqual(stormLevels.thunderstorm);
  });

  it('occludes tornado cyclone behind closer player jet z-buffer pixels', async () => {
    const { createWeatherFX } = await import('../src/lib/weather-fx.ts');
    const fx = createWeatherFX();
    const W = 64;
    const H = 64;
    const fb = new Uint32Array(W * H);
    const zbuf = new Float32Array(W * H).fill(1e9);

    fx.step(0.05, 'tornado', {
      followX: 0,
      followY: 0,
      cAlt: 130,
      time: 1,
      N: 2048,
      cityOn: false,
      groundAt: () => 4,
      matAt: () => 5,
    });

    const tx = fx.tornado.x;
    const ty = fx.tornado.y;
    const playerCol = 0xffff00ff >>> 0;
    // Mark center pixel strip as an aircraft sitting much closer (depth 20) than tornado (~90+)
    for (let y = 26; y <= 38; y++) {
      for (let x = 26; x <= 38; x++) {
        fb[y * W + x] = playerCol;
        zbuf[y * W + x] = 20;
      }
    }

    let prX = 32;
    let prY = 32;
    let prM = 1;
    let prV = 100;
    const pack = (r: number, g: number, b: number) =>
      ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;

    fx.draw({
      W,
      H,
      N: 2048,
      NM: 2047,
      fb,
      zbuf,
      camX: 0,
      camY: 0,
      camZ: 64,
      followX: 0,
      followY: 0,
      cAlt: 130,
      weather: 'tornado',
      cityOn: false,
      time: 1,
      vK: 0,
      groundAt: () => 4,
      matAt: () => 5,
      project: (x, y, z) => {
        prX = 32 + (x - tx) * 0.6;
        prY = 32 - (z - 40) * 0.25;
        prM = 0.8;
        prV = 120 + (y - ty) * 0.2;
        return true;
      },
      getPrX: () => prX,
      getPrY: () => prY,
      getPrM: () => prM,
      getPrV: () => prV,
      pack,
      blend: (_bg, fg) => fg,
      thread: () => {},
    });

    // Closer aircraft pixels (depth 20 < tornado depth ~120) must remain intact
    for (let y = 26; y <= 38; y++) {
      for (let x = 26; x <= 38; x++) {
        expect(fb[y * W + x]).toBe(playerCol);
      }
    }
    // Surrounding background pixels (depth 1e9) should receive tornado pixels
    let drawn = 0;
    for (let i = 0; i < fb.length; i++) {
      if (fb[i] !== 0 && fb[i] !== playerCol) drawn++;
    }
    expect(drawn).toBeGreaterThan(20);
  });

  it('spawns Godzilla and King Kong in city world and updates their state and SFX cleanly', () => {
    expect(DEFAULT_PARAMS.cloudHeight).toBe(130);
    expect(DEFAULT_PARAMS.godzillaSize).toBe(1.4);
    expect(DEFAULT_PARAMS.godzillaHealth).toBe(1000);
    expect(DEFAULT_PARAMS.godzillaBreathDamage).toBe(5);
    expect(INITIAL_SETTINGS.cloudHeight).toBe(130);
    expect(INITIAL_SETTINGS.weatherCycle).toBe(1.8);
    expect(
      SETTINGS_SECTIONS.find((sec) => sec.title === 'World')?.controls.some((c) => c.prop === 'weatherCycle')
    ).toBe(true);
    expect(INITIAL_SETTINGS.godzillaSize).toBe(1.4);
    expect(INITIAL_SETTINGS.godzillaHealth).toBe(1000);
    expect(INITIAL_SETTINGS.godzillaBreathDamage).toBe(5);

    const s = createScene({ ...DEFAULT_PARAMS });
    s.resize(240, 135);
    expect(s.godzillaState.active).toBe(false);
    expect(s.kingKongState.active).toBe(false);

    s.setSoloWorld('city');
    expect(s.godzillaState.active).toBe(true);
    expect(s.godzillaState.hp).toBe(1000);
    expect(s.godzillaState.hpMax).toBe(1000);
    expect(s.kingKongState.active).toBe(true);
    expect(s.kingKongState.hp).toBe(200);
    expect(s.kingKongState.hpMax).toBe(200);

    s.setParams({ ...DEFAULT_PARAMS, godzillaSize: 4, godzillaBreathDamage: 5, godzillaHealth: 1500 });
    expect(s.godzillaState.hpMax).toBe(1500);
    expect(s.godzillaState.hp).toBe(1500);

    let sawScream = false;
    let sawBreathSound = false;
    let sawBeamState = false;
    for (let i = 0; i < 650; i++) {
      s.step(1 / 30);
      if ((i & 7) === 0) s.render();
      if (s.godzillaState.beamActive) sawBeamState = true;
      for (const snd of s.takeSounds()) {
        if (snd.name === 'godzillaScream') sawScream = true;
        if (snd.name === 'atomicBreath') sawBreathSound = true;
      }
    }
    expect(sawScream || sawBreathSound || sawBeamState).toBe(true);

    s.setSoloWorld('default');
    expect(s.godzillaState.active).toBe(false);
    expect(s.kingKongState.active).toBe(false);
  });

  it('keeps City Day glow within normal daylight brightness and supports jet Transform cycling', () => {
    const defScene = createScene({ ...DEFAULT_PARAMS, timeOfDay: 'day', timeCycle: 0 });
    defScene.resize(240, 135);
    for (let i = 0; i < 12; i++) defScene.step(1 / 60);
    const defPx = defScene.render();

    const cityScene = createScene({ ...DEFAULT_PARAMS, timeOfDay: 'day', timeCycle: 0 });
    cityScene.resize(240, 135);
    cityScene.setSoloWorld('city');
    for (let i = 0; i < 12; i++) cityScene.step(1 / 60);
    const cityPx = cityScene.render();

    const avgLuma = (buf: Uint8ClampedArray) => {
      let sum = 0;
      const count = buf.length / 4;
      for (let i = 0; i < buf.length; i += 4) {
        sum += (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
      }
      return sum / Math.max(1, count);
    };
    const defLuma = avgLuma(defPx);
    const cityLuma = avgLuma(cityPx);
    // City Day brightness should remain close to Default Day without blown-out white bloom
    expect(Math.abs(cityLuma - defLuma)).toBeLessThan(65);

    // Transform cycles jet models cleanly, explodes current jet, and replaces it in flight
    cityScene.takeSounds();
    const initialModel = cityScene.playerModel;
    const next1 = cityScene.transformPlayerModel();
    expect(next1).not.toBeNull();
    expect(next1).not.toBe(initialModel);
    expect(cityScene.playerModel).toBe(next1);
    const sounds = cityScene.takeSounds();
    expect(sounds.some((snd) => snd.name === 'kill' || snd.name === 'explosion')).toBe(true);
    const next2 = cityScene.transformPlayerModel();
    expect(next2).not.toBeNull();
    expect(next2).not.toBe(next1);
    cityScene.step(1 / 60);
    expect(cityScene.render().length).toBe(240 * 135 * 4);
  });
});
