import * as THREE from 'three';
import { speciesFrames, humanFrames, rideFrames } from '../art';
import { ART } from '../art/bestiary';
import { HUMANS, type View } from '../art/humans';
import type { Painted } from '../art/painter';
import { SPECIES_BY_ID } from '../data/species';
import { FLORA } from '../art/flora';
import { archPaint } from '../art/architecture';
import { hasCut, cutFrames, loadCutouts, CUT_DIRS } from '../art/cutout';

/** `foot` = fraction of the sprite height below the lowest opaque pixel (so feet touch the ground). */
export interface SpriteTex { tex: THREE.Texture; aspect: number; w: number; h: number; canvas: HTMLCanvasElement; glow?: THREE.Texture; foot?: number }
const cache = new Map<string, SpriteTex>();
const BASE = import.meta.env.BASE_URL + 'sprites/';

function toTexture(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

function crop(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return c;
  const p = 3, cw = x1 - x0 + 1 + p * 2, ch = y1 - y0 + 1 + p * 2;
  const o = document.createElement('canvas');
  o.width = cw; o.height = ch;
  o.getContext('2d')!.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, p, p, x1 - x0 + 1, y1 - y0 + 1);
  return o;
}

/** Procedural fallback creature so the game never shows a hole when an asset is missing. */
function fallback(name: string, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d')!;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  g.fillStyle = '#111';
  g.beginPath(); g.ellipse(24, 30, 17, 14, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.ellipse(24, 30, 15, 12, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(12, 22); g.lineTo(14 + (h % 5), 6); g.lineTo(20, 20); g.fill();
  g.beginPath(); g.moveTo(36, 22); g.lineTo(34 - (h % 4), 6); g.lineTo(28, 20); g.fill();
  g.fillStyle = '#fff'; g.fillRect(17, 26, 4, 4); g.fillRect(28, 26, 4, 4);
  g.fillStyle = '#000'; g.fillRect(18, 27, 2, 2); g.fillRect(29, 27, 2, 2);
  return crop(c, 48, 48);
}

function make(c: HTMLCanvasElement): SpriteTex {
  return { tex: toTexture(c), aspect: c.width / c.height, w: c.width, h: c.height, canvas: c };
}

export function loadSprite(key: string, path: string, color = '#9fd'): Promise<SpriteTex> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => { const s = make(crop(img, img.width, img.height)); cache.set(key, s); res(s); };
    img.onerror = () => { const s = make(fallback(key, color)); cache.set(key, s); res(s); };
    img.src = BASE + path;
  });
}

export function sprite(key: string): SpriteTex {
  const s = cache.get(key);
  if (s) return s;
  const gen = generated(key);
  if (gen) { cache.set(key, gen); return gen; }
  const f = make(fallback(key, '#8cf'));
  cache.set(key, f);
  return f;
}
export const hasSprite = (key: string): boolean => cache.has(key);

const anims = new Map<string, SpriteTex[]>();
interface AnimEntry { file: string; frames: number; w: number; h: number }

/** Load Meowa-generated frame strips listed in sprites/anim/manifest.json; missing manifest just means static sprites. */
export async function loadAnims(): Promise<void> {
  let man: Record<string, AnimEntry>;
  try { man = await (await fetch(BASE + 'anim/manifest.json')).json(); } catch { return; }
  await Promise.all(Object.entries(man).map(([key, e]) => new Promise<void>((res) => {
    const img = new Image();
    img.onload = () => {
      const frames: SpriteTex[] = [];
      for (let i = 0; i < e.frames; i++) {
        const c = document.createElement('canvas'); c.width = e.w; c.height = e.h;
        c.getContext('2d')!.drawImage(img, i * e.w, 0, e.w, e.h, 0, 0, e.w, e.h);
        frames.push(make(c));
      }
      anims.set(key, frames); res();
    };
    img.onerror = () => res();
    img.src = BASE + 'anim/' + e.file;
  })));
}
export const anim = (key: string): SpriteTex[] | undefined => anims.get(key);

/** Small pixel-noise tile used to give terrain and props a hand-painted texel grain. */
export function noiseTexture(size: number, seed: number, base: [number, number, number], vari: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const im = g.createImageData(size, size);
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * vari + (r() < 0.04 ? vari * 0.8 : 0);
    im.data[i * 4] = base[0] + n; im.data[i * 4 + 1] = base[1] + n; im.data[i * 4 + 2] = base[2] + n; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------- code-painted art ----------
function footOf(c: HTMLCanvasElement): number {
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
  for (let y = c.height - 1; y >= 0; y--) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 100) return (c.height - 1 - y) / c.height;
  return 0;
}
function fromPainted(p: Painted, foot?: number): SpriteTex {
  const s = make(p.color);
  if (p.glow) s.glow = toTexture(p.glow);
  s.foot = foot ?? footOf(p.color);
  return s;
}
export interface ModeFrames { idle: SpriteTex[]; move: SpriteTex[]; atk: SpriteTex[] }
const pack = (f: (m: 'idle' | 'move' | 'atk') => Painted[]): ModeFrames => {
  const idle = f('idle'), foot = footOf(idle[0].color);
  return { idle: idle.map((p) => fromPainted(p, foot)), move: f('move').map((p) => fromPainted(p, foot)), atk: f('atk').map((p) => fromPainted(p, foot)) };
};
const beastCache = new Map<string, ModeFrames>();
export function beastFrames(id: string): ModeFrames | undefined {
  if (!ART[id] || !SPECIES_BY_ID[id]) return undefined;
  let m = beastCache.get(id);
  if (!m) { m = pack((mode) => speciesFrames(id, SPECIES_BY_ID[id].size, mode)); beastCache.set(id, m); }
  return m;
}
/** Keyed by direction for PixelLab cutout heroes, by view for procedural humans. */
export type HeroFrames = Partial<Record<View | (typeof CUT_DIRS)[number], ModeFrames>>;
const heroCache = new Map<string, HeroFrames>();
export function heroFrames(key: string): HeroFrames | undefined {
  if (!HUMANS[key]) return undefined;
  let h = heroCache.get(key);
  if (!h && hasCut(key)) { h = Object.fromEntries(CUT_DIRS.map((d) => [d, pack((m) => cutFrames(key, d, m))])) as HeroFrames; heroCache.set(key, h); }
  if (!h) { h = { side: pack((m) => humanFrames(key, 'side', m)), front: pack((m) => humanFrames(key, 'front', m)), back: pack((m) => humanFrames(key, 'back', m)) }; heroCache.set(key, h); }
  return h;
}
export interface RideTex { idle: SpriteTex[]; move: SpriteTex[]; hScale: number }
const rideCache = new Map<string, RideTex>();
/** Only species with mount metadata get a rider composite. */
export function rideTex(mountId: string, heroKey: string): RideTex | undefined {
  const sp = SPECIES_BY_ID[mountId];
  if (!sp?.mount || !ART[mountId] || !HUMANS[heroKey]) return undefined;
  const k = mountId + '|' + heroKey;
  let r = rideCache.get(k);
  if (!r) {
    const s = rideFrames(mountId, sp.size, heroKey), foot = footOf(s.idle[0].color);
    r = { idle: s.idle.map((p) => fromPainted(p, foot)), move: s.move.map((p) => fromPainted(p, foot)), hScale: s.hScale };
    rideCache.set(k, r);
  }
  return r;
}
const DIR_VIEW: Record<string, View> = { east: 'side', west: 'side', south: 'front', 'south-east': 'front', 'south-west': 'front', north: 'back', 'north-east': 'back', 'north-west': 'back' };
function generated(key: string): SpriteTex | undefined {
  if (FLORA[key]) return fromPainted(FLORA[key]());
  const arch = archPaint(key);
  if (arch) return fromPainted(arch, 1 / arch.color.height);
  const b = beastFrames(key);
  if (b) return b.idle[0];
  const [hk, dir] = key.split('/');
  const h = heroFrames(hk);
  if (h) return (h[(dir ?? 'south') as 'south'] ?? h[DIR_VIEW[dir ?? 'south'] ?? 'front'])!.idle[0];
  return undefined;
}
/** Paint everything up-front, yielding between items so the loading bar animates. */
export async function paintAll(onProgress: (f: number) => void): Promise<void> {
  await loadCutouts(BASE);
  const jobs: (() => unknown)[] = [...Object.keys(ART).map((id) => () => beastFrames(id)), ...Object.keys(HUMANS).map((k) => () => heroFrames(k)), ...Object.keys(FLORA).map((k) => () => sprite(k))];
  for (let i = 0; i < jobs.length; i++) { jobs[i](); onProgress((i + 1) / jobs.length); await new Promise((r) => setTimeout(r, 0)); }
}
/** Data URL of a species idle frame, for DOM (title parade, cards). */
const urls = new Map<string, string>();
export function spriteURL(key: string, scale = 3): string {
  const hit = urls.get(key + scale);
  if (hit) return hit;
  const st = sprite(key), c = document.createElement('canvas');
  c.width = st.w * scale; c.height = st.h * scale;
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(st.canvas, 0, 0, c.width, c.height);
  const u = c.toDataURL(); urls.set(key + scale, u);
  return u;
}
