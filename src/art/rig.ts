/** Shared authoring context + creature rigs (quadruped legs, tails, eyes, wings) in a 64-unit design space. */
import { capsule, ellipse, poly, tube, union, type Part, type RGB, ramp, hex, bez } from './painter';

export type V = [number, number];
export type Mode = 'idle' | 'move' | 'atk';
export interface Pose { mode: Mode; t: number; p: number }
export interface Anchors { saddle: V; rein: V; bodyZ: number; seat?: 'back' | 'bird' | 'neck'; gy: number }

export const PPU = 32;
export const PAD = 1.15;

type Shape = { sdf: (x: number, y: number) => number; bb: Part['bb'] };
type Opt = Partial<Omit<Part, 'sdf' | 'bb' | 'ramp' | 'z'>>;

/** Authoring context: design units (64 tall, ground at 62) mapped to canvas pixels by scale `k` and offset. */
export class Ctx {
  parts: Part[] = [];
  constructor(public k: number, public ox = 0, public oy = 0) {}
  px(v: V): V { return [this.ox + v[0] * this.k, this.oy + v[1] * this.k]; }
  /** Convert canvas pixels back into design units of this context. */
  du(v: V): V { return [(v[0] - this.ox) / this.k, (v[1] - this.oy) / this.k]; }
  private put(s: Shape, r: RGB[], z: number, o: Opt): Part {
    const p: Part = { ...s, ramp: r, z, bevel: (o.bevel ?? 4) * Math.max(0.7, this.k), ...o } as Part;
    if (o.bevel !== undefined) p.bevel = o.bevel * Math.max(0.7, this.k);
    if (p.pat) { const f = p.pat; p.pat = (x, y) => f((x - this.ox) / this.k, (y - this.oy) / this.k); }
    if (p.alt) { const f = p.alt; p.alt = (x, y) => f((x - this.ox) / this.k, (y - this.oy) / this.k); }
    this.parts.push(p);
    return p;
  }
  E(c: V, rx: number, ry: number, rot: number, r: RGB[], z: number, o: Opt = {}): Part {
    const [x, y] = this.px(c);
    return this.put(ellipse(x, y, Math.max(0.55, rx * this.k), Math.max(0.55, ry * this.k), rot), r, z, o);
  }
  C(a: V, b: V, ra: number, rb: number, r: RGB[], z: number, o: Opt = {}): Part {
    const A = this.px(a), B = this.px(b);
    return this.put(capsule(A[0], A[1], B[0], B[1], Math.max(0.5, ra * this.k), Math.max(0.5, rb * this.k)), r, z, o);
  }
  T(pts: V[], radii: number[], r: RGB[], z: number, o: Opt = {}): Part {
    return this.put(tube(pts.map((p) => this.px(p)), radii.map((v) => Math.max(0.5, v * this.k))), r, z, o);
  }
  P(pts: V[], round: number, r: RGB[], z: number, o: Opt = {}): Part {
    return this.put(poly(pts.map((p) => this.px(p)), round * this.k), r, z, o);
  }
  U(shapes: Shape[], kk: number, r: RGB[], z: number, o: Opt = {}): Part {
    return this.put(union(shapes, kk * this.k), r, z, o);
  }
  /** Raw shapes in design units for unions. */
  e(c: V, rx: number, ry: number, rot = 0): Shape { const [x, y] = this.px(c); return ellipse(x, y, rx * this.k, ry * this.k, rot); }
  c(a: V, b: V, ra: number, rb = ra): Shape { const A = this.px(a), B = this.px(b); return capsule(A[0], A[1], B[0], B[1], ra * this.k, rb * this.k); }
  t(pts: V[], radii: number[]): Shape { return tube(pts.map((p) => this.px(p)), radii.map((v) => v * this.k)); }
}

/* ---------------- palettes ---------------- */
export const R = (c: string, n = 5, spread = 0.58, shift = 22): RGB[] => ramp(c, n, spread, shift);
export const EYE_DARK: RGB[] = [hex('#120a22'), hex('#2a1840')];
export const WHITE: RGB[] = [hex('#fffdf2')];
export const lerpV = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
export const rot = (v: V, a: number): V => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
export const polar = (a: number, l: number): V => [Math.cos(a) * l, Math.sin(a) * l];

/** Pixel-art eye: dark almond, coloured iris, catch-light. `blink` closes it to a lash line. */
export function eye(c: Ctx, at: V, r: number, iris: string, z: number, blink = false, glow = 0): void {
  if (blink) { c.C([at[0] - r, at[1] + 0.2], [at[0] + r, at[1] + 0.2], 0.45, 0.45, EYE_DARK, z, { flat: true, line: false }); return; }
  c.E(at, r, r * 1.15, 0, EYE_DARK, z, { flat: true, line: false });
  c.E([at[0] + r * 0.15, at[1] + r * 0.2], r * 0.62, r * 0.75, 0, R(iris, 3, 0.4), z + 0.01, { line: false, bevel: 1, glow });
  c.E([at[0] - r * 0.3, at[1] - r * 0.4], Math.max(0.45, r * 0.32), Math.max(0.45, r * 0.32), 0, WHITE, z + 0.02, { flat: true, line: false, glow: glow ? 1 : 0 });
}

/** Two-bone leg via analytic IK. `bend` +1 hock points back (hind), -1 knee forward (fore). */
export function leg(c: Ctx, hip: V, foot: V, len: number, r0: number, r1: number, bend: number, r: RGB[], z: number, o: Opt & { paw?: number; pawRamp?: RGB[]; hoof?: boolean } = {}): V {
  const half = len / 2;
  const d = Math.hypot(foot[0] - hip[0], foot[1] - hip[1]);
  if (d > len * 0.98) { const s = (len * 0.98) / d; foot = [hip[0] + (foot[0] - hip[0]) * s, hip[1] + (foot[1] - hip[1]) * s]; }
  const dd = Math.min(d, len * 0.98), h = Math.sqrt(Math.max(0, half * half - (dd / 2) ** 2));
  const ux = (foot[0] - hip[0]) / (dd || 1), uy = (foot[1] - hip[1]) / (dd || 1);
  const knee: V = [(hip[0] + foot[0]) / 2 - uy * h * bend, (hip[1] + foot[1]) / 2 + ux * h * bend];
  const { paw, pawRamp, hoof, ...rest } = o;
  c.C(hip, knee, r0, r1 * 1.08, r, z, { group: 90 + z, ...rest });
  c.C(knee, foot, r1, r1 * 0.82, r, z + 0.001, { group: 90 + z, ...rest });
  if (paw) {
    if (hoof) c.P([[foot[0] - paw * 0.8, foot[1] - paw * 0.6], [foot[0] + paw * 0.9, foot[1] - paw * 0.6], [foot[0] + paw * 1.1, foot[1] + paw * 0.7], [foot[0] - paw, foot[1] + paw * 0.7]], 0.3, pawRamp ?? r, z + 0.01, { bevel: 1, bias: rest.bias });
    else c.E([foot[0] + paw * 0.35, foot[1] + paw * 0.15], paw, paw * 0.62, 0, pawRamp ?? r, z + 0.01, { bevel: 1.5, group: 90 + z, bias: rest.bias });
  }
  return knee;
}

/** Three-bone quadruped limb (upper, forearm/gaskin, cannon) with real joint directions.
 * Front: elbow points back, carpus stays straight in stance and folds the hoof backward in swing.
 * Hind: stifle points forward, hock points back, cannon near-vertical. `lift` 0..1 drives the fold. */
export function leg3(c: Ctx, hip: V, foot: V, len: number, r0: number, r1: number, front: boolean, lift: number, r: RGB[], z: number, o: Opt & { paw?: number; pawRamp?: RGB[]; hoof?: boolean } = {}): V {
  const l3 = len * (front ? 0.26 : 0.3);
  const fold = front ? 0.12 + lift * 1.25 : -0.32 - lift * 0.35;
  const ankle: V = [foot[0] + Math.sin(fold) * l3, foot[1] - Math.cos(fold) * l3];
  const l12 = len - l3, half = l12 / 2;
  let d = Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1]);
  let a = ankle;
  if (d > l12 * 0.97) { const s = (l12 * 0.97) / d; a = [hip[0] + (ankle[0] - hip[0]) * s, hip[1] + (ankle[1] - hip[1]) * s]; foot = [a[0] - Math.sin(fold) * l3, a[1] + Math.cos(fold) * l3]; d = l12 * 0.97; }
  const h = Math.sqrt(Math.max(0, half * half - (d / 2) ** 2));
  const ux = (a[0] - hip[0]) / (d || 1), uy = (a[1] - hip[1]) / (d || 1);
  const bend = front ? 1 : -1;
  const knee: V = [(hip[0] + a[0]) / 2 - uy * h * bend, (hip[1] + a[1]) / 2 + ux * h * bend];
  const { paw, pawRamp, hoof, ...rest } = o;
  c.C(hip, knee, r0, r1 * 1.12, r, z, { group: 90 + z, ...rest });
  c.C(knee, a, r1 * 1.05, r1 * 0.86, r, z + 0.001, { group: 90 + z, ...rest });
  c.C(a, foot, r1 * 0.86, r1 * 0.74, r, z + 0.002, { group: 90 + z, ...rest });
  if (paw) {
    if (hoof) c.P([[foot[0] - paw * 0.8, foot[1] - paw * 0.6], [foot[0] + paw * 0.9, foot[1] - paw * 0.6], [foot[0] + paw * 1.1, foot[1] + paw * 0.7], [foot[0] - paw, foot[1] + paw * 0.7]], 0.3, pawRamp ?? r, z + 0.01, { bevel: 1, bias: rest.bias });
    else c.E([foot[0] + paw * 0.35, foot[1] + paw * 0.15], paw, paw * 0.62, 0, pawRamp ?? r, z + 0.01, { bevel: 1.5, group: 90 + z, bias: rest.bias });
  }
  return knee;
}

/** Wavy chain (tails, whiskers, flames). Each segment lags the previous by `lag` radians of sway. */
export function chain(root: V, a0: number, seg: number, n: number, curl: number, p: number, amp: number, lag = 0.7): V[] {
  const pts: V[] = [root];
  let a = a0, cur = root;
  for (let i = 1; i <= n; i++) {
    a += curl + Math.sin(p - i * lag) * amp;
    cur = add(cur, polar(a, seg));
    pts.push(cur);
  }
  return pts;
}

/** One foot's step cycle at phase `q`: x in [-1,1] (+1 = forward of the hip) and lift in [0,1].
 * Stance (first `duty` of the cycle) slides the planted foot backward at constant speed while the body travels
 * forward; swing lifts it and carries it forward again. Lifting only while moving forward is what stops the moonwalk. */
export function stepCycle(q: number, duty = 0.6): [number, number] {
  const u = (((q / (Math.PI * 2)) % 1) + 1) % 1;
  if (u < duty) return [1 - (2 * u) / duty, 0];
  const s = (u - duty) / (1 - duty), e = s * s * (3 - 2 * s);
  return [-1 + 2 * e, Math.sin(Math.PI * s)];
}

/** Gait sampler. Returns per-leg [dx, lift] and the body bob for the current pose (diagonal-pair trot by default). */
export function gait(pose: Pose, stride: number, lift: number, offs = [0, Math.PI, Math.PI, 0]): { legs: [number, number][]; bob: number; pitch: number } {
  if (pose.mode !== 'move') return { legs: offs.map(() => [0, 0] as [number, number]), bob: pose.mode === 'idle' ? Math.sin(pose.p) * 0.35 : 0, pitch: 0 };
  const legs = offs.map((o) => { const [x, l] = stepCycle(pose.p + o, 0.58); return [x * stride, l * lift] as [number, number]; });
  // body is lowest while the supporting pair is compressed mid-stance, highest as the pairs swap
  return { legs, bob: -Math.cos(pose.p * 2 - 0.9) * 0.8, pitch: Math.sin(pose.p * 2 - 0.9) * 0.025 };
}

/** Attack timeline helper: anticipation, strike, follow-through, recover. */
export function atkCurve(pose: Pose): { push: number; open: number; crouch: number } {
  if (pose.mode !== 'atk') return { push: 0, open: 0, crouch: 0 };
  const t = pose.t;
  const push = t < 0.25 ? -2.5 * (t / 0.25) : t < 0.5 ? -2.5 + 8 * ((t - 0.25) / 0.25) : 5.5 - 5.5 * ((t - 0.5) / 0.5);
  const open = t < 0.2 ? 0 : t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.3);
  return { push, open, crouch: t < 0.3 ? 1.5 : 0 };
}

/** Feathered wing built from a bone curve with layered primaries; `spread` 0 folded .. 1 open, `flap` angle offset. */
export function wing(c: Ctx, sh: V, len: number, ang: number, spread: number, rr: { cov: RGB[]; prim: RGB[]; tip?: RGB[] }, z: number, o: Opt = {}): V {
  const elbow = add(sh, polar(ang, len * 0.38));
  const wrist = add(elbow, polar(ang + 0.5 - spread * 0.4, len * 0.32));
  const tipA = ang + 1.2 - spread * 0.9;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const base = lerpV(sh, wrist, 0.35 + f * 0.65);
    const fa = tipA + (f - 1) * (0.9 + spread * 0.4) * -0.6 + (1 - f) * 0.9;
    const fl = len * (0.42 + f * 0.36);
    const tip = add(base, polar(fa, fl));
    c.C(base, tip, 2.1, 0.8, i > 3 && rr.tip ? rr.tip : rr.prim, z + i * 0.0005, { group: 70, ...o, bevel: 2 });
  }
  c.U([c.c(sh, elbow, 4.2, 3.4), c.c(elbow, wrist, 3.4, 2.2)], 1.5, rr.cov, z + 0.01, { group: 71, ...o, pat: (x, y) => (Math.floor(x / 2.2 + Math.floor(y / 2.2) * 0.5) % 2 ? 0.25 : -0.15) });
  return wrist;
}

export { bez };
