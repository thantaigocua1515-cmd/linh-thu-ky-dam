/** Birds, serpents, spirits and bosses. */
import { hash, type RGB } from './painter';
import { Ctx, type V, type Pose, R, bez, chain, add, polar, lerpV, eye, atkCurve, WHITE } from './rig';
import type { ArtDef } from './bestiary';

function flameT(c: Ctx, base: V, ang: number, len: number, wid: number, p: number, outer: RGB[], core: RGB[], z: number, glow = 0.9): V[] {
  const pts = chain(base, ang, len / 4, 4, 0, p * 1.6, 0.3, 0.9);
  c.T(pts, [wid, wid * 0.9, wid * 0.62, wid * 0.32, 0.3], outer, z, { glow, line: false, bevel: 1.5, dither: 0.8 });
  c.T(pts.slice(0, 4), [wid * 0.5, wid * 0.42, wid * 0.26, 0.2], core, z + 0.01, { glow: 1, line: false, flat: true });
  return pts;
}

/** Wing seen from the side: covert arm + fanned primaries trailing behind. th: arm angle. */
function birdWing(c: Ctx, sh: V, len: number, th: number, cov: RGB[], prim: RGB[], tip: RGB[] | null, z: number, bias = 0, glowTip = 0, n = 7): void {
  const wrist = add(sh, polar(th, len * 0.48));
  for (let i = n - 1; i >= 0; i--) {
    const f = i / (n - 1);
    const base = lerpV(sh, wrist, 0.15 + 0.85 * f);
    const fa = th - 0.2 - (1 - f) * 0.75;
    const fl = len * (0.3 + 0.42 * f);
    const end = add(base, polar(fa, fl));
    c.C(base, end, 2.2, 1, f > 0.55 && tip ? tip : prim, z - (1 - f) * 0.001, { group: 70, bias, bevel: 1.6, glow: f > 0.55 ? glowTip : 0 });
  }
  c.U([c.c(sh, wrist, 4, 2.6), c.c(lerpV(sh, wrist, 0.3), add(lerpV(sh, wrist, 0.5), polar(th - 0.9, len * 0.18)), 3.2, 2)], 1.2, cov, z + 0.002, { group: 71, bias, bevel: 2,
    pat: (x, y) => (Math.floor(x / 2 + Math.floor(y / 2.4) * 0.5) % 2 === 0 ? 0.25 : -0.12) });
}
const flapOf = (p: Pose, speed = 1) => (p.mode === 'atk' ? [0.1, 0.0, 0.9, 1, 0.5][Math.min(4, Math.floor(p.t * 5))] : 0.5 + 0.5 * Math.sin(p.p * speed));

/* ---------------- birds ---------------- */
const EAGLE = { body: R('#7656c8', 5, 0.5), head: R('#f0e6ff', 4, 0.3), beak: R('#ffc23a', 4, 0.5), prim: R('#5a3aa8', 5, 0.45), tip: R('#e2c8ff', 3, 0.3), bolt: R('#fff27a', 3, 0.3), talon: R('#3a2a40', 3) };
const loiung: ArtDef = {
  w: 92,
  draw(c, p) {
    const a = atkCurve(p), s = flapOf(p), bob = (s - 0.5) * 3;
    const b: V = [44 + a.push, 34 + bob];
    const th = -1.75 - s * 1.75;
    birdWing(c, add(b, [1, -4]), 34, th + 0.15, EAGLE.body, EAGLE.prim, EAGLE.tip, 1.5, -0.25, 0.3);
    // tail fan
    for (let i = 0; i < 5; i++) c.C(add(b, [-9, 1]), add(b, [-24 + i * 0.6, -2 + i * 2 + bob * 0.3]), 2.4, 1.6, i % 2 ? EAGLE.prim : EAGLE.body, 3 + i * 0.001, { group: 72, bevel: 1.5 });
    // talons tucked (attack: thrust forward)
    const tal: V = add(b, [2 + a.open * 8, 9 + a.open * 3]);
    c.C(add(b, [0, 5]), tal, 2, 1.4, EAGLE.beak, 4, { bevel: 1 });
    for (let i = 0; i < 3; i++) c.C(tal, add(tal, polar(0.6 + i * 0.6, 3)), 0.8, 0.5, EAGLE.talon, 4.01, { line: false });
    c.U([c.e(b, 12, 8, -0.15), c.e(add(b, [6, -3]), 7, 7)], 2, EAGLE.body, 5, { bevel: 5, pat: (x, y) => (Math.floor(x / 2.5 + Math.floor(y / 2) * 0.5) % 2 ? 0.2 : -0.1),
      alt: (x, y) => (Math.abs(((x * 0.7 + y) % 9) - 4.5) < 0.6 && y > b[1] - 2 ? EAGLE.bolt : null) });
    const h: V = add(b, [12, -9]);
    c.U([c.e(h, 5.5, 5), c.c(add(h, [-4, 3]), add(b, [5, -4]), 4.5, 6)], 1.5, EAGLE.head, 6, { bevel: 3, group: 2, pat: (x, y) => (hash(x, y * 0.5, 4) > 0.85 ? -0.4 : 0) });
    // crest feathers swept back
    for (let i = 0; i < 3; i++) c.C(add(h, [-2, -3]), add(h, [-9 - i * 2, -6 + i * 2.5]), 1.6, 0.6, EAGLE.head, 5.9, { group: 2, bevel: 1 });
    const op = a.open;
    c.P([add(h, [3.5, -2]), add(h, [10, 0.5]), add(h, [8.5, 3]), add(h, [3.5, 1.5])], 0.5, EAGLE.beak, 6.2, { spec: 1, bevel: 1.2 });
    c.P([add(h, [3.5, 2]), add(h, [8, 3.2 + op * 3]), add(h, [3.5, 3.5 + op])], 0.3, EAGLE.beak, 6.15, { bevel: 1 });
    c.E(add(h, [1.8, -1.6]), 2.2, 1.2, -0.25, R('#2a1a40', 2), 6.25, { flat: true, line: false });
    eye(c, add(h, [2, -1]), 1.3, '#fff27a', 6.3, false, 1);
    birdWing(c, add(b, [-1, -5]), 36, th, EAGLE.body, EAGLE.prim, EAGLE.tip, 8, 0, 0.45);
    return { saddle: add(b, [-2, -8]), rein: add(h, [-2, 2]), bodyZ: 5, gy: 61, seat: 'bird' };
  },
};

const CHICK = { body: R('#ff9a2a', 5, 0.55), belly: R('#ffe48a', 4, 0.35), fire: R('#ff5a1e', 4, 0.5), core: R('#fff6a8', 3, 0.3), beak: R('#ffdb5a', 3, 0.4) };
const hoatuoc: ArtDef = {
  w: 60,
  draw(c, p) {
    const a = atkCurve(p), s = flapOf(p, 2), bob = Math.sin(p.p) * 2;
    const b: V = [30 + a.push, 36 + bob];
    birdWing(c, add(b, [1, -4]), 14, -1.6 - s * 1.6, CHICK.body, CHICK.fire, CHICK.core, 1.5, -0.2, 0.6, 5);
    for (let i = 0; i < 3; i++) flameT(c, add(b, [-8, 2]), Math.PI + 0.35 - i * 0.35, 14 - i * 2, 2.6, p.p + i, CHICK.fire, CHICK.core, 3 + i * 0.01);
    c.E(b, 11, 10, 0, CHICK.body, 5, { bevel: 7, alt: (x, y) => (Math.hypot(x - b[0] - 4, y - b[1] - 4) < 6 ? CHICK.belly : null), pat: (x, y) => (Math.floor(x / 2.2 + Math.floor(y / 2.2) * 0.5) % 2 ? 0.2 : -0.1) });
    for (let i = 0; i < 3; i++) flameT(c, add(b, [1 + i * 2, -9]), -1.9 + i * 0.3, 8 - i, 2, p.p + i * 2, CHICK.fire, CHICK.core, 5.5);
    c.P([add(b, [9, -2]), add(b, [15 + a.open * 1, 0]), add(b, [9, 2.4])], 0.4, CHICK.beak, 6.2, { spec: 1, bevel: 1 });
    eye(c, add(b, [5.5, -3]), 2, '#2a1020', 6.3, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8);
    c.E(add(b, [4, 2]), 2, 1.2, 0, R('#ff6a5a', 2), 6.25, { flat: true, line: false });
    birdWing(c, add(b, [-1, -3]), 15, -1.55 - s * 1.6, CHICK.body, CHICK.fire, CHICK.core, 8, 0, 0.6, 5);
    return { saddle: b, rein: b, bodyZ: 5, gy: 61 };
  },
};

const PHX = { body: R('#e8461e', 5, 0.55), belly: R('#ffcf5a', 4, 0.4), fire: R('#ff8a1e', 4, 0.5), core: R('#fff4b0', 3, 0.25), dark: R('#5a1a10', 4, 0.4), beak: R('#ffd85a', 4, 0.5) };
const boss_lua: ArtDef = {
  w: 120, frames: [4, 6, 4],
  draw(c, p) {
    const a = atkCurve(p), s = flapOf(p, 1), bob = (s - 0.5) * 4;
    const b: V = [58 + a.push, 32 + bob];
    const th = -1.7 - s * 1.7;
    birdWing(c, add(b, [0, -4]), 46, th + 0.2, PHX.dark, PHX.body, PHX.fire, 1.5, -0.25, 0.8, 8);
    for (let i = 0; i < 4; i++) { const pts = chain(add(b, [-10, 2]), Math.PI + 0.25 - i * 0.16, 7, 6, 0.05, p.p + i, 0.12); c.T(pts, [3, 2.6, 2.2, 1.8, 1.4, 1, 0.5], i % 2 ? PHX.fire : PHX.body, 3 + i * 0.01, { glow: 0.55, line: false, bevel: 1.5 }); c.E(pts[6], 3, 2, 0, PHX.core, 3.1 + i * 0.01, { glow: 1, line: false }); }
    c.U([c.e(b, 14, 9, -0.2), c.e(add(b, [7, -4]), 8, 8)], 2, PHX.body, 5, { bevel: 6, alt: (_x, y) => (y > b[1] + 2 ? PHX.belly : null), pat: (x, y) => (Math.floor(x / 2.5 + Math.floor(y / 2.5) * 0.5) % 2 ? 0.25 : -0.15), glow: 0.15 });
    const neckTop: V = add(b, [16, -16 + a.open * 4]);
    c.T([add(b, [8, -4]), add(b, [14, -8]), neckTop], [6, 4.6, 4], PHX.body, 5.5, { bevel: 3, glow: 0.15 });
    c.E(neckTop, 5.5, 5, 0, PHX.body, 6, { bevel: 3, glow: 0.2 });
    for (let i = 0; i < 5; i++) flameT(c, add(neckTop, [-2 - i, -3]), -2.2 - i * 0.18, 12 + i * 2, 2.4, p.p + i, PHX.fire, PHX.core, 5.9 - i * 0.01);
    c.P([add(neckTop, [3, -2]), add(neckTop, [11, 1]), add(neckTop, [3, 3])], 0.5, PHX.beak, 6.2, { spec: 1, bevel: 1 });
    if (a.open > 0) flameT(c, add(neckTop, [10, 1]), 0.2, 16 * a.open, 3.5, p.p, PHX.fire, PHX.core, 6.4, 1);
    eye(c, add(neckTop, [1.5, -1]), 1.4, '#fff7a0', 6.3, false, 1);
    for (const dx of [-3, 3]) { const f: V = add(b, [dx, 10]); c.C(add(b, [dx, 6]), f, 1.6, 1, PHX.dark, 4.5); for (let i = 0; i < 3; i++) c.C(f, add(f, polar(0.8 + i * 0.6, 3)), 0.7, 0.4, PHX.beak, 4.51, { line: false }); }
    birdWing(c, add(b, [-2, -6]), 50, th, PHX.dark, PHX.body, PHX.fire, 8, 0, 0.9, 8);
    return { saddle: b, rein: neckTop, bodyZ: 5, gy: 61 };
  },
};

/* ---------------- serpents ---------------- */
interface SerpCfg { tail: number; head: V; r: number; hump: number; fins: RGB[] | null; skin: RGB[]; belly: RGB[]; pat?: (x: number, y: number) => number; z?: number }
/** Body arcs along the ground travelling backward (inch-wave), front section rising to the head. */
function serpent(c: Ctx, p: Pose, s: SerpCfg, phase = 0): { pts: V[]; neck: V; saddle: V } {
  const gy = 61, n = 14, pts: V[] = [], rad: number[] = [];
  const hx = s.head[0], rise0 = hx - 16;
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = s.tail + (rise0 - s.tail) * f;
    const wave = Math.max(0, Math.sin(f * 7 - p.p - phase)) * s.hump * (0.4 + f * 0.6);
    const r = s.r * (0.25 + 0.75 * Math.min(1, f * 2.2));
    pts.push([x, gy - r - wave]); rad.push(r);
  }
  const last = pts[n];
  const neck: V[] = bez([last[0] + 3, last[1] - 1], [s.head[0] - 2, last[1] + 2], [s.head[0] - 2, s.head[1] + 2], 7).slice(1);
  neck.forEach((_, i) => rad.push(s.r * (0.95 - (i / 6) * 0.28)));
  pts.push(...neck);
  const z = s.z ?? 5;
  c.T(pts, rad, s.skin, z, { group: 1, bevel: s.r * 0.7, pat: s.pat, alt: (x, y) => { let best = 1e9, bi = 0; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(x - pts[i][0], y - pts[i][1]); if (d < best) { best = d; bi = i; } } return bi <= n ? (y - pts[bi][1] > rad[bi] * 0.35 ? s.belly : null) : (x - pts[bi][0] > rad[bi] * 0.3 ? s.belly : null); } });
  if (s.fins) for (let i = 3; i < pts.length - 2; i += 2) {
    const q = pts[i], r = rad[i];
    c.P([add(q, [-3, -r + 1]), add(q, [-1 + Math.sin(p.p + i) * 0.8, -r - 4.5]), add(q, [2, -r + 1])], 0.5, s.fins, z - 0.1, { glow: 0.35, bevel: 1, line: false });
  }
  return { pts, neck: neck[6], saddle: [last[0] - 2, last[1] - s.r * 0.85] };
}
const dragonHead = (c: Ctx, h: V, r: number, skin: RGB[], belly: RGB[], open: number, iris: string, z: number, horn: RGB[], whisk: RGB[], p: number, pat?: (x: number, y: number) => number) => {
  c.U([c.e(h, r, r * 0.85), c.c(add(h, [r * 0.4, 0]), add(h, [r * 1.6, r * 0.25]), r * 0.62, r * 0.45)], 1.5, skin, z, { group: 2, bevel: r * 0.5, pat });
  c.C(add(h, [r * 0.2, r * 0.55]), add(h, [r * 1.4, r * (0.6 + open * 0.8)]), r * 0.4, r * 0.28, belly, z - 0.05, { group: 3, bevel: 1 });
  if (open > 0.1) c.E(add(h, [r * 0.9, r * 0.55 + open]), r * 0.6, open * r * 0.35, 0.2, R('#7a1a30', 2), z - 0.06, { flat: true, line: false });
  c.T(chain(add(h, [-r * 0.2, -r * 0.6]), -2.6, r * 0.5, 3, -0.2, 0, 0), [r * 0.3, r * 0.24, r * 0.16, r * 0.06], horn, z + 0.05, { spec: 1, bevel: 1 });
  c.T(chain(add(h, [r * 1.5, r * 0.2]), 0.4, r * 0.45, 4, 0.3, p, 0.2), [0.6, 0.55, 0.5, 0.4, 0.3], whisk, z + 0.04, { glow: 0.4, line: false });
  eye(c, add(h, [r * 0.3, -r * 0.2]), Math.max(1.1, r * 0.22), iris, z + 0.1, false, 0.9);
  c.E(add(h, [r * 1.5, -r * 0.05]), 0.8, 0.6, 0, R('#1a1020', 2), z + 0.06, { line: false });
};

const NAGA = { skin: R('#3a8ee0', 5, 0.55), belly: R('#d6f2ff', 4, 0.3), fin: R('#8ae8ff', 4, 0.35), horn: R('#e8f6ff', 3, 0.3) };
const thuymang: ArtDef = {
  w: 96,
  draw(c, p) {
    const a = atkCurve(p);
    const h: V = [74 + a.push, 22 + Math.sin(p.p) * 1.2 + a.open * 3];
    const s = serpent(c, p.mode === 'idle' ? { ...p, p: p.p * 0.25 } : p, { tail: 6, head: h, r: 6.5, hump: p.mode === 'move' ? 7 : 3, fins: NAGA.fin, skin: NAGA.skin, belly: NAGA.belly, pat: (x, y) => { const k = (x + y * 0.5) / 3; return Math.abs(k - Math.round(k)) < 0.12 ? -0.5 : 0; } });
    // frilled water fins behind the head
    for (let i = 0; i < 3; i++) c.P([add(h, [-4, -1 + i * 2]), add(h, [-13 - i * 2 + Math.sin(p.p + i) * 1.5, -6 + i * 4]), add(h, [-5, 3 + i * 2])], 1, NAGA.fin, 6.9 - i * 0.01, { glow: 0.5, bevel: 1.5, line: false, dither: 0.9 });
    dragonHead(c, h, 6, NAGA.skin, NAGA.belly, a.open, '#fff27a', 7, NAGA.horn, NAGA.fin, p.p);
    return { saddle: s.saddle, rein: add(h, [3, 3]), bodyZ: 5, gy: 61, seat: 'neck' };
  },
};

const HYDRA = { skin: R('#8a3ad8', 5, 0.55), belly: R('#d8ff7a', 4, 0.35), toxic: R('#9dff3a', 4, 0.4), horn: R('#2a1a3a', 3) };
const boss_dam: ArtDef = {
  w: 124, frames: [4, 6, 4],
  draw(c, p) {
    const a = atkCurve(p);
    const pat = (x: number, y: number) => { const r = Math.floor(y / 3), k = x / 3 + (r % 2) * 0.5; return Math.abs(k - Math.round(k)) < 0.18 ? -0.5 : 0; };
    // coiled mound
    for (let i = 0; i < 3; i++) c.T([[14 + i * 6, 58 - i * 7], [44, 50 - i * 9 + Math.sin(p.p + i) * 0.8], [86 - i * 6, 58 - i * 7]], [5 + i, 9 - i, 5 + i], HYDRA.skin, 5 + i * 0.1, { bevel: 4, pat, alt: (_x, y) => (y > 60 - i * 9 ? HYDRA.belly : null) });
    const heads: [V, number, number][] = [[[70, 16], 6.2, 0], [[94, 24], 6.8, 1.2], [[52, 22], 5.8, 2.4]];
    heads.forEach(([h0, r, ph], i) => {
      const sway = Math.sin(p.p + ph) * 2;
      const h: V = [h0[0] + sway + a.push * (i === 1 ? 1 : 0.5), h0[1] + Math.cos(p.p + ph) * 1.2 + a.open * 4];
      const z = i === 2 ? 4.6 : 6 + i * 0.3;
      c.T([[50 + i * 8, 44], [h[0] - 8, h[1] + 14], [h[0] - 3, h[1] + 4]], [7, 5, 4.2], HYDRA.skin, z, { bevel: 3.5, pat, bias: i === 2 ? -0.2 : 0, alt: (x, y) => (x > h[0] - 4 && y > h[1] + 4 ? HYDRA.belly : null) });
      dragonHead(c, h, r, HYDRA.skin, HYDRA.belly, a.open, '#d8ff3a', z + 0.2, HYDRA.horn, HYDRA.toxic, p.p + ph);
      c.T(chain(add(h, [r * 1.2, r * 0.9]), 1.57, 1.6 + Math.sin(p.p + ph) * 0.4, 3, 0, 0, 0), [0.9, 1.1, 1.3, 0.4], HYDRA.toxic, z + 0.3, { glow: 1, line: false, flat: true });
    });
    for (let i = 0; i < 10; i++) c.E([18 + i * 8, 46 + Math.sin(i * 1.7) * 6], 1.3, 1.3, 0, HYDRA.toxic, 5.4, { glow: 1, line: false, flat: true });
    return { saddle: [44, 40], rein: [70, 16], bodyZ: 5, gy: 61 };
  },
};

const BDRAGON = { skin: R('#46c86a', 5, 0.55), belly: R('#e8f2a0', 4, 0.35), leaf: R('#9aff7a', 4, 0.4), horn: R('#d8e8a0', 4, 0.4), node: R('#2a7a3a', 3) };
const boss_truc: ArtDef = {
  w: 124, frames: [4, 6, 4],
  draw(c, p) {
    const a = atkCurve(p);
    const h: V = [100 + a.push, 16 + Math.sin(p.p) * 1.5 + a.open * 3];
    const seg = (x: number, _y: number) => { const k = x / 7; return Math.abs(k - Math.round(k)) < 0.07 ? -0.9 : Math.abs(k - Math.round(k)) < 0.14 ? 0.5 : 0; };
    serpent(c, p.mode === 'idle' ? { ...p, p: p.p * 0.3 } : p, { tail: 4, head: h, r: 9, hump: 10, fins: BDRAGON.leaf, skin: BDRAGON.skin, belly: BDRAGON.belly, pat: seg });
    // bamboo-leaf mane & clawed forelegs
    for (let i = 0; i < 5; i++) c.P([add(h, [-5, -2 + i * 2]), add(h, [-18 - i * 2 + Math.sin(p.p + i) * 2, -8 + i * 5]), add(h, [-7, 2 + i * 2])], 0.8, BDRAGON.leaf, 6.8 - i * 0.01, { glow: 0.3, bevel: 1.5 });
    for (const [x, z] of [[70, 6.2], [36, 6.1]] as const) { const k: V = [x + Math.sin(p.p + x) * 2, 56]; c.T([[x - 2, 46], [x + 3, 52], k], [3.4, 2.6, 2], BDRAGON.skin, z, { bevel: 1.5 }); for (let i = 0; i < 3; i++) c.C(k, add(k, polar(0.3 + i * 0.5, 3.5)), 0.9, 0.4, BDRAGON.horn, z + 0.01, { line: false }); }
    dragonHead(c, h, 8.5, BDRAGON.skin, BDRAGON.belly, a.open, '#ffe27a', 7, BDRAGON.horn, BDRAGON.leaf, p.p);
    // bamboo-shoot antlers
    for (const s of [0, 1]) c.T(chain(add(h, [-3 - s * 3, -6]), -2.0 - s * 0.3, 4, 3, -0.15, 0, 0), [2, 1.7, 1.3, 0.6], BDRAGON.node, 7.2 - s * 0.6, { pat: (_x, y) => (Math.floor(y) % 4 === 0 ? -0.8 : 0.2), bevel: 1 });
    return { saddle: [60, 40], rein: h, bodyZ: 5, gy: 61 };
  },
};

/* ---------------- spirits ---------------- */
const LANT = { paper: R('#f6e2b0', 5, 0.4), wood: R('#5a3020', 4, 0.4), ghost: R('#7ad8ff', 4, 0.45), tassel: R('#e8423a', 4, 0.45), gold: R('#f6c040', 3, 0.4) };
const linhdang: ArtDef = {
  w: 48,
  draw(c, p) {
    const a = atkCurve(p), bob = Math.sin(p.p) * 2, tilt = Math.sin(p.p * 0.5) * 0.08 + a.push * 0.02;
    const b: V = [24 + a.push * 0.5, 32 + bob];
    c.T(chain(add(b, [0, 11]), 1.57 + Math.sin(p.p) * 0.2, 3, 4, 0, p.p, 0.2), [1.6, 1.3, 1.6, 2, 0.6], LANT.tassel, 4, { bevel: 1 });
    c.E(b, 11, 10, tilt, LANT.paper, 5, { bevel: 5, glow: 0.45 + a.open * 0.3,
      pat: (x) => { const u = (x - b[0]) / 11; const k = Math.asin(Math.max(-1, Math.min(1, u))) / 0.5; return Math.abs(k - Math.round(k)) < 0.12 ? -1 : 0; } });
    c.E(add(b, [0, -10]), 6.5, 2, tilt, LANT.wood, 5.2, { bevel: 1, spec: 1 });
    c.E(add(b, [0, 10]), 6.5, 2, tilt, LANT.wood, 5.2, { bevel: 1, spec: 1 });
    c.T([add(b, [-4, -11]), add(b, [0, -16]), add(b, [4, -11])], [0.8, 0.8, 0.8], LANT.gold, 5.1, { line: false });
    // ghost face showing through the paper
    const blink = p.mode === 'idle' && p.t > 0.7 && p.t < 0.8;
    for (const dx of [-3.6, 3.6]) blink || a.open > 0 ? c.C(add(b, [dx - 1.4, -1]), add(b, [dx + 1.4, -1]), 0.6, 0.6, LANT.ghost, 5.4, { glow: 1, flat: true, line: false }) : c.E(add(b, [dx, -1.5]), 1.5, 2.2, 0, LANT.ghost, 5.4, { glow: 1, flat: true, line: false });
    c.T([add(b, [-3.5, 3]), add(b, [0, 5.2 + a.open * 2]), add(b, [3.5, 3])], [0.6, 0.8 + a.open, 0.6], LANT.ghost, 5.4, { glow: 1, flat: true, line: false });
    flameT(c, add(b, [0, -17]), -1.57, 9, 2.6, p.p, LANT.ghost, R('#e8fbff', 3, 0.2), 5.6);
    return { saddle: b, rein: b, bodyZ: 5, gy: 61 };
  },
};

const MOTH = { body: R('#6a3a7a', 5, 0.45), fur: R('#e8c8f0', 4, 0.35), wing: R('#e04ab8', 5, 0.55), wing2: R('#7a3ad8', 5, 0.5), spot: R('#fff27a', 3, 0.3), dark: R('#2a1030', 3) };
const docdiep: ArtDef = {
  w: 72,
  draw(c, p) {
    const a = atkCurve(p), s = flapOf(p, 2), bob = Math.sin(p.p * 2) * 1.5;
    const b: V = [36 + a.push, 36 + bob];
    const wingShape = (root: V, span: number, ang: number, rr: RGB[], z: number, bias: number, hind = false) => {
      const tip = add(root, polar(ang, span)), back = add(root, polar(ang - (hind ? 1 : 0.7), span * (hind ? 0.65 : 0.85)));
      const mid = lerpV(tip, back, 0.5);
      c.P([root, add(tip, polar(ang + 1.2, 2)), tip, mid, back], 2.2, rr, z, { bevel: 3, bias, glow: 0.15,
        alt: (x, y) => { const d = Math.hypot(x - mid[0], y - mid[1]); return d < 2 ? MOTH.dark : d < 3.6 ? MOTH.spot : null; },
        pat: (x, y) => (Math.abs(Math.sin((x - root[0]) * 0.6 + (y - root[1]) * 0.6)) < 0.18 ? -0.6 : 0) });
    };
    const th = -1.5 - s * 1.5;
    wingShape(add(b, [1, -2]), 24, th + 0.25, MOTH.wing, 1.5, -0.25);
    wingShape(add(b, [-2, 0]), 15, th - 0.4, MOTH.wing2, 1.4, -0.25, true);
    c.T([add(b, [-14, 3]), add(b, [-6, 1]), add(b, [3, -1])], [2.4, 4, 4.4], MOTH.body, 5, { bevel: 2.5, pat: (x, _y) => (Math.floor(x / 2.2) % 2 ? 0.3 : -0.3) });
    const h: V = add(b, [7, -3]);
    c.E(add(b, [3, -1]), 5, 4.4, 0, MOTH.fur, 5.2, { bevel: 2, pat: (x, y) => (hash(x, y, 7) > 0.8 ? 0.6 : 0) });
    c.E(h, 3.6, 3.4, 0, MOTH.body, 5.4, { bevel: 2 });
    eye(c, add(h, [1.5, 0]), 1.6, '#ff6ad8', 5.5, false, 1);
    for (const [ang, z] of [[-1.2, 5.6], [-1.5, 5.3]] as const) { const an = chain(add(h, [1, -3]), ang, 2.6, 4, 0.18, p.p * 2, 0.08); c.T(an, [0.6, 0.5, 0.5, 0.4, 0.3], MOTH.fur, z, { line: false }); for (let i = 1; i < 5; i++) c.C(an[i], add(an[i], polar(ang - 1.2, 1.6)), 0.4, 0.3, MOTH.fur, z, { line: false }); }
    wingShape(add(b, [-1, -1]), 15, th - 0.35, MOTH.wing2, 7.9, 0, true);
    wingShape(add(b, [2, -3]), 25, th + 0.2, MOTH.wing, 8, 0);
    for (let i = 0; i < 4; i++) { const d = add(b, [-6 + hash(i, p.t * 10, 1) * 12, 12 + hash(i, 3, p.t * 7) * 10]); c.E(d, 0.7, 0.7, 0, MOTH.spot, 9, { glow: 1, flat: true, line: false }); }
    return { saddle: b, rein: h, bodyZ: 5, gy: 61 };
  },
};

export const ART2: Record<string, ArtDef> = { loiung, hoatuoc, boss_lua, thuymang, boss_dam, boss_truc, linhdang, docdiep };
export { WHITE };
