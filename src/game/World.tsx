import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  BALL_R,
  COLORS,
  GEM_VALUE,
  GRAVITY,
  HALF_W,
  JUMP_V,
  LATERAL_KEY_SPEED,
  LATERAL_LERP,
  MAX_SPEED,
  NUM_SEGS,
  SEG_LEN,
  SKINS,
  SPEED_RAMP,
  START_SPEED,
  TRACK_W,
} from "./constants";
import { ballGeo, ballMaterial, groundMat, LABEL_H, LABEL_W, labelTexture, ringGeo, ringMat } from "./assets";
import { hasFloor, localZ, makeSegment, type Segment } from "./level";
import { SegmentView } from "./SegmentView";
import { consumeDrag, consumeJump, input } from "./input";
import { sfx } from "./sound";
import type { Party } from "./parties";

export type Status = "menu" | "playing" | "over";
export type Mode = "play" | "race";
export type DeathCause = "crash" | "fall";

export interface GameResult {
  score: number;
  gems: number;
  dist: number;
  rank: number;
  cause: DeathCause;
}

export interface BoardEntry {
  id: string;
  name: string;
  leader: string;
  color: string;
  photo: string;
  symbol: string;
  coins: number;
  z: number;
}

export interface HudRefs {
  score: HTMLElement | null;
  gems: HTMLElement | null;
  rank: HTMLElement | null;
  dist: HTMLElement | null;
  boost: HTMLElement | null;
  toast: HTMLElement | null;
  dots: (HTMLElement | null)[];
}

interface Racer {
  party: Party | null;
  color: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  targetX: number;
  phase: number;
  pref: number; // (play mode) preferred z offset relative to player
  segId: number;
  wantJump: boolean;
  coins: number;
  boost: number;
  stun: number;
  laneBias: number;
  nextDrift: number;
  sampleZ: number;
  sampleT: number;
  stuckTimer: number;
  recoveryStage: number; // 0=normal, 1=jump attempted, 2=obstacle skip used
  mesh: THREE.Mesh | null;
  label: THREE.Sprite | null;
}

interface State {
  x: number;
  y: number;
  z: number;
  vy: number;
  vz: number;
  targetX: number;
  grounded: boolean;
  speed: number;
  boost: number;
  dist: number;
  score: number;
  gems: number;
  time: number;
  dead: boolean;
  cause: DeathCause | null;
  deadTimer: number;
  reported: boolean;
  camZ: number;
  segments: Segment[];
  nextId: number;
  nextIndex: number;
  lastKind: Segment["kind"];
  racers: Racer[];
  rank: number;
  hudScore: number;
  hudGems: number;
  hudRank: number;
  hudDist: number;
  nextMilestone: number;
  boardDirty: boolean;
  lastBoard: number;
  lastSfx: number;
}

const RIVAL_COUNT = 3;
// ?god in the URL = invincible (handy for testing)
const GOD = typeof location !== "undefined" && new URLSearchParams(location.search).has("god");
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const CANDIDATES = [-1.5, -0.75, 0, 0.75, 1.5];
const LANE_X = [-1.5, -0.5, 0.5, 1.5];
const ORDINALS = ["", "1st", "2nd", "3rd", "4th"];
const RING_COUNT = 10;
const RING_SPACING = 22;
const _look = new THREE.Vector3();
const _lookCur = new THREE.Vector3(0, 0.4, -7);
const clampX = (v: number) => THREE.MathUtils.clamp(v, -HALF_W + BALL_R, HALF_W - BALL_R);

function chooseSafeX(seg: Segment, curX: number): number {
  if (seg.kind === "plain") return clampX(curX + (Math.random() - 0.5) * 1.2);
  const sorted = [...CANDIDATES].sort((a, b) => Math.abs(a - curX) - Math.abs(b - curX));
  for (const c of sorted) {
    if (seg.kind === "blocks" || seg.kind === "wall") {
      const hit = seg.blocks.some((b) => Math.abs(c - b.x) < b.w / 2 + BALL_R + 0.12);
      if (!hit) return clampX(c);
    } else if (seg.hole) {
      const zMid = seg.zFront - (seg.hole.z0 + seg.hole.z1) / 2;
      if (hasFloor(seg, c, zMid, -0.2)) return c;
    }
  }
  // Last-resort lane search: prefer an edge lane rather than remain in danger.
  return clampX([...LANE_X].sort((a, b) => Math.abs(a - curX) - Math.abs(b - curX))[0]);
}

function newRacer(party: Party | null, color: string, x: number, z: number, i: number): Racer {
  return {
    party,
    color,
    x,
    y: BALL_R,
    z,
    vy: 0,
    grounded: true,
    targetX: x,
    phase: i * 2.1 + Math.random(),
    pref: [-7, -3, 1.5, -5][i] ?? -4,
    segId: -1,
    wantJump: false,
    coins: 0,
    boost: 0,
    stun: 0,
    laneBias: x,
    nextDrift: 0,
    sampleZ: z,
    sampleT: 0,
    stuckTimer: 0,
    recoveryStage: 0,
    mesh: null,
    label: null,
  };
}

interface WorldProps {
  mode: Mode;
  status: Status;
  runId: number;
  paused: boolean;
  skin: string;
  parties: Party[];
  onGameOver: (r: GameResult) => void;
  onBoard: (b: BoardEntry[]) => void;
  hud: RefObject<HudRefs>;
}

export function World({ mode, status, runId, paused, skin, parties, onGameOver, onBoard, hud }: WorldProps) {
  const { camera, size } = useThree();
  const ballRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const groundRef = useRef<THREE.Mesh>(null);
  const [, setVersion] = useState(0);
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;
  const onBoardRef = useRef(onBoard);
  onBoardRef.current = onBoard;

  // menu background = a mini autoplay race; otherwise follow the selected mode
  const raceMode = mode === "race" || status === "menu";

  const S = useRef<State>(null!);
  if (!S.current) {
    S.current = {
      x: 0, y: BALL_R, z: 0, vy: 0, vz: 0, targetX: 0, grounded: true,
      speed: START_SPEED, boost: 0, dist: 0, score: 0, gems: 0, time: 0,
      dead: false, cause: null, deadTimer: 0, reported: false, camZ: 0,
      segments: [], nextId: 0, nextIndex: 0, lastKind: "plain",
      racers: [], rank: 1, hudScore: -1, hudGems: -1, hudRank: -1, hudDist: -1, nextMilestone: 250,
      boardDirty: false, lastBoard: 0, lastSfx: 0,
    };
  }

  const ballMat = useMemo(() => ballMaterial(skin), [skin]);
  const rivalColors = useMemo(() => SKINS.map((s) => s.color).filter((c) => c !== skin).slice(0, RIVAL_COUNT), [skin]);

  // ---- helpers ----
  const difficulty = (s: State) => THREE.MathUtils.clamp(s.dist / 1500, 0, 1);

  const pushSegment = (s: State, menu: boolean, race: boolean) => {
    const last = s.segments[s.segments.length - 1];
    const zFront = last ? last.zFront - SEG_LEN : 4;
    const seg = makeSegment(s.nextId++, zFront, { menu, race, difficulty: difficulty(s), prevKind: s.lastKind, index: s.nextIndex++ });
    s.lastKind = seg.kind;
    s.segments.push(seg);
  };

  const segmentAt = (s: State, z: number): Segment | null => {
    const first = s.segments[0];
    if (!first) return null;
    const idx = Math.floor((first.zFront - z) / SEG_LEN);
    return idx >= 0 && idx < s.segments.length ? s.segments[idx] : null;
  };

  // Highest solid surface under (x, z): block tops, else 0, or -Infinity over a hole.
  const floorHeightAt = (s: State, x: number, z: number): number => {
    const seg = segmentAt(s, z);
    if (!seg) return 0;
    if (!hasFloor(seg, x, z)) return -Infinity;
    let h = 0;
    for (const b of seg.blocks) {
      const bz = seg.zFront - b.zl;
      if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - bz) <= b.d / 2) h = Math.max(h, b.h);
    }
    return h;
  };

  const reset = () => {
    const s = S.current;
    const menu = status === "menu";
    s.x = 0; s.y = BALL_R; s.z = 0; s.vy = 0; s.vz = 0; s.targetX = 0; s.grounded = true;
    s.speed = menu ? 8 : raceMode ? 11 : START_SPEED;
    s.boost = 0; s.dist = 0; s.score = 0; s.gems = 0; s.time = 0;
    s.dead = false; s.cause = null; s.deadTimer = 0; s.reported = false;
    s.segments = []; s.nextIndex = 0; s.lastKind = "plain";
    for (let i = 0; i < NUM_SEGS; i++) pushSegment(s, menu, raceMode);
    if (raceMode) {
      s.racers = parties.slice(0, 4).map((p, i) => newRacer(p, p.color, LANE_X[i], -1 - (i % 2) * 0.6, i));
    } else {
      const xs = [-1.2, 1.2, 0.3];
      const zs = [-4, -7.5, -2];
      s.racers = rivalColors.map((c, i) => newRacer(null, c, xs[i] ?? 0, zs[i] ?? -3, i));
    }
    for (const r of s.racers) {
      const m = ballMaterial(r.color, r.party?.symbol ?? "");
      m.opacity = 1;
      m.transparent = false;
    }
    s.rank = 1; s.hudScore = s.hudGems = s.hudRank = s.hudDist = -1; s.nextMilestone = 250;
    s.boardDirty = true; s.lastBoard = -1;
    s.camZ = s.z + 7.5;
    camera.position.set(0, 3.6, s.camZ);
    if (ballRef.current) ballRef.current.scale.setScalar(1);
    setVersion((v) => v + 1);
  };

  const die = (s: State, cause: DeathCause) => {
    if (s.dead) return;
    s.dead = true;
    s.cause = cause;
    s.deadTimer = 0;
    s.camZ = camera.position.z;
    if (cause === "crash") {
      s.vz = 6; // bounce back
      s.vy = 5;
      s.grounded = false;
      sfx.crash();
    } else {
      sfx.fall();
    }
  };

  useEffect(() => {
    if (status === "menu" || status === "playing") reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, runId, mode, parties]);

  // responsive FOV (portrait needs a wider view)
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width < size.height ? 80 : 62;
    cam.updateProjectionMatrix();
  }, [camera, size]);

  // ---------------- autoplay brain ----------------
  const thinkRacer = (s: State, r: Racer, t: number) => {
    const segA = segmentAt(s, r.z);
    const segB = segmentAt(s, r.z - SEG_LEN);
    const segs = [segA, segB];

    // nearest obstacle threatening our current or target lane
    let threat: { seg: Segment; dz: number } | null = null;
    for (const sg of segs) {
      if (!sg) continue;
      for (const b of sg.blocks) {
        const bz = sg.zFront - b.zl;
        const dz = r.z - bz; // > 0 = ahead of us
        if (dz < -0.5 || dz > 12) continue;
        const inLane =
          Math.abs(r.x - b.x) < b.w / 2 + BALL_R + 0.2 || Math.abs(r.targetX - b.x) < b.w / 2 + BALL_R + 0.2;
        if (!inLane) continue;
        if (!threat || dz < threat.dz) threat = { seg: sg, dz };
      }
    }
    if (threat) {
      if (threat.dz > 5) {
        // plenty of time: commit to a free lane
        r.targetX = chooseSafeX(threat.seg, r.x);
        return;
      }
      if (r.grounded && r.stun <= 0 && threat.dz > 1.5) {
        // close: jump it (walls and blocks alike)
        r.vy = JUMP_V;
        r.grounded = false;
        return;
      }
      // very close / already airborne: swerve at the last moment
      r.targetX = chooseSafeX(threat.seg, r.x);
      return;
    }

    // nearest reachable coin
    let best: { x: number; z: number } | null = null;
    let bestCost = Infinity;
    for (const sg of segs) {
      if (!sg) continue;
      for (const g of sg.gems) {
        if (g.taken) continue;
        const gz = sg.zFront - g.zl;
        const dz = r.z - gz;
        if (dz < 0.3 || dz > 10) continue;
        const dx = Math.abs(g.x - r.x);
        if (dx > dz * 0.8 + 0.35) continue; // can't get there in time
        if (g.y > 1.0 && r.grounded && dz > 2.6) continue; // high coins only when jumping
        // blocked by a block in between?
        let blocked = false;
        for (const sg2 of segs) {
          if (!sg2 || blocked) continue;
          for (const b of sg2.blocks) {
            if (b.wall) continue;
            const bdz = r.z - (sg2.zFront - b.zl);
            if (bdz > 0 && bdz < dz && Math.abs(g.x - b.x) < b.w / 2 + BALL_R) {
              blocked = true;
              break;
            }
          }
        }
        if (blocked) continue;
        const cost = dz + dx * 2.2 + Math.abs(g.x - r.laneBias) * 0.6;
        if (cost < bestCost) {
          bestCost = cost;
          best = { x: g.x, z: gz };
        }
      }
    }
    if (best) {
      r.targetX = best.x;
      return;
    }
    // nothing to do: wander a little
    if (t > r.nextDrift) {
      r.nextDrift = t + 1.2 + Math.random() * 1.5;
      r.laneBias = LANE_X[Math.floor(Math.random() * 4)];
      r.targetX = clampX(r.laneBias + (Math.random() - 0.5) * 0.4);
    }
  };

  useFrame((_, delta) => {
    const s = S.current;
    const ball = ballRef.current;
    if (!ball || paused) return;
    const dt = Math.min(delta, 0.05);
    const playing = status === "playing";
    s.time += dt;
    const t = s.time;

    let dz = 0;
    let vx = 0;

    ball.visible = !raceMode;

    if (raceMode) {
      // pack speed slowly ramps up for drama
      s.speed = (status === "menu" ? 8 : 11) + Math.min(7, t * 0.05);
    } else if (!s.dead) {
      // ---------------- player (manual mode) ----------------
      if (playing) s.speed = Math.min(MAX_SPEED, s.speed + SPEED_RAMP * dt);
      s.boost = Math.max(0, s.boost - dt * 0.7);
      const effSpeed = s.speed * (1 + 0.22 * s.boost);

      if (playing) {
        if (input.left) s.targetX -= LATERAL_KEY_SPEED * dt;
        if (input.right) s.targetX += LATERAL_KEY_SPEED * dt;
        s.targetX += consumeDrag() * (TRACK_W / (size.width * 0.42));
      }
      s.targetX = clampX(s.targetX);
      const prevX = s.x;
      s.x += (s.targetX - s.x) * Math.min(1, dt * LATERAL_LERP);
      vx = (s.x - prevX) / dt;

      dz = effSpeed * dt;
      s.z -= dz;
      s.dist += dz;

      const wantJump = consumeJump();
      if (wantJump && s.grounded && playing) {
        s.vy = JUMP_V;
        s.grounded = false;
        sfx.jump();
      }

      const seg = segmentAt(s, s.z);
      const surface = floorHeightAt(s, s.x, s.z);
      if (!s.grounded) {
        const prevY = s.y;
        s.vy -= GRAVITY * dt;
        s.y += s.vy * dt;
        if (s.vy <= 0 && s.y <= surface + BALL_R && prevY >= surface + BALL_R - 0.4) {
          s.y = surface + BALL_R;
          s.vy = 0;
          s.grounded = true;
          sfx.land();
        }
      } else if (surface < s.y - BALL_R - 0.35) {
        // rolled off a block (or over a hole)
        s.grounded = false;
        s.vy = 0;
        if (surface === -Infinity && playing && !GOD) die(s, "fall");
      }
      if (s.y < 0) {
        if (playing && !GOD) die(s, "fall");
        else if (s.y < -1) {
          s.y = BALL_R;
          s.vy = 0;
          s.grounded = true;
        }
      }

      if (playing) {
        const next = segmentAt(s, s.z - SEG_LEN);
        for (const sg of [seg, next]) {
          if (!sg || s.dead) continue;
          for (const b of sg.blocks) {
            const bz = sg.zFront - b.zl;
            const cx = THREE.MathUtils.clamp(s.x, b.x - b.w / 2, b.x + b.w / 2);
            const cy = THREE.MathUtils.clamp(s.y, 0, b.h);
            const cz = THREE.MathUtils.clamp(s.z, bz - b.d / 2, bz + b.d / 2);
            const d2 = (s.x - cx) ** 2 + (s.y - cy) ** 2 + (s.z - cz) ** 2;
            if (d2 < (BALL_R * 0.82) ** 2 && !GOD) {
              die(s, "crash");
              break;
            }
          }
        }
        const prev = segmentAt(s, s.z + SEG_LEN);
        for (const sg of [prev, seg, next]) {
          if (!sg) continue;
          for (const g of sg.gems) {
            if (g.taken) continue;
            const gz = sg.zFront - g.zl;
            if (Math.abs(s.z - gz) < 0.8 && Math.abs(s.x - g.x) < 0.8 && Math.abs(s.y - g.y) < 1.0) {
              g.taken = true;
              g.pop = 0.001;
              s.gems++;
              s.boost = Math.min(1, s.boost + 0.4);
              sfx.collect();
            }
          }
        }
        s.score = Math.floor(s.dist) + s.gems * GEM_VALUE;
      }
    } else {
      // death animation
      s.deadTimer += dt;
      if (s.cause === "crash") {
        s.z += s.vz * dt;
        s.vz *= 1 - Math.min(1, dt * 4);
        s.vy -= GRAVITY * dt;
        s.y = Math.max(BALL_R, s.y + s.vy * dt);
        const sq = Math.max(0, 0.35 - s.deadTimer) / 0.35;
        ball.scale.set(1 + sq * 0.35, 1 - sq * 0.4, 1 + sq * 0.35);
      } else {
        s.vy -= GRAVITY * dt;
        s.y += s.vy * dt;
        s.z -= s.speed * 0.25 * dt;
      }
      if (s.deadTimer > 1.1 && !s.reported) {
        s.reported = true;
        onGameOverRef.current({ score: s.score, gems: s.gems, dist: Math.floor(s.dist), rank: s.rank, cause: s.cause ?? "crash" });
      }
    }

    // ---- player ball mesh ----
    if (!raceMode) {
      ball.position.set(s.x, s.y, s.z);
      if (dz) ball.rotateOnWorldAxis(X_AXIS, -dz / BALL_R);
      if (vx) ball.rotateOnWorldAxis(Z_AXIS, (-vx * dt) / BALL_R);
    }

    // ---- coins animation ----
    for (const sg of s.segments) {
      for (const g of sg.gems) {
        const m = g.mesh;
        if (!m) continue;
        if (g.taken) {
          if (g.pop > 0 && g.pop < 1) {
            g.pop += dt * 7;
            const k = Math.min(g.pop, 1);
            m.scale.setScalar(1 + k * 0.5);
            m.position.y = g.y + k * 1.4;
            m.rotation.y += dt * 20;
            m.visible = k < 1;
          } else m.visible = false;
          continue;
        }
        m.rotation.y = t * 3 + g.zl;
        m.position.y = g.y + Math.sin(t * 4 + g.zl * 1.3 + g.x) * 0.08;
      }
    }

    // ---- racers (rivals in play mode / the 4 party balls in race mode) ----
    const baseSpeed = playing || raceMode ? s.speed : 7;
    let ahead = 0;
    let centroid = 0;
    let avgCoins = 0;
    for (const r of s.racers) {
      centroid += r.z;
      avgCoins += r.coins;
    }
    centroid /= Math.max(1, s.racers.length);
    avgCoins /= Math.max(1, s.racers.length);

    for (const r of s.racers) {
      let mul: number;
      if (raceMode) {
        const off = r.z - centroid; // > 0 = behind the pack centre
        // keep the pack tight (z rubber-band) + gentle coin handicap so the race stays close
        mul =
          1 +
          0.06 * Math.sin(t * 0.6 + r.phase) +
          THREE.MathUtils.clamp(off * 0.08, -0.25, 0.3) +
          0.06 * r.boost +
          THREE.MathUtils.clamp((avgCoins - r.coins) * 0.003, -0.05, 0.05);
        if (r.stun > 0) mul *= 0.3;
      } else {
        const behind = r.z - s.z; // > 0 means rival is behind the player
        const pref = r.pref + 3.5 * Math.sin(t * 0.16 + r.phase);
        mul = 1 + THREE.MathUtils.clamp((behind - pref) * 0.06, -0.22, 0.3);
        if (behind > 6) mul += 0.25; // never linger in front of the camera
        if (s.dead) mul = 1;
        // fade rivals that are right behind the player (they'd block the camera view)
        const mat = r.mesh?.material as THREE.MeshStandardMaterial | undefined;
        if (mat) {
          const targetOp = THREE.MathUtils.clamp(1 - (behind - 1.5) / 2.5, 0.2, 1);
          const nextOp = THREE.MathUtils.lerp(mat.opacity, targetOp, Math.min(1, dt * 8));
          mat.transparent = nextOp < 0.999;
          mat.opacity = nextOp;
        }
      }
      const sp = baseSpeed * mul;
      r.z -= sp * dt;
      r.boost = Math.max(0, r.boost - dt * 0.8);
      r.stun = Math.max(0, r.stun - dt);

      if (raceMode) {
        // Watchdog: detect a racer repeatedly colliding with the same obstacle.
        // Normal forward progress is ~10-18 world units per second.
        r.sampleT += dt;
        if (r.sampleT >= 1.1) {
          const progress = r.sampleZ - r.z;
          if (progress < 5.0) {
            const aheadSeg = segmentAt(s, r.z - 4.5) ?? segmentAt(s, r.z);
            if (aheadSeg) r.targetX = chooseSafeX(aheadSeg, r.x);
            else r.targetX = clampX(r.x < 0 ? 0.9 : -0.9);

            if (r.recoveryStage === 0) {
              // Stage 1: try a real jump first; preserve horizontal lane recovery.
              r.vy = Math.max(r.vy, JUMP_V * 1.12);
              r.y = Math.max(r.y, BALL_R + 0.08);
              r.grounded = false;
              r.recoveryStage = 1;
              r.boost = Math.max(r.boost, 0.25);
            } else {
              // Stage 2: jump did not free the ball. Skip the blocking obstacle
              // and land beyond it in a safe lane so the endless race can continue.
              r.z -= 7.0;
              const landingSeg = segmentAt(s, r.z - 2.0) ?? segmentAt(s, r.z);
              if (landingSeg) r.targetX = chooseSafeX(landingSeg, r.x);
              r.y = BALL_R;
              r.vy = 0;
              r.grounded = true;
              r.stun = 0;
              r.boost = Math.max(r.boost, 0.45);
              r.recoveryStage = 0;
            }
          } else {
            // Sustained forward movement means the previous recovery worked.
            r.recoveryStage = 0;
          }
          r.sampleZ = r.z;
          r.sampleT = 0;
        }
        thinkRacer(s, r, t);
      } else {
        const look = segmentAt(s, r.z - 5);
        if (look && look.id !== r.segId) {
          r.segId = look.id;
          r.targetX = chooseSafeX(look, r.x);
          r.wantJump = look.kind === "wall" || (look.kind === "hole" && Math.random() < 0.4);
          if (look.kind === "hole" && r.wantJump) r.targetX = clampX(r.x + (Math.random() - 0.5) * 0.6);
        }
        if (r.wantJump && r.grounded) {
          const cur = segmentAt(s, r.z);
          if (cur && cur.id === r.segId) {
            const obstacleZl = cur.kind === "wall" ? 3 : cur.hole ? cur.hole.z0 : 3;
            if (localZ(cur, r.z) > obstacleZl - 2.2) {
              r.vy = JUMP_V;
              r.grounded = false;
              r.wantJump = false;
            }
          }
        }
      }

      if (!r.grounded) {
        r.vy -= GRAVITY * dt;
        r.y += r.vy * dt;
        if (r.vy <= 0 && r.y <= BALL_R) {
          r.y = BALL_R;
          r.vy = 0;
          r.grounded = true;
        }
      }
      const prx = r.x;
      const lateral = raceMode ? 7 : 8;
      r.x += (r.targetX - r.x) * Math.min(1, dt * lateral);
      // soft separation from player & other racers
      for (const o of s.racers) {
        if (o === r) continue;
        const ddx = r.x - o.x;
        if (Math.abs(r.z - o.z) < 1.1 && Math.abs(ddx) < 1.0) r.x += (1.0 - Math.abs(ddx)) * (ddx >= 0 ? 1 : -1) * dt * 5;
      }
      if (!raceMode) {
        const ddx = r.x - s.x;
        if (Math.abs(r.z - s.z) < 1.1 && Math.abs(ddx) < 1.0) r.x += (1.0 - Math.abs(ddx)) * (ddx >= 0 ? 1 : -1) * dt * 5;
      }
      r.x = clampX(r.x);

      if (raceMode) {
        // block collisions -> stun + push back
        const segA = segmentAt(s, r.z);
        const segB = segmentAt(s, r.z - SEG_LEN);
        for (const sg of [segA, segB]) {
          if (!sg) continue;
          for (const b of sg.blocks) {
            const bz = sg.zFront - b.zl;
            const cx = THREE.MathUtils.clamp(r.x, b.x - b.w / 2, b.x + b.w / 2);
            const cy = THREE.MathUtils.clamp(r.y, 0, b.h);
            const cz = THREE.MathUtils.clamp(r.z, bz - b.d / 2, bz + b.d / 2);
            const d2 = (r.x - cx) ** 2 + (r.y - cy) ** 2 + (r.z - cz) ** 2;
            if (d2 < (BALL_R * 0.85) ** 2) {
              if (r.stun <= 0) {
                r.stun = 0.8;
                r.boost = 0;
                r.vy = 3.5;
                r.grounded = false;
                if (t - s.lastSfx > 0.1) {
                  sfx.land();
                  s.lastSfx = t;
                }
              }
              r.z = Math.max(r.z, bz + b.d / 2 + BALL_R * 0.85);
            }
          }
        }
        // coin pickup
        const segP = segmentAt(s, r.z + SEG_LEN);
        for (const sg of [segP, segA, segB]) {
          if (!sg) continue;
          for (const g of sg.gems) {
            if (g.taken) continue;
            const gz = sg.zFront - g.zl;
            if (Math.abs(r.z - gz) < 0.75 && Math.abs(r.x - g.x) < 0.75 && Math.abs(r.y - g.y) < 1.0) {
              g.taken = true;
              g.pop = 0.001;
              r.coins++;
              r.boost = Math.min(1, r.boost + 0.3);
              s.boardDirty = true;
              if (t - s.lastSfx > 0.07) {
                sfx.collect();
                s.lastSfx = t;
              }
            }
          }
        }
      }

      if (r.mesh) {
        r.mesh.position.set(r.x, r.y, r.z);
        r.mesh.rotateOnWorldAxis(X_AXIS, -(sp * dt) / BALL_R);
        const rvx = (r.x - prx) / dt;
        if (rvx) r.mesh.rotateOnWorldAxis(Z_AXIS, (-rvx * dt) / BALL_R);
        if (r.stun > 0) {
          const k = r.stun / 0.8;
          r.mesh.scale.set(1 + k * 0.15, 1 - k * 0.15, 1 + k * 0.15);
        } else r.mesh.scale.setScalar(1);
      }
      if (r.label) r.label.position.set(r.x, r.y + 1.38 + Math.sin(t * 3 + r.phase) * 0.04, r.z);
      if (r.z < s.z) ahead++;
    }
    s.rank = 1 + ahead;

    // ---- camera ----
    const k = 1 - Math.exp(-6 * dt);
    if (raceMode) {
      let lastZ = -Infinity;
      let firstZ = Infinity;
      let avgX = 0;
      for (const r of s.racers) {
        lastZ = Math.max(lastZ, r.z);
        firstZ = Math.min(firstZ, r.z);
        avgX += r.x;
      }
      avgX /= Math.max(1, s.racers.length);
      if (s.racers.length === 0) {
        lastZ = firstZ = 0;
      }
      // sit just behind the last ball (max() of smooth motions is smooth, no lag needed)
      s.camZ = lastZ + 7.2;
      s.dist = Math.max(s.dist, -firstZ);
      const camX = THREE.MathUtils.lerp(camera.position.x, avgX * 0.3, k);
      // Aim slightly higher so the track and racers sit lower in the 9:16 frame,
      // leaving a clean header zone for the leaderboard and broadcast overlays.
      camera.position.set(camX, 4.7, s.camZ);
      // Lower the visible race action further in the Shorts frame, keeping the full leaderboard area clear above.
      _look.set(camX * 0.5, 2.15, lastZ - 2.6);
    } else {
      const camTargetX = s.x * 0.35;
      const camX = THREE.MathUtils.lerp(camera.position.x, camTargetX, k);
      if (!s.dead) s.camZ = s.z + 7.5;
      const camY = 3.6 + Math.max(0, s.y - BALL_R) * 0.25;
      camera.position.set(camX, camY, s.camZ);
      if (s.dead) {
        if (s.cause === "fall") _look.set(s.x * 0.7, Math.min(0.4, s.y * 0.6), s.z - 3);
        else _look.set(s.x * 0.5, 0.3, s.z - 4);
      } else {
        _look.set(camX * 0.6, 0.4, s.z - 7);
      }
    }
    if (t < 0.05) _lookCur.copy(_look);
    else _lookCur.lerp(_look, 1 - Math.exp(-5 * dt));
    camera.lookAt(_lookCur);

    // ---- light follows ----
    const focusZ = raceMode ? s.camZ - 10 : s.z;
    const focusX = raceMode ? 0 : s.x;
    const light = lightRef.current;
    if (light) {
      light.position.set(focusX + 6, 14, focusZ + 2);
      light.target.position.set(focusX, 0, focusZ - 6);
      light.target.updateMatrixWorld();
    }

    // ---- decorative rings & ground follow ----
    if (groundRef.current) groundRef.current.position.z = focusZ;
    const base = Math.floor(-focusZ / RING_SPACING);
    for (let i = 0; i < RING_COUNT; i++) {
      const m = ringRefs.current[i];
      if (!m) continue;
      const idx = base + i - 1;
      const hash = ((idx * 7919) % 53) - 26;
      m.position.set(hash, -8.5, -idx * RING_SPACING - ((idx * 31) % 9));
      m.rotation.z = idx * 0.7;
    }

    // ---- recycle segments ----
    let changed = false;
    while (s.segments.length && s.segments[0].zFront - SEG_LEN > s.camZ + 2) {
      s.segments.shift();
      pushSegment(s, status === "menu", raceMode);
      changed = true;
    }
    if (changed) setVersion((v) => v + 1);

    // ---- HUD ----
    const h = hud.current;
    if (h.score && s.hudScore !== s.score) {
      h.score.textContent = String(s.score);
      s.hudScore = s.score;
    }
    if (h.gems && s.hudGems !== s.gems) {
      h.gems.textContent = String(s.gems);
      if (s.hudGems >= 0 && s.gems > s.hudGems) {
        h.gems.parentElement?.animate([{ transform: "scale(1.3)" }, { transform: "scale(1)" }], {
          duration: 220,
          easing: "cubic-bezier(.2,1.4,.4,1)",
        });
      }
      s.hudGems = s.gems;
    }
    if (h.toast && playing && !s.dead && s.dist >= s.nextMilestone) {
      let text = `🏁 ${s.nextMilestone} m!`;
      if (raceMode && s.racers.length) {
        const lead = [...s.racers].sort((a, b) => b.coins - a.coins || a.z - b.z)[0];
        if (lead.coins > 0) text = `🏁 ${s.nextMilestone} m • ${lead.party?.name ?? "?"} leads with ${lead.coins} 🪙`;
      }
      h.toast.textContent = text;
      h.toast.animate(
        [
          { opacity: 0, transform: "translateY(10px) scale(0.8)" },
          { opacity: 1, transform: "translateY(0) scale(1.05)", offset: 0.15 },
          { opacity: 1, transform: "translateY(0) scale(1)", offset: 0.75 },
          { opacity: 0, transform: "translateY(-10px) scale(0.95)" },
        ],
        { duration: 1600, easing: "ease-out", fill: "forwards" },
      );
      sfx.milestone();
      s.nextMilestone += 250;
    }
    if (h.rank && s.hudRank !== s.rank) {
      h.rank.textContent = ORDINALS[s.rank] ?? `${s.rank}th`;
      s.hudRank = s.rank;
    }
    const dm = Math.floor(s.dist);
    if (h.dist && s.hudDist !== dm) {
      h.dist.textContent = `${dm} m`;
      s.hudDist = dm;
    }
    if (h.boost) {
      const vis = s.boost > 0.05 && !s.dead && playing && !raceMode;
      h.boost.style.opacity = vis ? String(Math.min(1, s.boost * 2)) : "0";
      h.boost.style.transform = `translateY(${vis ? 0 : 8}px) scale(${1 + s.boost * 0.15})`;
    }
    for (let i = 0; i < s.racers.length; i++) {
      const el = h.dots[i];
      if (!el) continue;
      const off = THREE.MathUtils.clamp((s.racers[i].z - s.z) * 5, -56, 56);
      el.style.transform = `translate(-50%, calc(-50% + ${off}px))`;
    }
    // leaderboard (race mode) – only when something changed, max ~8x/sec
    if (raceMode && s.boardDirty && t - s.lastBoard > 0.12) {
      s.boardDirty = false;
      s.lastBoard = t;
      onBoardRef.current(
        s.racers.map((r) => ({
          id: r.party?.id ?? r.color,
          name: r.party?.name ?? "Ball",
          leader: r.party?.leader ?? "",
          color: r.color,
          photo: r.party?.photo ?? "",
          symbol: r.party?.symbol ?? "",
          coins: r.coins,
          z: r.z,
        })),
      );
    }
  });

  const segments = S.current.segments;

  return (
    <>
      <color attach="background" args={[COLORS.bg]} />
      <fog attach="fog" args={[COLORS.bg, 16, 64]} />
      <ambientLight intensity={0.75} />
      <hemisphereLight args={["#ffffff", "#7f76d6", 0.55]} />
      <directionalLight
        ref={lightRef}
        position={[6, 14, 2]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={14}
        shadow-camera-bottom={-18}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0006}
      />

      {/* player ball (manual mode) */}
      <mesh ref={ballRef} dispose={null} geometry={ballGeo} material={ballMat} position={[0, BALL_R, 0]} castShadow />

      {/* racers */}
      {S.current.racers.map((r, i) => (
        <group key={`${runId}-${mode}-${status}-${i}-${r.party?.id ?? r.color}`}>
          <mesh
            ref={(m: THREE.Mesh | null) => {
              r.mesh = m;
            }}
            geometry={ballGeo}
            dispose={null}
            material={ballMaterial(r.color, r.party?.symbol ?? "")}
            position={[r.x, r.y, r.z]}
            castShadow
          />
          {r.party && (
            <sprite
              dispose={null}
              ref={(sp: THREE.Sprite | null) => {
                r.label = sp;
              }}
              position={[r.x, r.y + 1.38, r.z]}
              scale={[0.95, (0.95 * LABEL_H) / LABEL_W, 1]}
            >
              <spriteMaterial map={labelTexture(r.party)} transparent depthWrite={false} toneMapped={false} />
            </sprite>
          )}
        </group>
      ))}

      {/* track */}
      {segments.map((seg) => (
        <SegmentView key={seg.id} seg={seg} />
      ))}

      {/* far ground + decorative rings */}
      <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -9, 0]} material={groundMat} receiveShadow>
        <planeGeometry args={[300, 300]} />
      </mesh>
      {Array.from({ length: RING_COUNT }).map((_, i) => (
        <mesh
          key={i}
          ref={(m: THREE.Mesh | null) => {
            ringRefs.current[i] = m;
          }}
          geometry={ringGeo}
          dispose={null}
          material={ringMat}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      ))}
    </>
  );
}
