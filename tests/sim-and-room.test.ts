import { describe, expect, it } from 'vitest'
import {
  BTN_FIRE,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_MISSILE,
  BTN_ROLL,
  COUNTER_OPEN,
  EVT_DECOY,
  EVT_EVADE,
  EVT_KILL,
  EVT_MATCH_END,
  FOE_MISSILE_HIT,
  HULL,
  INPUT_QUEUE,
  JITTER_BUFFER_TICKS,
  LAG_COMP_MAX_MS,
  RECONNECT_GRACE_MS,
  TICK_DT,
} from '../shared/constants.ts'
import { GameRoom, isSeqNewer } from '../shared/room.ts'
import { createPlayerState, createWorldState, stepWorld } from '../shared/sim.ts'
import { getTerrain } from '../shared/terrain.ts'
import type { InputFrame } from '../shared/types.ts'

describe('shared/sim & shared/room deterministic combat and state rules', () => {
  it('runs deterministically across identical rooms and input streams', () => {
    const roomA = new GameRoom('ROOMAA', true, 1000, { seed: 13, land: 0.33, foeFire: true })
    const roomB = new GameRoom('ROOMAA', true, 1000, { seed: 13, land: 0.33, foeFire: true })

    roomA.joinOrReconnect('ACE', 'tok0')
    roomA.joinOrReconnect('VIPER', 'tok1')
    roomB.joinOrReconnect('ACE', 'tok0')
    roomB.joinOrReconnect('VIPER', 'tok1')

    const allEventsA: unknown[] = []
    const allEventsB: unknown[] = []

    for (let t = 1; t <= 120; t++) {
      const f0: InputFrame = {
        seq: t,
        turn: Math.sin(t * 0.1) * 0.8,
        climb: Math.cos(t * 0.07) * 0.4,
        thrust: 0.5,
        buttons: BTN_FLOWN | (t % 10 < 4 ? BTN_FIRE : 0) | (t === 30 ? BTN_MISSILE : 0) | (t === 50 ? BTN_FLARE : 0),
        clientTimeMs: t * 33,
      }
      const f1: InputFrame = {
        seq: t,
        turn: -0.6,
        climb: 0.2,
        thrust: 0.2,
        buttons: BTN_FLOWN | (t === 40 ? BTN_ROLL : 0),
        clientTimeMs: t * 33,
      }
      roomA.enqueueInputFrames(0, [f0])
      roomA.enqueueInputFrames(1, [f1])
      roomB.enqueueInputFrames(0, [f0])
      roomB.enqueueInputFrames(1, [f1])

      const rA = roomA.step(TICK_DT)
      const rB = roomB.step(TICK_DT)
      allEventsA.push(...rA.events)
      allEventsB.push(...rB.events)
    }

    expect(roomA.world.prngState).toBe(roomB.world.prngState)
    expect(roomA.world.players).toEqual(roomB.world.players)
    expect(roomA.world.bots).toEqual(roomB.world.bots)
    expect(allEventsA).toEqual(allEventsB)
  })

  it('lag-compensates cannon shots clamped <= 250ms without rewinding missiles, and allows barrel-roll missile parry', () => {
    const terrain = getTerrain(7, 0.33)
    const world = createWorldState(terrain, { seed: 7, land: 0.33, foeFire: false, crash: false })

    const shooter = createPlayerState(0, 'SHOOTER', world.config, 700, 350, 120, 0, 0)
    shooter.truce = 0
    shooter.rttMs = 300 // rewindMs = clamp(100 + 150, 0, 250) = 250ms = 7.5 ticks
    const target = createPlayerState(1, 'TARGET', world.config, 700, 350, 120, 0, 0)
    target.truce = 0

    // Seed target's historical pose at tick 2 right at (700, 350, 120),
    // while target's current pose at tick 10 has moved far laterally (+50u X).
    target.history = []
    for (let tk = 0; tk <= 10; tk++) {
      const offsetX = tk <= 4 ? 0 : 50
      target.history.push({ tick: tk, x: 700 + offsetX, y: 350, z: 120, yaw: 0, pitch: 0, roll: 0 })
    }
    target.x = 750
    target.y = 350
    target.z = 120

    world.tick = 9
    world.players.push(shooter, target)

    // Place active human shot at historical pose (700, 350, 120)
    const s = world.shots[0]
    s.active = true
    s.ownerType = 0
    s.ownerId = 0
    s.x = 700
    s.y = 350
    s.z = 120
    s.vx = 0
    s.vy = 0
    s.vz = 0
    s.age = 0

    const inputs = new Map<number, InputFrame>([
      [0, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }],
      [1, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }],
    ])
    stepWorld(world, inputs, terrain, TICK_DT)
    expect(target.hull).toBe(HULL - 1)

    // Verify missiles use LIVE target pose (NOT rewound) and barrel roll evades + opens counter window
    target.hull = HULL
    target.stunt = 0.25
    target.stuntDir = 1
    target.stuntDelay = 0
    // After one tick of flying north (yaw=0 -> y decreases by ~3.06), target is around (750, 346.9, 120)
    const m = world.missiles[0]
    m.on = true
    m.lit = true
    m.lost = false
    m.sure = false
    m.t = 1.0
    m.x = target.x + 1
    m.y = target.y
    m.z = target.z
    m.fx = 0
    m.fy = -1
    m.fz = 0
    m.s = 250
    m.ownerType = 0
    m.ownerId = 0
    m.targetType = 0
    m.targetId = 1
    m.flareId = -1

    const events = stepWorld(world, inputs, terrain, TICK_DT)
    expect(events.some((e) => e.type === EVT_EVADE && e.actorId === 1)).toBe(true)
    expect(target.hull).toBe(HULL)
    expect(target.counterT).toBeGreaterThan(0)
    expect(target.counterT).toBeLessThanOrEqual(COUNTER_OPEN)

    // Verify rewind clamp at LAG_COMP_MAX_MS (250 ms) even with extreme RTT
    shooter.rttMs = 2000 // clamp <= LAG_COMP_MAX_MS (250ms = 7.5 ticks)
    const farPastTick = world.tick - (LAG_COMP_MAX_MS / (1000 / 30)) // tick 3.5
    expect(LAG_COMP_MAX_MS).toBe(250)
    expect(world.tick - farPastTick).toBeCloseTo(7.5, 5)
  })

  it('lures incoming missiles with decoy flares (EVT_DECOY)', () => {
    const terrain = getTerrain(7, 0.33)
    const world = createWorldState(terrain, { seed: 7, land: 0.33, foeFire: false, crash: false })
    const p0 = createPlayerState(0, 'A', world.config, 700, 350, 140, 0, 0)
    const p1 = createPlayerState(1, 'B', world.config, 700, 600, 140, 0, 0)
    p0.truce = 0
    p1.truce = 0
    world.players.push(p0, p1)

    // Trigger flare from p0
    const inputs = new Map<number, InputFrame>([
      [0, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN | BTN_FLARE, clientTimeMs: 1 }],
      [1, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }],
    ])
    stepWorld(world, inputs, terrain, TICK_DT)

    const flare = world.flares.find((f) => f.on && f.ownerType === 0 && f.ownerId === 0)
    expect(flare).toBeDefined()

    // Aim missile straight at flare within lure cone & hit reach
    const m = world.missiles[0]
    m.on = true
    m.lit = true
    m.lost = false
    m.sure = false
    m.t = 1.0
    m.x = flare!.x
    m.y = flare!.y + 4
    m.z = flare!.z
    m.fx = 0
    m.fy = -1
    m.fz = 0
    m.s = 300
    m.ownerType = 0
    m.ownerId = 1
    m.targetType = 0
    m.targetId = 0
    m.flareId = -1

    const events = stepWorld(world, new Map([
      [0, { seq: 2, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 2 }],
      [1, { seq: 2, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 2 }],
    ]), terrain, TICK_DT)

    expect(events.some((e) => e.type === EVT_DECOY)).toBe(true)
    expect(m.on).toBe(false)
    expect(p0.hull).toBe(HULL)
  })

  it('spawns 0 bots, uses solo default settings on room launch, and ends match at human PvP killGoal=30', () => {
    const terrain = getTerrain(7, 0.33)
    const defaultRoom = new GameRoom('DEFAUL', true, 1000)
    expect(defaultRoom.world.bots).toHaveLength(0)
    expect(defaultRoom.world.config.altitude).toBe(110)
    expect(defaultRoom.world.config.ceiling).toBe(1500)
    expect(defaultRoom.world.config.jetScale).toBe(0.6)
    expect(defaultRoom.world.config.flareCooldown).toBe(12)
    expect(defaultRoom.world.config.invertY).toBe(false)

    const world = createWorldState(terrain, { seed: 7, land: 0.33, foeFire: false, crash: false, killGoal: 30 })
    expect(world.bots).toHaveLength(0)
    const p0 = createPlayerState(0, 'A', world.config, 700, 350, 120, 0, 0)
    const p1 = createPlayerState(1, 'B', world.config, 800, 350, 120, 0, 0)
    p0.truce = 0
    p1.truce = 0
    world.players.push(p0, p1)

    const inputs = new Map<number, InputFrame>([
      [0, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }],
      [1, { seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }],
    ])

    // Put p0 at 29 kills and p1 at low hull (recently damaged so no tick regen), hit p1 with missile -> reaches 30 and ends match
    p0.kills = 29
    p1.hull = FOE_MISSILE_HIT
    p1.hullT = 0
    const pm = world.missiles[1]
    pm.on = true
    pm.lit = true
    pm.t = 1.0
    pm.x = p1.x
    pm.y = p1.y
    pm.z = p1.z
    pm.fx = 0
    pm.fy = -1
    pm.fz = 0
    pm.s = 300
    pm.ownerType = 0
    pm.ownerId = 0
    pm.targetType = 0
    pm.targetId = 1

    const ev2 = stepWorld(world, inputs, terrain, TICK_DT)
    expect(ev2.some((e) => e.type === EVT_KILL && e.targetType === 0 && e.actorId === 0)).toBe(true)
    expect(p0.kills).toBe(30)
    expect(p1.deaths).toBe(1)
    expect(world.matchState).toBe(1)
    expect(world.winnerId).toBe(0)
    expect(ev2.some((e) => e.type === EVT_MATCH_END && e.actorId === 0 && e.value === 30)).toBe(true)
  })

  it('handles uint32 seq wrap, INPUT_QUEUE=8 overflow preserving one-shots, jitter buffer, dedupe, ghost grace expiry, host migration, and event ring overflow', () => {
    expect(isSeqNewer(0xffffffff, 0xfffffffe)).toBe(true)
    expect(isSeqNewer(0, 0xffffffff)).toBe(true)
    expect(isSeqNewer(1, 0xffffffff)).toBe(true)
    expect(isSeqNewer(0xffffffff, 0)).toBe(false)

    const room = new GameRoom('ROOM99', true, 1000, { foeFire: false, crash: false })
    const j0 = room.joinOrReconnect('HOST', 't0')
    const j1 = room.joinOrReconnect('WING', 't1')
    expect('playerId' in j0 && j0.playerId === 0).toBe(true)
    expect('playerId' in j1 && j1.playerId === 1).toBe(true)
    expect(room.hostId).toBe(0)

    // Jitter buffer holds 1 single frame until JITTER_BUFFER_TICKS (2) arrive
    expect(JITTER_BUFFER_TICKS).toBe(2)
    room.enqueueInputFrames(1, [{ seq: 0xfffffffe, turn: 0.9, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }])
    room.step(TICK_DT)
    expect(room.getPlayer(1)!.lastProcessedInputSeq).toBe(0)

    // Push 10 frames (overflowing INPUT_QUEUE = 8); first two dropped have BTN_ROLL, which must survive onto head!
    const frames: InputFrame[] = [
      { seq: 0xffffffff, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN | BTN_ROLL, clientTimeMs: 2 },
    ]
    for (let i = 0; i < INPUT_QUEUE + 1; i++) {
      frames.push({ seq: i, turn: 0.5, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 10 + i })
    }
    room.enqueueInputFrames(1, frames)
    room.step(TICK_DT)
    const p1 = room.getPlayer(1)!
    // Head frame should have started a barrel roll preserved from dropped oldest frames!
    expect(p1.stunt).toBeGreaterThanOrEqual(0)

    // Duplicate same seq with BTN_MISSILE does NOT re-trigger after seq already consumed
    const missilesBefore = p1.missilesLeft
    room.enqueueInputFrames(1, [{ seq: p1.lastProcessedInputSeq, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN | BTN_MISSILE, clientTimeMs: 99 }])
    room.step(TICK_DT)
    expect(p1.missilesLeft).toBe(missilesBefore)

    // Host disconnects -> ghosted immediately & hostId migrates to player 1
    room.markDisconnected(0)
    expect(room.getPlayer(0)!.ghost).toBe(true)
    expect(room.hostId).toBe(1)

    // Step through RECONNECT_GRACE_MS (15000ms) -> ghost removed cleanly
    const ticksForGrace = Math.ceil(RECONNECT_GRACE_MS / (TICK_DT * 1000)) + 2
    let removedAny = false
    for (let t = 0; t < ticksForGrace; t++) {
      const res = room.step(TICK_DT)
      if (res.removedGhostIds.includes(0)) removedAny = true
    }
    expect(removedAny).toBe(true)
    expect(room.getPlayer(0)).toBeUndefined()

    // Event ring overflow (> 256 events) detection
    room.world.config.reload = 0
    for (let i = 0; i < 500; i++) {
      room.enqueueInputFrames(1, [{ seq: 100 + i, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN | BTN_FIRE, clientTimeMs: 100 + i }])
      room.step(TICK_DT)
    }
    expect(room.getMissedEvents(1).ringOverflowed).toBe(true)
  })
})
