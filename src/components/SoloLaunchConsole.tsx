import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface SoloLaunchConsoleHandle {
  handleControllerAPress: () => void;
  handleControllerARelease: () => void;
  handleControllerXPress: () => void;
  handleControllerBPress: () => void;
  handleKeyLaunchDown: () => void;
  handleKeyLaunchUp: () => void;
  handleKeyCloseGuard: () => void;
}

interface SoloLaunchConsoleProps {
  onLaunch: () => void;
  onActivity?: () => void;
}

const GREEN = '#4dff9a';
const AMBER = '#ffb52e';
const RED = '#ff4d3d';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

const STORY_MESSAGE =
  '⚠ After the Decepticon JETFIRE, kills SKYWARP, he escapes the PLANET CYBERTRON, to an unknown planet called “EARTH”. On arrival, he intercepts and scans a secret US =✪= Military test-plane midflight 🛦, being operated by the TOPGUN captain 🛦 MAVERICK 🛦. JETFIRE is immediately detected by US =✪= MILITARY Radar when transforming into the Top Secret SR-71 BlackBird Jet. US Army ✪ F-22 Raptors are immediately scrambled to intercept. Unbeknownst to them, STARSCREAM is tracking JETFIRE\'s energon signature ⚠';

const HOLD_SEC = 2.4;
const LAMP_X = [183, 260, 341, 420, 500, 580, 659, 738, 820, 899];

const COCKPIT_ASSETS = [
  '/assets/cockpit/main-sheet.webp',
  '/assets/cockpit/crt.webp',
  '/assets/cockpit/agent-base.webp',
  '/assets/cockpit/checklist-block.webp',
  '/assets/cockpit/mode-keys.webp',
  '/assets/cockpit/lock-lock.webp',
  '/assets/cockpit/lock-release.webp',
  '/assets/cockpit/lamps.webp',
  '/assets/cockpit/launch-shut.webp',
  '/assets/cockpit/launch-open.webp',
  '/assets/cockpit/launch-cap.jpg',
  '/assets/aistudio/HOLD_be136e7a.png',
] as const;

const preloadedImages: HTMLImageElement[] = [];
let preloadPromise: Promise<void> | null = null;
let assetsReady = false;

export function preloadCockpitAssets(): Promise<void> {
  if (assetsReady) return Promise.resolve();
  if (preloadPromise) return preloadPromise;
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    assetsReady = true;
    return Promise.resolve();
  }
  preloadPromise = Promise.all(
    COCKPIT_ASSETS.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'sync';
          preloadedImages.push(img);
          const finish = () => {
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {}).finally(resolve);
            } else {
              resolve();
            }
          };
          img.onload = finish;
          img.onerror = () => resolve();
          img.src = src;
          if (img.complete) finish();
        })
    )
  ).then(() => {
    assetsReady = true;
  });
  return preloadPromise;
}

// Start fetching & decoding immediately on initial bundle evaluation
if (typeof window !== 'undefined') {
  void preloadCockpitAssets();
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.toUpperCase().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxW) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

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
  f: number,
  col: string,
  pattern: CanvasPattern | null
) {
  ctx.shadowBlur = 0;
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
  }
  ctx.fillStyle = `${col}1c`;
  ctx.fillRect(0, ((f * 9) % (h + 40)) - 40, w, 26);
}

export const SoloLaunchConsole = React.forwardRef<SoloLaunchConsoleHandle, SoloLaunchConsoleProps>(
  function SoloLaunchConsole({ onLaunch, onActivity }, ref) {
    const [ready, setReady] = useState(assetsReady);
    const [sw1, setSw1] = useState(false);
    const [sw2, setSw2] = useState(false);
    const [guardOpen, setGuardOpen] = useState(false);
    const [holdingFire, setHoldingFire] = useState(false);
    const [launched, setLaunched] = useState(false);
    const [flashSw1, setFlashSw1] = useState(false);
    const [flashSw2, setFlashSw2] = useState(false);

    const storyCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const lampRefs = useRef<(HTMLSpanElement | null)[]>([]);

    const sw1Ref = useRef(false);
    sw1Ref.current = sw1;
    const sw2Ref = useRef(false);
    sw2Ref.current = sw2;
    const guardOpenRef = useRef(false);
    guardOpenRef.current = guardOpen;
    const holdingFireRef = useRef(false);
    holdingFireRef.current = holdingFire;
    const launchedRef = useRef(false);
    launchedRef.current = launched;
    const holdProgressRef = useRef(0);

    const flashTimerRef = useRef<number | null>(null);
    const clockStartRef = useRef(performance.now());
    const onLaunchRef = useRef(onLaunch);
    onLaunchRef.current = onLaunch;
    const onActivityRef = useRef(onActivity);
    onActivityRef.current = onActivity;

    const nowSec = () => (performance.now() - clockStartRef.current) / 1000;

    useEffect(() => {
      if (ready) return;
      let cancelled = false;
      const timer = window.setTimeout(() => {
        if (!cancelled) setReady(true);
      }, 2500);
      preloadCockpitAssets().then(() => {
        window.clearTimeout(timer);
        if (!cancelled) setReady(true);
      });
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }, [ready]);

    const triggerValidationFlash = () => {
      setFlashSw1(!sw1Ref.current);
      setFlashSw2(!sw2Ref.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        flashTimerRef.current = null;
        setFlashSw1(false);
        setFlashSw2(false);
      }, 1150);
    };

    const isArmedReady = () => sw1Ref.current && sw2Ref.current;

    const tryToggleGuard = (targetOpen: boolean) => {
      onActivityRef.current?.();
      if (launchedRef.current) return;
      if (targetOpen && !isArmedReady()) {
        setGuardOpen(false);
        setHoldingFire(false);
        triggerValidationFlash();
        return;
      }
      setGuardOpen(targetOpen);
      if (!targetOpen) {
        setHoldingFire(false);
        holdProgressRef.current = 0;
      }
    };

    const tryStartHold = () => {
      onActivityRef.current?.();
      if (launchedRef.current) return;
      if (!isArmedReady()) {
        setGuardOpen(false);
        setHoldingFire(false);
        triggerValidationFlash();
        return;
      }
      if (!guardOpenRef.current) return;
      setHoldingFire(true);
    };

    const releaseHold = () => {
      setHoldingFire(false);
    };

    const toggleSwitch = (which: 1 | 2) => {
      onActivityRef.current?.();
      if (launchedRef.current) return;
      if (which === 1) {
        setSw1((prev) => {
          const next = !prev;
          if (!next && guardOpenRef.current) {
            setGuardOpen(false);
            setHoldingFire(false);
            holdProgressRef.current = 0;
          }
          return next;
        });
      } else {
        setSw2((prev) => {
          const next = !prev;
          if (!next && guardOpenRef.current) {
            setGuardOpen(false);
            setHoldingFire(false);
            holdProgressRef.current = 0;
          }
          return next;
        });
      }
    };

    useImperativeHandle(ref, () => ({
      handleControllerAPress() {
        if (launchedRef.current) return;
        if (!guardOpenRef.current) {
          tryToggleGuard(true);
        } else {
          tryStartHold();
        }
      },
      handleControllerARelease() {
        releaseHold();
      },
      handleControllerXPress() {
        toggleSwitch(1);
      },
      handleControllerBPress() {
        toggleSwitch(2);
      },
      handleKeyLaunchDown() {
        if (launchedRef.current) return;
        if (!guardOpenRef.current) {
          tryToggleGuard(true);
        } else {
          tryStartHold();
        }
      },
      handleKeyLaunchUp() {
        releaseHold();
      },
      handleKeyCloseGuard() {
        if (guardOpenRef.current && !launchedRef.current) {
          tryToggleGuard(false);
        }
      },
    }));

    // Clear individual red flash when user flips that switch to RELEASE
    useEffect(() => {
      if (sw1 && flashSw1) setFlashSw1(false);
    }, [sw1, flashSw1]);

    useEffect(() => {
      if (sw2 && flashSw2) setFlashSw2(false);
    }, [sw2, flashSw2]);

    useEffect(() => {
      return () => {
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = null;
        }
      };
    }, []);

    // Animation loop for scrolling CRT + Launch charge lamps
    useEffect(() => {
      const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
      let rafId = 0;
      let lastTime = nowSec();
      let lastFrameTick = -1;
      let cachedStoryLines: string[] | null = null;
      let cachedPattern: CanvasPattern | null = null;
      const prevLampOn = new Uint8Array(LAMP_X.length);
      const prevLampCol = new Array<string>(LAMP_X.length).fill('');

      const ensureCanvas = (c: HTMLCanvasElement | null, w: number, h: number) => {
        if (!c) return null;
        const tw = Math.round(w * dpr);
        const th = Math.round(h * dpr);
        if (c.width !== tw || c.height !== th) {
          c.width = tw;
          c.height = th;
        }
        const ctx = c.getContext('2d');
        if (!ctx) return null;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return ctx;
      };

      const frame = () => {
        const t = nowSec();
        const dt = Math.min(0.05, Math.max(0, t - lastTime));
        lastTime = t;

        if (!launchedRef.current) {
          if (guardOpenRef.current && holdingFireRef.current) {
            holdProgressRef.current = clamp(holdProgressRef.current + dt / HOLD_SEC);
            if (holdProgressRef.current >= 1) {
              launchedRef.current = true;
              setLaunched(true);
              setHoldingFire(false);
              window.setTimeout(() => {
                onLaunchRef.current();
              }, 200);
            }
          } else {
            holdProgressRef.current = clamp(holdProgressRef.current - dt * 2.5);
          }
        }

        const f = Math.floor(t * 12);
        if (f === lastFrameTick) {
          rafId = window.requestAnimationFrame(frame);
          return;
        }
        lastFrameTick = f;

        // 1) Scrolling CRT Mission Briefing
        {
          const W = 220;
          const H = 192;
          const g = ensureCanvas(storyCanvasRef.current, W, H);
          if (g) {
            g.clearRect(0, 0, W, H);
            g.fillStyle = `${GREEN}14`;
            g.fillRect(0, 0, W, H);

            g.save();
            g.shadowColor = GREEN;
            g.shadowBlur = 4.5;
            g.fillStyle = GREEN;
            g.font = `700 11px ${MONO}`;
            g.textBaseline = 'top';
            g.textAlign = 'left';

            if (!cachedStoryLines) {
              cachedStoryLines = wrapLines(g, STORY_MESSAGE, W - 22);
            }

            const lineH = 15.5;
            const padTop = 10;
            const totalBlockH = cachedStoryLines.length * lineH + H * 0.55;
            const speed = 15;
            const offset = (t * speed) % totalBlockH;

            for (let pass = 0; pass < 2; pass++) {
              const baseY = padTop - offset + pass * totalBlockH;
              for (let i = 0; i < cachedStoryLines.length; i++) {
                const y = baseY + i * lineH;
                if (y > -lineH && y < H + 4) {
                  g.fillText(cachedStoryLines[i], 11, Math.round(y));
                }
              }
            }
            g.restore();
            if (!cachedPattern) cachedPattern = getScanlinePattern(g);
            drawCrtOverlay(g, W, H, f, GREEN, cachedPattern);
          }
        }

        // 2) Stepper Lamps light-up indicator
        {
          const gone = launchedRef.current;
          const p = gone ? 1 : holdProgressRef.current;
          const n = gone ? 10 : Math.round(p * 10);
          for (let i = 0; i < LAMP_X.length; i++) {
            const el = lampRefs.current[i];
            if (!el) continue;
            const col = gone ? GREEN : i < 6 ? AMBER : RED;
            const isOn = i < n && !(gone && f % 2 === 0) && !(!gone && i === n - 1 && f % 2 === 0);
            const onBit = isOn ? 1 : 0;
            if (prevLampCol[i] !== col) {
              prevLampCol[i] = col;
              el.style.backgroundColor = col;
              el.style.boxShadow = `0 0 9px 2px ${col}`;
            }
            if (prevLampOn[i] !== onBit) {
              prevLampOn[i] = onBit;
              el.style.opacity = isOn ? '1' : '0';
            }
          }
        }

        rafId = window.requestAnimationFrame(frame);
      };

      rafId = window.requestAnimationFrame(frame);
      return () => window.cancelAnimationFrame(rafId);
    }, []);

    return (
      <div
        className={`relative select-none transition-opacity duration-150 ${ready ? 'opacity-100' : 'opacity-0'}`}
        style={{
          width: 'min(920px, 94vw, calc((100dvh - 104px) * 1500 / 939))',
          minWidth: '280px',
          aspectRatio: '1500 / 939',
        }}
      >
        <style>{`
          @keyframes cockpit-req-flash {
            0%, 100% {
              box-shadow: 0 0 0 3px #ff3b30, 0 0 22px 5px rgba(255, 59, 48, 0.95);
            }
            50% {
              box-shadow: 0 0 0 2px rgba(255, 59, 48, 0.35), 0 0 8px 2px rgba(255, 59, 48, 0.35);
            }
          }
          .cockpit-flash-red {
            animation: cockpit-req-flash 0.28s ease-in-out infinite;
            border-radius: 16%;
          }
        `}</style>

        {/* Outer Backing Console Frame (MONITOR SELECT / PNL-09 / 映像) */}
        <img
          src="/assets/cockpit/main-sheet.webp"
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="sync"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          style={{ filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.65))' }}
        />

        {/* LEFT: Scrolling CRT Monitor */}
        <div
          className="absolute z-10"
          style={{
            left: '4.8%',
            top: '11.5%',
            width: '50.8%',
            aspectRatio: '756 / 662',
            filter: 'drop-shadow(0 5px 0 rgba(4, 6, 14, 0.55))',
          }}
        >
          <img
            src="/assets/cockpit/crt.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <canvas
            ref={storyCanvasRef}
            aria-label="Mission briefing"
            className="pointer-events-none absolute mix-blend-screen"
            style={{
              left: '16.14%',
              top: '20.85%',
              width: '61.4%',
              height: '58.2%',
              borderRadius: '12% / 14%',
            }}
          />
        </div>

        {/* RIGHT TOP-LEFT: Flipswitch 1 */}
        <button
          type="button"
          role="switch"
          aria-checked={sw1}
          aria-label="Safety switch 1"
          onClick={() => toggleSwitch(1)}
          className={`absolute z-20 cursor-pointer touch-manipulation border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-white ${
            flashSw1 ? 'cockpit-flash-red' : ''
          }`}
          style={{
            left: '54.3%',
            top: '13.7%',
            width: '17.2%',
            aspectRatio: '760 / 750',
            filter: 'drop-shadow(0 5px 0 rgba(4, 6, 14, 0.55))',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          <img
            src="/assets/cockpit/lock-lock.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full ${sw1 ? 'invisible' : 'visible'}`}
          />
          <img
            src="/assets/cockpit/lock-release.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full ${sw1 ? 'visible' : 'invisible'}`}
          />
        </button>

        {/* RIGHT TOP-RIGHT: Flipswitch 2 */}
        <button
          type="button"
          role="switch"
          aria-checked={sw2}
          aria-label="Safety switch 2"
          onClick={() => toggleSwitch(2)}
          className={`absolute z-20 cursor-pointer touch-manipulation border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-white ${
            flashSw2 ? 'cockpit-flash-red' : ''
          }`}
          style={{
            left: '73.4%',
            top: '13.7%',
            width: '17.2%',
            aspectRatio: '760 / 750',
            filter: 'drop-shadow(0 5px 0 rgba(4, 6, 14, 0.55))',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          <img
            src="/assets/cockpit/lock-lock.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full ${sw2 ? 'invisible' : 'visible'}`}
          />
          <img
            src="/assets/cockpit/lock-release.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute inset-0 h-full w-full ${sw2 ? 'visible' : 'invisible'}`}
          />
        </button>

        {/* RIGHT BOTTOM RAIL: Light-Up Lamps Strip (Topmost Layer) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-40"
          style={{
            left: '48.0%',
            top: '77.4%',
            width: '46.0%',
            aspectRatio: '1066 / 183',
            filter: 'drop-shadow(0 4px 0 rgba(4, 6, 14, 0.55))',
          }}
        >
          <img
            src="/assets/cockpit/lamps.webp"
            alt=""
            loading="eager"
            decoding="sync"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          {LAMP_X.map((lx, idx) => (
            <span
              key={lx}
              ref={(el) => {
                lampRefs.current[idx] = el;
              }}
              className="pointer-events-none absolute opacity-0"
              style={{
                left: `${(lx / 1066) * 100}%`,
                top: '33.5%',
                width: '5.15%',
                height: '39%',
                borderRadius: '14%',
                transform: 'translateX(-50%)',
              }}
            >
              <span
                className="pointer-events-none absolute bg-white"
                style={{
                  left: '14%',
                  top: '10%',
                  width: '30%',
                  height: '22%',
                  borderRadius: '30%',
                }}
              />
            </span>
          ))}
        </div>

        {/* RIGHT BOTTOM: Guarded Launch Button */}
        <div
          className="pointer-events-none absolute z-30"
          style={{
            left: '58.65%',
            top: '27.0%',
            width: '27.6%',
            aspectRatio: '853 / 1076',
          }}
        >
          <img
            src="/assets/cockpit/launch-open.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute bottom-0 left-0 w-full ${guardOpen ? 'visible' : 'invisible'}`}
            style={{
              aspectRatio: '853 / 1076',
              filter: 'drop-shadow(0 5px 0 rgba(4, 6, 14, 0.55))',
            }}
          />
          <img
            src="/assets/cockpit/launch-shut.webp"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`pointer-events-none absolute bottom-0 left-0 w-full ${guardOpen ? 'invisible' : 'visible'}`}
            style={{
              aspectRatio: '853 / 780',
              filter: 'drop-shadow(0 5px 0 rgba(4, 6, 14, 0.55))',
            }}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute rounded-full transition-transform duration-75 ${guardOpen ? 'visible' : 'invisible'}`}
            style={{
              left: '32.2%',
              top: '45.35%',
              width: '34.2%',
              aspectRatio: '1',
              transform: holdingFire ? 'scale(0.94)' : 'scale(1)',
              filter: holdingFire ? 'brightness(0.86)' : 'none',
            }}
          >
            <img
              src="/assets/cockpit/launch-cap.jpg"
              alt=""
              loading="eager"
              decoding="sync"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full rounded-full"
            />
            <img
              src="/assets/aistudio/HOLD_be136e7a.png"
              alt=""
              loading="eager"
              decoding="sync"
              draggable={false}
              className="pointer-events-none absolute"
              style={{
                left: '50.5%',
                top: '52%',
                width: '54%',
                height: 'auto',
                transform: 'translate(-50%, -50%)',
              }}
            />
          </div>

          {/* Hold-to-Launch Dome Trigger */}
          <button
            type="button"
            aria-label="Hold to launch"
            className="pointer-events-auto absolute cursor-pointer touch-none rounded-full border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{
              left: '20%',
              top: '36%',
              width: '60%',
              height: '47%',
              visibility: guardOpen ? 'visible' : 'hidden',
              WebkitTapHighlightColor: 'transparent',
            }}
            onPointerDown={(e) => {
              if (e.button) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* ignore capture errors */
              }
              tryStartHold();
            }}
            onPointerUp={releaseHold}
            onPointerCancel={releaseHold}
            onBlur={releaseHold}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                e.stopPropagation();
                tryStartHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                releaseHold();
              }
            }}
          />

          {/* Guard Cover / Latch Button */}
          <button
            type="button"
            role="switch"
            aria-checked={guardOpen}
            aria-label="Safety guard"
            aria-disabled={!sw1 || !sw2}
            className="pointer-events-auto absolute cursor-pointer touch-manipulation rounded-[12%] border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{
              left: guardOpen ? '22%' : '8%',
              top: guardOpen ? '6%' : '26%',
              width: guardOpen ? '56%' : '84%',
              height: guardOpen ? '24%' : '68%',
              WebkitTapHighlightColor: 'transparent',
            }}
            onClick={() => tryToggleGuard(!guardOpen)}
          />
        </div>
      </div>
    );
  }
);
