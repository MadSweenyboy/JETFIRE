export type PadKind = 'ps' | 'pad';
export type PadStickMode = 'left' | 'right';
export type PadMappingMode = 'auto' | 'standard' | 'dinput';
export type ControllerDiagnosticStatus =
  | 'connected'
  | 'waiting'
  | 'unfocused'
  | 'blocked'
  | 'unsupported';

export interface DetectedDeviceInfo {
  key: string;
  index: number;
  source: 'gamepad' | 'hid';
  id: string;
  mapping: string;
  kind: PadKind;
  axesCount: number;
  buttonsCount: number;
}

export interface ControllerTelemetry {
  status: ControllerDiagnosticStatus;
  source: 'none' | 'gamepad' | 'hid';
  hasFocus: boolean;
  permissionBlocked: boolean;
  hidSupported: boolean;
  hidBlocked: boolean;
  errorMessage: string | null;
  devices: DetectedDeviceInfo[];
  selectedKey: string;
  selectedP2Key: string;
  activeKey: string | null;
  activeName: string | null;
  activeKind: PadKind | null;
  activeMapping: string | null;
  p2Key: string | null;
  p2Name: string | null;
  p2Kind: PadKind | null;
  rawAxes: number[];
  stickX: number;
  stickY: number;
  thrust: number;
  flare: number;
  activeButtons: string[];
}

export interface NormalizedPadInput {
  connected: boolean;
  hasActivity: boolean;
  kind: PadKind;
  name: string;
  turn: number;
  climb: number;
  thrust: number;
  roll: boolean;
  gun: boolean;
  missile: boolean;
  view: boolean;
  flare: boolean;
  back: boolean;
  fwd: boolean;
  menu: boolean;
  train: boolean;
  skip: boolean;
  navUp: boolean;
  navDown: boolean;
  navLeft: boolean;
  navRight: boolean;
}

export interface GamepadReadOptions {
  stick: PadStickMode;
  deadzone: number;
  mapping: PadMappingMode;
}

interface HIDCollectionLike {
  usagePage?: number;
  usage?: number;
}

interface HIDInputReportEventLike extends Event {
  device: HIDDeviceLike;
  reportId: number;
  data: DataView;
}

interface HIDDeviceLike {
  opened: boolean;
  vendorId: number;
  productId: number;
  productName?: string;
  collections?: HIDCollectionLike[];
  open(): Promise<void>;
  close(): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: HIDInputReportEventLike) => void): void;
  removeEventListener(type: 'inputreport', listener: (ev: HIDInputReportEventLike) => void): void;
}

interface HIDNavigatorLike {
  getDevices(): Promise<HIDDeviceLike[]>;
  requestDevice(options: {
    filters: Array<{ vendorId?: number; productId?: number; usagePage?: number; usage?: number }>;
  }): Promise<HIDDeviceLike[]>;
  addEventListener?(type: 'disconnect', listener: (ev: { device: HIDDeviceLike }) => void): void;
  removeEventListener?(type: 'disconnect', listener: (ev: { device: HIDDeviceLike }) => void): void;
}

interface HIDVirtualState {
  key: string;
  name: string;
  kind: PadKind;
  axes: number[];
  buttons: boolean[];
  l2: number;
  r2: number;
  dpadUp: boolean;
  dpadDown: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
  lastUpdated: number;
}

export const padKindFromId = (id: string): PadKind =>
  /054c|dualsense|dualshock|playstation|wireless controller|sony/i.test(id) ? 'ps' : 'pad';

function getHidNavigator(): HIDNavigatorLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { hid?: HIDNavigatorLike };
  return nav.hid ?? null;
}

function checkFeatureBlocked(feature: string): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
    featurePolicy?: { allowsFeature?: (f: string) => boolean };
  };
  try {
    const policy = doc.permissionsPolicy ?? doc.featurePolicy;
    if (policy && typeof policy.allowsFeature === 'function') {
      return !policy.allowsFeature(feature);
    }
  } catch {
    /* ignore */
  }
  return false;
}

function applyDeadzone(val: number, dz: number): number {
  const abs = Math.abs(val);
  if (abs <= dz) return 0;
  return (Math.sign(val) * (abs - dz)) / Math.max(0.01, 1 - dz);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function decodeHat(hat: number): { up: boolean; down: boolean; left: boolean; right: boolean } {
  // W3C / DirectInput hat: -1 (N) clockwise to +1 (NW) in ~0.286 steps; >1.1 or <-1.1 = centered
  if (hat < -1.08 || hat > 1.08) {
    return { up: false, down: false, left: false, right: false };
  }
  return {
    up: hat < -0.68 || hat > 0.68,
    right: hat > -0.78 && hat < -0.08,
    down: hat > -0.22 && hat < 0.45,
    left: hat > 0.32 && hat < 1.04,
  };
}

function decodeHidHatByte(nibble: number): { up: boolean; down: boolean; left: boolean; right: boolean } {
  return {
    up: nibble === 0 || nibble === 1 || nibble === 7,
    right: nibble === 1 || nibble === 2 || nibble === 3,
    down: nibble === 3 || nibble === 4 || nibble === 5,
    left: nibble === 5 || nibble === 6 || nibble === 7,
  };
}

const EMPTY_INPUT: NormalizedPadInput = {
  connected: false,
  hasActivity: false,
  kind: 'pad',
  name: '',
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
  navUp: false,
  navDown: false,
  navLeft: false,
  navRight: false,
};

export function createGamepadManager() {
  let selectedKey = 'auto';
  let selectedP2Key = 'auto';
  let lastActiveKey: string | null = null;
  let lastP2Key: string | null = null;
  let permissionBlocked = checkFeatureBlocked('gamepad');
  let hidBlocked = checkFeatureBlocked('hid');
  let errorMessage: string | null = null;

  const baselines = new Map<string, number[]>();
  const hidStates = new Map<string, HIDVirtualState>();
  const hidDeviceKeys = new WeakMap<HIDDeviceLike, string>();
  let hidSeq = 1;
  const hidListeners = new Map<HIDDeviceLike, (ev: HIDInputReportEventLike) => void>();

  const captureBaseline = (key: string, axes: readonly number[], force = false) => {
    if (!force && baselines.has(key)) return;
    const base: number[] = [];
    for (let i = 0; i < axes.length; i++) {
      const v = axes[i] ?? 0;
      // Snap near -1 / 0 / +1 if close, otherwise store actual rest value
      if (Math.abs(v) < 0.35) base.push(force ? v : 0);
      else base.push(v);
    }
    baselines.set(key, base);
  };

  const getHidKey = (device: HIDDeviceLike) => {
    let key = hidDeviceKeys.get(device);
    if (!key) {
      key = `hid:${device.vendorId.toString(16)}:${device.productId.toString(16)}#${hidSeq++}`;
      hidDeviceKeys.set(device, key);
    }
    return key;
  };

  const attachHidDevice = async (device: HIDDeviceLike) => {
    const key = getHidKey(device);
    if (!device.opened) {
      await device.open();
    }
    if (!hidStates.has(key)) {
      const name = device.productName || `HID Controller (${device.vendorId.toString(16)}:${device.productId.toString(16)})`;
      hidStates.set(key, {
        key,
        name,
        kind: device.vendorId === 0x054c ? 'ps' : padKindFromId(name),
        axes: [0, 0, 0, 0],
        buttons: new Array(16).fill(false),
        l2: 0,
        r2: 0,
        dpadUp: false,
        dpadDown: false,
        dpadLeft: false,
        dpadRight: false,
        lastUpdated: 0,
      });
    }
    if (!hidListeners.has(device)) {
      const onReport = (ev: HIDInputReportEventLike) => {
        const state = hidStates.get(key);
        if (!state) return;
        const d = ev.data;
        const len = d.byteLength;
        const vid = device.vendorId;
        const pid = device.productId;

        // DualSense (USB 0x01 or BT 0x31)
        const isDualSense = vid === 0x054c && (pid === 0x0ce6 || pid === 0x0df2);
        const isDualShock4 = vid === 0x054c && (pid === 0x05c4 || pid === 0x09cc || pid === 0x0ba0);

        if (isDualSense && ((ev.reportId === 0x01 && len >= 10) || (ev.reportId === 0x31 && len >= 11))) {
          const o = ev.reportId === 0x31 ? 1 : 0;
          state.axes[0] = (d.getUint8(0 + o) - 128) / 128;
          state.axes[1] = (d.getUint8(1 + o) - 128) / 128;
          state.axes[2] = (d.getUint8(2 + o) - 128) / 128;
          state.axes[3] = (d.getUint8(3 + o) - 128) / 128;
          state.l2 = d.getUint8(4 + o) / 255;
          state.r2 = d.getUint8(5 + o) / 255;
          const b7 = d.getUint8(7 + o);
          const b8 = d.getUint8(8 + o);
          const hat = decodeHidHatByte(b7 & 0x0f);
          state.dpadUp = hat.up;
          state.dpadDown = hat.down;
          state.dpadLeft = hat.left;
          state.dpadRight = hat.right;
          state.buttons[0] = (b7 & 0x20) !== 0; // Cross -> 0
          state.buttons[1] = (b7 & 0x40) !== 0; // Circle -> 1
          state.buttons[2] = (b7 & 0x10) !== 0; // Square -> 2
          state.buttons[3] = (b7 & 0x80) !== 0; // Triangle -> 3
          state.buttons[4] = (b8 & 0x01) !== 0; // L1
          state.buttons[5] = (b8 & 0x02) !== 0; // R1
          state.buttons[6] = state.l2 > 0.1 || (b8 & 0x04) !== 0;
          state.buttons[7] = state.r2 > 0.1 || (b8 & 0x08) !== 0;
          state.buttons[8] = (b8 & 0x10) !== 0; // Create
          state.buttons[9] = (b8 & 0x20) !== 0; // Options
          state.buttons[10] = (b8 & 0x40) !== 0; // L3
          state.buttons[11] = (b8 & 0x80) !== 0; // R3
          state.lastUpdated = performance.now();
          return;
        }

        if (isDualShock4 && ((ev.reportId === 0x01 && len >= 9) || (ev.reportId === 0x11 && len >= 11))) {
          const o = ev.reportId === 0x11 ? 2 : 0;
          state.axes[0] = (d.getUint8(0 + o) - 128) / 128;
          state.axes[1] = (d.getUint8(1 + o) - 128) / 128;
          state.axes[2] = (d.getUint8(2 + o) - 128) / 128;
          state.axes[3] = (d.getUint8(3 + o) - 128) / 128;
          const b4 = d.getUint8(4 + o);
          const b5 = d.getUint8(5 + o);
          state.l2 = d.getUint8(7 + o) / 255;
          state.r2 = d.getUint8(8 + o) / 255;
          const hat = decodeHidHatByte(b4 & 0x0f);
          state.dpadUp = hat.up;
          state.dpadDown = hat.down;
          state.dpadLeft = hat.left;
          state.dpadRight = hat.right;
          state.buttons[0] = (b4 & 0x20) !== 0;
          state.buttons[1] = (b4 & 0x40) !== 0;
          state.buttons[2] = (b4 & 0x10) !== 0;
          state.buttons[3] = (b4 & 0x80) !== 0;
          state.buttons[4] = (b5 & 0x01) !== 0;
          state.buttons[5] = (b5 & 0x02) !== 0;
          state.buttons[6] = state.l2 > 0.1 || (b5 & 0x04) !== 0;
          state.buttons[7] = state.r2 > 0.1 || (b5 & 0x08) !== 0;
          state.buttons[8] = (b5 & 0x10) !== 0;
          state.buttons[9] = (b5 & 0x20) !== 0;
          state.buttons[10] = (b5 & 0x40) !== 0;
          state.buttons[11] = (b5 & 0x80) !== 0;
          state.lastUpdated = performance.now();
          return;
        }

        // Generic fallback for standard 8-byte+ USB HID gamepads
        if (len >= 6) {
          state.axes[0] = (d.getUint8(0) - 128) / 128;
          state.axes[1] = (d.getUint8(1) - 128) / 128;
          if (len >= 4) {
            state.axes[2] = (d.getUint8(2) - 128) / 128;
            state.axes[3] = (d.getUint8(3) - 128) / 128;
          }
          const btnByte = d.getUint8(len - 2);
          const btnByte2 = d.getUint8(len - 1);
          for (let b = 0; b < 8; b++) state.buttons[b] = (btnByte & (1 << b)) !== 0;
          for (let b = 0; b < 4; b++) state.buttons[8 + b] = (btnByte2 & (1 << b)) !== 0;
          state.l2 = state.buttons[6] ? 1 : 0;
          state.r2 = state.buttons[7] ? 1 : 0;
          state.lastUpdated = performance.now();
        }
      };
      device.addEventListener('inputreport', onReport);
      hidListeners.set(device, onReport);
    }
  };

  // Try re-attaching previously permitted HID devices silently
  const hidNav = getHidNavigator();
  const onHidDisconnect = (ev: { device: HIDDeviceLike }) => {
    const k = hidDeviceKeys.get(ev.device);
    if (k) hidStates.delete(k);
    const fn = hidListeners.get(ev.device);
    if (fn) {
      try {
        ev.device.removeEventListener('inputreport', fn);
      } catch {
        /* ignore */
      }
      hidListeners.delete(ev.device);
    }
  };
  if (hidNav && !hidBlocked) {
    hidNav.addEventListener?.('disconnect', onHidDisconnect);
    hidNav
      .getDevices()
      .then((devs) => {
        for (const d of devs) {
          attachHidDevice(d).catch(() => {});
        }
      })
      .catch(() => {
        hidBlocked = true;
      });
  }

  const scoreGamepad = (g: Gamepad): number => {
    const key = `gp:${g.index}`;
    captureBaseline(key, g.axes, false);
    const base = baselines.get(key) || [];
    let score = 0;
    for (let i = 0; i < g.buttons.length; i++) {
      const b = g.buttons[i];
      if (b && (b.pressed || b.value > 0.22)) score += 10;
    }
    for (let i = 0; i < g.axes.length; i++) {
      const v = g.axes[i] ?? 0;
      const b = base[i] ?? 0;
      if (Math.abs(v - b) > 0.25) score += 1;
    }
    return score;
  };

  const readStandardGamepad = (g: Gamepad, opts: GamepadReadOptions): NormalizedPadInput => {
    const key = `gp:${g.index}`;
    captureBaseline(key, g.axes, false);
    const base = baselines.get(key) || [];
    const kind = padKindFromId(g.id);
    const dz = clamp(opts.deadzone, 0.03, 0.45);
    const useDirectInput =
      opts.mapping === 'dinput' || (opts.mapping === 'auto' && g.mapping !== 'standard');

    const button = (i: number) => {
      const b = g.buttons[i];
      return b ? (b.value > 0 ? b.value : b.pressed ? 1 : 0) : 0;
    };
    const digital = (i: number) => {
      const b = g.buttons[i];
      return !!(b && (b.pressed || b.value > 0.5));
    };
    const axisDelta = (i: number) => {
      const v = g.axes[i] ?? 0;
      const b = base[i] ?? 0;
      // Only subtract small center drift (< 0.35), never subtract -1 trigger rest
      return Math.abs(b) < 0.35 ? v - b : v;
    };

    // D-pad buttons or non-standard hat switch on axis 9
    let dpadUp = digital(12);
    let dpadDown = digital(13);
    let dpadLeft = digital(14);
    let dpadRight = digital(15);
    if (g.mapping !== 'standard' && g.axes.length > 9 && !dpadUp && !dpadDown && !dpadLeft && !dpadRight) {
      const hat = decodeHat(g.axes[9] ?? 9);
      dpadUp = hat.up;
      dpadDown = hat.down;
      dpadLeft = hat.left;
      dpadRight = hat.right;
    }

    // Primary stick (Left 0/1 or Right 2/3)
    const sxIdx = opts.stick === 'right' && g.axes.length >= 4 ? 2 : 0;
    const syIdx = opts.stick === 'right' && g.axes.length >= 4 ? 3 : 1;
    const axX = applyDeadzone(axisDelta(sxIdx), dz);
    const axY = applyDeadzone(axisDelta(syIdx), dz);

    const turn = clamp(axX + (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0), -1, 1);
    const climb = clamp(-axY + (dpadUp ? 1 : 0) - (dpadDown ? 1 : 0), -1, 1);

    // Triggers: buttons[6..7], plus safe baseline-aware fallback for trigger axes resting near -1
    let l2 = button(6);
    let r2 = button(7);
    if (useDirectInput) {
      // Check axes 2..5 ONLY if their resting baseline was near -1 (< -0.7) so resting 0-centered sticks never fire triggers
      if (g.axes.length > 5 && (base[5] ?? 0) < -0.7) {
        r2 = Math.max(r2, clamp(((g.axes[5] ?? -1) + 1) / 2, 0, 1));
      }
      if (g.axes.length > 2 && (base[2] ?? 0) < -0.7) {
        l2 = Math.max(l2, clamp(((g.axes[2] ?? -1) + 1) / 2, 0, 1));
      }
      if (g.axes.length > 4 && g.axes.length <= 5 && (base[4] ?? 0) < -0.7) {
        r2 = Math.max(r2, clamp(((g.axes[4] ?? -1) + 1) / 2, 0, 1));
      }
      if (g.axes.length > 3 && g.axes.length <= 5 && (base[3] ?? 0) < -0.7) {
        l2 = Math.max(l2, clamp(((g.axes[3] ?? -1) + 1) / 2, 0, 1));
      }
    }

    // Face buttons: W3C standard is [0=A/Cross, 1=B/Circle, 2=X/Square, 3=Y/Triangle].
    // Many non-standard HID/DirectInput PS/Switch pads order [0=Square/West, 1=Cross/South, 2=Circle/East, 3=Triangle/North].
    const rotatedFaces = useDirectInput && kind === 'ps' && g.mapping !== 'standard';
    const bSouth = digital(rotatedFaces ? 1 : 0);
    const bEast = digital(rotatedFaces ? 2 : 1);
    const bWest = digital(rotatedFaces ? 0 : 2);
    const bNorth = digital(3);

    const thrust = r2 < 0.06 ? 0 : clamp(r2, 0, 1);
    const roll = bSouth;
    const missile = bEast;
    const gun = bWest;
    const view = bNorth;
    const flare = l2 > 0.35;
    const back = digital(4);
    const fwd = digital(5);
    const train = digital(8);
    const menu = digital(9);
    const skip = digital(11);

    const navUp = dpadUp || axY < -0.55;
    const navDown = dpadDown || axY > 0.55;
    const navLeft = dpadLeft || axX < -0.55;
    const navRight = dpadRight || axX > 0.55;

    const hasActivity =
      turn !== 0 ||
      climb !== 0 ||
      thrust > 0 ||
      roll ||
      gun ||
      missile ||
      view ||
      flare ||
      back ||
      fwd ||
      menu ||
      train ||
      skip ||
      navUp ||
      navDown ||
      navLeft ||
      navRight;

    return {
      connected: true,
      hasActivity,
      kind,
      name: g.id,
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
      menu,
      train,
      skip,
      navUp,
      navDown,
      navLeft,
      navRight,
    };
  };

  const readHidVirtual = (h: HIDVirtualState, opts: GamepadReadOptions): NormalizedPadInput => {
    const dz = clamp(opts.deadzone, 0.03, 0.45);
    const sx = opts.stick === 'right' ? h.axes[2] ?? 0 : h.axes[0] ?? 0;
    const sy = opts.stick === 'right' ? h.axes[3] ?? 0 : h.axes[1] ?? 0;
    const axX = applyDeadzone(sx, dz);
    const axY = applyDeadzone(sy, dz);
    const turn = clamp(axX + (h.dpadRight ? 1 : 0) - (h.dpadLeft ? 1 : 0), -1, 1);
    const climb = clamp(-axY + (h.dpadUp ? 1 : 0) - (h.dpadDown ? 1 : 0), -1, 1);
    const thrust = h.r2 < 0.06 ? 0 : clamp(h.r2, 0, 1);
    const roll = !!h.buttons[0];
    const missile = !!h.buttons[1];
    const gun = !!h.buttons[2];
    const view = !!h.buttons[3];
    const flare = h.l2 > 0.35;
    const back = !!h.buttons[4];
    const fwd = !!h.buttons[5];
    const train = !!h.buttons[8];
    const menu = !!h.buttons[9];
    const skip = !!h.buttons[11];

    const navUp = h.dpadUp || axY < -0.55;
    const navDown = h.dpadDown || axY > 0.55;
    const navLeft = h.dpadLeft || axX < -0.55;
    const navRight = h.dpadRight || axX > 0.55;

    const hasActivity =
      turn !== 0 ||
      climb !== 0 ||
      thrust > 0 ||
      roll ||
      gun ||
      missile ||
      view ||
      flare ||
      back ||
      fwd ||
      menu ||
      train ||
      skip ||
      navUp ||
      navDown ||
      navLeft ||
      navRight;

    return {
      connected: true,
      hasActivity,
      kind: h.kind,
      name: `${h.name} (WebHID)`,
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
      menu,
      train,
      skip,
      navUp,
      navDown,
      navLeft,
      navRight,
    };
  };

  const formatActiveButtons = (inp: NormalizedPadInput): string[] => {
    const out: string[] = [];
    const ps = inp.kind === 'ps';
    if (inp.roll) out.push(ps ? '✕ Roll' : 'A Roll');
    if (inp.missile) out.push(ps ? '○ Missile' : 'B Missile');
    if (inp.gun) out.push(ps ? '□ Gun' : 'X Gun');
    if (inp.view) out.push(ps ? '△ View' : 'Y View');
    if (inp.back) out.push(ps ? 'L1 Loop-' : 'LB Loop-');
    if (inp.fwd) out.push(ps ? 'R1 Loop+' : 'RB Loop+');
    if (inp.flare) out.push(ps ? 'L2 Flare' : 'LT Flare');
    if (inp.thrust > 0.06) out.push(ps ? 'R2 Thrust' : 'RT Thrust');
    if (inp.menu) out.push(ps ? 'Options' : 'Menu');
    if (inp.train) out.push(ps ? 'Create · Transform' : 'Select · Transform');
    if (inp.skip) out.push('R3 Skip');
    return out;
  };

  const isConnectedKey = (k: string | null, gpMap: Map<string, Gamepad>): k is string =>
    !!k && (gpMap.has(k) || hidStates.has(k));

  const pickFirstAvailable = (devices: DetectedDeviceInfo[], excludeKey: string | null): string | null => {
    const firstStd = devices.find((d) => d.key !== excludeKey && d.source === 'gamepad' && d.mapping === 'standard');
    const firstGp = devices.find((d) => d.key !== excludeKey && d.source === 'gamepad');
    const firstHid = devices.find((d) => d.key !== excludeKey && d.source === 'hid');
    return (firstStd ?? firstGp ?? firstHid)?.key ?? null;
  };

  const poll = (
    opts: GamepadReadOptions,
    dual = false,
  ): { input: NormalizedPadInput; p2Input: NormalizedPadInput; telemetry: ControllerTelemetry } => {
    const hasFocus = typeof document !== 'undefined' ? document.hasFocus() : true;
    const gamepadApiSupported = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
    const devices: DetectedDeviceInfo[] = [];
    const gpMap = new Map<string, Gamepad>();

    if (gamepadApiSupported) {
      try {
        const list = Array.from(navigator.getGamepads());
        permissionBlocked = false;
        errorMessage = null;
        for (let i = 0; i < list.length; i++) {
          const g = list[i];
          if (!g || !g.connected) continue;
          const key = `gp:${g.index}`;
          gpMap.set(key, g);
          devices.push({
            key,
            index: g.index,
            source: 'gamepad',
            id: g.id,
            mapping: g.mapping || 'non-standard',
            kind: padKindFromId(g.id),
            axesCount: g.axes.length,
            buttonsCount: g.buttons.length,
          });
        }
      } catch (err) {
        permissionBlocked = true;
        errorMessage = err instanceof Error ? err.message : 'Gamepad API blocked by permissions policy';
      }
    }

    // Add any WebHID devices
    let hidIdx = 0;
    for (const h of hidStates.values()) {
      devices.push({
        key: h.key,
        index: hidIdx++,
        source: 'hid',
        id: h.name,
        mapping: 'webhid',
        kind: h.kind,
        axesCount: h.axes.length,
        buttonsCount: h.buttons.length,
      });
    }

    // Resolve P2's explicit reservation first in dual mode so P1 in 'auto' never steals P2's chosen controller
    const p2Reserved =
      dual && selectedP2Key !== 'auto' && isConnectedKey(selectedP2Key, gpMap) ? selectedP2Key : null;

    // Pick Player 1's device
    let chosenKey: string | null = null;
    if (selectedKey !== 'auto' && isConnectedKey(selectedKey, gpMap) && selectedKey !== p2Reserved) {
      chosenKey = selectedKey;
    }
    if (!chosenKey) {
      if (dual) {
        // In dual-controller mode, assignments MUST be sticky (never dynamically swap via button scoring)
        const avoidP2 = p2Reserved ?? (isConnectedKey(lastP2Key, gpMap) ? lastP2Key : null);
        if (isConnectedKey(lastActiveKey, gpMap) && lastActiveKey !== p2Reserved) {
          chosenKey = lastActiveKey;
        } else {
          chosenKey = pickFirstAvailable(devices, avoidP2);
          if (!chosenKey && !p2Reserved && devices.length > 0 && lastP2Key === null) {
            chosenKey = pickFirstAvailable(devices, null);
          }
        }
      } else {
        // Solo mode: let whichever controller is actively being pressed take over seamlessly
        let bestScore = 0;
        for (const [k, g] of gpMap.entries()) {
          const s = scoreGamepad(g);
          if (s > bestScore) {
            bestScore = s;
            chosenKey = k;
          }
        }
        if (!chosenKey && isConnectedKey(lastActiveKey, gpMap)) {
          chosenKey = lastActiveKey;
        }
        if (!chosenKey) {
          chosenKey = pickFirstAvailable(devices, null);
        }
      }
    }

    if (chosenKey) lastActiveKey = chosenKey;
    else if (dual && !isConnectedKey(lastActiveKey, gpMap)) lastActiveKey = null;

    let input: NormalizedPadInput = EMPTY_INPUT;
    let source: 'none' | 'gamepad' | 'hid' = 'none';
    let rawAxes: number[] = [];
    let activeName: string | null = null;
    let activeKind: PadKind | null = null;
    let activeMapping: string | null = null;
    let flareAnalog = 0;

    if (chosenKey && gpMap.has(chosenKey)) {
      const g = gpMap.get(chosenKey)!;
      input = readStandardGamepad(g, opts);
      source = 'gamepad';
      rawAxes = Array.from(g.axes);
      activeName = g.id;
      activeKind = input.kind;
      activeMapping = g.mapping || 'non-standard';
      flareAnalog = input.flare ? 1 : (g.buttons[6]?.value ?? 0);
    } else if (chosenKey && hidStates.has(chosenKey)) {
      const h = hidStates.get(chosenKey)!;
      input = readHidVirtual(h, opts);
      source = 'hid';
      rawAxes = [...h.axes];
      activeName = h.name;
      activeKind = h.kind;
      activeMapping = 'webhid';
      flareAnalog = h.l2;
    }

    let status: ControllerDiagnosticStatus = 'waiting';
    if (source !== 'none') status = 'connected';
    else if (!gamepadApiSupported && !hidNav) status = 'unsupported';
    else if (permissionBlocked && (!hidNav || hidBlocked)) status = 'blocked';
    else if (!hasFocus) status = 'unfocused';
    else status = 'waiting';

    // Pick Player 2's device (strictly different from chosenKey)
    const p2Result = (() => {
      let p2Key: string | null = null;
      if (selectedP2Key !== 'auto' && selectedP2Key !== chosenKey && isConnectedKey(selectedP2Key, gpMap)) {
        p2Key = selectedP2Key;
      }
      if (!p2Key && lastP2Key !== chosenKey && isConnectedKey(lastP2Key, gpMap)) {
        p2Key = lastP2Key;
      }
      if (!p2Key) {
        p2Key = pickFirstAvailable(devices, chosenKey);
      }
      if (p2Key) lastP2Key = p2Key;
      else if (dual && !isConnectedKey(lastP2Key, gpMap)) lastP2Key = null;

      let p2Input: NormalizedPadInput = EMPTY_INPUT;
      let p2Name: string | null = null;
      let p2Kind: PadKind | null = null;
      if (p2Key && gpMap.has(p2Key)) {
        const g2 = gpMap.get(p2Key)!;
        p2Input = readStandardGamepad(g2, opts);
        p2Name = g2.id;
        p2Kind = p2Input.kind;
      } else if (p2Key && hidStates.has(p2Key)) {
        const h2 = hidStates.get(p2Key)!;
        p2Input = readHidVirtual(h2, opts);
        p2Name = h2.name;
        p2Kind = h2.kind;
      }
      return { p2Key, p2Name, p2Kind, p2Input };
    })();

    return {
      input,
      p2Input: p2Result.p2Input,
      telemetry: {
        status,
        source,
        hasFocus,
        permissionBlocked,
        hidSupported: !!hidNav,
        hidBlocked,
        errorMessage,
        devices,
        selectedKey,
        selectedP2Key,
        activeKey: chosenKey,
        activeName,
        activeKind,
        activeMapping,
        p2Key: p2Result.p2Key,
        p2Name: p2Result.p2Name,
        p2Kind: p2Result.p2Kind,
        rawAxes,
        stickX: input.turn,
        stickY: -input.climb,
        thrust: input.thrust,
        flare: flareAnalog,
        activeButtons: input.connected ? formatActiveButtons(input) : [],
      },
    };
  };

  const pollDual = (opts: GamepadReadOptions, dual = true) => {
    const res = poll(opts, dual);
    return {
      p1: res.input,
      p2: res.p2Input,
      telemetry: res.telemetry,
    };
  };

  const calibrate = () => {
    try {
      const list = navigator.getGamepads?.() ?? [];
      for (const g of list) {
        if (!g || !g.connected) continue;
        captureBaseline(`gp:${g.index}`, g.axes, true);
      }
    } catch {
      /* ignore */
    }
  };

  const selectDevice = (key: string) => {
    selectedKey = key;
    if (key !== 'auto') lastActiveKey = key;
  };

  const selectDeviceP2 = (key: string) => {
    selectedP2Key = key;
    if (key !== 'auto') lastP2Key = key;
  };

  const swapDevices = () => {
    const p1 = selectedKey !== 'auto' ? selectedKey : lastActiveKey ?? 'auto';
    const p2 = selectedP2Key !== 'auto' ? selectedP2Key : lastP2Key ?? 'auto';
    selectedKey = p2;
    selectedP2Key = p1;
    lastActiveKey = p2 !== 'auto' ? p2 : null;
    lastP2Key = p1 !== 'auto' ? p1 : null;
  };

  const detect = async (): Promise<{ found: boolean; reason: string }> => {
    if (typeof window !== 'undefined') window.focus();
    permissionBlocked = checkFeatureBlocked('gamepad');
    let count = 0;

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const list = Array.from(navigator.getGamepads());
        permissionBlocked = false;
        errorMessage = null;
        for (const g of list) {
          if (g && g.connected) {
            count++;
            captureBaseline(`gp:${g.index}`, g.axes, false);
          }
        }
      } catch (err) {
        permissionBlocked = true;
        errorMessage = err instanceof Error ? err.message : 'Gamepad API blocked by iframe policy';
      }
    }

    if (count > 0) {
      return { found: true, reason: `Detected ${count} controller${count > 1 ? 's' : ''} via Gamepad API.` };
    }

    // Try WebHID if permitted (useful when Gamepad API is blocked or USB pad needs explicit permission)
    const hid = getHidNavigator();
    if (hid) {
      try {
        const existing = await hid.getDevices();
        hidBlocked = false;
        for (const d of existing) {
          await attachHidDevice(d);
        }
        if (existing.length > 0) {
          return { found: true, reason: `Connected ${existing[0].productName || 'HID controller'} via WebHID.` };
        }
        const picked = await hid.requestDevice({
          filters: [
            { usagePage: 0x01, usage: 0x05 }, // Gamepad
            { usagePage: 0x01, usage: 0x04 }, // Joystick
            { vendorId: 0x054c }, // Sony
            { vendorId: 0x045e }, // Microsoft
            { vendorId: 0x057e }, // Nintendo
            { vendorId: 0x2dc8 }, // 8BitDo
          ],
        });
        if (picked.length > 0) {
          await attachHidDevice(picked[0]);
          return { found: true, reason: `Connected ${picked[0].productName || 'HID controller'} via WebHID.` };
        }
        return { found: false, reason: 'No HID device selected.' };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/policy|disallowed|security/i.test(msg)) {
          hidBlocked = true;
        }
      }
    }

    if (permissionBlocked) {
      return {
        found: false,
        reason: 'Preview iframe blocks browser Gamepad access. Open in a new tab to use your controller.',
      };
    }

    return {
      found: false,
      reason: 'Press any button or move a stick on your controller so the browser wakes it up.',
    };
  };

  const dispose = () => {
    if (hidNav) {
      hidNav.removeEventListener?.('disconnect', onHidDisconnect);
    }
    for (const [dev, fn] of hidListeners.entries()) {
      try {
        dev.removeEventListener('inputreport', fn);
      } catch {
        /* ignore */
      }
    }
    hidListeners.clear();
  };

  return {
    poll,
    pollDual,
    calibrate,
    selectDevice,
    selectDeviceP2,
    swapDevices,
    detect,
    dispose,
  };
}
