import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Canvas } from "@react-three/fiber";
import { World, type BoardEntry, type GameResult, type HudRefs, type Mode, type Status } from "./game/World";
import { SKINS, type SkinId } from "./game/constants";
import { useInputListeners } from "./game/input";
import { setMuted, sfx, unlockAudio } from "./game/sound";
import { clearParties, DEFAULT_PARTIES, loadParties, saveParties, type Party } from "./game/parties";
import { Hud } from "./ui/Hud";
import { GameOver, Menu, Pause } from "./ui/Overlays";
import { Customize, RaceHud } from "./ui/Race";
import { ObsHelp, PcPanel } from "./ui/Pc";

const BEST_KEY = "ballrun3d-best";
const SKIN_KEY = "ballrun3d-skin";
const MUTE_KEY = "ballrun3d-muted";
const SHORTS_KEY = "ballrun3d-shorts";

function load<T>(key: string, fallback: T, parse: (v: string) => T): T {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : parse(v);
  } catch {
    return fallback;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [mode, setMode] = useState<Mode>("race");
  const [status, setStatus] = useState<Status>("menu");
  const [runId, setRunId] = useState(0);
  const [paused, setPaused] = useState(false);
  const [skinId, setSkinId] = useState<SkinId>(() =>
    load(SKIN_KEY, "teal" as SkinId, (v) => (SKINS.some((s) => s.id === v) ? (v as SkinId) : "teal")),
  );
  const [parties, setParties] = useState<Party[]>(() => loadParties());
  const [board, setBoard] = useState<BoardEntry[]>([]);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [result, setResult] = useState<GameResult | null>(null);
  const [best, setBest] = useState(() => load(BEST_KEY, 0, Number));
  const bestRef = useRef(best);
  const overAtRef = useRef(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [muted, setMutedState] = useState(() => load(MUTE_KEY, false, (v) => v === "1"));

  // ---- PC / OBS stage ----
  // vertical 9:16 frame is auto-enabled on landscape desktops (ideal for Shorts capture)
  const [shorts, setShorts] = useState(() => {
    const w = typeof window !== "undefined" ? window.innerWidth : 0;
    const h = typeof window !== "undefined" ? window.innerHeight : 0;
    return w > h && w >= 900 ? true : load(SHORTS_KEY, false, (v) => v === "1");
  });
  const [clean, setClean] = useState(false); // hide HUD buttons for a clean recording
  const [fullscreen, setFullscreen] = useState(false);
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));

  const hud = useRef<HudRefs>({ score: null, gems: null, rank: null, dist: null, boost: null, toast: null, dots: [] });
  const inputLayer = useRef<HTMLDivElement>(null);
  const playingManual = status === "playing" && mode === "play";
  useInputListeners(inputLayer, playingManual && !paused);

  useEffect(() => setMuted(muted), [muted]);

  // viewport tracking (for the portrait frame + panel placement)
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // fullscreen state
  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // unlock audio on first gesture
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const toggleShorts = useCallback(() => {
    sfx.click();
    setShorts((v) => {
      save(SHORTS_KEY, v ? "0" : "1");
      return !v;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];
  const rivalColors = SKINS.map((s) => s.color).filter((c) => c !== skin.color).slice(0, 3);

  const begin = useCallback((m: Mode) => {
    unlockAudio();
    sfx.click();
    if (m === "race") sfx.go();
    setMode(m);
    setResult(null);
    setIsNewBest(false);
    setPaused(false);
    setBoard([]);
    setRunId((r) => r + 1);
    setStatus("playing");
  }, []);
  const startPlay = useCallback(() => begin("play"), [begin]);
  const startRace = useCallback(() => begin("race"), [begin]);

  const restartRace = useCallback(() => {
    sfx.click();
    setBoard([]);
    setRunId((r) => r + 1);
    if (status === "menu") setStatus("playing");
  }, [status]);

  const toMenu = useCallback(() => {
    sfx.click();
    setPaused(false);
    setResult(null);
    setStatus("menu");
  }, []);

  const onGameOver = useCallback((r: GameResult) => {
    const prev = bestRef.current;
    const nb = Math.max(prev, r.score);
    bestRef.current = nb;
    save(BEST_KEY, String(nb));
    setBest(nb);
    setIsNewBest(r.score > prev && r.score > 0);
    overAtRef.current = performance.now();
    setResult(r);
    setStatus("over");
  }, []);

  const onBoard = useCallback((b: BoardEntry[]) => setBoard(b), []);

  const chooseSkin = (id: SkinId) => {
    sfx.click();
    setSkinId(id);
    save(SKIN_KEY, id);
  };

  const toggleMute = () => {
    unlockAudio();
    setMutedState((m) => {
      save(MUTE_KEY, m ? "0" : "1");
      return !m;
    });
  };

  const applyParties = (p: Party[]) => {
    saveParties(p);
    setParties(p);
    setBoard([]);
    if (status === "playing" && mode === "race") setRunId((r) => r + 1);
  };
  const resetParties = () => {
    clearParties();
    setParties(DEFAULT_PARTIES);
    setBoard([]);
    if (status === "playing" && mode === "race") setRunId((r) => r + 1);
  };

  // ---- global shortcuts ----
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && status === "playing") setPaused(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (showCustomize || showHelp) return;
      const typing = (e.target as HTMLElement | null)?.tagName === "INPUT";
      if (typing) return;
      switch (e.code) {
        case "Escape":
          if (status === "playing") setPaused((p) => !p);
          break;
        case "KeyP":
          if (status === "playing") setPaused((p) => !p);
          break;
        case "KeyF":
          toggleFullscreen();
          break;
        case "KeyV":
          toggleShorts();
          break;
        case "KeyB":
          setClean((c) => !c);
          break;
        case "KeyR":
          if (mode === "race") restartRace();
          break;
        case "Slash":
          if (e.shiftKey) setShowHelp((v) => !v);
          break;
        case "Enter":
        case "Space":
          if (status === "menu") startRace();
          else if (status === "over" && performance.now() - overAtRef.current > 600) startPlay();
          break;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onKey);
    };
  }, [status, startPlay, startRace, showCustomize, showHelp, toggleFullscreen, toggleShorts, restartRace, mode]);

  // ---- stage geometry: portrait 9:16 frame for Shorts capture ----
  const boxStyle: CSSProperties = shorts
    ? { width: "min(100vw, calc(100vh * 9 / 16))", height: "min(100vh, calc(100vw * 16 / 9))" }
    : { width: "100%", height: "100%" };
  const boxW = Math.min(vp.w, (vp.h * 9) / 16);
  const sideRoom = shorts && (vp.w - boxW) / 2 > 175;

  return (
    <div className={`fixed inset-0 overflow-hidden font-game ${shorts ? "bg-[#050b18]" : "bg-lav"}`} style={{ touchAction: "none" }}>
      {/* side hint (outside the capture frame) */}
      {sideRoom && (
        <>
          <div className="pointer-events-none absolute right-4 top-4 z-[60] text-right text-[11px] font-bold uppercase tracking-[0.25em] text-white/25">
            9:16 Shorts frame
          </div>
          <div className="pointer-events-none absolute bottom-4 right-4 z-[60] text-right text-[11px] font-semibold text-white/20">
            OBS → Window Capture → Transform → Fit to screen
          </div>
        </>
      )}

      {/* centered stage */}
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative overflow-hidden bg-lav" style={boxStyle}>
          <Canvas
            shadows
            flat
            dpr={[1, 1.75]}
            camera={{ fov: 65, near: 0.1, far: 110, position: [0, 3.6, 7.5] }}
            gl={{ antialias: true, powerPreference: "high-performance", alpha: false, stencil: false }}
          >
            <World
              mode={mode}
              status={status}
              runId={runId}
              paused={paused || showCustomize}
              skin={skin.color}
              parties={parties}
              onGameOver={onGameOver}
              onBoard={onBoard}
              hud={hud}
            />
          </Canvas>

          {/* input capture layer (touch / mouse) – manual mode only */}
          {mode === "play" && <div ref={inputLayer} className="absolute inset-0 z-10" style={{ touchAction: "none" }} />}

          {status !== "menu" && mode === "play" && (
            <Hud
              hud={hud}
              runId={runId}
              playerColor={skin.color}
              rivalColors={rivalColors}
              muted={muted}
              onToggleMute={toggleMute}
              onPause={() => status === "playing" && setPaused(true)}
              showHint={status === "playing"}
            />
          )}

          {status === "playing" && mode === "race" && (
            <RaceHud
              board={board}
              hud={hud}
              muted={muted}
              chrome={!clean}
              onToggleMute={toggleMute}
              onPause={() => setPaused(true)}
              onRestart={restartRace}
              onCustomize={() => setShowCustomize(true)}
              onMenu={toMenu}
            />
          )}

          {status === "menu" && (
            <Menu
              best={best}
              skinId={skinId}
              parties={parties}
              onSkin={chooseSkin}
              onPlay={startPlay}
              onRace={startRace}
              onCustomize={() => setShowCustomize(true)}
              onHelp={() => setShowHelp(true)}
            />
          )}
          {status === "over" && result && <GameOver result={result} best={best} isNewBest={isNewBest} onRetry={startPlay} onMenu={toMenu} />}
          {paused && status === "playing" && (
            <Pause
              onResume={() => {
                sfx.click();
                setPaused(false);
              }}
              onQuit={toMenu}
            />
          )}
          {showCustomize && <Customize parties={parties} onSave={applyParties} onReset={resetParties} onClose={() => setShowCustomize(false)} />}
        </div>
      </div>

      {/* PC / OBS controls — rendered outside the stage so they never appear in the recording */}
      <PcPanel
        shorts={shorts}
        onToggleShorts={toggleShorts}
        fullscreen={fullscreen}
        onToggleFullscreen={toggleFullscreen}
        clean={clean}
        onToggleClean={() => setClean((c) => !c)}
        onHelp={() => setShowHelp(true)}
        sideRoom={sideRoom}
      />
      {showHelp && <ObsHelp onClose={() => setShowHelp(false)} />}
    </div>
  );
}
