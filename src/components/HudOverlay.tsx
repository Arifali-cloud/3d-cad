import { useImperativeHandle, forwardRef, useRef } from 'react';
import { Layers, Grid3x3, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import type { CalloutScreenFrame } from '../scene/TurbineViewport';

export interface HudCalloutController {
  updateCallouts: (frame: CalloutScreenFrame) => void;
}

interface HudOverlayProps {
  isExploded: boolean;
  isWireframe: boolean;
  isDockCollapsed: boolean;
  onToggleExplode: () => void;
  onToggleWireframe: () => void;
  onResetCamera: () => void;
  onToggleDock: () => void;
}

interface CalloutConfig {
  key: 'topology' | 'thermal' | 'stress';
  label: string;
  metric: string;
  accent: 'cyan' | 'amber';
  desktopOffset: { x: number; y: number };
  mobileSlotYRatio: number;
  mobileAlign: 'left' | 'right';
}

const CALLOUTS: CalloutConfig[] = [
  {
    key: 'topology',
    label: 'AI Topology:',
    metric: '-31% Mass',
    accent: 'cyan',
    desktopOffset: { x: -195, y: -74 },
    mobileSlotYRatio: 0.16,
    mobileAlign: 'left',
  },
  {
    key: 'thermal',
    label: 'Thermal Flow:',
    metric: 'Optimal',
    accent: 'cyan',
    desktopOffset: { x: 42, y: -88 },
    mobileSlotYRatio: 0.25,
    mobileAlign: 'right',
  },
  {
    key: 'stress',
    label: 'Stress Load:',
    metric: '+24%',
    accent: 'amber',
    desktopOffset: { x: 38, y: 42 },
    mobileSlotYRatio: 0.72,
    mobileAlign: 'right',
  },
];

export const HudOverlay = forwardRef<HudCalloutController, HudOverlayProps>(
  function HudOverlay(
    {
      isExploded,
      isWireframe,
      isDockCollapsed,
      onToggleExplode,
      onToggleWireframe,
      onResetCamera,
      onToggleDock,
    },
    ref
  ) {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const tagRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const lineRefs = useRef<Record<string, SVGPolylineElement | null>>({});
    const dotRefs = useRef<Record<string, SVGCircleElement | null>>({});
    const ringRefs = useRef<Record<string, SVGCircleElement | null>>({});

    useImperativeHandle(ref, () => ({
      updateCallouts(frame: CalloutScreenFrame) {
        const opacity = Math.max(0, Math.min(1, (frame.explodeProgress - 0.18) / 0.65));
        const isVisible = opacity > 0.01;
        const isCompact = frame.width < 640;

        if (svgRef.current) {
          svgRef.current.style.opacity = isVisible ? String(opacity) : '0';
        }

        const safeTop = isCompact ? 74 : 86;
        const safeBottom = frame.height - (isCompact ? 116 : 122);
        const safePadX = isCompact ? 12 : 24;

        // Compute target positions and apply lightweight vertical anti-collision
        const placed: Array<{ key: string; x: number; y: number; w: number; h: number }> = [];

        for (let i = 0; i < CALLOUTS.length; i++) {
          const cfg = CALLOUTS[i];
          const anchor = frame[cfg.key];
          const tagEl = tagRefs.current[cfg.key];
          const lineEl = lineRefs.current[cfg.key];
          const dotEl = dotRefs.current[cfg.key];
          const ringEl = ringRefs.current[cfg.key];

          if (!tagEl || !lineEl || !dotEl || !ringEl) continue;

          if (!isVisible || !anchor.visible) {
            tagEl.style.opacity = '0';
            lineEl.setAttribute('points', '');
            dotEl.setAttribute('r', '0');
            ringEl.setAttribute('r', '0');
            continue;
          }

          const tagW = tagEl.offsetWidth || (isCompact ? 168 : 196);
          const tagH = tagEl.offsetHeight || 34;

          let tx: number;
          let ty: number;

          if (isCompact) {
            // Mobile-first clean lateral pinning connected via crisp leader lines to 3D parts
            tx = cfg.mobileAlign === 'left' ? safePadX : frame.width - tagW - safePadX;
            const idealY =
              cfg.key === 'stress'
                ? Math.max(anchor.y + 28, frame.height * cfg.mobileSlotYRatio)
                : Math.min(anchor.y - 48, frame.height * cfg.mobileSlotYRatio);
            ty = Math.max(safeTop, Math.min(safeBottom - tagH, idealY));
          } else {
            tx = anchor.x + cfg.desktopOffset.x;
            ty = anchor.y + cfg.desktopOffset.y;
            tx = Math.max(safePadX, Math.min(frame.width - tagW - safePadX, tx));
            ty = Math.max(safeTop, Math.min(safeBottom - tagH, ty));
          }

          // Prevent callout tag overlaps
          for (let j = 0; j < placed.length; j++) {
            const prev = placed[j];
            const overlapX = tx < prev.x + prev.w + 10 && tx + tagW + 10 > prev.x;
            const overlapY = Math.abs(ty - prev.y) < tagH + 10;
            if (overlapX && overlapY) {
              ty = Math.min(safeBottom - tagH, prev.y + tagH + 12);
            }
          }

          placed.push({ key: cfg.key, x: tx, y: ty, w: tagW, h: tagH });

          // Slide gently along with explosion progress
          const settleY = (1 - opacity) * 8;
          tagEl.style.opacity = String(opacity);
          tagEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty + settleY)}px, 0)`;

          // Connect leader line cleanly from 3D anchor dot to closest edge of the callout tag
          const tagCenterX = tx + tagW * 0.5;
          const tagCenterY = ty + tagH * 0.5;
          const connectX = anchor.x < tagCenterX ? tx : tx + tagW;
          const connectY = tagCenterY;
          const elbowX = anchor.x < tagCenterX ? tx - 14 : tx + tagW + 14;

          lineEl.setAttribute(
            'points',
            `${anchor.x.toFixed(1)},${anchor.y.toFixed(1)} ${elbowX.toFixed(1)},${connectY.toFixed(1)} ${connectX.toFixed(1)},${connectY.toFixed(1)}`
          );
          dotEl.setAttribute('cx', anchor.x.toFixed(1));
          dotEl.setAttribute('cy', anchor.y.toFixed(1));
          dotEl.setAttribute('r', '3.2');

          ringEl.setAttribute('cx', anchor.x.toFixed(1));
          ringEl.setAttribute('cy', anchor.y.toFixed(1));
          ringEl.setAttribute('r', '7.5');
        }
      },
    }));

    return (
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {/* Top-left subtle brand header with tiny "Interactive 3D CAD" badge */}
        <header className="pointer-events-auto fixed top-4 left-4 sm:top-6 sm:left-6 z-20">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-sm sm:text-base font-semibold tracking-[0.01em] text-slate-100 whitespace-nowrap">
              NextGen Engineering and AI
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-medium tracking-wide text-sky-300 bg-sky-400/10 border border-sky-400/25 whitespace-nowrap shrink-0">
              Interactive 3D CAD
            </span>
          </div>
        </header>

        {/* Fullscreen SVG layer for razor-sharp 3D-to-HUD engineering leader lines */}
        <svg
          ref={svgRef}
          className="pointer-events-none fixed inset-0 w-full h-full"
          style={{ opacity: 0 }}
          aria-hidden="true"
        >
          {CALLOUTS.map((cfg) => {
            const stroke = cfg.accent === 'amber' ? '#F59E0B' : '#38BDF8';
            return (
              <g key={cfg.key}>
                <polyline
                  ref={(el) => {
                    lineRefs.current[cfg.key] = el;
                  }}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="1.25"
                  strokeOpacity="0.72"
                  strokeLinejoin="round"
                />
                <circle
                  ref={(el) => {
                    ringRefs.current[cfg.key] = el;
                  }}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="1"
                  strokeOpacity="0.45"
                  r="0"
                />
                <circle
                  ref={(el) => {
                    dotRefs.current[cfg.key] = el;
                  }}
                  fill={stroke}
                  r="0"
                />
              </g>
            );
          })}
        </svg>

        {/* 3 Crisp Floating HUD Callout Tags revealed smoothly in Explode View */}
        <div className="pointer-events-none fixed inset-0" aria-live="polite">
          {CALLOUTS.map((cfg) => (
            <div
              key={cfg.key}
              ref={(el) => {
                tagRefs.current[cfg.key] = el;
              }}
              style={{ opacity: 0, transform: 'translate3d(-999px, -999px, 0)' }}
              className={`fixed top-0 left-0 will-change-transform rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-1.5 flex items-center gap-1.5 whitespace-nowrap ${
                cfg.accent === 'amber' ? 'cad-callout-amber' : 'cad-callout-surface'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-medium text-slate-300">
                {cfg.label}
              </span>
              <span
                className={`text-[11px] sm:text-xs font-mono font-semibold tabular-nums ${
                  cfg.accent === 'amber' ? 'text-amber-400' : 'text-sky-300'
                }`}
              >
                {cfg.metric}
              </span>
            </div>
          ))}
        </div>

        {/* Bottom Floating Glass Control Bar (collapsible for full-screen Zen inspection) */}
        <div
          className="fixed bottom-4 sm:bottom-6 left-1/2 z-20 flex flex-col items-center transition-transform duration-200 ease-out"
          style={{
            transform: isDockCollapsed
              ? 'translate3d(-50%, calc(100% - 26px), 0)'
              : 'translate3d(-50%, 0, 0)',
            maxWidth: 'calc(100vw - 24px)',
          }}
        >
          {/* Minimal collapse/expand toggle handle */}
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={!isDockCollapsed}
            aria-label={isDockCollapsed ? 'Show engineering controls' : 'Hide engineering controls'}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-200 cad-glass-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
          >
            {isDockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Controls</span>
              </>
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {/* Floating Glass Control Bar with 3 Interactive Engineering Buttons */}
          <nav
            aria-label="3D CAD Assembly Controls"
            className="pointer-events-auto cad-glass-surface rounded-2xl p-1.5 flex items-center gap-1 sm:gap-1.5"
          >
            <button
              type="button"
              onClick={onToggleExplode}
              aria-pressed={isExploded}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-[13px] font-medium inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                isExploded
                  ? 'bg-sky-400/20 text-sky-200 border border-sky-400/45 shadow-[inset_0_1px_0_rgba(125,211,252,0.2)]'
                  : 'text-slate-200 hover:text-white hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              <Layers
                className={`w-4 h-4 shrink-0 ${isExploded ? 'text-sky-300' : 'text-slate-400'}`}
                aria-hidden="true"
              />
              <span>Explode View</span>
            </button>

            <button
              type="button"
              onClick={onToggleWireframe}
              aria-pressed={isWireframe}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-[13px] font-medium inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                isWireframe
                  ? 'bg-sky-400/20 text-sky-200 border border-sky-400/45 shadow-[inset_0_1px_0_rgba(125,211,252,0.2)]'
                  : 'text-slate-200 hover:text-white hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              <Grid3x3
                className={`w-4 h-4 shrink-0 ${isWireframe ? 'text-sky-300' : 'text-slate-400'}`}
                aria-hidden="true"
              />
              <span>CAD Wireframe</span>
            </button>

            <span className="w-px h-6 bg-slate-700/60 mx-0.5 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={onResetCamera}
              className="min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-[13px] font-medium text-slate-200 hover:text-amber-200 hover:bg-amber-500/10 border border-transparent hover:border-amber-400/30 inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
            >
              <RotateCcw className="w-4 h-4 shrink-0 text-amber-400/90" aria-hidden="true" />
              <span>Reset Camera</span>
            </button>
          </nav>
        </div>
      </div>
    );
  }
);
