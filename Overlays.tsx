import { SKINS, type SkinId } from "../game/constants";
import type { GameResult } from "../game/World";
import type { Party } from "../game/parties";
import { Avatar } from "./Race";

const ORD = ["", "1st", "2nd", "3rd", "4th"];

/* ---------------- Menu ---------------- */
interface MenuProps {
  best: number;
  skinId: SkinId;
  parties: Party[];
  onSkin: (id: SkinId) => void;
  onPlay: () => void;
  onRace: () => void;
  onCustomize: () => void;
  onHelp: () => void;
}

export function Menu({ best, skinId, parties, onSkin, onPlay, onRace, onCustomize, onHelp }: MenuProps) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center overflow-y-auto bg-gradient-to-b from-navy/30 via-transparent to-navy/50 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] font-game">
      {/* title */}
      <div className="pop-in flex flex-col items-center text-center">
        <div className="outline-text float-y text-[clamp(44px,12vw,84px)] font-bold tracking-wide">BALL RUN</div>
        <div className="-mt-1 rounded-full bg-candy px-4 py-1 text-xs font-bold uppercase tracking-[0.3em] text-white shadow-lg">3D Coin Race</div>
      </div>

      {/* Auto race card */}
      <div className="pop-in mt-5 w-full max-w-sm rounded-3xl bg-white/92 p-4 shadow-xl backdrop-blur">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-navy/60">Autoplay race</div>
          <button onClick={onCustomize} className="rounded-full bg-navy/10 px-3 py-1 text-xs font-bold text-navy" aria-label="Customize racers">
            ⚙️ Edit
          </button>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {parties.slice(0, 4).map((p) => (
            <div key={p.id} className="flex flex-col items-center gap-1.5">
              <Avatar photo={p.photo} color={p.color} symbol={p.symbol} name={p.leader} size={56} />
              <div className="w-full truncate text-center text-xs font-bold text-navy">{p.name}</div>
              <div className="-mt-1 w-full truncate text-center text-[10px] font-semibold text-navy/55">{p.leader}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-xs font-semibold text-navy/60">4 balls race forever & collect coins — live leaderboard decides the winner.</p>
        <button
          onClick={onRace}
          className="btn-3d pulse-ring mt-3 w-full rounded-full bg-gradient-to-r from-candy to-orange-400 py-3.5 text-xl font-bold uppercase tracking-widest text-white"
        >
          🏁 Start race
        </button>
      </div>

      {/* Play yourself card */}
      <div className="pop-in mt-4 w-full max-w-sm rounded-3xl bg-white/80 p-4 shadow-xl backdrop-blur">
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-navy/60">Play yourself</div>
        <div className="mt-3 flex items-center justify-center gap-2.5">
          {SKINS.map((s) => {
            const active = s.id === skinId;
            return (
              <button
                key={s.id}
                onClick={() => onSkin(s.id)}
                aria-label={s.name}
                className={`relative h-9 w-9 rounded-full transition-transform ${active ? "scale-125" : "hover:scale-110"}`}
                style={{
                  background: `radial-gradient(circle at 35% 30%, #ffffff99, ${s.color} 45%, ${s.color})`,
                  boxShadow: active ? `0 0 0 3px #fff, 0 0 0 5px ${s.color}` : "0 3px 8px rgba(0,0,0,.25)",
                }}
              />
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button onClick={onPlay} className="btn-3d flex-1 rounded-full bg-navy py-3 text-base font-bold uppercase tracking-widest text-white">
            🎮 Play
          </button>
          {best > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-navy/10 px-3 py-2 text-navy">
              <span>🏆</span>
              <span className="text-sm font-bold tabular-nums">{best}</span>
            </div>
          )}
        </div>
        <div className="mt-2 text-center text-[11px] font-semibold text-navy/55">Drag / ← → to move • Tap / Space to jump</div>
        <button
          onClick={onHelp}
          className="mt-2 w-full rounded-full bg-navy/10 py-2 text-xs font-bold uppercase tracking-widest text-navy/70"
        >
          🖥️ PC / OBS Shorts guide
        </button>
      </div>
    </div>
  );
}

/* ---------------- Game Over ---------------- */
interface GameOverProps {
  result: GameResult;
  best: number;
  isNewBest: boolean;
  onRetry: () => void;
  onMenu: () => void;
}

export function GameOver({ result, best, isNewBest, onRetry, onMenu }: GameOverProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-navy/45 px-5 font-game backdrop-blur-[2px]">
      <div className="pop-in w-full max-w-sm rounded-[2rem] bg-white p-6 text-center text-navy shadow-2xl">
        <div className="text-5xl">{result.cause === "fall" ? "🕳️" : "💥"}</div>
        <h2 className="mt-1 text-3xl font-bold">{result.cause === "fall" ? "Fell off!" : "Crashed!"}</h2>

        {isNewBest ? (
          <div className="mx-auto mt-2 inline-block rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-1 text-sm font-bold uppercase tracking-widest text-white shadow">
            🏆 New best!
          </div>
        ) : (
          <div className="mt-2 text-sm font-semibold text-navy/60">Best: {best}</div>
        )}

        <div className="mt-4 text-xs font-bold uppercase tracking-[0.3em] text-navy/50">Score</div>
        <div className="text-6xl font-bold tabular-nums leading-none">{result.score}</div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <Stat icon="🪙" label="Coins" value={String(result.gems)} />
          <Stat icon="📏" label="Distance" value={`${result.dist} m`} />
          <Stat icon="🏁" label="Place" value={ORD[result.rank] ?? `${result.rank}th`} />
        </div>

        <button
          onClick={onRetry}
          className="btn-3d mt-6 w-full rounded-full bg-gradient-to-r from-candy to-orange-400 py-3.5 text-xl font-bold uppercase tracking-widest text-white"
        >
          ↻ Play again
        </button>
        <button onClick={onMenu} className="mt-3 w-full rounded-full py-2 text-sm font-bold uppercase tracking-widest text-navy/60 hover:text-navy">
          Menu
        </button>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-lav/15 px-2 py-2">
      <div className="text-lg leading-none">{icon}</div>
      <div className="mt-1 text-lg font-bold leading-none tabular-nums">{value}</div>
      <div className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-navy/50">{label}</div>
    </div>
  );
}

/* ---------------- Pause ---------------- */
export function Pause({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-navy/50 px-5 font-game backdrop-blur-[2px]">
      <div className="pop-in w-full max-w-xs rounded-[2rem] bg-white p-6 text-center text-navy shadow-2xl">
        <div className="text-4xl">⏸</div>
        <h2 className="mt-1 text-2xl font-bold">Paused</h2>
        <button
          onClick={onResume}
          className="btn-3d mt-5 w-full rounded-full bg-gradient-to-r from-candy to-orange-400 py-3 text-lg font-bold uppercase tracking-widest text-white"
        >
          ▶ Resume
        </button>
        <button onClick={onQuit} className="mt-3 w-full rounded-full py-2 text-sm font-bold uppercase tracking-widest text-navy/60 hover:text-navy">
          Quit to menu
        </button>
      </div>
    </div>
  );
}
