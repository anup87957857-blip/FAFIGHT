import { useEffect, useState } from "react";

/* ---------- OBS / Shorts setup guide ---------- */
export function ObsHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 font-game backdrop-blur-sm">
      <div className="pop-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 text-navy shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">🎬 OBS Shorts setup</h2>
            <p className="text-xs font-semibold text-navy/60">PC pe live / record karne ke liye 2 minute ka setup</p>
          </div>
          <button onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy/10" aria-label="Close">
            ✕
          </button>
        </div>

        <Step n={1} title="Game window fullscreen karo">
          <Kbd>F</Kbd> dabao (ya panel ka ⛶ button). Chrome/Edge mein <Kbd>F11</Kbd> bhi chalta hai.
        </Step>

        <Step n={2} title="OBS mein source add karo">
          Sources → <b>+</b> → <b>Window Capture</b> (best) ya <b>Display Capture</b> → game wali window select karo.
        </Step>

        <Step n={3} title="Vertical frame ko center mein rakho">
          Panel mein <b>🖼️ Vertical frame</b> ON rakho — 9:16 frame screen ke center mein aa jayega. Source par right-click →
          <b> Transform → Fit to screen</b>, phir drag karke frame ko canvas ke beech align karo.
        </Step>

        <Step n={4} title="OBS video settings">
          Settings → Video → <b>Base 1080x1920</b>, <b>Output 1080x1920</b>, FPS <b>60</b>. Phir crop ki zaroorat hi nahi — poora
          canvas Shorts ready.
        </Step>

        <Step n={5} title="Coin sounds capture karo">
          Settings → Audio → <b>Desktop Audio</b> ON rakho. Mic chahiye to Mic/Aux ON.
        </Step>

        <Step n={6} title="YouTube Shorts pe live/record">
          Shorts = <b>9:16, 60 sec se kam</b> (live ke liye “Shorts live” vertical stream). Title/description mein{" "}
          <Kbd>#Shorts</Kbd> lagao. OBS mein <b>Start Streaming</b> (YouTube RTMP) ya <b>Start Recording</b>.
        </Step>

        <div className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-navy/75 ring-1 ring-amber-200">
          💡 <b>Tip:</b> <Kbd>B</Kbd> dabao — saare buttons chhup jaate hain, sirf leaderboard + race dikhta hai (clean recording).
          <br />💡 <Kbd>H</Kbd> se leaderboard hide/show, <Kbd>R</Kbd> se race restart.
        </div>

        <button onClick={onClose} className="btn-3d mt-4 w-full rounded-full bg-gradient-to-r from-candy to-orange-400 py-3 text-lg font-bold uppercase tracking-widest text-white">
          Done
        </button>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 flex gap-3">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-candy text-sm font-bold text-white">{n}</div>
      <div className="min-w-0">
        <div className="text-sm font-bold">{title}</div>
        <div className="text-xs font-semibold leading-relaxed text-navy/70">{children}</div>
      </div>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="mx-0.5 rounded border border-navy/20 bg-navy/5 px-1.5 py-0.5 font-mono text-[11px] font-bold text-navy">{children}</kbd>
  );
}

/* ---------- PC control panel (lives outside the capture frame) ---------- */
interface PcPanelProps {
  shorts: boolean;
  onToggleShorts: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  clean: boolean;
  onToggleClean: () => void;
  onHelp: () => void;
  sideRoom: boolean;
}

export function PcPanel({ shorts, onToggleShorts, fullscreen, onToggleFullscreen, clean, onToggleClean, onHelp, sideRoom }: PcPanelProps) {
  const [open, setOpen] = useState(sideRoom);

  // follow available side space (e.g. after a resize)
  useEffect(() => setOpen(sideRoom), [sideRoom]);

  const row = "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-navy hover:bg-navy/10";

  return (
    <div
      className={`fixed z-[70] flex flex-col items-start gap-2 ${sideRoom ? "left-3 top-1/2 -translate-y-1/2" : "bottom-2 left-2"}`}
      style={{ maxWidth: sideRoom ? 210 : undefined }}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn-3d flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-navy shadow"
        aria-label={open ? "Hide PC controls" : "Show PC controls"}
        title="PC / OBS controls"
      >
        🖥️
      </button>

      {open && (
        <div className="w-[200px] rounded-2xl bg-white/92 p-2 shadow-xl ring-1 ring-black/5 backdrop-blur">
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.22em] text-navy/50">PC / OBS</div>
          <button className={row} onClick={onToggleFullscreen}>
            <span className="text-base">⛶</span>
            {fullscreen ? "Exit fullscreen" : "Fullscreen (F)"}
          </button>
          <button className={row} onClick={onToggleShorts}>
            <span className="text-base">{shorts ? "✅" : "🖼️"}</span>
            Vertical frame (V)
          </button>
          <button className={row} onClick={onToggleClean}>
            <span className="text-base">{clean ? "✅" : "🎬"}</span>
            Clean view (B)
          </button>
          <button className={row} onClick={onHelp}>
            <span className="text-base">❓</span>
            OBS guide (?)
          </button>
          {sideRoom && (
            <div className="mt-1 px-2 pb-1 text-[10px] font-semibold leading-snug text-navy/45">
              9:16 frame capture ke liye ready — bahar ka area recording mein nahi aayega.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
