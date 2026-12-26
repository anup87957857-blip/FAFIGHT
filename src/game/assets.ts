import * as THREE from "three";
import { BALL_R, COLORS, FLOOR_H, RAIL_H, RAIL_W, SEG_LEN } from "./constants";
import { loadLeaderPhoto, type Party } from "./parties";

// ---------- Geometries ----------
export const unitBox = new THREE.BoxGeometry(1, 1, 1);
export const ballGeo = new THREE.SphereGeometry(BALL_R, 40, 28);
// coin: flat faces point along ±z so it reads as a standing coin, spun around y in the loop
export const gemGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.09, 28);
gemGeo.rotateX(Math.PI / 2);
export const railGeo = new THREE.BoxGeometry(RAIL_W, RAIL_H, SEG_LEN);
export const ringGeo = new THREE.TorusGeometry(6, 0.18, 8, 48);
export const shadowGeo = new THREE.CircleGeometry(BALL_R * 1.05, 24);

// ---------- Materials ----------
export const floorMat = new THREE.MeshStandardMaterial({ color: COLORS.floor, roughness: 0.9, metalness: 0 });
export const railMat = new THREE.MeshStandardMaterial({ color: COLORS.rail, roughness: 0.6 });
export const blockMat = new THREE.MeshStandardMaterial({ color: COLORS.block, roughness: 0.5 });
export const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.5, emissive: "#5a0016", emissiveIntensity: 0.35 });
export const gemMat = new THREE.MeshStandardMaterial({
  color: "#ffc93c",
  roughness: 0.3,
  metalness: 0.25,
  emissive: "#9a6a00",
  emissiveIntensity: 0.5,
});
export const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.55 });
export const groundMat = new THREE.MeshStandardMaterial({ color: COLORS.ground, roughness: 1 });
export const shadowMat = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.22, depthWrite: false });

export const FLOOR_Y = -FLOOR_H / 2;
export { FLOOR_H };

const FONT = "'Fredoka', 'Baloo 2', 'Nunito', system-ui, sans-serif";

// ---------- Ball textures (striped so rolling is visible) ----------
const texCache = new Map<string, THREE.CanvasTexture>();

function shade(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amt, 0, 1));
  return `#${c.getHexString()}`;
}

export function ballTexture(color: string, emblem = ""): THREE.CanvasTexture {
  const key = `${color}|${emblem}`;
  const cached = texCache.get(key);
  if (cached) return cached;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size / 2;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size / 2);
  // 4 darker meridian bands
  ctx.fillStyle = shade(color, -0.09);
  const bands = 4;
  const bw = size / (bands * 2);
  for (let i = 0; i < bands; i++) ctx.fillRect(i * bw * 2, 0, bw, size / 2);
  // light equator stripe
  ctx.fillStyle = shade(color, 0.14);
  ctx.fillRect(0, size / 4 - 10, size, 20);
  if (emblem) {
    // emblem twice around the equator inside white discs
    for (const u of [0.25, 0.75]) {
      const cx = u * size;
      const cy = size / 4;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `64px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#222";
      ctx.fillText(emblem, cx, cy + 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function ballMaterial(color: string, emblem = ""): THREE.MeshStandardMaterial {
  const key = `${color}|${emblem}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({ map: ballTexture(color, emblem), roughness: 0.35, metalness: 0.05 });
  matCache.set(key, m);
  return m;
}

// ---------- Floating name/photo labels (sprites) ----------
const labelCache = new Map<string, THREE.CanvasTexture>();
export const LABEL_W = 256;
export const LABEL_H = 330;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function labelTexture(party: Party): THREE.CanvasTexture {
  const key = `${party.id}|${party.name}|${party.color}|${party.photo}`;
  const cached = labelCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = (img: HTMLImageElement | null) => {
    ctx.clearRect(0, 0, LABEL_W, LABEL_H);
    const cx = LABEL_W / 2;
    const cy = 110;
    const r = 94;
    // photo disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = party.color;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    if (img) {
      const s = Math.max((r * 2) / img.width, (r * 2) / img.height);
      const dw = img.width * s;
      const dh = img.height * s;
      // bias upward a bit so faces (upper part of portraits) stay centred
      ctx.drawImage(img, cx - dw / 2, cy - r - Math.max(0, dh - r * 2) * 0.3, dw, dh);
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 92px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(party.symbol || party.name.slice(0, 2).toUpperCase(), cx, cy + 6);
    }
    ctx.restore();
    // rings
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = party.color;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    // pointer triangle under the disc
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + r + 2);
    ctx.lineTo(cx + 16, cy + r + 2);
    ctx.lineTo(cx, cy + r + 24);
    ctx.closePath();
    ctx.fill();
    // name pill
    const text = party.name.toUpperCase();
    ctx.font = `bold 46px ${FONT}`;
    const tw = Math.min(LABEL_W - 8, ctx.measureText(text).width + 48);
    const ph = 74;
    const py = 246;
    roundRect(ctx, cx - tw / 2, py, tw, ph, ph / 2);
    ctx.fillStyle = party.color;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, py + ph / 2 + 3, tw - 30);
    tex.needsUpdate = true;
  };

  draw(null);
  void loadLeaderPhoto(party).then((img) => {
    if (img) draw(img);
  });
  labelCache.set(key, tex);
  return tex;
}
