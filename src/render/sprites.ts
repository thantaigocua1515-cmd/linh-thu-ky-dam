import * as THREE from 'three';

export interface SpriteTex { tex: THREE.Texture; aspect: number; w: number; h: number; canvas: HTMLCanvasElement }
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
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 127) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return c;
  // Feet sit on the canvas bottom (1px left for the outline) so billboards touch the ground.
  const p = 3, cw = x1 - x0 + 1 + p * 2, ch = y1 - y0 + 1 + p + 1;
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
  const strips = new Map<string, { e: AnimEntry; img: HTMLImageElement }>();
  await Promise.all(Object.entries(man).map(([key, e]) => new Promise<void>((res) => {
    const img = new Image();
    img.onload = () => { strips.set(key, { e, img }); res(); };
    img.onerror = () => res();
    img.src = BASE + 'anim/' + e.file;
  })));
  // Per strip: union opaque bbox across frames. Per subject: shared content height so every clip keeps one pixel scale.
  const box = new Map<string, { x0: number; x1: number; y0: number; y1: number }>();
  const subjH = new Map<string, number>();
  for (const [key, { e, img }] of strips) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let x0 = e.w, x1 = -1, y0 = e.h, y1 = -1;
    for (let y = 0; y < e.h; y++) for (let x = 0; x < img.width; x++) if (d[(y * img.width + x) * 4 + 3] > 127) {
      const fx = x % e.w; if (fx < x0) x0 = fx; if (fx > x1) x1 = fx; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) { x0 = 0; x1 = e.w - 1; y0 = 0; y1 = e.h - 1; }
    box.set(key, { x0, x1, y0, y1 });
    const sub = key.split('/')[0];
    subjH.set(sub, Math.max(subjH.get(sub) ?? 0, y1 - y0 + 1));
  }
  for (const [key, { e, img }] of strips) {
    const b = box.get(key)!, ch = subjH.get(key.split('/')[0])! + 4, cw = b.x1 - b.x0 + 1 + 6, bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
    const frames: SpriteTex[] = [];
    for (let i = 0; i < e.frames; i++) {
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      c.getContext('2d')!.drawImage(img, i * e.w + b.x0, b.y0, bw, bh, 3, ch - 1 - bh, bw, bh);
      frames.push(make(c));
    }
    anims.set(key, frames);
  }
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
