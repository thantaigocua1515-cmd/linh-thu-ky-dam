/** Code-painted xianxia architecture & props (3/4 front view, pixel units, y down). One world unit = ARCH_PPU px. */
import { paint, ellipse, capsule, tube, poly, union, bez, hash, type Part, type Painted, type RGB } from './painter';
import { R } from './rig';

export const ARCH_PPU = 20;
const U = ARCH_PPU;
type Shape = { sdf: Part['sdf']; bb: Part['bb'] };
type V2 = [number, number];
const P = (s: Shape, z: number, ramp: RGB[], o: Partial<Part> = {}): Part => ({ ...s, z, ramp, ...o });
const box = (x0: number, y0: number, x1: number, y1: number, r = 0): Shape => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], r);
const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const grain = (sd: number, f = 0.35, c = 2) => (x: number, y: number) => (hash(Math.floor(x / c), Math.floor(y / c), sd) - 0.5) * f;

const STONE = R('#a49c8c', 5, 0.55, 18), STONE_D = R('#7a7468', 5, 0.5, 20), JADE = R('#5fbf9a', 5, 0.6, 26);
const LACQ = R('#b02a28', 5, 0.55, 24), WOOD = R('#7a4426', 5, 0.5, 22), WOOD_D = R('#4a2a1c', 5, 0.45, 20);
const GOLD = R('#e0a840', 5, 0.6, 30), PAPER = R('#ffe2a0', 4, 0.35, 20);
const brick = (sd: number, bw = 8, bh = 4) => (x: number, y: number) => {
  const row = Math.floor(y / bh), off = (row & 1) * (bw / 2);
  if (y % bh < 1 || (x + off) % bw < 1) return -2.6;
  return (hash(Math.floor((x + off) / bw), row, sd) - 0.5) * 1.2 + (y % bh < 2 ? 0.35 : 0);
};
const planksV = (pw = 5) => (x: number, y: number) => (x % pw < 1 ? -2.2 : (hash(Math.floor(x / pw), Math.floor(y / 6), 3) - 0.5) * 0.8);
const lattice = (cx: number, cy: number) => (x: number, y: number) => {
  const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
  return (Math.floor(dx) % 3 === 0 || Math.floor(dy) % 3 === 0 || Math.abs(dx - dy) < 0.7) ? -4 : 0.4;
};
const flip = (pts: V2[], cx: number): V2[] => pts.map(([x, y]) => [cx * 2 - x, y] as V2).reverse();

/** Paper lantern hanging from (x,y): string, ribbed red body, gold caps, tassel; glows for bloom. */
function hangLantern(parts: Part[], x: number, y: number, s: number, z: number, body = LACQ, glow = 0.75): void {
  parts.push(P(capsule(x, y, x, y + s * 0.8, 0.5), z, WOOD_D, { flat: true, line: false }));
  const cy = y + s * 0.8 + s * 1.1;
  parts.push(P(ellipse(x, cy, s * 0.95, s * 1.1), z + 0.02, body, { glow, bevel: s * 0.6, pat: (px) => (Math.abs((px - x) % (s * 0.6)) < 0.6 ? -1.6 : 0.3), spec: 0.6 }));
  parts.push(P(box(x - s * 0.55, cy - s * 1.15, x + s * 0.55, cy - s * 0.85), z + 0.03, GOLD, { flat: true }));
  parts.push(P(box(x - s * 0.55, cy + s * 0.85, x + s * 0.55, cy + s * 1.15), z + 0.03, GOLD, { flat: true }));
  parts.push(P(capsule(x, cy + s * 1.15, x, cy + s * 2.1, 0.9, 0.4), z + 0.01, R('#d83a2a'), { flat: true }));
}

/** Upswept hip roof with tile channels, white fascia, curled ridge-end ornaments. Returns the ridge y. */
function roof(parts: Part[], cx: number, yE: number, halfW: number, height: number, ramp: RGB[], z: number, ornate: boolean): number {
  const yR = yE - height, rHalf = halfW * 0.42, lift = Math.min(14, height * 0.45);
  const tipL: V2 = [cx - halfW, yE - lift], tipR: V2 = [cx + halfW, yE - lift];
  const eaveL = bez(tipL, [cx - halfW * 0.62, yE + 3], [cx, yE + 2], 10);
  const eaveR = flip(eaveL, cx);
  const sideR = bez(tipR, [cx + halfW * 0.6, yE - height * 0.35], [cx + rHalf, yR], 8);
  const sideL = flip(sideR, cx);
  const outline: V2[] = [...eaveL, ...eaveR.slice(1), ...sideR.slice(1), ...sideL.slice(1)];
  const ch = 3.2;
  parts.push(P(poly(outline), z, ramp, {
    bevel: 7, group: 40 + z,
    pat: (x, y) => {
      const t = (y - yR) / height, hw = rHalf + (halfW - rHalf) * Math.max(0, t);
      const u = (x - cx) / Math.max(1, hw), sx = u * (halfW / ch);
      const row = (y - yR) % 5.5 < 1.1 ? -2.2 : 0;
      const groove = Math.cos(sx * Math.PI * 2) > 0.55 ? -1.4 : Math.cos(sx * Math.PI * 2) < -0.7 ? 0.9 : 0;
      const hip = Math.abs(u) > 0.82 ? -0.6 : 0;
      return row + groove + hip + (hash(Math.floor(x / 3), Math.floor((y - yR) / 5.5), 9) - 0.5) * 0.6;
    },
  }));
  const fascia = [...eaveL, ...eaveR.slice(1)];
  parts.push(P(tube(fascia, fascia.map(() => 1.9)), z + 0.3, R('#f2ead8', 4, 0.4, 14), { bevel: 1.5, pat: (x) => (Math.floor(x) % 4 === 0 ? -1.5 : 0) }));
  parts.push(P(tube(fascia.map(([x, y]) => [x, y + 2.4] as V2), fascia.map(() => 1.2)), z + 0.25, WOOD_D, { flat: true }));
  parts.push(P(capsule(cx - rHalf, yR, cx + rHalf, yR, 2.6), z + 0.4, ramp.map((c) => c.map((v) => v * 0.75) as RGB), { bevel: 2, spec: 0.5 }));
  for (const sx of [-1, 1]) {
    const bx = cx + sx * rHalf;
    const curl = bez([bx, yR], [bx + sx * 5, yR - 9], [bx - sx * 2, yR - 10], 6);
    parts.push(P(tube(curl, curl.map((_, k) => 2.6 - k * 0.3)), z + 0.45, ornate ? GOLD : ramp, { bevel: 1.5, spec: 0.8 }));
    const hip = bez([bx, yR + 1], [cx + sx * halfW * 0.7, yE - height * 0.3], [sx < 0 ? tipL[0] : tipR[0], (sx < 0 ? tipL[1] : tipR[1]) - 2], 7);
    parts.push(P(tube(hip, hip.map(() => 1.6)), z + 0.35, ramp.map((c) => c.map((v) => v * 0.82) as RGB), { bevel: 1.2 }));
    const tip = sx < 0 ? tipL : tipR;
    parts.push(P(tube(bez(tip, [tip[0] + sx * 3, tip[1] - 2], [tip[0] + sx * 2, tip[1] - 6], 4), [2, 1.6, 1.2, 0.8, 0.6]), z + 0.5, GOLD, { spec: 0.8 }));
  }
  if (ornate) {
    parts.push(P(ellipse(cx, yR - 6, 4, 4), z + 0.6, R('#7affd0', 5, 0.6, 20), { glow: 1, spec: 1 }));
    for (const sx of [-1, 1]) {
      const fl = bez([cx, yR - 2], [cx + sx * 6, yR - 4], [cx + sx * 8, yR - 11], 5);
      parts.push(P(tube(fl, [1.8, 1.4, 1.1, 0.8, 0.5, 0.3]), z + 0.55, GOLD, { glow: 0.5 }));
    }
  }
  return yR;
}

interface StoreyOpt { w: number; h: number; roofH: number; eave: number; roofRamp: RGB[]; wall: RGB[]; ornate: boolean; door: boolean; sign: boolean; seed: number }
/** One storey: plastered wall with lacquer columns, beams, lattice windows (glow), door, plaque, eave lanterns, roof on top. */
function storey(parts: Part[], cx: number, baseY: number, o: StoreyOpt, z: number): number {
  const hw = (o.w / 2) * U, wy0 = baseY - o.h * U, wy1 = baseY;
  parts.push(P(box(cx - hw, wy0, cx + hw, wy1), z, o.wall, { bevel: 4, pat: (x, y) => (y < wy0 + 0.45 * U ? -3 : 0) + grain(o.seed, 0.5)(x, y) }));
  for (const t of [-1, -1 / 3, 1 / 3, 1]) {
    const x = cx + hw * t, edge = Math.abs(t) === 1;
    parts.push(P(capsule(x, wy0, x, wy1, edge ? 3.2 : 1.6), z + 0.3, edge ? LACQ : WOOD, { bevel: 2, spec: edge ? 0.5 : 0, pat: (_x, y) => (y < wy0 + 0.45 * U ? -2 : 0) }));
  }
  parts.push(P(box(cx - hw - 2, wy0, cx + hw + 2, wy0 + 5), z + 0.35, WOOD, { bevel: 2, pat: (x) => (Math.floor(x) % 6 === 0 ? -1.4 : 0) }));
  parts.push(P(box(cx - hw - 2, wy0 + 5, cx + hw + 2, wy0 + 7), z + 0.34, R('#2f7a6a'), { flat: true, pat: (x) => ((Math.floor(x / 3) & 1) ? 0.6 : -0.4) }));
  parts.push(P(box(cx - hw, wy1 - o.h * U * 0.36, cx + hw, wy1 - o.h * U * 0.36 + 3), z + 0.32, WOOD, { bevel: 1 }));
  const winW = Math.min(0.85, o.w * 0.15) * U, winH = Math.min(0.75, o.h * 0.3) * U, wcy = wy1 - o.h * U * 0.62;
  const wins = o.door ? [-1, 1] : [-1, 0, 1];
  for (const s of wins) {
    const wx = cx + s * (o.door ? o.w * 0.3 : o.w * 0.3) * U;
    parts.push(P(box(wx - winW / 2 - 2, wcy - winH / 2 - 2, wx + winW / 2 + 2, wcy + winH / 2 + 2, 0.5), z + 0.4, WOOD_D, { bevel: 1.5 }));
    parts.push(P(o.door || s !== 0 ? box(wx - winW / 2, wcy - winH / 2, wx + winW / 2, wcy + winH / 2) : ellipse(wx, wcy, winW / 2, winH / 2), z + 0.42, PAPER, { glow: 0.9, flat: true, pat: lattice(wx, wcy), dither: 0.2 }));
  }
  if (o.door) {
    const dw = 0.55 * U, dh = Math.min(1.6, o.h * 0.68) * U;
    parts.push(P(box(cx - dw - 3, wy1 - dh - 4, cx + dw + 3, wy1), z + 0.4, LACQ, { bevel: 2 }));
    parts.push(P(box(cx - dw, wy1 - dh, cx + dw, wy1), z + 0.45, WOOD_D, { pat: (x, y) => (Math.abs(x - cx) < 0.8 ? -3 : planksV(4)(x, y)), bevel: 2 }));
    for (const sx of [-1, 1]) parts.push(P(ellipse(cx + sx * 3.5, wy1 - dh * 0.5, 1.6, 1.6), z + 0.5, GOLD, { spec: 1 }));
    for (const sx of [-1, 1]) parts.push(P(box(cx + sx * (dw + 6) - 2.5, wy1 - dh + 2, cx + sx * (dw + 6) + 2.5, wy1 - dh * 0.25), z + 0.44, R('#e8c24a', 4, 0.4), { flat: true, pat: (_x, y) => ((Math.floor(y) % 4 === 0) ? -3.5 : 0) }));
    if (o.sign) {
      const sy = wy1 - dh - 10;
      parts.push(P(box(cx - 11, sy - 6, cx + 11, sy + 5, 1), z + 0.6, GOLD, { bevel: 2, spec: 0.6 }));
      parts.push(P(box(cx - 9, sy - 4, cx + 9, sy + 3), z + 0.62, R('#20303a', 4, 0.4), { glow: 0.35, flat: true, pat: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), o.seed) > 0.55 && Math.abs(y - sy) < 2.5 ? 5 : 0) }));
    }
  }
  const halfW = hw + o.eave * U, yE = wy0 + 0.3 * U;
  const yR = roof(parts, cx, yE, halfW, o.roofH * U, o.roofRamp, z + 1, o.ornate);
  for (const sx of [-1, 1]) hangLantern(parts, cx + sx * (halfW - 4), yE - Math.min(14, o.roofH * U * 0.45) + 2, 3, z + 1.6);
  return yR;
}

export function house(w: number, d: number, h: number, roofCol: string, seed = 1, tier = 1, ornate = false): Painted {
  const eave = 1.0, roofH = Math.min(h * 0.7 + 0.5, 2.2), pl = 0.55;
  const W = Math.ceil((w + eave * 2 + 1.2) * U), H = Math.ceil((pl + h + roofH + 0.9 + (tier > 1 ? h * 0.7 + roofH * 0.9 : 0) + d * 0.08) * U);
  const cx = W / 2, gy = H - 2, parts: Part[] = [];
  const roofRamp = R(roofCol, 5, 0.6, 28), wall = R(['#efe2c6', '#e8d8b8', '#f2e8d4'][seed % 3], 5, 0.3, 14);
  const pw = (w / 2 + 0.35) * U;
  parts.push(P(box(cx - pw, gy - pl * U, cx + pw, gy), 3, STONE, { pat: brick(seed), bevel: 2 }));
  parts.push(P(box(cx - pw - 2, gy - pl * U - 3, cx + pw + 2, gy - pl * U + 1), 3.1, R('#c4bcaa', 4, 0.4), { flat: true, pat: (x) => (Math.floor(x) % 10 === 0 ? -2 : 0.3) }));
  for (let i = 0; i < 3; i++) parts.push(P(box(cx - 0.75 * U - i * 2, gy - pl * U + i * (pl * U / 3), cx + 0.75 * U + i * 2, gy - pl * U + (i + 1) * (pl * U / 3)), 3.5 + i * 0.01, STONE, { pat: (_x, y) => ((Math.floor(y) % 3) === 0 ? 0.9 : -0.2), bevel: 1 }));
  const yR = storey(parts, cx, gy - pl * U, { w, h, roofH, eave, roofRamp, wall, ornate: ornate && tier === 1, door: true, sign: true, seed }, 1);
  if (tier > 1) storey(parts, cx, yR + roofH * U * 0.55, { w: w * 0.62, h: h * 0.62, roofH: roofH * 0.85, eave: eave * 0.8, roofRamp, wall, ornate, door: false, sign: false, seed: seed + 7 }, 4);
  // potted plants & barrel props by the door
  const r = rnd(seed * 31);
  for (const sx of [-1, 1]) {
    const px = cx + sx * (w * 0.42) * U;
    if (r() < 0.6) {
      parts.push(P(ellipse(px, gy - 5, 5, 5), 5, R('#3a6a8a', 5, 0.5), { spec: 0.8, pat: (_x, y) => (Math.abs(y - (gy - 6)) < 1 ? 2 : 0) }));
      for (let k = 0; k < 4; k++) parts.push(P(ellipse(px + (k - 1.5) * 2.5, gy - 12 - (k & 1) * 3, 3.5, 2.6, (k - 1.5) * 0.4), 5.1 - k * 0.01, R('#4a9a4a'), { pat: grain(k, 0.6), group: 9 }));
    } else {
      parts.push(P(ellipse(px, gy - 6, 4.5, 6), 5, WOOD, { pat: (_x, y) => (Math.abs(((y - gy) % 5)) < 1 ? -2 : 0), bevel: 3 }));
    }
  }
  return paint(W, H, parts);
}

export function pavilion(): Painted {
  const W = 7.5 * U, H = 6.4 * U, cx = W / 2, gy = H - 2, parts: Part[] = [];
  parts.push(P(ellipse(cx, gy - 6, 2.6 * U, 8), 2, STONE, { pat: brick(4, 10, 4), bevel: 3 }));
  for (const sx of [-1, -0.33, 0.33, 1]) {
    const x = cx + sx * 2.1 * U, back = Math.abs(sx) < 0.5;
    parts.push(P(capsule(x, gy - 10, x, gy - 3.2 * U, 2.8), back ? 1 : 3, LACQ, { bevel: 2, spec: 0.5, bias: back ? -0.2 : 0 }));
  }
  for (let i = 0; i < 9; i++) { const x = cx - 2.2 * U + i * 0.55 * U; parts.push(P(capsule(x, gy - 12, x, gy - 22, 1.1), 3.2, LACQ, { flat: true })); }
  parts.push(P(box(cx - 2.3 * U, gy - 23, cx + 2.3 * U, gy - 20.5), 3.3, LACQ, { bevel: 1 }));
  roof(parts, cx, gy - 3.2 * U, 3.3 * U, 2.2 * U, R('#2f6a5a', 5, 0.6, 28), 5, true);
  hangLantern(parts, cx, gy - 3.2 * U + 2, 4, 6, R('#ffd36a', 5, 0.45, 20), 0.9);
  return paint(W, H, parts);
}

export function stall(cloth: string, seed = 1): Painted {
  const W = 3.6 * U, H = 3.4 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], c = R(cloth, 5, 0.55, 26);
  for (const sx of [-1, 1]) parts.push(P(capsule(cx + sx * 1.4 * U, gy, cx + sx * 1.4 * U, gy - 2.6 * U, 1.8), 1, WOOD, { bevel: 1.5 }));
  parts.push(P(box(cx - 1.5 * U, gy - 0.95 * U, cx + 1.5 * U, gy - 0.75 * U), 2.2, WOOD, { bevel: 1, spec: 0.3 }));
  const drape: Shape = union([box(cx - 1.45 * U, gy - 0.78 * U, cx + 1.45 * U, gy - 0.3 * U), ...Array.from({ length: 6 }, (_, i) => ellipse(cx - 1.2 * U + i * 0.48 * U, gy - 0.3 * U, 0.26 * U, 0.16 * U))]);
  parts.push(P(drape, 2.1, c, { bevel: 3, pat: (x) => (Math.floor(x - cx + 100) % 8 < 1 ? -1.8 : 0) }));
  parts.push(P(ellipse(cx, gy - 0.55 * U, 4, 4), 2.3, GOLD, { glow: 0.3, spec: 1 }));
  const r = rnd(seed * 7 + 3);
  for (let i = 0; i < 5; i++) {
    const x = cx - 1.15 * U + i * 0.58 * U, kind = Math.floor(r() * 3);
    if (kind === 0) parts.push(P(ellipse(x, gy - 1.12 * U, 4, 5), 2.5, R(['#5fe0a0', '#c45cff', '#ff7a4a'][i % 3], 5, 0.6), { glow: 0.6, spec: 1 }));
    else if (kind === 1) parts.push(P(ellipse(x, gy - 1.1 * U, 4.5, 3.6), 2.5, R('#f6ecd8', 5, 0.4), { spec: 0.8, pat: grain(i, 0.8) }));
    else parts.push(P(capsule(x - 4, gy - 1.05 * U, x + 4, gy - 1.05 * U, 2.4), 2.5, R('#e8d8a8', 4, 0.4), { pat: (px) => (Math.abs(px - x) < 1 ? -3 : 0) }));
  }
  const ay = gy - 2.55 * U;
  const awn: Shape = union([poly([[cx - 1.85 * U, ay + 0.5 * U], [cx - 1.3 * U, ay - 0.2 * U], [cx + 1.3 * U, ay - 0.2 * U], [cx + 1.85 * U, ay + 0.5 * U]]), ...Array.from({ length: 8 }, (_, i) => ellipse(cx - 1.65 * U + i * 0.47 * U, ay + 0.5 * U, 0.24 * U, 0.15 * U))]);
  parts.push(P(awn, 4, c, { bevel: 4, alt: (x) => ((Math.floor((x - cx + 200) / (0.47 * U)) & 1) ? R('#f4ead2', 5, 0.4) : null) }));
  hangLantern(parts, cx + 1.7 * U, ay + 0.55 * U, 2.6, 4.5);
  return paint(W, H, parts);
}

/** Stone garden lantern with a glowing chamber tinted by `col`. */
export function stoneLantern(col: string): Painted {
  const W = 1.6 * U, H = 3.2 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], lit = R(col, 5, 0.5, 20);
  parts.push(P(ellipse(cx, gy - 3, 0.62 * U, 4), 1, STONE_D, { pat: grain(1, 0.8) }));
  parts.push(P(poly([[cx - 0.22 * U, gy - 4], [cx + 0.22 * U, gy - 4], [cx + 0.15 * U, gy - 1.6 * U], [cx - 0.15 * U, gy - 1.6 * U]]), 2, STONE, { pat: grain(2, 0.7), bevel: 3 }));
  parts.push(P(ellipse(cx, gy - 1.65 * U, 0.5 * U, 3.2), 2.2, STONE, { bevel: 2 }));
  parts.push(P(box(cx - 0.36 * U, gy - 2.3 * U, cx + 0.36 * U, gy - 1.68 * U, 1), 2.3, STONE_D, { bevel: 2 }));
  parts.push(P(box(cx - 0.22 * U, gy - 2.2 * U, cx + 0.22 * U, gy - 1.78 * U), 2.4, lit, { glow: 1, flat: true, pat: (x) => (Math.abs(x - cx) < 0.8 ? -2 : 1) }));
  parts.push(P(poly(bez([cx - 0.7 * U, gy - 2.25 * U], [cx, gy - 2.25 * U - 2], [cx + 0.7 * U, gy - 2.25 * U], 6).concat([[cx + 0.08 * U, gy - 2.85 * U], [cx - 0.08 * U, gy - 2.85 * U]])), 2.6, STONE, { bevel: 3, pat: (x) => (Math.floor(x) % 4 === 0 ? -1.2 : 0) }));
  parts.push(P(ellipse(cx, gy - 2.95 * U, 3, 3.2), 2.7, STONE_D, { spec: 0.6 }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Wooden post with an arm and a hanging silk lantern. */
export function postLantern(col: string): Painted {
  const W = 1.8 * U, H = 3.6 * U, x = 0.6 * U, gy = H - 2, parts: Part[] = [];
  parts.push(P(ellipse(x, gy - 2, 6, 3), 1, STONE_D));
  parts.push(P(capsule(x, gy - 2, x, gy - 3.2 * U, 2.2, 1.8), 2, WOOD, { bevel: 1.5, pat: (_x, y) => (Math.floor(y) % 9 === 0 ? -1.5 : 0) }));
  parts.push(P(tube(bez([x, gy - 3.05 * U], [x + 0.6 * U, gy - 3.3 * U], [x + 1.05 * U, gy - 3.05 * U], 5), [1.6, 1.4, 1.2, 1.1, 1, 1]), 2.1, WOOD_D, { flat: true }));
  hangLantern(parts, x + 1.0 * U, gy - 3.05 * U, 4.2, 3, R(col, 5, 0.5, 22), 0.95);
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Notice/market board under a tiny tiled roof with pinned paper bounties. */
export function board(): Painted {
  const W = 3.4 * U, H = 3.6 * U, cx = W / 2, gy = H - 2, parts: Part[] = [];
  for (const sx of [-1, 1]) parts.push(P(capsule(cx + sx * 1.15 * U, gy, cx + sx * 1.15 * U, gy - 2.5 * U, 2.2), 1, LACQ, { bevel: 2, spec: 0.4 }));
  parts.push(P(box(cx - 1.05 * U, gy - 2.25 * U, cx + 1.05 * U, gy - 0.7 * U, 1), 1.5, WOOD, { pat: planksV(6), bevel: 2 }));
  const r = rnd(5);
  for (let i = 0; i < 6; i++) {
    const px = cx - 0.75 * U + (i % 3) * 0.75 * U + (r() - 0.5) * 4, py = gy - 1.85 * U + Math.floor(i / 3) * 0.65 * U, rot = (r() - 0.5) * 0.25;
    parts.push(P(poly([[px - 6, py - 6], [px + 6, py - 6 + rot * 8], [px + 6, py + 6], [px - 6, py + 6 - rot * 8]]), 2 + i * 0.01, R(i % 2 ? '#f3e6c4' : '#e8c86a', 4, 0.35), { pat: (x, y) => (Math.floor(y) % 3 === 0 && Math.abs(x - px) < 4 && hash(Math.floor(x), Math.floor(y), i) > 0.3 ? -2.5 : 0) }));
    parts.push(P(ellipse(px, py - 5, 1.4, 1.4), 2.5, R('#e04030'), { spec: 1 }));
  }
  roof(parts, cx, gy - 2.45 * U, 1.65 * U, 0.75 * U, R('#8a2a2a', 5, 0.6, 28), 3, false);
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Round incubator altar: carved stone dais with a glowing bagua ring and floating qi motes. */
export function altar(): Painted {
  const W = 3.4 * U, H = 2.4 * U, cx = W / 2, gy = H - 2, parts: Part[] = [];
  parts.push(P(ellipse(cx, gy - 9, 1.6 * U, 9), 1, STONE_D, { pat: brick(8, 9, 4), bevel: 2 }));
  parts.push(P(ellipse(cx, gy - 15, 1.45 * U, 0.5 * U), 2, STONE, { bevel: 6, pat: (x, y) => {
    const dx = (x - cx) / (1.45 * U), dy = (y - gy + 15) / (0.5 * U), rr = Math.hypot(dx, dy);
    return Math.abs(rr - 0.72) < 0.06 ? -3 : (Math.floor((Math.atan2(dy, dx) / Math.PI) * 4 + 8) & 1) && rr > 0.72 ? -0.6 : 0;
  } }));
  parts.push(P(ellipse(cx, gy - 15, 0.9 * U, 0.3 * U), 2.1, R('#7affd0', 5, 0.5), { glow: 0.9, flat: true, pat: (x, y) => (Math.hypot((x - cx) / (0.9 * U), (y - gy + 15) / (0.3 * U)) > 0.78 ? 2 : -1.5) }));
  const r = rnd(9);
  for (let i = 0; i < 7; i++) parts.push(P(ellipse(cx + (r() - 0.5) * 2 * U, gy - 0.9 * U - r() * 0.9 * U, 1.2, 1.2), 3, R('#bfffe6', 3, 0.3), { glow: 1, flat: true, line: false }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Pai-fang gateway (hollow centre for the portal shader) with a double-tier roof and a glowing plaque. */
export function gate(col: string): Painted {
  const W = 7.6 * U, H = 6.8 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], g = R(col, 5, 0.5, 20);
  for (const sx of [-1, 1]) {
    const x = cx + sx * 2.2 * U;
    parts.push(P(box(x - 0.55 * U, gy - 0.6 * U, x + 0.55 * U, gy, 1), 1, STONE, { pat: brick(3, 7, 4), bevel: 2 }));
    parts.push(P(ellipse(x, gy - 0.75 * U, 0.42 * U, 0.42 * U), 1.2, STONE, { bevel: 4, pat: grain(sx + 3, 0.6) }));
    parts.push(P(capsule(x, gy - 0.6 * U, x, gy - 5.0 * U, 0.34 * U), 1.1, LACQ, { bevel: 3, spec: 0.5, pat: (_x, y) => (Math.abs(y - (gy - 3 * U)) < 1.5 || Math.abs(y - (gy - 4.6 * U)) < 1.5 ? 3 : 0), alt: (_x, y) => (Math.abs(y - (gy - 3 * U)) < 1.5 || Math.abs(y - (gy - 4.6 * U)) < 1.5 ? GOLD : null) }));
    parts.push(P(box(x - 2, gy - 3.8 * U, x + 2, gy - 1.6 * U), 1.15, R('#f0d070', 4, 0.4), { flat: true, pat: (_x2, y) => (Math.floor(y) % 5 === 0 ? -3 : 0) }));
  }
  parts.push(P(box(cx - 2.7 * U, gy - 4.45 * U, cx + 2.7 * U, gy - 4.15 * U), 2, LACQ, { bevel: 2 }));
  parts.push(P(box(cx - 0.85 * U, gy - 4.15 * U, cx + 0.85 * U, gy - 3.55 * U, 1), 2.4, GOLD, { bevel: 2, spec: 0.7 }));
  parts.push(P(box(cx - 0.7 * U, gy - 4.05 * U, cx + 0.7 * U, gy - 3.65 * U), 2.5, g, { glow: 1, flat: true, pat: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), 77) > 0.5 && Math.abs(y - (gy - 3.85 * U)) < 3 ? 4 : -1.5) }));
  parts.push(P(box(cx - 3.0 * U, gy - 5.0 * U, cx + 3.0 * U, gy - 4.6 * U), 2.2, WOOD_D, { bevel: 1, pat: (x) => (Math.floor(x) % 5 === 0 ? -1.5 : 0) }));
  const yR = roof(parts, cx, gy - 4.9 * U, 3.6 * U, 0.95 * U, R('#2a3a4a', 5, 0.55, 26), 3, false);
  roof(parts, cx, yR + 4, 1.6 * U, 0.7 * U, R('#2a3a4a', 5, 0.55, 26), 4, true);
  for (const sx of [-1, 1]) hangLantern(parts, cx + sx * 1.4 * U, gy - 4.15 * U, 3.6, 2.6, g, 1);
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Jade fountain: lotus basin, spirit orb, animated water/spray frames. */
export function fountainFrames(n = 4): Painted[] {
  const out: Painted[] = [];
  for (let f = 0; f < n; f++) {
    const W = 7 * U, H = 4.6 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], ph = (f / n) * Math.PI * 2;
    const ry = 1.05 * U, by = gy - 0.55 * U;
    parts.push(P(ellipse(cx, by + 2, 3.2 * U, ry + 4), 1, JADE, { bevel: 4, pat: (x, y) => (y > by + 2 ? brick(2, 12, 5)(x, y) : 0) }));
    parts.push(P(ellipse(cx, by - 4, 3.2 * U, ry), 1.5, R('#d6eadc', 5, 0.4, 14), { bevel: 3, spec: 0.5, pat: (x) => (Math.floor(x) % 12 === 0 ? -1.5 : 0) }));
    parts.push(P(ellipse(cx, by - 4, 2.85 * U, ry * 0.8), 1.6, R('#3aa8d8', 5, 0.6, 28), { flat: true, glow: 0.18, dither: 0.8, pat: (x, y) => {
      const d = Math.hypot((x - cx) / (2.85 * U), (y - by + 4) / (ry * 0.8));
      const w = Math.sin(d * 14 - ph * 2 + hash(Math.floor(x / 6), Math.floor(y / 3), 5) * 1.2); return (w > 0.9 ? 2.2 : w < -0.85 ? -0.8 : 0.4) + (1 - d) * 1.2;
    } }));
    parts.push(P(capsule(cx, by - 4, cx, gy - 2.6 * U, 0.38 * U, 0.26 * U), 2, JADE, { bevel: 3, pat: (_x, y) => (Math.floor(y) % 6 === 0 ? -1.5 : 0) }));
    parts.push(P(ellipse(cx, gy - 2.5 * U, 1.1 * U, 0.3 * U), 2.2, JADE, { bevel: 3, spec: 0.4 }));
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.6, px = cx + Math.sin(a) * 0.8 * U, py = gy - 2.6 * U - Math.cos(a) * 0.3 * U;
      parts.push(P(ellipse(px, py - 5, 3.4, 7, a), 2.4 - Math.abs(a) * 0.1, R('#ff9ac8', 5, 0.5, 24), { bevel: 2, group: 11 }));
    }
    const oy = gy - 3.3 * U + Math.sin(ph) * 2;
    parts.push(P(ellipse(cx, oy, 0.42 * U, 0.42 * U), 3, R('#8affea', 5, 0.55, 20), { glow: 1, spec: 1, pat: (x, y) => (Math.sin((x + y) * 0.6 + ph * 2) > 0.7 ? 2 : 0) }));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + ph * 0.5, t = ((k * 0.37 + f / n) % 1);
      const sx = cx + Math.cos(a) * (0.5 + t * 2.0) * U, sy = gy - 2.5 * U + t * (1.6 * U) - Math.sin(t * Math.PI) * 0.6 * U;
      parts.push(P(ellipse(sx, sy, 1.3, 1.8), 2.6, R('#c8f4ff', 3, 0.3), { glow: 0.6, flat: true, line: false }));
    }
    out.push(paint(Math.ceil(W), Math.ceil(H), parts));
  }
  return out;
}

const ROCK_PAL: Record<string, string> = { town: '#9a948a', bamboo: '#8a9480', swamp: '#5a5468', volcano: '#4a3a36', dark: '#3a2a26' };
/** Faceted boulder: polygon silhouette, planar facets with strata, moss/ash/lichen caps. */
export function rock(biome: string, v: number): Painted {
  const W = 2.4 * U, H = 1.9 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], r = rnd(v * 97 + biome.length * 13);
  const base = R(ROCK_PAL[biome] ?? (biome.startsWith('#') ? biome : '#8a847a'), 5, 0.6, 24);
  const n = 9, pts: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI, rr = (0.72 + r() * 0.3) * U;
    pts.push([cx + Math.cos(a) * rr * 1.25, gy - 2 + Math.sin(a) * rr * (1.05 + (v % 3) * 0.12)]);
  }
  parts.push(P(poly(pts, 1.5), 2, base, { bevel: 5, pat: (x, y) => {
    const fx = Math.floor((x - cx) / 7 + (y - gy) / 11), fy = Math.floor((y - gy) / 6);
    return (hash(fx, fy, v) - 0.5) * 1.8 + ((Math.floor(y + x * 0.3) % 7) === 0 ? -1.2 : 0);
  } }));
  if (v % 2 === 0) parts.push(P(ellipse(cx - 6 + r() * 12, gy - 1.2 * U * 0.9, 9, 3.5), 2.1, biome === 'volcano' ? R('#ff7a2e', 5, 0.5) : biome === 'swamp' ? R('#7a5aa0') : R('#6aa24a'), { glow: biome === 'volcano' ? 0.7 : 0, pat: grain(v, 1.2), bevel: 1.5 }));
  parts.push(P(ellipse(cx + 0.9 * U, gy - 3, 0.35 * U, 0.28 * U), 2.2, base, { bevel: 3, bias: -0.1 }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Spirit crystal cluster: faceted shards with internal sparkle, glowing for bloom. */
export function crystal(col: string): Painted {
  const W = 1.8 * U, H = 2.6 * U, cx = W / 2, gy = H - 2, parts: Part[] = [], c = R(col, 5, 0.65, 30);
  const shards: [number, number, number, number][] = [[0, 2.3, 0.3, 0], [-0.45, 1.4, 0.22, -0.35], [0.45, 1.6, 0.24, 0.3], [-0.2, 0.9, 0.16, -0.6], [0.3, 0.8, 0.15, 0.7]];
  shards.forEach(([dx, h, w, lean], i) => {
    const bx = cx + dx * U, tx = bx + lean * U * 0.5, ty = gy - h * U;
    parts.push(P(poly([[bx - w * U, gy - 2], [bx - w * U * 0.9, gy - h * U * 0.75], [tx, ty], [bx + w * U * 0.9, gy - h * U * 0.75], [bx + w * U, gy - 2]]), i === 0 ? 2 : 2.5 - i * 0.1, c, {
      glow: 0.55, spec: 1, bevel: 2,
      pat: (x, y) => ((x - tx) * (y - ty) > 0 ? 1.1 : -0.6) + (hash(Math.floor(x), Math.floor(y), i) > 0.96 ? 4 : 0),
    }));
  });
  parts.push(P(ellipse(cx, gy - 2, 0.6 * U, 3), 3, STONE_D, { pat: grain(1, 1) }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Bamboo-lashed wooden fence section (front-facing run), 2 world units wide. */
export function fence(): Painted {
  const W = 2 * U + 4, H = 1.4 * U, gy = H - 2, parts: Part[] = [];
  for (const x of [2, W / 2, W - 2]) {
    parts.push(P(capsule(x, gy, x, gy - 1.15 * U, 2.2), 2, WOOD, { bevel: 1.5, pat: (_x, y) => (Math.floor(y) % 7 === 0 ? -1.4 : 0) }));
    parts.push(P(ellipse(x, gy - 1.18 * U, 2.6, 1.8), 2.1, GOLD, { spec: 1 }));
  }
  for (const t of [0.35, 0.75]) parts.push(P(capsule(0, gy - t * U, W, gy - t * U - 1, 1.6), 1.5, R('#a08a4a', 5, 0.5, 20), { bevel: 1, pat: (x) => (Math.floor(x) % 9 === 0 ? -2.5 : 0) }));
  parts.push(P(ellipse(W / 2, gy - 1, W / 2, 2.5), 0.5, R('#5f9a44'), { pat: grain(4, 1.4, 1), line: false }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}
/** Single fence post seen side-on (for runs going away from the camera). */
export function fencePost(): Painted {
  const W = 0.5 * U, H = 1.4 * U, cx = W / 2, gy = H - 2, parts: Part[] = [];
  parts.push(P(capsule(cx, gy, cx, gy - 1.15 * U, 2.2), 2, WOOD, { bevel: 1.5 }));
  parts.push(P(ellipse(cx, gy - 1.18 * U, 2.6, 1.8), 2.1, GOLD, { spec: 1 }));
  for (const t of [0.35, 0.75]) parts.push(P(capsule(0, gy - t * U, W, gy - t * U, 1.8), 1.5, R('#a08a4a', 5, 0.5, 20), { bevel: 1 }));
  return paint(Math.ceil(W), Math.ceil(H), parts);
}

/** Registry used by the sprite cache. Colours encoded in the key after ':'. */
export const ARCH: Record<string, (arg: string) => Painted> = {
  pavilion: () => pavilion(),
  fence: () => fence(),
  fpost: () => fencePost(),
  board: () => board(),
  altar: () => altar(),
  stall: (c) => stall(c, c.charCodeAt(2)),
  lamp: (c) => stoneLantern(c),
  post: (c) => postLantern(c),
  gate: (c) => gate(c),
  crystal: (c) => crystal(c),
  rock: (a) => { const [b, v] = a.split(','); return rock(b, +v); },
  house: (a) => { const [w, d, h, roof, seed, tier, orn] = a.split(','); return house(+w, +d, +h, roof, +seed, +tier, orn === '1'); },
};
export function archPaint(key: string): Painted | undefined {
  if (!key.startsWith('a_')) return undefined;
  const i = key.indexOf(':'), name = key.slice(2, i < 0 ? undefined : i), arg = i < 0 ? '' : key.slice(i + 1);
  return ARCH[name]?.(arg);
}
