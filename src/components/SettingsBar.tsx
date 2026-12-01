import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Crosshair,
  ExternalLink,
  Gamepad2,
  Lock,
  LockOpen,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { ControllerTelemetry } from '../lib/gamepad.ts';
import {
  INITIAL_SETTINGS,
  isControlPublic,
  PUBLIC_SECTION_CONTROLS,
  PUBLIC_SETTING_KEYS,
  SETTINGS_SECTIONS,
  type ControlDef,
  type SettingKey,
  type TopGunSettings,
} from '../settings/schema.ts';

const ADMIN_PIN = '2610';

interface SettingsBarProps {
  settings: TopGunSettings;
  isAdmin: boolean;
  onUnlockAdmin: () => void;
  onLockAdmin: () => void;
  onChange: <K extends SettingKey>(key: K, value: TopGunSettings[K]) => void;
  onReset: () => void;
  onReplayIntro: () => void;
  onClose: () => void;
  controllerTelemetry?: ControllerTelemetry | null;
  onDetectController?: () => Promise<{ found: boolean; reason: string }> | void;
  onCalibrateController?: () => void;
  onSelectControllerDevice?: (key: string) => void;
  onSelectControllerP2Device?: (key: string) => void;
  onSwapControllerDevices?: () => void;
  openControllerSignal?: number;
}

const DEFAULT_EXPANDED = new Set<string>();

function formatStepValue(val: number, step: number): string {
  const decimals = step.toString().includes('.') ? step.toString().split('.')[1].length : 0;
  return decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
}

export default function SettingsBar({
  settings,
  isAdmin,
  onUnlockAdmin,
  onLockAdmin,
  onChange,
  onReset,
  onReplayIntro,
  onClose,
  controllerTelemetry,
  onDetectController,
  onCalibrateController,
  onSelectControllerDevice,
  onSelectControllerP2Device,
  onSwapControllerDevices,
  openControllerSignal = 0,
}: SettingsBarProps) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED));
  const [detectMsg, setDetectMsg] = useState<string | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState(false);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pinOpen) {
      pinInputRef.current?.focus();
    }
  }, [pinOpen]);

  const handlePinInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setPinValue(digits);
    setPinError(false);
    if (digits.length === 4) {
      if (digits === ADMIN_PIN) {
        onUnlockAdmin();
        setPinValue('');
        setPinOpen(false);
        setPinError(false);
      } else {
        setPinError(true);
      }
    }
  };

  const handleLockClick = () => {
    if (isAdmin) {
      onLockAdmin();
      setPinOpen(false);
      setPinValue('');
      setPinError(false);
      return;
    }
    setPinOpen((prev) => !prev);
    setPinValue('');
    setPinError(false);
  };

  useEffect(() => {
    if (openControllerSignal > 0) {
      setExpanded((prev) => {
        if (prev.has('Controller')) return prev;
        const next = new Set(prev);
        next.add('Controller');
        return next;
      });
    }
  }, [openControllerSignal]);

  // Collapse any admin-only sections if admin signs out
  useEffect(() => {
    if (isAdmin) return;
    setExpanded((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((title) => {
        if (title in PUBLIC_SECTION_CONTROLS) {
          next.add(title);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [isAdmin]);

  const trimmedQuery = query.trim().toLowerCase();

  const visibleSections = useMemo(() => {
    return SETTINGS_SECTIONS.filter((sec) => isAdmin || sec.title in PUBLIC_SECTION_CONTROLS)
      .map((sec) => {
        const visibleControls = sec.controls.filter((ctrl) => {
          if (!isAdmin && !isControlPublic(sec.title, ctrl.prop)) {
            return false;
          }
          if (ctrl.visibleWhen) {
            const depVal = settings[ctrl.visibleWhen.prop];
            if (depVal !== ctrl.visibleWhen.equals) return false;
          }
          if (!trimmedQuery) return true;
          return (
            ctrl.label.toLowerCase().includes(trimmedQuery) ||
            sec.title.toLowerCase().includes(trimmedQuery) ||
            ctrl.prop.toLowerCase().includes(trimmedQuery)
          );
        });
        return { ...sec, controls: visibleControls };
      })
      .filter((sec) => sec.controls.length > 0);
  }, [isAdmin, settings, trimmedQuery]);

  const modifiedCount = useMemo(() => {
    let count = 0;
    const keys = isAdmin
      ? (Object.keys(INITIAL_SETTINGS) as SettingKey[])
      : Array.from(PUBLIC_SETTING_KEYS);
    keys.forEach((k) => {
      if (settings[k] !== INITIAL_SETTINGS[k]) count++;
    });
    return count;
  }, [isAdmin, settings]);

  const toggleSection = (title: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const allCollapsed = expanded.size === 0;
  const toggleAllSections = () => {
    if (allCollapsed) {
      setExpanded(new Set(visibleSections.map((s) => s.title)));
    } else {
      setExpanded(new Set());
    }
  };

  return (
    <aside
      aria-label="Flight & World Settings Bar"
      className="flex h-full w-[min(344px,92vw)] shrink-0 flex-col border-l border-white/10 bg-[#1a1a1d] text-[#ececec] select-none md:w-[336px]"
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white">
            Settings
          </span>
          {modifiedCount > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-[#ffd27a]">
              · {modifiedCount} edited
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {isAdmin && (
            <button
              type="button"
              onClick={onReplayIntro}
              title="Replay stack-up intro"
              className="flex cursor-pointer items-center gap-1 rounded-[4px] bg-white/[0.06] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Intro</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            disabled={modifiedCount === 0}
            title={isAdmin ? 'Reset all settings to defaults' : 'Reset your settings to defaults'}
            className="flex cursor-pointer items-center gap-1 rounded-[4px] bg-white/[0.06] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white disabled:cursor-default disabled:opacity-35 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings bar"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filter & collapse toolbar */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter controls..."
            aria-label="Filter settings"
            className="w-full rounded-[4px] border border-white/10 bg-[#121214] py-1.5 pl-8 pr-7 text-[12px] text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-white/45 hover:text-white"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="shrink-0 cursor-pointer rounded-[4px] border border-white/10 bg-white/[0.04] px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
        >
          {allCollapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>

      {/* Scrollable sections */}
      <div className="tg-scroll flex-1 overflow-y-auto px-3 py-2">
        {visibleSections.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-white/45">
            No settings match &ldquo;{query}&rdquo;
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {visibleSections.map((sec) => {
              const isOpen = trimmedQuery.length > 0 || expanded.has(sec.title);
              return (
                <section
                  key={sec.title}
                  className="rounded-[6px] border border-white/[0.08] bg-[#212125]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleSection(sec.title)}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
                  >
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-white/85">
                      {sec.title}
                    </span>
                    <span className="flex items-center gap-1.5 text-white/45">
                      <span className="font-mono text-[10px] tabular-nums">{sec.controls.length}</span>
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="flex flex-col gap-3 border-t border-white/[0.07] px-3 py-3">
                      {sec.title === 'Controller' && (
                        <ControllerStatusPanel
                          telemetry={controllerTelemetry ?? null}
                          detectMsg={detectMsg}
                          onDetect={async () => {
                            const res = await onDetectController?.();
                            if (res && typeof res === 'object' && 'reason' in res) {
                              setDetectMsg(res.reason);
                            }
                          }}
                          onCalibrate={() => {
                            onCalibrateController?.();
                            setDetectMsg('Centered resting stick axes.');
                          }}
                          onSelectDevice={(key) => onSelectControllerDevice?.(key)}
                          onSelectP2Device={(key) => onSelectControllerP2Device?.(key)}
                          onSwapDevices={() => onSwapControllerDevices?.()}
                        />
                      )}
                      {sec.title === 'Flight' ? (
                        <>
                          {sec.controls.some((c) => c.prop === 'invertY' || c.prop === 'p2InvertY') && (
                            <FlightStickPanel
                              controls={sec.controls.filter(
                                (c) => c.prop === 'invertY' || c.prop === 'p2InvertY',
                              )}
                              settings={settings}
                              telemetry={controllerTelemetry ?? null}
                              onChange={onChange}
                            />
                          )}
                          {sec.controls
                            .filter((c) => c.prop !== 'invertY' && c.prop !== 'p2InvertY')
                            .map((ctrl) => (
                              <ControlRow
                                key={`${sec.title}-${ctrl.prop}`}
                                sectionTitle={sec.title}
                                ctrl={ctrl}
                                value={settings[ctrl.prop]}
                                onChange={(val) =>
                                  onChange(ctrl.prop, val as TopGunSettings[typeof ctrl.prop])
                                }
                              />
                            ))}
                        </>
                      ) : (
                        sec.controls.map((ctrl) => (
                          <ControlRow
                            key={`${sec.title}-${ctrl.prop}`}
                            sectionTitle={sec.title}
                            ctrl={ctrl}
                            value={settings[ctrl.prop]}
                            onChange={(val) =>
                              onChange(ctrl.prop, val as TopGunSettings[typeof ctrl.prop])
                            }
                          />
                        ))
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Discreet admin lock icon & 4-digit code input */}
      <div className="border-t border-white/[0.06] bg-[#161619] px-3 py-2">
        <div className="flex items-center justify-end gap-2">
          {pinOpen && !isAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pinValue === ADMIN_PIN) {
                  onUnlockAdmin();
                  setPinValue('');
                  setPinOpen(false);
                  setPinError(false);
                } else {
                  setPinError(true);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <input
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pinValue}
                onChange={(e) => handlePinInput(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') {
                    setPinOpen(false);
                    setPinValue('');
                    setPinError(false);
                  }
                }}
                aria-label="Enter 4-digit code"
                placeholder="••••"
                autoComplete="off"
                className={`h-7 w-20 rounded-[4px] border bg-[#111114] px-2 text-center font-mono text-[13px] tracking-[0.28em] text-white placeholder:text-white/25 focus:outline-none ${
                  pinError
                    ? 'border-[#ff6a5e]/80 focus:border-[#ff6a5e]'
                    : 'border-white/15 focus:border-white/40'
                }`}
              />
            </form>
          )}

          <button
            type="button"
            onClick={handleLockClick}
            aria-label={isAdmin ? 'Lock admin settings' : 'Unlock admin settings'}
            className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-[4px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
              isAdmin
                ? 'text-[#8dffb0]/75 hover:bg-white/[0.06] hover:text-[#8dffb0]'
                : 'text-white/30 hover:bg-white/[0.06] hover:text-white/65'
            }`}
          >
            {isAdmin ? (
              <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}

function ControlRow({
  sectionTitle,
  ctrl,
  value,
  onChange,
}: {
  sectionTitle: string;
  ctrl: ControlDef;
  value: TopGunSettings[SettingKey];
  onChange: (val: boolean | number | string) => void;
}) {
  const inputId = `tg-ctrl-${sectionTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${ctrl.prop}`;

  if (ctrl.control === 'switch') {
    const checked = Boolean(value);
    return (
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={inputId}
          className="cursor-pointer text-[12px] leading-snug text-white/80"
        >
          {ctrl.label}
        </label>
        <button
          id={inputId}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
            checked
              ? 'border-[#4da6ff]/60 bg-[#2563eb]'
              : 'border-white/15 bg-[#131316]'
          }`}
        >
          <span
            className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 ${
              checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
            }`}
          />
        </button>
      </div>
    );
  }

  if (ctrl.control === 'slider') {
    const num = typeof value === 'number' ? value : ctrl.default;
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={inputId} className="text-[12px] leading-snug text-white/80">
            {ctrl.label}
          </label>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/95">
            {formatStepValue(num, ctrl.step)}
          </span>
        </div>
        <input
          id={inputId}
          type="range"
          min={ctrl.min}
          max={ctrl.max}
          step={ctrl.step}
          value={num}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="tg-range w-full"
        />
      </div>
    );
  }

  if (ctrl.control === 'segmented') {
    const strVal = String(value);
    const compact = ctrl.options.length >= 4;
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] leading-snug text-white/80">{ctrl.label}</span>
        <div
          role="radiogroup"
          aria-label={ctrl.label}
          className="grid gap-1 rounded-[5px] border border-white/10 bg-[#141416] p-1"
          style={{ gridTemplateColumns: `repeat(${ctrl.options.length}, minmax(0, 1fr))` }}
        >
          {ctrl.options.map((opt) => {
            const active = strVal === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(opt)}
                title={opt}
                className={`cursor-pointer rounded-[3px] font-mono uppercase transition-colors truncate ${
                  compact
                    ? 'px-1 py-1 text-[8.5px] tracking-[0.02em]'
                    : 'px-2 py-1 text-[10px] tracking-[0.1em]'
                } ${
                  active
                    ? 'bg-white text-[#141416] font-semibold'
                    : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (ctrl.control === 'color') {
    const colorVal = String(value);
    return (
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-[12px] leading-snug text-white/80">
          {ctrl.label}
        </label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase tabular-nums text-white/60">
            {colorVal}
          </span>
          <input
            id={inputId}
            type="color"
            value={colorVal}
            onChange={(e) => onChange(e.target.value)}
            className="h-6 w-8 cursor-pointer rounded-[4px] border border-white/15 bg-transparent p-0.5"
          />
        </div>
      </div>
    );
  }

  if (ctrl.control === 'number') {
    const numVal = typeof value === 'number' ? value : ctrl.default;
    return (
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-[12px] leading-snug text-white/80">
          {ctrl.label}
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`Decrease ${ctrl.label}`}
            onClick={() => onChange(numVal - 1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] border border-white/10 bg-[#141416] font-mono text-[12px] text-white/80 hover:bg-white/10"
          >
            -
          </button>
          <input
            id={inputId}
            type="number"
            value={numVal}
            onChange={(e) => {
              const next = parseInt(e.target.value, 10);
              if (!Number.isNaN(next)) onChange(next);
            }}
            className="h-7 w-16 rounded-[4px] border border-white/10 bg-[#141416] px-2 text-center font-mono text-[12px] tabular-nums text-white focus:border-white/30 focus:outline-none"
          />
          <button
            type="button"
            aria-label={`Increase ${ctrl.label}`}
            onClick={() => onChange(numVal + 1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] border border-white/10 bg-[#141416] font-mono text-[12px] text-white/80 hover:bg-white/10"
          >
            +
          </button>
        </div>
      </div>
    );
  }

  // text control
  const textVal = String(value);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-[12px] leading-snug text-white/80">
        {ctrl.label}
      </label>
      <input
        id={inputId}
        type="text"
        value={textVal}
        maxLength={24}
        placeholder="Callsign..."
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-[4px] border border-white/10 bg-[#141416] px-2.5 py-1.5 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
      />
    </div>
  );
}

function ControllerStatusPanel({
  telemetry,
  detectMsg,
  onDetect,
  onCalibrate,
  onSelectDevice,
  onSelectP2Device,
  onSwapDevices,
}: {
  telemetry: ControllerTelemetry | null;
  detectMsg: string | null;
  onDetect: () => void;
  onCalibrate: () => void;
  onSelectDevice: (key: string) => void;
  onSelectP2Device: (key: string) => void;
  onSwapDevices: () => void;
}) {
  const status = telemetry?.status ?? 'waiting';
  const connected = status === 'connected' && !!telemetry?.activeName;
  const blocked = status === 'blocked' || !!telemetry?.permissionBlocked;

  const statusLine = connected
    ? telemetry!.activeName!
    : blocked
      ? 'Gamepad API blocked by preview iframe'
      : status === 'unfocused'
        ? 'Game window unfocused — click Detect or game canvas, then press any controller button'
        : status === 'unsupported'
          ? 'Browser Gamepad API unavailable'
          : 'Waiting — press any button or move a stick on your controller';

  const statusColor = connected ? '#8dffb0' : blocked ? '#ffd27a' : '#d4d4d8';
  const dotX = ((telemetry?.stickX ?? 0) + 1) * 50;
  const dotY = ((telemetry?.stickY ?? 0) + 1) * 50;

  return (
    <div className="flex flex-col gap-2.5 rounded-[5px] border border-white/10 bg-[#141416] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Gamepad2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: statusColor }} aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: statusColor }}>
              {connected ? `Active · ${telemetry?.activeMapping ?? 'standard'}` : blocked ? 'Iframe Restricted' : 'Not Detected'}
            </p>
            <p className="mt-0.5 break-words text-[11px] leading-snug text-white/80">{statusLine}</p>
          </div>
        </div>
      </div>

      {blocked && typeof window !== 'undefined' && (
        <div className="flex flex-col gap-1.5 rounded-[4px] border border-[#ffd27a]/30 bg-[#ffd27a]/10 p-2 text-[11px] leading-snug text-[#ffe8ba]">
          <p>
            This embedded preview blocks browser gamepad access (Permissions-Policy). Open the game in its own tab so your PC controller connects directly.
          </p>
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 rounded-[4px] bg-[#ffd27a] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#141416] transition-colors hover:bg-[#ffe3a3]"
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            <span>Open in New Tab</span>
          </a>
        </div>
      )}

      {connected && telemetry && (
        <div className="flex items-center gap-3 rounded-[4px] border border-white/[0.07] bg-[#1a1a1e] p-2">
          {/* Live stick cross */}
          <div
            className="relative h-12 w-12 shrink-0 rounded-[4px] border border-white/15 bg-[#111114]"
            aria-label="Live controller stick position"
          >
            <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />
            <div
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8dffb0]"
              style={{ left: `${dotX}%`, top: `${dotY}%` }}
            />
          </div>

          {/* Live triggers & active buttons */}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 font-mono text-[10px] text-white/75">
            <div className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-white/55">RT</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-white/10">
                <div className="h-full bg-[#8dffb0]" style={{ width: `${Math.round(telemetry.thrust * 100)}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-white/55">LT</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-white/10">
                <div className="h-full bg-[#ffd27a]" style={{ width: `${Math.round(telemetry.flare * 100)}%` }} />
              </div>
            </div>
            <p className="truncate text-[10px] text-white/65">
              {telemetry.activeButtons.length > 0 ? telemetry.activeButtons.join(' · ') : 'Buttons: idle'}
            </p>
          </div>
        </div>
      )}

      {telemetry && telemetry.devices.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-white/[0.07] pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/60">
              Controllers ({telemetry.devices.length})
            </span>
            {telemetry.devices.length > 1 && (
              <button
                type="button"
                onClick={onSwapDevices}
                className="cursor-pointer rounded-[3px] bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-white/85 hover:bg-white/[0.16]"
              >
                Swap P1 / P2
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="tg-pad-device" className="text-[11px] text-white/70">
              Player 1 controller
            </label>
            <select
              id="tg-pad-device"
              value={telemetry.selectedKey}
              onChange={(e) => onSelectDevice(e.target.value)}
              className="w-full rounded-[4px] border border-white/10 bg-[#1a1a1e] px-2 py-1 font-mono text-[11px] text-white focus:border-white/30 focus:outline-none"
            >
              <option value="auto">Auto (active input)</option>
              {telemetry.devices.map((d) => (
                <option key={d.key} value={d.key}>
                  #{d.index} · {d.id}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="tg-pad2-device" className="text-[11px] text-white/70">
                Player 2 controller (Local 2P)
              </label>
              <span
                className="font-mono text-[10px] uppercase"
                style={{ color: telemetry.p2Name ? '#8dffb0' : '#a1a1aa' }}
              >
                {telemetry.p2Name ? 'Ready' : 'Waiting'}
              </span>
            </div>
            <select
              id="tg-pad2-device"
              value={telemetry.selectedP2Key}
              onChange={(e) => onSelectP2Device(e.target.value)}
              className="w-full rounded-[4px] border border-white/10 bg-[#1a1a1e] px-2 py-1 font-mono text-[11px] text-white focus:border-white/30 focus:outline-none"
            >
              <option value="auto">
                Auto (2nd controller{telemetry.p2Name ? `: ${telemetry.p2Name}` : ''})
              </option>
              {telemetry.devices.map((d) => (
                <option key={d.key} value={d.key}>
                  #{d.index} · {d.id}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onDetect}
          className="flex cursor-pointer items-center gap-1.5 rounded-[4px] bg-white/12 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white transition-colors hover:bg-white/22"
        >
          <Gamepad2 className="h-3 w-3" aria-hidden="true" />
          <span>Detect Controller</span>
        </button>

        {connected && (
          <button
            type="button"
            onClick={onCalibrate}
            className="flex cursor-pointer items-center gap-1.5 rounded-[4px] bg-white/[0.07] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white/85 transition-colors hover:bg-white/15"
          >
            <Crosshair className="h-3 w-3" aria-hidden="true" />
            <span>Calibrate Center</span>
          </button>
        )}
      </div>

      {detectMsg && <p className="text-[11px] leading-snug text-[#ffd27a]">{detectMsg}</p>}
    </div>
  );
}

function FlightStickPanel({
  controls,
  settings,
  telemetry,
  onChange,
}: {
  controls: ControlDef[];
  settings: TopGunSettings;
  telemetry: ControllerTelemetry | null;
  onChange: <K extends SettingKey>(key: K, value: TopGunSettings[K]) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-[5px] border border-white/10 bg-[#141416] p-2.5">
      <div className="flex items-start gap-2">
        <ArrowUpDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4da6ff]" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/90">
            Flight-Stick Pitch
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-white/55">
            Set up/down climb orientation separately for each player in Local Multiplayer.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {controls.map((ctrl) => {
          const isP2 = ctrl.prop === 'p2InvertY';
          const checked = Boolean(settings[ctrl.prop]);
          const inputId = `tg-ctrl-flight-${ctrl.prop}`;
          const badgeColor = isP2 ? '#8dffb0' : '#ff9457';
          const padLabel = isP2 ? telemetry?.p2Name : telemetry?.activeName;
          const scopeLabel = isP2 ? 'Local 2P' : 'Solo · Online · Local 2P';

          return (
            <div
              key={ctrl.prop}
              className="flex flex-col gap-1.5 rounded-[4px] border border-white/[0.07] bg-[#1a1a1e] p-2.5"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="shrink-0 rounded-[3px] border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]"
                    style={{
                      color: badgeColor,
                      borderColor: `${badgeColor}40`,
                      backgroundColor: `${badgeColor}14`,
                    }}
                  >
                    {isP2 ? 'P2' : 'P1'}
                  </span>
                  <label
                    htmlFor={inputId}
                    className="cursor-pointer text-[12px] font-medium leading-snug text-white/90"
                  >
                    {ctrl.label}
                  </label>
                </div>

                <button
                  id={inputId}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() =>
                    onChange(ctrl.prop, !checked as TopGunSettings[typeof ctrl.prop])
                  }
                  className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                    checked
                      ? 'border-[#4da6ff]/60 bg-[#2563eb]'
                      : 'border-white/15 bg-[#131316]'
                  }`}
                >
                  <span
                    className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 ${
                      checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10px]">
                <span className={checked ? 'text-[#7cc4ff]' : 'text-white/65'}>
                  {checked ? 'Flight-stick · Down climbs, Up dives' : 'Standard · Up climbs, Down dives'}
                </span>
                <span className="truncate text-white/40" title={padLabel ?? scopeLabel}>
                  {padLabel ? padLabel : scopeLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

