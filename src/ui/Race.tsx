import { useEffect, useRef, useState, type RefObject } from "react";
import type { BoardEntry, HudRefs } from "../game/World";
import { fileToSquareDataUrl, type Party } from "../game/parties";
import { sfx } from "../game/sound";

/* ---------------- Avatar (photo with graceful fallback) ---------------- */
export function Avatar({ photo, color, symbol, name, size = 44, ring = true }: { photo: string; color: string; symbol: string; name: string; size?: number; ring?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  const showImg = photo && !failed;
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full bg-white"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 3px #fff, 0 0 0 5px ${color}` : undefined }}
      title={name}
    >
      {showImg ? (
        <img src={photo} alt={name} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover object-top" draggable={false} />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-white" style={{ background: color, fontSize: size * 0.5 }}>
          {symbol || name.slice(0, 2).toUpperCase()}
        </div>
      )}
    </div>
  );
}

/* ---------------- Live leaderboard ---------------- */
const ROW_H = 44;

function sortBoard(board: BoardEntry[]) {
  return [...board].sort((a, b) => b.coins - a.coins || a.z - b.z);
}

export function Leaderboard({ board }: { board: BoardEntry[] }) {
  const sorted = sortBoard(board);
  const total = sorted.reduce((a, b) => a + b.coins, 0);
  return (
    <div className="pointer-events-none w-[min(55vw,205px)] rounded-2xl border border-cyan-300/30 bg-slate-950/80 p-1.5 shadow-xl shadow-black/35 backdrop-blur-md">
      <div className="flex items-center justify-between px-1.5 pb-0.5 pt-0.5">
        <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-cyan-100/85">Leaderboard</span>
        <span className="text-[9px] font-bold text-amber-300/90">🪙 {total}</span>
      </div>
      <div className="relative" style={{ height: ROW_H * board.length }}>
        {board.map((e) => {
          const idx = sorted.findIndex((x) => x.id === e.id);
          const leader = idx === 0 && e.coins > 0;
          const max = Math.max(1, sorted[0]?.coins ?? 1);
          return (
            <div
              key={e.id}
              className="absolute inset-x-0 top-0 flex items-center gap-2 rounded-2xl px-2 transition-transform duration-500 ease-[cubic-bezier(.2,1.2,.3,1)]"
              style={{ height: ROW_H - 4, transform: `translateY(${idx * ROW_H}px)`, background: leader ? `${e.color}22` : "transparent" }}
            >
              <div
                className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                style={{ background: idx === 0 ? "#f5b301" : idx === 1 ? "#9aa5b1" : idx === 2 ? "#c9803a" : "#2b2d5c" }}
              >
                {idx + 1}
              </div>
              <Avatar photo={e.photo} color={e.color} symbol={e.symbol} name={e.leader || e.name} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 truncate text-[12px] font-bold leading-tight text-white">
                  {e.name}
                  {leader && <span className="text-[11px]">👑</span>}
                </div>
                <div className="truncate text-[9px] font-semibold leading-tight text-slate-300">{e.leader}</div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-navy/10">
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(e.coins / max) * 100}%`, background: e.color }} />
                </div>
              </div>
              <div key={e.coins} className="coin-pop flex items-center gap-0.5 text-sm font-bold tabular-nums text-white">
                <span className="text-[11px]">🪙</span>
                {e.coins}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Race HUD ---------------- */
interface RaceHudProps {
  board: BoardEntry[];
  hud: RefObject<HudRefs>;
  muted: boolean;
  /** false = hide all buttons for a clean recording */
  chrome: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onCustomize: () => void;
  onMenu: () => void;
}

export function RaceHud({
  board,
  hud,
  muted,
  chrome,
  onToggleMute,
  onPause,
  onRestart,
  onCustomize,
  onMenu,
}: RaceHudProps) {
  // The on-screen transport buttons are intentionally omitted for a clean Shorts broadcast.
  void muted; void onToggleMute; void onPause; void onRestart; void onCustomize; void onMenu;
  const [showBoard, setShowBoard] = useState(true);
  const [toast, setToast] = useState<{ text: string; color: string; key: number } | null>(null);
  const prevLeader = useRef<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  // H toggles the leaderboard (handy while recording)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyH") setShowBoard((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const sorted = sortBoard(board);
    const top = sorted[0];
    if (!top || top.coins === 0) return;
    const second = sorted[1];
    if (second && second.coins === top.coins) return; // tie – wait
    if (prevLeader.current && prevLeader.current !== top.id) {
      setToast({ text: `${top.name} takes the lead!`, color: top.color, key: Date.now() });
      sfx.lead();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 2200);
    }
    prevLeader.current = top.id;
  }, [board]);


  return (
    <div className="pointer-events-none absolute inset-0 z-20 font-game">
      {/* Broadcast header: LIVE stays visible on the left; four full-width rows stack on the right */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2 pt-[max(0.45rem,env(safe-area-inset-top))]">
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <span className="flex items-center gap-1 rounded-full bg-red-500/95 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-white shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> LIVE
          </span>
          <span className="rounded-full border border-cyan-300/30 bg-slate-950/65 px-2 py-1 text-[9px] font-extrabold tracking-wide text-white shadow-lg backdrop-blur">🏆 FAMEFIGHT ARENA</span>
          {chrome && (
            <button onClick={() => setShowBoard((v) => !v)} className="pointer-events-auto rounded-full bg-white/85 px-2 py-1 text-[10px] font-bold text-navy" aria-label={showBoard ? "Hide leaderboard" : "Show leaderboard"}>
              {showBoard ? "Hide ▾" : "🏆 Show ▴"}
            </button>
          )}
        </div>
        <div className="flex max-w-[50%] flex-col items-end gap-1">
          {showBoard && <Leaderboard board={board} />}
          {chrome && (
            
          )}
        </div>
      </div>

      {/* Compact simulated fan reactions: clearly decorative, not real viewer messages. */}
      <div className="pointer-events-none absolute left-2 top-[34%] z-[1] w-[34%] max-w-[138px] space-y-1.5 opacity-90">
        <div className="w-fit rounded-full border border-white/20 bg-slate-950/55 px-2 py-0.5 text-[8px] font-extrabold tracking-[0.12em] text-white/80 backdrop-blur">FAN REACTIONS</div>
        <div className="rounded-xl border border-white/15 bg-slate-950/45 px-2 py-1 text-[9px] font-semibold leading-tight text-white shadow-lg backdrop-blur">🔥 Modi comeback karega!</div>
        <div className="rounded-xl border border-white/15 bg-slate-950/45 px-2 py-1 text-[9px] font-semibold leading-tight text-white shadow-lg backdrop-blur">🏆 Kejriwal top par hai!</div>
      </div>

      {/* milestone toast (driven imperatively from the game loop) */}
      <div className="absolute inset-x-0 top-[44%] flex justify-center px-4">
        <div
          ref={(el) => void (hud.current.toast = el)}
          className="outline-text-thin text-center text-[clamp(20px,5vw,32px)] font-bold"
          style={{ opacity: 0 }}
        />
      </div>

      {/* leader change toast */}
      {toast && (
        <div key={toast.key} className="absolute inset-x-0 top-[55%] flex justify-center px-4">
          <div className="pop-in rounded-full px-5 py-2 text-lg font-bold text-white shadow-xl" style={{ background: toast.color }}>
            🔥 {toast.text}
          </div>
        </div>
      )}

      {/* bottom */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        <div className="rounded-full bg-white/70 px-3 py-1 text-sm font-bold text-navy">
          <span ref={(el) => void (hud.current.dist = el)}>0 m</span>
        </div>
        
      </div>
    </div>
  );
}

/* ---------------- Customize modal ---------------- */
interface CustomizeProps {
  parties: Party[];
  onSave: (p: Party[]) => void;
  onReset: () => void;
  onClose: () => void;
}

export function Customize({ parties, onSave, onReset, onClose }: CustomizeProps) {
  const [draft, setDraft] = useState<Party[]>(() => parties.map((p) => ({ ...p })));
  const fileRefs = useRef<(HTMLInputElement | null)[]>([]);

  const update = (i: number, patch: Partial<Party>) => setDraft((d) => d.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const onFile = async (i: number, file: File | undefined) => {
    if (!file) return;
    try {
      const url = await fileToSquareDataUrl(file);
      update(i, { photo: url });
    } catch {
      /* ignore bad files */
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-navy/55 font-game backdrop-blur-[2px] sm:items-center">
      <div className="pop-in flex max-h-[92vh] w-full max-w-md flex-col rounded-t-[2rem] bg-white shadow-2xl sm:rounded-[2rem]">
        <div className="flex items-center justify-between px-5 pt-5">
          <h2 className="text-2xl font-bold text-navy">Customize racers</h2>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/10 text-navy" aria-label="Close">✕</button>
        </div>
        <p className="px-5 pt-1 text-xs font-semibold text-navy/60">Change names, colours and leader photos. Tap a photo to upload your own.</p>

        <div className="mt-3 flex-1 space-y-3 overflow-y-auto px-5 pb-3">
          {draft.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-lav/10 p-3">
              <button
                type="button"
                className="relative shrink-0"
                onClick={() => fileRefs.current[i]?.click()}
                aria-label={`Upload photo for ${p.name}`}
              >
                <Avatar photo={p.photo} color={p.color} symbol={p.symbol} name={p.leader} size={56} />
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-navy text-xs text-white shadow">📷</span>
                <input
                  ref={(el) => void (fileRefs.current[i] = el)}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void onFile(i, e.target.files?.[0])}
                />
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <input
                  value={p.name}
                  maxLength={14}
                  onChange={(e) => update(i, { name: e.target.value })}
                  className="w-full rounded-lg border border-navy/15 bg-white px-2 py-1 text-sm font-bold text-navy outline-none focus:border-candy"
                  placeholder="Party / team name"
                />
                <input
                  value={p.leader}
                  maxLength={28}
                  onChange={(e) => update(i, { leader: e.target.value })}
                  className="w-full rounded-lg border border-navy/15 bg-white px-2 py-1 text-xs font-semibold text-navy outline-none focus:border-candy"
                  placeholder="Leader name"
                />
              </div>
              <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-white shadow" style={{ background: p.color }} title="Colour">
                <input type="color" value={p.color} onChange={(e) => update(i, { color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
              </label>
            </div>
          ))}
        </div>

        <div className="flex gap-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">
          <button
            onClick={() => {
              onReset();
              onClose();
            }}
            className="rounded-full px-4 py-3 text-sm font-bold uppercase tracking-wider text-navy/60"
          >
            Reset
          </button>
          <button
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="btn-3d flex-1 rounded-full bg-gradient-to-r from-candy to-orange-400 py-3 text-lg font-bold uppercase tracking-widest text-white"
          >
            Save & restart race
          </button>
        </div>
      </div>
    </div>
  );
}
