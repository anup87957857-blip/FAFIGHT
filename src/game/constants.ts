export const SEG_LEN = 6; // length of one track segment (z units)
export const NUM_SEGS = 20; // segments kept alive at once
export const TRACK_W = 4; // track width (x from -2 .. 2)
export const HALF_W = TRACK_W / 2;
export const BALL_R = 0.45;
export const FLOOR_H = 1.2; // slab thickness
export const RAIL_W = 0.22;
export const RAIL_H = 0.32;

export const GRAVITY = 32;
export const JUMP_V = 11.5;
export const START_SPEED = 9;
export const MAX_SPEED = 26;
export const SPEED_RAMP = 0.22; // units/sec gained per second
export const LATERAL_KEY_SPEED = 7.5;
export const LATERAL_LERP = 16;

export const GEM_VALUE = 10;

export const LANES = [-1.5, -0.5, 0.5, 1.5];

export const SKINS = [
  { id: "teal", name: "Mint", color: "#2ec4b6" },
  { id: "orange", name: "Mango", color: "#ff8c42" },
  { id: "pink", name: "Candy", color: "#ff5ca8" },
  { id: "lime", name: "Lime", color: "#9bde3a" },
  { id: "blue", name: "Ocean", color: "#4d7cff" },
  { id: "purple", name: "Grape", color: "#b36bff" },
] as const;

export type SkinId = (typeof SKINS)[number]["id"];

export const COLORS = {
  bg: "#050b18",
  floor: "#172437",
  rail: "#19d3c5",
  block: "#26364d",
  wall: "#ff456f",
  gem: "#ffd34e",
  ground: "#080f20",
  ring: "#1ca9c4",
};
