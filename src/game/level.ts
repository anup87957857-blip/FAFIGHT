import type { Mesh } from "three";
import { HALF_W, LANES, SEG_LEN } from "./constants";

export type SegKind = "plain" | "blocks" | "hole" | "wall";

export interface Block {
  x: number;
  w: number;
  h: number;
  d: number;
  zl: number; // local z (0 = front edge, SEG_LEN = back edge)
  wall?: boolean;
}

export interface Hole {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Gem {
  x: number;
  y: number;
  zl: number;
  taken: boolean;
  mesh: Mesh | null;
  pop: number; // 0 = idle, >0 = popping animation progress
}

export interface Segment {
  id: number;
  zFront: number; // world z of front edge; segment occupies (zFront - SEG_LEN, zFront]
  kind: SegKind;
  blocks: Block[];
  hole: Hole | null;
  gems: Gem[];
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

function gem(x: number, zl: number, y = 0.62): Gem {
  return { x, y, zl, taken: false, mesh: null, pop: 0 };
}

export interface GenOptions {
  menu?: boolean; // menu mode: no obstacles
  race?: boolean; // autoplay race: no holes, lots of coins
  difficulty: number; // 0..1
  prevKind: SegKind;
  index: number; // running segment index since reset
}

const COIN_Y = 0.62;

function raceSegment(seg: Segment, opt: GenOptions) {
  const { prevKind, index } = opt;
  const canObstacle = !opt.menu && index >= 3 && prevKind === "plain";
  const r = Math.random();
  if (canObstacle && r < 0.3) seg.kind = "blocks";
  else if (canObstacle && r < 0.45) seg.kind = "wall";

  if (seg.kind === "blocks") {
    const lanes = [...LANES].sort(() => Math.random() - 0.5);
    const count = 1 + Math.floor(Math.random() * 2); // 1-2 blocked lanes
    for (const x of lanes.slice(0, count)) seg.blocks.push({ x, w: 1, h: rand(0.9, 1.3), d: 1, zl: 3 });
    for (const x of lanes.slice(count)) {
      if (Math.random() < 0.8) seg.gems.push(gem(x, 1.2, COIN_Y), gem(x, 3, COIN_Y), gem(x, 4.8, COIN_Y));
    }
  } else if (seg.kind === "wall") {
    // Race walls must always have open lanes. A full-width wall can trap the
    // autoplay pack against the collision plane indefinitely.
    const lanes = [...LANES].sort(() => Math.random() - 0.5);
    const blocked = lanes.slice(0, 2);
    const open = lanes.slice(2);
    for (const x of blocked) seg.blocks.push({ x, w: 0.82, h: 0.72, d: 0.65, zl: 3, wall: true });
    for (const x of open) seg.gems.push(gem(x, 3, 1.5), gem(x, 5, COIN_Y));
  } else {
    // plain: 2-3 lanes with coin lines, sometimes a zig-zag
    const lanes = [...LANES].sort(() => Math.random() - 0.5);
    const n = 2 + Math.floor(Math.random() * 2);
    if (Math.random() < 0.25) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      seg.gems.push(gem(-1.5 * dir, 1, COIN_Y), gem(-0.5 * dir, 2.5, COIN_Y), gem(0.5 * dir, 4, COIN_Y), gem(1.5 * dir, 5.5, COIN_Y));
      seg.gems.push(gem(1.5 * dir, 1, COIN_Y), gem(0.5 * dir, 2.5, COIN_Y), gem(-0.5 * dir, 4, COIN_Y), gem(-1.5 * dir, 5.5, COIN_Y));
    } else {
      for (const x of lanes.slice(0, n)) {
        const start = Math.random() < 0.5 ? 1 : 2;
        for (let zl = start; zl <= 5.5; zl += 1.5) seg.gems.push(gem(x, zl, COIN_Y));
      }
    }
  }
}

export function makeSegment(id: number, zFront: number, opt: GenOptions): Segment {
  const { difficulty: d, prevKind, index } = opt;
  const seg: Segment = { id, zFront, kind: "plain", blocks: [], hole: null, gems: [] };

  if (opt.race) {
    raceSegment(seg, opt);
    return seg;
  }

  // Warm-up: first segments are always plain. Never place two obstacle segments back to back.
  const canObstacle = !opt.menu && index >= 4 && prevKind === "plain";

  if (canObstacle) {
    const r = Math.random();
    const pBlocks = 0.32 + 0.12 * d;
    const pHole = 0.26 + 0.1 * d;
    const pWall = d > 0.15 ? 0.14 + 0.08 * d : 0;
    if (r < pBlocks) seg.kind = "blocks";
    else if (r < pBlocks + pHole) seg.kind = "hole";
    else if (r < pBlocks + pHole + pWall) seg.kind = "wall";
  }

  switch (seg.kind) {
    case "blocks": {
      // block 1..3 of the 4 lanes, keep at least one free (two when easy)
      const minFree = d < 0.4 ? 2 : 1;
      const count = Math.min(4 - minFree, 1 + Math.floor(Math.random() * (d < 0.4 ? 2 : 3)));
      const lanes = [...LANES].sort(() => Math.random() - 0.5);
      const blocked = lanes.slice(0, count);
      const free = lanes.slice(count);
      const zl = 3;
      for (const x of blocked) seg.blocks.push({ x, w: 1, h: rand(0.9, 1.4), d: 1, zl });
      // reward gems in a free lane
      const fx = pick(free);
      seg.gems.push(gem(fx, 1.2), gem(fx, 3), gem(fx, 4.8));
      break;
    }
    case "hole": {
      const variants: Array<[number, number]> = [
        [-HALF_W, 0],
        [0, HALF_W],
        [-1, 1],
      ];
      if (d > 0.5) variants.push([-HALF_W, 1], [-1, HALF_W]);
      const [x0, x1] = pick(variants);
      seg.hole = { x0, x1, z0: 1.5, z1: 4.5 };
      // arc of gems above the hole => rewards jumping
      const cx = (x0 + x1) / 2;
      seg.gems.push(gem(cx, 1.6, 1.3), gem(cx, 3, 1.9), gem(cx, 4.4, 1.3));
      break;
    }
    case "wall": {
      seg.blocks.push({ x: 0, w: 4, h: 0.55, d: 0.5, zl: 3, wall: true });
      seg.gems.push(gem(rand(-1.2, 1.2), 3, 1.7));
      break;
    }
    default: {
      // plain: sometimes a line / zigzag of gems
      const r = Math.random();
      if (r < 0.45) {
        const x = pick(LANES);
        seg.gems.push(gem(x, 1), gem(x, 2.5), gem(x, 4), gem(x, 5.5));
      } else if (r < 0.7) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        seg.gems.push(gem(-1.5 * dir, 1), gem(-0.5 * dir, 2.5), gem(0.5 * dir, 4), gem(1.5 * dir, 5.5));
      }
    }
  }
  return seg;
}

/** Local z (0..SEG_LEN) of a world z inside the segment. */
export const localZ = (seg: Segment, z: number) => seg.zFront - z;

/** Is there floor under (x, z) for this segment? */
export function hasFloor(seg: Segment, x: number, z: number, margin = 0.15): boolean {
  if (!seg.hole) return true;
  const zl = localZ(seg, z);
  const h = seg.hole;
  if (zl < h.z0 || zl > h.z1) return true;
  return !(x > h.x0 + margin && x < h.x1 - margin);
}

export { SEG_LEN };
