import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import FighterJetEject, { type ControllerCommandHandle } from './components/FighterJetEject.tsx';
import SettingsBar from './components/SettingsBar.tsx';
import type { ControllerTelemetry } from './lib/gamepad.ts';
import {
  ADMIN_SETTING_KEYS,
  INITIAL_SETTINGS,
  PUBLIC_SETTING_KEYS,
  type SettingKey,
  type TimeOfDay,
  type TopGunSettings,
  type ViewMode,
  type WeatherEffect,
} from './settings/schema.ts';

const STORAGE_KEY = 'topgun-settings-v1';
const AF1_MIGRATION_KEY = 'topgun-af1-defaults-v2';
const DEFAULTS_MIGRATION_KEY = 'topgun-defaults-v3';
const TIMECYCLE_MIGRATION_KEY = 'topgun-timecycle-v4';
const STARSCREAM_SOUND_MIGRATION_KEY = 'topgun-starscream-sound-v5';
const STARSCREAM_HULL_MIGRATION_KEY = 'topgun-starscream-hull-v6';
const PHONE_LS_SIZE_MIGRATION_KEY = 'topgun-ls-size-v7';
const AUDIO_DEFAULTS_MIGRATION_KEY = 'topgun-audio-defaults-v8';
const SR71_JET_COLORS_MIGRATION_KEY = 'topgun-sr71-colors-v9';
const STARSCREAM_TIER_BASE_MIGRATION_KEY = 'topgun-starscream-tier-base-v10';
const STARSCREAM_V11_MIGRATION_KEY = 'topgun-starscream-v11';
const PHONE_LS_SIZE_150_MIGRATION_KEY = 'topgun-ls-size-150-v12';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#141414] p-6 text-center text-[#ececec]">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#ffd27a]">
            System Recovery
          </p>
          <p className="mt-2 max-w-md text-sm text-white/80">
            Something went wrong while syncing settings. Reload to resume.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 cursor-pointer rounded bg-white px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#141414]"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function loadInitialSettings(): TopGunSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(AF1_MIGRATION_KEY, '1');
      localStorage.setItem(DEFAULTS_MIGRATION_KEY, '1');
      localStorage.setItem(TIMECYCLE_MIGRATION_KEY, '1');
      localStorage.setItem(STARSCREAM_SOUND_MIGRATION_KEY, '1');
      localStorage.setItem(STARSCREAM_HULL_MIGRATION_KEY, '1');
      localStorage.setItem(PHONE_LS_SIZE_MIGRATION_KEY, '1');
      localStorage.setItem(AUDIO_DEFAULTS_MIGRATION_KEY, '1');
      localStorage.setItem(SR71_JET_COLORS_MIGRATION_KEY, '1');
      localStorage.setItem(STARSCREAM_TIER_BASE_MIGRATION_KEY, '1');
      localStorage.setItem(STARSCREAM_V11_MIGRATION_KEY, '1');
      localStorage.setItem(PHONE_LS_SIZE_150_MIGRATION_KEY, '1');
      return INITIAL_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<TopGunSettings> & { af1?: unknown };
    if ('af1' in parsed && parsed.af1Health === 4) {
      parsed.af1Health = INITIAL_SETTINGS.af1Health;
    }
    if (!localStorage.getItem(AF1_MIGRATION_KEY)) {
      if (parsed.af1JetScale === 1) parsed.af1JetScale = INITIAL_SETTINGS.af1JetScale;
      if (parsed.af1Speed === 70) parsed.af1Speed = INITIAL_SETTINGS.af1Speed;
      localStorage.setItem(AF1_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(DEFAULTS_MIGRATION_KEY)) {
      if (parsed.af1Health === 20 || parsed.af1Health === 4) parsed.af1Health = INITIAL_SETTINGS.af1Health;
      if (parsed.flash === 0.6) parsed.flash = INITIAL_SETTINGS.flash;
      if (parsed.shake === 1) parsed.shake = INITIAL_SETTINGS.shake;
      if (parsed.phoneLsSize === 100) parsed.phoneLsSize = INITIAL_SETTINGS.phoneLsSize;
      localStorage.setItem(DEFAULTS_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(TIMECYCLE_MIGRATION_KEY)) {
      if (parsed.timeCycle === 5) parsed.timeCycle = INITIAL_SETTINGS.timeCycle;
      localStorage.setItem(TIMECYCLE_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(STARSCREAM_SOUND_MIGRATION_KEY)) {
      if (parsed.starscreamSpeed === 100) parsed.starscreamSpeed = INITIAL_SETTINGS.starscreamSpeed;
      if (parsed.starscreamBoost === 2.4) parsed.starscreamBoost = INITIAL_SETTINGS.starscreamBoost;
      if (parsed.starscreamGunDamage === 2) parsed.starscreamGunDamage = INITIAL_SETTINGS.starscreamGunDamage;
      if (parsed.starscreamMissileDamage === 2) parsed.starscreamMissileDamage = INITIAL_SETTINGS.starscreamMissileDamage;
      if (parsed.starscreamAggression === 5) parsed.starscreamAggression = INITIAL_SETTINGS.starscreamAggression;
      if (parsed.volume === 0.6) parsed.volume = INITIAL_SETTINGS.volume;
      if (parsed.musicVolume === 0.4) parsed.musicVolume = INITIAL_SETTINGS.musicVolume;
      localStorage.setItem(STARSCREAM_SOUND_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(STARSCREAM_HULL_MIGRATION_KEY)) {
      if (parsed.starscreamHealth === 8) parsed.starscreamHealth = INITIAL_SETTINGS.starscreamHealth;
      localStorage.setItem(STARSCREAM_HULL_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(PHONE_LS_SIZE_MIGRATION_KEY)) {
      localStorage.setItem(PHONE_LS_SIZE_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(AUDIO_DEFAULTS_MIGRATION_KEY)) {
      if (parsed.musicVolume === 0.15 || parsed.musicVolume === 0.4) {
        parsed.musicVolume = INITIAL_SETTINGS.musicVolume;
      }
      localStorage.setItem(AUDIO_DEFAULTS_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(SR71_JET_COLORS_MIGRATION_KEY)) {
      if (parsed.bodyColor === '#879686' || parsed.bodyColor === '#545969') {
        parsed.bodyColor = INITIAL_SETTINGS.bodyColor;
      }
      if (parsed.accentColor === '#384445' || parsed.accentColor === '#f0580e') {
        parsed.accentColor = INITIAL_SETTINGS.accentColor;
      }
      if (parsed.canopyColor === '#179bb3' || parsed.canopyColor === '#1e8ca0') {
        parsed.canopyColor = INITIAL_SETTINGS.canopyColor;
      }
      localStorage.setItem(SR71_JET_COLORS_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(STARSCREAM_TIER_BASE_MIGRATION_KEY)) {
      if (parsed.starscreamSpeed === 95) parsed.starscreamSpeed = INITIAL_SETTINGS.starscreamSpeed;
      if (parsed.starscreamGunDamage === 1.3) parsed.starscreamGunDamage = INITIAL_SETTINGS.starscreamGunDamage;
      if (parsed.starscreamMissileDamage === 1.5) parsed.starscreamMissileDamage = INITIAL_SETTINGS.starscreamMissileDamage;
      if (parsed.starscreamAggression === 2) parsed.starscreamAggression = INITIAL_SETTINGS.starscreamAggression;
      localStorage.setItem(STARSCREAM_TIER_BASE_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(STARSCREAM_V11_MIGRATION_KEY)) {
      if (parsed.starscreamHealth === 10) parsed.starscreamHealth = INITIAL_SETTINGS.starscreamHealth;
      if (parsed.starscreamSpeed === 110 || parsed.starscreamSpeed === 95) parsed.starscreamSpeed = INITIAL_SETTINGS.starscreamSpeed;
      if (parsed.starscreamBoost === 1.9 || parsed.starscreamBoost === 1.4) parsed.starscreamBoost = INITIAL_SETTINGS.starscreamBoost;
      if (parsed.starscreamGunDamage === 1.5) parsed.starscreamGunDamage = INITIAL_SETTINGS.starscreamGunDamage;
      if (parsed.starscreamMissileDamage === 1.8 || parsed.starscreamMissileDamage === 1.5) parsed.starscreamMissileDamage = INITIAL_SETTINGS.starscreamMissileDamage;
      if (parsed.starscreamAggression === 3) parsed.starscreamAggression = INITIAL_SETTINGS.starscreamAggression;
      localStorage.setItem(STARSCREAM_V11_MIGRATION_KEY, '1');
    }
    if (!localStorage.getItem(PHONE_LS_SIZE_150_MIGRATION_KEY)) {
      if (parsed.phoneLsSize === 200) parsed.phoneLsSize = INITIAL_SETTINGS.phoneLsSize;
      localStorage.setItem(PHONE_LS_SIZE_150_MIGRATION_KEY, '1');
    }
    return { ...INITIAL_SETTINGS, ...parsed };
  } catch {
    return INITIAL_SETTINGS;
  }
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPts = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0;
  const minEdge = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  return (coarse || touchPts > 0) && minEdge <= 920;
}

function getFullscreenEl(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return (
    document.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

async function enterFullscreenAndLandscape(): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    mozRequestFullScreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };

  if (!getFullscreenEl()) {
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
    } catch {
      /* browser may require user gesture or block inside iframe */
    }
  }

  try {
    const orient = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    if (orient?.lock) {
      await orient.lock('landscape');
    }
  } catch {
    /* iOS Safari / desktop / iframe may reject orientation lock; CSS landscape fallback handles it */
  }
}

function MainApp() {
  const [isMobile, setIsMobile] = useState<boolean>(detectMobileDevice);
  const [vp, setVp] = useState<{ w: number; h: number }>(() =>
    typeof window === 'undefined' ? { w: 1280, h: 720 } : { w: window.innerWidth, h: window.innerHeight },
  );
  const [settings, setSettings] = useState<TopGunSettings>(loadInitialSettings);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [replayIntroSignal, setReplayIntroSignal] = useState(0);
  const [openControllerSignal, setOpenControllerSignal] = useState(0);
  const [controllerTelemetry, setControllerTelemetry] = useState<ControllerTelemetry | null>(null);
  const controllerCommandRef = useRef<ControllerCommandHandle | null>(null);

  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;

  useEffect(() => {
    const syncVp = () => {
      setIsMobile(detectMobileDevice());
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };
    syncVp();
    window.addEventListener('resize', syncVp);
    window.addEventListener('orientationchange', syncVp);
    return () => {
      window.removeEventListener('resize', syncVp);
      window.removeEventListener('orientationchange', syncVp);
    };
  }, []);

  useEffect(() => {
    if (!isMobile) return;
    // Try immediately on detection/mount (works in PWAs/permissive WebViews)
    void enterFullscreenAndLandscape();

    // Enforce fullscreen + landscape lock automatically on first/any gesture when not yet fullscreen
    const onGesture = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (!getFullscreenEl() || window.innerHeight > window.innerWidth) {
        void enterFullscreenAndLandscape();
      }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true, capture: true });
    window.addEventListener('touchend', onGesture, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
    };
  }, [isMobile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* ignore storage errors */
    }
  }, [settings]);

  const handleChange = useCallback(
    <K extends SettingKey>(key: K, value: TopGunSettings[K]) => {
      const allowed = isAdminRef.current || PUBLIC_SETTING_KEYS.has(key);
      if (!allowed) return;
      setSettings((prev) => {
        if (prev[key] === value) return prev;
        return { ...prev, [key]: value };
      });
    },
    [],
  );

  const handleReset = useCallback(() => {
    if (isAdminRef.current) {
      setSettings(INITIAL_SETTINGS);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      return;
    }

    // Non-admin users only reset their viewable/changeable settings
    setSettings((prev) => {
      const next = { ...prev };
      for (const key of PUBLIC_SETTING_KEYS) {
        (next as Record<SettingKey, unknown>)[key] = INITIAL_SETTINGS[key];
      }
      // Preserve admin keys explicitly
      for (const key of ADMIN_SETTING_KEYS) {
        (next as Record<SettingKey, unknown>)[key] = prev[key];
      }
      return next;
    });
  }, []);

  const handleViewChange = useCallback((view: ViewMode) => {
    setSettings((prev) => (prev.view === view ? prev : { ...prev, view }));
  }, []);

  const handleTimeOfDayChange = useCallback((timeOfDay: TimeOfDay) => {
    setSettings((prev) => (prev.timeOfDay === timeOfDay ? prev : { ...prev, timeOfDay }));
  }, []);

  const handleWeatherChange = useCallback((weather: WeatherEffect) => {
    setSettings((prev) => (prev.weather === weather ? prev : { ...prev, weather }));
  }, []);

  const handleOpenControllerPanel = useCallback(() => {
    setSettingsOpen(true);
    setOpenControllerSignal((n) => n + 1);
  }, []);

  const handleUnlockAdmin = useCallback(() => {
    setIsAdmin(true);
  }, []);

  const handleLockAdmin = useCallback(() => {
    setIsAdmin(false);
  }, []);

  const cssLandscape = isMobile && vp.h > vp.w;

  return (
    <div
      className="flex overflow-hidden bg-[#141414]"
      style={
        cssLandscape
          ? {
              position: 'fixed',
              left: '50%',
              top: '50%',
              width: `${vp.h}px`,
              height: `${vp.w}px`,
              transform: 'translate(-50%, -50%) rotate(90deg)',
              transformOrigin: 'center center',
            }
          : {
              position: 'relative',
              width: '100vw',
              height: '100dvh',
            }
      }
    >
      <main className="relative min-w-0 flex-1 h-full">
        <FighterJetEject
          {...settings}
          cssLandscape={cssLandscape}
          settingsOpen={settingsOpen}
          onToggleSettings={() => setSettingsOpen((o) => !o)}
          onOpenControllerPanel={handleOpenControllerPanel}
          onViewChange={handleViewChange}
          onTimeOfDayChange={handleTimeOfDayChange}
          onWeatherChange={handleWeatherChange}
          onControllerTelemetry={setControllerTelemetry}
          controllerCommandRef={controllerCommandRef}
          replayIntroSignal={replayIntroSignal}
        />
      </main>

      {settingsOpen && (
        <>
          <div
            className="absolute inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setSettingsOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 right-0 z-50 h-full md:static md:z-auto">
            <SettingsBar
              settings={settings}
              isAdmin={isAdmin}
              onUnlockAdmin={handleUnlockAdmin}
              onLockAdmin={handleLockAdmin}
              onChange={handleChange}
              onReset={handleReset}
              onReplayIntro={() => {
                if (isAdmin) setReplayIntroSignal((n) => n + 1);
              }}
              onClose={() => setSettingsOpen(false)}
              controllerTelemetry={controllerTelemetry}
              onDetectController={() => controllerCommandRef.current?.detect()}
              onCalibrateController={() => controllerCommandRef.current?.calibrate()}
              onSelectControllerDevice={(key) => controllerCommandRef.current?.selectDevice(key)}
              onSelectControllerP2Device={(key) => controllerCommandRef.current?.selectDeviceP2(key)}
              onSwapControllerDevices={() => controllerCommandRef.current?.swapDevices()}
              openControllerSignal={openControllerSignal}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MainApp />
    </AppErrorBoundary>
  );
}
