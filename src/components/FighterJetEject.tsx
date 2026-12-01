import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Globe, Link2, RefreshCw, Shield, SlidersHorizontal, Trophy, Users, Wifi } from 'lucide-react';
import { createScene, DEFAULT_PARAMS, type JetModelId } from '../lib/eject/scene.ts';
import { createFlameLayer } from '../lib/flame-layer.ts';
import {
  createSound,
  DEFAULT_BGM_URL,
  BATWING_BGM_URL,
  XMEN_BGM_URL,
  STARWARS_BGM_URL,
} from '../lib/sound.ts';
import { createTutorial, lessonWords } from '../lib/eject/tutorial.ts';
import {
  OnlineClientSession,
  type ClientSessionState,
  type SampledInput,
} from '../lib/online/clientSession.ts';
import { PeerOnlineManager, type OnlineUiStatus } from '../lib/online/peerOnlineManager.ts';
import {
  BTN_BOOST,
  BTN_COMMIT,
  BTN_FIRE,
  BTN_FLARE,
  BTN_FLOWN,
  BTN_LOOP_BACK,
  BTN_LOOP_FWD,
  BTN_MISSILE,
  BTN_ROLL,
  MAX_PLAYERS,
} from '../../shared/constants.ts';
import { sanitizeConfig } from '../../shared/sim.ts';
import type { PublicRoomSummary, RosterEntry, WorldConfig } from '../../shared/types.ts';
import {
  createGamepadManager,
  type ControllerDiagnosticStatus,
  type ControllerTelemetry,
  type GamepadReadOptions,
} from '../lib/gamepad.ts';
import type { TimeOfDay, TopGunSettings, ViewMode, WeatherEffect } from '../settings/schema.ts';
import { SoloLaunchConsole, type SoloLaunchConsoleHandle, type SoloWorldId } from './SoloLaunchConsole.tsx';
import {
  GameMenuConsole,
  type GameMenuConsoleHandle,
  JET_MODEL_OPTIONS,
  type MenuNavDirection,
} from './GameMenuConsole.tsx';

type OnlineMode = 'none' | 'server';

function sortRoster(roster: RosterEntry[]): RosterEntry[] {
  return roster.slice().sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return a.id - b.id;
  });
}

interface EagleShieldHudState {
  active: boolean;
  outcome: 'active' | 'won' | 'lost';
  timeLeft: number;
  duration: number;
  kills: number;
  af1Hull: number;
  af1HullMax: number;
  af1Alive: boolean;
}

interface StarscreamHudState {
  active: boolean;
  hp: number;
  hpMax: number;
  alertId: number;
}

interface MegatronHudState {
  active: boolean;
  hp: number;
  hpMax: number;
  alertId: number;
  aggression: number;
  speed: number;
  tierStreak: number;
}

interface KaijuHudState {
  active: boolean;
  hp: number;
  hpMax: number;
}

interface RoosterHudState {
  alive: boolean;
  hp: number;
  hpMax: number;
  kills: number;
  deaths: number;
  flares: number;
  flaresMax: number;
  alertId: number;
  timeLeft: number;
  downed: boolean;
}

interface NighthawkHudState {
  alive: boolean;
  hp: number;
  hpMax: number;
  kills: number;
  deaths: number;
  flares: number;
  flaresMax: number;
  alertId: number;
  timeLeft: number;
  downed: boolean;
}

interface StarWarsHudState {
  active: boolean;
  outcome: 'active' | 'lost';
  time: number;
  kills: number;
  foesActive: number;
}

const formatMissionTime = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const formatSurvivalTime = (seconds: number) => {
  const safe = Math.max(0, seconds);
  const totalTenths = Math.floor(safe * 10);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
};

const KEYS = Object.keys(DEFAULT_PARAMS) as (keyof typeof DEFAULT_PARAMS)[];

interface LessonOptions {
  stick: boolean;
  crash: boolean;
  armed: boolean;
  hunted: boolean;
  ammo: number;
  missiles: number;
  reload: number;
  flares: boolean;
}

const lessonsFor = (input: string, o: LessonOptions) => {
  const pad = input === 'ps' || input === 'pad';
  const ps = input !== 'pad';
  const touch = input === 'touch';

  const fly: [string, string][] = pad
    ? [
        ['Turn', 'Left stick'],
        ['Climb / dive', o.stick ? 'Stick back climbs, forward dives' : 'Stick forward climbs, back dives'],
        ['Thrusters', `Hold ${ps ? 'R2' : 'RT'}`],
        ['Change view', ps ? '△' : 'Y'],
      ]
    : touch
      ? [
          ['Turn', 'Drag left or right'],
          ['Climb / dive', o.stick ? 'Drag down to climb, up to dive' : 'Drag up to climb, down to dive'],
          ['Thrusters', 'Hold Boost'],
          ['Change view', 'View'],
        ]
      : [
          ['Turn', 'Pointer, or A D / ← →'],
          [
            'Climb / dive',
            o.stick
              ? 'Pointer below the jet climbs, above dives (S / W)'
              : 'Pointer above the jet climbs, below dives (W / S)',
          ],
          ['Thrusters', 'Hold left mouse, or Shift'],
          ['Change view', 'Space'],
        ];

  if (!pad && !touch) fly.push(['Pause', 'P']);

  const tricks: [string, string][] = [
    ['Roll', pad ? (ps ? '✕' : 'A') : touch ? 'Tap' : 'Click'],
    ['Back flip', 'Full climb with thrusters, held'],
    ['Front flip', 'Full dive with thrusters, held. Needs height.'],
    ['Loop, flown for you', pad ? (ps ? 'L1 back · R1 forward' : 'LB back · RB forward') : touch ? 'Loop' : 'Q back · E forward'],
  ];
  if (o.crash) tricks.push(['Eject', 'Hold a dive into the ground, thrusters off']);

  const fight: [string, string][] = [
    ['Cannon', pad ? (ps ? 'Hold □' : 'Hold X') : touch ? 'Hold Gun' : 'Hold right mouse'],
    ['Lock on', 'Keep an enemy ahead until the box turns red'],
    ['Missile', pad ? (ps ? '○' : 'B') : touch ? 'Missile' : 'M'],
  ];
  if (o.flares) fight.push(['Flare set', pad ? (ps ? 'L2' : 'LT') : touch ? 'Flare' : 'F']);
  if (o.hunted) {
    fight.push(['Dodge a missile', 'Roll as the two rings meet']);
    fight.push(['Counter', `Missile straight after a dodge fires three${o.missiles > 0 ? ', and costs none' : ''}`]);
  }
  if (o.ammo > 0 || o.missiles > 0) {
    const load = [
      o.ammo > 0 ? `${Math.round(o.ammo)} rounds` : '',
      o.missiles > 0 ? `${Math.round(o.missiles)} missiles` : '',
    ]
      .filter(Boolean)
      .join(', ');
    fight.push(['Ammo', `${load}. Run out and it takes ${+o.reload.toFixed(1)} s to reload`]);
  }

  const out = [
    { title: 'Fly', rows: fly },
    { title: 'Tricks', rows: tricks },
  ];
  if (o.armed) out.push({ title: 'Fight', rows: fight });
  return out;
};

const FLY: Record<string, 'left' | 'right' | 'up' | 'down' | 'boost'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  TouchBoost: 'boost',
};

const FLY_P1: Record<string, 'left' | 'right' | 'up' | 'down' | 'boost'> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  ShiftLeft: 'boost',
  TouchBoost: 'boost',
};

const FLY_P2: Record<string, 'left' | 'right' | 'up' | 'down' | 'boost'> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ShiftRight: 'boost',
};

interface TutorialStepState {
  id: string;
  group: string;
  index: number;
  count: number;
  progress: number;
  phase: 'active' | 'done' | 'end';
  hint: string;
  view?: ViewMode;
}

interface MpPlayerHud {
  alive: boolean;
  kills: number;
  deaths: number;
  hull: number;
  hullMax: number;
  rounds: number;
  roundsMax: number;
  gunLoad: number;
  missiles: number;
  missilesMax: number;
  missileLoad: number;
  flareLeft: number;
  flareMax: number;
  flareLoad: number;
  view: string;
}

interface MpHudState {
  winner: 0 | 1 | 2;
  goal: number;
  p1: MpPlayerHud;
  p2: MpPlayerHud;
}

const EMPTY_MP_PLAYER: MpPlayerHud = {
  alive: true,
  kills: 0,
  deaths: 0,
  hull: 6,
  hullMax: 6,
  rounds: 0,
  roundsMax: 0,
  gunLoad: 0,
  missiles: 0,
  missilesMax: 0,
  missileLoad: 0,
  flareLeft: 2,
  flareMax: 2,
  flareLoad: 0,
  view: 'top',
};

export interface ControllerCommandHandle {
  detect: () => Promise<{ found: boolean; reason: string }>;
  calibrate: () => void;
  selectDevice: (key: string) => void;
  selectDeviceP2: (key: string) => void;
  swapDevices: () => void;
  focusGame: () => void;
}

export interface FighterJetEjectProps extends Partial<TopGunSettings> {
  cssLandscape?: boolean;
  settingsOpen?: boolean;
  onToggleSettings?: () => void;
  onOpenControllerPanel?: () => void;
  onViewChange?: (view: ViewMode) => void;
  onTimeOfDayChange?: (timeOfDay: TimeOfDay) => void;
  onWeatherChange?: (weather: WeatherEffect) => void;
  onControllerTelemetry?: (telemetry: ControllerTelemetry) => void;
  controllerCommandRef?: React.MutableRefObject<ControllerCommandHandle | null>;
  replayIntroSignal?: number;
}

export default function FighterJetEject({
  pixelSize = 0,
  showHint = true,
  touchControls = 'auto',
  phoneButtonOpacity = 41,
  phoneLsSize = 150,
  padStick = 'left',
  padDeadzone = 0.16,
  padMapping = 'auto',
  sound = true,
  volume = 0.3,
  radio = true,
  music = true,
  musicVolume = 1,
  usmilRadio = true,
  usmilRadioVolume = 1,
  timeCycle = 1.5,
  weatherCycle = 1.8,
  cssLandscape = false,
  settingsOpen = false,
  onToggleSettings,
  onOpenControllerPanel: _onOpenControllerPanel,
  onViewChange,
  onTimeOfDayChange,
  onWeatherChange,
  onControllerTelemetry,
  controllerCommandRef,
  replayIntroSignal = 0,
  ...rest
}: FighterJetEjectProps) {
  const soundRef = useRef<ReturnType<typeof createSound> | null>(null);
  const wake = () => {
    soundRef.current?.unlock();
  };
  const wakeRef = useRef(wake);
  wakeRef.current = wake;

  const [noFire, setNoFire] = useState(false);
  const [fingerScreen, setFingerScreen] = useState(false);

  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) setFingerScreen(true);
  }, []);

  const buttons = touchControls === 'on' || (touchControls === 'auto' && fingerScreen);
  const buttonsRef = useRef(buttons);
  buttonsRef.current = buttons;

  const cssLandscapeRef = useRef(cssLandscape);
  cssLandscapeRef.current = cssLandscape;
  const lsRef = useRef<{ id: number | null; turn: number; climb: number }>({ id: null, turn: 0, climb: 0 });
  const [lsOffset, setLsOffset] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const [touchFlash, setTouchFlash] = useState<Record<string, boolean>>({});
  const phoneAlpha = Math.max(0.05, Math.min(1, Number(phoneButtonOpacity ?? 41) / 100));
  const lsScale = Math.max(0.7, Math.min(2, Number(phoneLsSize ?? 150) / 100));

  const [boosting, setBoosting] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [kills, setKills] = useState(0);
  const killsRef = useRef(0);
  const [deaths, setDeaths] = useState(0);
  const deathsRef = useRef(0);
  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  const [highscore, setHighscore] = useState(0);
  const highscoreRef = useRef(0);

  useEffect(() => {
    try {
      const v = localStorage.getItem('fj-highscore');
      if (v) {
        const parsed = parseInt(v, 10) || 0;
        highscoreRef.current = parsed;
        setHighscore(parsed);
      }
    } catch {
      /* no storage */
    }
  }, []);

  const [roosterKills, setRoosterKills] = useState(0);
  const roosterKillsRef = useRef(0);
  const [roosterDeaths, setRoosterDeaths] = useState(0);
  const roosterDeathsRef = useRef(0);
  const [roosterHull, setRoosterHull] = useState<[number, number]>([0, 6]);
  const roosterHullRef = useRef(-1);
  const [roosterState, setRoosterState] = useState<RoosterHudState>({
    alive: false,
    hp: 0,
    hpMax: 6,
    kills: 0,
    deaths: 0,
    flares: 2,
    flaresMax: 2,
    alertId: 0,
    timeLeft: 0,
    downed: false,
  });
  const roosterSigRef = useRef('');
  const roosterAlertSeenRef = useRef(0);
  const [roosterAlertOpen, setRoosterAlertOpen] = useState(false);
  const roosterAlertTimerRef = useRef<number | null>(null);
  const [nighthawkKills, setNighthawkKills] = useState(0);
  const nighthawkKillsRef = useRef(0);
  const [nighthawkDeaths, setNighthawkDeaths] = useState(0);
  const nighthawkDeathsRef = useRef(0);
  const [nighthawkHull, setNighthawkHull] = useState<[number, number]>([0, 15]);
  const nighthawkHullRef = useRef(-1);
  const [nighthawkState, setNighthawkState] = useState<NighthawkHudState>({
    alive: false,
    hp: 0,
    hpMax: 15,
    kills: 0,
    deaths: 0,
    flares: 2,
    flaresMax: 2,
    alertId: 0,
    timeLeft: 0,
    downed: false,
  });
  const nighthawkSigRef = useRef('');
  const nighthawkAlertSeenRef = useRef(0);
  const [nighthawkAlertOpen, setNighthawkAlertOpen] = useState(false);
  const nighthawkAlertTimerRef = useRef<number | null>(null);
  const [eagleShield, setEagleShield] = useState(false);
  const eagleShieldRef = useRef(false);
  const [eagleState, setEagleState] = useState<EagleShieldHudState>({
    active: false,
    outcome: 'active',
    timeLeft: 300,
    duration: 300,
    kills: 0,
    af1Hull: 25,
    af1HullMax: 25,
    af1Alive: false,
  });
  const eagleSigRef = useRef('');
  const af1HitsRef = useRef(0);
  const af1AlertAtRef = useRef(0);
  const eagleOutcomeAnnouncedRef = useRef<'active' | 'won' | 'lost'>('active');
  const [starWars, setStarWars] = useState(false);
  const starWarsRef = useRef(false);
  const [starWarsState, setStarWarsState] = useState<StarWarsHudState>({
    active: false,
    outcome: 'active',
    time: 0,
    kills: 0,
    foesActive: 3,
  });
  const starWarsSigRef = useRef('');
  const starWarsOutcomeAnnouncedRef = useRef<'active' | 'lost'>('active');
  const [starWarsBestTime, setStarWarsBestTime] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('fj-sw-best-time') || '0');
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const starWarsBestTimeRef = useRef(starWarsBestTime);
  const starWarsBestSavedSecRef = useRef(-1);
  const [starWarsBannerOpen, setStarWarsBannerOpen] = useState(false);
  const starWarsBannerTimerRef = useRef<number | null>(null);
  const triggerStarWarsBanner = () => {
    if (starWarsBannerTimerRef.current !== null) {
      window.clearTimeout(starWarsBannerTimerRef.current);
    }
    setStarWarsBannerOpen(true);
    starWarsBannerTimerRef.current = window.setTimeout(() => {
      starWarsBannerTimerRef.current = null;
      setStarWarsBannerOpen(false);
    }, 5000);
  };
  const [batwingActive, setBatwingActive] = useState(false);
  const batwingRef = useRef(false);
  const [xjetActive, setXjetActive] = useState(false);
  const xjetRef = useRef(false);
  const konamiResetRef = useRef<() => void>(() => {});
  const secretPushRef = useRef<(tok: 'up' | 'down' | 'left' | 'right' | 'b' | 'a' | 'x' | 'rt' | null) => void>(() => {});
  const [starscreamState, setStarscreamState] = useState<StarscreamHudState>({
    active: false,
    hp: 0,
    hpMax: 15,
    alertId: 0,
  });
  const starscreamSigRef = useRef('');
  const starscreamAlertSeenRef = useRef(0);
  const [starscreamAlertOpen, setStarscreamAlertOpen] = useState(false);
  const starscreamAlertTimerRef = useRef<number | null>(null);
  const [megatronState, setMegatronState] = useState<MegatronHudState>({
    active: false,
    hp: 0,
    hpMax: 20,
    alertId: 0,
    aggression: 4,
    speed: 100,
    tierStreak: 25,
  });
  const megatronSigRef = useRef('');
  const megatronAlertSeenRef = useRef(0);
  const [megatronAlertOpen, setMegatronAlertOpen] = useState(false);
  const megatronAlertTimerRef = useRef<number | null>(null);
  const [godzillaState, setGodzillaState] = useState<KaijuHudState>({
    active: false,
    hp: 1000,
    hpMax: 1000,
  });
  const godzillaSigRef = useRef('');
  const [kingKongState, setKingKongState] = useState<KaijuHudState>({
    active: false,
    hp: 200,
    hpMax: 200,
  });
  const kingKongSigRef = useRef('');
  const [soloBountyOpen, setSoloBountyOpen] = useState(false);
  const soloBountyOpenRef = useRef(false);
  const soloConsoleRef = useRef<SoloLaunchConsoleHandle | null>(null);
  const padLaunchHeldRef = useRef(false);
  const keyLaunchHeldRef = useRef(false);
  const triggerSoloBountyPopup = () => {
    if (eagleShieldRef.current || starWarsRef.current || localMpRef.current || onlineModeRef.current !== 'none') {
      soloBountyOpenRef.current = false;
      setSoloBountyOpen(false);
      sceneRef.current?.setSoloPreLaunch(false);
      return;
    }
    padLaunchHeldRef.current = false;
    keyLaunchHeldRef.current = false;
    soloBountyOpenRef.current = true;
    setSoloBountyOpen(true);
    sceneRef.current?.setSoloPreLaunch(true);
  };
  const dismissSoloBountyPopup = (world: SoloWorldId = 'default') => {
    if (!soloBountyOpenRef.current) return;
    soloBountyOpenRef.current = false;
    setSoloBountyOpen(false);
    padLaunchHeldRef.current = false;
    keyLaunchHeldRef.current = false;
    sceneRef.current?.setSoloWorld(world);
    sceneRef.current?.setSoloPreLaunch(false);
    sceneRef.current?.replayIntro();
    wrapRef.current?.focus({ preventScroll: true });
  };
  const dismissSoloBountyRef = useRef(dismissSoloBountyPopup);
  dismissSoloBountyRef.current = dismissSoloBountyPopup;
  const [hull, setHull] = useState<[number, number]>([6, 6]);
  const hullRef = useRef('');
  const hullMaxPrevRef = useRef(6);

  const [ammo, setAmmo] = useState({
    rounds: 0,
    roundsMax: 0,
    gunLoad: 0,
    missiles: 0,
    missilesMax: 0,
    missileLoad: 0,
  });
  const ammoRef = useRef('');

  const [flareState, setFlareState] = useState({ left: 2, max: 2, load: 0 });
  const flareSigRef = useRef('');
  const decoysRef = useRef(0);

  const [note, setNote] = useState<{ n: number; text: string; sub: string } | null>(null);
  const evadesRef = useRef(0);
  const countersRef = useRef(0);
  const noteN = useRef(0);

  const padInputRef = useRef('');
  const [padInput, setPadInput] = useState('');
  const [padName, setPadName] = useState<string | null>(null);
  const [pad2Name, setPad2Name] = useState<string | null>(null);
  const [padStatus, setPadStatus] = useState<ControllerDiagnosticStatus>('waiting');
  const [padNotice, setPadNotice] = useState<string | null>(null);
  const padBusyRef = useRef(false);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);

  const [localMp, setLocalMp] = useState(false);
  const localMpRef = useRef(false);
  const [onlineMode, setOnlineMode] = useState<OnlineMode>('none');
  const onlineModeRef = useRef<OnlineMode>('none');
  const peerManagerRef = useRef<PeerOnlineManager | null>(null);
  const onlineSessionRef = useRef<OnlineClientSession | null>(null);
  const [onlineAlive, setOnlineAlive] = useState(true);
  const onlineAliveRef = useRef(true);
  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(false);
  useEffect(() => {
    onlineLobbyOpenRef.current = onlineLobbyOpen;
  }, [onlineLobbyOpen]);
  const [onlineTab, setOnlineTab] = useState<'host' | 'join'>('host');
  const [onlineCallsign, setOnlineCallsign] = useState(() => {
    try {
      return localStorage.getItem('fj-callsign') || rest.pilotName || 'MAVERICK';
    } catch {
      return rest.pilotName || 'MAVERICK';
    }
  });
  const [onlinePublic, setOnlinePublic] = useState(true);
  const [onlineJoinCode, setOnlineJoinCode] = useState('');
  const [copiedWhat, setCopiedWhat] = useState<'code' | 'link' | null>(null);
  const [onlineRooms, setOnlineRooms] = useState<PublicRoomSummary[]>([]);
  const [onlineRoomsLoading, setOnlineRoomsLoading] = useState(false);
  const [onlineUiStatus, setOnlineUiStatus] = useState<OnlineUiStatus>({
    statusText: '',
    isSearching: false,
    isMigrating: false,
    lastRoomCode: '',
  });
  const [onlineSession, setOnlineSession] = useState<ClientSessionState>(() => ({
    phase: 'idle',
    roomId: '',
    callsign: 'MAVERICK',
    ownPlayerId: 0,
    hostId: 0,
    killGoal: Math.max(1, Math.min(30, Math.round(Number(rest.onlineKillGoal ?? 15)))),
    matchState: 0,
    winnerId: 255,
    pingMs: null,
    rooms: [],
    roster: [],
    killFeed: [],
    config: sanitizeConfig({ killGoal: Math.max(1, Math.min(30, Math.round(Number(rest.onlineKillGoal ?? 15)))) }),
    error: null,
    graceRemainingSec: 0,
    reconnectAttempt: 0,
    isHost: false,
    lastCloseCode: null,
  }));
  const onlinePhaseRef = useRef<ClientSessionState['phase']>('idle');

  const [mpState, setMpState] = useState<MpHudState>({
    winner: 0,
    goal: 15,
    p1: { ...EMPTY_MP_PLAYER },
    p2: { ...EMPTY_MP_PLAYER },
  });
  const mpSigRef = useRef('');

  const padLetGo = (force = false) => {
    if (!padInputRef.current || (!force && padBusyRef.current)) return;
    padInputRef.current = '';
    setPadInput('');
  };
  const padLetGoRef = useRef(padLetGo);
  padLetGoRef.current = padLetGo;

  const heldRef = useRef(new Set<string>());
  const heldP2Ref = useRef(new Set<string>());
  const sendKeysRef = useRef<() => void>(() => {});
  const sendKeysP2Ref = useRef<() => void>(() => {});
  const steerRef = useRef<{ id: number; t: number; x: number; y: number; moved: boolean } | null>(null);

  const params: Record<string, any> = { ...DEFAULT_PARAMS };
  for (const k of KEYS) {
    const v = (rest as Record<string, any>)[k];
    if (v !== undefined && v !== null) params[k] = v;
  }
  if (noFire) params.flameStyle = 'pixel';
  const signature = JSON.stringify(params);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fireRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<ReturnType<typeof createScene> | null>(null);
  const paramsRef = useRef(params);
  const pixelRef = useRef(pixelSize);
  const triggersRef = useRef({ pad: false, mouse: false, touch: false, key1: false, pad2: false, key2: false });
  const soundPropRef = useRef(sound);
  const volumeRef = useRef(volume);
  soundPropRef.current = sound;
  volumeRef.current = volume;
  const radioRef = useRef(radio);
  radioRef.current = radio;
  const musicRef = useRef(music);
  const musicVolumeRef = useRef(musicVolume);
  const usmilRadioRef = useRef(usmilRadio);
  const usmilRadioVolumeRef = useRef(usmilRadioVolume);
  musicRef.current = music;
  musicVolumeRef.current = musicVolume;
  usmilRadioRef.current = usmilRadio;
  usmilRadioVolumeRef.current = usmilRadioVolume;
  const timeCycleRef = useRef(timeCycle);
  timeCycleRef.current = Math.max(0, Number(timeCycle ?? 1.5));
  const timeCycleElapsedRef = useRef(0);
  const weatherCycleRef = useRef(weatherCycle);
  weatherCycleRef.current = Math.max(0, Number(weatherCycle ?? 1.8));
  const weatherCycleElapsedRef = useRef(0);
  const padOptsRef = useRef<GamepadReadOptions>({
    stick: padStick,
    deadzone: padDeadzone,
    mapping: padMapping,
  });
  padOptsRef.current = { stick: padStick, deadzone: padDeadzone, mapping: padMapping };
  const scaleRef = useRef(4);
  const layoutRef = useRef<() => void>(() => {});
  const refreshRenderRef = useRef<() => void>(() => {});
  const onToggleSettingsRef = useRef(onToggleSettings);
  onToggleSettingsRef.current = onToggleSettings;
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const onTimeOfDayChangeRef = useRef(onTimeOfDayChange);
  onTimeOfDayChangeRef.current = onTimeOfDayChange;
  const onWeatherChangeRef = useRef(onWeatherChange);
  onWeatherChangeRef.current = onWeatherChange;
  const onTelemetryRef = useRef(onControllerTelemetry);
  onTelemetryRef.current = onControllerTelemetry;
  const lastViewRef = useRef<string>(params.view);

  const [intel, setIntel] = useState(false);
  const intelRef = useRef(false);
  const [playerModel, setPlayerModel] = useState<JetModelId>(() => {
    try {
      const saved = localStorage.getItem('fj-jet-model') as JetModelId | null;
      if (saved && JET_MODEL_OPTIONS.some((m) => m.id === saved)) return saved;
    } catch {
      /* ignore storage errors */
    }
    return 'sr71';
  });
  const playerModelRef = useRef<JetModelId>(playerModel);
  playerModelRef.current = playerModel;
  const selectPlayerModel = (next: JetModelId) => {
    playerModelRef.current = next;
    setPlayerModel(next);
    try {
      localStorage.setItem('fj-jet-model', next);
    } catch {
      /* ignore storage errors */
    }
    sceneRef.current?.setPlayerModel(next);
  };
  const transformJet = () => {
    const s = sceneRef.current;
    if (!s || menuRef.current || pausedRef.current || soloBountyOpenRef.current || onlineLobbyOpenRef.current || intelRef.current) return;
    const idx = JET_MODEL_OPTIONS.findIndex((m) => m.id === playerModelRef.current);
    const nextOption = JET_MODEL_OPTIONS[(idx + 1) % JET_MODEL_OPTIONS.length];
    const transformed = s.transformPlayerModel(nextOption.id);
    if (!transformed) return;
    playerModelRef.current = transformed;
    setPlayerModel(transformed);
    try {
      localStorage.setItem('fj-jet-model', transformed);
    } catch {
      /* ignore storage errors */
    }
    const label = JET_MODEL_OPTIONS.find((m) => m.id === transformed)?.label ?? nextOption.label;
    setNote({ n: ++noteN.current, text: 'TRANSFORM', sub: label });
  };
  const transformJetRef = useRef(transformJet);
  transformJetRef.current = transformJet;
  const hasStartedModeRef = useRef(false);
  const [menu, setMenu] = useState(true);
  const menuRef = useRef(true);

  const [resultIndex, setResultIndex] = useState(0);
  const resultIndexRef = useRef(0);
  const setResultIndexSync = (next: number | ((prev: number) => number)) => {
    const val = typeof next === 'function' ? next(resultIndexRef.current) : next;
    resultIndexRef.current = val;
    setResultIndex(val);
  };
  const mpWinnerPrevRef = useRef(0);
  const navRepeatRef = useRef<{ dir: -1 | 0 | 1; nextAt: number }>({ dir: 0, nextAt: 0 });
  const menuNavRepeatRef = useRef<{ dir: MenuNavDirection | null; nextAt: number }>({ dir: null, nextAt: 0 });
  const menuConsoleRef = useRef<GameMenuConsoleHandle | null>(null);
  const onlineLobbyOpenRef = useRef(false);

  const [lessonFor, setLessonFor] = useState('pointer');

  const openIntel = (open: boolean) => {
    if (open === intelRef.current) return;
    intelRef.current = open;
    setIntel(open);
    if (open) {
      setLessonFor(padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer'));
      triggersRef.current.mouse = false;
      triggersRef.current.touch = false;
      setShooting(false);
      sceneRef.current?.setFire(false);
      sceneRef.current?.pointerLeave();
    }
    wrapRef.current?.focus({ preventScroll: true });
  };
  const openIntelRef = useRef(openIntel);
  openIntelRef.current = openIntel;

  const [paused, setPaused] = useState(true);
  const pausedRef = useRef(true);
  const togglePause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    triggersRef.current.mouse = false;
    triggersRef.current.touch = false;
    triggersRef.current.pad = false;
    triggersRef.current.key1 = false;
    triggersRef.current.pad2 = false;
    triggersRef.current.key2 = false;
    setShooting(false);
    sceneRef.current?.setFire(false);
    sceneRef.current?.setFireP2(false);
    sceneRef.current?.pointerLeave();
    heldRef.current.clear();
    heldP2Ref.current.clear();
    lsRef.current = { id: null, turn: 0, climb: 0 };
    setLsOffset({ x: 0, y: 0, active: false });
    setTouchFlash({});
    sendKeysRef.current();
    sendKeysP2Ref.current();
    soundRef.current?.pause(next || document.hidden);
    wrapRef.current?.focus({ preventScroll: true });
  };
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;

  const openMenu = () => {
    if (menuRef.current) return;
    menuNavRepeatRef.current = { dir: null, nextAt: 0 };
    menuRef.current = true;
    setMenu(true);
    if (!pausedRef.current) togglePauseRef.current();
  };
  const closeMenu = (resume = true) => {
    if (!menuRef.current) return;
    menuRef.current = false;
    setMenu(false);
    if (resume && pausedRef.current) togglePauseRef.current();
  };
  const openMenuRef = useRef(openMenu);
  openMenuRef.current = openMenu;
  const closeMenuRef = useRef(closeMenu);
  closeMenuRef.current = closeMenu;

  const syncMpHudNow = () => {
    const sc = sceneRef.current;
    if (!sc || !sc.isMp) return;
    const m = sc.mp;
    setMpState({
      winner: m.winner as 0 | 1 | 2,
      goal: m.goal,
      p1: {
        alive: m.p1.alive,
        kills: m.p1.kills,
        deaths: m.p1.deaths,
        hull: m.p1.hull,
        hullMax: m.p1.hullMax,
        rounds: m.p1.ammo.rounds,
        roundsMax: m.p1.ammo.roundsMax,
        gunLoad: Math.ceil(m.p1.ammo.gunLoad * 20) / 20,
        missiles: m.p1.ammo.missiles,
        missilesMax: m.p1.ammo.missilesMax,
        missileLoad: Math.ceil(m.p1.ammo.missileLoad * 20) / 20,
        flareLeft: m.p1.flareState.left,
        flareMax: m.p1.flareState.max,
        flareLoad: Math.ceil(m.p1.flareState.load * 20) / 20,
        view: m.p1.view,
      },
      p2: {
        alive: m.p2.alive,
        kills: m.p2.kills,
        deaths: m.p2.deaths,
        hull: m.p2.hull,
        hullMax: m.p2.hullMax,
        rounds: m.p2.ammo.rounds,
        roundsMax: m.p2.ammo.roundsMax,
        gunLoad: Math.ceil(m.p2.ammo.gunLoad * 20) / 20,
        missiles: m.p2.ammo.missiles,
        missilesMax: m.p2.ammo.missilesMax,
        missileLoad: Math.ceil(m.p2.ammo.missileLoad * 20) / 20,
        flareLeft: m.p2.flareState.left,
        flareMax: m.p2.flareState.max,
        flareLoad: Math.ceil(m.p2.flareState.load * 20) / 20,
        view: m.p2.view,
      },
    });
  };

  const syncEagleHudNow = () => {
    const sc = sceneRef.current;
    if (!sc) return;
    const es = sc.eagleState;
    setEagleState({
      active: es.active,
      outcome: es.outcome as 'active' | 'won' | 'lost',
      timeLeft: es.timeLeft,
      duration: es.duration,
      kills: es.kills,
      af1Hull: es.af1Hull,
      af1HullMax: es.af1HullMax,
      af1Alive: es.af1Alive,
    });
  };

  const syncStarWarsHudNow = () => {
    const sc = sceneRef.current;
    if (!sc) return;
    const sw = sc.starWarsState;
    setStarWarsState({
      active: sw.active,
      outcome: sw.outcome as 'active' | 'lost',
      time: sw.time,
      kills: sw.kills,
      foesActive: sw.foesActive,
    });
  };

  const resetModeHudAndInputs = () => {
    tutorialRef.current?.stop();
    openIntelRef.current(false);
    heldRef.current.clear();
    heldP2Ref.current.clear();
    triggersRef.current.mouse = false;
    triggersRef.current.touch = false;
    triggersRef.current.key1 = false;
    triggersRef.current.key2 = false;
    triggersRef.current.pad = false;
    triggersRef.current.pad2 = false;
    padBusyRef.current = false;
    steerRef.current = null;
    lsRef.current = { id: null, turn: 0, climb: 0 };
    setLsOffset({ x: 0, y: 0, active: false });
    setTouchFlash({});
    setBoosting(false);
    setShooting(false);
    sceneRef.current?.setFire(false);
    sceneRef.current?.setFireP2(false);
    sceneRef.current?.pointerLeave();
    sendKeysRef.current();
    sendKeysP2Ref.current();
    killsRef.current = -1;
    deathsRef.current = -1;
    streakRef.current = -1;
    roosterKillsRef.current = -1;
    roosterDeathsRef.current = -1;
    roosterHullRef.current = -1;
    roosterSigRef.current = '';
    if (roosterAlertTimerRef.current !== null) {
      window.clearTimeout(roosterAlertTimerRef.current);
      roosterAlertTimerRef.current = null;
    }
    setRoosterAlertOpen(false);
    setRoosterState((prev) => ({ ...prev, alive: false, hp: 0, kills: 0, deaths: 0, timeLeft: 0, downed: false }));
    setRoosterKills(0);
    setRoosterDeaths(0);
    setRoosterHull([0, 8]);
    nighthawkKillsRef.current = -1;
    nighthawkDeathsRef.current = -1;
    nighthawkHullRef.current = -1;
    nighthawkSigRef.current = '';
    if (nighthawkAlertTimerRef.current !== null) {
      window.clearTimeout(nighthawkAlertTimerRef.current);
      nighthawkAlertTimerRef.current = null;
    }
    setNighthawkAlertOpen(false);
    setNighthawkState((prev) => ({ ...prev, alive: false, hp: 0, kills: 0, deaths: 0, timeLeft: 0, downed: false }));
    setNighthawkKills(0);
    setNighthawkDeaths(0);
    setNighthawkHull([0, 15]);
    eagleSigRef.current = '';
    af1HitsRef.current = 0;
    af1AlertAtRef.current = 0;
    eagleOutcomeAnnouncedRef.current = 'active';
    starWarsSigRef.current = '';
    starWarsOutcomeAnnouncedRef.current = 'active';
    starWarsBestSavedSecRef.current = -1;
    if (starWarsBannerTimerRef.current !== null) {
      window.clearTimeout(starWarsBannerTimerRef.current);
      starWarsBannerTimerRef.current = null;
    }
    setStarWarsBannerOpen(false);
    batwingRef.current = false;
    setBatwingActive(false);
    xjetRef.current = false;
    setXjetActive(false);
    if (starscreamAlertTimerRef.current !== null) {
      window.clearTimeout(starscreamAlertTimerRef.current);
      starscreamAlertTimerRef.current = null;
    }
    starscreamSigRef.current = '';
    setStarscreamAlertOpen(false);
    setStarscreamState((prev) => (prev.active ? { ...prev, active: false, hp: 0 } : prev));
    if (megatronAlertTimerRef.current !== null) {
      window.clearTimeout(megatronAlertTimerRef.current);
      megatronAlertTimerRef.current = null;
    }
    megatronSigRef.current = '';
    setMegatronAlertOpen(false);
    setMegatronState((prev) => (prev.active ? { ...prev, active: false, hp: 0 } : prev));
    godzillaSigRef.current = '';
    setGodzillaState((prev) => (prev.active ? { ...prev, active: false, hp: 0 } : prev));
    kingKongSigRef.current = '';
    setKingKongState((prev) => (prev.active ? { ...prev, active: false, hp: 0 } : prev));
    soloBountyOpenRef.current = false;
    setSoloBountyOpen(false);
    padLaunchHeldRef.current = false;
    keyLaunchHeldRef.current = false;
    sceneRef.current?.setSoloPreLaunch(false);
    hullRef.current = '';
    hullMaxPrevRef.current = 6;
    ammoRef.current = '';
    flareSigRef.current = '';
    decoysRef.current = 0;
    evadesRef.current = 0;
    countersRef.current = 0;
    mpSigRef.current = '';
    setNote(null);
  };

  const finishModeSwitch = () => {
    const sc = sceneRef.current;
    if (sc) {
      lastViewRef.current = sc.view;
      onViewChangeRef.current?.(sc.view as ViewMode);
    }
    refreshRenderRef.current();
    closeMenu(true);
    if (pausedRef.current) togglePauseRef.current();
    wrapRef.current?.focus({ preventScroll: true });
    requestAnimationFrame(() => wrapRef.current?.focus({ preventScroll: true }));
  };

  const enterJetfire = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    if (onlineModeRef.current !== 'none' || onlineSessionRef.current?.snapshot.roomId) {
      onlineSessionRef.current?.leave();
    }
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    setOnlineLobbyOpen(false);
    localMpRef.current = false;
    setLocalMp(false);
    eagleShieldRef.current = false;
    setEagleShield(false);
    starWarsRef.current = false;
    setStarWars(false);
    soundRef.current?.setDual(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setPlayerModel(playerModelRef.current);
      sc.setSoloWorld('default');
      if (sc.onlineMode !== 'none') sc.setOnlineMode('none', undefined);
      if (sc.localMp) sc.setLocalMp(false);
      if (sc.eagleShield) sc.setEagleShield(false);
      if (sc.starWars) sc.setStarWars(false);
      sc.replayIntro();
    }
    finishModeSwitch();
    triggerSoloBountyPopup();
  };

  const enterEagleShield = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    if (onlineModeRef.current !== 'none' || onlineSessionRef.current?.snapshot.roomId) {
      onlineSessionRef.current?.leave();
    }
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    setOnlineLobbyOpen(false);
    localMpRef.current = false;
    setLocalMp(false);
    starWarsRef.current = false;
    setStarWars(false);
    soundRef.current?.setDual(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setPlayerModel(playerModelRef.current);
      sc.setEagleShield(true);
    }
    eagleShieldRef.current = true;
    setEagleShield(true);
    syncEagleHudNow();
    finishModeSwitch();
  };

  const exitEagleShield = () => {
    enterJetfire();
  };

  const enterStarWars = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    if (onlineModeRef.current !== 'none' || onlineSessionRef.current?.snapshot.roomId) {
      onlineSessionRef.current?.leave();
    }
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    setOnlineLobbyOpen(false);
    localMpRef.current = false;
    setLocalMp(false);
    eagleShieldRef.current = false;
    setEagleShield(false);
    soundRef.current?.setDual(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setStarWars(true);
    }
    starWarsRef.current = true;
    setStarWars(true);
    syncStarWarsHudNow();
    triggerStarWarsBanner();
    finishModeSwitch();
  };

  const exitStarWars = () => {
    enterJetfire();
  };

  const enterLocalMp = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    eagleShieldRef.current = false;
    setEagleShield(false);
    starWarsRef.current = false;
    setStarWars(false);
    if (onlineModeRef.current !== 'none' || onlineSessionRef.current?.snapshot.roomId) {
      onlineSessionRef.current?.leave();
    }
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    setOnlineLobbyOpen(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setPlayerModel(playerModelRef.current);
      if (sc.localMp) sc.resetMpMatch();
      else sc.setLocalMp(true);
    }
    soundRef.current?.setDual(true);
    localMpRef.current = true;
    setLocalMp(true);
    syncMpHudNow();
    finishModeSwitch();
  };

  const exitLocalMp = () => {
    enterJetfire();
  };

  const rematchLocalMp = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    sceneRef.current?.setPlayerModel(playerModelRef.current);
    sceneRef.current?.resetMpMatch();
    syncMpHudNow();
    finishModeSwitch();
  };

  const refreshOnlineRooms = async () => {
    const pm = peerManagerRef.current;
    if (!pm) return;
    setOnlineRoomsLoading(true);
    try {
      const list = await pm.listPublicRooms();
      setOnlineRooms(list);
    } finally {
      setOnlineRoomsLoading(false);
    }
  };
  const refreshOnlineRoomsRef = useRef(refreshOnlineRooms);
  refreshOnlineRoomsRef.current = refreshOnlineRooms;

  const openOnlineLobby = (tab?: 'host' | 'join') => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    if (tab) setOnlineTab(tab);
    setOnlineLobbyOpen(true);
    if (menuRef.current) {
      menuRef.current = false;
      setMenu(false);
    }
    if (!pausedRef.current && onlineModeRef.current === 'none') {
      togglePauseRef.current();
    }
    if (onlineModeRef.current === 'none') {
      void refreshOnlineRoomsRef.current();
    }
  };

  const leaveOnlineMatch = (toSolo = true) => {
    wakeRef.current();
    resetModeHudAndInputs();
    eagleShieldRef.current = false;
    setEagleShield(false);
    starWarsRef.current = false;
    setStarWars(false);
    onlineSessionRef.current?.leave();
    peerManagerRef.current?.leaveRoom();
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    onlineAliveRef.current = true;
    setOnlineAlive(true);
    setOnlineLobbyOpen(false);
    const sc = sceneRef.current;
    if (sc) sc.setOnlineMode('none', undefined);
    soundRef.current?.setDual(false);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      /* ignore */
    }
    if (toSolo) {
      finishModeSwitch();
      triggerSoloBountyPopup();
    }
  };

  const prepareOnlineModeSwitch = (fallbackCallsign: string) => {
    wakeRef.current();
    eagleShieldRef.current = false;
    setEagleShield(false);
    if (starWarsRef.current) {
      sceneRef.current?.setStarWars(false);
      starWarsRef.current = false;
      setStarWars(false);
    }
    if (localMpRef.current) {
      sceneRef.current?.setLocalMp(false);
      localMpRef.current = false;
      setLocalMp(false);
      soundRef.current?.setDual(false);
    }
    const clean = onlineCallsign.trim().toUpperCase().slice(0, 16) || fallbackCallsign;
    setOnlineCallsign(clean);
    try {
      localStorage.setItem('fj-callsign', clean);
    } catch {
      /* ignore */
    }
    if (onlineSessionRef.current?.snapshot.roomId || onlineSessionRef.current?.snapshot.phase !== 'idle') {
      onlineSessionRef.current?.leave();
    }
    return clean;
  };

  const quickPlayOnline = () => {
    const clean = prepareOnlineModeSwitch('PILOT');
    const killGoal = Math.max(1, Math.min(30, Math.round(Number(paramsRef.current.onlineKillGoal ?? 15))));
    peerManagerRef.current?.prepareQuickPlay({
      callsign: clean,
      killGoal,
    });
    onlineSessionRef.current?.joinRoom('QUICKPLAY', clean);
  };

  const hostOnlineRoom = () => {
    const clean = prepareOnlineModeSwitch('HOST');
    const killGoal = Math.max(1, Math.min(30, Math.round(Number(paramsRef.current.onlineKillGoal ?? 15))));
    peerManagerRef.current?.prepareHost({
      callsign: clean,
      isPublic: onlinePublic,
      killGoal,
    });
    onlineSessionRef.current?.createRoom({
      callsign: clean,
      isPublic: onlinePublic,
      killGoal,
    });
  };

  const joinOnlineRoom = (codeOverride?: string) => {
    const targetCode = (codeOverride ?? onlineJoinCode).trim().toUpperCase();
    if (!targetCode) return;
    if (codeOverride) setOnlineJoinCode(targetCode);
    const clean = prepareOnlineModeSwitch('WINGMAN');
    peerManagerRef.current?.prepareJoin(targetCode, clean);
    onlineSessionRef.current?.joinRoom(targetCode, clean);
  };

  const rematchOnline = () => {
    if (!onlineSessionRef.current?.snapshot.isHost) return;
    wakeRef.current();
    resetModeHudAndInputs();
    onlineSessionRef.current?.rematch();
    finishModeSwitch();
  };

  const copyOnlineInvite = async (kind: 'code' | 'link') => {
    const code = onlineSession.roomId;
    if (!code) return;
    const text =
      kind === 'code'
        ? code
        : (() => {
            const u = new URL(window.location.href);
            u.searchParams.set('room', code);
            return u.toString();
          })();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhat(kind);
      window.setTimeout(() => setCopiedWhat((c) => (c === kind ? null : c)), 1600);
    } catch {
      /* ignore clipboard errors in headless/unfocused frames */
    }
  };

  const queueOnlineAction = (bits: number, localSound?: 'roll') => {
    if (onlineModeRef.current !== 'server') return false;
    onlineSessionRef.current?.queueOneShot(bits);
    if (localSound === 'roll' && onlineAliveRef.current) {
      soundRef.current?.play('roll', 0);
    }
    return true;
  };

  const syncOnlineRef = useRef({
    onEnteredRoom: (_cfg: WorldConfig) => {},
  });
  syncOnlineRef.current.onEnteredRoom = (cfg: WorldConfig) => {
    wakeRef.current();
    resetModeHudAndInputs();
    eagleShieldRef.current = false;
    setEagleShield(false);
    starWarsRef.current = false;
    setStarWars(false);
    localMpRef.current = false;
    setLocalMp(false);
    onlineModeRef.current = 'server';
    setOnlineMode('server');
    onlineAliveRef.current = true;
    setOnlineAlive(true);
    setOnlineLobbyOpen(false);
    soundRef.current?.setDual(false);
    soundRef.current?.setUsmilRadioActive(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setOnlineMode('server', cfg);
    }
    finishModeSwitch();
  };

  const resultMenuItems =
    onlineMode !== 'none' && onlineSession.phase === 'ended'
      ? [
          ...(onlineSession.isHost ? [{ label: 'Rematch', action: () => rematchOnline() }] : []),
          { label: 'Leave Match', action: () => leaveOnlineMatch(true) },
        ]
      : localMp && mpState.winner !== 0
        ? [
            { label: 'Rematch', action: () => rematchLocalMp() },
            { label: 'JETFIRE', action: () => exitLocalMp() },
            { label: 'Menu', action: () => openMenu() },
          ]
        : eagleShield && (eagleState.outcome === 'won' || eagleState.outcome === 'lost')
          ? [
              { label: 'Play Again', action: () => enterEagleShield() },
              { label: 'JETFIRE', action: () => exitEagleShield() },
              { label: 'Menu', action: () => openMenu() },
            ]
          : starWars && starWarsState.outcome === 'lost'
            ? [
                { label: 'Play Again', action: () => enterStarWars() },
                { label: 'JETFIRE', action: () => exitStarWars() },
                { label: 'Menu', action: () => openMenu() },
              ]
            : [];
  const resultMenuItemsRef = useRef(resultMenuItems);
  resultMenuItemsRef.current = resultMenuItems;
  const leaveOnlineMatchRef = useRef(leaveOnlineMatch);
  leaveOnlineMatchRef.current = leaveOnlineMatch;

  const tutorialRef = useRef<ReturnType<typeof createTutorial> | null>(null);
  const [step, setStep] = useState<TutorialStepState | null>(null);
  const flyerNow = () => padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer');

  const runTutorial = (run: boolean) => {
    const t = tutorialRef.current;
    if (!t || run === t.on) return;
    if (run) {
      openIntelRef.current(false);
      t.setFlyer(flyerNow());
      t.start({ armed: paramsRef.current.weapons, crash: paramsRef.current.crash });
    } else t.stop();
    wrapRef.current?.focus({ preventScroll: true });
  };
  const runTutorialRef = useRef(runTutorial);
  runTutorialRef.current = runTutorial;

  const enterTutorialFromMenu = () => {
    wakeRef.current();
    hasStartedModeRef.current = true;
    resetModeHudAndInputs();
    if (onlineModeRef.current !== 'none' || onlineSessionRef.current?.snapshot.roomId) {
      onlineSessionRef.current?.leave();
    }
    onlineModeRef.current = 'none';
    setOnlineMode('none');
    setOnlineLobbyOpen(false);
    localMpRef.current = false;
    setLocalMp(false);
    eagleShieldRef.current = false;
    setEagleShield(false);
    starWarsRef.current = false;
    setStarWars(false);
    soundRef.current?.setDual(false);
    const sc = sceneRef.current;
    if (sc) {
      sc.setPlayerModel(playerModelRef.current);
      if (sc.onlineMode !== 'none') sc.setOnlineMode('none', undefined);
      if (sc.localMp) sc.setLocalMp(false);
      if (sc.eagleShield) sc.setEagleShield(false);
      if (sc.starWars) sc.setStarWars(false);
      sc.setSoloPreLaunch(false);
      sc.replayIntro();
    }
    finishModeSwitch();
    runTutorialRef.current(true);
  };

  const skipStep = () => {
    tutorialRef.current?.skip();
    wrapRef.current?.focus({ preventScroll: true });
  };

  paramsRef.current = params;
  pixelRef.current = pixelSize;

  useEffect(() => {
    if (replayIntroSignal > 0) {
      sceneRef.current?.replayIntro();
      if (!eagleShieldRef.current && !starWarsRef.current && !localMpRef.current && onlineModeRef.current === 'none') {
        triggerSoloBountyPopup();
      } else if (starWarsRef.current) {
        triggerStarWarsBanner();
      }
    }
  }, [replayIntroSignal]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scene = createScene(paramsRef.current);
    scene.setPlayerModel(playerModelRef.current);
    sceneRef.current = scene;

    const noise = createSound();
    noise.setOn(soundPropRef.current);
    noise.setVolume(volumeRef.current);
    noise.setRadio(radioRef.current);
    noise.setMusicOn(musicRef.current);
    noise.setMusicVolume(musicVolumeRef.current);
    noise.setUsmilRadioOn(usmilRadioRef.current);
    noise.setUsmilRadioVolume(usmilRadioVolumeRef.current);
    noise.setUsmilRadioActive(
      !scene.localMp && onlineModeRef.current === 'none' && !scene.eagleShield && !scene.starWars
    );
    noise.setMusicUrl(
      scene.starWars
        ? STARWARS_BGM_URL
        : scene.batwing
          ? BATWING_BGM_URL
          : scene.xjet
            ? XMEN_BGM_URL
            : DEFAULT_BGM_URL
    );
    soundRef.current = noise;

    const tutor = createTutorial(scene, {
      change: (nextStep: TutorialStepState | null) => setStep(nextStep),
      chime: (n: number) => noise.chime(n),
    });
    tutorialRef.current = tutor;

    const peerManager = new PeerOnlineManager();
    peerManagerRef.current = peerManager;
    const unsubPeerStatus = peerManager.subscribeStatus((st) => {
      setOnlineUiStatus(st);
    });

    const session = new OnlineClientSession({
      transport: peerManager,
      persistSession: false,
      onRoomConfig: (cfg) => {
        scene.setOnlineMode('server', cfg);
        refreshRenderRef.current();
      },
      onStateChange: (snap) => {
        const prevPhase = onlinePhaseRef.current;
        onlinePhaseRef.current = snap.phase;
        setOnlineSession(snap);
        if (snap.phase === 'playing' || snap.phase === 'ended') {
          if (onlineModeRef.current !== 'server') {
            syncOnlineRef.current.onEnteredRoom(snap.config);
          }
          if (snap.phase === 'ended' && prevPhase !== 'ended') {
            setResultIndexSync(0);
          }
        } else if (snap.phase === 'idle' || snap.phase === 'lobby') {
          if (onlineModeRef.current === 'server') {
            onlineModeRef.current = 'none';
            setOnlineMode('none');
            onlineAliveRef.current = true;
            setOnlineAlive(true);
            scene.setOnlineMode('none', undefined);
            scene.setParams(paramsRef.current);
            soundRef.current?.setDual(false);
            if (snap.error) {
              setOnlineLobbyOpen(true);
              if (!pausedRef.current) togglePauseRef.current();
            }
          }
        }
      },
    });
    onlineSessionRef.current = session;

    const onHide = () => {
      noise.setTabHidden(document.hidden);
      if (!document.hidden) session.resetClock();
    };
    document.addEventListener('visibilitychange', onHide);

    // Auto-join if launched with ?room=CODE invite URL via PeerJS P2P; otherwise boot into Startup Menu UI
    let bootingOnline = false;
    try {
      const inviteCode = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
      if (inviteCode) {
        bootingOnline = true;
        hasStartedModeRef.current = true;
        menuRef.current = false;
        setMenu(false);
        setOnlineTab('join');
        setOnlineJoinCode(inviteCode);
        setOnlineLobbyOpen(true);
        const nick = (localStorage.getItem('fj-callsign') || paramsRef.current.pilotName || 'WINGMAN')
          .trim()
          .toUpperCase()
          .slice(0, 16) || 'WINGMAN';
        peerManager.prepareJoin(inviteCode, nick);
        session.joinRoom(inviteCode, nick);
      }
    } catch {
      /* ignore URL parsing errors */
    }
    if (!bootingOnline) {
      menuRef.current = true;
      setMenu(true);
      pausedRef.current = true;
      setPaused(true);
      noise.pause(true);
    } else {
      noise.pause(pausedRef.current || document.hidden);
    }

    let image: ImageData | null = null;
    const fire = fireRef.current;
    let layer: ReturnType<typeof createFlameLayer> | null = null;
    let fireDead = false;
    const onFireLost = (e: Event) => {
      e.preventDefault();
      layer = null;
      fireDead = true;
      setNoFire(true);
    };
    fire?.addEventListener('webglcontextlost', onFireLost);

    const layout = () => {
      const cw = wrap.clientWidth;
      const ch = wrap.clientHeight;
      if (!cw || !ch) return;
      const auto = Math.min(12, Math.max(2, Math.round(Math.sqrt((cw * ch) / 100000))));
      const px = pixelRef.current > 0 ? Math.round(pixelRef.current) : auto;
      const lw = Math.ceil(cw / px);
      const lh = Math.ceil(ch / px);
      if (canvas.width !== lw || canvas.height !== lh) {
        canvas.width = lw;
        canvas.height = lh;
        scene.resize(lw, lh);
        image = null;
      }
      canvas.style.width = lw * px + 'px';
      canvas.style.height = lh * px + 'px';
      canvas.style.left = Math.round((cw - lw * px) / 2) + 'px';
      canvas.style.top = Math.round((ch - lh * px) / 2) + 'px';
      if (fire) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const fw = Math.round(lw * px * dpr);
        const fh = Math.round(lh * px * dpr);
        if (fire.width !== fw || fire.height !== fh) {
          fire.width = fw;
          fire.height = fh;
        }
        fire.style.width = canvas.style.width;
        fire.style.height = canvas.style.height;
        fire.style.left = canvas.style.left;
        fire.style.top = canvas.style.top;
      }
      scaleRef.current = px;
    };
    layoutRef.current = layout;
    layout();

    refreshRenderRef.current = () => {
      image = null;
      layout();
      if (!scene.width || !scene.height) return;
      const bytesNow = scene.render();
      image = new ImageData(bytesNow as ImageDataArray, scene.width, scene.height);
      ctx.putImageData(image, 0, 0);
      const flamesNow = scene.flames;
      if (fire && flamesNow.count > 0 && !layer && !fireDead) {
        layer = createFlameLayer(fire);
        if (!layer) {
          fireDead = true;
          setNoFire(true);
        }
      }
      if (fire && layer) layer.draw(flamesNow.count, flamesNow.data, fire.width / scene.width, performance.now() / 1000);
    };

    const ro = new ResizeObserver(layout);
    ro.observe(wrap);

    let raf = 0;
    let last = performance.now();
    const triggers = triggersRef.current;
    triggers.pad = false;
    triggers.mouse = false;
    triggers.touch = false;
    triggers.key1 = false;
    triggers.pad2 = false;
    triggers.key2 = false;

    const padManager = createGamepadManager();
    let lastTelemetrySig = '';
    let lastStatusRef: ControllerDiagnosticStatus = 'waiting';

    const pad = {
      turn: 0,
      climb: 0,
      thrust: 0,
      roll: false,
      gun: false,
      missile: false,
      view: false,
      flare: false,
      back: false,
      fwd: false,
      menu: false,
      train: false,
      skip: false,
      up: false,
      down: false,
      left: false,
      right: false,
    };

    const pad2 = {
      turn: 0,
      climb: 0,
      thrust: 0,
      roll: false,
      gun: false,
      missile: false,
      view: false,
      flare: false,
      back: false,
      fwd: false,
      menu: false,
      up: false,
      down: false,
      left: false,
      right: false,
    };

    const padTakes = (kind: string, name?: string) => {
      if (name !== undefined) setPadName((prev) => (prev === name ? prev : name));
      if (padInputRef.current === kind) return;
      padInputRef.current = kind;
      setPadInput(kind);
    };

    const emitTelemetry = (t: ControllerTelemetry) => {
      if (t.status !== lastStatusRef) {
        lastStatusRef = t.status;
        setPadStatus(t.status);
      }
      const sig = [
        t.status,
        t.source,
        t.hasFocus ? 1 : 0,
        t.permissionBlocked ? 1 : 0,
        t.activeKey ?? '',
        t.selectedKey,
        t.p2Key ?? '',
        t.p2Name ?? '',
        t.selectedP2Key,
        t.devices.map((d) => `${d.key}:${d.id}`).join(','),
        Math.round(t.stickX * 20),
        Math.round(t.stickY * 20),
        Math.round(t.thrust * 20),
        Math.round(t.flare * 20),
        t.activeButtons.join(','),
      ].join('|');
      if (sig !== lastTelemetrySig) {
        lastTelemetrySig = sig;
        onTelemetryRef.current?.(t);
      }
    };

    if (controllerCommandRef) {
      controllerCommandRef.current = {
        detect: async () => {
          wrapRef.current?.focus({ preventScroll: true });
          const res = await padManager.detect();
          setPadNotice(res.reason);
          const { telemetry } = padManager.pollDual(padOptsRef.current, localMpRef.current);
          emitTelemetry(telemetry);
          return res;
        },
        calibrate: () => {
          padManager.calibrate();
          setPadNotice('Neutral stick center calibrated.');
        },
        selectDevice: (key: string) => {
          padManager.selectDevice(key);
        },
        selectDeviceP2: (key: string) => {
          padManager.selectDeviceP2(key);
        },
        swapDevices: () => {
          padManager.swapDevices();
          const { telemetry } = padManager.pollDual(padOptsRef.current, localMpRef.current);
          emitTelemetry(telemetry);
        },
        focusGame: () => {
          wrapRef.current?.focus({ preventScroll: true });
        },
      };
    }

    type SecretToken = 'up' | 'down' | 'left' | 'right' | 'b' | 'a' | 'x' | 'rt';
    const KONAMI_SEQ: readonly SecretToken[] = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];
    const BATWING_ALT_SEQ: readonly SecretToken[] = ['rt', 'b', 'rt', 'x', 'rt', 'b', 'b'];
    const XJET_SEQ: readonly SecretToken[] = ['a', 'b', 'a', 'x', 'a', 'b', 'b'];
    const konamiBuf: SecretToken[] = [];
    const batwingAltBuf: SecretToken[] = [];
    const xjetBuf: SecretToken[] = [];
    let konamiLastAt = 0;
    let batwingAltLastAt = 0;
    let xjetLastAt = 0;
    const resetKonami = () => {
      konamiBuf.length = 0;
      konamiLastAt = 0;
    };
    const resetBatwingAlt = () => {
      batwingAltBuf.length = 0;
      batwingAltLastAt = 0;
    };
    const resetXjet = () => {
      xjetBuf.length = 0;
      xjetLastAt = 0;
    };
    konamiResetRef.current = () => {
      resetKonami();
      resetBatwingAlt();
      resetXjet();
    };
    const matchSeq = (buf: SecretToken[], seq: readonly SecretToken[], tok: SecretToken) => {
      buf.push(tok);
      while (buf.length > 0) {
        let match = true;
        for (let i = 0; i < buf.length; i++) {
          if (buf[i] !== seq[i]) {
            match = false;
            break;
          }
        }
        if (match) break;
        buf.shift();
      }
      return buf.length === seq.length;
    };
    const pushSecretToken = (tok: SecretToken | null) => {
      if (!tok) {
        resetKonami();
        resetBatwingAlt();
        resetXjet();
        return;
      }
      const nowMs = performance.now();
      if (konamiLastAt > 0 && nowMs - konamiLastAt > 4000) {
        konamiBuf.length = 0;
      }
      if (batwingAltLastAt > 0 && nowMs - batwingAltLastAt > 4000) {
        batwingAltBuf.length = 0;
      }
      if (xjetLastAt > 0 && nowMs - xjetLastAt > 4000) {
        xjetBuf.length = 0;
      }
      konamiLastAt = nowMs;
      batwingAltLastAt = nowMs;
      xjetLastAt = nowMs;

      if (matchSeq(konamiBuf, KONAMI_SEQ, tok) || matchSeq(batwingAltBuf, BATWING_ALT_SEQ, tok)) {
        resetKonami();
        resetBatwingAlt();
        resetXjet();
        if (scene.activateBatwing()) {
          batwingRef.current = true;
          xjetRef.current = false;
          setBatwingActive(true);
          setXjetActive(false);
          soundRef.current?.setMusicUrl(BATWING_BGM_URL);
          setNote({
            n: ++noteN.current,
            text: 'BATWING DEPLOYED',
            sub: '30 Hull · 3x Guns & Missiles',
          });
        }
        return;
      }
      if (matchSeq(xjetBuf, XJET_SEQ, tok)) {
        resetKonami();
        resetBatwingAlt();
        resetXjet();
        if (scene.activateXJet()) {
          xjetRef.current = true;
          batwingRef.current = false;
          setXjetActive(true);
          setBatwingActive(false);
          soundRef.current?.setMusicUrl(XMEN_BGM_URL);
          setNote({
            n: ++noteN.current,
            text: 'X-JET DEPLOYED',
            sub: '30 Hull · 3x Guns & Missiles',
          });
        }
      }
    };
    secretPushRef.current = pushSecretToken;

    const readPad = () => {
      const { p1: input, p2, telemetry } = padManager.pollDual(padOptsRef.current, localMpRef.current);
      emitTelemetry(telemetry);

      const {
        connected,
        hasActivity,
        kind,
        name,
        turn,
        climb,
        thrust,
        roll,
        gun,
        missile,
        view,
        flare,
        back,
        fwd,
        menu: menuBtn,
        train,
        skip,
        navUp,
        navDown,
        navLeft,
        navRight,
      } = input;

      if (connected) {
        setPadName((prev) => (prev === name ? prev : name));
        if (hasActivity) {
          padTakes(kind, name);
        }
        if (
          roll ||
          gun ||
          missile ||
          view ||
          flare ||
          back ||
          fwd ||
          thrust > 0.45 ||
          menuBtn ||
          train ||
          skip ||
          navUp ||
          navDown ||
          navLeft ||
          navRight
        ) {
          wakeRef.current();
        }
      } else {
        setPadName((prev) => (prev === null ? prev : null));
      }

      if (p2.connected) {
        setPad2Name((prev) => (prev === p2.name ? prev : p2.name));
        if (
          p2.roll ||
          p2.gun ||
          p2.missile ||
          p2.view ||
          p2.flare ||
          p2.back ||
          p2.fwd ||
          p2.menu ||
          p2.navUp ||
          p2.navDown ||
          p2.navLeft ||
          p2.navRight
        ) {
          wakeRef.current();
        }
      } else {
        setPad2Name((prev) => (prev === null ? prev : null));
      }

      const syncNavEdges = () => {
        pad.menu = menuBtn;
        pad.train = train;
        pad.skip = skip;
        pad.roll = roll;
        pad.missile = missile;
        pad.up = navUp;
        pad.down = navDown;
        pad.left = navLeft;
        pad.right = navRight;
        pad.gun = gun;
        pad.view = view;
        pad.flare = flare;
        pad.back = back;
        pad.fwd = fwd;
        pad.thrust = thrust;
        pad2.menu = p2.menu;
        pad2.roll = p2.roll;
        pad2.missile = p2.missile;
        pad2.up = p2.navUp;
        pad2.down = p2.navDown;
        pad2.left = p2.navLeft;
        pad2.right = p2.navRight;
        pad2.gun = p2.gun;
        pad2.view = p2.view;
        pad2.flare = p2.flare;
        pad2.back = p2.back;
        pad2.fwd = p2.fwd;
      };

      const readMenuRepeatStep = (upNow: boolean, downNow: boolean, upPrev: boolean, downPrev: boolean) => {
        const nowMs = performance.now();
        const dir: -1 | 0 | 1 = upNow && !downNow ? -1 : downNow && !upNow ? 1 : 0;
        if (dir === 0) {
          navRepeatRef.current.dir = 0;
          return 0;
        }
        const freshPress = (dir === -1 && !upPrev) || (dir === 1 && !downPrev);
        if (freshPress || navRepeatRef.current.dir !== dir) {
          navRepeatRef.current = { dir, nextAt: nowMs + 360 };
          return dir;
        }
        if (nowMs >= navRepeatRef.current.nextAt) {
          navRepeatRef.current.nextAt = nowMs + 165;
          return dir;
        }
        return 0;
      };

      // Controller Select button transforms the player jet into the next model in the list
      if (train && !pad.train) {
        transformJetRef.current();
      }

      // Online Lobby controller handling (when open)
      if (onlineLobbyOpenRef.current) {
        if ((menuBtn && !pad.menu) || (missile && !pad.missile)) {
          if (onlineModeRef.current === 'server') {
            onlineLobbyOpenRef.current = false;
            setOnlineLobbyOpen(false);
            if (pausedRef.current) togglePauseRef.current();
            wrapRef.current?.focus({ preventScroll: true });
          } else {
            leaveOnlineMatchRef.current(true);
          }
          syncNavEdges();
          return;
        }
        if (navLeft && !pad.left) {
          setOnlineTab('host');
        } else if (navRight && !pad.right) {
          setOnlineTab('join');
          void refreshOnlineRoomsRef.current();
        }
        syncNavEdges();
        return;
      }

      // Menu toggling works even while paused
      if ((menuBtn && !pad.menu) || (p2.menu && !pad2.menu)) {
        if (menuRef.current) {
          if (hasStartedModeRef.current) closeMenuRef.current(true);
        } else {
          openMenuRef.current();
        }
      }
      if (menuRef.current) {
        if (intelRef.current) {
          if ((missile && !pad.missile) || (p2.missile && !pad2.missile)) {
            openIntelRef.current(false);
          }
          syncNavEdges();
          return;
        }
        const upNow = navUp || p2.navUp;
        const downNow = navDown || p2.navDown;
        const leftNow = navLeft || p2.navLeft;
        const rightNow = navRight || p2.navRight;
        const dirNow: MenuNavDirection | null =
          upNow && !downNow
            ? 'up'
            : downNow && !upNow
              ? 'down'
              : leftNow && !rightNow
                ? 'left'
                : rightNow && !leftNow
                  ? 'right'
                  : null;
        const nowMs = performance.now();
        if (!dirNow) {
          menuNavRepeatRef.current = { dir: null, nextAt: 0 };
        } else {
          const prevDirPressed =
            (dirNow === 'up' && (pad.up || pad2.up)) ||
            (dirNow === 'down' && (pad.down || pad2.down)) ||
            (dirNow === 'left' && (pad.left || pad2.left)) ||
            (dirNow === 'right' && (pad.right || pad2.right));
          if (!prevDirPressed || menuNavRepeatRef.current.dir !== dirNow) {
            menuNavRepeatRef.current = { dir: dirNow, nextAt: nowMs + 340 };
            menuConsoleRef.current?.navigate(dirNow);
          } else if (nowMs >= menuNavRepeatRef.current.nextAt) {
            menuNavRepeatRef.current.nextAt = nowMs + 160;
            menuConsoleRef.current?.navigate(dirNow);
          }
        }
        const confirmPressed = (roll && !pad.roll) || (p2.roll && !pad2.roll);
        if (confirmPressed) {
          menuConsoleRef.current?.confirm();
        }
        if ((missile && !pad.missile) || (p2.missile && !pad2.missile)) {
          if (hasStartedModeRef.current) closeMenuRef.current(true);
        }
        syncNavEdges();
        return;
      }

      if (pausedRef.current) {
        syncNavEdges();
        return;
      }

      const kpUp = navUp && !pad.up;
      const kpDown = navDown && !pad.down;
      const kpLeft = navLeft && !pad.left;
      const kpRight = navRight && !pad.right;
      const kpB = missile && !pad.missile;
      const kpA = roll && !pad.roll;
      const kpX = gun && !pad.gun;
      const kpRT = thrust > 0.45 && (pad.thrust ?? 0) <= 0.45;

      if (!scene.isMp) {
        if (skip && !pad.skip && !intelRef.current) tutor.skip();
      }
      pad.menu = menuBtn;
      pad.train = train;
      pad.skip = skip;
      pad.up = navUp;
      pad.down = navDown;
      pad.left = navLeft;
      pad.right = navRight;
      pad2.menu = p2.menu;
      pad2.up = p2.navUp;
      pad2.down = p2.navDown;

      if (intelRef.current) {
        if ((missile && !pad.missile) || (p2.missile && !pad2.missile)) openIntelRef.current(false);
        syncNavEdges();
        return;
      }

      // Mission Failed / Mission Accomplished / Local 2P / Online Result overlay controller navigation
      const resItems = resultMenuItemsRef.current;
      if (resItems.length > 0) {
        const count = resItems.length;
        const stepDir = readMenuRepeatStep(
          navUp || p2.navUp,
          navDown || p2.navDown,
          pad.up || pad2.up,
          pad.down || pad2.down,
        );
        if (stepDir !== 0) {
          setResultIndexSync((idx) => (((idx + stepDir) % count) + count) % count);
        } else if (resultIndexRef.current >= count) {
          setResultIndexSync(0);
        }
        if ((roll && !pad.roll) || (p2.roll && !pad2.roll)) {
          const safeIdx = Math.max(0, Math.min(count - 1, resultIndexRef.current));
          resItems[safeIdx]?.action();
        }
        syncNavEdges();
        return;
      }

      const isSoloLaunchScreen =
        soloBountyOpenRef.current &&
        !eagleShieldRef.current &&
        !starWarsRef.current &&
        !localMpRef.current &&
        onlineModeRef.current === 'none';

      if (isSoloLaunchScreen) {
        const consoleHandle = soloConsoleRef.current;
        if (consoleHandle) {
          const kpLT = flare && !pad.flare;
          const kpLB = back && !pad.back;
          const kpRTSolo = thrust > 0.35 && (pad.thrust ?? 0) <= 0.35;
          const kpRB = fwd && !pad.fwd;

          if (kpX || kpLT || kpLB || kpLeft) {
            wakeRef.current();
            consoleHandle.handleControllerXPress();
          }
          if (kpB || kpRTSolo || kpRB || kpRight) {
            wakeRef.current();
            consoleHandle.handleControllerBPress();
          }
          if (kpA) {
            wakeRef.current();
            consoleHandle.handleControllerAPress();
            padLaunchHeldRef.current = true;
          }
          if (!roll && padLaunchHeldRef.current) {
            padLaunchHeldRef.current = false;
            consoleHandle.handleControllerARelease();
          }
        }
        syncNavEdges();
        return;
      }
      if (padLaunchHeldRef.current) {
        padLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleControllerARelease();
      }

      if (kpUp && !kpDown && !kpLeft && !kpRight && !kpB && !kpA && !kpX && !kpRT) pushSecretToken('up');
      else if (kpDown && !kpUp && !kpLeft && !kpRight && !kpB && !kpA && !kpX && !kpRT) pushSecretToken('down');
      else if (kpLeft && !kpUp && !kpDown && !kpRight && !kpB && !kpA && !kpX && !kpRT) pushSecretToken('left');
      else if (kpRight && !kpUp && !kpDown && !kpLeft && !kpB && !kpA && !kpX && !kpRT) pushSecretToken('right');
      else if (kpRT && !kpB && !kpA && !kpX) pushSecretToken('rt');
      else if (kpB && !kpA && !kpX && !kpRT) pushSecretToken('b');
      else if (kpA && !kpB && !kpX && !kpRT) pushSecretToken('a');
      else if (kpX && !kpA && !kpB && !kpRT) pushSecretToken('x');

      if (onlineModeRef.current === 'server') {
        if (roll && !pad.roll) queueOnlineAction(BTN_ROLL, 'roll');
        if (missile && !pad.missile) queueOnlineAction(BTN_MISSILE);
        if (flare && !pad.flare) queueOnlineAction(BTN_FLARE);
        if (back && !pad.back) queueOnlineAction(BTN_LOOP_BACK);
        if (fwd && !pad.fwd) queueOnlineAction(BTN_LOOP_FWD);
        if (gun !== pad.gun) {
          triggers.pad = gun;
          scene.setFire(triggers.pad || triggers.mouse || triggers.touch || triggers.key1);
        }
        if (view && !pad.view) {
          scene.toggleView();
          lastViewRef.current = scene.view;
          onViewChangeRef.current?.(scene.view as ViewMode);
        }
      } else {
        if (roll && !pad.roll) scene.roll();
        if (missile && !pad.missile) scene.missile();
        if (flare && !pad.flare) scene.flare();
        if (back && !pad.back) scene.loop(1);
        if (fwd && !pad.fwd) scene.loop(-1);
        if (gun !== pad.gun) {
          triggers.pad = gun;
          scene.setFire(triggers.pad || triggers.mouse || triggers.touch || triggers.key1);
        }
        if (view && !pad.view) {
          scene.toggleView();
          lastViewRef.current = scene.view;
          onViewChangeRef.current?.(scene.view as ViewMode);
        }
      }

      const changed = turn !== pad.turn || climb !== pad.climb || thrust !== pad.thrust;
      pad.turn = turn;
      pad.climb = climb;
      pad.thrust = thrust;
      pad.roll = roll;
      pad.gun = gun;
      pad.missile = missile;
      pad.flare = flare;
      pad.back = back;
      pad.fwd = fwd;
      pad.view = view;
      padBusyRef.current = turn !== 0 || climb !== 0 || thrust !== 0;
      if (changed || turn !== 0 || climb !== 0 || padInputRef.current) sendKeys();

      if (scene.localMp) {
        if (p2.roll && !pad2.roll) scene.rollP2();
        if (p2.missile && !pad2.missile) scene.missileP2();
        if (p2.flare && !pad2.flare) scene.flareP2();
        if (p2.back && !pad2.back) scene.loopP2(1);
        if (p2.fwd && !pad2.fwd) scene.loopP2(-1);
        if (p2.gun !== pad2.gun) {
          triggers.pad2 = p2.gun;
          scene.setFireP2(triggers.pad2 || triggers.key2);
        }
        if (p2.view && !pad2.view) scene.toggleViewP2();

        const p2Changed = p2.turn !== pad2.turn || p2.climb !== pad2.climb || p2.thrust !== pad2.thrust;
        pad2.turn = p2.turn;
        pad2.climb = p2.climb;
        pad2.thrust = p2.thrust;
        pad2.roll = p2.roll;
        pad2.gun = p2.gun;
        pad2.missile = p2.missile;
        pad2.flare = p2.flare;
        pad2.back = p2.back;
        pad2.fwd = p2.fwd;
        pad2.view = p2.view;
        if (p2Changed || p2.turn !== 0 || p2.climb !== 0 || p2.connected) sendKeysP2();
      } else {
        pad2.roll = p2.roll;
        pad2.gun = p2.gun;
        pad2.missile = p2.missile;
        pad2.flare = p2.flare;
        pad2.back = p2.back;
        pad2.fwd = p2.fwd;
        pad2.view = p2.view;
      }
    };

    const resetPad = () => {
      pad.turn = 0;
      pad.climb = 0;
      pad.thrust = 0;
      pad.roll = false;
      pad.gun = false;
      pad.missile = false;
      pad.view = false;
      pad.flare = false;
      pad.back = false;
      pad.fwd = false;
      pad.menu = false;
      pad.train = false;
      pad.skip = false;
      pad.up = false;
      pad.down = false;
      pad.left = false;
      pad.right = false;
      triggers.pad = false;
      padBusyRef.current = false;
      scene.setFire(triggers.mouse || triggers.touch || triggers.key1);
      sendKeysRef.current();
    };

    const resetPad2 = () => {
      pad2.turn = 0;
      pad2.climb = 0;
      pad2.thrust = 0;
      pad2.roll = false;
      pad2.gun = false;
      pad2.missile = false;
      pad2.view = false;
      pad2.flare = false;
      pad2.back = false;
      pad2.fwd = false;
      pad2.menu = false;
      pad2.up = false;
      pad2.down = false;
      triggers.pad2 = false;
      scene.setFireP2(triggers.key2);
      sendKeysP2Ref.current();
    };

    const onPadOn = () => {
      setPadNotice(null);
      const { telemetry } = padManager.pollDual(padOptsRef.current, localMpRef.current);
      emitTelemetry(telemetry);
    };
    const onPadOff = () => {
      const { p1, p2, telemetry } = padManager.pollDual(padOptsRef.current, localMpRef.current);
      emitTelemetry(telemetry);
      if (!p1.connected) {
        setPadName(null);
        padLetGoRef.current(true);
        resetPad();
      }
      if (!p2.connected) {
        setPad2Name(null);
        resetPad2();
      }
    };
    window.addEventListener('gamepadconnected', onPadOn);
    window.addEventListener('gamepaddisconnected', onPadOff);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!scene.width) return;

      readPad();

      const activeOnline = onlineModeRef.current === 'server' ? 'server' : 'none';

      if (activeOnline === 'server') {
        const sampleServerInput = (): SampledInput => {
          if (intelRef.current || pausedRef.current) {
            return { turn: 0, climb: 0, thrust: 0, buttons: 0 };
          }
          const steer = scene.getSteerInput();
          const firing = Boolean(triggers.pad || triggers.mouse || triggers.touch || triggers.key1);
          let buttonsMask = 0;
          if (firing) buttonsMask |= BTN_FIRE;
          if (steer.boost) buttonsMask |= BTN_BOOST;
          if (steer.flown) buttonsMask |= BTN_FLOWN;
          if (steer.commit) buttonsMask |= BTN_COMMIT;
          if (scene.takeServerRoll()) {
            buttonsMask |= BTN_ROLL;
            if (onlineAliveRef.current) noise.play('roll', 0);
          }
          return {
            turn: steer.turn,
            climb: steer.climb,
            thrust: steer.thrust,
            buttons: buttonsMask,
          };
        };
        session.stepFrame(dt, sampleServerInput);
        const sv = session.getRenderView();
        if (sv) {
          scene.applyServerState(sv);
          const aliveNow = Boolean(sv.own.alive && !sv.own.ghost);
          if (aliveNow !== onlineAliveRef.current) {
            onlineAliveRef.current = aliveNow;
            setOnlineAlive(aliveNow);
          }
        }
        const effects = session.drainPendingEffects();
        for (let i = 0; i < effects.length; i++) {
          scene.triggerServerEffect(effects[i]);
        }
      }

      if (!intelRef.current && !pausedRef.current) {
        scene.step(dt);
        if (tutor.on && activeOnline === 'none') {
          tutor.setFlyer(padInputRef.current || (buttonsRef.current ? 'touch' : 'pointer'));
          tutor.tick(dt);
        }
        if (!scene.starWars && !scene.batwing && !scene.xjet && timeCycleRef.current > 0) {
          timeCycleElapsedRef.current += dt;
          const cycleSec = timeCycleRef.current * 60;
          if (timeCycleElapsedRef.current >= cycleSec) {
            timeCycleElapsedRef.current = 0;
            const cur = paramsRef.current.timeOfDay as TimeOfDay;
            const nextTod: TimeOfDay = cur === 'day' ? 'sunset' : cur === 'sunset' ? 'night' : 'day';
            paramsRef.current.timeOfDay = nextTod;
            onTimeOfDayChangeRef.current?.(nextTod);
          }
        }
        if (!scene.starWars && !scene.batwing && !scene.xjet && weatherCycleRef.current > 0) {
          weatherCycleElapsedRef.current += dt;
          const weatherCycleSec = weatherCycleRef.current * 60;
          if (weatherCycleElapsedRef.current >= weatherCycleSec) {
            weatherCycleElapsedRef.current = 0;
            const curW = (paramsRef.current.weather as WeatherEffect) || 'calm';
            const nextW: WeatherEffect =
              curW === 'calm'
                ? 'rainy'
                : curW === 'rainy'
                  ? 'thunderstorm'
                  : curW === 'thunderstorm'
                    ? 'tornado'
                    : 'calm';
            paramsRef.current.weather = nextW;
            if (onWeatherChangeRef.current) {
              onWeatherChangeRef.current(nextW);
            } else {
              scene.setParams(paramsRef.current);
            }
          }
        }
      }

      noise.setDual(scene.localMp);
      const happened = scene.takeSounds();
      for (let i = 0; i < happened.length; i++) {
        noise.play(happened[i].name, happened[i].ch);
      }
      noise.update(scene.audio, scene.localMp ? scene.audioP2 : null);

      if (scene.view !== lastViewRef.current) {
        lastViewRef.current = scene.view;
        onViewChangeRef.current?.(scene.view as ViewMode);
      }

      if (scene.kills !== killsRef.current) {
        killsRef.current = scene.kills;
        setKills(scene.kills);
      }
      if (scene.deaths !== deathsRef.current) {
        deathsRef.current = scene.deaths;
        setDeaths(scene.deaths);
      }
      if (!scene.starWars && scene.streak !== streakRef.current) {
        streakRef.current = scene.streak;
        setStreak(scene.streak);
        if (scene.streak > highscoreRef.current) {
          highscoreRef.current = scene.streak;
          setHighscore(scene.streak);
          try {
            localStorage.setItem('fj-highscore', String(scene.streak));
          } catch {
            /* no storage */
          }
        }
      }
      {
        const rs = scene.roosterState;
        const isSoloLive = !scene.localMp && activeOnline === 'none' && !scene.eagleShield && !scene.starWars;
        if (isSoloLive) {
          const secLeft = rs.alive ? Math.max(0, Math.ceil(rs.timeLeft)) : 0;
          const sig = `${rs.alive}|${rs.hp}|${rs.hpMax}|${rs.kills}|${rs.deaths}|${rs.flares}|${rs.alertId}|${secLeft}|${rs.downed}`;
          if (sig !== roosterSigRef.current) {
            roosterSigRef.current = sig;
            setRoosterState({
              alive: rs.alive,
              hp: rs.hp,
              hpMax: rs.hpMax,
              kills: rs.kills,
              deaths: rs.deaths,
              flares: rs.flares,
              flaresMax: rs.flaresMax,
              alertId: rs.alertId,
              timeLeft: rs.timeLeft,
              downed: rs.downed,
            });
            if (rs.kills !== roosterKillsRef.current) {
              roosterKillsRef.current = rs.kills;
              setRoosterKills(rs.kills);
            }
            if (rs.deaths !== roosterDeathsRef.current) {
              roosterDeathsRef.current = rs.deaths;
              setRoosterDeaths(rs.deaths);
            }
            roosterHullRef.current = rs.hp;
            setRoosterHull([rs.hp, rs.hpMax]);
          }
          if (rs.alertId > roosterAlertSeenRef.current) {
            roosterAlertSeenRef.current = rs.alertId;
            if (roosterAlertTimerRef.current !== null) {
              window.clearTimeout(roosterAlertTimerRef.current);
            }
            setRoosterAlertOpen(true);
            roosterAlertTimerRef.current = window.setTimeout(() => {
              roosterAlertTimerRef.current = null;
              setRoosterAlertOpen(false);
            }, 5000);
          }
        } else {
          if (rs.alertId > roosterAlertSeenRef.current) {
            roosterAlertSeenRef.current = rs.alertId;
          }
          if (roosterSigRef.current !== 'off') {
            roosterSigRef.current = 'off';
            if (roosterAlertTimerRef.current !== null) {
              window.clearTimeout(roosterAlertTimerRef.current);
              roosterAlertTimerRef.current = null;
            }
            setRoosterAlertOpen(false);
            setRoosterState((prev) => ({ ...prev, alive: false, hp: 0, timeLeft: 0, downed: false, alertId: rs.alertId }));
          }
        }
      }
      {
        const nh = scene.nighthawkState;
        const isSoloLive = !scene.localMp && activeOnline === 'none' && !scene.eagleShield && !scene.starWars;
        if (isSoloLive) {
          const secLeft = nh.alive ? Math.max(0, Math.ceil(nh.timeLeft)) : 0;
          const sig = `${nh.alive}|${nh.hp}|${nh.hpMax}|${nh.kills}|${nh.deaths}|${nh.flares}|${nh.alertId}|${secLeft}|${nh.downed}`;
          if (sig !== nighthawkSigRef.current) {
            nighthawkSigRef.current = sig;
            setNighthawkState({
              alive: nh.alive,
              hp: nh.hp,
              hpMax: nh.hpMax,
              kills: nh.kills,
              deaths: nh.deaths,
              flares: nh.flares,
              flaresMax: nh.flaresMax,
              alertId: nh.alertId,
              timeLeft: nh.timeLeft,
              downed: nh.downed,
            });
            if (nh.kills !== nighthawkKillsRef.current) {
              nighthawkKillsRef.current = nh.kills;
              setNighthawkKills(nh.kills);
            }
            if (nh.deaths !== nighthawkDeathsRef.current) {
              nighthawkDeathsRef.current = nh.deaths;
              setNighthawkDeaths(nh.deaths);
            }
            nighthawkHullRef.current = nh.hp;
            setNighthawkHull([nh.hp, nh.hpMax]);
          }
          if (nh.alertId > nighthawkAlertSeenRef.current) {
            nighthawkAlertSeenRef.current = nh.alertId;
            if (nighthawkAlertTimerRef.current !== null) {
              window.clearTimeout(nighthawkAlertTimerRef.current);
            }
            setNighthawkAlertOpen(true);
            nighthawkAlertTimerRef.current = window.setTimeout(() => {
              nighthawkAlertTimerRef.current = null;
              setNighthawkAlertOpen(false);
            }, 5000);
          }
        } else {
          if (nh.alertId > nighthawkAlertSeenRef.current) {
            nighthawkAlertSeenRef.current = nh.alertId;
          }
          if (nighthawkSigRef.current !== 'off') {
            nighthawkSigRef.current = 'off';
            if (nighthawkAlertTimerRef.current !== null) {
              window.clearTimeout(nighthawkAlertTimerRef.current);
              nighthawkAlertTimerRef.current = null;
            }
            setNighthawkAlertOpen(false);
            setNighthawkState((prev) => ({ ...prev, alive: false, hp: 0, timeLeft: 0, downed: false, alertId: nh.alertId }));
          }
        }
      }
      if (scene.eagleShield !== eagleShieldRef.current) {
        eagleShieldRef.current = scene.eagleShield;
        setEagleShield(scene.eagleShield);
      }
      if (!scene.localMp && activeOnline === 'none' && scene.eagleShield) {
        const es = scene.eagleState;
        const secLeft = Math.max(0, Math.ceil(es.timeLeft));
        const sig = `${es.active}|${es.outcome}|${secLeft}|${Math.round(es.duration)}|${es.kills}|${es.af1Hull}|${es.af1HullMax}|${es.af1Alive}`;
        if (sig !== eagleSigRef.current) {
          eagleSigRef.current = sig;
          setEagleState({
            active: es.active,
            outcome: es.outcome as 'active' | 'won' | 'lost',
            timeLeft: es.timeLeft,
            duration: es.duration,
            kills: es.kills,
            af1Hull: es.af1Hull,
            af1HullMax: es.af1HullMax,
            af1Alive: es.af1Alive,
          });
        }
        if (es.af1Hits > af1HitsRef.current) {
          af1HitsRef.current = es.af1Hits;
          const nowMs = performance.now();
          if (
            es.outcome === 'active' &&
            (nowMs - af1AlertAtRef.current > 4000 || es.af1Hull <= Math.max(3, Math.floor(es.af1HullMax * 0.25)))
          ) {
            af1AlertAtRef.current = nowMs;
            setNote({
              n: ++noteN.current,
              text: 'AF1 Under Fire',
              sub: `Air Force 1 hull ${es.af1Hull}/${es.af1HullMax}`,
            });
          }
        }
        if (es.outcome !== eagleOutcomeAnnouncedRef.current) {
          eagleOutcomeAnnouncedRef.current = es.outcome as 'active' | 'won' | 'lost';
          if (es.outcome === 'won') {
            setResultIndexSync(0);
            setNote({
              n: ++noteN.current,
              text: 'Mission Accomplished',
              sub: 'Commander-in-Chief safely delivered',
            });
          } else if (es.outcome === 'lost') {
            setResultIndexSync(0);
            setNote({
              n: ++noteN.current,
              text: 'Air Force 1 Lost',
              sub: 'Escort mission failed',
            });
          }
        }
      }
      if (scene.starWars !== starWarsRef.current) {
        starWarsRef.current = scene.starWars;
        setStarWars(scene.starWars);
      }
      if (!scene.localMp && activeOnline === 'none' && scene.starWars) {
        const sw = scene.starWarsState;
        const tenths = Math.floor(sw.time * 10);
        const sig = `${sw.active}|${sw.outcome}|${tenths}|${sw.kills}|${sw.foesActive}`;
        if (sig !== starWarsSigRef.current) {
          starWarsSigRef.current = sig;
          setStarWarsState({
            active: sw.active,
            outcome: sw.outcome as 'active' | 'lost',
            time: sw.time,
            kills: sw.kills,
            foesActive: sw.foesActive,
          });
          if (sw.time > starWarsBestTimeRef.current) {
            starWarsBestTimeRef.current = sw.time;
            setStarWarsBestTime(sw.time);
            const curSec = Math.floor(sw.time);
            if (curSec > starWarsBestSavedSecRef.current) {
              starWarsBestSavedSecRef.current = curSec;
              try {
                localStorage.setItem('fj-sw-best-time', sw.time.toFixed(2));
              } catch {
                /* no storage */
              }
            }
          }
        }
        if (sw.outcome !== starWarsOutcomeAnnouncedRef.current) {
          starWarsOutcomeAnnouncedRef.current = sw.outcome as 'active' | 'lost';
          if (sw.outcome === 'lost') {
            if (sw.time >= starWarsBestTimeRef.current) {
              starWarsBestTimeRef.current = sw.time;
              setStarWarsBestTime(sw.time);
            }
            try {
              localStorage.setItem('fj-sw-best-time', starWarsBestTimeRef.current.toFixed(2));
            } catch {
              /* no storage */
            }
            setResultIndexSync(0);
            setNote({
              n: ++noteN.current,
              text: 'Mission Failed',
              sub: `Survived ${formatSurvivalTime(sw.time)} · ${sw.kills} TIEs destroyed`,
            });
          }
        }
      }
      if (scene.batwing !== batwingRef.current) {
        batwingRef.current = scene.batwing;
        setBatwingActive(scene.batwing);
      }
      if (scene.xjet !== xjetRef.current) {
        xjetRef.current = scene.xjet;
        setXjetActive(scene.xjet);
      }
      {
        const wantMusicUrl = scene.starWars
          ? STARWARS_BGM_URL
          : scene.batwing
            ? BATWING_BGM_URL
            : scene.xjet
              ? XMEN_BGM_URL
              : DEFAULT_BGM_URL;
        if (noise.musicUrl !== wantMusicUrl) {
          noise.setMusicUrl(wantMusicUrl);
        }
      }
      {
        const ss = scene.starscreamState;
        const isSoloLive = !scene.localMp && activeOnline === 'none' && !scene.eagleShield && !scene.starWars;
        if (noise.usmilRadioActive !== isSoloLive) {
          noise.setUsmilRadioActive(isSoloLive);
        }
        if (isSoloLive) {
          const sig = `${ss.active}|${ss.hp}|${ss.hpMax}|${ss.alertId}`;
          if (sig !== starscreamSigRef.current) {
            starscreamSigRef.current = sig;
            setStarscreamState({
              active: ss.active,
              hp: ss.hp,
              hpMax: ss.hpMax,
              alertId: ss.alertId,
            });
          }
          if (ss.alertId > starscreamAlertSeenRef.current) {
            starscreamAlertSeenRef.current = ss.alertId;
            if (starscreamAlertTimerRef.current !== null) {
              window.clearTimeout(starscreamAlertTimerRef.current);
            }
            setStarscreamAlertOpen(true);
            starscreamAlertTimerRef.current = window.setTimeout(() => {
              starscreamAlertTimerRef.current = null;
              setStarscreamAlertOpen(false);
            }, 5000);
          }
        } else {
          if (ss.alertId > starscreamAlertSeenRef.current) {
            starscreamAlertSeenRef.current = ss.alertId;
          }
          if (starscreamSigRef.current !== 'off') {
            starscreamSigRef.current = 'off';
            if (starscreamAlertTimerRef.current !== null) {
              window.clearTimeout(starscreamAlertTimerRef.current);
              starscreamAlertTimerRef.current = null;
            }
            setStarscreamAlertOpen(false);
            setStarscreamState({ active: false, hp: 0, hpMax: ss.hpMax, alertId: ss.alertId });
          }
        }
      }
      {
        const mg = scene.megatronState;
        const isSoloLive = !scene.localMp && activeOnline === 'none' && !scene.eagleShield && !scene.starWars;
        if (isSoloLive) {
          const sig = `${mg.active}|${mg.hp}|${mg.hpMax}|${mg.alertId}|${mg.aggression}|${mg.speed}|${mg.tierStreak}`;
          if (sig !== megatronSigRef.current) {
            megatronSigRef.current = sig;
            setMegatronState({
              active: mg.active,
              hp: mg.hp,
              hpMax: mg.hpMax,
              alertId: mg.alertId,
              aggression: mg.aggression,
              speed: mg.speed,
              tierStreak: mg.tierStreak,
            });
          }
          if (mg.alertId > megatronAlertSeenRef.current) {
            megatronAlertSeenRef.current = mg.alertId;
            if (megatronAlertTimerRef.current !== null) {
              window.clearTimeout(megatronAlertTimerRef.current);
            }
            setMegatronAlertOpen(true);
            megatronAlertTimerRef.current = window.setTimeout(() => {
              megatronAlertTimerRef.current = null;
              setMegatronAlertOpen(false);
            }, 5000);
          }
        } else {
          if (mg.alertId > megatronAlertSeenRef.current) {
            megatronAlertSeenRef.current = mg.alertId;
          }
          if (megatronSigRef.current !== 'off') {
            megatronSigRef.current = 'off';
            if (megatronAlertTimerRef.current !== null) {
              window.clearTimeout(megatronAlertTimerRef.current);
              megatronAlertTimerRef.current = null;
            }
            setMegatronAlertOpen(false);
            setMegatronState((prev) => ({ ...prev, active: false, hp: 0, hpMax: mg.hpMax, alertId: mg.alertId }));
          }
        }
      }
      {
        const isSoloLive = !scene.localMp && activeOnline === 'none' && !scene.eagleShield && !scene.starWars;
        const gz = scene.godzillaState;
        const kk = scene.kingKongState;
        if (isSoloLive) {
          const gzSig = `${gz.active}|${gz.hp}|${gz.hpMax}`;
          if (gzSig !== godzillaSigRef.current) {
            godzillaSigRef.current = gzSig;
            setGodzillaState({ active: gz.active, hp: gz.hp, hpMax: gz.hpMax });
          }
          const kkSig = `${kk.active}|${kk.hp}|${kk.hpMax}`;
          if (kkSig !== kingKongSigRef.current) {
            kingKongSigRef.current = kkSig;
            setKingKongState({ active: kk.active, hp: kk.hp, hpMax: kk.hpMax });
          }
        } else {
          if (godzillaSigRef.current !== 'off') {
            godzillaSigRef.current = 'off';
            setGodzillaState((prev) => ({ ...prev, active: false, hp: 0 }));
          }
          if (kingKongSigRef.current !== 'off') {
            kingKongSigRef.current = 'off';
            setKingKongState((prev) => ({ ...prev, active: false, hp: 0 }));
          }
        }
      }
      if (scene.localMp) {
        const wNow = scene.mp.winner;
        if (wNow !== 0 && mpWinnerPrevRef.current === 0) {
          setResultIndexSync(0);
        }
        mpWinnerPrevRef.current = wNow;
      } else if (activeOnline === 'server') {
        const wNow = onlinePhaseRef.current === 'ended' ? 1 : 0;
        if (wNow !== 0 && mpWinnerPrevRef.current === 0) {
          setResultIndexSync(0);
        }
        mpWinnerPrevRef.current = wNow;
      } else {
        mpWinnerPrevRef.current = 0;
      }
      {
        const hNow = scene.hull;
        const hMax = scene.hullMax;
        const hSig = `${hNow}|${hMax}`;
        if (hSig !== hullRef.current) {
          hullRef.current = hSig;
          setHull([hNow, hMax]);
          if (!scene.isMp && !scene.batwing && !scene.xjet && !scene.starWars && hMax > hullMaxPrevRef.current && hMax > 6) {
            setNote({
              n: ++noteN.current,
              text: `Hull +3 · ${hMax} Bars`,
              sub: `Streak ${scene.streak} perk unlocked`,
            });
          }
          hullMaxPrevRef.current = hMax;
        }
      }
      {
        const a = scene.ammo;
        const gl = Math.ceil(a.gunLoad * 20) / 20;
        const ml = Math.ceil(a.missileLoad * 20) / 20;
        const sig = `${a.rounds}|${a.roundsMax}|${gl}|${a.missiles}|${a.missilesMax}|${ml}`;
        if (sig !== ammoRef.current) {
          ammoRef.current = sig;
          setAmmo({
            rounds: a.rounds,
            roundsMax: a.roundsMax,
            gunLoad: gl,
            missiles: a.missiles,
            missilesMax: a.missilesMax,
            missileLoad: ml,
          });
        }
      }
      {
        const fl = scene.flareState;
        const load = Math.ceil(fl.load * 20) / 20;
        const sig = `${fl.left}|${fl.max}|${load}`;
        if (sig !== flareSigRef.current) {
          flareSigRef.current = sig;
          setFlareState({ left: fl.left, max: fl.max, load });
        }
      }
      if (scene.decoys !== decoysRef.current) {
        decoysRef.current = scene.decoys;
        setNote({ n: ++noteN.current, text: 'Decoyed', sub: 'The flare drew the missile off' });
      }
      if (scene.evades !== evadesRef.current) {
        evadesRef.current = scene.evades;
        setNote({
          n: ++noteN.current,
          text: 'Evaded',
          sub: scene.counterOpen ? 'Missile now for a triple counter' : '',
        });
      }
      if (scene.counters !== countersRef.current) {
        countersRef.current = scene.counters;
        setNote({ n: ++noteN.current, text: 'Counter ×3', sub: '' });
      }

      if (scene.localMp) {
        const m = scene.mp;
        const p1gl = Math.ceil(m.p1.ammo.gunLoad * 20) / 20;
        const p1ml = Math.ceil(m.p1.ammo.missileLoad * 20) / 20;
        const p1fl = Math.ceil(m.p1.flareState.load * 20) / 20;
        const p2gl = Math.ceil(m.p2.ammo.gunLoad * 20) / 20;
        const p2ml = Math.ceil(m.p2.ammo.missileLoad * 20) / 20;
        const p2fl = Math.ceil(m.p2.flareState.load * 20) / 20;
        const mpSig = [
          m.winner,
          m.goal,
          m.p1.alive ? 1 : 0,
          m.p1.kills,
          m.p1.deaths,
          m.p1.hull,
          m.p1.ammo.rounds,
          p1gl,
          m.p1.ammo.missiles,
          p1ml,
          m.p1.flareState.left,
          p1fl,
          m.p1.view,
          m.p2.alive ? 1 : 0,
          m.p2.kills,
          m.p2.deaths,
          m.p2.hull,
          m.p2.ammo.rounds,
          p2gl,
          m.p2.ammo.missiles,
          p2ml,
          m.p2.flareState.left,
          p2fl,
          m.p2.view,
        ].join('|');
        if (mpSig !== mpSigRef.current) {
          mpSigRef.current = mpSig;
          setMpState({
            winner: m.winner as 0 | 1 | 2,
            goal: m.goal,
            p1: {
              alive: m.p1.alive,
              kills: m.p1.kills,
              deaths: m.p1.deaths,
              hull: m.p1.hull,
              hullMax: m.p1.hullMax,
              rounds: m.p1.ammo.rounds,
              roundsMax: m.p1.ammo.roundsMax,
              gunLoad: p1gl,
              missiles: m.p1.ammo.missiles,
              missilesMax: m.p1.ammo.missilesMax,
              missileLoad: p1ml,
              flareLeft: m.p1.flareState.left,
              flareMax: m.p1.flareState.max,
              flareLoad: p1fl,
              view: m.p1.view,
            },
            p2: {
              alive: m.p2.alive,
              kills: m.p2.kills,
              deaths: m.p2.deaths,
              hull: m.p2.hull,
              hullMax: m.p2.hullMax,
              rounds: m.p2.ammo.rounds,
              roundsMax: m.p2.ammo.roundsMax,
              gunLoad: p2gl,
              missiles: m.p2.ammo.missiles,
              missilesMax: m.p2.ammo.missilesMax,
              missileLoad: p2ml,
              flareLeft: m.p2.flareState.left,
              flareMax: m.p2.flareState.max,
              flareLoad: p2fl,
              view: m.p2.view,
            },
          });
        }
      }

      const bytes = scene.render();
      if (!image || image.data.buffer !== bytes.buffer || image.width !== scene.width || image.height !== scene.height) {
        image = new ImageData(bytes as ImageDataArray, scene.width, scene.height);
      }
      ctx.putImageData(image, 0, 0);

      const flames = scene.flames;
      if (fire && flames.count > 0 && !layer && !fireDead) {
        layer = createFlameLayer(fire);
        if (!layer) {
          fireDead = true;
          setNoFire(true);
        }
      }
      if (fire && layer) layer.draw(flames.count, flames.data, fire.width / scene.width, now / 1000);
    };
    raf = requestAnimationFrame(frame);

    const held = heldRef.current;
    const heldP2 = heldP2Ref.current;
    held.clear();
    heldP2.clear();

    const sendKeys = () => {
      const map = localMpRef.current ? FLY_P1 : FLY;
      let turn = 0;
      let climb = 0;
      let boost = false;
      held.forEach((code) => {
        const k = map[code];
        if (k === 'left') turn -= 1;
        else if (k === 'right') turn += 1;
        else if (k === 'up') climb += 1;
        else if (k === 'down') climb -= 1;
        else if (k === 'boost') boost = true;
      });
      const clampedTurn = Math.max(-1, Math.min(1, turn + pad.turn + lsRef.current.turn));
      const clampedClimb = Math.max(-1, Math.min(1, climb + pad.climb + lsRef.current.climb));
      scene.setKeys(
        clampedTurn,
        clampedClimb,
        boost,
        pad.thrust,
        !!padInputRef.current || lsRef.current.id !== null,
      );
    };
    sendKeysRef.current = sendKeys;

    const sendKeysP2 = () => {
      let turn = 0;
      let climb = 0;
      let boost = false;
      heldP2.forEach((code) => {
        const k = FLY_P2[code];
        if (k === 'left') turn -= 1;
        else if (k === 'right') turn += 1;
        else if (k === 'up') climb += 1;
        else if (k === 'down') climb -= 1;
        else if (k === 'boost') boost = true;
      });
      scene.setKeysP2(turn + pad2.turn, climb + pad2.climb, boost, pad2.thrust);
    };
    sendKeysP2Ref.current = sendKeysP2;

    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && el !== wrap && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName) || el.isContentEditable);
    };

    const onKey = (e: KeyboardEvent) => {
      if (intelRef.current) {
        if (e.code === 'Escape' || e.code === 'KeyI') openIntelRef.current(false);
        else if (e.code.startsWith('Arrow')) e.preventDefault();
        return;
      }
      if (menuRef.current) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          if (hasStartedModeRef.current) closeMenuRef.current(true);
        }
        return;
      }
      if (resultMenuItemsRef.current.length > 0 && !typing(e)) {
        const count = resultMenuItemsRef.current.length;
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          setResultIndexSync((idx) => (idx - 1 + count) % count);
          return;
        }
        if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          setResultIndexSync((idx) => (idx + 1) % count);
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const safeIdx = Math.max(0, Math.min(count - 1, resultIndexRef.current));
          resultMenuItemsRef.current[safeIdx]?.action();
          return;
        }
      }
      if (typing(e)) return;
      wakeRef.current();
      const plain = !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey;
      const isP1Key =
        Boolean(FLY_P1[e.code]) ||
        (!localMpRef.current && Boolean(FLY[e.code])) ||
        e.code === 'Space' ||
        e.key === ' ' ||
        e.code === 'KeyQ' ||
        e.code === 'KeyE' ||
        e.code === 'KeyF' ||
        e.code === 'KeyM' ||
        (localMpRef.current && (e.code === 'KeyC' || e.code === 'KeyV'));
      if (isP1Key) padLetGoRef.current(true);

      if (e.code === 'KeyP' && plain) {
        openMenuRef.current();
        return;
      }
      if (pausedRef.current) return;

      const isSoloLaunchKeyScreen =
        soloBountyOpenRef.current &&
        !eagleShieldRef.current &&
        !starWarsRef.current &&
        !localMpRef.current &&
        onlineModeRef.current === 'none' &&
        !menuRef.current &&
        !intelRef.current;

      if (isSoloLaunchKeyScreen) {
        if (e.code === 'KeyI' && plain) {
          openIntelRef.current(true);
          return;
        }
        const consoleHandle = soloConsoleRef.current;
        if ((e.code === 'Space' || e.key === ' ' || e.code === 'Enter') && plain) {
          wakeRef.current();
          if (consoleHandle && !e.repeat) {
            e.preventDefault();
            consoleHandle.handleKeyLaunchDown();
            keyLaunchHeldRef.current = true;
          }
          return;
        }
        if ((e.code === 'Escape' || e.code === 'Backspace') && plain && !e.repeat) {
          e.preventDefault();
          keyLaunchHeldRef.current = false;
          consoleHandle?.handleKeyCloseGuard();
          return;
        }
        return;
      }

      if (plain) {
        if (e.code === 'ArrowUp') pushSecretToken('up');
        else if (e.code === 'ArrowDown') pushSecretToken('down');
        else if (e.code === 'ArrowLeft') pushSecretToken('left');
        else if (e.code === 'ArrowRight') pushSecretToken('right');
        else if (e.code === 'KeyB') pushSecretToken('b');
        else if (e.code === 'KeyA') pushSecretToken('a');
        else if (e.code === 'KeyX') pushSecretToken('x');
        else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') pushSecretToken('rt');
        else if (!/^(Control|Alt|Meta)(Left|Right)$/.test(e.code)) pushSecretToken(null);
      }

      if (e.code === 'KeyI' && plain) {
        openIntelRef.current(true);
        return;
      }
      if (!scene.isMp && ((e.code === 'KeyT' && plain) || (e.code === 'Escape' && tutor.on))) {
        runTutorialRef.current(!tutor.on);
        return;
      }
      if (e.code === 'Enter' && plain && tutor.on && !scene.isMp) {
        tutor.skip();
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat) return;
        scene.toggleView();
        lastViewRef.current = scene.view;
        onViewChangeRef.current?.(scene.view as ViewMode);
        return;
      }
      if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const dir = e.code === 'KeyE' ? -1 : 1;
        if (!queueOnlineAction(dir === -1 ? BTN_LOOP_FWD : BTN_LOOP_BACK)) {
          scene.loop(dir);
        }
        return;
      }
      if (e.code === 'KeyF' && plain) {
        if (!queueOnlineAction(BTN_FLARE)) {
          scene.flare();
        }
        return;
      }
      if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!queueOnlineAction(BTN_MISSILE)) {
          scene.missile();
        }
        return;
      }

      if (onlineModeRef.current === 'server') {
        if (e.code === 'KeyC' && plain) {
          queueOnlineAction(BTN_ROLL, 'roll');
          return;
        }
        if (e.code === 'KeyV' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          triggers.key1 = true;
          scene.setFire(true);
          return;
        }
      }

      if (localMpRef.current) {
        // Optional keyboard combat keys for P1 in local 2P mode
        if (e.code === 'KeyC' && plain) {
          scene.roll();
          return;
        }
        if (e.code === 'KeyV' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          triggers.key1 = true;
          scene.setFire(true);
          return;
        }

        // Player 2 keyboard controls (Arrows + Right Shift + Enter/Slash/Period/Comma/Brackets/Backslash)
        if (e.code === 'Enter' && plain) {
          e.preventDefault();
          scene.rollP2();
          return;
        }
        if (e.code === 'Slash' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          triggers.key2 = true;
          scene.setFireP2(true);
          return;
        }
        if ((e.code === 'Period' || e.code === 'Numpad0') && !e.metaKey && !e.ctrlKey && !e.altKey) {
          scene.missileP2();
          return;
        }
        if ((e.code === 'Comma' || e.code === 'Semicolon') && plain) {
          scene.flareP2();
          return;
        }
        if ((e.code === 'BracketLeft' || e.code === 'BracketRight') && plain) {
          scene.loopP2(e.code === 'BracketRight' ? -1 : 1);
          return;
        }
        if (e.code === 'Backslash' && plain) {
          scene.toggleViewP2();
          return;
        }
        if (FLY_P2[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) {
          if (e.code.startsWith('Arrow')) e.preventDefault();
          heldP2.add(e.code);
          sendKeysP2();
          return;
        }
        if (FLY_P1[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) {
          held.add(e.code);
          sendKeys();
        }
        return;
      }

      if (FLY[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        held.add(e.code);
        sendKeys();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.key === ' ' || e.code === 'Enter') && keyLaunchHeldRef.current) {
        keyLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleKeyLaunchUp();
      }
      if (e.code === 'KeyV' && triggers.key1) {
        triggers.key1 = false;
        scene.setFire(triggers.pad || triggers.mouse || triggers.touch);
      }
      if (e.code === 'Slash' && triggers.key2) {
        triggers.key2 = false;
        scene.setFireP2(triggers.pad2);
      }
      if (heldP2.delete(e.code)) sendKeysP2();
      if (held.delete(e.code)) sendKeys();
    };

    const onBlur = () => {
      if (keyLaunchHeldRef.current) {
        keyLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleKeyLaunchUp();
      }
      if (padLaunchHeldRef.current) {
        padLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleControllerARelease();
      }
      triggers.mouse = false;
      triggers.touch = false;
      triggers.key1 = false;
      triggers.key2 = false;
      scene.setFire(triggers.pad);
      scene.setFireP2(triggers.pad2);
      held.clear();
      heldP2.clear();
      lsRef.current = { id: null, turn: 0, climb: 0 };
      setLsOffset({ x: 0, y: 0, active: false });
      setTouchFlash({});
      sendKeys();
      sendKeysP2();
      setBoosting(false);
      setShooting(false);
    };

    const onGlobalUnlock = () => {
      noise.unlock();
    };
    window.addEventListener('pointerdown', onGlobalUnlock, { passive: true, capture: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keydown', onGlobalUnlock, { passive: true, capture: true });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointerdown', onGlobalUnlock, true);
      window.removeEventListener('keydown', onGlobalUnlock, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('gamepadconnected', onPadOn);
      window.removeEventListener('gamepaddisconnected', onPadOff);
      padManager.dispose();
      if (controllerCommandRef) controllerCommandRef.current = null;
      fire?.removeEventListener('webglcontextlost', onFireLost);
      layer?.dispose();
      document.removeEventListener('visibilitychange', onHide);
      if (starscreamAlertTimerRef.current !== null) {
        window.clearTimeout(starscreamAlertTimerRef.current);
        starscreamAlertTimerRef.current = null;
      }
      if (megatronAlertTimerRef.current !== null) {
        window.clearTimeout(megatronAlertTimerRef.current);
        megatronAlertTimerRef.current = null;
      }
      if (roosterAlertTimerRef.current !== null) {
        window.clearTimeout(roosterAlertTimerRef.current);
        roosterAlertTimerRef.current = null;
      }
      if (nighthawkAlertTimerRef.current !== null) {
        window.clearTimeout(nighthawkAlertTimerRef.current);
        nighthawkAlertTimerRef.current = null;
      }
      unsubPeerStatus();
      session.dispose();
      peerManager.dispose();
      peerManagerRef.current = null;
      onlineSessionRef.current = null;
      noise.dispose();
      soundRef.current = null;
      tutorialRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (menu || paused || intel) {
      if (padLaunchHeldRef.current) {
        padLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleControllerARelease();
      }
      if (keyLaunchHeldRef.current) {
        keyLaunchHeldRef.current = false;
        soloConsoleRef.current?.handleKeyLaunchUp();
      }
    }
  }, [menu, paused, intel]);

  useEffect(() => {
    lastViewRef.current = params.view;
    const sc = sceneRef.current;
    if (!sc) return;
    sc.setParams(paramsRef.current);
  }, [signature]);

  useEffect(() => {
    layoutRef.current();
  }, [pixelSize]);

  useEffect(() => {
    timeCycleElapsedRef.current = 0;
  }, [params.timeOfDay, timeCycle]);

  useEffect(() => {
    weatherCycleElapsedRef.current = 0;
  }, [params.weather, weatherCycle]);

  useEffect(() => {
    soundRef.current?.setOn(sound);
    soundRef.current?.setVolume(volume);
    soundRef.current?.setRadio(radio);
    soundRef.current?.setMusicOn(music);
    soundRef.current?.setMusicVolume(musicVolume);
    soundRef.current?.setUsmilRadioOn(usmilRadio);
    soundRef.current?.setUsmilRadioVolume(usmilRadioVolume);
  }, [sound, volume, radio, music, musicVolume, usmilRadio, usmilRadioVolume]);

  useEffect(() => {
    soundRef.current?.setUsmilRadioActive(
      !localMp && onlineMode === 'none' && !eagleShield && !starWars
    );
  }, [eagleShield, starWars, localMp, onlineMode]);

  useEffect(() => {
    const url = starWars
      ? STARWARS_BGM_URL
      : batwingActive
        ? BATWING_BGM_URL
        : xjetActive
          ? XMEN_BGM_URL
          : DEFAULT_BGM_URL;
    soundRef.current?.setMusicUrl(url);
  }, [starWars, batwingActive, xjetActive]);

  const toScene = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    if (cssLandscapeRef.current) {
      return [(e.clientY - rect.top) / scaleRef.current, (rect.right - e.clientX) / scaleRef.current];
    }
    return [(e.clientX - rect.left) / scaleRef.current, (e.clientY - rect.top) / scaleRef.current];
  };

  const applyDeadzoneLs = (v: number, dz = 0.12) => {
    const a = Math.abs(v);
    if (a <= dz) return 0;
    return (Math.sign(v) * (a - dz)) / (1 - dz);
  };

  const updateLsStick = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dsx = clientX - cx;
    const dsy = clientY - cy;
    let dlx = cssLandscapeRef.current ? dsy : dsx;
    let dly = cssLandscapeRef.current ? -dsx : dsy;
    const maxR = Math.max(20, rect.width * 0.27);
    const dist = Math.hypot(dlx, dly);
    if (dist > maxR) {
      const k = maxR / dist;
      dlx *= k;
      dly *= k;
    }
    lsRef.current.turn = applyDeadzoneLs(dlx / maxR);
    lsRef.current.climb = applyDeadzoneLs(-dly / maxR);
    setLsOffset({ x: dlx, y: dly, active: true });
    sendKeysRef.current();
  };

  const lsDown = (e: React.PointerEvent<HTMLDivElement>) => {
    wake();
    e.stopPropagation();
    if (lsRef.current.id !== null && lsRef.current.id !== e.pointerId) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore capture errors */
    }
    lsRef.current.id = e.pointerId;
    padLetGo(true);
    updateLsStick(e.currentTarget, e.clientX, e.clientY);
  };

  const lsMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lsRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    updateLsStick(e.currentTarget, e.clientX, e.clientY);
  };

  const lsUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lsRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    lsRef.current = { id: null, turn: 0, climb: 0 };
    setLsOffset({ x: 0, y: 0, active: false });
    sendKeysRef.current();
  };

  const pulseBtn = (id: string, on: boolean) => {
    setTouchFlash((prev) => (prev[id] === on ? prev : { ...prev, [id]: on }));
  };

  const byFinger = (e: React.PointerEvent) => touchControls !== 'off' && e.pointerType === 'touch';

  const endFinger = (e: React.PointerEvent, tap: boolean) => {
    const s = steerRef.current;
    if (!s || s.id !== e.pointerId) return;
    steerRef.current = null;
    const scene = sceneRef.current;
    if (!scene) return;
    if (tap && !s.moved && performance.now() - s.t < 260) {
      scene.press();
      scene.release();
    }
    scene.pointerLeave();
  };

  const fire = (on: boolean) => {
    const t = triggersRef.current;
    t.mouse = on;
    sceneRef.current?.setFire(on || t.pad || t.touch || t.key1);
  };

  const gunOn = (e: React.PointerEvent<HTMLButtonElement>) => {
    wake();
    e.stopPropagation();
    secretPushRef.current('x');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* touch ended */
    }
    triggersRef.current.touch = true;
    sceneRef.current?.setFire(true);
    setShooting(true);
  };

  const gunOff = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const t = triggersRef.current;
    t.touch = false;
    sceneRef.current?.setFire(t.pad || t.mouse || t.key1);
    setShooting(false);
  };

  const missileTap = (e: React.PointerEvent) => {
    wake();
    e.stopPropagation();
    secretPushRef.current('b');
    pulseBtn('B', true);
    if (!queueOnlineAction(BTN_MISSILE)) {
      sceneRef.current?.missile();
    }
  };

  const flareTap = (e: React.PointerEvent) => {
    wake();
    e.stopPropagation();
    pulseBtn('LT', true);
    if (!queueOnlineAction(BTN_FLARE)) {
      sceneRef.current?.flare();
    }
  };

  const mine = (e: React.PointerEvent | React.MouseEvent) => e.stopPropagation();

  const nextView = () => {
    wake();
    const scene = sceneRef.current;
    if (!scene) return;
    scene.toggleView();
    lastViewRef.current = scene.view;
    onViewChangeRef.current?.(scene.view as ViewMode);
    wrapRef.current?.focus({ preventScroll: true });
  };

  const boostOn = (e: React.PointerEvent<HTMLButtonElement>) => {
    wake();
    e.stopPropagation();
    secretPushRef.current('rt');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* touch ended */
    }
    heldRef.current.add('TouchBoost');
    sendKeysRef.current();
    setBoosting(true);
  };

  const boostOff = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    heldRef.current.delete('TouchBoost');
    sendKeysRef.current();
    setBoosting(false);
    wrapRef.current?.focus({ preventScroll: true });
  };

  const cornerLook =
    'cursor-pointer rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 outline-none transition-colors duration-100 hover:bg-[#0b1a33]/80 focus-visible:ring-1 focus-visible:ring-white';
  const phoneKeyLook =
    'flex cursor-pointer select-none items-center justify-center border border-[#0b1a33]/75 bg-white/80 font-sans font-semibold text-[#0b1a33] shadow-sm outline-none transition-transform duration-75 active:scale-95';

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      className="relative h-full min-h-[320px] w-full touch-none select-none overflow-hidden bg-[#2468b4] outline-none"
      style={{
        cursor: 'crosshair',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() => wrapRef.current?.focus({ preventScroll: true })}
      onPointerMove={(e) => {
        if (
          intel ||
          (soloBountyOpenRef.current &&
            !eagleShieldRef.current &&
            !starWarsRef.current &&
            !localMpRef.current &&
            onlineModeRef.current === 'none')
        ) {
          return;
        }
        if (byFinger(e)) {
          const s = steerRef.current;
          if (!s || s.id !== e.pointerId) return;
          if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) s.moved = true;
        } else {
          const prev = lastMouseRef.current;
          lastMouseRef.current = { x: e.clientX, y: e.clientY };
          if (padInputRef.current && (!prev || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= (padBusyRef.current ? 18 : 5))) {
            return;
          }
        }
        const [x, y] = toScene(e);
        if (localMpRef.current && x > (sceneRef.current?.width ?? 0) / 2) return;
        padLetGo(false);
        if (padInputRef.current) return;
        sceneRef.current?.pointerMove(x, y);
      }}
      onPointerDown={(e) => {
        wake();
        konamiResetRef.current();
        if (intel) {
          openIntel(false);
          return;
        }
        if (
          soloBountyOpenRef.current &&
          !eagleShieldRef.current &&
          !starWarsRef.current &&
          !localMpRef.current &&
          onlineModeRef.current === 'none' &&
          !menuRef.current &&
          !pausedRef.current
        ) {
          wrapRef.current?.focus({ preventScroll: true });
          return;
        }
        const [x, y] = toScene(e);
        const inLeftHalf = !localMpRef.current || x <= (sceneRef.current?.width ?? 0) / 2;
        if (!inLeftHalf) {
          wrapRef.current?.focus({ preventScroll: true });
          return;
        }
        padLetGo(true);
        if (byFinger(e)) {
          if (!fingerScreen) setFingerScreen(true);
          if (steerRef.current) return;
          steerRef.current = { id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, moved: false };
          sceneRef.current?.pointerMove(x, y);
        } else {
          lastMouseRef.current = { x: e.clientX, y: e.clientY };
          sceneRef.current?.pointerMove(x, y);
          if (e.button === 0) sceneRef.current?.press();
          else if (e.button === 2) fire(true);
        }
        wrapRef.current?.focus({ preventScroll: true });
      }}
      onPointerUp={(e) => {
        if (byFinger(e)) endFinger(e, true);
        else if (e.button === 0) sceneRef.current?.release();
        else if (e.button === 2) fire(false);
      }}
      onPointerLeave={(e) => {
        if (byFinger(e)) endFinger(e, false);
        else {
          fire(false);
          sceneRef.current?.pointerLeave();
        }
      }}
      onPointerCancel={(e) => {
        if (byFinger(e)) endFinger(e, false);
        else {
          fire(false);
          sceneRef.current?.pointerLeave();
        }
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label="A pixel-art fighter jet, built from stacked slices, flying over islands. Space moves between the overhead view, the view from behind the jet and the cockpit; arrow keys fly it, Shift fires the thrusters, Q and E fly a loop back or forward, F sets off a salvo of decoy flares, P pauses, the right mouse button fires the cannon and M a missile. A game controller works too. Diving into the ground crashes the jet: the pilot ejects and a new jet picks him up."
        role="img"
        className="absolute block"
        style={{ imageRendering: 'pixelated' }}
      />
      <canvas ref={fireRef} aria-hidden="true" className="pointer-events-none absolute block" />

      {/* Top right: Menu, Intel, Settings */}
      <div
        className="absolute z-[45] flex items-center gap-1.5"
        style={{
          right: 'max(16px, env(safe-area-inset-right))',
          top: 'max(16px, env(safe-area-inset-top))',
        }}
        onPointerDown={mine}
        onPointerMove={mine}
        onPointerUp={mine}
      >
        <button
          type="button"
          aria-expanded={menu}
          aria-label={menu ? 'Close menu' : 'Open menu'}
          className={`${cornerLook} ${menu ? 'bg-[#0b1a33]/90 ring-1 ring-white/30' : ''}`}
          style={{ textShadow: '0 1px 0 rgba(0,0,0,.45)', touchAction: 'manipulation' }}
          onClick={() => {
            wake();
            openIntel(false);
            if (menu) {
              if (hasStartedModeRef.current) closeMenu(true);
            } else {
              openMenu();
            }
          }}
        >
          Menu
        </button>
        {showHint && !localMp && onlineMode === 'none' && (
          <button
            type="button"
            aria-expanded={intel}
            aria-label={intel ? 'Hide controls list' : 'Show controls list'}
            className={`${cornerLook} ${intel ? 'bg-[#0b1a33]/90 ring-1 ring-white/30' : ''}`}
            style={{ textShadow: '0 1px 0 rgba(0,0,0,.45)', touchAction: 'manipulation' }}
            onClick={() => {
              wake();
              openIntel(!intel);
            }}
          >
            Intel
          </button>
        )}
        {onToggleSettings && (
          <button
            type="button"
            aria-expanded={settingsOpen}
            aria-label={settingsOpen ? 'Hide settings bar' : 'Open settings bar'}
            className={`${cornerLook} flex items-center gap-1.5 ${
              settingsOpen ? 'bg-[#0b1a33]/90 ring-1 ring-white/30' : ''
            }`}
            style={{ textShadow: '0 1px 0 rgba(0,0,0,.45)', touchAction: 'manipulation' }}
            onClick={() => {
              wake();
              onToggleSettings();
            }}
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>Settings</span>
          </button>
        )}
      </div>

      {/* Intel dialog */}
      {showHint && intel && (
        <div
          id="fj-intel"
          role="dialog"
          aria-label="Intel: the controls"
          className="absolute z-50 w-[min(23rem,calc(100%-2rem))] cursor-default overflow-y-auto rounded-[4px] bg-[#0b1a33]/90 p-3 font-mono text-[11px] leading-snug text-white/90"
          style={{
            right: 'max(16px, env(safe-area-inset-right))',
            top: 'calc(max(16px, env(safe-area-inset-top)) + 2.25rem)',
            maxHeight: 'calc(100% - 4.5rem)',
          }}
          onPointerDown={mine}
          onPointerMove={mine}
          onPointerUp={mine}
          onContextMenu={mine}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-1" role="tablist" aria-label="Controls for">
              {(
                [
                  ['pointer', 'Mouse + keys'],
                  [lessonFor === 'pad' ? 'pad' : 'ps', 'Controller'],
                  ['touch', 'Touch'],
                ] as const
              ).map(([k, label]) => {
                const on = k === lessonFor || (k === 'ps' && lessonFor === 'pad');
                return (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={`cursor-pointer rounded-[3px] px-2 py-1 uppercase leading-none tracking-[0.12em] outline-none focus-visible:ring-1 focus-visible:ring-white ${
                      on ? 'bg-white text-[#0b1a33]' : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                    onClick={() => setLessonFor(k)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <span className="uppercase tracking-[0.14em] text-white/50">Paused</span>
          </div>
          {lessonsFor(lessonFor, {
            stick: params.invertY,
            crash: params.crash,
            armed: params.weapons,
            hunted: params.weapons && params.foeFire && params.enemies > 0,
            ammo: params.ammo,
            missiles: params.missiles,
            reload: params.reload,
            flares: params.flares,
          }).map((l) => (
            <div key={l.title} className="mt-3">
              <p className="uppercase tracking-[0.18em] text-white/50">{l.title}</p>
              <dl className="mt-1.5 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5">
                {l.rows.map(([what, how]) => (
                  <div key={what} className="contents">
                    <dt className="uppercase tracking-[0.1em] text-white/70">{what}</dt>
                    <dd className="text-white">{how}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          {(lessonFor === 'ps' || lessonFor === 'pad') && (
            <div className="mt-3 rounded-[4px] border border-white/10 bg-white/[0.05] p-2.5">
              <p className="text-white/90">
                {padName
                  ? `Connected: ${padName}`
                  : padStatus === 'blocked'
                    ? 'Gamepad access is blocked inside this preview iframe.'
                    : padStatus === 'unfocused'
                      ? 'Click inside the game window, then press any button on your controller.'
                      : 'No controller detected yet — press any button or click Detect.'}
              </p>
              {padNotice && <p className="mt-1 text-[10px] text-[#ffd27a]">{padNotice}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className="cursor-pointer rounded-[3px] bg-white/15 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-white hover:bg-white/25"
                  onClick={() => {
                    void controllerCommandRef?.current?.detect();
                  }}
                >
                  Detect controller
                </button>
                {padName && (
                  <button
                    type="button"
                    className="cursor-pointer rounded-[3px] bg-white/10 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-white/85 hover:bg-white/20"
                    onClick={() => {
                      controllerCommandRef?.current?.calibrate();
                    }}
                  >
                    Calibrate center
                  </button>
                )}
                {padStatus === 'blocked' && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-[3px] bg-[#ffd27a] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0b1a33] hover:bg-[#ffe1a3]"
                  >
                    Open in new tab
                  </a>
                )}
              </div>
            </div>
          )}
          <p className="mt-3 text-white/50">
            {lessonFor === 'ps' || lessonFor === 'pad'
              ? `Options opens and shuts this. ${lessonFor === 'ps' ? 'Create' : 'View'} begins the tutorial.`
              : lessonFor === 'touch'
                ? 'Tap outside to shut this. Tutorial flies you through it all.'
                : 'I opens and shuts this. T begins the tutorial.'}
          </p>
        </div>
      )}

      {/* Tutorial step overlay */}
      {step &&
        (() => {
          const flyer = padInput || (buttons ? 'touch' : 'pointer');
          const ended = step.phase === 'end';
          const ticked = step.phase === 'done';
          const words =
            (ended
              ? { title: 'Tutorial complete', how: 'That is all of it. Intel has the list if anything slips. Good hunting.' }
              : lessonWords(step.id, flyer, params.invertY, step.view)) ?? { title: '', how: '' };

          return (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute left-1/2 top-[calc(max(16px,env(safe-area-inset-top))_+_2.5rem)] w-[min(25rem,calc(100%-2rem))] -translate-x-1/2 rounded-[4px] bg-[#0b1a33]/80 px-3 pb-3 pt-2.5 font-mono text-[11px] leading-snug text-white/90 min-[940px]:top-[max(16px,env(safe-area-inset-top))]"
            >
              <div className="flex items-center justify-between gap-3 uppercase leading-none tracking-[0.16em] text-white/55">
                <span>{ended ? 'Tutorial' : `Tutorial · ${step.group}`}</span>
                <span className="flex items-center gap-2.5">
                  {!ended && (
                    <span>
                      {String(step.index + 1).padStart(2, '0')} / {String(step.count).padStart(2, '0')}
                    </span>
                  )}
                  {!ended && (
                    <button
                      type="button"
                      className="pointer-events-auto cursor-pointer rounded-[3px] bg-white/10 px-1.5 py-1 uppercase leading-none tracking-[0.14em] text-white/85 outline-none hover:bg-white/20 focus-visible:ring-1 focus-visible:ring-white"
                      style={{ touchAction: 'manipulation' }}
                      aria-label="Skip this step"
                      onClick={skipStep}
                      onPointerDown={mine}
                      onPointerMove={mine}
                      onPointerUp={mine}
                    >
                      Skip{flyer === 'pointer' ? ' ↵' : flyer === 'touch' ? '' : ' R3'}
                    </button>
                  )}
                </span>
              </div>
              <p
                className="mt-2.5 text-[14px] uppercase leading-none tracking-[0.2em]"
                style={{ color: ticked || ended ? '#8dffb0' : '#ffffff' }}
              >
                {ticked ? '✓ ' : ''}
                {words.title}
              </p>
              <p className="mt-2 min-h-[2.75em] text-white/90">{words.how}</p>
              <p className="mt-1 min-h-[1.4em]" style={{ color: '#ffd27a' }}>
                {step.hint}
              </p>
              <div className="mt-1.5 flex gap-[3px]" aria-hidden="true">
                {Array.from({ length: step.count }, (_, i) => (
                  <span key={i} className="relative block h-[4px] flex-1 overflow-hidden bg-white/20">
                    <span
                      className="absolute inset-y-0 left-0 block"
                      style={{
                        width: `${(i < step.index || ended ? 1 : i === step.index ? step.progress : 0) * 100}%`,
                        backgroundColor: i < step.index || ended || ticked ? '#8dffb0' : '#ffffff',
                        transition: 'width 120ms linear',
                      }}
                    />
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

      {/* Center flash note */}
      {note && (
        <div
          key={note.n}
          className="pointer-events-none absolute inset-x-0 text-center font-mono uppercase leading-none text-white"
          style={{
            top: step ? 'max(30%, 11.5rem)' : '20%',
            textShadow: '0 1px 0 rgba(0,0,0,.6), 0 0 12px rgba(255,255,255,.5)',
            animation: 'fj-note 1.7s ease-out forwards',
          }}
          aria-live="polite"
        >
          <p className="text-[14px] tracking-[0.32em]">{note.text}</p>
          {note.sub && <p className="mt-2 text-[10px] tracking-[0.2em] text-white/80">{note.sub}</p>}
          <style>
            {
              '@keyframes fj-note{0%{opacity:0;transform:scale(1.5)}8%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion: reduce){@keyframes fj-note{0%,80%{opacity:1}100%{opacity:0}}}'
            }
          </style>
        </div>
      )}

      {/* Paused banner (hidden when official cockpit Menu UI or Online lobby is open) */}
      {paused && !menu && !onlineLobbyOpen && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#06101f]/40"
          role="status"
          aria-live="polite"
        >
          <div
            className="rounded-[4px] border border-white/20 bg-[#0b1a33]/70 px-6 py-4 text-center font-mono uppercase leading-none text-white"
            style={{ textShadow: '0 2px 0 rgba(0,0,0,.6)' }}
          >
            <p className="text-[18px] tracking-[0.42em]">Paused</p>
            <p className="mt-2.5 text-[10px] tracking-[0.24em] text-white/70">P to resume</p>
          </div>
        </div>
      )}

      {/* Solo HUD vs Server Multiplayer HUD vs Split-Screen Multiplayer LOCAL HUD */}
      {onlineMode !== 'none' ? (
        (() => {
          const sortedRoster = sortRoster(onlineSession.roster);
          const ownEntry = sortedRoster.find((r) => r.id === onlineSession.ownPlayerId);
          const winnerEntry = sortedRoster.find((r) => r.id === onlineSession.winnerId) ?? sortedRoster[0];
          const myCol = params.accentColor || '#f0580e';
          return (
            <>
              {/* Top-Left Live Scoreboard, Hull, Players, Room Code & Ping */}
              <div
                className="pointer-events-none absolute flex flex-col gap-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums"
                style={{
                  left: 'max(16px, env(safe-area-inset-left))',
                  top: 'max(16px, env(safe-area-inset-top))',
                  textShadow: '0 1px 0 rgba(0,0,0,.45)',
                }}
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/72 px-2.5 py-1.5">
                  <span className="flex items-center gap-1 text-[#8dffb0]">
                    <Wifi className="h-3 w-3" aria-hidden="true" />
                    <span>{onlineSession.roster.length}/{MAX_PLAYERS}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyOnlineInvite('code')}
                    className="pointer-events-auto cursor-pointer rounded-[2px] bg-white/10 px-1.5 py-0.5 text-[10px] text-white/90 hover:bg-white/20"
                    title="Copy room code"
                  >
                    {copiedWhat === 'code' ? 'Copied' : `RM ${onlineSession.roomId}`}
                  </button>
                  <span className="text-[#ffd27a]">FT{onlineSession.killGoal}</span>
                  <span className="flex items-center gap-[3px]" aria-label={`Hull ${hull[0]} of ${hull[1]}`}>
                    <span aria-hidden="true">Hull</span>
                    {Array.from({ length: hull[1] }, (_, i) => (
                      <span
                        key={i}
                        aria-hidden="true"
                        className="block h-[9px] w-[4px]"
                        style={{
                          backgroundColor: i < hull[0] ? (hull[0] <= 2 ? '#ff4a3d' : myCol) : 'rgba(255,255,255,.22)',
                        }}
                      />
                    ))}
                  </span>
                  {onlineSession.pingMs !== null && (
                    <span className="text-[10px] text-white/75">Ping: {onlineSession.pingMs} ms</span>
                  )}
                </div>

                {/* Compact Live Standings */}
                {sortedRoster.length > 0 && (
                  <div className="flex flex-col gap-0.5 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 text-[10px]">
                    {sortedRoster.slice(0, 5).map((r, idx) => {
                      const isSelf = r.id === onlineSession.ownPlayerId;
                      return (
                        <div
                          key={r.id}
                          className={`flex items-center justify-between gap-4 ${
                            isSelf ? 'font-bold text-[#ffd27a]' : r.ghost ? 'text-white/45' : 'text-white/85'
                          }`}
                        >
                          <span className="truncate">
                            {idx + 1}. {r.callsign}
                            {r.isHost ? ' *' : ''}
                            {r.ghost ? ' (DC)' : ''}
                          </span>
                          <span>
                            {String(r.kills).padStart(2, '0')}K · {r.deaths}D
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top-Center Rolling Kill Feed */}
              {onlineSession.killFeed.length > 0 && (
                <div
                  className="pointer-events-none absolute left-1/2 top-[max(16px,env(safe-area-inset-top))] z-20 flex -translate-x-1/2 flex-col items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em]"
                  aria-live="polite"
                >
                  {onlineSession.killFeed.slice(0, 4).map((kf) => (
                    <div
                      key={kf.id}
                      className={`flex items-center gap-2 rounded-[3px] px-2.5 py-1 ${
                        kf.isHighlight
                          ? 'border border-[#ffd27a]/60 bg-[#2a1806]/85 text-[#ffd27a]'
                          : 'bg-[#0b1a33]/75 text-white/90'
                      }`}
                    >
                      <span className="font-semibold">{kf.text}</span>
                      <span className="text-[9px] text-white/60">{kf.sub}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Non-Blocking Reconnecting Banner */}
              {onlineSession.phase === 'reconnecting' && (
                <div
                  className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-[4px] border border-[#ffd27a]/55 bg-[#0b1a33]/92 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#ffd27a] shadow-lg"
                  role="status"
                  aria-live="assertive"
                >
                  Reconnecting... {onlineSession.graceRemainingSec}s (Attempt {onlineSession.reconnectAttempt})
                </div>
              )}

              {/* Respawning Banner */}
              {!onlineAlive && onlineSession.phase === 'playing' && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[4px] border border-white/15 bg-[#0b1a33]/85 px-4 py-2 font-mono text-[12px] uppercase tracking-[0.22em] text-[#ffd27a]">
                  Respawning...
                </div>
              )}

              {/* Bottom-Left Online Pilot Weapons */}
              {params.weapons && (
                <p
                  className="pointer-events-none absolute flex items-center gap-3 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
                  style={{
                    left: 'max(16px, env(safe-area-inset-left))',
                    bottom: 'max(16px, env(safe-area-inset-bottom))',
                    textShadow: '0 1px 0 rgba(0,0,0,.45)',
                  }}
                >
                  <span className="font-semibold" style={{ color: myCol }}>
                    {ownEntry?.callsign ?? onlineSession.callsign}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span>Ammo</span>
                    {ammo.gunLoad > 0 ? (
                      <span className="block h-[9px] w-[2.4rem] bg-white/20">
                        <span className="block h-full bg-[#ffd27a]" style={{ width: `${ammo.gunLoad * 100}%` }} />
                      </span>
                    ) : (
                      <span>{ammo.roundsMax > 0 ? String(ammo.rounds).padStart(3, '0') : '∞'}</span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span>Msl</span>
                    <span>{ammo.missilesMax > 0 ? String(ammo.missiles).padStart(2, '0') : '∞'}</span>
                  </span>
                  {params.flares && (
                    <span className="flex items-center gap-1.5">
                      <span>Flr</span>
                      <span>{flareState.left}</span>
                    </span>
                  )}
                  <span className="text-[10px] text-white/55">RM {onlineSession.roomId}</span>
                </p>
              )}

              {/* Post-Match Leaderboard Overlay */}
              {onlineSession.phase === 'ended' && (
                <div
                  className="absolute inset-0 z-30 flex items-center justify-center bg-[#06101f]/75 p-4"
                  role="dialog"
                  aria-label="Online match leaderboard"
                  onPointerDown={mine}
                >
                  <div className="flex w-full max-w-[30rem] flex-col items-center gap-3 rounded-[6px] border border-white/20 bg-[#0b1a33]/95 px-6 py-5 text-center font-mono uppercase tracking-[0.14em] text-white shadow-2xl">
                    <div className="flex items-center gap-2 text-[#ffd27a]">
                      <Trophy className="h-5 w-5" aria-hidden="true" />
                      <p className="text-[18px] font-bold tracking-[0.22em]">
                        {winnerEntry ? `${winnerEntry.callsign} Wins` : 'Match Complete'}
                      </p>
                    </div>
                    <p className="text-[11px] text-white/70">First to {onlineSession.killGoal} pilot kills</p>

                    <div className="mt-1 w-full overflow-x-auto rounded-[4px] border border-white/10 bg-white/[0.03]">
                      <table className="w-full border-collapse text-left text-[11px] tabular-nums">
                        <thead>
                          <tr className="border-b border-white/10 text-[10px] text-white/55">
                            <th className="px-2.5 py-2">#</th>
                            <th className="px-2.5 py-2">Callsign</th>
                            <th className="px-2.5 py-2 text-right">Kills</th>
                            <th className="px-2.5 py-2 text-right">Deaths</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedRoster.map((r, idx) => {
                            const isSelf = r.id === onlineSession.ownPlayerId;
                            return (
                              <tr
                                key={r.id}
                                className={`border-b border-white/5 last:border-b-0 ${
                                  isSelf ? 'bg-[#ffd27a]/15 font-bold text-[#ffd27a]' : 'text-white/90'
                                }`}
                              >
                                <td className="px-2.5 py-1.5">{idx + 1}</td>
                                <td className="px-2.5 py-1.5">
                                  <span>{r.callsign}</span>
                                  {r.isHost && (
                                    <span className="ml-1.5 rounded-[2px] bg-white/15 px-1 py-0.5 text-[9px] text-white/80">
                                      HOST
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="ml-1.5 rounded-[2px] bg-[#ffd27a]/25 px-1 py-0.5 text-[9px] text-[#ffd27a]">
                                      YOU
                                    </span>
                                  )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right">{r.kills}</td>
                                <td className="px-2.5 py-1.5 text-right">{r.deaths}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-2 flex w-full flex-col gap-2 text-[12px]">
                      {onlineSession.isHost ? (
                        <>
                          <button
                            type="button"
                            onMouseEnter={() => setResultIndexSync(0)}
                            onClick={rematchOnline}
                            className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                              resultIndex === 0
                                ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                                : 'bg-white/15 text-white hover:bg-white/25'
                            }`}
                          >
                            Rematch
                          </button>
                          <button
                            type="button"
                            onMouseEnter={() => setResultIndexSync(1)}
                            onClick={() => leaveOnlineMatch(true)}
                            className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                              resultIndex === 1
                                ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                                : 'bg-white/15 text-white hover:bg-white/25'
                            }`}
                          >
                            Leave Match
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="rounded-[3px] border border-white/15 bg-white/[0.06] px-3 py-2 text-[10px] text-white/75">
                            Waiting for Host to start rematch...
                          </p>
                          <button
                            type="button"
                            onMouseEnter={() => setResultIndexSync(0)}
                            onClick={() => leaveOnlineMatch(true)}
                            className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                              resultIndex === 0
                                ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                                : 'bg-white/15 text-white hover:bg-white/25'
                            }`}
                          >
                            Leave Match
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        })()
      ) : !localMp ? (
        <>
          {/* Top-left kills, deaths & hull (Solo) OR Eagle Shield Escort HUD OR STARWARS Tatooine Survival HUD */}
          {starWars ? (
            <div
              className="pointer-events-none absolute flex flex-col gap-1.5 rounded-[4px] border border-[#f59e0b]/35 bg-[#1c1006]/78 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                top: 'max(16px, env(safe-area-inset-top))',
                textShadow: '0 1px 0 rgba(0,0,0,.5)',
              }}
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-[#fbbf24]">STARWARS</span>
                <span
                  className="rounded-[2px] bg-white/10 px-1.5 py-0.5 font-bold"
                  style={{
                    color: starWarsState.outcome === 'lost' ? '#ff6a5e' : '#fef08a',
                  }}
                >
                  {formatSurvivalTime(starWarsState.time)}
                </span>
                <span className="text-[#fcd34d]">
                  Best {formatSurvivalTime(Math.max(starWarsBestTime, starWarsState.time))}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[#fca5a5]">TIEs {String(starWarsState.kills).padStart(2, '0')}</span>
                <span className="text-[#86efac]">Hostiles {starWarsState.foesActive}</span>
                <span
                  className="flex items-center gap-[3px]"
                  aria-label={`X-Wing hull ${hull[0]} of ${hull[1]}`}
                >
                  <span className="mr-0.5 text-white/70" aria-hidden="true">
                    X-Wing
                  </span>
                  {Array.from({ length: hull[1] }, (_, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="block h-[9px] w-[4px]"
                      style={{
                        backgroundColor:
                          i < hull[0]
                            ? hull[0] <= 2
                              ? '#ff4a3d'
                              : '#fbbf24'
                            : 'rgba(255,255,255,.22)',
                      }}
                    />
                  ))}
                  <span className="ml-0.5 text-[10px] text-white/75" aria-hidden="true">
                    {hull[0]}/{hull[1]}
                  </span>
                </span>
              </div>
            </div>
          ) : eagleShield ? (
            <div
              className="pointer-events-none absolute flex flex-col gap-1.5 rounded-[4px] border border-[#7fb2ff]/30 bg-[#0b1a33]/75 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                top: 'max(16px, env(safe-area-inset-top))',
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex items-center gap-1 font-bold text-[#7fb2ff]">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Eagle Shield</span>
                </span>
                {batwingActive && (
                  <span className="rounded-[2px] border border-[#38bdf8]/45 bg-[#0c4a6e]/65 px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc]">
                    BATWING
                  </span>
                )}
                {xjetActive && (
                  <span className="rounded-[2px] border border-[#3b8ff5]/50 bg-[#0d285c]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#93c5fd]">
                    X-JET
                  </span>
                )}
                <span
                  className="rounded-[2px] bg-white/10 px-1.5 py-0.5 font-bold"
                  style={{
                    color:
                      eagleState.outcome === 'won'
                        ? '#8dffb0'
                        : eagleState.outcome === 'lost'
                          ? '#ff6a5e'
                          : eagleState.timeLeft <= 60
                            ? '#ffd27a'
                            : '#ffffff',
                  }}
                >
                  {formatMissionTime(eagleState.timeLeft)}
                </span>
                <span>Threats {String(eagleState.kills).padStart(2, '0')}</span>
                {(hull[0] < hull[1] || hull[1] > 6 || batwingActive || xjetActive) && (
                  <span
                    className={`flex items-center ${hull[1] > 12 ? 'gap-[1.5px]' : 'gap-[2px]'}`}
                    aria-label={`Player hull ${hull[0]} of ${hull[1]}`}
                  >
                    <span className="mr-0.5 text-white/70" aria-hidden="true">
                      {xjetActive ? 'XJ' : batwingActive ? 'BW' : 'Jet'}
                    </span>
                    {Array.from({ length: hull[1] }, (_, i) => (
                      <span
                        key={i}
                        aria-hidden="true"
                        className={`block h-[8px] ${hull[1] > 12 ? 'w-[2.5px]' : 'w-[3px]'}`}
                        style={{
                          backgroundColor:
                            i < hull[0]
                              ? hull[0] <= 2
                                ? '#ff4a3d'
                                : xjetActive
                                  ? i >= 6
                                    ? '#3b8ff5'
                                    : '#93c5fd'
                                  : batwingActive
                                    ? i >= 6
                                      ? '#38bdf8'
                                      : '#7dd3fc'
                                    : i >= 6
                                      ? '#8dffb0'
                                      : '#ffffff'
                              : 'rgba(255,255,255,.22)',
                        }}
                      />
                    ))}
                    {(batwingActive || xjetActive) && (
                      <span
                        className={`ml-1 text-[10px] ${xjetActive ? 'text-[#93c5fd]' : 'text-[#7dd3fc]'}`}
                        aria-hidden="true"
                      >
                        {hull[0]}/{hull[1]}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span style={{ color: '#7fb2ff' }}>Air Force 1</span>
                {eagleState.af1HullMax <= 25 ? (
                  <span
                    className="flex items-center gap-[2px]"
                    aria-label={`Air Force 1 hull ${eagleState.af1Hull} of ${eagleState.af1HullMax}`}
                  >
                    {Array.from({ length: eagleState.af1HullMax }, (_, i) => {
                      const low = eagleState.af1Hull <= Math.max(2, Math.floor(eagleState.af1HullMax * 0.25));
                      const warn = eagleState.af1Hull <= Math.floor(eagleState.af1HullMax * 0.5);
                      return (
                        <span
                          key={i}
                          aria-hidden="true"
                          className="block h-[9px] w-[3px]"
                          style={{
                            backgroundColor:
                              i < eagleState.af1Hull
                                ? low
                                  ? '#ff4a3d'
                                  : warn
                                    ? '#ffd27a'
                                    : '#7fb2ff'
                                : 'rgba(255,255,255,.22)',
                          }}
                        />
                      );
                    })}
                  </span>
                ) : (
                  <span
                    className="block h-[9px] w-[6.5rem] overflow-hidden bg-white/20"
                    aria-label={`Air Force 1 hull ${eagleState.af1Hull} of ${eagleState.af1HullMax}`}
                  >
                    <span
                      className="block h-full transition-all duration-150"
                      style={{
                        width: `${Math.max(0, Math.min(100, (eagleState.af1Hull / eagleState.af1HullMax) * 100))}%`,
                        backgroundColor:
                          eagleState.af1Hull <= eagleState.af1HullMax * 0.25
                            ? '#ff4a3d'
                            : eagleState.af1Hull <= eagleState.af1HullMax * 0.5
                              ? '#ffd27a'
                              : '#7fb2ff',
                      }}
                    />
                  </span>
                )}
                <span className="text-[10px] text-white/80">
                  {eagleState.af1Hull}/{eagleState.af1HullMax}
                </span>
                {!eagleState.af1Hull && <span style={{ color: '#ff6a5e' }}>Down</span>}
              </div>
            </div>
          ) : (
            (kills > 0 || deaths > 0 || hull[0] < hull[1] || hull[1] > 6 || batwingActive || xjetActive) &&
            params.weapons && (
              <p
                className="pointer-events-none absolute flex flex-wrap items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
                style={{
                  left: 'max(16px, env(safe-area-inset-left))',
                  top: 'max(16px, env(safe-area-inset-top))',
                  textShadow: '0 1px 0 rgba(0,0,0,.45)',
                }}
                aria-live="polite"
              >
                {batwingActive && (
                  <span className="rounded-[2px] border border-[#38bdf8]/45 bg-[#0c4a6e]/70 px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc]">
                    BATWING
                  </span>
                )}
                {xjetActive && (
                  <span className="rounded-[2px] border border-[#3b8ff5]/50 bg-[#0d285c]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#93c5fd]">
                    X-JET
                  </span>
                )}
                <span>Kills {String(kills).padStart(2, '0')}</span>
                <span>Deaths {String(deaths).padStart(2, '0')}</span>
                {(hull[0] < hull[1] || hull[1] > 6 || batwingActive || xjetActive) && (
                  <span
                    className={`flex items-center ${hull[1] > 12 ? 'gap-[1.5px]' : 'gap-[3px]'}`}
                    aria-label={`Hull ${hull[0]} of ${hull[1]}`}
                  >
                    <span aria-hidden="true">Hull</span>
                    {Array.from({ length: hull[1] }, (_, i) => (
                      <span
                        key={i}
                        aria-hidden="true"
                        className={`block h-[9px] ${hull[1] > 12 ? 'w-[2.5px]' : 'w-[4px]'}`}
                        style={{
                          backgroundColor:
                            i < hull[0]
                              ? hull[0] <= 2
                                ? '#ff4a3d'
                                : xjetActive
                                  ? i >= 6
                                    ? '#3b8ff5'
                                    : '#93c5fd'
                                  : batwingActive
                                    ? i >= 6
                                      ? '#38bdf8'
                                      : '#7dd3fc'
                                    : i >= 6
                                      ? '#8dffb0'
                                      : '#ffffff'
                              : 'rgba(255,255,255,.22)',
                        }}
                      />
                    ))}
                    <span className="ml-0.5 text-[10px] text-white/75" aria-hidden="true">
                      {hull[0]}/{hull[1]}
                    </span>
                  </span>
                )}
              </p>
            )
          )}

          {/* Rooster tally (10 kill streak Solo wingman) */}
          {!eagleShield && !starWars && (roosterState.alive || roosterKills > 0 || roosterDeaths > 0) && (
            <p
              className="pointer-events-none absolute flex items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                top: 'calc(max(16px, env(safe-area-inset-top)) + 2rem)',
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
              aria-live="polite"
            >
              <span style={{ color: '#8dffb0' }}>Rooster</span>
              <span>Kills {String(roosterKills).padStart(2, '0')}</span>
              <span>Deaths {String(roosterDeaths).padStart(2, '0')}</span>
              {roosterState.alive && (
                <>
                  <span>
                    Flares {roosterState.flares}/{roosterState.flaresMax}
                  </span>
                  <span style={{ color: '#fde047' }}>{Math.ceil(roosterState.timeLeft)}s</span>
                </>
              )}
              <span className="flex items-center gap-[3px]" aria-label={`Rooster hull ${roosterHull[0]} of ${roosterHull[1]}`}>
                <span aria-hidden="true">Hull</span>
                {Array.from({ length: roosterHull[1] }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className="block h-[9px] w-[4px]"
                    style={{ backgroundColor: i < roosterHull[0] ? '#8dffb0' : 'rgba(255,255,255,.22)' }}
                  />
                ))}
                <span className="ml-0.5 text-[10px] text-white/75" aria-hidden="true">
                  {roosterHull[0]}/{roosterHull[1]}
                </span>
              </span>
              {!roosterState.alive && (
                <span style={{ color: roosterState.downed ? '#ff6a5e' : '#fde047' }}>
                  {roosterState.downed ? 'Down' : 'RTB'}
                </span>
              )}
            </p>
          )}

          {/* Nighthawk tally (30 kill streak Solo stealth wingman) */}
          {!eagleShield && !starWars && (nighthawkState.alive || nighthawkKills > 0 || nighthawkDeaths > 0) && (
            <p
              className="pointer-events-none absolute flex items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                top: `calc(max(16px, env(safe-area-inset-top)) + ${
                  roosterState.alive || roosterKills > 0 || roosterDeaths > 0 ? '3.6rem' : '2rem'
                })`,
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
              aria-live="polite"
            >
              <span style={{ color: '#7dd3fc' }}>Nighthawk</span>
              <span>Kills {String(nighthawkKills).padStart(2, '0')}</span>
              <span>Deaths {String(nighthawkDeaths).padStart(2, '0')}</span>
              {nighthawkState.alive && (
                <>
                  <span>
                    Flares {nighthawkState.flares}/{nighthawkState.flaresMax}
                  </span>
                  <span style={{ color: '#fde047' }}>{Math.ceil(nighthawkState.timeLeft)}s</span>
                </>
              )}
              <span className="flex items-center gap-[3px]" aria-label={`Nighthawk hull ${nighthawkHull[0]} of ${nighthawkHull[1]}`}>
                <span aria-hidden="true">Hull</span>
                {Array.from({ length: nighthawkHull[1] }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className="block h-[9px] w-[4px]"
                    style={{ backgroundColor: i < nighthawkHull[0] ? '#60c4ff' : 'rgba(255,255,255,.22)' }}
                  />
                ))}
                <span className="ml-0.5 text-[10px] text-white/75" aria-hidden="true">
                  {nighthawkHull[0]}/{nighthawkHull[1]}
                </span>
              </span>
              {!nighthawkState.alive && (
                <span style={{ color: nighthawkState.downed ? '#ff6a5e' : '#fde047' }}>
                  {nighthawkState.downed ? 'Down' : 'RTB'}
                </span>
              )}
            </p>
          )}

          {/* Streak & Best */}
          {!starWars && params.score && (
            <p
              className="pointer-events-none absolute flex items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                top: `calc(max(16px, env(safe-area-inset-top)) + ${
                  eagleShield
                    ? '3.9rem'
                    : (roosterState.alive || roosterKills > 0 || roosterDeaths > 0) &&
                        (nighthawkState.alive || nighthawkKills > 0 || nighthawkDeaths > 0)
                      ? '5.2rem'
                      : roosterState.alive ||
                          roosterKills > 0 ||
                          roosterDeaths > 0 ||
                          nighthawkState.alive ||
                          nighthawkKills > 0 ||
                          nighthawkDeaths > 0
                        ? '3.6rem'
                        : '2rem'
                })`,
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
              aria-live="polite"
            >
              <span>Streak {String(streak).padStart(2, '0')}</span>
              <span>Best {String(highscore).padStart(2, '0')}</span>
            </p>
          )}

          {/* Solo Boss & City Kaiju Hull Bars */}
          {!eagleShield &&
            !starWars &&
            (starscreamState.active || megatronState.active || godzillaState.active || kingKongState.active) && (
              <div className="pointer-events-none absolute left-1/2 top-[calc(max(16px,env(safe-area-inset-top))_+_3.4rem)] z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 min-[1020px]:top-[max(16px,env(safe-area-inset-top))]">
                {starscreamState.active && (
                  <div
                    className="flex items-center gap-2 rounded-[4px] border border-[#c084fc]/60 bg-[#120924]/85 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums shadow-lg"
                    style={{ textShadow: '0 1px 0 rgba(0,0,0,.55)' }}
                    aria-live="polite"
                  >
                    <img
                      src="/assets/aistudio/decepticon_b351dc5d.png"
                      alt="Decepticon"
                      className="h-4 w-4 shrink-0 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="font-bold text-[#e879f9]">Starscream</span>
                    {starscreamState.hpMax <= 24 ? (
                      <span
                        className="flex items-center gap-[2px]"
                        aria-label={`Starscream hull ${starscreamState.hp} of ${starscreamState.hpMax}`}
                      >
                        {Array.from({ length: starscreamState.hpMax }, (_, i) => {
                          const low = starscreamState.hp <= Math.max(2, Math.floor(starscreamState.hpMax * 0.25));
                          const warn = starscreamState.hp <= Math.floor(starscreamState.hpMax * 0.5);
                          return (
                            <span
                              key={i}
                              aria-hidden="true"
                              className="block h-[9px] w-[4px]"
                              style={{
                                backgroundColor:
                                  i < starscreamState.hp
                                    ? low
                                      ? '#ff4a3d'
                                      : warn
                                        ? '#f472b6'
                                        : '#c084fc'
                                    : 'rgba(255,255,255,.2)',
                              }}
                            />
                          );
                        })}
                      </span>
                    ) : (
                      <span
                        className="block h-[9px] w-[6rem] overflow-hidden bg-white/20"
                        aria-label={`Starscream hull ${starscreamState.hp} of ${starscreamState.hpMax}`}
                      >
                        <span
                          className="block h-full transition-all duration-150"
                          style={{
                            width: `${Math.max(0, Math.min(100, (starscreamState.hp / starscreamState.hpMax) * 100))}%`,
                            backgroundColor:
                              starscreamState.hp <= starscreamState.hpMax * 0.25
                                ? '#ff4a3d'
                                : starscreamState.hp <= starscreamState.hpMax * 0.5
                                  ? '#f472b6'
                                  : '#c084fc',
                          }}
                        />
                      </span>
                    )}
                    <span className="text-[10px] text-[#f5d0fe]">
                      {starscreamState.hp}/{starscreamState.hpMax}
                    </span>
                  </div>
                )}

                {megatronState.active && (
                  <div
                    className="flex items-center gap-2 rounded-[4px] border border-[#f59e0b]/70 bg-[#1a0d04]/88 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums shadow-lg"
                    style={{ textShadow: '0 1px 0 rgba(0,0,0,.55)' }}
                    aria-live="polite"
                  >
                    <img
                      src="/assets/aistudio/decepticon_b351dc5d.png"
                      alt="Decepticon"
                      className="h-4 w-4 shrink-0 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="font-bold text-[#fbbf24]">Megatron</span>
                    {megatronState.hpMax <= 24 ? (
                      <span
                        className="flex items-center gap-[2px]"
                        aria-label={`Megatron hull ${megatronState.hp} of ${megatronState.hpMax}`}
                      >
                        {Array.from({ length: megatronState.hpMax }, (_, i) => {
                          const low = megatronState.hp <= Math.max(3, Math.floor(megatronState.hpMax * 0.25));
                          const warn = megatronState.hp <= Math.floor(megatronState.hpMax * 0.5);
                          return (
                            <span
                              key={i}
                              aria-hidden="true"
                              className="block h-[9px] w-[4px]"
                              style={{
                                backgroundColor:
                                  i < megatronState.hp
                                    ? low
                                      ? '#ff4a3d'
                                      : warn
                                        ? '#fb923c'
                                        : '#fbbf24'
                                    : 'rgba(255,255,255,.2)',
                              }}
                            />
                          );
                        })}
                      </span>
                    ) : (
                      <span
                        className="block h-[9px] w-[7.5rem] overflow-hidden bg-white/20"
                        aria-label={`Megatron hull ${megatronState.hp} of ${megatronState.hpMax}`}
                      >
                        <span
                          className="block h-full transition-all duration-150"
                          style={{
                            width: `${Math.max(0, Math.min(100, (megatronState.hp / megatronState.hpMax) * 100))}%`,
                            backgroundColor:
                              megatronState.hp <= megatronState.hpMax * 0.25
                                ? '#ff4a3d'
                                : megatronState.hp <= megatronState.hpMax * 0.5
                                  ? '#fb923c'
                                  : '#fbbf24',
                          }}
                        />
                      </span>
                    )}
                    <span className="text-[10px] text-[#fde68a]">
                      {megatronState.hp}/{megatronState.hpMax}
                    </span>
                  </div>
                )}

                {godzillaState.active && (
                  <div
                    className="flex items-center gap-2 rounded-[4px] border border-[#38bdf8]/75 bg-[#061324]/88 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums shadow-lg"
                    style={{ textShadow: '0 1px 0 rgba(0,0,0,.55)' }}
                    aria-live="polite"
                  >
                    <svg className="h-4 w-4 shrink-0 text-[#38bdf8]" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="M9 1l2 3-1 1 3 2-2 2 2 2-3 2v2H4v-2l2-3-2-2 2-2-1-2 2-1z" />
                    </svg>
                    <span className="font-bold text-[#38bdf8]">Godzilla</span>
                    <span
                      className="block h-[9px] w-[8.5rem] overflow-hidden bg-white/20"
                      aria-label={`Godzilla hull ${godzillaState.hp} of ${godzillaState.hpMax}`}
                    >
                      <span
                        className="block h-full transition-all duration-150"
                        style={{
                          width: `${Math.max(0, Math.min(100, (godzillaState.hp / Math.max(1, godzillaState.hpMax)) * 100))}%`,
                          backgroundColor:
                            godzillaState.hp <= godzillaState.hpMax * 0.25
                              ? '#ff4a3d'
                              : godzillaState.hp <= godzillaState.hpMax * 0.5
                                ? '#38bdf8'
                                : '#22d3ee',
                        }}
                      />
                    </span>
                    <span className="text-[10px] text-[#bae6fd]">
                      {godzillaState.hp}/{godzillaState.hpMax}
                    </span>
                  </div>
                )}

                {kingKongState.active && (
                  <div
                    className="flex items-center gap-2 rounded-[4px] border border-[#fbbf24]/70 bg-[#1c1610]/88 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums shadow-lg"
                    style={{ textShadow: '0 1px 0 rgba(0,0,0,.55)' }}
                    aria-live="polite"
                  >
                    <svg className="h-4 w-4 shrink-0 text-[#fbbf24]" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="M5 2h6l2 3v4l-2 2v3H5v-3L3 9V5l2-3zm1.5 4.5v1.5h1V6.5h-1zm2 0v1.5h1V6.5h-1z" />
                    </svg>
                    <span className="font-bold text-[#fbbf24]">King Kong</span>
                    <span
                      className="block h-[9px] w-[7.5rem] overflow-hidden bg-white/20"
                      aria-label={`King Kong hull ${kingKongState.hp} of ${kingKongState.hpMax}`}
                    >
                      <span
                        className="block h-full transition-all duration-150"
                        style={{
                          width: `${Math.max(0, Math.min(100, (kingKongState.hp / Math.max(1, kingKongState.hpMax)) * 100))}%`,
                          backgroundColor:
                            kingKongState.hp <= kingKongState.hpMax * 0.25
                              ? '#ff4a3d'
                              : kingKongState.hp <= kingKongState.hpMax * 0.5
                                ? '#fb923c'
                                : '#fbbf24',
                        }}
                      />
                    </span>
                    <span className="text-[10px] text-[#fde68a]">
                      {kingKongState.hp}/{kingKongState.hpMax}
                    </span>
                  </div>
                )}
              </div>
            )}

          {/* Stacked Flashing 5-second Solo Boss & Support Alert Popups */}
          {!eagleShield &&
            !starWars &&
            !menu &&
            !paused &&
            !intel &&
            (starscreamAlertOpen || megatronAlertOpen || roosterAlertOpen || nighthawkAlertOpen) && (
              <div
                className={`pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2.5 ${
                  [starscreamState.active, megatronState.active, godzillaState.active, kingKongState.active].filter(Boolean).length >= 2
                    ? 'top-[calc(max(16px,env(safe-area-inset-top))_+_10.4rem)] min-[1020px]:top-[calc(max(16px,env(safe-area-inset-top))_+_7.2rem)]'
                    : 'top-[calc(max(16px,env(safe-area-inset-top))_+_6.2rem)] min-[1020px]:top-[calc(max(16px,env(safe-area-inset-top))_+_3.1rem)]'
                }`}
              >
                {starscreamAlertOpen && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-center gap-3.5 rounded-[5px] border-2 border-[#d946ef] bg-[#160a2c]/90 px-5 py-2.5 font-mono uppercase text-white shadow-2xl"
                    style={{
                      animation: 'fj-decepticon-flash 0.36s ease-in-out infinite',
                      textShadow: '0 1px 0 rgba(0,0,0,.7), 0 0 12px rgba(217,70,239,0.75)',
                    }}
                  >
                    <img
                      src="/assets/aistudio/decepticon_b351dc5d.png"
                      alt="Decepticon logo"
                      className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="flex flex-col">
                      <span className="whitespace-nowrap text-[14px] font-bold tracking-[0.22em] text-[#f0abfc] sm:text-[16px]">
                        DECEPTICON DETECTED !
                      </span>
                      <span className="mt-1 text-[10px] tracking-[0.26em] text-[#88e8ff]">
                        STARSCREAM INBOUND
                      </span>
                    </div>
                  </div>
                )}

                {megatronAlertOpen && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-center gap-3.5 rounded-[5px] border-2 border-[#f59e0b] bg-[#1d0b05]/92 px-5 py-2.5 font-mono uppercase text-white shadow-2xl"
                    style={{
                      animation: 'fj-megatron-flash 0.34s ease-in-out infinite',
                      textShadow: '0 1px 0 rgba(0,0,0,.75), 0 0 12px rgba(245,158,11,0.8)',
                    }}
                  >
                    <img
                      src="/assets/aistudio/decepticon_b351dc5d.png"
                      alt="Decepticon logo"
                      className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="flex flex-col">
                      <span className="whitespace-nowrap text-[14px] font-bold tracking-[0.22em] text-[#fbbf24] sm:text-[16px]">
                        DECEPTICON LEADER DETECTED !
                      </span>
                      <span className="mt-1 text-[10px] tracking-[0.26em] text-[#fde68a]">
                        MEGATRON INBOUND
                      </span>
                    </div>
                  </div>
                )}

                {roosterAlertOpen && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex flex-col items-center rounded-[5px] border-2 border-[#facc15] bg-[#1f1904]/92 px-5 py-2.5 text-center font-mono uppercase text-[#fef08a] shadow-2xl"
                    style={{
                      animation: 'fj-rooster-flash 0.36s ease-in-out infinite',
                      textShadow: '0 1px 0 rgba(0,0,0,.75), 0 0 12px rgba(250,204,21,0.75)',
                    }}
                  >
                    <span className="whitespace-nowrap text-[15px] font-bold tracking-[0.22em] text-[#fde047] sm:text-[17px]">
                      LT. Bradley Shaw - ROOSTER
                    </span>
                    <span className="mt-1 text-[10px] tracking-[0.26em] text-[#fef9c3]">
                      TOPGUN Squadron
                    </span>
                  </div>
                )}

                {nighthawkAlertOpen && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex flex-col items-center rounded-[5px] border-2 border-[#38bdf8] bg-[#071729]/92 px-5 py-2.5 text-center font-mono uppercase text-[#bae6fd] shadow-2xl"
                    style={{
                      animation: 'fj-nighthawk-flash 0.36s ease-in-out infinite',
                      textShadow: '0 1px 0 rgba(0,0,0,.75), 0 0 12px rgba(56,189,248,0.75)',
                    }}
                  >
                    <span className="whitespace-nowrap text-[15px] font-bold tracking-[0.22em] text-[#7dd3fc] sm:text-[17px]">
                      F-117 NIGHTHAWK
                    </span>
                    <span className="mt-1 text-[10px] tracking-[0.26em] text-[#e0f2fe]">
                      STEALTH SUPPORT INBOUND
                    </span>
                  </div>
                )}

                <style>
                  {
                    '@keyframes fj-decepticon-flash{0%,100%{opacity:1;border-color:rgba(217,70,239,0.95);box-shadow:0 0 24px rgba(192,132,252,0.65)}50%{opacity:0.32;border-color:rgba(136,232,255,0.9);box-shadow:0 0 8px rgba(217,70,239,0.2)}}@keyframes fj-megatron-flash{0%,100%{opacity:1;border-color:rgba(245,158,11,0.98);box-shadow:0 0 24px rgba(251,191,36,0.72)}50%{opacity:0.32;border-color:rgba(255,90,48,0.92);box-shadow:0 0 8px rgba(245,158,11,0.25)}}@keyframes fj-rooster-flash{0%,100%{opacity:1;border-color:rgba(250,204,21,0.98);box-shadow:0 0 24px rgba(250,204,21,0.7)}50%{opacity:0.32;border-color:rgba(254,240,138,0.9);box-shadow:0 0 8px rgba(250,204,21,0.2)}}@keyframes fj-nighthawk-flash{0%,100%{opacity:1;border-color:rgba(56,189,248,0.98);box-shadow:0 0 24px rgba(96,196,255,0.7)}50%{opacity:0.32;border-color:rgba(186,230,253,0.9);box-shadow:0 0 8px rgba(56,189,248,0.2)}}@media (prefers-reduced-motion: reduce){@keyframes fj-decepticon-flash{0%,100%{opacity:1}}@keyframes fj-megatron-flash{0%,100%{opacity:1}}@keyframes fj-rooster-flash{0%,100%{opacity:1}}@keyframes fj-nighthawk-flash{0%,100%{opacity:1}}}'
                  }
                </style>
              </div>
            )}

          {/* Solo Mode Unified Launch Sequence Console */}
          {!eagleShield && !starWars && !localMp && onlineMode === 'none' && soloBountyOpen && (
            <div
              role="dialog"
              aria-label="SR-71 Launch Console"
              aria-hidden={menu || paused || intel}
              className={`absolute inset-0 z-20 flex items-center justify-center px-3 transition-opacity duration-150 ${
                menu || paused || intel ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
              }`}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
              }}
              onPointerMove={(e) => e.stopPropagation()}
            >
              <SoloLaunchConsole
                ref={soloConsoleRef}
                onActivity={() => wakeRef.current()}
                onWorldChange={(world) => {
                  sceneRef.current?.setSoloWorld(world);
                }}
                onLaunch={(world) => {
                  wakeRef.current();
                  dismissSoloBountyRef.current(world);
                }}
              />
            </div>
          )}

          {/* 5-second STARWARS Tatooine Survival Opening Banner */}
          {starWars && starWarsBannerOpen && !menu && !paused && !intel && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute left-1/2 top-[calc(max(16px,env(safe-area-inset-top))_+_4.4rem)] z-20 flex -translate-x-1/2 flex-col items-center rounded-[5px] border-2 border-[#f59e0b] bg-[#291306]/92 px-5 py-2.5 text-center font-mono uppercase text-[#fef3c7] shadow-2xl min-[1020px]:top-[max(16px,env(safe-area-inset-top))]"
              style={{
                animation: 'fj-tatooine-glow 1.1s ease-in-out infinite',
                textShadow: '0 1px 0 rgba(0,0,0,.75), 0 0 14px rgba(245,158,11,0.55)',
              }}
            >
              <span className="whitespace-nowrap text-[13px] font-bold tracking-[0.16em] text-[#fcd34d] sm:text-[15px]">
                THE INVASION of TATOOINE : CLONE WARS
              </span>
              <span className="mt-1 text-[10px] tracking-[0.22em] text-[#fca5a5]">
                 Tatooine: 19 BBY -- TIE SWARM INBOUND
              </span>
              <style>
                {
                  '@keyframes fj-tatooine-glow{0%,100%{border-color:rgba(245,158,11,0.98);box-shadow:0 0 24px rgba(245,158,11,0.65)}50%{border-color:rgba(252,211,77,0.9);box-shadow:0 0 10px rgba(217,119,6,0.35)}}@media (prefers-reduced-motion: reduce){@keyframes fj-tatooine-glow{0%,100%{box-shadow:0 0 14px rgba(245,158,11,0.45)}}}'
                }
              </style>
            </div>
          )}

          {/* STARWARS Game Over Overlay */}
          {starWars && starWarsState.outcome === 'lost' && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#180a04]/78 p-4"
              role="dialog"
              aria-label="STARWARS mission failed"
              onPointerDown={mine}
            >
              <div className="flex w-full max-w-[24rem] flex-col items-center gap-3 rounded-[6px] border border-[#f59e0b]/35 bg-[#1c0f06]/95 px-7 py-6 text-center font-mono uppercase tracking-[0.16em] text-white shadow-2xl">
                <div className="text-[11px] tracking-[0.24em] text-[#fbbf24]">
                  STARWARS · TATOOINE
                </div>
                <p className="text-[22px] font-bold tracking-[0.24em] text-[#ff6a5e]">
                  Mission Failed
                </p>
                <p className="text-[11px] normal-case tracking-[0.04em] text-white/80">
                  You DIED. Tatooine is COOKED!
                </p>
                <div className="my-1 grid w-full grid-cols-3 gap-2 rounded-[4px] border border-[#f59e0b]/20 bg-white/[0.04] px-3 py-2.5 text-[10px]">
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">Time</span>
                    <span className="text-[14px] font-bold text-[#fef08a]">
                      {formatSurvivalTime(starWarsState.time)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">Best</span>
                    <span className="text-[14px] font-bold text-[#fbbf24]">
                      {formatSurvivalTime(Math.max(starWarsBestTime, starWarsState.time))}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">TIEs</span>
                    <span className="text-[14px] font-bold text-[#fca5a5]">{starWarsState.kills}</span>
                  </div>
                </div>
                <div className="mt-1 flex w-full flex-col gap-2 text-[12px]">
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(0)}
                    onClick={enterStarWars}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 0
                        ? 'bg-white font-semibold text-[#1c0f06] ring-2 ring-[#fbbf24]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(1)}
                    onClick={exitStarWars}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 1
                        ? 'bg-white font-semibold text-[#1c0f06] ring-2 ring-[#fbbf24]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    JETFIRE
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(2)}
                    onClick={openMenu}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 2
                        ? 'bg-white font-semibold text-[#1c0f06] ring-2 ring-[#fbbf24]'
                        : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    Menu
                  </button>
                </div>
                {padName && (
                  <p className="mt-1 text-[10px] tracking-[0.14em] text-white/55">
                    D-Pad / Stick ↑↓ · {padInput === 'ps' ? '✕' : 'A'} Select
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Eagle Shield Win / Loss Result Overlay */}
          {eagleShield && (eagleState.outcome === 'won' || eagleState.outcome === 'lost') && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#06101f]/75 p-4"
              role="dialog"
              aria-label="Eagle Shield mission result"
              onPointerDown={mine}
            >
              <div className="flex w-full max-w-[24rem] flex-col items-center gap-3 rounded-[6px] border border-white/20 bg-[#0b1a33]/95 px-7 py-6 text-center font-mono uppercase tracking-[0.16em] text-white shadow-2xl">
                <div className="flex items-center gap-2 text-[11px] tracking-[0.22em] text-[#7fb2ff]">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  <span>Eagle Shield</span>
                </div>
                <p
                  className="text-[20px] font-bold tracking-[0.24em]"
                  style={{ color: eagleState.outcome === 'won' ? '#8dffb0' : '#ff6a5e' }}
                >
                  {eagleState.outcome === 'won' ? 'Mission Accomplished' : 'Mission Failed'}
                </p>
                <p className="text-[11px] normal-case tracking-[0.04em] text-white/80">
                  {eagleState.outcome === 'won'
                    ? 'Air Force 1 survived the opps. W in the chat.'
                    : 'Air Force 1 was shot down. The President is COOKED!.'}
                </p>
                <div className="my-1 grid w-full grid-cols-3 gap-2 rounded-[4px] border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[10px]">
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">Threats</span>
                    <span className="text-[14px] font-bold text-white">{eagleState.kills}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">AF1 Hull</span>
                    <span
                      className="text-[14px] font-bold"
                      style={{ color: eagleState.af1Hull > 0 ? '#7fb2ff' : '#ff6a5e' }}
                    >
                      {eagleState.af1Hull}/{eagleState.af1HullMax}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-white/50">Timer</span>
                    <span className="text-[14px] font-bold text-white">
                      {formatMissionTime(eagleState.timeLeft)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 flex w-full flex-col gap-2 text-[12px]">
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(0)}
                    onClick={enterEagleShield}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 0
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(1)}
                    onClick={exitEagleShield}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 1
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    JETFIRE
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(2)}
                    onClick={openMenu}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 2
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    Menu
                  </button>
                </div>
                {padName && (
                  <p className="mt-1 text-[10px] tracking-[0.14em] text-white/55">
                    D-Pad / Stick ↑↓ · {padInput === 'ps' ? '✕' : 'A'} Select
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Bottom-left ammo, missiles, flares readout */}
          {params.weapons && (
            <p
              className="pointer-events-none absolute flex items-center gap-3.5 rounded-[3px] bg-[#0b1a33]/55 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                bottom: 'max(16px, env(safe-area-inset-bottom))',
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
            >
              <span
                className="flex items-center gap-2"
                aria-label={
                  ammo.gunLoad > 0
                    ? 'Cannon reloading'
                    : `Cannon: ${ammo.roundsMax > 0 ? ammo.rounds : 'unlimited'} rounds`
                }
              >
                {params.pilotName && (
                  <span aria-hidden="true" style={{ color: params.accentColor }}>
                    {params.pilotName}
                  </span>
                )}
                <span aria-hidden="true">Ammo</span>
                {ammo.gunLoad > 0 ? (
                  <span aria-hidden="true" className="block h-[9px] w-[2.6rem] bg-white/20">
                    <span className="block h-full bg-[#ffd27a]" style={{ width: `${ammo.gunLoad * 100}%` }} />
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-block w-[2.6rem]"
                    style={{
                      color: ammo.roundsMax > 0 && ammo.rounds <= ammo.roundsMax * 0.15 ? '#ff6a5e' : undefined,
                    }}
                  >
                    {ammo.roundsMax > 0 ? String(ammo.rounds).padStart(3, '0') : '∞'}
                  </span>
                )}
              </span>

              <span
                className="flex items-center gap-2"
                aria-label={
                  ammo.missileLoad > 0
                    ? 'Missiles reloading'
                    : `Missiles: ${ammo.missilesMax > 0 ? ammo.missiles : 'unlimited'}`
                }
              >
                <span aria-hidden="true">Msl</span>
                {ammo.missilesMax <= 0 ? (
                  <span aria-hidden="true">∞</span>
                ) : ammo.missilesMax > 12 ? (
                  <span aria-hidden="true" className="relative inline-block w-[2rem]">
                    {ammo.missileLoad > 0 ? (
                      <span className="block h-[9px] bg-white/20">
                        <span className="block h-full bg-[#ffd27a]" style={{ width: `${ammo.missileLoad * 100}%` }} />
                      </span>
                    ) : (
                      String(ammo.missiles).padStart(2, '0')
                    )}
                  </span>
                ) : (
                  <span aria-hidden="true" className="flex items-center gap-[3px]">
                    {Array.from({ length: ammo.missilesMax }, (_, i) => {
                      const loading = ammo.missileLoad > 0;
                      const full = loading
                        ? i < Math.floor(ammo.missileLoad * ammo.missilesMax)
                        : i < ammo.missiles;
                      return (
                        <span
                          key={i}
                          className="block h-[9px] w-[4px]"
                          style={{
                            backgroundColor: full ? (loading ? '#ffd27a' : '#ffffff') : 'rgba(255,255,255,.22)',
                          }}
                        />
                      );
                    })}
                  </span>
                )}
              </span>

              {params.flares && (
                <span
                  className="flex items-center gap-2"
                  aria-label={
                    flareState.left > 0 ? `Flare sets: ${flareState.left} of ${flareState.max} left` : 'Flare sets: recharging'
                  }
                >
                  <span aria-hidden="true">Flr</span>
                  {flareState.load > 0 && flareState.left < flareState.max ? (
                    <span aria-hidden="true" className="block h-[9px] w-[2rem] bg-white/20">
                      <span className="block h-full bg-[#ffd27a]" style={{ width: `${flareState.load * 100}%` }} />
                    </span>
                  ) : (
                    <span aria-hidden="true" className="flex items-center gap-[3px]">
                      {Array.from({ length: flareState.max }, (_, i) => (
                        <span
                          key={i}
                          className="block h-[9px] w-[4px]"
                          style={{ backgroundColor: i < flareState.left ? '#ffe38a' : 'rgba(255,255,255,.22)' }}
                        />
                      ))}
                    </span>
                  )}
                </span>
              )}
            </p>
          )}
        </>
      ) : (
        <>
          {/* Player 1 Top-Left HUD (Left Half) */}
          <div
            className="pointer-events-none absolute flex flex-wrap items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums"
            style={{
              left: 'max(16px, env(safe-area-inset-left))',
              top: 'max(16px, env(safe-area-inset-top))',
              textShadow: '0 1px 0 rgba(0,0,0,.45)',
            }}
            aria-live="polite"
          >
            <span className="font-bold" style={{ color: params.accentColor || '#f0580e' }}>
              P1
            </span>
            <span>
              Kills {String(mpState.p1.kills).padStart(2, '0')}/{String(mpState.goal).padStart(2, '0')}
            </span>
            <span className="flex items-center gap-[3px]" aria-label={`Player 1 hull ${mpState.p1.hull} of ${mpState.p1.hullMax}`}>
              <span aria-hidden="true">Hull</span>
              {Array.from({ length: mpState.p1.hullMax }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="block h-[9px] w-[4px]"
                  style={{
                    backgroundColor:
                      i < mpState.p1.hull ? (mpState.p1.hull <= 2 ? '#ff4a3d' : '#ffffff') : 'rgba(255,255,255,.22)',
                  }}
                />
              ))}
            </span>
            <span className="text-[10px] text-white/60">{padName ? 'Pad 1' : 'WASD'}</span>
          </div>

          {/* Player 2 Top-Left-of-Right-Half HUD */}
          <div
            className="pointer-events-none absolute flex flex-wrap items-center gap-2.5 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/95 tabular-nums"
            style={{
              left: 'calc(50% + 16px)',
              top: 'max(16px, env(safe-area-inset-top))',
              textShadow: '0 1px 0 rgba(0,0,0,.45)',
            }}
            aria-live="polite"
          >
            <span className="font-bold" style={{ color: params.p2CanopyColor || '#8dffb0' }}>
              P2
            </span>
            <span>
              Kills {String(mpState.p2.kills).padStart(2, '0')}/{String(mpState.goal).padStart(2, '0')}
            </span>
            <span className="flex items-center gap-[3px]" aria-label={`Player 2 hull ${mpState.p2.hull} of ${mpState.p2.hullMax}`}>
              <span aria-hidden="true">Hull</span>
              {Array.from({ length: mpState.p2.hullMax }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="block h-[9px] w-[4px]"
                  style={{
                    backgroundColor:
                      i < mpState.p2.hull ? (mpState.p2.hull <= 2 ? '#ff4a3d' : '#8dffb0') : 'rgba(255,255,255,.22)',
                  }}
                />
              ))}
            </span>
            <span className="text-[10px] text-white/60">{pad2Name ? 'Pad 2' : 'Arrows'}</span>
          </div>

          {/* Center Respawn Indicators */}
          {!mpState.p1.alive && mpState.winner === 0 && (
            <div className="pointer-events-none absolute left-1/4 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[4px] bg-[#0b1a33]/80 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#ffd27a]">
              P1 Respawning...
            </div>
          )}
          {!mpState.p2.alive && mpState.winner === 0 && (
            <div className="pointer-events-none absolute left-3/4 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[4px] bg-[#0b1a33]/80 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#8dffb0]">
              P2 Respawning...
            </div>
          )}

          {/* Player 1 Bottom-Left Ammo HUD */}
          {params.weapons && (
            <p
              className="pointer-events-none absolute flex items-center gap-3 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                left: 'max(16px, env(safe-area-inset-left))',
                bottom: 'max(16px, env(safe-area-inset-bottom))',
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
            >
              <span className="flex items-center gap-1.5">
                <span>Ammo</span>
                {mpState.p1.gunLoad > 0 ? (
                  <span className="block h-[9px] w-[2.4rem] bg-white/20">
                    <span className="block h-full bg-[#ffd27a]" style={{ width: `${mpState.p1.gunLoad * 100}%` }} />
                  </span>
                ) : (
                  <span>{mpState.p1.roundsMax > 0 ? String(mpState.p1.rounds).padStart(3, '0') : '∞'}</span>
                )}
              </span>
              <span className="flex items-center gap-1.5">
                <span>Msl</span>
                <span>{mpState.p1.missilesMax > 0 ? String(mpState.p1.missiles).padStart(2, '0') : '∞'}</span>
              </span>
              {params.flares && (
                <span className="flex items-center gap-1.5">
                  <span>Flr</span>
                  <span>{mpState.p1.flareLeft}</span>
                </span>
              )}
            </p>
          )}

          {/* Center Goal Pill */}
          <div
            className="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 rounded-[3px] border border-white/15 bg-[#0b1a33]/75 px-2.5 py-1.5 font-mono text-[10px] uppercase leading-none tracking-[0.16em] text-white/85 tabular-nums min-[860px]:block"
            style={{ bottom: 'max(16px, env(safe-area-inset-bottom))' }}
          >
            FT{mpState.goal} · P1 {mpState.p1.kills} - {mpState.p2.kills} P2
          </div>

          {/* Player 2 Bottom-Right Ammo HUD */}
          {params.weapons && (
            <p
              className="pointer-events-none absolute flex items-center gap-3 rounded-[3px] bg-[#0b1a33]/65 px-2.5 py-1.5 font-mono text-[11px] uppercase leading-none tracking-[0.14em] text-white/90 tabular-nums"
              style={{
                right: 'max(16px, env(safe-area-inset-right))',
                bottom: 'max(16px, env(safe-area-inset-bottom))',
                textShadow: '0 1px 0 rgba(0,0,0,.45)',
              }}
            >
              <span className="flex items-center gap-1.5">
                <span>Ammo</span>
                {mpState.p2.gunLoad > 0 ? (
                  <span className="block h-[9px] w-[2.4rem] bg-white/20">
                    <span className="block h-full bg-[#ffd27a]" style={{ width: `${mpState.p2.gunLoad * 100}%` }} />
                  </span>
                ) : (
                  <span>{mpState.p2.roundsMax > 0 ? String(mpState.p2.rounds).padStart(3, '0') : '∞'}</span>
                )}
              </span>
              <span className="flex items-center gap-1.5">
                <span>Msl</span>
                <span>{mpState.p2.missilesMax > 0 ? String(mpState.p2.missiles).padStart(2, '0') : '∞'}</span>
              </span>
              {params.flares && (
                <span className="flex items-center gap-1.5">
                  <span>Flr</span>
                  <span>{mpState.p2.flareLeft}</span>
                </span>
              )}
            </p>
          )}

          {/* Local 2P Victory Overlay */}
          {mpState.winner !== 0 && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#06101f]/70"
              role="dialog"
              aria-label="Match result"
              onPointerDown={mine}
            >
              <div className="flex min-w-[18rem] flex-col items-center gap-3 rounded-[6px] border border-white/20 bg-[#0b1a33]/95 px-8 py-6 text-center font-mono uppercase tracking-[0.18em] text-white">
                <p
                  className="text-[20px] font-bold tracking-[0.28em]"
                  style={{ color: mpState.winner === 1 ? params.accentColor || '#f0580e' : params.p2CanopyColor || '#8dffb0' }}
                >
                  Player {mpState.winner} Wins
                </p>
                <p className="text-[11px] text-white/70">First to {mpState.goal} kills</p>
                <p className="my-1 text-[16px] tabular-nums tracking-[0.24em]">
                  P1 {mpState.p1.kills} — {mpState.p2.kills} P2
                </p>
                <div className="mt-2 flex w-full flex-col gap-2 text-[12px]">
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(0)}
                    onClick={rematchLocalMp}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 0
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    Rematch
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(1)}
                    onClick={exitLocalMp}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 1
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    JETFIRE
                  </button>
                  <button
                    type="button"
                    onMouseEnter={() => setResultIndexSync(2)}
                    onClick={openMenu}
                    className={`cursor-pointer rounded-[3px] px-4 py-2 transition-colors ${
                      resultIndex === 2
                        ? 'bg-white font-semibold text-[#0b1a33] ring-2 ring-[#7fb2ff]'
                        : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Phone Gamepad Layout Overlay */}
      {buttons && !localMp && !menu && !(soloBountyOpen && !eagleShield && !starWars && onlineMode === 'none') && (
        <div
          aria-label="Mobile flight controls"
          className="pointer-events-none absolute inset-0 z-10 select-none"
        >
          {/* Bottom-left: LS Virtual Analog Stick */}
          <div
            role="application"
            aria-label="Left Stick (LS): Steer, climb and dive"
            className="pointer-events-auto absolute flex items-center justify-center rounded-full border border-[#0b1a33]/75 bg-white/40 shadow-sm"
            style={{
              left: 'max(22px, env(safe-area-inset-left))',
              bottom: 'calc(max(16px, env(safe-area-inset-bottom)) + 1.5rem)',
              width: `calc(clamp(96px, 34vmin, 158px) * ${lsScale})`,
              height: `calc(clamp(96px, 34vmin, 158px) * ${lsScale})`,
              touchAction: 'none',
              opacity: lsOffset.active ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
            }}
            onPointerDown={lsDown}
            onPointerMove={lsMove}
            onPointerUp={lsUp}
            onPointerCancel={lsUp}
            onLostPointerCapture={lsUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="flex items-center justify-center rounded-full border border-[#0b1a33]/80 bg-white/85 font-sans font-semibold text-[#0b1a33] shadow-sm transition-transform duration-75"
              style={{
                width: '56%',
                height: '56%',
                fontSize: `${Math.round(20 * Math.max(0.85, lsScale))}px`,
                transform: `translate(${lsOffset.x}px, ${lsOffset.y}px)`,
              }}
            >
              LS
            </div>
          </div>

          {/* Bottom-center: Select & Start circular buttons */}
          <div
            className="pointer-events-auto absolute flex items-start gap-[clamp(18px,5.8vw,46px)]"
            style={{
              left: '47%',
              transform: 'translateX(-50%)',
              bottom: 'calc(max(12px, env(safe-area-inset-bottom)) + 1rem)',
              opacity: touchFlash.select || touchFlash.start ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
            }}
            onPointerDown={mine}
            onPointerMove={mine}
            onPointerUp={mine}
          >
            <button
              type="button"
              aria-label="Select: Transform jet model"
              className="flex cursor-pointer flex-col items-center gap-1 outline-none"
              style={{ touchAction: 'manipulation' }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                pulseBtn('select', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('select', false);
              }}
              onPointerCancel={() => pulseBtn('select', false)}
              onClick={(e) => {
                e.stopPropagation();
                transformJetRef.current();
              }}
            >
              <span className="block h-[clamp(26px,8vmin,38px)] w-[clamp(26px,8vmin,38px)] rounded-full border border-[#0b1a33]/80 bg-white/80 shadow-sm" />
              <span
                className="text-[11px] font-medium leading-none tracking-wide text-[#0b1a33] sm:text-[12px]"
                style={{ textShadow: '0 0 6px rgba(255,255,255,0.75)' }}
              >
                Select
              </span>
            </button>

            <button
              type="button"
              aria-label="Start: Open game menu"
              className="flex cursor-pointer flex-col items-center gap-1 outline-none"
              style={{ touchAction: 'manipulation' }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                pulseBtn('start', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('start', false);
              }}
              onPointerCancel={() => pulseBtn('start', false)}
              onClick={(e) => {
                e.stopPropagation();
                if (menu) closeMenu(true);
                else openMenu();
              }}
            >
              <span className="block h-[clamp(26px,8vmin,38px)] w-[clamp(26px,8vmin,38px)] rounded-full border border-[#0b1a33]/80 bg-white/80 shadow-sm" />
              <span
                className="text-[11px] font-medium leading-none tracking-wide text-[#0b1a33] sm:text-[12px]"
                style={{ textShadow: '0 0 6px rgba(255,255,255,0.75)' }}
              >
                Start
              </span>
            </button>
          </div>

          {/* Right control cluster: Y -> LB/RB -> LT -> X/B -> A/RT */}
          <div
            className="pointer-events-none absolute grid grid-cols-2 content-between items-center justify-items-center gap-x-[clamp(14px,3.6vw,36px)]"
            style={{
              right: 'max(22px, calc(env(safe-area-inset-right) + 0.9rem))',
              top: 'calc(max(12px, env(safe-area-inset-top)) + 1.85rem)',
              bottom: 'calc(max(16px, env(safe-area-inset-bottom)) + 1.5rem)',
              maxHeight: '430px',
              marginTop: 'auto',
            }}
          >
            {/* Row 1: Y (Change view) */}
            <button
              type="button"
              aria-label="Y: Change view"
              className={`${phoneKeyLook} pointer-events-auto col-span-2 h-[clamp(36px,11.2vmin,54px)] w-[clamp(36px,11.2vmin,54px)] rounded-full text-[clamp(14px,4.4vmin,20px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.Y ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                pulseBtn('Y', true);
                nextView();
              }}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('Y', false);
              }}
              onPointerCancel={() => pulseBtn('Y', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              Y
            </button>

            {/* Row 2: LB (Back loop) and RB (Forward loop) */}
            <button
              type="button"
              aria-label="LB: Back loop"
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(32px,9.5vmin,46px)] w-[clamp(60px,10.2vw,94px)] rounded-[10px] text-[clamp(13px,3.8vmin,17px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.LB ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                pulseBtn('LB', true);
                if (!queueOnlineAction(BTN_LOOP_BACK)) {
                  sceneRef.current?.loop(1);
                }
              }}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('LB', false);
              }}
              onPointerCancel={() => pulseBtn('LB', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              LB
            </button>

            <button
              type="button"
              aria-label="RB: Forward loop"
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(32px,9.5vmin,46px)] w-[clamp(60px,10.2vw,94px)] rounded-[10px] text-[clamp(13px,3.8vmin,17px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.RB ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                pulseBtn('RB', true);
                if (!queueOnlineAction(BTN_LOOP_FWD)) {
                  sceneRef.current?.loop(-1);
                }
              }}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('RB', false);
              }}
              onPointerCancel={() => pulseBtn('RB', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              RB
            </button>

            {/* Row 3: LT (Flares) */}
            <button
              type="button"
              aria-label={
                params.flares
                  ? `LT: Deploy flares${flareState.max > 0 ? `, ${flareState.left} of ${flareState.max} left` : ''}`
                  : 'LT: Flares'
              }
              className={`${phoneKeyLook} pointer-events-auto col-span-2 h-[clamp(32px,9.5vmin,46px)] w-[clamp(60px,10.2vw,94px)] rounded-[10px] text-[clamp(13px,3.8vmin,17px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.LT ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={flareTap}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('LT', false);
              }}
              onPointerCancel={() => pulseBtn('LT', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              LT
            </button>

            {/* Row 4: X (Gun) and B (Missile) */}
            <button
              type="button"
              aria-label={
                ammo.gunLoad > 0
                  ? 'X: Cannon reloading'
                  : `X: Hold to fire cannon${ammo.roundsMax > 0 ? `, ${ammo.rounds} rounds left` : ''}`
              }
              aria-pressed={shooting}
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(48px,15.8vmin,72px)] w-[clamp(48px,15.8vmin,72px)] rounded-full text-[clamp(16px,5.2vmin,24px)]`}
              style={{
                touchAction: 'none',
                opacity: shooting ? Math.min(1, phoneAlpha + 0.38) : phoneAlpha,
              }}
              onPointerDown={gunOn}
              onPointerMove={mine}
              onPointerUp={gunOff}
              onPointerCancel={gunOff}
              onLostPointerCapture={gunOff}
              onContextMenu={(e) => e.preventDefault()}
            >
              X
            </button>

            <button
              type="button"
              aria-label={
                ammo.missileLoad > 0
                  ? 'B: Missiles reloading'
                  : `B: Fire missile${ammo.missilesMax > 0 ? `, ${ammo.missiles} left` : ''}`
              }
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(48px,15.8vmin,72px)] w-[clamp(48px,15.8vmin,72px)] rounded-full text-[clamp(16px,5.2vmin,24px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.B ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={missileTap}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('B', false);
              }}
              onPointerCancel={() => pulseBtn('B', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              B
            </button>

            {/* Row 5: A (Barrel roll) and RT (Boost) */}
            <button
              type="button"
              aria-label="A: Barrel roll"
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(35px,11.2vmin,52px)] w-[clamp(62px,10.4vw,96px)] rounded-[10px] text-[clamp(14px,4vmin,18px)]`}
              style={{
                touchAction: 'none',
                opacity: touchFlash.A ? Math.min(1, phoneAlpha + 0.35) : phoneAlpha,
              }}
              onPointerDown={(e) => {
                wake();
                e.stopPropagation();
                secretPushRef.current('a');
                pulseBtn('A', true);
                if (!queueOnlineAction(BTN_ROLL, 'roll')) {
                  sceneRef.current?.roll();
                }
              }}
              onPointerMove={mine}
              onPointerUp={(e) => {
                e.stopPropagation();
                pulseBtn('A', false);
              }}
              onPointerCancel={() => pulseBtn('A', false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              A
            </button>

            <button
              type="button"
              aria-label="RT: Hold for thrusters boost"
              aria-pressed={boosting}
              className={`${phoneKeyLook} pointer-events-auto h-[clamp(35px,11.2vmin,52px)] w-[clamp(62px,10.4vw,96px)] rounded-[10px] text-[clamp(14px,4vmin,18px)]`}
              style={{
                touchAction: 'none',
                opacity: boosting ? Math.min(1, phoneAlpha + 0.38) : phoneAlpha,
              }}
              onPointerDown={boostOn}
              onPointerMove={mine}
              onPointerUp={boostOff}
              onPointerCancel={boostOff}
              onLostPointerCapture={boostOff}
              onContextMenu={(e) => e.preventDefault()}
            >
              RT
            </button>
          </div>
        </div>
      )}

      {/* Official Startup / Pause Cockpit Menu UI */}
      {menu && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#06101f]/55 px-3"
          role="dialog"
          aria-label="Game menu"
          onPointerDown={(e) => {
            wake();
            e.stopPropagation();
          }}
          onPointerMove={(e) => e.stopPropagation()}
        >
          <GameMenuConsole
            ref={menuConsoleRef}
            selectedModel={playerModel}
            padConnected={Boolean(padName || pad2Name)}
            onSelectModel={selectPlayerModel}
            onStartJetfire={enterJetfire}
            onStartStarWars={enterStarWars}
            onStartEagleShield={enterEagleShield}
            onStartLocalMp={enterLocalMp}
            onOpenOnline={() => openOnlineLobby('host')}
            onStartTutorial={enterTutorialFromMenu}
            onToggleSettings={() => onToggleSettingsRef.current?.()}
            onActivity={() => wakeRef.current()}
          />
        </div>
      )}

      {/* Multiplayer Online PeerJS P2P Lobby Modal */}
      {onlineLobbyOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#06101f]/75 p-4"
          role="dialog"
          aria-label="Multiplayer Online Lobby"
          onPointerDown={mine}
          onPointerMove={mine}
          onPointerUp={mine}
        >
          <div className="flex max-h-[92vh] w-full max-w-[30rem] flex-col gap-3 overflow-y-auto rounded-[6px] border border-white/20 bg-[#0b1a33]/95 p-5 font-mono text-[12px] text-white/90 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 uppercase tracking-[0.18em]">
                <Globe className="h-4 w-4 text-[#7fb2ff]" aria-hidden="true" />
                <span className="font-bold text-white">Multiplayer Online</span>
              </div>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#8dffb0]">
                P2P WebRTC · Max {MAX_PLAYERS}
              </span>
            </div>

            {/* Callsign input */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="fj-callsign"
                className="w-24 shrink-0 text-[10px] uppercase tracking-[0.16em] text-white/60"
              >
                Callsign
              </label>
              <input
                id="fj-callsign"
                type="text"
                maxLength={16}
                value={onlineCallsign}
                onChange={(e) => setOnlineCallsign(e.target.value.toUpperCase())}
                className="w-full rounded-[3px] border border-white/20 bg-white/[0.06] px-2.5 py-1.5 text-[12px] uppercase tracking-[0.16em] text-white outline-none focus:border-white/60"
                placeholder="MAVERICK"
              />
            </div>

            {/* Quick Play + Rejoin (Doodle Shooter one-click matchmaking) */}
            {!onlineSession.roomId && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={quickPlayOnline}
                  disabled={onlineSession.phase === 'connecting' || onlineUiStatus.isSearching}
                  className="flex-1 cursor-pointer rounded-[3px] bg-[#22c55e] px-4 py-2.5 text-[12px] font-bold uppercase tracking-[0.18em] text-[#052010] hover:bg-[#38d873] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {onlineSession.phase === 'connecting' && onlineUiStatus.statusText
                    ? onlineUiStatus.statusText
                    : onlineSession.phase === 'connecting'
                      ? 'Connecting...'
                      : 'Quick Play'}
                </button>
                {onlineUiStatus.lastRoomCode && (
                  <button
                    type="button"
                    onClick={() => joinOnlineRoom(onlineUiStatus.lastRoomCode)}
                    disabled={onlineSession.phase === 'connecting' || onlineUiStatus.isSearching}
                    className="cursor-pointer rounded-[3px] border border-white/25 bg-white/10 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-45"
                    title={`Rejoin room ${onlineUiStatus.lastRoomCode}`}
                  >
                    Rejoin {onlineUiStatus.lastRoomCode}
                  </button>
                )}
              </div>
            )}

            {/* Host vs Join tabs */}
            <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Online lobby mode">
              <button
                type="button"
                role="tab"
                aria-selected={onlineTab === 'host'}
                onClick={() => setOnlineTab('host')}
                className={`cursor-pointer rounded-[3px] px-3 py-2 text-[11px] uppercase tracking-[0.16em] ${
                  onlineTab === 'host' ? 'bg-white font-semibold text-[#0b1a33]' : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                Create Room
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={onlineTab === 'join'}
                onClick={() => {
                  setOnlineTab('join');
                  void refreshOnlineRooms();
                }}
                className={`cursor-pointer rounded-[3px] px-3 py-2 text-[11px] uppercase tracking-[0.16em] ${
                  onlineTab === 'join' ? 'bg-white font-semibold text-[#0b1a33]' : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                Join / Open Rooms
              </button>
            </div>

            {onlineTab === 'host' ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between rounded-[4px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px]">
                  <span className="uppercase tracking-[0.14em] text-white/75">
                    Kills to win match
                  </span>
                  <span className="font-bold text-[#ffd27a]">
                    {Math.max(1, Math.min(30, Math.round(Number(params.onlineKillGoal ?? 15))))}
                  </span>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px]">
                  <span className="uppercase tracking-[0.14em] text-white/75">Public Lobby (Visible to All)</span>
                  <input
                    type="checkbox"
                    checked={onlinePublic}
                    onChange={(e) => setOnlinePublic(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#f0580e]"
                  />
                </label>

                {onlineSession.roomId ? (
                  <div className="flex flex-col gap-2.5 rounded-[4px] border border-[#8dffb0]/30 bg-[#0d2740] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-[0.16em] text-white/60">
                        Room Code {onlineSession.isHost ? '(Host)' : '(Guest)'}
                      </span>
                      <span className="text-[10px] uppercase tracking-[0.14em] text-[#8dffb0]">
                        {onlineSession.roster.length}/{MAX_PLAYERS} Pilots Connected
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        data-testid="online-room-code"
                        className="text-[22px] font-bold tracking-[0.28em] text-white"
                      >
                        {onlineSession.roomId}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyOnlineInvite('code')}
                          className="flex cursor-pointer items-center gap-1 rounded-[3px] bg-white/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.12em] hover:bg-white/25"
                        >
                          {copiedWhat === 'code' ? <Check className="h-3 w-3 text-[#8dffb0]" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedWhat === 'code' ? 'Copied' : 'Code'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyOnlineInvite('link')}
                          className="flex cursor-pointer items-center gap-1 rounded-[3px] bg-white/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.12em] hover:bg-white/25"
                        >
                          {copiedWhat === 'link' ? <Check className="h-3 w-3 text-[#8dffb0]" /> : <Link2 className="h-3 w-3" />}
                          <span>{copiedWhat === 'link' ? 'Copied' : 'Invite'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={hostOnlineRoom}
                    disabled={onlineSession.phase === 'connecting'}
                    className="cursor-pointer rounded-[3px] bg-[#f0580e] px-4 py-2.5 font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#ff6a22] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {onlineSession.phase === 'connecting' ? 'Launching Room...' : 'Create & Launch Room'}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={onlineJoinCode}
                    onChange={(e) => setOnlineJoinCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') joinOnlineRoom();
                    }}
                    placeholder="ROOM CODE"
                    aria-label="Room code"
                    className="w-full rounded-[3px] border border-white/20 bg-white/[0.06] px-3 py-2 text-[13px] uppercase tracking-[0.22em] text-white outline-none focus:border-white/60"
                  />
                  <button
                    type="button"
                    onClick={() => joinOnlineRoom()}
                    disabled={!onlineJoinCode.trim() || onlineSession.phase === 'connecting'}
                    className="cursor-pointer rounded-[3px] bg-[#f0580e] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#ff6a22] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {onlineSession.phase === 'connecting' ? 'Linking...' : 'Join'}
                  </button>
                </div>

                <div className="flex flex-col gap-1.5 rounded-[4px] border border-white/10 bg-white/[0.03] p-2.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-white/60">
                    <span className="flex items-center gap-1.5">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      <span>Open Public Rooms ({onlineRooms.length})</span>
                    </span>
                    <button
                      type="button"
                      disabled={onlineRoomsLoading}
                      onClick={() => void refreshOnlineRooms()}
                      className="flex cursor-pointer items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-white/75 hover:bg-white/10 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${onlineRoomsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>{onlineRoomsLoading ? 'Scanning' : 'Refresh'}</span>
                    </button>
                  </div>

                  {onlineRooms.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-white/50">
                      {onlineRoomsLoading
                        ? 'Scanning P2P public channels (PUB0–PUB15)...'
                        : 'No public rooms found — hit Quick Play or Create a room.'}
                    </p>
                  ) : (
                    <div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto">
                      {onlineRooms.map((rm) => (
                        <div
                          key={rm.roomId}
                          className="flex items-center justify-between rounded-[3px] border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex flex-col">
                            <span className="font-semibold uppercase tracking-[0.14em] text-white">
                              {rm.hostCallsign}
                            </span>
                            <span className="text-[10px] uppercase tracking-[0.12em] text-white/55">
                              {rm.roomId} · {rm.playerCount}/{rm.maxPlayers} Pilots · FT{rm.killGoal}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={rm.playerCount >= rm.maxPlayers || onlineSession.phase === 'connecting'}
                            onClick={() => joinOnlineRoom(rm.roomId)}
                            className="cursor-pointer rounded-[3px] bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white hover:bg-white/30 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {rm.playerCount >= rm.maxPlayers ? 'Full' : 'Join'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {onlineUiStatus.statusText && !onlineSession.error && (
              <p className="rounded-[3px] border border-[#7fb2ff]/30 bg-[#7fb2ff]/10 px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] text-[#a7ccff]">
                {onlineUiStatus.statusText}
              </p>
            )}

            {onlineSession.error && (
              <p className="rounded-[3px] border border-[#ff6a5e]/40 bg-[#ff4a3d]/15 px-3 py-2 text-[11px] text-[#ffb4ad]">
                {onlineSession.error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-white/10 pt-3 text-[11px] uppercase tracking-[0.14em]">
              <button
                type="button"
                onClick={() => {
                  if (onlineMode === 'server') {
                    setOnlineLobbyOpen(false);
                    if (pausedRef.current) togglePauseRef.current();
                    wrapRef.current?.focus({ preventScroll: true });
                  } else {
                    leaveOnlineMatch(true);
                  }
                }}
                className="cursor-pointer rounded-[3px] bg-white/10 px-3 py-1.5 text-white/80 hover:bg-white/20"
              >
                {onlineMode === 'server' ? 'Back to Match' : 'Cancel / JETFIRE'}
              </button>
              {onlineMode === 'server' && onlineSession.roomId && (
                <button
                  type="button"
                  onClick={() => leaveOnlineMatch(true)}
                  className="cursor-pointer rounded-[3px] bg-[#ff4a3d]/20 px-3 py-1.5 text-[#ffb4ad] hover:bg-[#ff4a3d]/35"
                >
                  Leave Room
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
