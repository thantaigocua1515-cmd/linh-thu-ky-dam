/** Humanoid rig redrawn from the PixelLab hero pixels. Bones live in a small 3D body space (X right, Y down, Z forward),
 * are posed per frame (stance/swing gait, breathing, attack, riding) and projected into five painted yaw views. */
import type { RGB } from './painter';
import { subtract, ellipse } from './painter';
import { Ctx, type V, type Pose, R, eye, stepCycle } from './rig';

export type View = 'front' | 'fq' | 'side' | 'bq' | 'back';
export const VIEWS: readonly View[] = ['front', 'fq', 'side', 'bq', 'back'];
const YAW: Record<View, number> = { front: 0, fq: Math.PI / 4, side: Math.PI / 2, bq: Math.PI * 0.75, back: Math.PI };

export interface HumanCfg {
  skin: RGB[]; hair: RGB[]; robe: RGB[]; panel: RGB[]; inner: RGB[]; pants: RGB[]; sash: RGB[]; boots: RGB[]; trim: RGB[];
  hairStyle: 'topknot' | 'long' | 'hat' | 'elder'; iris: string;
  /** hem height (design Y) and half-width of the skirt at the hem */
  hem: number; skirtW: number; sleeve: 'fit' | 'wide';
  scarf?: RGB[]; bag?: RGB[]; tabard?: boolean; blush?: boolean; beard?: RGB[]; staff?: boolean;
}
export const HUMANS: Record<string, HumanCfg> = {
  // PixelLab female: magenta-pink hanfu, pale cross collar, long violet-black hair, gold pins and hem.
  hero_nu: { skin: R('#fbd7bc', 4, 0.3, 14), hair: R('#3d2c43', 5, 0.42, 18), robe: R('#c23f78', 5, 0.5), panel: R('#f2e6ea', 4, 0.26), inner: R('#f4eef0', 4, 0.26), pants: R('#f2e6ea', 3, 0.3), sash: R('#efba74', 4, 0.42), boots: R('#7f275d', 3, 0.38), trim: R('#f7d28a', 3, 0.34), hairStyle: 'long', iris: '#7d85b2', hem: 58.6, skirtW: 8.6, sleeve: 'wide', blush: true },
  // PixelLab male: teal travelling robe over white shirt, red scarf, dark topknot, leather satchel and boots.
  hero_nam: { skin: R('#efb58f', 4, 0.3, 14), hair: R('#2d2d41', 5, 0.42, 16), robe: R('#3d6f7a', 5, 0.5), panel: R('#5f939a', 4, 0.42), inner: R('#dbe4e3', 4, 0.26), pants: R('#6d718a', 4, 0.36), sash: R('#7f4b2e', 4, 0.42), boots: R('#693629', 3, 0.38), trim: R('#c38d49', 3, 0.36), hairStyle: 'topknot', iris: '#2d2d41', hem: 52, skirtW: 7, sleeve: 'fit', scarf: R('#ba3a2d', 5, 0.5), bag: R('#9a6336', 4, 0.42), tabard: true },
  npc_thuongnhan: { skin: R('#e8b890', 4, 0.32, 14), hair: R('#3a2a1e', 4, 0.38), robe: R('#d8862e', 5, 0.5), panel: R('#f4e8c8', 4, 0.28), inner: R('#f4e8c8', 4, 0.28), pants: R('#7a3a2a', 3, 0.35), sash: R('#7a3a2a', 4, 0.4), boots: R('#3a2a28', 3, 0.35), trim: R('#ffe27a', 3, 0.3), hairStyle: 'hat', iris: '#2a1a10', hem: 57.5, skirtW: 8.8, sleeve: 'wide', bag: R('#8a5a2e', 4, 0.4) },
  npc_truonglao: { skin: R('#e6c0a0', 4, 0.32, 14), hair: R('#eceae6', 4, 0.3), robe: R('#6a4ab8', 5, 0.5), panel: R('#f0eadc', 4, 0.28), inner: R('#f0eadc', 4, 0.28), pants: R('#2a2030', 3, 0.35), sash: R('#f4c04a', 4, 0.45), boots: R('#2a2030', 3, 0.35), trim: R('#ffe27a', 3, 0.3), hairStyle: 'elder', iris: '#2a1a10', hem: 58.4, skirtW: 9.4, sleeve: 'wide', beard: R('#f4f2ee', 3, 0.25), staff: true },
};

export interface ZMap { farArm: number; farLeg: number; body: number; nearLeg: number; nearArm: number; head: number; alpha?: number }
const TALIS = R('#ffe9a0', 3, 0.3), SEAL = R('#d83a2a', 2);
const HIP = 43, SOLE = 60, TY = 0.26, THIGH = 8, SHIN = 8;
/** Design-space point the pelvis sits on when riding. */
export const SEAT_Y = HIP + 1.8;

type V3 = [number, number, number];
const a3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Limb { root: V3; mid: V3; end: V3; tip?: V3 }
interface Rig {
  bob: number; lean: number; chest: number; head: number; flow: number; legs: Limb[]; arms: Limb[]; hemZ: [number, number]; spark: number; stepLift: [number, number];
}

/** Knee placed by two-bone IK in the sagittal (Y,Z) plane, always bending forward. */
function knee(h: V3, a: V3, l1 = THIGH, l2 = SHIN): V3 {
  const dy = a[1] - h[1], dz = a[2] - h[2], L = Math.hypot(dy, dz) || 1, d = Math.min(l1 + l2 - 0.01, L);
  const uy = dy / L, uz = dz / L, ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  return [(h[0] + a[0]) / 2, h[1] + l1 * (ca * uy - sa * uz), h[2] + l1 * (ca * uz + sa * uy)];
}
/** Arm hanging from `sh`: swing α forward about the shoulder, elbow flexed β further forward. */
function arm(sh: V3, side: number, a: number, b: number, splay = 0.14): Limb {
  const el = a3(sh, [side * Math.sin(splay) * 5.8, Math.cos(a) * 5.8, Math.sin(a) * 5.8]);
  const hd = a3(el, [side * 0.25, Math.cos(a + b) * 5.2, Math.sin(a + b) * 5.2]);
  return { root: sh, mid: el, end: hd };
}
const ATK = [
  { lean: -0.1, crouch: 1.3, ra: -1.15, rb: 1.7, la: 0.55, lb: 0.9, rf: -1.2, lf: 2.2, spark: 0.25 },
  { lean: 0.2, crouch: 0.9, ra: 1.5, rb: 0.08, la: -0.75, lb: 0.6, rf: 4.6, lf: -2.6, spark: 1 },
  { lean: 0.16, crouch: 0.7, ra: 1.38, rb: 0.16, la: -0.6, lb: 0.6, rf: 4.6, lf: -2.6, spark: 0.8 },
  { lean: 0.08, crouch: 0.4, ra: 0.7, rb: 0.6, la: -0.2, lb: 0.5, rf: 2.4, lf: -1.2, spark: 0.3 },
  { lean: 0.02, crouch: 0.1, ra: 0.2, rb: 0.4, la: 0.05, lb: 0.3, rf: 0.8, lf: -0.4, spark: 0 },
];

function solve(p: Pose, ride?: { speed: number }): Rig {
  const legs: Limb[] = [], arms: Limb[] = [];
  const foot = (x: number, z: number, lift: number, dip: number): [V3, V3] => {
    const an: V3 = [x, SOLE - 1.8 - lift, z];
    return [an, a3(an, [0, 1.3 + dip * 0.9, 2.7 - dip * 0.9])];
  };
  if (ride) {
    const s = ride.speed, bob = Math.sin(p.p * 2 - 0.7) * 0.75 * s, lean = 0.1 + 0.1 * s + Math.sin(p.p * 2) * 0.03 * s;
    for (const sd of [1, -1]) {
      const h: V3 = [sd * 3.1, HIP + bob, 0.4], k: V3 = [sd * 5.4, HIP + 2.4 + bob, 6.2], an: V3 = [sd * 5.8, HIP + 10 + bob * 0.4, 4.6 + Math.sin(p.p * 2 + 0.6) * 0.5 * s];
      legs.push({ root: h, mid: k, end: an, tip: a3(an, [0.2, 1.1, 2.6]) });
    }
    return { bob, lean, chest: 0, head: Math.sin(p.p * 2 - 1.4) * 0.5 * s, flow: 0.5 + s * 0.5, legs, arms, hemZ: [3, 3], spark: 0, stepLift: [0, 0] };
  }
  if (p.mode === 'move') {
    // jog: right foot strikes at p=0, left at p=π; pelvis lowest at each mid-stance
    const bob = Math.cos(2 * (p.p - 1.75)) * 0.95, lean = 0.11, hz: [number, number] = [0, 0], sl: [number, number] = [0, 0];
    [0, Math.PI].forEach((ph, i) => {
      const sd = i ? -1 : 1, [x, l] = stepCycle(p.p + ph, 0.56), h: V3 = [sd * 2.5, HIP + bob, 0];
      const [an, tip] = foot(sd * 2.3, x * 4.4, l * 3.4, l);
      legs.push({ root: h, mid: knee(h, an), end: an, tip });
      hz[i] = x * 4.4; sl[i] = l;
      arms.push(arm([sd * 6, 31, 0], sd, -0.72 * Math.cos(p.p + ph) + lean, 0.85));
    });
    return { bob, lean, chest: 0, head: Math.cos(2 * (p.p - 2.1)) * 0.4, flow: 1, legs, arms, hemZ: hz, spark: 0, stepLift: sl };
  }
  if (p.mode === 'atk') {
    const k = ATK[Math.min(4, Math.floor(p.t * 5))];
    for (const [sd, fz] of [[1, k.rf], [-1, k.lf]]) {
      const h: V3 = [sd * 2.6, HIP + k.crouch, 0], [an, tip] = foot(sd * 3, fz, 0, 0);
      legs.push({ root: h, mid: knee(h, an), end: an, tip });
    }
    arms.push(arm([6, 31, 0], 1, k.ra + k.lean, k.rb, 0.2), arm([-6, 31, 0], -1, k.la + k.lean, k.lb));
    return { bob: k.crouch, lean: k.lean, chest: 0, head: 0, flow: 0.6, legs, arms, hemZ: [k.rf, k.lf], spark: k.spark, stepLift: [0, 0] };
  }
  const br = Math.sin(p.p) * 0.5 + 0.5;
  for (const [sd, fz] of [[1, 0.7], [-1, -0.5]]) {
    const h: V3 = [sd * 2.6, HIP + br * 0.25, 0], [an, tip] = foot(sd * 2.8, fz, 0, 0);
    legs.push({ root: h, mid: knee(h, an), end: an, tip });
  }
  for (const sd of [1, -1]) arms.push(arm([sd * 6, 31, 0], sd, 0.06 + Math.sin(p.p + sd) * 0.03, 0.22 + br * 0.06, 0.16 + br * 0.03));
  return { bob: br * 0.25, lean: 0, chest: -br * 0.55, head: -(Math.sin(p.p - 0.6) * 0.5 + 0.5) * 0.5, flow: 0.15, legs, arms, hemZ: [0.7, -0.5], spark: 0, stepLift: [0, 0] };
}

function hull(pts: V[]): V[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: V, a: V, b: V) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: V[] = [], up: V[] = [];
  for (const p of s) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of s.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/** Draw a human in one of five yaw views. `ride` seats the pelvis with reins to a target (side view only). */
export function human(c: Ctx, p: Pose, view: View, h: HumanCfg, ride?: { rein: V; speed: number; z: ZMap }): V {
  const th = ride ? YAW.side : YAW[view], cs = Math.cos(th), sn = Math.sin(th);
  const g = solve(p, ride);
  const al = ride?.z.alpha, o = { alpha: al } as const;
  const dep = (v: V3) => v[2] * cs + v[0] * sn;
  const P = (v: V3): V => [32 + v[2] * sn - v[0] * cs, v[1] + dep(v) * TY];
  /** apply upper-body lean (rotation about the hip) to a body-space point */
  const L = (v: V3): V3 => [v[0], v[1] + (v[1] < HIP ? (v[1] < 36 ? g.chest : 0) + g.bob : g.bob), v[2] + (HIP - v[1]) * g.lean];
  const rz = ride?.z;
  const zLeg = (d: number) => (rz ? (d >= 0 ? rz.nearLeg : rz.farLeg) : 3 + d * 0.12);
  const zArm = (d: number) => (rz ? (d >= 0 ? rz.nearArm : rz.farArm) : 5.6 + d * 0.12);
  const ZB = rz ? rz.body : 5, ZH = rz ? rz.head : 7;
  const zBack = (d: number) => (rz ? ZB - 0.08 : clamp(5.5 + d * 0.4, 3, 6.95));
  const faceN = cs; // >0: front of the body faces the viewer
  let handOut: V = [0, 0];

  // ---------------- legs (pants + boots), far first by depth
  const legOrder = g.legs.map((l, i) => ({ l, i, d: dep(l.root) })).sort((a, b) => a.d - b.d);
  for (const { l, d } of legOrder) {
    const z = zLeg(d), bias = d < -0.5 ? -0.2 : 0;
    const hp = P(l.root), kp = P(l.mid), ap = P(l.end), tp = P(l.tip!);
    c.C(hp, kp, 2.9, 2.5, h.pants, z, { ...o, group: 60 + Math.round(d), bevel: 1.5, bias });
    c.C(kp, ap, 2.4, 2.1, h.pants, z + 0.001, { ...o, group: 60 + Math.round(d), bevel: 1.5, bias });
    const bt: V = [kp[0] + (ap[0] - kp[0]) * 0.45, kp[1] + (ap[1] - kp[1]) * 0.45];
    c.C(bt, ap, 2.4, 2.2, h.boots, z + 0.01, { ...o, group: 70 + Math.round(d), bevel: 1, bias });
    c.C(ap, tp, 2.1, 1.7, h.boots, z + 0.011, { ...o, group: 70 + Math.round(d), bevel: 1, spec: 1, bias });
    c.C([bt[0] - 2.3, bt[1]], [bt[0] + 2.3, bt[1]], 0.6, 0.6, h.trim, z + 0.012, { ...o, line: false, flat: true, bias });
  }

  // ---------------- torso + skirt (convex hulls of posed cross-section rings)
  const ring = (y: number, w: number, dd: number, push?: [number, number], n = 14): V3[] => {
    const out: V3[] = [];
    for (let i = 0; i < n; i++) {
      const f = (i / n) * Math.PI * 2, x = Math.cos(f) * w, zz = Math.sin(f) * dd;
      let pz = 0;
      if (push) { const wr = 0.5 + 0.5 * Math.cos(f); pz = (wr * push[0] + (1 - wr) * push[1]) * (zz > 0 ? 0.5 : 0.25); }
      out.push(L([x, y, zz + pz]));
    }
    return out;
  };
  const ridePush: [number, number] = [3.5, 3.5];
  const hemY = ride ? Math.min(h.hem, HIP + 8) : h.hem, hw = h.skirtW, hd = hw * 0.62;
  const push = ride ? ridePush : g.hemZ;
  const hemRing = ring(hemY - (g.stepLift[0] + g.stepLift[1]) * 0.35, hw, hd, push, 18);
  const skirt = hull([...ring(40, 5.4, 3.4), ...ring(46, hw * 0.82, hd * 0.85, [push[0] * 0.5, push[1] * 0.5]), ...hemRing].map(P));
  const hemTop = P(L([0, hemY, 0]))[1];
  c.P(skirt, 1, h.robe, ZB, { ...o, bevel: 3, group: 80, pat: (x, y) => (Math.abs(Math.sin((x - 32) * 0.9 + y * 0.05)) < 0.14 && y > 44 ? -0.45 : 0), alt: (_x, y) => (y > hemTop + (hd * TY) - 1.6 ? h.trim : null) });
  const upper = hull([...ring(29.5, 5.2, 3, undefined, 12), ...ring(31.5, 6.2, 3.5), ...ring(40, 5.3, 3.3)].map(P));
  c.P(upper, 1.2, h.robe, ZB + 0.02, { ...o, bevel: 3.5, group: 80, pat: (x, y) => (Math.abs(Math.sin((x - 32) * 1.1 - y * 0.3)) < 0.1 ? -0.35 : 0) });
  const front = (y: number) => (y < 36 ? 3.6 : 3.4);
  // collar / inner garment
  if (faceN > 0.15) {
    const cz = (y: number, x: number): V3 => L([x, y, front(y) + 0.25]);
    if (h.scarf) c.P([cz(29.6, -2.6), cz(29.6, 2.6), cz(35, 0.4)].map(P), 0.4, h.inner, ZB + 0.03, { ...o, bevel: 1 });
    else {
      c.P([cz(29.6, -3.2), cz(29.6, 3.2), cz(38.5, 0.8)].map(P), 0.4, h.inner, ZB + 0.03, { ...o, bevel: 1 });
      c.T([cz(29.4, 3.4), cz(34, 1.2), cz(39, -1.2)].map(P), [1, 1, 1], h.robe, ZB + 0.035, { ...o, line: false, bevel: 0.8 });
      c.T([cz(29.4, -3.4), cz(33, -1.4), cz(37.5, 0.6)].map(P), [0.6, 0.6, 0.6], h.trim, ZB + 0.036, { ...o, line: false, flat: true });
    }
  }
  // front panel: male tabard or female inner skirt opening
  if (faceN > 0.12 && !ride) {
    const pz = (push[0] + push[1]) * 0.25;
    const q = (x: number, y: number, zz: number): V => P(L([x, y, zz]));
    if (h.tabard) {
      c.P([q(-2.9, 40.8, 3.6), q(2.9, 40.8, 3.6), q(3.3, 52.6, 4.6 + pz), q(-3.3, 52.6, 4.6 + pz)], 0.5, h.trim, ZB + 0.04, { ...o, bevel: 1, spec: 1 });
      c.P([q(-2.1, 41.5, 3.7), q(2.1, 41.5, 3.7), q(2.4, 51.6, 4.7 + pz), q(-2.4, 51.6, 4.7 + pz)], 0.4, h.panel, ZB + 0.045, { ...o, bevel: 1.5, pat: (x, y) => (Math.abs(((x + y * 0.5) % 4)) < 0.7 ? -0.3 : 0) });
    } else if (h.sleeve === 'wide') {
      c.P([q(-2.4, 41, 3.6), q(2.4, 41, 3.6), q(4.3, hemY - 0.4, hd + pz), q(-4.3, hemY - 0.4, hd + pz)], 0.6, h.panel, ZB + 0.04, { ...o, bevel: 1.5, alt: (_x, y) => (y > hemTop + hd * TY - 1.4 ? h.trim : null) });
    }
  }
  // waist sash: visible arc of the waist ring
  const arc = (pts: V3[]) => pts.filter((v) => dep(v) > -0.6).map((v) => ({ v, a: Math.atan2(v[2], v[0]) }));
  const waist = arc(ring(40.2, 5.6, 3.6, undefined, 24)).sort((a, b) => P(a.v)[0] - P(b.v)[0]).map((x) => P(x.v));
  if (waist.length > 1) c.T(waist, waist.map(() => 1.4), h.sash, ZB + 0.05, { ...o, bevel: 1, spec: 1 });
  if (faceN > -0.2 && !h.scarf) {
    const kn = P(L([1.4, 41, 3.9]));
    c.T([kn, [kn[0] + Math.sin(p.p) * 0.6 * g.flow, kn[1] + 4], [kn[0] + Math.sin(p.p - 0.8) * 1.1 * g.flow - 0.5, kn[1] + 8]], [1.1, 0.9, 0.5], h.trim, ZB + 0.06, { ...o, line: false });
  }

  // ---------------- satchel with strap (male / merchant)
  if (h.bag && !ride) {
    const bc: V3 = L([5.3, 44.6, 1.4]), b = P(bc), d = dep(bc), zb = ZB + 0.25 + d * 0.12;
    const strapA = L([-4.8, 30.4, faceN >= 0 ? 3.3 : -3.3]);
    c.T([P(strapA), P(L([0.4, 37, (faceN >= 0 ? 1 : -1) * 3.9])), b], [0.75, 0.75, 0.75], h.sash, faceN >= 0 ? ZB + 0.07 : zb - 0.01, { ...o, line: false, bevel: 0.6 });
    c.P([[b[0] - 2.2, b[1] - 2.4], [b[0] + 2.2, b[1] - 2.4], [b[0] + 2.4, b[1] + 2.4], [b[0] - 2.4, b[1] + 2.4]], 0.9, h.bag, zb, { ...o, bevel: 1.2, spec: 1 });
    c.P([[b[0] - 2.3, b[1] - 2.4], [b[0] + 2.3, b[1] - 2.4], [b[0] + 2, b[1] - 0.2], [b[0] - 2, b[1] - 0.2]], 0.5, h.sash, zb + 0.01, { ...o, bevel: 0.8 });
    c.E([b[0], b[1] - 0.2], 0.7, 0.7, 0, h.trim, zb + 0.02, { ...o, flat: true, line: false, glow: 0.2 });
  }

  // ---------------- arms
  const sleeveDraw = (sh: V, el: V, hd2: V, z: number, bias: number) => {
    c.C(sh, el, 2.5, 2.2, h.robe, z, { ...o, group: 90 + Math.round(z * 10), bias, bevel: 1.5 });
    if (h.sleeve === 'wide') {
      const sl = hull([[el[0] - 2.2, el[1] - 1], [el[0] + 2.2, el[1] - 1], [hd2[0] - 2.6, hd2[1]], [hd2[0] + 2.6, hd2[1]], [hd2[0], hd2[1] + 4.6], [el[0], el[1] + 3.2]]);
      c.P(sl, 1, h.robe, z + 0.001, { ...o, group: 90 + Math.round(z * 10), bias, bevel: 2, alt: (x, y) => (Math.hypot(x - hd2[0], y - hd2[1] - 2) < 2.4 ? h.trim : null) });
      c.E([hd2[0], hd2[1] + 0.6], 1.9, 1.3, 0, h.inner, z + 0.002, { ...o, bevel: 0.8, bias });
    } else {
      c.C(el, hd2, 2.2, 2.0, h.robe, z + 0.001, { ...o, group: 90 + Math.round(z * 10), bias, bevel: 1.5 });
      const cf: V = [el[0] + (hd2[0] - el[0]) * 0.72, el[1] + (hd2[1] - el[1]) * 0.72];
      c.C(cf, hd2, 2.1, 1.9, h.inner, z + 0.002, { ...o, bevel: 1, bias });
    }
    c.E(hd2, 1.6, 1.6, 0, h.skin, z + 0.01, { ...o, bevel: 1, bias });
  };
  if (ride) {
    const shN = P(L([6, 31, 0])), shF = P(L([-6, 31, 0])), rp = ride.rein;
    const tgt: V = [Math.min(rp[0], shN[0] + 11), Math.max(shN[1] + 6, Math.min(rp[1], shN[1] + 11))];
    const elb = (a: V, b: V): V => [(a[0] + b[0]) / 2 - 1.4, (a[1] + b[1]) / 2 + 1.8];
    const tf: V = [tgt[0] - 1, tgt[1] - 0.5];
    sleeveDraw(shF, elb(shF, tf), tf, rz!.farArm, -0.2);
    sleeveDraw(shN, elb(shN, tgt), tgt, rz!.nearArm, 0);
    handOut = tgt;
  } else {
    g.arms.forEach((a, i) => {
      const ra = { root: L(a.root), mid: a3(a.mid, [0, L(a.root)[1] - a.root[1], L(a.root)[2] - a.root[2]]), end: a3(a.end, [0, L(a.root)[1] - a.root[1], L(a.root)[2] - a.root[2]]) };
      const d = dep(ra.mid), z = zArm(d), bias = d < -1 ? -0.2 : 0;
      const hand = P(ra.end);
      sleeveDraw(P(ra.root), P(ra.mid), hand, z, bias);
      if (i === 0 && g.spark > 0) {
        const tz = z + 0.03;
        c.P([[hand[0] - 1.6, hand[1] - 4.4], [hand[0] + 1.6, hand[1] - 4.6], [hand[0] + 1.8, hand[1] + 0.6], [hand[0] - 1.4, hand[1] + 0.8]], 0.2, TALIS, tz, { ...o, glow: 0.5 + g.spark * 0.5, bevel: 0.8, line: false });
        c.C([hand[0], hand[1] - 3.4], [hand[0] + 0.2, hand[1] - 0.4], 0.4, 0.4, SEAL, tz + 0.01, { ...o, flat: true, line: false, glow: 0.6 });
        if (g.spark > 0.7) c.E([hand[0] + 2.5 * Math.sign(sn || 1), hand[1] - 2], 2.8 * g.spark, 2.8 * g.spark, 0, R('#fff6c8', 3, 0.2), tz + 0.02, { ...o, glow: 1, line: false, bevel: 1 });
      }
      if (i === 0 && h.staff) {
        c.C([hand[0], hand[1] - 22], [hand[0], hand[1] + 14], 0.9, 0.9, R('#7a4a2a', 3), z - 0.01, { ...o, bevel: 0.6 });
        c.E([hand[0], hand[1] - 23], 2.6, 2.6, 0, R('#8af0ff', 3), z, { ...o, glow: 1, spec: 1 });
      }
    });
  }

  // ---------------- head
  const hc3: V3 = L([0, 19 + g.head, 0.6]), hc = P(hc3);
  const ofs = (v: V3): V => P(a3(hc3, v));
  const neck = P(L([0, 28.5, 0.3]));
  c.C(neck, [neck[0], neck[1] - 3], 2, 2, h.skin, ZH - 0.1, { ...o, bevel: 1, line: false });
  if (h.scarf) {
    c.E(P(L([0, 28.9, 0.4])), 6, 2.4, 0, h.scarf, ZH - 0.05, { ...o, bevel: 1.5, spec: 1 });
    if (faceN > -0.1) c.T([P(L([1.6, 29.6, 3.4])), P(L([2.1, 33, 4])), P(L([1.6 + Math.sin(p.p) * 0.5 * g.flow, 36, 4.2]))], [1.8, 1.5, 1], h.scarf, ZB + 0.08, { ...o, bevel: 1 });
    const tail: V3[] = [];
    for (let i = 0; i <= 4; i++) tail.push(L([-2.2 - i * 0.35 + Math.sin(p.p * (ride ? 2 : 1) - i * 0.9) * 0.7 * g.flow, 28.8 + i * (2.6 - g.flow * 0.7), -3 - i * (0.9 + g.flow * 1.1)]));
    c.T(tail.map(P), [2.2, 2.4, 2.1, 1.6, 0.8], h.scarf, zBack(dep(tail[2])), { ...o, bevel: 1.2 });
  }
  if (h.hairStyle === 'long') {
    const sway = Math.sin(p.p * (ride ? 2 : 1) - 1) * 0.8 * g.flow;
    const pts: V3[] = [[0, 15, -4.6], [sway * 0.4, 27, -5.6 - g.flow * 1.2], [sway, 37, -6 - g.flow * 2.4], [sway * 1.4, 44 - g.flow * 1.5, -6.4 - g.flow * 3.6]].map((v) => L(v as V3));
    c.T(pts.map(P), [7.4, 7, 5.6, 2.6], h.hair, zBack(dep(pts[1])), { ...o, bevel: 2.5, spec: 1, pat: (x, y) => (Math.abs(Math.sin((x - 32) * 1.3 + y * 0.15)) < 0.16 ? -0.45 : 0) });
  }
  c.E(hc, 7.9, 7.5, 0, h.skin, ZH, { ...o, bevel: 4 });
  const faceVis = faceN > -0.3;
  const fcen = ofs([0, 2.4, 5.6]), fw = 5.2 * (0.72 + 0.28 * Math.abs(cs));
  if (h.hairStyle !== 'hat') {
    const cap = ellipse(...c.px([hc[0], hc[1] - 2.2]), 8.7 * c.k, 7.4 * c.k);
    const shape = faceVis ? subtract(cap, ellipse(...c.px(fcen), fw * c.k, 5.4 * c.k)) : cap;
    c.U([shape], 0, h.hair, ZH + 0.05, { ...o, bevel: 3, spec: 1, pat: (x, y) => (Math.abs(Math.sin((x - y * 0.6) * 0.9)) < 0.18 ? -0.4 : 0) });
    if (faceVis) for (const k of [-1, 0, 1]) { const t = ofs([k * 2.6, -3.8, 6.8]); c.E([t[0], t[1] + (k ? 0 : 0.6)], 1.7, 2.3, k * 0.3, h.hair, ZH + 0.06, { ...o, bevel: 1, spec: 1 }); }
  }
  if (faceVis) {
    const blink = p.mode === 'idle' && p.t > 0.7 && p.t < 0.8;
    for (const sd of [1, -1]) {
      const vis = sd * 0.45 * sn + 0.9 * cs;
      if (vis < 0.1) continue;
      const e = ofs([sd * 3, 2.2, 5.6]);
      eye(c, e, h.hairStyle === 'long' ? 1.35 : 1.2, h.iris, ZH + 0.1, blink);
      c.C([e[0] - 1.3, e[1] - 2.2], [e[0] + 1.3, e[1] - 2.4], 0.4, 0.4, h.hair, ZH + 0.1, { ...o, flat: true, line: false });
      if (h.blush) c.E([e[0], e[1] + 2.3], 1.2, 0.7, 0, R('#ff9aa8', 2), ZH + 0.09, { ...o, flat: true, line: false });
    }
    const m = ofs([0, 5.3, 6]);
    c.C([m[0] - 0.6, m[1]], [m[0] + 0.6, m[1]], 0.35, 0.35, R('#b25a50', 2), ZH + 0.09, { ...o, flat: true, line: false });
  }
  if (h.hairStyle === 'long') {
    for (const sd of [1, -1]) {
      const r3: V3[] = [[sd * 6.4, -1, 1.6], [sd * 6.8, 6, 2], [sd * 6.6 + Math.sin(p.p - sd) * 0.4 * g.flow, 12, 2.4]];
      const d = dep(a3(hc3, r3[1]));
      if (d < -2) continue;
      c.T(r3.map(ofs), [1.8, 2, 1.2], h.hair, ZH + (d > 0 ? 0.07 : -0.2), { ...o, bevel: 1, spec: 1 });
    }
    for (const sd of [1, -1]) c.E(ofs([sd * 4.4, -6.8, -1.6]), 3, 2.8, 0, h.hair, ZH + 0.065, { ...o, bevel: 1.5, spec: 1 });
    c.C(ofs([-6.8, -7.4, -0.6]), ofs([6.8, -7.4, -0.6]), 0.7, 0.7, h.trim, ZH + 0.08, { ...o, spec: 1, line: false, glow: 0.25 });
    c.E(ofs([5.8, -7.6, 0]), 1.2, 1.2, 0, R('#ec7f97', 3), ZH + 0.081, { ...o, spec: 1, line: false, glow: 0.4 });
  } else if (h.hairStyle === 'topknot') {
    const kb = ofs([0, -9, -1.4]);
    c.E(kb, 3.3, 2.9, 0, h.hair, ZH + 0.07, { ...o, spec: 1, bevel: 1.5 });
    c.C([kb[0] - 2.6, kb[1] + 2], [kb[0] + 2.6, kb[1] + 2], 0.9, 0.9, h.scarf ?? h.sash, ZH + 0.075, { ...o, line: false, bevel: 0.6 });
    const tie: V3[] = [[0, -7, -3.4], [-0.6 + Math.sin(p.p) * 0.4 * g.flow, -5, -5.6 - g.flow], [-1, -2.6, -7 - g.flow * 1.6]];
    c.T(tie.map(ofs), [0.9, 0.8, 0.5], h.scarf ?? h.sash, ZH + (dep(a3(hc3, tie[1])) > 0 ? 0.08 : -0.3), { ...o, line: false });
  } else if (h.hairStyle === 'hat') {
    c.E(ofs([0, -5.5, 0]), 12, 3, 0, R('#c8a060', 4, 0.4), ZH + 0.12, { ...o, bevel: 1.5, pat: (x) => (Math.floor(x) % 3 === 0 ? -0.3 : 0) });
    c.E(ofs([0, -8, 0]), 5, 3.5, 0, R('#c8a060', 4, 0.4), ZH + 0.13, { ...o, bevel: 2 });
  } else {
    c.E(ofs([0, -8.6, -1]), 3.4, 3, 0, h.hair, ZH + 0.07, { ...o, spec: 1 });
  }
  if (h.beard && faceVis) c.T([ofs([0, 4, 6]), ofs([0, 9, 6.2]), ofs([0, 14 + Math.sin(p.p) * 0.6, 5.6])], [3.4, 2.6, 0.8], h.beard, ZH + 0.11, { ...o, bevel: 1.5 });
  return handOut;
}
