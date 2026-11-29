/** Code-painted flora, props and eggs: organic silhouettes built from clustered leaves, bezier trunks and glow masks. */
import { paint, ellipse, capsule, tube, poly, bez, hash, type Part, type Painted, type RGB } from './painter';
import { R } from './rig';

type Shape = { sdf: Part['sdf']; bb: Part['bb'] };
const P = (s: Shape, z: number, ramp: RGB[], o: Partial<Part> = {}): Part => ({ ...s, z, ramp, ...o });
const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const grain = (sd: number, f = 0.35) => (x: number, y: number) => (hash(Math.floor(x / 2), Math.floor(y / 2), sd) - 0.5) * f;

/** A clump of overlapping leaf blobs; each blob gets its own z so contours read as foliage, not one ball. */
function canopy(parts: Part[], cx: number, cy: number, rx: number, ry: number, n: number, z: number, ramps: RGB[][], seed: number, glowAlt?: (x: number, y: number) => RGB[] | null): void {
  const r = rnd(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d * 0.78, y = cy + Math.sin(a) * ry * d * 0.72;
    const s = (0.32 + r() * 0.22) * Math.min(rx, ry) * (1.15 - d * 0.35);
    const back = y < cy ? 0.6 : 0;
    parts.push(P(ellipse(x, y, s * (1.15 + r() * 0.3), s, (r() - 0.5) * 0.8), z + back - (y - cy) * 0.01 + i * 0.001, ramps[i % ramps.length], { pat: grain(seed + i, 0.5), bevel: 0.7, alt: glowAlt, group: 7 }));
  }
}

function bamboo(): Painted {
  const W = 56, H = 140, parts: Part[] = [], g = R('#5fa24a', 5, 0.6, 26), lf = [R('#3f8a3a', 5, 0.6, 30), R('#6cb04c', 5, 0.55, 28)];
  const stalks = [[18, 0, 3.4], [30, 1, 3.8], [40, 2, 2.8]];
  for (const [x, i, w] of stalks) {
    const top = 14 + i * 10, lean = (i - 1) * 4;
    const pts = bez([x, H - 2], [x + lean * 0.3, (H + top) / 2], [x + lean, top], 10);
    parts.push(P(tube(pts, pts.map((_, k) => w * (1 - k * 0.03))), 3 - i * 0.4, g, { pat: (_x, y) => ((y + i * 7) % 17 < 1.6 ? -0.9 : (y + i * 7) % 17 < 3 ? 0.4 : 0), bevel: 0.9, spec: 0.4 }));
    const r = rnd(11 + i);
    for (let k = 0; k < 7; k++) {
      const t = 0.12 + k * 0.12, py = H - 2 - (H - top) * t, px = x + lean * t, side = k % 2 ? 1 : -1, len = 9 + r() * 6;
      const leaf = bez([px, py], [px + side * len * 0.6, py - 5 - r() * 4], [px + side * len, py + 2 + r() * 4], 6);
      parts.push(P(tube(leaf, leaf.map((_, j) => 2.4 * Math.sin((j / 5) * Math.PI) + 0.3)), 1 - i * 0.3 + (r() - 0.5), lf[k % 2], { pat: grain(k, 0.4) }));
    }
  }
  parts.push(P(ellipse(28, H - 4, 18, 4), 6, R('#4a7a34'), { pat: grain(3, 0.6) }));
  return paint(W, H, parts);
}

function maple(): Painted {
  const W = 104, H = 112, parts: Part[] = [], bark = R('#6b4a3a', 5, 0.55, 18);
  const trunk = bez([52, H - 3], [47, 82], [54, 54], 8);
  parts.push(P(tube(trunk, [7, 6.5, 5.8, 5.2, 4.8, 4.4, 4, 3.6]), 2, bark, { pat: (x, y) => (Math.sin(y * 0.9 + x * 0.3) > 0.6 ? -0.5 : 0) + grain(4, 0.3)(x, y), bevel: 0.8 }));
  for (const [a, b] of [[[52, 66], [32, 48]], [[54, 62], [76, 44]], [[53, 58], [52, 34]]] as [[number, number], [number, number]][]) {
    parts.push(P(tube(bez(a, [(a[0] + b[0]) / 2, a[1] - 4], b, 5), [3.4, 3, 2.6, 2.2, 1.8]), 1.5, bark));
  }
  parts.push(P(poly([[40, H - 2], [52, H - 10], [64, H - 2]], 2), 1.8, bark));
  const reds = [R('#d8503c', 5, 0.62, 30), R('#f0884a', 5, 0.58, 28), R('#c2385a', 5, 0.6, 30)];
  canopy(parts, 52, 40, 42, 30, 34, 1, reds, 21);
  return paint(W, H, parts);
}

function swampTree(): Painted {
  const W = 96, H = 116, parts: Part[] = [], bark = R('#4a4058', 5, 0.55, 16), moss = R('#6f8a4a', 4, 0.5, 24);
  const trunk = bez([48, H - 4], [62, 80], [44, 46], 9);
  parts.push(P(tube(trunk, trunk.map((_, k) => 8 - k * 0.5)), 2, bark, { pat: (x, y) => (Math.sin(x * 1.3 + y * 0.25) > 0.7 ? -0.7 : 0), bevel: 0.8 }));
  for (const [sx, ex] of [[30, 18], [64, 80], [40, 26], [56, 70]]) parts.push(P(tube(bez([48, H - 10], [sx, H - 4], [ex, H - 1], 5), [3.4, 3, 2.4, 2, 1.6]), 1.6, bark));
  const leaves = [R('#4f6a52', 5, 0.55, 30), R('#6a5a8a', 5, 0.55, 30), R('#3e5a4a', 5, 0.5, 26)];
  const fungus = R('#9effc8', 3, 0.3, 10);
  canopy(parts, 48, 34, 42, 24, 28, 1, leaves, 37, (x, y) => (hash(Math.floor(x / 3), Math.floor(y / 3), 9) > 0.965 ? fungus : null));
  const r = rnd(5);
  for (let i = 0; i < 9; i++) {
    const x = 14 + r() * 68, y = 40 + r() * 10, len = 14 + r() * 22;
    const pts = bez([x, y], [x + (r() - 0.5) * 4, y + len * 0.5], [x + (r() - 0.5) * 6, y + len], 6);
    parts.push(P(tube(pts, pts.map((_, k) => 1.6 - k * 0.2)), 0.5, moss));
  }
  for (let i = 0; i < 5; i++) parts.push(P(ellipse(42 + r() * 16, 60 + r() * 30, 2.2, 1.6), 0.2, fungus, { glow: 0.9 }));
  return paint(W, H, parts);
}

function mushroom(): Painted {
  const W = 56, H = 58, parts: Part[] = [], stem = R('#e8dcc4', 5, 0.5, 18), cap = R('#9a5ad8', 5, 0.62, 34), dot = R('#c8fff0', 3, 0.3, 8), gill = R('#ffd0f8', 3, 0.4, 12);
  const caps: [number, number, number, number][] = [[30, 22, 18, 26], [14, 40, 9, 44], [44, 42, 7, 46]];
  for (const [x, y, r, foot] of caps) {
    parts.push(P(tube(bez([x, H - 2], [x - 2, (y + H) / 2], [x, y + r * 0.2], 6), [r * 0.32, r * 0.3, r * 0.27, r * 0.25, r * 0.24, r * 0.24]), 3, stem, { pat: grain(x, 0.3) }));
    parts.push(P(ellipse(x, y + r * 0.28, r * 0.9, r * 0.22), 2, gill, { glow: 0.55 }));
    const capS: Shape = poly([[x - r, y + r * 0.3], [x - r * 0.8, y - r * 0.35], [x - r * 0.3, y - r * 0.65], [x + r * 0.3, y - r * 0.65], [x + r * 0.8, y - r * 0.35], [x + r, y + r * 0.3]], r * 0.25);
    parts.push(P(capS, 1, cap, { spec: 0.7, bevel: 1, alt: (px, py) => (hash(Math.floor((px - x) / (r * 0.28)), Math.floor((py - y) / (r * 0.28)), foot) > 0.72 ? dot : null) }));
  }
  parts.push(P(ellipse(28, H - 3, 24, 3.4), 5, R('#3a4a36')));
  return paint(W, H, parts);
}

function volcanoTree(): Painted {
  const W = 80, H = 104, parts: Part[] = [], bark = R('#3a2a2e', 5, 0.5, 12), ember = R('#ff8a2a', 4, 0.4, 20);
  const crack = (x: number, y: number) => (Math.abs(Math.sin(x * 0.55 + Math.sin(y * 0.2) * 3)) < 0.12 ? ember : null);
  const trunk = bez([40, H - 3], [34, 64], [42, 30], 9);
  parts.push(P(tube(trunk, trunk.map((_, k) => 7 - k * 0.6)), 2, bark, { alt: crack, bevel: 0.8 }));
  const br: [[number, number], [number, number], [number, number]][] = [[[40, 60], [24, 52], [14, 34]], [[39, 52], [56, 46], [66, 26]], [[41, 38], [36, 22], [30, 10]], [[42, 34], [50, 20], [56, 12]], [[38, 70], [26, 66], [18, 58]]];
  for (const [a, c, b] of br) { const pts = bez(a, c, b, 7); parts.push(P(tube(pts, pts.map((_, k) => 3.2 - k * 0.4)), 1.5, bark, { alt: crack })); }
  parts.push(P(poly([[26, H - 2], [40, H - 12], [54, H - 2]], 2), 1.8, bark));
  parts.push(P(ellipse(40, H - 3, 22, 3.2), 5, R('#2a1e22'), { alt: (x, y) => (hash(Math.floor(x / 2), Math.floor(y), 4) > 0.86 ? ember : null) }));
  return withGlow(paint(W, H, parts), ember);
}

/** Mark every ember-coloured pixel as emissive. */
function withGlow(p: Painted, ramp: RGB[]): Painted {
  const W = p.color.width, H = p.color.height, d = p.color.getContext('2d')!.getImageData(0, 0, W, H);
  const gc = p.glow ?? Object.assign(document.createElement('canvas'), { width: W, height: H });
  const gg = gc.getContext('2d')!, gd = gg.getImageData(0, 0, W, H);
  const set = new Set(ramp.map((c) => c.join()));
  let any = false;
  for (let i = 0; i < W * H; i++) {
    const a = d.data[i * 4 + 3]; if (!a) continue;
    const r = d.data[i * 4], g = d.data[i * 4 + 1], b = d.data[i * 4 + 2];
    if (set.has([r, g, b].join()) || (r > 200 && g > 90 && b < 80)) { gd.data.set([r, g, b, 255], i * 4); any = true; }
  }
  gg.putImageData(gd, 0, 0);
  return { color: p.color, glow: any ? gc : p.glow };
}

function bush(): Painted {
  const W = 60, H = 40, parts: Part[] = [], greens = [R('#4f9a44', 5, 0.6, 30), R('#6ab852', 5, 0.55, 28)];
  const flower = [R('#ffd4ec', 3, 0.3, 10), R('#fff2a0', 3, 0.3, 10)];
  canopy(parts, 30, 24, 26, 14, 16, 1, greens, 77, (x, y) => { const h = hash(Math.floor(x / 3), Math.floor(y / 3), 2); return h > 0.95 ? flower[0] : h > 0.93 ? flower[1] : null; });
  parts.push(P(ellipse(30, H - 3, 24, 3), 4, R('#3e6a32')));
  return paint(W, H, parts);
}

function egg(): Painted {
  const W = 36, H = 44, parts: Part[] = [], shell = R('#f6ecd2', 5, 0.45, 20), rune = R('#7ae8ff', 3, 0.3, 10), nest = R('#a8784a', 4, 0.5, 18);
  const sdfE = (x: number, y: number) => { const yy = (y - 22) / 17, xx = (x - 18) / (12 * (1 - yy * 0.18)); return (Math.hypot(xx, yy) - 1) * 12; };
  parts.push({ sdf: sdfE, bb: [4, 3, 32, 41], z: 1, ramp: shell, spec: 0.8, bevel: 1, alt: (x, y) => { const a = Math.atan2(y - 22, x - 18); return Math.abs(Math.sin(a * 3 + (y - 22) * 0.35)) < 0.09 && Math.hypot(x - 18, y - 22) < 9 ? rune : hash(Math.floor(x / 2), Math.floor(y / 2), 5) > 0.93 ? R('#d8b88a', 3) : null; } });
  for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + i * 0.13); parts.push(P(capsule(18 + Math.cos(a) * 14, 38 + Math.sin(a) * 3, 18 + Math.cos(a + 0.4) * 14, 39 + Math.sin(a + 0.4) * 2.4, 1.6), i % 2 ? 0.5 : 2, nest)); }
  return withGlow(paint(W, H, parts), rune);
}

export const FLORA: Record<string, () => Painted> = { t_bamboo: bamboo, t_maple: maple, t_swamp: swampTree, t_mushroom: mushroom, t_volcano: volcanoTree, t_bush: bush, egg };
