/** Skeletal cutout rig for the PixelLab hero sprites: a smooth bone-weighted displacement field (hip, spine, head, legs, arms, cloth, hair) warps each of the 8 source directions into idle / walk / attack frames. Nearest sampling keeps the original pixel grid crisp. */
import { paint, type Painted, type Part, type RGB } from './painter';
import { Ctx, R, type Mode, type Pose, type V } from './rig';

export const CUT_DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const;
export type Dir = (typeof CUT_DIRS)[number];
/** Screen-space facing: x (+right) and toward-camera components. */
const DX: Record<Dir, number> = { south: 0, 'south-east': 0.7, east: 1, 'north-east': 0.7, north: 0, 'north-west': -0.7, west: -1, 'south-west': -0.7 };
const FRONT: Record<Dir, number> = { south: 1, 'south-east': 0.7, east: 0, 'north-east': -0.7, north: -1, 'north-west': -0.7, west: 0, 'south-west': 0.7 };
const NF: Record<Mode, number> = { idle: 4, move: 8, atk: 5 };

interface Rig { skirt: boolean; hair: number }
export const CUT_RIG: Record<string, Rig> = { hero_nam: { skirt: false, hair: 0.6 }, hero_nu: { skirt: true, hair: 1 } };

interface Src { d: Uint8ClampedArray; W: number; H: number; x0: number; y0: number; x1: number; y1: number; cx: number; legCx: number; hw: number; neck: number; sh: number; hip: number; armEnd: number }
const SRC = new Map<string, Src>();
export const hasCut = (key: string): boolean => SRC.has(key + '/south');

export async function loadCutouts(base: string): Promise<void> {
  await Promise.all(Object.keys(CUT_RIG).flatMap((k) => CUT_DIRS.map(async (dir) => {
    const img = new Image();
    img.src = `${base}${k}/${dir}.png`;
    try { await img.decode(); } catch { return; }
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
    SRC.set(k + '/' + dir, analyse(g.getImageData(0, 0, c.width, c.height)));
  })));
}

function analyse(im: ImageData): Src {
  const { width: W, height: H, data: d } = im;
  const op = (x: number, y: number) => d[(y * W + x) * 4 + 3] > 24;
  let x0 = W, y0 = H, x1 = -1, y1 = -1, sx = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (op(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; n++; }
  const h = y1 - y0 + 1, at = (f: number) => Math.round(y0 + f * h);
  let lx = 0, ln = 0;
  for (let y = at(0.8); y <= at(0.97); y++) for (let x = 0; x < W; x++) if (op(x, y)) { lx += x; ln++; }
  let a = W, b = -1;
  for (let x = 0; x < W; x++) if (op(x, at(0.5))) { a = Math.min(a, x); b = Math.max(b, x); }
  return { d, W, H, x0, y0, x1, y1, cx: sx / n, legCx: ln ? lx / ln : sx / n, hw: Math.max(4, (b - a) / 2), neck: at(0.31), sh: at(0.36), hip: at(0.58), armEnd: at(0.72) };
}

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ATK = [0, -0.6, 1, 0.7, 0.25];

interface Motion { bob: number; head: V; lean: number; legs: [number, number]; stride: number; lift: number; arms: [number, number]; armAmp: number; cloth: number; clothAmp: number; thrust: number; raise: number }
function motion(pose: Pose, dir: Dir, ride?: number): Motion {
  const p = pose.p, sg = Math.sign(DX[dir]);
  const m: Motion = { bob: 0, head: [0, 0], lean: 0, legs: [p, p + Math.PI], stride: 0, lift: 0, arms: [p + Math.PI, p], armAmp: 0, cloth: p, clothAmp: 0.35, thrust: 0, raise: 0 };
  if (ride !== undefined) {
    m.bob = Math.sin(p * 2 - 0.7) * 0.9 * ride; m.head = [0, Math.sin(p * 2 - 1.4) * 0.6 * ride]; m.lean = sg * (0.04 + 0.05 * ride); m.cloth = p * 2; m.clothAmp = 0.5 + ride;
  } else if (pose.mode === 'idle') {
    const br = Math.sin(p) * 0.5 + 0.5;
    m.bob = -br * 0.9; m.head = [0, -(Math.sin(p - 0.6) * 0.5 + 0.5) * 0.4];
  } else if (pose.mode === 'move') {
    m.bob = -Math.abs(Math.sin(p)) * 1.3 + 0.4; m.head = [0, -Math.abs(Math.sin(p - 0.5)) * 0.5]; m.lean = sg * 0.045;
    m.stride = 2.6 * Math.abs(DX[dir]) + 0.6; m.lift = 2.4; m.armAmp = 1.2; m.clothAmp = 1.2;
  } else {
    const k = ATK[Math.min(4, Math.floor(pose.t * 5))];
    m.lean = sg * 0.08 * k; m.bob = k < 0 ? 1.1 : -0.6 * k; m.head = [sg * k * 0.6, 0];
    m.thrust = Math.max(0, k) * 3.2; m.raise = Math.max(0, k) * 4 * (1 - Math.abs(DX[dir]) * 0.6); m.clothAmp = 0.9; m.cloth = pose.t * 6;
  }
  return m;
}

/** Warp one source direction by `pose`. `crop` drops source rows below that y (rider upper body). */
function warp(s: Src, rig: Rig, dir: Dir, m: Motion, crop = Infinity): Uint8ClampedArray {
  const { W, H, d } = s, out = new Uint8ClampedArray(W * H * 4);
  const sg = Math.sign(DX[dir]), side = Math.abs(DX[dir]), core = s.hw * 0.62;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const top = 1 - ss(s.hip, s.y1, y), wl = ss(s.hip, s.y1, y), wh = 1 - ss(s.neck - 2, s.neck + 2, y);
    let dx = m.lean * Math.max(0, s.hip - y) * top + m.head[0] * wh, dy = m.bob * top + m.head[1] * wh;
    // legs: split by x around the leg centre; side views split near/far by facing
    const wr = ss(s.legCx - 1.5, s.legCx + 1.5, x), ph = side > 0.9 && sg < 0 ? [m.legs[1], m.legs[0]] : m.legs;
    for (const [w, a] of [[1 - wr, ph[0]], [wr, ph[1]]] as const) {
      const lift = Math.max(0, Math.sin(a)) * m.lift, st = Math.cos(a) * m.stride;
      const wf = rig.skirt ? ss(s.y1 - 7, s.y1 - 2, y) * 0.6 : wl;
      dy -= lift * wf * w; dx += st * wf * w * (side > 0.3 ? sg : 0.35);
    }
    // arms: outer columns between shoulder and wrist swing opposite the legs
    const band = ss(s.sh, s.sh + 3, y) * (1 - ss(s.armEnd, s.armEnd + 3, y)), off = x - s.cx;
    const wa = band * ss(core, core + 2, Math.abs(off)), reach = ss(s.sh, s.armEnd, y);
    if (m.armAmp) { const a = off < 0 ? m.arms[0] : m.arms[1]; dy -= Math.max(0, Math.sin(a)) * m.armAmp * wa * reach; dx += Math.sin(a) * m.armAmp * 0.8 * reach * band * side * sg * (1 - ss(0, 3, Math.abs(off) - core)); }
    if (m.raise) dy -= m.raise * reach * band * ss(core, core + 2, off * (sg || 1));
    if (m.thrust) dx += sg * m.thrust * reach * band * ss(-1, 2, off * sg);
    // cloth hem + trailing hair / scarf
    const hem = ss(s.hip, s.y1, y);
    dx += Math.sin(m.cloth - (y - s.hip) * 0.18) * m.clothAmp * (rig.skirt ? 1.1 : 0.45) * hem;
    const trail = ss(s.y0 + 4, s.neck, y) * (1 - ss(s.hip, s.hip + 6, y)) * ss(core * 1.05, core * 1.05 + 3, Math.abs(off));
    dx += (Math.sin(m.cloth - 1.2) * 0.6 - sg * 0.4) * m.clothAmp * rig.hair * trail;
    const ux = Math.floor(x + 0.5 - dx), uy = Math.floor(y + 0.5 - dy);
    if (ux < 0 || uy < 0 || ux >= W || uy >= H || uy > crop) continue;
    const i = (uy * W + ux) * 4, o = (y * W + x) * 4;
    if (d[i + 3] <= 24) continue;
    out[o] = d[i]; out[o + 1] = d[i + 1]; out[o + 2] = d[i + 2]; out[o + 3] = 255;
  }
  return out;
}

const toCanvas = (buf: Uint8ClampedArray, W: number, H: number): HTMLCanvasElement => {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d')!.putImageData(new ImageData(buf as Uint8ClampedArray<ArrayBuffer>, W, H), 0, 0);
  return c;
};
const TALIS = R('#ffe9a0', 3, 0.3), SEAL = R('#d83a2a', 2);

/** Hand position used for the talisman. */
function handAt(s: Src, dir: Dir, m: Motion): V {
  const sg = Math.sign(DX[dir]);
  return Math.abs(DX[dir]) > 0.3 ? [s.cx + sg * (s.hw + 1 + m.thrust), s.armEnd - 4] : [s.cx + s.hw + 0.5, s.armEnd - 2 - m.raise];
}

export function cutFrames(key: string, dir: Dir, mode: Mode): Painted[] {
  const s = SRC.get(key + '/' + dir)!, rig = CUT_RIG[key], out: Painted[] = [];
  for (let i = 0, n = NF[mode]; i < n; i++) {
    const pose: Pose = { mode, t: i / n, p: (i / n) * Math.PI * 2 }, m = motion(pose, dir);
    const color = toCanvas(warp(s, rig, dir, m), s.W, s.H);
    let glow: HTMLCanvasElement | null = null;
    if (mode === 'atk' && pose.t > 0.25) {
      const h = handAt(s, dir, m), c = new Ctx(1), sg = DX[dir] < -0.3 ? -1 : 1, z = FRONT[dir] < -0.3 ? 0 : 9;
      c.P([[h[0], h[1] - 4], [h[0] + 4 * sg, h[1] - 4], [h[0] + 4 * sg, h[1] + 3], [h[0], h[1] + 3]], 0.2, TALIS, z, { glow: 0.9, bevel: 1, line: false });
      c.C([h[0] + 1.4 * sg, h[1] - 2], [h[0] + 2.8 * sg, h[1] + 1.5], 0.45, 0.45, SEAL, z + 0.1, { flat: true, line: false, glow: 0.6 });
      const t = paint(s.W, s.H, c.parts);
      const g = color.getContext('2d')!;
      if (z > 0) g.drawImage(t.color, 0, 0); else { g.globalCompositeOperation = 'destination-over'; g.drawImage(t.color, 0, 0); g.globalCompositeOperation = 'source-over'; }
      glow = t.glow;
    }
    out.push({ color, glow });
  }
  return out;
}

const hexOf = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
/** Most common opaque colour in source rows [ya, yb], ignoring near-black outline pixels. */
function common(s: Src, ya: number, yb: number): string {
  const n = new Map<number, number>();
  for (let y = Math.max(0, Math.round(ya)); y <= Math.min(s.H - 1, Math.round(yb)); y++) for (let x = 0; x < s.W; x++) {
    const i = (y * s.W + x) * 4;
    if (s.d[i + 3] <= 24 || s.d[i] + s.d[i + 1] + s.d[i + 2] < 90) continue;
    const k = (s.d[i] << 16) | (s.d[i + 1] << 8) | s.d[i + 2];
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  let best = 0x403040, bn = 0;
  for (const [k, v] of n) if (v > bn) { bn = v; best = k; }
  return hexOf([best >> 16, (best >> 8) & 255, best & 255]);
}

export interface Rider { canvas: HTMLCanvasElement; ox: number; oy: number; hand: V; parts: Part[] }
/** Rider for mount composites: east-facing upper body warped by the mount gait, plus a painted near leg straddling the flank. */
export function cutRider(key: string, pose: Pose, speed: number, seat: V): Rider {
  const s = SRC.get(key + '/east')!, rig = CUT_RIG[key], m = motion(pose, 'east', speed);
  const buf = warp(s, rig, 'east', m, s.hip + 1);
  const ox = Math.round(seat[0] - s.legCx), oy = Math.round(seat[1] - 0.8 - s.hip + m.bob);
  // reins hand: frontmost pixel a few rows above the hip
  const hy = Math.round(s.hip - 4); let hx = s.cx;
  for (let x = s.W - 1; x >= 0; x--) if (buf[(hy * s.W + x) * 4 + 3]) { hx = x; break; }
  const h = s.y1 - s.y0;
  const pants = R(common(s, s.y0 + h * 0.76, s.y0 + h * 0.9), 4, 0.4), boots = R(common(s, s.y1 - 3, s.y1), 3, 0.35), robe = R(common(s, s.hip - 5, s.hip), 5, 0.45);
  const c = new Ctx(1), hp: V = [seat[0] + 1, seat[1] - 0.5], knee: V = [hp[0] + 5.5, hp[1] + 4.5], foot: V = [knee[0] - 1.5 + Math.sin(pose.p * 2) * 0.5 * speed, knee[1] + 9];
  if (rig.skirt) c.P([[hp[0] - 6, hp[1] - 1], [hp[0] + 6, hp[1] - 1], [knee[0] + 3.5, knee[1] + 3 + Math.sin(pose.p * 2) * speed], [knee[0] - 5, knee[1] + 4.5]], 1.2, robe, 6.6, { bevel: 2, group: 40 });
  else c.C(hp, knee, 3.6, 3, pants, 6.6, { group: 40, bevel: 2 });
  c.C(knee, foot, 2.5, 2.1, pants, 6.61, { group: 40, bevel: 1.5 });
  c.E([foot[0] + 1.2, foot[1] + 0.8], 3, 1.8, 0, boots, 6.62, { bevel: 1 });
  return { canvas: toCanvas(buf, s.W, s.H), ox, oy, hand: [ox + hx, oy + hy], parts: c.parts };
}

/** Composite a rider canvas over a painted mount frame, masking any glow it covers. */
export function blitRider(p: Painted, r: Rider): void {
  p.color.getContext('2d')!.drawImage(r.canvas, r.ox, r.oy);
  if (p.glow) {
    const g = p.glow.getContext('2d')!;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.drawImage(r.canvas, r.ox, r.oy); g.restore();
  }
}
