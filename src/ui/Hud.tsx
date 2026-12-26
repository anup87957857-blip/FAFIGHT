import type { RefObject } from "react";
import type { HudRefs } from "../game/World";

interface HudProps {
  hud: RefObject<HudRefs>;
  runId: number;
  playerColor: string;
  rivalColors: string[];
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  showHint: boolean;
}

export function Hud({ hud, runId, playerColor, rivalColors, muted, onToggleMute, onPause, showHint }: HudProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 font-game">
      {/* top row */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* rank */}
        <div className="flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-navy shadow-md backdrop-blur">
          <span className="text-base">🏁</span>
          <span ref={(el) => void (hud.current.rank = el)} className="text-lg font-bold leading-none">
            1st
          </span>
        </div>

        {/* right cluster */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-navy shadow-md backdrop-blur">
            <span className="text-base">🪙</span>
            <span ref={(el) => void (hud.current.gems = el)} className="text-lg font-bold leading-none tabular-nums">
              0
            </span>
          </div>
          <div className="pointer-events-auto flex gap-2">
            <button
              onClick={onToggleMute}
              className="btn-3d flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-navy"
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <button
              onClick={onPause}
              className="btn-3d flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-navy"
              aria-label="Pause"
            >
              ⏸
            </button>
          </div>
        </div>
      </div>

      {/* big score */}
      <div className="absolute inset-x-0 top-[max(0.9rem,env(safe-area-inset-top))] flex justify-center">
        <div ref={(el) => void (hud.current.score = el)} className="outline-text text-[clamp(46px,10vw,78px)] font-bold tabular-nums">
          0
        </div>
      </div>

      {/* race position bar */}
      <div className="absolute left-3 top-1/2 -translate-y-1/2">
        <div className="relative h-[140px] w-2 rounded-full bg-navy/35">
          <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/40" />
          {rivalColors.map((c, i) => (
            <div
              key={i}
              ref={(el) => void (hud.current.dots[i] = el)}
              className="absolute left-1/2 top-1/2 h-3.5 w-3.5 rounded-full border-2 border-white shadow"
              style={{ background: c, transform: "translate(-50%, -50%)" }}
            />
          ))}
          <div
            className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-lg"
            style={{ background: playerColor }}
          />
        </div>
      </div>

      {/* milestone toast */}
      <div className="absolute inset-x-0 top-[30%] flex justify-center">
        <div
          ref={(el) => void (hud.current.toast = el)}
          className="outline-text-thin text-[clamp(28px,7vw,44px)] font-bold"
          style={{ opacity: 0 }}
        />
      </div>

      {/* boost indicator */}
      <div className="absolute inset-x-0 bottom-[22%] flex justify-center">
        <div
          ref={(el) => void (hud.current.boost = el)}
          className="rounded-full bg-gradient-to-r from-amber-300 to-orange-500 px-4 py-1.5 text-sm font-bold uppercase tracking-[0.25em] text-white shadow-lg transition-[opacity,transform] duration-150"
          style={{ opacity: 0 }}
        >
          🔥 Boost
        </div>
      </div>

      {/* bottom row */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        {showHint && (
          <div key={runId} className="hint-fade rounded-full bg-navy/70 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
            👈 Drag to move 👉 &nbsp;•&nbsp; Tap to jump ⤴
          </div>
        )}
        <div className="self-start rounded-full bg-white/80 px-3 py-1 text-sm font-bold text-navy shadow">
          <span ref={(el) => void (hud.current.dist = el)}>0 m</span>
        </div>
      </div>
    </div>
  );
}
