// @ts-nocheck
// The scene's sound. Four beds that never stop (the engine, its afterburner, open air, the
// dive warning) are mixed from how things stand each frame; everything that happens once (the
// seat firing, the crash, the parachute, the canopy shutting …) is a sound played on top.
// The recordings were made with tools/gen-sounds.mjs.
//
// A browser lets a page make sound only once it has been clicked or a key pressed, so nothing
// is loaded or played until unlock() is called from such a moment.
import engineUrl from '../assets/sounds/engine.mp3'
import afterburnerUrl from '../assets/sounds/afterburner.mp3'
import windUrl from '../assets/sounds/wind.mp3'
import alarmUrl from '../assets/sounds/alarm.mp3'
import rollUrl from '../assets/sounds/roll.mp3'
import ejectUrl from '../assets/sounds/eject.mp3'
import explosionUrl from '../assets/sounds/explosion.mp3'
import splashUrl from '../assets/sounds/splash.mp3'
import chuteUrl from '../assets/sounds/chute.mp3'
import flybyUrl from '../assets/sounds/flyby.mp3'
import seatUrl from '../assets/sounds/seat.mp3'
import canopyUrl from '../assets/sounds/canopy.mp3'
import kickUrl from '../assets/sounds/kick.mp3'
import swishUrl from '../assets/sounds/swish.mp3'
import wakeUrl from '../assets/sounds/wake.mp3'
import gunUrl from '../assets/sounds/gun.mp3'
import missileUrl from '../assets/sounds/missile.mp3'
import blastUrl from '../assets/sounds/blast.mp3'
import guntailUrl from '../assets/sounds/guntail.mp3'
import hitUrl from '../assets/sounds/hit.mp3'
import cloudUrl from '../assets/sounds/cloud.mp3'
import slowmoUrl from '../assets/sounds/slowmo.mp3'
import emptyUrl from '../assets/sounds/empty.mp3'
import reloadUrl from '../assets/sounds/reload.mp3'
import radioIn1 from '../assets/sounds/radio-in1.mp3'
import radioIn2 from '../assets/sounds/radio-in2.mp3'
import radioIn3 from '../assets/sounds/radio-in3.mp3'
import radioOut1 from '../assets/sounds/radio-out1.mp3'
import radioOut2 from '../assets/sounds/radio-out2.mp3'
import radioOut3 from '../assets/sounds/radio-out3.mp3'

/** how things stand, as the scene reports it (see its `audio`) */
 

const BEDS = {
  engine: engineUrl,
  afterburner: afterburnerUrl,
  wind: windUrl,
  alarm: alarmUrl,
  wake: wakeUrl,
  gun: gunUrl,
  xwingLaser: '/assets/aistudio/xwinglaser_eaab1d87.mp3',
  tieLaser: '/assets/aistudio/tiefighterlaser_df988c62.mp3',
}
// each one-off sound: its recordings (one is picked each time), and how loud it is played
const SHOTS = {
  roll: [[rollUrl], 0.4],
  eject: [[ejectUrl], 0.9],
  explosion: [[explosionUrl], 1],
  splash: [[splashUrl], 1],
  chute: [[chuteUrl], 0.75],
  flyby: [[flybyUrl], 0.6],
  seat: [[seatUrl], 0.9],
  canopy: [[canopyUrl], 0.65],
  kick: [[kickUrl], 0.6],
  swish: [[swishUrl], 0.22],
  missile: [[missileUrl], 0.6],
  blast: [[blastUrl], 0.55],
  kill: [[explosionUrl], 0.7], // an enemy shot down
  guntail: [[guntailUrl], 0.8], // the cannon's last rounds and their echo, as the trigger is let go
  xwingLasertail: [['/assets/aistudio/xwinglasertail_c2fd29d7.mp3'], 0.85],
  tieLasertail: [['/assets/aistudio/tiefighterlasertail_cd2afd81.mp3'], 0.85],
  hit: [[hitUrl], 0.9], // the enemy's rounds striking the jet
  cloud: [[cloudUrl], 0.5], // into a cloud
  empty: [[emptyUrl], 0.75], // the cannon run dry, or a trigger pulled with nothing left to fire
  reload: [[reloadUrl], 0.7], // … and loaded again
  foeMissile: [[missileUrl], 0.28], // the enemy fires one
  evade: [[rollUrl], 0.7], // … and it is thrown off
  slowmo: [[slowmoUrl], 0.9], // … and time slows as it goes by
  // the radio, kept low: the pilot of the jet coming in, then a word once he is aboard
  radioIn: [[radioIn1, radioIn2, radioIn3], 0.42],
  radioOut: [[radioOut1, radioOut2, radioOut3], 0.42],
  starscream: [['/assets/aistudio/Starscream_f95436bc.mp3'], 1],
  starscreamTaunt: [['/assets/aistudio/starscreamtaunt_6f115208.mp3'], 1],
  godzillaScream: [['/assets/aistudio/Godzilla_Scream_-_Sound_Effect_63825ec3.mp3'], 1],
  atomicBreath: [['/assets/aistudio/Atomic_breathe_laser_sound_e9474abf.mp3'], 1],
}

 

export const DEFAULT_BGM_URL = '/assets/aistudio/F-14_71f77b18.mp3'
export const BATWING_BGM_URL = '/assets/aistudio/BATWINGBG_00277716.mp3'
export const XMEN_BGM_URL = '/assets/aistudio/XMENBG_09b7c768.mp3'
export const STARWARS_BGM_URL = '/assets/aistudio/STARWARSBG_483fc441.mp3'
export const USMIL_RADIO_URL = '/assets/aistudio/USMILBG_c32804d2.mp3'

export function createSound() {
  let ctx = null
  let master = null
  let deep = null // everything, heard as if from under water, while time is slowed
  let over = null // what is heard over that: the sound of time slowing itself
  let level = 0.3
  let on = true
  let musicOn = true
  let musicLevel = 1
  let musicHidden = false
  let gamePaused = false
  let usmilOn = true
  let usmilActive = false
  let usmilLevel = 1
  let usmilAudio = null
  let disposed = false
  let currentMusicUrl = DEFAULT_BGM_URL
  let bgm = null
  let dual = false
  let dead = false // there is no sound here (no Web Audio, or the files would not load)
  let chatter = true // the radio calls
  const said = {} // which recording of each was played last, so the next is another
  const shots = new Map()
  const bedBuffers = new Map()
  let flareNoise = null // the hiss under a flare's pop, made here rather than recorded

  let ch1 = null
  let ch2 = null

  const isSilenced = () => musicHidden || gamePaused

  function ensureBgm() {
    if (bgm || disposed || typeof Audio === 'undefined') return bgm
    const el = new Audio(currentMusicUrl)
    el.loop = true
    el.preload = 'auto'
    el.volume = musicOn ? Math.min(1, Math.max(0, musicLevel)) : 0
    bgm = el
    return el
  }

  function syncBgm(tryPlay = false) {
    if (disposed) return
    if (!musicOn || isSilenced()) {
      if (bgm && !bgm.paused) bgm.pause()
      return
    }
    const el = ensureBgm()
    if (!el) return
    el.loop = true
    el.volume = Math.min(1, Math.max(0, musicLevel))
    if (tryPlay && el.paused) {
      const p = el.play()
      if (p && typeof p.catch === 'function') p.catch(() => {})
    }
  }

  function ensureUsmil() {
    if (usmilAudio || disposed || typeof Audio === 'undefined') return usmilAudio
    const el = new Audio(USMIL_RADIO_URL)
    el.loop = true
    el.preload = 'auto'
    el.volume = usmilOn && usmilActive ? Math.min(1, Math.max(0, usmilLevel)) : 0
    usmilAudio = el
    return el
  }

  function syncUsmil(tryPlay = false) {
    if (disposed) return
    if (!usmilOn || !usmilActive || isSilenced()) {
      if (usmilAudio && !usmilAudio.paused) usmilAudio.pause()
      return
    }
    const el = ensureUsmil()
    if (!el) return
    el.loop = true
    el.volume = Math.min(1, Math.max(0, usmilLevel))
    if (tryPlay && el.paused) {
      const p = el.play()
      if (p && typeof p.catch === 'function') p.catch(() => {})
    }
  }

  const load = async (c, url) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error('sound ' + res.status)
    return await c.decodeAudioData(await res.arrayBuffer())
  }

  /**
   * A bed: the recording played twice over, half its length apart, each voice faded to nothing
   * where it wraps round and full where the other does. The seam of the loop is never heard,
   * whatever the file's ends are like, and the two together are as loud all the way through.
   */
  function bed(c, buffer, to) {
    const out = c.createGain()
    out.gain.value = 0
    out.connect(to)
    const t0 = c.currentTime + 0.05
    const fold = c.createWaveShaper()
    const curve = new Float32Array(1025)
    for (let i = 0; i < 1025; i++) curve[i] = Math.abs(i / 512 - 1)
    fold.curve = curve
    for (let v = 0; v < 2; v++) {
      const src = c.createBufferSource()
      src.buffer = buffer
      src.loop = true
      const g = c.createGain()
      g.gain.value = 0
      // |sin| for the first voice, |cos| for the second, once round per play of the recording
      const lfo = c.createOscillator()
      lfo.frequency.value = 1 / (2 * buffer.duration)
      if (v === 1) lfo.setPeriodicWave(c.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0])))
      const shape = v === 0 ? fold : c.createWaveShaper()
      if (v === 1) shape.curve = curve
      lfo.connect(shape)
      shape.connect(g.gain)
      src.connect(g)
      g.connect(out)
      lfo.start(t0)
      src.start(t0, v === 0 ? 0 : buffer.duration / 2)
    }
    return out
  }

  function makeChannel(c, initialPan, pitchShift = 1) {
    const out = c.createGain()
    out.gain.value = 1
    const panner = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null
    if (panner) {
      panner.pan.value = initialPan
      out.connect(panner)
      panner.connect(master)
    } else {
      out.connect(master)
    }
    const muffle = c.createBiquadFilter() // the jet heard from inside its cockpit
    muffle.type = 'lowpass'
    muffle.frequency.value = 18000
    muffle.Q.value = 0.4
    muffle.connect(out)

    const tone = c.createOscillator()
    tone.type = 'square'
    tone.frequency.value = 880 * pitchShift
    const toneGain = c.createGain()
    toneGain.gain.value = 0
    const soft = c.createBiquadFilter() // (a square wave with its edge taken off)
    soft.type = 'lowpass'
    soft.frequency.value = 2400
    tone.connect(soft)
    soft.connect(toneGain)
    toneGain.connect(out)
    tone.start()

    const beds = new Map()
    for (const [name, buffer] of bedBuffers.entries()) {
      beds.set(name, bed(c, buffer, name === 'alarm' || name === 'gun' || name === 'xwingLaser' || name === 'tieLaser' ? out : muffle))
    }

    return { out, panner, muffle, tone, toneGain, beds, gunOn: 0, tieGunOn: 0, tiePeak: 0, pitchShift }
  }

  function applyDualRouting(c) {
    if (!c || !ch1 || !ch2) return
    const now = c.currentTime
    if (ch1.panner) ch1.panner.pan.setTargetAtTime(dual ? -0.55 : 0, now, 0.04)
    if (ch2.panner) ch2.panner.pan.setTargetAtTime(dual ? 0.55 : 0, now, 0.04)
    ch1.out.gain.setTargetAtTime(dual ? 0.78 : 1, now, 0.04)
    ch2.out.gain.setTargetAtTime(dual ? 0.78 : 0, now, 0.04)
  }

  function start() {
    const AC = window.AudioContext || (window).webkitAudioContext
    if (!AC) { dead = true; return }
    const c = new AC()
    ctx = c
    if (isSilenced()) c.suspend().catch(() => {})
    master = c.createGain()
    master.gain.value = on ? level : 0
    // (a limit for the loudest moments only, a crash over a roaring engine: set high and slow, so
    // that a steady roar is left alone and never seems to breathe)
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -4
    limit.knee.value = 6
    limit.ratio.value = 4
    limit.attack.value = 0.01
    limit.release.value = 0.5
    deep = c.createBiquadFilter()
    deep.type = 'lowpass'
    deep.frequency.value = 20000
    deep.Q.value = 0.7
    master.connect(deep)
    deep.connect(limit)
    over = c.createGain()
    over.gain.value = on ? level : 0
    over.connect(limit)
    limit.connect(c.destination)

    ch1 = makeChannel(c, dual ? -0.55 : 0, 1)
    ch2 = makeChannel(c, dual ? 0.55 : 0, 1.03)
    applyDualRouting(c)

    for (const name of Object.keys(BEDS)) {
      load(c, BEDS[name])
        .then((buffer) => {
          if (ctx !== c || !master) return
          bedBuffers.set(name, buffer)
          if (ch1) ch1.beds.set(name, bed(c, buffer, name === 'alarm' || name === 'gun' || name === 'xwingLaser' || name === 'tieLaser' ? ch1.out : ch1.muffle))
          if (ch2) ch2.beds.set(name, bed(c, buffer, name === 'alarm' || name === 'gun' || name === 'xwingLaser' || name === 'tieLaser' ? ch2.out : ch2.muffle))
        })
        .catch(() => { /* that bed stays silent */ })
    }
    for (const name of Object.keys(SHOTS)) {
      const takes = []
      shots.set(name, takes)
      for (const url of SHOTS[name][0]) {
        load(c, url)
          .then((buffer) => { if (ctx === c) takes.push(buffer) })
          .catch(() => { /* that recording is left out */ })
      }
    }
  }

  const glide = (g, to, c, seconds = 0.12) => {
    if (g) g.gain.setTargetAtTime(to, c.currentTime, seconds)
  }

  /** a little coloured noise, made once here and shared by every flare: cheap, and never the same twice */
  const flareHiss = (c) => {
    if (!flareNoise) {
      const n = Math.floor(c.sampleRate * 0.7)
      const buf = c.createBuffer(1, n, c.sampleRate)
      const d = buf.getChannelData(0)
      let v = 0
      for (let i = 0; i < n; i++) {
        v = v * 0.55 + (Math.random() * 2 - 1) * 0.45 // (a little colour, not pure white noise)
        d[i] = v
      }
      flareNoise = buf
    }
    return flareNoise
  }

  /**
   * One flare of a set leaving the jet: a short hard crack, the little thump of it being ejected,
   * and a breath of hiss as it burns. Over a salvo these overlap into the ripping crackle of the
   * real thing, each landing on the frame that flare leaves.
   */
  function popFlare(c, outNode) {
    const out = outNode || master
    if (!out) return
    const t0 = c.currentTime + 0.002 + Math.random() * 0.008
    // the crack as it lights
    const crack = c.createBufferSource()
    crack.buffer = flareHiss(c)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(2200 + Math.random() * 900, t0)
    bp.frequency.exponentialRampToValueAtTime(750, t0 + 0.09)
    bp.Q.value = 1.1
    const cg = c.createGain()
    cg.gain.setValueAtTime(0.0001, t0)
    cg.gain.exponentialRampToValueAtTime(0.5, t0 + 0.004)
    cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12)
    crack.connect(bp)
    bp.connect(cg)
    cg.connect(out)
    crack.start(t0)
    crack.stop(t0 + 0.14)
    // the little thump of it being kicked out
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(190 + Math.random() * 50, t0)
    o.frequency.exponentialRampToValueAtTime(58, t0 + 0.1)
    const og = c.createGain()
    og.gain.setValueAtTime(0.0001, t0)
    og.gain.exponentialRampToValueAtTime(0.34, t0 + 0.006)
    og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13)
    o.connect(og)
    og.connect(out)
    o.start(t0)
    o.stop(t0 + 0.15)
    // the sizzle of it burning as it falls away
    const hiss = c.createBufferSource()
    hiss.buffer = flareHiss(c)
    hiss.loop = true
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3000
    hp.Q.value = 0.5
    const hg = c.createGain()
    hg.gain.setValueAtTime(0.0001, t0)
    hg.gain.exponentialRampToValueAtTime(0.1, t0 + 0.02)
    hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38)
    hiss.connect(hp)
    hp.connect(hg)
    hg.connect(out)
    hiss.start(t0)
    hiss.stop(t0 + 0.4)
  }

  /**
   * The dispenser firing a whole set: a heavy, hollow thunk under the first of the pops, and the
   * rush of hot air as they go out together. The pops themselves follow, one per flare.
   */
  function flareSalvo(c, outNode) {
    const out = outNode || master
    if (!out) return
    const t0 = c.currentTime + 0.002
    // the mortar-like thunk of the dispenser
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(120, t0)
    o.frequency.exponentialRampToValueAtTime(36, t0 + 0.34)
    const og = c.createGain()
    og.gain.setValueAtTime(0.0001, t0)
    og.gain.exponentialRampToValueAtTime(0.9, t0 + 0.01)
    og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42)
    o.connect(og)
    og.connect(out)
    o.start(t0)
    o.stop(t0 + 0.44)
    // the rush of air and clatter of the set going out
    const air = c.createBufferSource()
    air.buffer = flareHiss(c)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(1600, t0)
    lp.frequency.exponentialRampToValueAtTime(420, t0 + 0.3)
    lp.Q.value = 0.8
    const ag = c.createGain()
    ag.gain.setValueAtTime(0.0001, t0)
    ag.gain.exponentialRampToValueAtTime(0.5, t0 + 0.012)
    ag.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4)
    air.connect(lp)
    lp.connect(ag)
    ag.connect(out)
    air.start(t0)
    air.stop(t0 + 0.42)
  }

  function updateChannel(api, c, chan, chanNum, s) {
    if (!chan || !chan.muffle) return
    const inside = Math.min(1, Math.max(0, s.cockpit))
    const speed = Math.min(1.8, Math.max(0, s.speed))
    const inStarWars = !!s.starWars
    // the player's own cannon is the loudest thing there is: everything else gives way to it
    const mine = s.gun >= 1
    const duck = mine ? 0.5 : 1
    if (mine && !chan.gunOn) chan.gunOn = c.currentTime
    else if (!mine && chan.gunOn) {
      // the trigger let go after a real burst: its last rounds, and the echo rolling away
      if (c.currentTime - chan.gunOn > (inStarWars ? 0.1 : 0.2)) {
        api.play(inStarWars ? 'xwingLasertail' : 'guntail', chanNum)
      }
      chan.gunOn = 0
    }
    glide(chan.beds.get('engine'), s.jet * (0.2 + 0.1 * speed) * (1 + 0.25 * inside) * duck, c)
    glide(chan.beds.get('afterburner'), s.jet * Math.pow(Math.min(1, Math.max(0, s.boost)), 1.3) * 0.5 * duck, c, 0.08)
    // open air past the pilot's ears; a breath of it over the canopy at speed; more of it in cloud or storm
    const stormWind = Math.max(0, Number(s.storm) || 0)
    glide(chan.beds.get('wind'), Math.max(s.air * 0.9, stormWind * 0.45, s.jet * (0.12 * speed + 0.3 * s.cloud)) * duck, c, 0.25)
    glide(chan.beds.get('alarm'), s.alarm > 0.5 ? 0.3 : 0, c, 0.04)
    // the sights: pips that quicken as the lock comes, then a higher, steady warble
    // (a missile on its way comes before all that: low pips that quicken as it closes, and a
    // high urgent one for the moment in which a roll will throw it off)
    if (chan.tone && chan.toneGain) {
      if (s.threat > 0) {
        const now = s.threat >= 1
        const rate = now ? 22 : 3 + 13 * s.threat
        const pip = Math.floor(c.currentTime * rate) % 2 === 0
        chan.tone.frequency.setTargetAtTime((now ? 1980 : 640) * chan.pitchShift, c.currentTime, 0.004)
        chan.toneGain.gain.setTargetAtTime(pip ? (now ? 0.07 : 0.05) : 0, c.currentTime, 0.004)
      } else {
        const locked = s.lock >= 1
        const rate = locked ? 11 : 4 + 6 * s.lock
        const pip = s.lock > 0 && (locked ? Math.floor(c.currentTime * rate) % 3 !== 2 : Math.floor(c.currentTime * rate) % 2 === 0)
        chan.tone.frequency.setTargetAtTime((locked ? 1480 : 990) * chan.pitchShift, c.currentTime, 0.005)
        chan.toneGain.gain.setTargetAtTime(pip ? 0.028 : 0, c.currentTime, 0.004)
      }
    }
    // the cannon / laser beds: on with the trigger and off with it, at once
    if (inStarWars) {
      glide(chan.beds.get('gun'), 0, c, 0.01)
      glide(chan.beds.get('xwingLaser'), mine ? 1.15 : 0, c, 0.01)
      const foeGun = Math.max(0, Math.min(1, Number(s.foeGun) || 0))
      const tieVol = foeGun > 0.04 ? foeGun * 0.95 * (mine ? 0.65 : 1) : 0
      glide(chan.beds.get('tieLaser'), tieVol, c, 0.02)
      if (foeGun > 0.12) {
        if (!chan.tieGunOn) {
          chan.tieGunOn = c.currentTime
          chan.tiePeak = foeGun
        } else {
          chan.tiePeak = Math.max(chan.tiePeak, foeGun)
        }
      } else if (chan.tieGunOn) {
        if (c.currentTime - chan.tieGunOn > 0.15) {
          api.play('tieLasertail', chanNum, Math.min(1, Math.max(0.25, chan.tiePeak || 0.6)))
        }
        chan.tieGunOn = 0
        chan.tiePeak = 0
      }
    } else {
      glide(chan.beds.get('xwingLaser'), 0, c, 0.01)
      glide(chan.beds.get('tieLaser'), 0, c, 0.02)
      chan.tieGunOn = 0
      chan.tiePeak = 0
      glide(chan.beds.get('gun'), mine ? 1.15 : s.gun * 0.8, c, 0.01)
    }
    // the sea torn up under a jet flying low over it
    glide(chan.beds.get('wake'), s.jet * Math.min(1, Math.max(0, s.spray)) * 0.5, c, 0.1)
    chan.muffle.frequency.setTargetAtTime(18000 * Math.pow(900 / 18000, inside), c.currentTime, 0.15)
  }

  function silenceChannel(c, chan) {
    if (!chan) return
    chan.gunOn = 0
    chan.tieGunOn = 0
    chan.tiePeak = 0
    for (const g of chan.beds.values()) glide(g, 0, c, 0.06)
    if (chan.toneGain) glide(chan.toneGain, 0, c, 0.03)
  }

  const api = {
    /** call from a click, a touch or a key: starts the sound if it has not started (or wakes it) */
    unlock() {
      if (isSilenced()) {
        syncBgm(false)
        syncUsmil(false)
        return
      }
      if (musicOn) syncBgm(true)
      if (usmilOn && usmilActive) syncUsmil(true)
      if (dead || !on) return
      if (!ctx) start()
      else if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    },
    /** background soundtrack URL */
    get musicUrl() { return currentMusicUrl },
    /** dynamically change background music track (loops continuously) */
    setMusicUrl(url?: string) {
      const next = url || DEFAULT_BGM_URL
      if (next === currentMusicUrl) return
      currentMusicUrl = next
      if (disposed) return
      if (!bgm) {
        if (musicOn && !isSilenced() && ctx) syncBgm(true)
        return
      }
      const shouldPlay = musicOn && !isSilenced() && (!bgm.paused || !!ctx)
      bgm.pause()
      bgm.src = next
      bgm.loop = true
      bgm.currentTime = 0
      bgm.volume = musicOn ? Math.min(1, Math.max(0, musicLevel)) : 0
      if (shouldPlay) {
        const p = bgm.play()
        if (p && typeof p.catch === 'function') p.catch(() => {})
      }
    },
    /** true once the sound has been started */
    get started() { return !!ctx },
    /** switch between single centered output and simultaneous left/right split-screen output */
    setDual(v: boolean) {
      const next = !!v
      if (next === dual) return
      dual = next
      if (ctx) {
        applyDualRouting(ctx)
        if (!dual) silenceChannel(ctx, ch2)
      }
    },
    /** one of the things that happen once (ch: 0 shared/center, 1 left split/P1, 2 right split/P2) */
    play(name: string, ch: 0 | 1 | 2 = 0, volScale = 1) {
      if (!on || isSilenced()) return
      const c = ctx
      if (!c || !master || c.state !== 'running') {
        if ((name === 'starscream' || name === 'starscreamTaunt' || name === 'godzillaScream' || name === 'atomicBreath') && typeof Audio !== 'undefined') {
          const el = new Audio(SHOTS[name][0][0])
          el.volume = Math.min(1, Math.max(0, level))
          const p = el.play()
          if (p && typeof p.catch === 'function') p.catch(() => {})
        }
        return
      }
      const targetOut = ch === 1 && ch1 ? ch1.out : ch === 2 && ch2 && dual ? ch2.out : master
      // (the flare is not a recording: it is made, so its pop lands on the frame it leaves the jet)
      if (name === 'flare') { popFlare(c, targetOut); return }
      // (a whole set: the dispenser's thunk, under the pops that follow one by one)
      if (name === 'flareSet') { flareSalvo(c, targetOut); return }
      if (name === 'thunder') {
        const now = c.currentTime
        const dur = 1.65
        const n = Math.floor(c.sampleRate * dur)
        const buf = c.createBuffer(1, n, c.sampleRate)
        const d = buf.getChannelData(0)
        let lp = 0
        for (let i = 0; i < n; i++) {
          const t = i / c.sampleRate
          const crack = t < 0.14 ? Math.exp(-t * 18) : 0
          const rumble = Math.exp(-Math.max(0, t - 0.08) * 1.9) * (0.65 + 0.35 * Math.sin(t * 19))
          lp = lp * 0.88 + (Math.random() * 2 - 1) * 0.12
          d[i] = (lp * 2.8 * rumble + (Math.random() * 2 - 1) * 0.45 * crack)
        }
        const src = c.createBufferSource()
        src.buffer = buf
        const filt = c.createBiquadFilter()
        filt.type = 'lowpass'
        filt.frequency.setValueAtTime(1400, now)
        filt.frequency.exponentialRampToValueAtTime(140, now + dur)
        const g = c.createGain()
        g.gain.setValueAtTime(0.001, now)
        g.gain.linearRampToValueAtTime(0.95 * Math.min(1.5, Math.max(0.2, volScale)), now + 0.025)
        g.gain.exponentialRampToValueAtTime(0.001, now + dur)
        src.connect(filt)
        filt.connect(g)
        g.connect(targetOut)
        src.start(now)
        return
      }
      if (name === 'nighthawk') {
        const now = c.currentTime
        ;[740, 988, 1318].forEach((hz, idx) => {
          const osc = c.createOscillator()
          const g = c.createGain()
          const t0 = now + idx * 0.08
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(hz, t0)
          g.gain.setValueAtTime(0.0001, t0)
          g.gain.linearRampToValueAtTime(0.24 * Math.min(1.5, Math.max(0.2, volScale)), t0 + 0.015)
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24)
          osc.connect(g)
          g.connect(targetOut)
          osc.start(t0)
          osc.stop(t0 + 0.26)
        })
        return
      }
      if (name === 'megatron') {
        const now = c.currentTime
        ;[92.5, 138.6, 185].forEach((hz, idx) => {
          const osc = c.createOscillator()
          const filt = c.createBiquadFilter()
          const g = c.createGain()
          osc.type = idx === 0 ? 'sawtooth' : 'square'
          osc.frequency.setValueAtTime(hz * 1.15, now)
          osc.frequency.exponentialRampToValueAtTime(hz * 0.88, now + 0.95)
          filt.type = 'lowpass'
          filt.frequency.setValueAtTime(920, now)
          filt.frequency.exponentialRampToValueAtTime(240, now + 0.95)
          g.gain.setValueAtTime(0.0001, now)
          g.gain.linearRampToValueAtTime((idx === 0 ? 0.28 : 0.16) * Math.min(1.5, Math.max(0.2, volScale)), now + 0.06)
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0)
          osc.connect(filt)
          filt.connect(g)
          g.connect(targetOut)
          osc.start(now)
          osc.stop(now + 1.05)
        })
        return
      }
      const takes = shots.get(name)
      if (!takes || !takes.length) {
        if ((name === 'starscream' || name === 'starscreamTaunt' || name === 'godzillaScream' || name === 'atomicBreath') && typeof Audio !== 'undefined') {
          const el = new Audio(SHOTS[name][0][0])
          el.volume = Math.min(1, Math.max(0, level))
          const p = el.play()
          if (p && typeof p.catch === 'function') p.catch(() => {})
        }
        return
      }
      if (!chatter && name.startsWith('radio')) return
      const pick = takes.length > 1 ? ((said[name] ?? -1) + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length : 0
      said[name] = pick
      const src = c.createBufferSource()
      src.buffer = takes[pick]
      const g = c.createGain()
      g.gain.value = SHOTS[name][1] * Math.min(1.5, Math.max(0.05, volScale))
      src.connect(g)
      g.connect(name === 'slowmo' && over ? over : targetOut)
      src.start()
    },
    /** mix the beds for both split screens simultaneously */
    update(
      s1: {
        boost: number
        speed: number
        cockpit: number
        jet: number
        air: number
        alarm: number
        spray: number
        gun: number
        foeGun?: number
        starWars?: boolean
        lock: number
        cloud: number
        threat: number
        slow: number
        storm?: number
      },
      s2: {
        boost: number
        speed: number
        cockpit: number
        jet: number
        air: number
        alarm: number
        spray: number
        gun: number
        foeGun?: number
        starWars?: boolean
        lock: number
        cloud: number
        threat: number
        slow: number
        storm?: number
      } | null = null
    ) {
      const c = ctx
      if (!c || !ch1 || isSilenced()) return
      // while time is slowed, everything sinks to a murmur, and comes back up with it
      if (deep) deep.frequency.setTargetAtTime(20000 * Math.pow(420 / 20000, Math.min(1, Math.max(0, s1.slow))), c.currentTime, 0.04)
      updateChannel(api, c, ch1, 1, s1)
      if (dual && s2 && ch2) updateChannel(api, c, ch2, 2, s2)
      else silenceChannel(c, ch2)
    },
    setVolume(v) {
      level = Math.min(1, Math.max(0, v))
      if (ctx && master) {
        master.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, 0.05)
        over?.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, 0.05)
      }
    },
    setOn(v) {
      on = v
      if (ctx && master) {
        master.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, 0.05)
        over?.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, 0.05)
      }
    },
    /** a short rising chime: a step of the tutorial done (three notes when the whole of it is) */
    chime(notes = 2) {
      const c = ctx
      const out = master
      if (!c || !out || !on || isSilenced() || c.state !== 'running') return
      const pitches = notes > 2 ? [660, 880, 1320] : [880, 1320]
      pitches.forEach((hz, i) => {
        const osc = c.createOscillator()
        osc.type = 'triangle'
        osc.frequency.value = hz
        const g = c.createGain()
        const t0 = c.currentTime + i * 0.09
        g.gain.setValueAtTime(0, t0)
        g.gain.linearRampToValueAtTime(0.2, t0 + 0.012)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3)
        osc.connect(g)
        g.connect(out)
        osc.start(t0)
        osc.stop(t0 + 0.32)
      })
    },
    /** the radio calls during a rescue, on or off */
    setRadio(v) {
      chatter = v
    },
    /** background music track on or off */
    setMusicOn(v: boolean) {
      musicOn = !!v
      syncBgm(musicOn && !isSilenced())
    },
    /** background music volume (0..1) */
    setMusicVolume(v: number) {
      musicLevel = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 1))
      syncBgm(false)
    },
    get musicVolume() { return musicLevel },
    /** USMIL Radio ambient loop on or off */
    setUsmilRadioOn(v: boolean) {
      usmilOn = !!v
      syncUsmil(usmilOn && usmilActive && !isSilenced())
    },
    /** USMIL Radio active mode state (true in solo mode) */
    setUsmilRadioActive(v: boolean) {
      const next = !!v
      if (next === usmilActive) return
      usmilActive = next
      syncUsmil(usmilOn && usmilActive && !isSilenced())
    },
    get usmilRadioActive() { return usmilActive },
    /** USMIL Radio volume (0..1) */
    setUsmilRadioVolume(v: number) {
      usmilLevel = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 1))
      syncUsmil(false)
    },
    get usmilRadioVolume() { return usmilLevel },
    /** pause or resume when the browser tab goes out of sight or comes back */
    setTabHidden(hidden: boolean) {
      musicHidden = !!hidden
      syncBgm(!isSilenced() && musicOn)
      syncUsmil(!isSilenced() && usmilOn && usmilActive)
      if (!ctx) return
      if (isSilenced()) ctx.suspend().catch(() => {})
      else if (on) ctx.resume().catch(() => {})
    },
    /** pause or resume when game is paused, menu is opened, or browser tab hides */
    pause(hidden) {
      gamePaused = !!hidden
      syncBgm(!isSilenced() && musicOn)
      syncUsmil(!isSilenced() && usmilOn && usmilActive)
      if (!ctx) return
      if (isSilenced()) ctx.suspend().catch(() => {})
      else if (on) ctx.resume().catch(() => {})
    },
    dispose() {
      disposed = true
      if (bgm) {
        bgm.pause()
        bgm.removeAttribute('src')
        bgm = null
      }
      if (usmilAudio) {
        usmilAudio.pause()
        usmilAudio.removeAttribute('src')
        usmilAudio = null
      }
      const c = ctx
      ctx = null
      master = null
      ch1 = null
      ch2 = null
      bedBuffers.clear()
      shots.clear()
      deep = null
      over = null
      if (c) c.close().catch(() => {})
    },
  }
  return api
}
