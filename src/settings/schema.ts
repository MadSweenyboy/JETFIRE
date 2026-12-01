export type TouchControlsMode = 'auto' | 'on' | 'off';
export type ViewMode = 'top' | 'chase' | 'cockpit';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type WeatherEffect = 'calm' | 'rainy' | 'thunderstorm' | 'tornado';
export type FlameStyle = 'pixel' | 'realistic';
export type PadStickSetting = 'left' | 'right';
export type PadMappingSetting = 'auto' | 'standard' | 'dinput';

export interface TopGunSettings {
  showHint: boolean;
  touchControls: TouchControlsMode;
  phoneButtonOpacity: number;
  phoneLsSize: number;
  padStick: PadStickSetting;
  padDeadzone: number;
  padMapping: PadMappingSetting;
  sound: boolean;
  volume: number;
  radio: boolean;
  music: boolean;
  musicVolume: number;
  usmilRadio: boolean;
  usmilRadioVolume: number;
  crash: boolean;
  speed: number;
  boost: number;
  agility: number;
  bank: number;
  altitude: number;
  ceiling: number;
  clearance: number;
  wingmen: number;
  followPointer: boolean;
  invertY: boolean;
  p2InvertY: boolean;
  stunts: boolean;
  weapons: boolean;
  ammo: number;
  missiles: number;
  reload: number;
  enemies: number;
  foeFire: boolean;
  slowMo: number;
  sam: boolean;
  samInterval: number;
  samMax: number;
  samSpeed: number;
  samScale: number;
  jetScale: number;
  spread: number;
  pixelSize: number;
  intro: boolean;
  view: ViewMode;
  transition: number;
  cameraFollow: number;
  chaseDistance: number;
  chaseAngle: number;
  chaseSize: number;
  ejectZoom: number;
  timeOfDay: TimeOfDay;
  timeCycle: number;
  land: number;
  clouds: number;
  cloudHeight: number;
  weather: WeatherEffect;
  weatherCycle: number;
  seed: number;
  shadow: boolean;
  bloom: number;
  vivid: number;
  vignette: number;
  grain: number;
  flameStyle: FlameStyle;
  afterburner: number;
  trails: boolean;
  wake: number;
  cloudCut: boolean;
  flash: number;
  shake: number;
  bodyColor: string;
  accentColor: string;
  canopyColor: string;
  flares: boolean;
  flareCooldown: number;
  rooster: boolean;
  roosterBodyColor: string;
  roosterAccentColor: string;
  roosterCanopyColor: string;
  foeFlares: boolean;
  foeFlareCount: number;
  foeFlareCooldown: number;
  roosterRespawnCooldown: number;
  af1BodyColor: string;
  af1AccentColor: string;
  af1BellyColor: string;
  af1JetScale: number;
  af1PixelSize: number;
  af1Speed: number;
  af1Health: number;
  af1FlightTime: number;
  starscreamHealth: number;
  starscreamSpeed: number;
  starscreamBoost: number;
  starscreamGunDamage: number;
  starscreamMissileDamage: number;
  starscreamAggression: number;
  godzillaSize: number;
  godzillaBreathDamage: number;
  godzillaHealth: number;
  pilotName: string;
  score: boolean;
  mpKillGoal: number;
  onlineKillGoal: number;
  p2BodyColor: string;
  p2AccentColor: string;
  p2CanopyColor: string;
}

export type SettingKey = keyof TopGunSettings;

export interface VisibleWhen {
  prop: SettingKey;
  equals: boolean | string | number;
}

export type ControlDef =
  | {
      prop: SettingKey;
      control: 'switch';
      label: string;
      default: boolean;
      visibleWhen?: VisibleWhen;
    }
  | {
      prop: SettingKey;
      control: 'slider';
      label: string;
      default: number;
      min: number;
      max: number;
      step: number;
      visibleWhen?: VisibleWhen;
    }
  | {
      prop: SettingKey;
      control: 'segmented';
      label: string;
      default: string;
      options: string[];
      visibleWhen?: VisibleWhen;
    }
  | {
      prop: SettingKey;
      control: 'color';
      label: string;
      default: string;
      visibleWhen?: VisibleWhen;
    }
  | {
      prop: SettingKey;
      control: 'number';
      label: string;
      default: number;
      visibleWhen?: VisibleWhen;
    }
  | {
      prop: SettingKey;
      control: 'text';
      label: string;
      default: string;
      visibleWhen?: VisibleWhen;
    };

export interface SettingsSection {
  title: string;
  controls: ControlDef[];
}

export const INITIAL_SETTINGS: TopGunSettings = {
  showHint: true,
  touchControls: 'auto',
  phoneButtonOpacity: 41,
  phoneLsSize: 150,
  padStick: 'left',
  padDeadzone: 0.16,
  padMapping: 'auto',
  sound: true,
  volume: 0.3,
  radio: true,
  music: true,
  musicVolume: 1,
  usmilRadio: true,
  usmilRadioVolume: 1,
  crash: true,
  speed: 92,
  boost: 1.8,
  agility: 1.25,
  bank: 52,
  altitude: 110,
  ceiling: 1500,
  clearance: 7,
  wingmen: 0,
  followPointer: true,
  invertY: true,
  p2InvertY: true,
  stunts: true,
  weapons: true,
  ammo: 300,
  missiles: 6,
  reload: 5,
  enemies: 4,
  foeFire: true,
  slowMo: 1.3,
  sam: true,
  samInterval: 5,
  samMax: 5,
  samSpeed: 170,
  samScale: 0.6,
  jetScale: 0.6,
  spread: 1,
  pixelSize: 3,
  intro: false,
  view: 'chase',
  transition: 1.4,
  cameraFollow: 0.6,
  chaseDistance: 2.6,
  chaseAngle: 12,
  chaseSize: 0.19,
  ejectZoom: 1,
  timeOfDay: 'day',
  timeCycle: 1.5,
  land: 0.33,
  clouds: 0.45,
  cloudHeight: 130,
  weather: 'calm',
  weatherCycle: 1.8,
  seed: 7,
  shadow: true,
  bloom: 0.8,
  vivid: 0,
  vignette: 0.3,
  grain: 0.25,
  flameStyle: 'pixel',
  afterburner: 1,
  trails: true,
  wake: 1,
  cloudCut: true,
  flash: 1,
  shake: 2,
  bodyColor: '#343842',
  accentColor: '#4e5563',
  canopyColor: '#16448c',
  flares: true,
  flareCooldown: 12,
  rooster: false,
  roosterBodyColor: '#486b3a',
  roosterAccentColor: '#ffd27a',
  roosterCanopyColor: '#004a57',
  foeFlares: true,
  foeFlareCount: 8,
  foeFlareCooldown: 5,
  roosterRespawnCooldown: 19,
  af1BodyColor: '#e2e7f0',
  af1AccentColor: '#285ab4',
  af1BellyColor: '#929aa8',
  af1JetScale: 1.5,
  af1PixelSize: 0,
  af1Speed: 92,
  af1Health: 25,
  af1FlightTime: 5,
  starscreamHealth: 15,
  starscreamSpeed: 92,
  starscreamBoost: 1.1,
  starscreamGunDamage: 1.3,
  starscreamMissileDamage: 1.4,
  starscreamAggression: 2,
  godzillaSize: 1.4,
  godzillaBreathDamage: 5,
  godzillaHealth: 1000,
  pilotName: '',
  score: true,
  mpKillGoal: 15,
  onlineKillGoal: 15,
  p2BodyColor: '#3a6b48',
  p2AccentColor: '#22c55e',
  p2CanopyColor: '#8dffb0',
};

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    title: 'Helpers',
    controls: [
      { prop: 'showHint', control: 'switch', label: 'Tutorial and Intel buttons (top right)', default: true },
      {
        prop: 'touchControls',
        control: 'segmented',
        label: 'Touch buttons (auto = phones and tablets)',
        default: 'auto',
        options: ['auto', 'on', 'off'],
      },
    ],
  },
  {
    title: 'Phone control',
    controls: [
      {
        prop: 'phoneButtonOpacity',
        control: 'slider',
        label: 'Phone button opacity (%)',
        default: 41,
        min: 5,
        max: 100,
        step: 1,
      },
      {
        prop: 'phoneLsSize',
        control: 'slider',
        label: 'LS button size (%)',
        default: 150,
        min: 70,
        max: 200,
        step: 5,
      },
    ],
  },
  {
    title: 'Controller',
    controls: [
      {
        prop: 'padStick',
        control: 'segmented',
        label: 'Flight stick',
        default: 'left',
        options: ['left', 'right'],
      },
      {
        prop: 'padDeadzone',
        control: 'slider',
        label: 'Stick deadzone',
        default: 0.16,
        min: 0.04,
        max: 0.35,
        step: 0.01,
      },
      {
        prop: 'padMapping',
        control: 'segmented',
        label: 'Button layout',
        default: 'auto',
        options: ['auto', 'standard', 'dinput'],
      },
    ],
  },
  {
    title: 'Sound',
    controls: [
      { prop: 'sound', control: 'switch', label: 'Sound (starts with the first click or key)', default: true },
      { prop: 'volume', control: 'slider', label: 'Volume', default: 0.3, min: 0, max: 1, step: 0.05, visibleWhen: { prop: 'sound', equals: true } },
      { prop: 'radio', control: 'switch', label: 'Radio chatter during a rescue', default: true, visibleWhen: { prop: 'sound', equals: true } },
      { prop: 'music', control: 'switch', label: 'Background music (loop soundtrack)', default: true },
      { prop: 'musicVolume', control: 'slider', label: 'Background music volume', default: 1, min: 0, max: 1, step: 0.05, visibleWhen: { prop: 'music', equals: true } },
      { prop: 'usmilRadio', control: 'switch', label: 'USMIL Radio (loop in solo mode)', default: true },
      { prop: 'usmilRadioVolume', control: 'slider', label: 'USMIL Radio volume', default: 1, min: 0, max: 1, step: 0.05, visibleWhen: { prop: 'usmilRadio', equals: true } },
    ],
  },
  {
    title: 'Flight',
    controls: [
      { prop: 'invertY', control: 'switch', label: 'Player 1 flight-stick up/down', default: true },
      { prop: 'p2InvertY', control: 'switch', label: 'Player 2 flight-stick up/down', default: true },
      { prop: 'crash', control: 'switch', label: 'Crashes (dive into the ground to eject)', default: true },
      { prop: 'speed', control: 'slider', label: 'Speed', default: 92, min: 20, max: 220, step: 1 },
      { prop: 'boost', control: 'slider', label: 'Thruster boost (× speed while held)', default: 1.8, min: 1, max: 3, step: 0.05 },
      { prop: 'agility', control: 'slider', label: 'Turn rate', default: 1.25, min: 0.3, max: 3, step: 0.05 },
      { prop: 'bank', control: 'slider', label: 'Bank angle', default: 52, min: 0, max: 80, step: 1 },
      { prop: 'altitude', control: 'slider', label: 'Cruising altitude', default: 64, min: 10, max: 300, step: 1 },
      { prop: 'ceiling', control: 'slider', label: 'Ceiling (highest it climbs)', default: 300, min: 60, max: 3000, step: 20 },
      { prop: 'clearance', control: 'slider', label: 'Ground clearance (lowest it skims)', default: 7, min: 3, max: 40, step: 1 },
      { prop: 'wingmen', control: 'slider', label: 'Wingmen', default: 0, min: 0, max: 2, step: 1 },
      { prop: 'followPointer', control: 'switch', label: 'Steer with pointer', default: true },
      { prop: 'stunts', control: 'switch', label: 'Rolls on autopilot', default: true },
    ],
  },
  {
    title: 'Combat',
    controls: [
      { prop: 'weapons', control: 'switch', label: 'Weapons (right-click cannon, M missiles)', default: true },
      { prop: 'ammo', control: 'slider', label: 'Cannon rounds before a reload (0 = no limit)', default: 300, min: 0, max: 1000, step: 10, visibleWhen: { prop: 'weapons', equals: true } },
      { prop: 'missiles', control: 'slider', label: 'Missiles before a reload (0 = no limit; counters are free)', default: 6, min: 0, max: 12, step: 1, visibleWhen: { prop: 'weapons', equals: true } },
      { prop: 'reload', control: 'slider', label: 'Reload time, cannon and missiles (seconds)', default: 5, min: 0, max: 15, step: 0.5, visibleWhen: { prop: 'weapons', equals: true } },
      { prop: 'enemies', control: 'slider', label: 'Enemy jets (keep one ahead to lock on)', default: 4, min: 0, max: 5, step: 1, visibleWhen: { prop: 'weapons', equals: true } },
      { prop: 'foeFire', control: 'switch', label: 'Enemies attack (guns and missiles; roll to dodge)', default: true, visibleWhen: { prop: 'weapons', equals: true } },
      { prop: 'slowMo', control: 'slider', label: 'Dodge slow motion (seconds, 0 = off)', default: 1.3, min: 0, max: 2.5, step: 0.05, visibleWhen: { prop: 'weapons', equals: true } },
    ],
  },
  {
    title: 'SAM',
    controls: [
      { prop: 'sam', control: 'switch', label: 'Surface-to-air missiles', default: true },
      { prop: 'samInterval', control: 'slider', label: 'Launch interval (seconds)', default: 6, min: 1, max: 20, step: 0.5, visibleWhen: { prop: 'sam', equals: true } },
      { prop: 'samMax', control: 'slider', label: 'SAMs in the air at once', default: 2, min: 1, max: 8, step: 1, visibleWhen: { prop: 'sam', equals: true } },
      { prop: 'samSpeed', control: 'slider', label: 'SAM speed', default: 360, min: 120, max: 900, step: 10, visibleWhen: { prop: 'sam', equals: true } },
      { prop: 'samScale', control: 'slider', label: 'SAM Launcher size', default: 0.6, min: 0.4, max: 3, step: 0.05, visibleWhen: { prop: 'sam', equals: true } },
    ],
  },
  {
    title: 'ROOSTER',
    controls: [
      { prop: 'roosterBodyColor', control: 'color', label: 'Rooster body (10 streak wingman)', default: '#3a6b3a' },
      { prop: 'roosterAccentColor', control: 'color', label: 'Rooster accent', default: '#ffd27a' },
      { prop: 'roosterCanopyColor', control: 'color', label: 'Rooster canopy', default: '#8dffb0' },
    ],
  },
  {
    title: 'AIR FORCE 1',
    controls: [
      { prop: 'af1Health', control: 'slider', label: 'Hull bars (Eagle Shield)', default: 25, min: 1, max: 40, step: 1 },
      { prop: 'af1FlightTime', control: 'slider', label: 'Flight time (minutes)', default: 5, min: 1, max: 15, step: 0.5 },
      { prop: 'af1BodyColor', control: 'color', label: 'Fuselage', default: '#e2e7f0' },
      { prop: 'af1AccentColor', control: 'color', label: 'Tail & cheat line', default: '#285ab4' },
      { prop: 'af1BellyColor', control: 'color', label: 'Belly, wings & nacelles', default: '#929aa8' },
      { prop: 'af1JetScale', control: 'slider', label: 'Jet size', default: 1.5, min: 0.5, max: 3, step: 0.05 },
      { prop: 'af1PixelSize', control: 'slider', label: 'Pixel size (0 = auto)', default: 0, min: 0, max: 12, step: 1 },
      { prop: 'af1Speed', control: 'slider', label: 'Cruise speed', default: 92, min: 20, max: 220, step: 1 },
    ],
  },
  {
    title: 'STARSCREAM',
    controls: [
      { prop: 'starscreamSpeed', control: 'slider', label: 'Flight speed', default: 92, min: 40, max: 240, step: 1 },
      { prop: 'starscreamBoost', control: 'slider', label: 'Thruster boost', default: 1.1, min: 1, max: 4, step: 0.1 },
      { prop: 'starscreamGunDamage', control: 'slider', label: 'Gun damage (×)', default: 1.3, min: 1, max: 10, step: 0.1 },
      { prop: 'starscreamMissileDamage', control: 'slider', label: 'Missile damage (×)', default: 1.4, min: 1, max: 10, step: 0.1 },
      { prop: 'starscreamHealth', control: 'slider', label: 'Hull bars', default: 15, min: 1, max: 60, step: 1 },
      { prop: 'starscreamAggression', control: 'slider', label: 'Aggressiveness (×)', default: 2, min: 1, max: 15, step: 0.5 },
    ],
  },
  {
    title: 'GODZILLA',
    controls: [
      { prop: 'godzillaSize', control: 'slider', label: 'Godzilla size (1X – 7X)', default: 1.4, min: 1, max: 7, step: 0.1 },
      { prop: 'godzillaBreathDamage', control: 'slider', label: 'Atomic breath damage (hull bars)', default: 5, min: 1, max: 12, step: 1 },
      { prop: 'godzillaHealth', control: 'slider', label: 'Godzilla health (hull bars)', default: 1000, min: 50, max: 2000, step: 10 },
    ],
  },
  {
    title: 'Flares',
    controls: [
      { prop: 'flares', control: 'switch', label: 'Decoy flare sets (2 sets of 15; F, or L2 / LT)', default: true },
      { prop: 'flareCooldown', control: 'slider', label: 'Flare set recharge (seconds)', default: 7, min: 2, max: 20, step: 0.5, visibleWhen: { prop: 'flares', equals: true } },
      { prop: 'foeFlares', control: 'switch', label: 'Enemy flares (jets drop flares to evade)', default: true },
      { prop: 'foeFlareCount', control: 'slider', label: 'Enemy flares carried', default: 4, min: 0, max: 10, step: 1, visibleWhen: { prop: 'foeFlares', equals: true } },
      { prop: 'foeFlareCooldown', control: 'slider', label: 'Enemy flare cooldown (seconds)', default: 6, min: 1, max: 20, step: 0.5, visibleWhen: { prop: 'foeFlares', equals: true } },
    ],
  },
  {
    title: 'Sprite stack',
    controls: [
      { prop: 'jetScale', control: 'slider', label: 'Jet size', default: 1, min: 0.6, max: 1.6, step: 0.05 },
      { prop: 'spread', control: 'slider', label: 'Slice spacing', default: 1, min: 1, max: 7, step: 0.1 },
      { prop: 'pixelSize', control: 'slider', label: 'Pixel size (0 = auto)', default: 0, min: 0, max: 12, step: 1 },
      { prop: 'intro', control: 'switch', label: 'Stack-up intro', default: false },
    ],
  },
  {
    title: 'Camera',
    controls: [
      { prop: 'view', control: 'segmented', label: 'View (Space switches)', default: 'top', options: ['top', 'chase', 'cockpit'] },
      { prop: 'transition', control: 'slider', label: 'View change (seconds)', default: 1.4, min: 0.4, max: 4, step: 0.1 },
      { prop: 'cameraFollow', control: 'slider', label: 'Overhead: turn with the jet', default: 0.6, min: 0, max: 1, step: 0.05 },
      { prop: 'chaseDistance', control: 'slider', label: 'Chase: distance (jet lengths)', default: 2.6, min: 1.4, max: 6, step: 0.1 },
      { prop: 'chaseAngle', control: 'slider', label: 'Chase: height (degrees)', default: 12, min: 4, max: 35, step: 1 },
      { prop: 'chaseSize', control: 'slider', label: 'Chase: jet width on screen', default: 0.19, min: 0.08, max: 0.4, step: 0.01 },
      { prop: 'ejectZoom', control: 'slider', label: 'Ejection: close-up on the pilot (0 = none)', default: 0.8, min: 0, max: 1.5, step: 0.05, visibleWhen: { prop: 'crash', equals: true } },
    ],
  },
  {
    title: 'World',
    controls: [
      { prop: 'timeOfDay', control: 'segmented', label: 'Time of day', default: 'day', options: ['day', 'sunset', 'night'] },
      { prop: 'timeCycle', control: 'slider', label: 'Time cycle (minutes; 0 = off)', default: 1.5, min: 0, max: 10, step: 0.5 },
      { prop: 'land', control: 'slider', label: 'Islands', default: 0.33, min: 0.05, max: 0.75, step: 0.01 },
      { prop: 'clouds', control: 'slider', label: 'Clouds', default: 0.45, min: 0, max: 1, step: 0.05 },
      { prop: 'cloudHeight', control: 'slider', label: 'Clouds height', default: 130, min: 20, max: 200, step: 2 },
      {
        prop: 'weather',
        control: 'segmented',
        label: 'Weather effects',
        default: 'calm',
        options: ['calm', 'rainy', 'thunderstorm', 'tornado'],
      },
      { prop: 'weatherCycle', control: 'slider', label: 'Weather effects: time cycle (minutes; 0 = off)', default: 1.8, min: 0, max: 10, step: 0.1 },
      { prop: 'seed', control: 'number', label: 'World seed', default: 7 },
      { prop: 'shadow', control: 'switch', label: 'Jet shadow', default: true },
    ],
  },
  {
    title: 'Look',
    controls: [
      { prop: 'bloom', control: 'slider', label: 'Glow (fire, sun, engines, glints)', default: 0.5, min: 0, max: 1, step: 0.05 },
      { prop: 'vivid', control: 'slider', label: 'Colour depth and contrast', default: 0.25, min: 0, max: 1, step: 0.05 },
      { prop: 'vignette', control: 'slider', label: 'Darkened corners', default: 0.3, min: 0, max: 1, step: 0.05 },
      { prop: 'grain', control: 'slider', label: 'Film grain', default: 0, min: 0, max: 1, step: 0.05 },
    ],
  },
  {
    title: 'Effects',
    controls: [
      { prop: 'flameStyle', control: 'segmented', label: 'Thruster flames', default: 'pixel', options: ['pixel', 'realistic'] },
      { prop: 'afterburner', control: 'slider', label: 'Afterburner', default: 0.8, min: 0, max: 1, step: 0.05 },
      { prop: 'trails', control: 'switch', label: 'Wingtip trails', default: true },
      { prop: 'wake', control: 'slider', label: 'Wake and spray low over the sea', default: 1, min: 0, max: 2, step: 0.1 },
      { prop: 'cloudCut', control: 'switch', label: 'Jets cut through clouds', default: true },
      { prop: 'flash', control: 'slider', label: 'Explosion: flash and sparks', default: 1, min: 0, max: 1, step: 0.05 },
      { prop: 'shake', control: 'slider', label: 'Explosion: camera shake', default: 2, min: 0, max: 2, step: 0.1 },
    ],
  },
  {
    title: 'Jet colours',
    controls: [
      { prop: 'bodyColor', control: 'color', label: 'Body', default: '#343842' },
      { prop: 'accentColor', control: 'color', label: 'Accent', default: '#4e5563' },
      { prop: 'canopyColor', control: 'color', label: 'Canopy', default: '#16448c' },
    ],
  },
  {
    title: 'Profile',
    controls: [
      { prop: 'pilotName', control: 'text', label: 'Jet name (shown beside ammo)', default: '' },
    ],
  },
  {
    title: 'Score',
    controls: [
      { prop: 'score', control: 'switch', label: 'Kill streak and high score', default: true },
    ],
  },
  {
    title: 'Multiplayer LOCAL',
    controls: [
      { prop: 'mpKillGoal', control: 'slider', label: 'Kills to win match', default: 15, min: 1, max: 20, step: 1 },
      { prop: 'p2BodyColor', control: 'color', label: 'Player 2 body', default: '#3a6b48' },
      { prop: 'p2AccentColor', control: 'color', label: 'Player 2 accent', default: '#22c55e' },
      { prop: 'p2CanopyColor', control: 'color', label: 'Player 2 canopy', default: '#8dffb0' },
    ],
  },
  {
    title: 'Multiplayer ONLINE',
    controls: [
      { prop: 'onlineKillGoal', control: 'slider', label: 'Kills to win match', default: 15, min: 1, max: 30, step: 1 },
    ],
  },
];

export const ADMIN_EMAIL = 'kimkaiju@gmail.com';

export const PUBLIC_SECTION_CONTROLS: Record<string, Set<SettingKey> | 'all'> = {
  Flight: new Set<SettingKey>(['invertY', 'p2InvertY']),
  Controller: 'all',
  Sound: 'all',
  Camera: new Set<SettingKey>(['view']),
  Profile: 'all',
  'Phone control': 'all',
};

export function isControlPublic(sectionTitle: string, prop: SettingKey): boolean {
  const rule = PUBLIC_SECTION_CONTROLS[sectionTitle];
  if (!rule) return false;
  if (rule === 'all') return true;
  return rule.has(prop);
}

export const PUBLIC_SETTING_KEYS: Set<SettingKey> = new Set<SettingKey>(
  SETTINGS_SECTIONS.flatMap((sec) =>
    sec.controls.filter((ctrl) => isControlPublic(sec.title, ctrl.prop)).map((ctrl) => ctrl.prop),
  ),
);

export const ADMIN_SETTING_KEYS: SettingKey[] = (Object.keys(INITIAL_SETTINGS) as SettingKey[]).filter(
  (key) => !PUBLIC_SETTING_KEYS.has(key),
);

export function isAdminEmail(email?: string | null, emailVerified?: boolean | null): boolean {
  if (!emailVerified || !email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

