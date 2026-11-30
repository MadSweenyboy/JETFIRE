# Phase 0 Audit — Simulation Extraction & Multiplayer Architecture

**Baseline Verification**:
- `node -v`: `v22.23.5` (native TypeScript type stripping supported for `node server.ts`).
- `npm run lint` (`tsc --noEmit`): passed cleanly with exit code `0`.

---

## 1. Closure-Variable Inventory (`src/lib/eject/scene.ts`)

| Variable | Role / Structure | Category |
|---|---|---|
| `p` | Current runtime parameters (`DEFAULT_PARAMS` clone) | world / config |
| `heightMap`, `matMap`, `spawnX`, `spawnY` | 2048×2048 terrain elevation & material maps + initial spawn | world (deterministic from `seed`, `land`) |
| `cloudN`, `cloudBase`, `cutIdx`, `cutAt`, `cutHead`, `cutTail` | Cloud layer bitfield + transient jet-cut healing ring | world / cosmetic |
| `time`, `introT`, `worldDirty`, `reseat` | Simulation clock & deferred terrain rebuild timers | world / own-state |
| `jets[0]`, `speedNow`, `energy`, `climbNow`, `climbCmd`, `climbV`, `climbTilt`, `riseNow`, `flipping`, `flipDir`, `floorS`, `diveHold`, `boost`, `boostKey`, `padThrust`, `holding`, `holdT`, `keyTurn`, `keyClimb`, `keyMode`, `pointerX/Y/On/Idle` | Primary player jet kinematics, flight envelope, boost/energy, steering state | **own-state** (per player) |
| `muzzleL`, `muzzleR`, `firing`, `roundsLeft`, `gunLoad`, `gunDue`, `gunSide`, `missilesLeft`, `missileLoad`, `missileWait`, `missileSide`, `flareSets`, `flareLoad`, `flareDue`, `flareGap`, `flareWave`, `flareSide`, `lockOn`, `lockP2`, `lockT`, `counterT`, `counterFoe`, `volley`, `volleyDue`, `volleyAt`, `evades`, `counters`, `decoys`, `threatT`, `threatFrom` | Per-player weapons, ammo/reload, missile lock, flare dispenser, parry/counter state | **own-state** (per player) |
| `hull`, `hullT`, `truce`, `safeT`, `speedEase`, `kills`, `deaths`, `streak`, `mpP1Alive`, `mpP1RespawnT`, `ej`, `ejT`, `ejAt`, `ejHead`, `ejSpeed`, `meetT`, `hangZ`, `riseV`, `kick`, `pilot`, `ghost`, `seat`, `chute`, `boom`, `wreck`, `wreckVz`, `burning` | Per-player hull/regeneration, spawn truce, kills/deaths, ejection/wreckage | **own-state** (`ej`/`chute` solo only; respawn/wreck in MP) |
| `p2` | Local 2-player mirror struct (identical per-player fields + `viewTarget` for split-screen) | **own-state** (player 2 in `localMp`) |
| `foes`, `foeMissileWait` | AI enemy jets (4 persistent bots in MP) & shared missile cooldown | **world** |
| `shots`, `shotHead`, `missiles`, `inbound`, `samInbound`, `samSites`, `samFireTimer` | Active projectiles, player/AI/SAM missiles, SAM launcher coords | **world** |
| `flares`, `p2.flares`, `enemyFlares` | Active IR decoy flare objects | **world** |
| `blasts`, `blastHead` | Short-lived explosion visuals/events | **world** (events) / **cosmetic** |
| `smoke`, `smokeHead`, `smokeClock`, `debris`, `debrisHead`, `cases`, `caseHead`, `wake`, `wakeHead`, `wakeDue`, `sprayDue`, `spray`, `hurtDue`, `mist`, `inCloud`, `headX/Y/VX/VY` | Particle pools, spent casings, water spray/wake, cockpit mist, pilot head spring | **cosmetic** |
| `cam`, `follow`, `vC`, `vK`, `wChase`, `wCock`, `viewTarget`, `chaseYaw`, `yawDiff`, `camSpin`, `camFix`, `camFloor`, `vQ`, `vTan`, `vS`, `vCx`, `vCy`, `vRoll`, `vYaw`, `shake`, `flash`, `fb`, `fullFb`, `vpFb`, `sheet`, `cockpit`, `heard` | Camera rig, software 2.5D framebuffer buffers, post-FX, queued client sounds | **cosmetic** / client-local |
| `eagleShield`, `af1Jet`, `starWars`, `roosterJet`, `starscreamTriggeredStreak`, `batwing`, `xjet`, `drill`, `slowT`, `slowAmt`, `did` | Solo campaign & special mission modes / tutorial | **solo-only** (stripped from MP sim) |
| `onlineMode`, `guestRollQueued`, `netHeard` | Legacy WebRTC host/guest bridge | **removed** |

---

## 2. Legacy WebRTC Removal vs Explicit KEEP Items

- **To Remove (during Section 3 integration)**:
  - `scene.ts`: `onlineMode` (`'host' | 'guest' | 'none'`), `guestRollQueued`, `netHeard`, `getGuestInput`, `takeGuestRoll`, `stepGuest`, `exportNetState`, `applyNetState`, `exportOnlineConfig`, `applyOnlineConfig`, `takeNetSounds`, `pushNetSounds`, `'host' | 'guest'` branches inside `sound()`, `audioP2`, `view`, `step()`.
  - `src/lib/onlineRtc.ts`: delete entire file.
  - `server.ts`: remove `type === 'signal'` relay and legacy `RoomEntry` (`host`/`guest` 2-slot relay).
  - `FighterJetEject.tsx`: remove `OnlineRtcClient`, `RTCPeerConnection`, STUN references, host/guest WebRTC callbacks.
- **Explicit KEEP Items**:
  - `p2.viewTarget` (required for local 2P split-screen camera independence).
  - `muzzleL`, `muzzleR`, `p2.muzzleL`, `p2.muzzleR` (gun muzzle flash indicators).
  - `localMp`, `isSplit()`, `withP2View(...)` and full local 2-player split-screen mode.
  - All solo / campaign features (`solo`, `eagleShield`, `starWars`, `batwing`, `xjet`, `rooster`, `starscream`, `drill`, SAMs, audio/music, secret input codes).

---

## 3. Mission Flags Stripped from Dedicated Server Sim (`shared/sim.ts`)

Server-authoritative multiplayer rooms simulate pure jet-to-jet combat with 4 AI bots and optional terrain/SAM/weather settings, stripping all single-player campaign overrides:
- `starWars` (Tatooine terrain, X-Wing / TIE fighters, Star Destroyer sky)
- `eagleShield` (`af1Jet`, `af1Alive`, `af1Hp`, escort timer)
- `rooster` (`roosterJet`, `roosterAlive`, `ROOSTER_TIERS`)
- `starscream` (`isStarscream`, `STARSCREAM_TIERS`, taunt audio)
- `batwing` & `xjet` 30-hull / 3× weapon damage buffs (standard `HULL = 6`, `1×` cannon, standard missile damage)
- `drill` (training mode overrides)
- `wingmen` (AI wingmen formation)
- `slowT` / `slowAmt` (slow-motion time dilation — already disabled when `isMp()`)

---

## 4. P1 vs P2 Flight Physics Differences (`scene.ts`)

1. **Boost Multiplier Clamp**: P1 uses `clamp(p.boost, 1, 5)` (line 6803), whereas P2 uses `clamp(p.boost, 1, 4)` (line 6445).
2. **Unflown Altitude Hold**: P1 uses `clamp((p.altitude - lead.z) * 0.02, -0.38, 0.38)` (line 6917), whereas P2 uses `clamp((p.altitude - j.z) * 0.012, -0.3, 0.35)` (line 6484).
3. **Cruise Bob Phase**: P1 uses `Math.cos(time * 0.9) * 1.35 * dt` (line 6962), whereas P2 shifts phase by `+ 1.4` rad (line 6520).
4. **Idle / Autopilot Yaw**: Unflown P1 (`!keyMode && !steering`) executes sinusoidal yaw wander + `autoStunt` rolls (lines 6884–6893); P2 sets `want = 0`.
5. **Rescue Surge / Pointer Boost**: P1 includes pointer hold-boost and ejection pickup `kick` surge; P2 uses key/gamepad/remote inputs only.

**Resolution**: `shared/sim.ts` `stepOwn` matches **P1 physics** (`clamp(p.boost, 1, 5)`, `0.02 / ±0.38` alt hold, `Math.cos(time * 0.9)` bob) with neutral `want = 0` when `flown` is false so every pilot has identical flight feel without random autopilot steering taking control.

---

## 5. `buildWorld()` Benchmark & Terrain Cache Plan

- **Benchmark (5 iterations changing `seed`, `land: 0.33`)**: `[447.15, 460.87, 406.41, 453.23, 372.29] ms` — **avg `427.99 ms`, max `460.87 ms`**.
- **Conclusion**: A single synchronous `buildWorld()` call blocks the main thread for ~13 ticks at `30 Hz` (`33.33 ms`).
- **Strategy**: Extract terrain generation into pure deterministic `buildTerrain(seed, land)` in `shared/terrain.ts` backed by an **LRU cache (max 8 entries)** keyed by `${seed | 0}:${Math.round(clamp(land, 0.02, 0.9) * 10000)}`. Pre-warm the default `(seed=7, land=0.33)` terrain once synchronously during server startup before accepting WebSocket connections or starting the tick loop.

---

## 6. `MAX_MISSILES` Derivation & Golden Traces

- **In `scene.ts`**: Player missile pool `MISSILE_N = 6`, AI foe `inbound` pool = `4`, `samInbound` = `8` (SAMs disabled/optional in PvP).
- **In `shared/constants.ts`**: **`MAX_MISSILES = 16`**. Supports up to 8 concurrent humans + 4 bots firing missiles simultaneously without blowing the worst-case snapshot byte budget (`< 1200 B` for 8 players + 4 bots + up to 16 missiles). If all 16 slots are occupied, the oldest active missile slot is recycled (matching `scene.ts` pool behavior).
- **Golden Traces** (`tools/traces/*.json`, captured from unmodified `scene.ts` at `SUBSTEPS = 2`, `1/60 s` substep = `1/30 s` tick):
  - `straight.json` (300 ticks, flown straight level)
  - `boost-climb-dive.json` (300 ticks, boost climb, unboosted dive, banked turns)
  - `turn-roll.json` (300 ticks, hard yaw + barrel rolls)
  - `loops.json` (300 ticks, back loop, forward loop, thrusting loop-over-top)
  - `p1-vs-p2.json` (300 ticks, side-by-side comparison of P1 vs P2 physics)
  - `weapons.json` (180 ticks, cannon bursts, missile lock/fire, flare salvo)
  - `bots-terrain.json` (seeds `7, 13, 42` terrain height probes + 180 ticks of 4 bots)
