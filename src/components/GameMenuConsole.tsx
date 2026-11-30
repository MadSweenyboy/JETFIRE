import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { JetModelId } from '../lib/eject/scene.ts';
import { preloadCockpitAssets } from './SoloLaunchConsole.tsx';

export type MenuNavDirection = 'up' | 'down' | 'left' | 'right';

export type MenuFocusTarget =
  | 'agent'
  | 'mode-0'
  | 'mode-1'
  | 'mode-2'
  | 'mode-3'
  | 'key-0'
  | 'key-1'
  | 'key-2'
  | 'key-3';

export interface GameMenuConsoleHandle {
  navigate: (dir: MenuNavDirection) => void;
  confirm: () => void;
  resetFocus: () => void;
}

export interface JetModelOption {
  id: JetModelId;
  label: string;
}

export const JET_MODEL_OPTIONS: readonly JetModelOption[] = [
  { id: 'f22', label: 'F-22 RAPTOR' },
  { id: 'sr71', label: 'SR-71 BLACKBIRD' },
  { id: 'xjet', label: 'X-JET' },
  { id: 'batwing', label: 'BATWING' },
  { id: 'nighthawk', label: 'F-117 NIGHTHAWK' },
  { id: 'starscream', label: 'STARSCREAM' },
  { id: 'megatron', label: 'MEGATRON' },
  { id: 'tie', label: 'TIE FIGHTER' },
  { id: 'xwing', label: 'X-WING' },
] as const;

interface GameMenuConsoleProps {
  selectedModel: JetModelId;
  padConnected?: boolean;
  onSelectModel: (model: JetModelId) => void;
  onStartJetfire: () => void;
  onStartStarWars: () => void;
  onStartEagleShield: () => void;
  onStartLocalMp: () => void;
  onOpenOnline: () => void;
  onStartTutorial: () => void;
  onToggleSettings: () => void;
  onActivity?: () => void;
}

const GREEN = '#4dff9a';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

let scanlinePatternCanvas: HTMLCanvasElement | null = null;
function getScanlinePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!scanlinePatternCanvas) {
    scanlinePatternCanvas = document.createElement('canvas');
    scanlinePatternCanvas.width = 4;
    scanlinePatternCanvas.height = 3;
    const pctx = scanlinePatternCanvas.getContext('2d');
    if (pctx) {
      pctx.fillStyle = 'rgba(0,0,0,0.34)';
      pctx.fillRect(0, 0, 4, 1);
    }
  }
  return ctx.createPattern(scanlinePatternCanvas, 'repeat');
}

function drawCrtOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  seed = 0,
  sweepHeight = 22
) {
  const pat = getScanlinePattern(ctx);
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
  const sweepY = ((tSec * 28 + seed * 37) % (h + 44)) - sweepHeight;
  const g = ctx.createLinearGradient(0, sweepY, 0, sweepY + sweepHeight);
  g.addColorStop(0, 'rgba(77,255,154,0)');
  g.addColorStop(0.5, 'rgba(77,255,154,0.065)');
  g.addColorStop(1, 'rgba(77,255,154,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, sweepY, w, sweepHeight);
}

export const GameMenuConsole = forwardRef<GameMenuConsoleHandle, GameMenuConsoleProps>(
  function GameMenuConsole(
    {
      selectedModel,
      padConnected = false,
      onSelectModel,
      onStartJetfire,
      onStartStarWars,
      onStartEagleShield,
      onStartLocalMp,
      onOpenOnline,
      onStartTutorial,
      onToggleSettings,
      onActivity,
    },
    ref
  ) {
    const mainCrtRef = useRef<HTMLCanvasElement | null>(null);
    const agentCrtRef = useRef<HTMLCanvasElement | null>(null);
    const modeCrtRefs = useRef<(HTMLCanvasElement | null)[]>([null, null, null, null]);

    const [assetsLoaded, setAssetsLoaded] = useState(false);
    const [multiplayerArmed, setMultiplayerArmed] = useState(false);
    const [agentPressed, setAgentPressed] = useState(false);
    const [pressedCheckIdx, setPressedCheckIdx] = useState<number | null>(null);
    const [pressedKeyIdx, setPressedKeyIdx] = useState<number | null>(null);
    const [focusedTarget, setFocusedTarget] = useState<MenuFocusTarget | null>(
      padConnected ? 'mode-0' : null
    );
    const focusedTargetRef = useRef<MenuFocusTarget | null>(padConnected ? 'mode-0' : null);
    const lastRightTargetRef = useRef<MenuFocusTarget>('mode-0');

    const setFocusSync = (next: MenuFocusTarget | null) => {
      focusedTargetRef.current = next;
      setFocusedTarget(next);
    };

    useEffect(() => {
      if (padConnected && focusedTargetRef.current === null) {
        setFocusSync('mode-0');
      }
    }, [padConnected]);

    const selectedModelRef = useRef<JetModelId>(selectedModel);
    selectedModelRef.current = selectedModel;
    const modelChangedAtRef = useRef<number>(0);

    useEffect(() => {
      modelChangedAtRef.current = performance.now() / 1000;
    }, [selectedModel]);

  useEffect(() => {
    let cancelled = false;
    void preloadCockpitAssets().then(() => {
      if (!cancelled) setAssetsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Main CRT (TABS - MAIN), Agent Jet Selector CRT, and Checklist Mode CRT animation loop
  useEffect(() => {
    if (!assetsLoaded) return;
    let raf = 0;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = performance.now() / 1000;
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);

      // 1. Top-Left CRT: TABS -> MAIN looping radar/target tracker
      const mainCvs = mainCrtRef.current;
      if (mainCvs) {
        const CW = 200;
        const CH = 164;
        const rw = Math.round(CW * dpr);
        const rh = Math.round(CH * dpr);
        if (mainCvs.width !== rw || mainCvs.height !== rh) {
          mainCvs.width = rw;
          mainCvs.height = rh;
        }
        const ctx = mainCvs.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, CW, CH);
          ctx.fillStyle = 'rgba(77, 255, 154, 0.08)';
          ctx.fillRect(0, 0, CW, CH);

          const f = Math.floor(t * 12);
          ctx.save();
          ctx.fillStyle = GREEN;
          ctx.strokeStyle = GREEN;
          ctx.shadowColor = GREEN;
          ctx.shadowBlur = 4.5;

          // Header bar
          ctx.font = `bold 8.5px ${MONO}`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText('主 MAIN', 28, 17);
          if (f % 6 < 4) {
            ctx.textAlign = 'right';
            ctx.font = `bold 7.5px ${MONO}`;
            ctx.fillText('● REC', CW - 14, 17);
          }
          ctx.fillRect(10, 23, CW - 20, 1);

          // Perspective horizon + ground grid scrolling continuously toward viewer
          const hz = 70;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.72;
          for (let i = -6; i <= 6; i++) {
            ctx.beginPath();
            ctx.moveTo(CW / 2 + i * 6, hz);
            ctx.lineTo(CW / 2 + i * 34, CH - 22);
            ctx.stroke();
          }
          for (let i = 0; i < 6; i++) {
            const p = ((i + (f % 4) / 4) / 6) ** 2;
            const y = hz + p * (CH - 22 - hz);
            ctx.beginPath();
            ctx.moveTo(10, y);
            ctx.lineTo(CW - 10, y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          // Moving tracking target reticle
          const rx = 118 + Math.round(Math.sin(f * 0.3) * 6);
          const ry = 44;
          const s = 15;
          const len = 4;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(rx - s, ry - s + len);
          ctx.lineTo(rx - s, ry - s);
          ctx.lineTo(rx - s + len, ry - s);
          ctx.moveTo(rx + s - len, ry - s);
          ctx.lineTo(rx + s, ry - s);
          ctx.lineTo(rx + s, ry - s + len);
          ctx.moveTo(rx - s, ry + s - len);
          ctx.lineTo(rx - s, ry + s);
          ctx.lineTo(rx - s + len, ry + s);
          ctx.moveTo(rx + s - len, ry + s);
          ctx.lineTo(rx + s, ry + s);
          ctx.lineTo(rx + s, ry + s - len);
          ctx.stroke();

          if (f % 4 < 2) {
            ctx.fillRect(rx - 2, ry - 2, 4, 4);
          }

          ctx.font = `bold 6.5px ${MONO}`;
          ctx.textAlign = 'left';
          ctx.fillText('TGT 01', rx + s + 4, ry - 5);
          ctx.fillText(`RNG ${(2.4 - (f % 24) * 0.01).toFixed(2)}`, rx + s + 4, ry + 5);

          ctx.font = `bold 7.5px ${MONO}`;
          ctx.fillText(`${f % 6 < 3 ? '▶ ' : '  '}TRACKING ONE TARGET`, 12, CH - 9);
          ctx.restore();

          drawCrtOverlay(ctx, CW, CH, t, 0, 26);
        }
      }

      // 2. Bottom-Left AGENT Jet Model CRT readout (auto-scrolls horizontally if label overflows)
      const agentCvs = agentCrtRef.current;
      if (agentCvs) {
        const AW = 160;
        const AH = 40;
        const rw = Math.round(AW * dpr);
        const rh = Math.round(AH * dpr);
        if (agentCvs.width !== rw || agentCvs.height !== rh) {
          agentCvs.width = rw;
          agentCvs.height = rh;
        }
        const ctx = agentCvs.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, AW, AH);
          ctx.fillStyle = 'rgba(77, 255, 154, 0.08)';
          ctx.fillRect(0, 0, AW, AH);

          const opt =
            JET_MODEL_OPTIONS.find((m) => m.id === selectedModelRef.current) ?? JET_MODEL_OPTIONS[1];
          const label = opt.label;
          ctx.save();
          ctx.beginPath();
          ctx.rect(5, 2, AW - 10, AH - 4);
          ctx.clip();

          ctx.font = `bold 15px ${MONO}`;
          ctx.textBaseline = 'middle';
          ctx.fillStyle = GREEN;
          ctx.shadowColor = GREEN;
          ctx.shadowBlur = 5.5;

          const textW = ctx.measureText(label).width;
          const innerW = AW - 14;
          if (textW <= innerW) {
            ctx.textAlign = 'center';
            ctx.fillText(label, AW / 2, AH / 2 + 1);
          } else {
            ctx.textAlign = 'left';
            const gap = 34;
            const span = textW + gap;
            const elapsed = Math.max(0, t - modelChangedAtRef.current);
            const pauseSec = 0.7;
            const scrollTime = Math.max(0, elapsed - pauseSec);
            const ox = (scrollTime * 32) % span;
            const startX = 9 - ox;
            ctx.fillText(label, startX, AH / 2 + 1);
            ctx.fillText(label, startX + span, AH / 2 + 1);
          }
          ctx.restore();

          drawCrtOverlay(ctx, AW, AH, t, 1.3, 14);
        }
      }

      // 3. Top-Right CHECKLIST mode strip CRTs (horizontal scroll on long labels)
      const modeLabels = ['JETFIRE', 'STARWARS', 'EAGLE SHIELD', 'MULTIPLAYER'];
      for (let i = 0; i < modeLabels.length; i++) {
        const cvs = modeCrtRefs.current[i];
        if (!cvs) continue;
        const MW = 170;
        const MH = 40;
        const rw = Math.round(MW * dpr);
        const rh = Math.round(MH * dpr);
        if (cvs.width !== rw || cvs.height !== rh) {
          cvs.width = rw;
          cvs.height = rh;
        }
        const ctx = cvs.getContext('2d');
        if (!ctx) continue;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, MW, MH);
        ctx.fillStyle = 'rgba(77, 255, 154, 0.08)';
        ctx.fillRect(0, 0, MW, MH);

        const label = modeLabels[i];
        ctx.save();
        ctx.beginPath();
        ctx.rect(7, 2, MW - 14, MH - 4);
        ctx.clip();

        ctx.font = `bold 18px ${MONO}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = GREEN;
        ctx.shadowColor = GREEN;
        ctx.shadowBlur = 6;

        const textW = ctx.measureText(label).width;
        const innerW = MW - 18;
        if (textW <= innerW) {
          ctx.fillText(label, 10, MH / 2 + 1);
        } else {
          const gap = 36;
          const span = textW + gap;
          const ox = (t * 28 + i * 19) % span;
          const startX = 10 - ox;
          ctx.fillText(label, startX, MH / 2 + 1);
          ctx.fillText(label, startX + span, MH / 2 + 1);
        }
        ctx.restore();

        drawCrtOverlay(ctx, MW, MH, t, i * 0.9, 14);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [assetsLoaded]);

  const activeModelIndex = Math.max(
    0,
    JET_MODEL_OPTIONS.findIndex((m) => m.id === selectedModel)
  );
  const currentModel = JET_MODEL_OPTIONS[activeModelIndex];

  const cycleJetModel = () => {
    onActivity?.();
    const nextIdx = (activeModelIndex + 1) % JET_MODEL_OPTIONS.length;
    onSelectModel(JET_MODEL_OPTIONS[nextIdx].id);
  };

  const modeHandlers = [
    () => {
      onActivity?.();
      onStartJetfire();
    },
    () => {
      onActivity?.();
      onStartStarWars();
    },
    () => {
      onActivity?.();
      onStartEagleShield();
    },
    () => {
      onActivity?.();
      setMultiplayerArmed((prev) => !prev);
    },
  ];

  const modeLabels = ['JETFIRE', 'STARWARS', 'EAGLE SHIELD', 'MULTIPLAYER'];
  const checklistRowTops = ['13.1%', '31.7%', '50.3%', '69.0%'];
  const checklistCrtTops = ['15.4%', '34.1%', '52.8%', '71.6%'];

  const bottomKeys = [
    { label: 'LOC', title: 'Local Split-Screen Multiplayer', action: onStartLocalMp },
    { label: 'ONL', title: 'Online Dedicated Server Multiplayer', action: onOpenOnline },
    { label: 'TUT', title: 'Start Interactive Tutorial', action: onStartTutorial },
    { label: 'SET', title: 'Open Settings', action: onToggleSettings },
  ] as const;

  const actionsRef = useRef({
    cycleJetModel,
    modeHandlers,
    bottomKeys,
    onActivity,
    padConnected,
  });
  actionsRef.current = {
    cycleJetModel,
    modeHandlers,
    bottomKeys,
    onActivity,
    padConnected,
  };

  useImperativeHandle(
    ref,
    () => ({
      navigate(dir: MenuNavDirection) {
        actionsRef.current.onActivity?.();
        const cur = focusedTargetRef.current;
        if (!cur) {
          setFocusSync('mode-0');
          return;
        }
        let next: MenuFocusTarget = cur;
        switch (cur) {
          case 'mode-0':
            if (dir === 'down') next = 'mode-1';
            else if (dir === 'up') next = 'key-0';
            else if (dir === 'left') {
              lastRightTargetRef.current = 'mode-0';
              next = 'agent';
            }
            break;
          case 'mode-1':
            if (dir === 'up') next = 'mode-0';
            else if (dir === 'down') next = 'mode-2';
            else if (dir === 'left') {
              lastRightTargetRef.current = 'mode-1';
              next = 'agent';
            }
            break;
          case 'mode-2':
            if (dir === 'up') next = 'mode-1';
            else if (dir === 'down') next = 'mode-3';
            else if (dir === 'left') {
              lastRightTargetRef.current = 'mode-2';
              next = 'agent';
            }
            break;
          case 'mode-3':
            if (dir === 'up') next = 'mode-2';
            else if (dir === 'down') next = 'key-0';
            else if (dir === 'left') {
              lastRightTargetRef.current = 'mode-3';
              next = 'agent';
            }
            break;
          case 'key-0':
            if (dir === 'up') next = 'mode-3';
            else if (dir === 'down') next = 'mode-0';
            else if (dir === 'right') next = 'key-1';
            else if (dir === 'left') {
              lastRightTargetRef.current = 'key-0';
              next = 'agent';
            }
            break;
          case 'key-1':
            if (dir === 'up') next = 'mode-3';
            else if (dir === 'down') next = 'mode-0';
            else if (dir === 'left') next = 'key-0';
            else if (dir === 'right') next = 'key-2';
            break;
          case 'key-2':
            if (dir === 'up') next = 'mode-3';
            else if (dir === 'down') next = 'mode-0';
            else if (dir === 'left') next = 'key-1';
            else if (dir === 'right') next = 'key-3';
            break;
          case 'key-3':
            if (dir === 'up') next = 'mode-3';
            else if (dir === 'down') next = 'mode-0';
            else if (dir === 'left') next = 'key-2';
            else if (dir === 'right') next = 'key-0';
            break;
          case 'agent':
            if (dir === 'up') next = 'mode-0';
            else if (dir === 'down') next = 'key-0';
            else if (dir === 'right') next = lastRightTargetRef.current;
            break;
        }
        setFocusSync(next);
      },
      confirm() {
        actionsRef.current.onActivity?.();
        const target = focusedTargetRef.current ?? 'mode-0';
        if (focusedTargetRef.current === null) {
          setFocusSync(target);
        }
        if (target === 'agent') {
          setAgentPressed(true);
          window.setTimeout(() => setAgentPressed(false), 120);
          actionsRef.current.cycleJetModel();
          return;
        }
        if (target.startsWith('mode-')) {
          const idx = Number(target.slice(5));
          if (idx >= 0 && idx < 4) {
            setPressedCheckIdx(idx);
            window.setTimeout(() => setPressedCheckIdx((p) => (p === idx ? null : p)), 120);
            actionsRef.current.modeHandlers[idx]?.();
          }
          return;
        }
        if (target.startsWith('key-')) {
          const idx = Number(target.slice(4));
          if (idx >= 0 && idx < 4) {
            setPressedKeyIdx(idx);
            window.setTimeout(() => setPressedKeyIdx((p) => (p === idx ? null : p)), 120);
            actionsRef.current.bottomKeys[idx]?.action();
          }
        }
      },
      resetFocus() {
        lastRightTargetRef.current = 'mode-0';
        setFocusSync(actionsRef.current.padConnected ? 'mode-0' : null);
      },
    }),
    []
  );

  const keyLefts = ['16.20%', '34.65%', '53.10%', '71.60%'];
  const bulbCenters = ['24.66%', '42.67%', '60.93%', '79.24%'];
  const ledCenters = ['10.37%', '16.88%', '23.46%'];
  const agentFocused = focusedTarget === 'agent';

  return (
    <div
      className="relative flex select-none items-center justify-center"
      style={{
        width: 'min(920px, 94vw, calc((100dvh - 104px) * 1500 / 939))',
        minWidth: '280px',
        aspectRatio: '1500 / 939',
        opacity: assetsLoaded ? 1 : 0,
        transition: 'opacity 140ms ease-out',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Main Cockpit Console Chassis */}
      <img
        src="/assets/cockpit/main-sheet.webp"
        alt="Cockpit Menu Console"
        draggable={false}
        decoding="sync"
        className="pointer-events-none block h-full w-full object-fill drop-shadow-[0_24px_48px_rgba(0,0,0,0.85)]"
      />

      {/* Bottom-Left: Jet Model Selector (AGENT) — z-10 so top emitter dome tucks behind CRT bezel */}
      <div
        className="absolute z-10"
        style={{
          left: '10.6%',
          top: '61.2%',
          width: '40.4%',
          aspectRatio: '1500 / 533',
        }}
      >
        <img
          src="/assets/cockpit/agent-base.webp"
          alt="Jet Model Selector"
          draggable={false}
          decoding="sync"
          className="pointer-events-none block h-full w-full object-fill"
        />

        {/* 3 Status LEDs */}
        {ledCenters.map((leftPct, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full"
            style={{
              left: leftPct,
              top: '55.2%',
              width: '4.4%',
              aspectRatio: '1',
              transform: 'translate(-50%, -50%)',
              background:
                i === 0
                  ? 'radial-gradient(circle at 38% 34%, #c4ffe0 0%, #4dff9a 48%, #0c4d2a 100%)'
                  : 'radial-gradient(circle at 38% 34%, #50e898 0%, #1c884e 55%, #072214 100%)',
              boxShadow:
                i === 0
                  ? '0 0 8px 2px rgba(77,255,154,0.85)'
                  : '0 0 4px 1px rgba(77,255,154,0.45)',
            }}
          />
        ))}

        {/* Jet Model Name CRT Display */}
        <div
          className="pointer-events-none absolute overflow-hidden"
          style={{
            left: '31.35%',
            top: '40.6%',
            width: '41.6%',
            height: '28.5%',
            borderRadius: '3% / 12%',
          }}
        >
          <canvas ref={agentCrtRef} className="block h-full w-full" />
        </div>

        {/* Cycle Jet Model Button (▶) */}
        <button
          type="button"
          aria-label={`Select Jet Model (current: ${currentModel.label})`}
          title={`Jet Model: ${currentModel.label} (click to cycle)`}
          className="absolute flex cursor-pointer items-center justify-center outline-none transition-all duration-100"
          style={{
            left: '80.4%',
            top: '41.6%',
            width: '9.6%',
            height: '28.4%',
            borderRadius: '16%',
            border: agentFocused ? `2px solid ${GREEN}` : '2px solid transparent',
            background: agentPressed
              ? 'radial-gradient(circle at 50% 45%, rgba(77,255,154,0.34), rgba(77,255,154,0.08))'
              : agentFocused
                ? 'radial-gradient(circle at 50% 45%, rgba(77,255,154,0.28), rgba(77,255,154,0.08))'
                : 'transparent',
            boxShadow: agentFocused
              ? '0 0 18px 4px rgba(77,255,154,0.92), inset 0 0 10px rgba(77,255,154,0.45)'
              : undefined,
            transform: agentPressed ? 'translateY(1px) scale(0.96)' : 'translateY(0) scale(1)',
            touchAction: 'manipulation',
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            setAgentPressed(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setAgentPressed(false);
          }}
          onPointerLeave={() => setAgentPressed(false)}
          onPointerCancel={() => setAgentPressed(false)}
          onClick={(e) => {
            e.stopPropagation();
            if (focusedTargetRef.current !== null) setFocusSync('agent');
            cycleJetModel();
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 0,
              height: 0,
              borderStyle: 'solid',
              borderWidth: 'clamp(4px, 0.72vw, 7px) 0 clamp(4px, 0.72vw, 7px) clamp(7px, 1.15vw, 11px)',
              borderColor: 'transparent transparent transparent #221c18',
              marginLeft: '1px',
            }}
          />
        </button>
      </div>

      {/* Top-Left: CRT Monitor playing TABS MAIN animation on loop (z-20) */}
      <div
        className="pointer-events-none absolute z-20"
        style={{
          left: '9.9%',
          top: '7.8%',
          width: '42.4%',
          aspectRatio: '756 / 662',
        }}
      >
        <img
          src="/assets/cockpit/crt.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="sync"
          className="block h-full w-full object-fill drop-shadow-[0_10px_22px_rgba(0,0,0,0.65)]"
        />
        <div
          className="absolute overflow-hidden"
          style={{
            left: '16.14%',
            top: '20.85%',
            width: '61.4%',
            height: '58.2%',
            borderRadius: '12% / 14%',
          }}
        >
          <canvas ref={mainCrtRef} className="block h-full w-full" />
        </div>
      </div>

      {/* Top-Right: 4-Mode Checklist (JETFIRE / STARWARS / EAGLE SHIELD / MULTIPLAYER) */}
      <div
        className="absolute z-20"
        style={{
          left: '53.0%',
          top: '7.5%',
          width: '36.2%',
          aspectRatio: '729 / 756',
        }}
      >
        <img
          src="/assets/cockpit/checklist-block.webp"
          alt="Game Modes"
          draggable={false}
          decoding="sync"
          className="pointer-events-none block h-full w-full object-fill"
        />

        {/* 4 Clipped Green CRT Text Strips */}
        {checklistCrtTops.map((topPct, i) => (
          <div
            key={modeLabels[i]}
            className="pointer-events-none absolute overflow-hidden"
            style={{
              left: '34.4%',
              top: topPct,
              width: '45.8%',
              height: '11.2%',
              borderRadius: '4% / 18%',
            }}
          >
            <canvas
              ref={(el) => {
                modeCrtRefs.current[i] = el;
              }}
              className="block h-full w-full"
            />
          </div>
        ))}

        {/* 4 Clickable Checklist Mode Buttons */}
        {checklistRowTops.map((topPct, i) => {
          const isMpRow = i === 3;
          const activeGlow = isMpRow && multiplayerArmed;
          const isDown = pressedCheckIdx === i;
          const isFocused = focusedTarget === `mode-${i}`;
          return (
            <button
              key={modeLabels[i]}
              type="button"
              aria-label={modeLabels[i]}
              aria-pressed={isMpRow ? multiplayerArmed : undefined}
              className="absolute cursor-pointer outline-none transition-all duration-100"
              style={{
                left: '13.2%',
                top: topPct,
                width: '69%',
                height: '16.6%',
                borderRadius: '8px',
                border: isFocused ? `2px solid ${GREEN}` : '2px solid transparent',
                boxShadow: isFocused
                  ? '0 0 18px 4px rgba(77,255,154,0.9), inset 0 0 12px rgba(77,255,154,0.32)'
                  : undefined,
                touchAction: 'manipulation',
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setPressedCheckIdx(i);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setPressedCheckIdx((prev) => (prev === i ? null : prev));
              }}
              onPointerLeave={() => setPressedCheckIdx((prev) => (prev === i ? null : prev))}
              onPointerCancel={() => setPressedCheckIdx((prev) => (prev === i ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                if (focusedTargetRef.current !== null) setFocusSync(`mode-${i}` as MenuFocusTarget);
                modeHandlers[i]();
              }}
            >
              {/* Subtle tactile lighting on the square beige button cap */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute block transition-all duration-100"
                style={{
                  left: '2.2%',
                  top: '2%',
                  width: '21.8%',
                  height: '95%',
                  borderRadius: '16%',
                  background: activeGlow
                    ? 'radial-gradient(circle at 50% 45%, rgba(77,255,154,0.48), rgba(77,255,154,0.12))'
                    : isFocused
                      ? 'radial-gradient(circle at 50% 45%, rgba(77,255,154,0.44), rgba(77,255,154,0.12))'
                      : isDown
                        ? 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.28), rgba(0,0,0,0.08))'
                        : 'transparent',
                  boxShadow: activeGlow || isFocused ? '0 0 14px rgba(77,255,154,0.75)' : undefined,
                  transform: isDown ? 'scale(0.95)' : 'scale(1)',
                }}
              />
            </button>
          );
        })}
      </div>

      {/* Bottom-Right: LOC / ONL / TUT / SET Mode Keys + Indicator Bulbs */}
      <div
        className="absolute z-20"
        style={{
          left: '50.6%',
          top: '68.6%',
          width: '39.6%',
          aspectRatio: '819 / 301',
        }}
      >
        <img
          src="/assets/cockpit/mode-keys.webp"
          alt="Mode Keys"
          draggable={false}
          decoding="sync"
          className="pointer-events-none block h-full w-full object-fill"
        />

        {/* 4 Indicator Bulbs (LOC & ONL bulbs light up green ONLY when MULTIPLAYER is toggled) */}
        {bulbCenters.map((leftPct, i) => {
          const isLit = multiplayerArmed && (i === 0 || i === 1);
          return (
            <div
              key={i}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full transition-all duration-150"
              style={{
                left: leftPct,
                top: '20.5%',
                width: '6.8%',
                aspectRatio: '1',
                transform: 'translate(-50%, -50%)',
                background: isLit
                  ? 'radial-gradient(circle at 38% 35%, #d6ffea 0%, #4dff9a 48%, #0b512a 100%)'
                  : 'transparent',
                boxShadow: isLit
                  ? '0 0 10px 3px rgba(77,255,154,0.9), inset 0 0 4px rgba(255,255,255,0.65)'
                  : 'none',
              }}
            />
          );
        })}

        {/* 4 Square Tactile Keys (LOC, ONL, TUT, SET) */}
        {bottomKeys.map((k, i) => {
          const isDown = pressedKeyIdx === i;
          const isFocused = focusedTarget === `key-${i}`;
          return (
            <button
              key={k.label}
              type="button"
              aria-label={k.title}
              title={k.title}
              className="absolute flex cursor-pointer items-center justify-center outline-none transition-all duration-100"
              style={{
                left: keyLefts[i],
                top: '35.4%',
                width: '15.6%',
                height: '45.6%',
                borderRadius: '14%',
                border: isFocused ? `2px solid ${GREEN}` : '2px solid transparent',
                fontFamily: MONO,
                fontWeight: 700,
                fontSize: 'clamp(9px, 1.35vw, 14px)',
                letterSpacing: '0.06em',
                color: '#2b2622',
                textShadow: '0 1px 0 rgba(255,255,255,0.45)',
                background: isDown
                  ? 'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.12), transparent)'
                  : isFocused
                    ? 'radial-gradient(circle at 50% 45%, rgba(77,255,154,0.28), rgba(77,255,154,0.08))'
                    : 'transparent',
                boxShadow: isFocused
                  ? '0 0 18px 4px rgba(77,255,154,0.92), inset 0 0 10px rgba(77,255,154,0.45)'
                  : undefined,
                transform: isDown ? 'translateY(1px) scale(0.96)' : 'translateY(0) scale(1)',
                touchAction: 'manipulation',
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setPressedKeyIdx(i);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setPressedKeyIdx((prev) => (prev === i ? null : prev));
              }}
              onPointerLeave={() => setPressedKeyIdx((prev) => (prev === i ? null : prev))}
              onPointerCancel={() => setPressedKeyIdx((prev) => (prev === i ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                onActivity?.();
                if (focusedTargetRef.current !== null) setFocusSync(`key-${i}` as MenuFocusTarget);
                k.action();
              }}
            >
              <span
                className="pointer-events-none block leading-none"
                style={{
                  paddingLeft: '0.06em',
                  transform: 'translate(-3.8%, -5.5%)',
                }}
              >
                {k.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
