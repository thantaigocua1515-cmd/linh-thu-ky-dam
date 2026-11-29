/** Hand-authored species art. Every species draws itself in a 64-unit-tall design box facing right. */
import { hex, hash, type RGB } from './painter';
import { Ctx, type V, type Pose, type Anchors, R, chain, add, polar, lerpV, eye, wing, leg, atkCurve, gait, EYE_DARK, WHITE } from './rig';
import { quad, type Q } from './quad';

export interface ArtDef { w: number; draw(c: Ctx, p: Pose): Anchors; frames?: [number, number, number] }

/* ---------------- detail helpers ---------------- */
function ear(c: Ctx, base: V, ang: number, len: number, wid: number, out: RGB[], inner: RGB[] | null, z: number, round = 0.6): void {
  const tip = add(base, polar(ang, len)), l = add(base, polar(ang - 1.57, wid)), r = add(base, polar(ang + 1.57, wid));
  c.P([l, tip, r], round, out, z, { bevel: 1.5, group: 2 });
  if (inner) c.P([lerpV(l, base, 0.35), lerpV(base, tip, 0.7), lerpV(r, base, 0.35)], round * 0.5, inner, z + 0.01, { bevel: 1, line: false });
}
function flame(c: Ctx, base: V, ang: number, len: number, wid: number, p: number, outer: RGB[], core: RGB[], z: number, glow = 0.85): void {
  const n = 4, pts = chain(base, ang, len / n, n, 0, p * 1.6, 0.28, 0.9);
  c.T(pts, [wid, wid * 0.9, wid * 0.65, wid * 0.35, 0.3], outer, z, { glow, line: false, bevel: 1.5, dither: 0.8 });
  c.T(pts.slice(0, 4), [wid * 0.55, wid * 0.45, wid * 0.28, 0.2], core, z + 0.01, { glow: 1, line: false, flat: true });
}
function fluffTail(c: Ctx, root: V, a0: number, seg: number, rad: number[], p: number, amp: number, fur: RGB[], tip: RGB[] | null, z: number, curl = -0.12): V {
  const pts = chain(root, a0, seg, rad.length - 1, curl, p, amp);
  const end = pts[pts.length - 1], tipR = rad[Math.floor(rad.length * 0.6)];
  c.T(pts, rad, fur, z, { group: 60 + z, bevel: rad[2] * 0.8, alt: tip ? (x, y) => (Math.hypot(x - end[0], y - end[1]) < tipR * 1.5 ? tip : null) : undefined, pat: (x, y) => (Math.sin((x - y) * 0.9) > 0.75 ? 0.35 : 0) });
  return end;
}
const scales = (s: number) => (x: number, y: number) => { const row = Math.floor(y / s), cx = x / s + (row % 2) * 0.5; const fx = cx - Math.floor(cx) - 0.5, fy = y / s - row; return fy > 0.55 && Math.abs(fx) < 0.35 ? -0.7 : fy < 0.25 ? 0.25 : 0; };
const furStroke = (x: number, y: number) => (hash(x * 0.5, y, 3) > 0.86 ? 0.45 : hash(x * 0.5, y * 0.7, 9) < 0.08 ? -0.5 : 0);
const A = (q: Q, extra: Partial<Anchors> = {}): Anchors => ({ saddle: q.back, rein: q.mouth, bodyZ: 5, gy: q.gy, seat: 'back', ...extra });

/* ---------------- quadrupeds ---------------- */
const FOX = { fur: R('#4fb8ea', 5, 0.6), belly: R('#eaf6ff', 4, 0.35), dark: R('#24406e', 3), horn: R('#c4fbff', 4, 0.5) };
const linhho: ArtDef = {
  w: 78,
  draw(c, p) {
    const q = quad(c, p, { cx: 40, legLen: 16, bodyLen: 24, bodyH: 12, legR: [2.6, 1.6], paw: 2.1, neck: [8, -10], neckR: 4, headR: 6, snout: [7, 2.6, 0.22],
      fur: FOX.fur, belly: FOX.belly, nose: R('#1a2448', 2), legRamp: FOX.fur, pawRamp: FOX.dark, stride: 5, lift: 3, iris: '#7cf2ff', eyeGlow: 0.6, bodyPat: furStroke });
    for (let i = 0; i < 3; i++) fluffTail(c, q.tail, -2.5 - i * 0.32 + (p.mode === 'move' ? 0.25 : 0), 3.8, [2.2, 3.8, 4.8, 4.9, 4.2, 2.8, 1], p.p + i * 1.3, 0.2, FOX.fur, FOX.belly, 3 - i * 0.2);
    ear(c, add(q.head, [-2, -4]), -1.75, 7, 2.4, FOX.fur, R('#ffb0d0', 3), 7.5);
    ear(c, add(q.head, [-4.5, -3.5]), -2.0, 6, 2.1, FOX.dark, null, 6.6);
    c.E(add(q.head, [-1.5, 3]), 4, 3, 0.4, FOX.belly, 7.2, { bevel: 1.5, line: false, pat: furStroke });
    c.P([add(q.head, [1, -4.5]), add(q.head, [3.5, -11]), add(q.head, [3.5, -4.2])], 0.4, FOX.horn, 7.6, { glow: 0.9, spec: 1, bevel: 1 });
    return A(q);
  },
};

const WOLF = { fur: R('#3c3550', 5, 0.42), belly: R('#6a5d78', 4, 0.35), fire: R('#ff7a1e', 4, 0.5), core: R('#fff07a', 3, 0.3) };
const viemlang: ArtDef = {
  w: 80,
  draw(c, p) {
    const q = quad(c, p, { cx: 40, legLen: 17, bodyLen: 27, bodyH: 13, chest: 8, legR: [2.9, 1.8], paw: 2.4, neck: [9, -9], neckR: 4.6, headR: 6.2, snout: [8, 2.8, 0.18],
      fur: WOLF.fur, belly: WOLF.belly, nose: R('#120c18', 2), pawRamp: R('#221c2c', 3), stride: 6, lift: 3.4, iris: '#ffb02a', eyeGlow: 0.9, bodyPat: furStroke });
    fluffTail(c, q.tail, -2.7 + (p.mode === 'move' ? 0.5 : 0), 4, [2.4, 3.6, 4, 3.4, 2.4, 1], p.p, 0.18, WOLF.fur, WOLF.fire, 3);
    flame(c, add(q.tail, polar(-2.2, 16)), -2.4, 9, 2.6, p.p, WOLF.fire, WOLF.core, 3.1);
    for (let i = 0; i < 5; i++) { const b = lerpV(add(q.head, [-4, -2]), add(q.sh, [-5, -4]), i / 4); flame(c, b, -2.0 - i * 0.12, 8 + (i % 2) * 3, 2.4, p.p + i, WOLF.fire, WOLF.core, 5.6 - i * 0.01); }
    ear(c, add(q.head, [-1.5, -4]), -1.7, 6.5, 2.3, WOLF.fur, R('#ff9a5a', 3), 7.5);
    ear(c, add(q.head, [-4, -3.5]), -2.0, 5.5, 2, R('#2a2438', 3), null, 6.6);
    c.P([add(q.mouth, [-1, -0.5]), add(q.mouth, [0, 1.8]), add(q.mouth, [1, -0.5])], 0, WHITE, 7.2, { flat: true, line: false });
    return A(q);
  },
};

const PANDA = { white: R('#eef0e6', 5, 0.32, 30), black: R('#2b2a3c', 4, 0.3), jade: R('#3cc884', 5, 0.55), gold: R('#f4c24a', 4, 0.5) };
const truchung: ArtDef = {
  w: 84,
  draw(c, p) {
    const q = quad(c, p, { cx: 42, legLen: 12, bodyLen: 28, bodyH: 21, chest: 12, haunch: 12, legR: [5, 4], paw: 4, neck: [8, -5], neckR: 7, headR: 9, snout: [4, 3.6, 0.15],
      fur: PANDA.white, legRamp: PANDA.black, nose: PANDA.black, stride: 3.5, lift: 2.4, iris: '#3a2a20', eyeR: 1.3, spread: 2.5,
      alt: undefined } as never);
    // black shoulder band
    c.C(add(q.sh, [-1, -6]), add(q.sh, [1, 8]), 5.5, 5, PANDA.black, 5.05, { group: 1, bevel: 3 });
    // jade armour: three overlapping lamellar plates with gold trim
    for (let i = 0; i < 3; i++) {
      const cx = q.hip[0] + 2 + i * 7, cy = q.bodyY - 9 + Math.abs(i - 1) * 1.2;
      c.P([[cx - 5, cy + 4], [cx - 4, cy - 3], [cx, cy - 5], [cx + 4, cy - 3], [cx + 5, cy + 4], [cx, cy + 6]], 1, PANDA.jade, 5.5 + i * 0.01, { spec: 1, bevel: 2.5, pat: (x, y) => (Math.abs(((x + y * 0.3) % 3) - 1.5) < 0.4 ? -0.3 : 0) });
      c.C([cx - 5, cy + 4.6], [cx + 5, cy + 4.6], 0.8, 0.8, PANDA.gold, 5.52 + i * 0.01, { spec: 1, line: false });
    }
    ear(c, add(q.head, [-4, -7]), -1.9, 3, 2.6, PANDA.black, null, 6.8, 2);
    ear(c, add(q.head, [2, -7.5]), -1.4, 3, 2.6, PANDA.black, null, 7.5, 2);
    c.E(add(q.head, [2.8, -1.4]), 2.8, 2.2, -0.6, PANDA.black, 7.25, { line: false, bevel: 1 });
    eye(c, add(q.head, [3, -1.6]), 1.2, '#4a3020', 7.3, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8);
    // stubby tail + bamboo bundle strapped to the flank
    c.E(add(q.tail, [-1, 0]), 3, 2.6, 0, PANDA.white, 4.8, { bevel: 2 });
    return A(q, { saddle: add(q.back, [-1, 1]) });
  },
};

const DEER = { fur: R('#6ccc9a', 5, 0.55), belly: R('#e8fff0', 4, 0.3), antler: R('#e9dcc0', 4, 0.45), bloom: R('#ff9cc8', 4, 0.45), hoof: R('#3c3a4a', 3) };
const thanhloc: ArtDef = {
  w: 76,
  draw(c, p) {
    const q = quad(c, p, { cx: 37, legLen: 21, bodyLen: 23, bodyH: 11, legR: [2.3, 1.1], paw: 1.5, hoof: true, pawRamp: DEER.hoof, neck: [7, -14], neckR: 3, headR: 5, snout: [6, 2.3, 0.35],
      fur: DEER.fur, belly: DEER.belly, nose: R('#203030', 2), stride: 5.5, lift: 4, iris: '#8affd0', eyeGlow: 0.5, eyeR: 1.3,
      bodyPat: (x, y) => (hash(Math.floor(x / 3), Math.floor(y / 3), 5) > 0.82 && y < 40 ? 0.9 : 0) });
    c.E(add(q.tail, [-0.5, -1]), 2.2, 3, -0.6, DEER.belly, 4.9, { bevel: 1.5 });
    ear(c, add(q.head, [-3, -2.5]), -2.6, 5.5, 1.8, DEER.fur, R('#ffc6dc', 3), 7.5, 0.8);
    // branching antlers with glowing blossoms
    const sway = Math.sin(p.p) * 0.05;
    for (const [side, z] of [[0, 7.6], [1, 6.5]] as const) {
      const base = add(q.head, [-1 - side * 2, -4]);
      const main = chain(base, -1.85 - side * 0.25 + sway, 3, 4, -0.18, p.p, 0.02);
      c.T(main, [1.1, 0.9, 0.8, 0.6, 0.45], DEER.antler, z, { bevel: 1, group: 80 + side, bias: side ? -0.2 : 0 });
      for (const k of [1, 2, 3]) {
        const b = main[k], tine = chain(b, -1.3 - k * 0.25, 2.4, 2, 0.2, 0, 0);
        c.T(tine, [0.8, 0.6, 0.4], DEER.antler, z, { group: 80 + side, bevel: 1, bias: side ? -0.2 : 0 });
        c.E(tine[2], 1.4, 1.3, 0, DEER.bloom, z + 0.02, { glow: 0.7, bevel: 1, line: false });
      }
      c.E(main[4], 1.7, 1.5, 0, DEER.bloom, z + 0.02, { glow: 0.8, bevel: 1, line: false });
    }
    return A(q, { saddle: add(q.back, [0, 0.5]) });
  },
};

const QILIN = { scale: R('#e23a2c', 5, 0.55), belly: R('#ffd480', 4, 0.4), fire: R('#ffae2a', 4, 0.5), core: R('#fff7b0', 3, 0.25), gold: R('#f6c040', 4, 0.55), hoof: R('#3a2018', 3) };
const hoakylan: ArtDef = {
  w: 86,
  draw(c, p) {
    const q = quad(c, p, { cx: 42, legLen: 19, bodyLen: 27, bodyH: 13, legR: [3, 1.6], paw: 2, hoof: true, pawRamp: QILIN.gold, neck: [8, -13], neckR: 4, headR: 6, snout: [8, 3.1, 0.12],
      fur: QILIN.scale, belly: QILIN.belly, legRamp: QILIN.scale, nose: R('#6a1a12', 2), stride: 6, lift: 4, iris: '#fff07a', eyeGlow: 1, bodyPat: scales(2.4), headPat: scales(2) });
    // flame tufts at the fetlocks
    for (const f of [add(q.sh, [1, 19]), add(q.hip, [-1, 19])]) flame(c, f, -2.6, 5, 1.6, p.p + f[0], QILIN.fire, QILIN.core, 6.3, 0.7);
    // flame mane along neck & spine, tail of fire
    for (let i = 0; i < 6; i++) { const b = lerpV(add(q.head, [-4, -3]), add(q.sh, [-6, -5]), i / 5); flame(c, b, -2.1 - i * 0.1, 9 + (i % 2) * 3, 2.6, p.p + i * 0.8, QILIN.fire, QILIN.core, 5.6 - i * 0.01); }
    for (let i = 0; i < 3; i++) flame(c, add(q.tail, [1 - i * 2, -i]), -2.6 - i * 0.2, 12 - i * 2, 3 - i * 0.5, p.p + i, QILIN.fire, QILIN.core, 3 - i * 0.1);
    // single golden horn, ear, whisker beard
    const hb = add(q.head, [0, -5]);
    c.T(chain(hb, -1.2, 3, 3, -0.15, 0, 0), [1.6, 1.2, 0.8, 0.4], QILIN.gold, 7.7, { spec: 1, glow: 0.4, bevel: 1 });
    ear(c, add(q.head, [-3, -3]), -2.5, 5, 1.8, QILIN.scale, R('#ffd27a', 3), 7.5);
    c.T(chain(add(q.snout, [-3, 2]), 1.9, 2.4, 3, 0.25, p.p, 0.15), [1, 0.8, 0.6, 0.3], QILIN.fire, 7.4, { glow: 0.6, line: false });
    c.T(chain(add(q.snout, [-1, -1]), -0.3, 2.6, 4, -0.15, p.p, 0.2), [0.6, 0.55, 0.5, 0.4, 0.3], QILIN.gold, 7.45, { glow: 0.4, line: false });
    return A(q);
  },
};

const TURTLE = { shell: R('#5e4a48', 5, 0.42), crack: R('#ff7a24', 4, 0.5), skin: R('#c98a58', 5, 0.5), rock: R('#8a7a70', 4, 0.4), smoke: R('#9a92a0', 3) };
const nhamquy: ArtDef = {
  w: 84,
  draw(c, p) {
    const q = quad(c, p, { cx: 42, legLen: 9, bodyLen: 26, bodyH: 16, chest: 10, haunch: 10, legR: [4.6, 4], paw: 3.8, neck: [12, -2], neckR: 3.8, headR: 5.5, snout: [3, 3, 0.1],
      fur: TURTLE.skin, nose: R('#4a2a18', 2), stride: 3, lift: 1.6, iris: '#ffcf4a', eyeGlow: 0.6, spread: 3, headPat: scales(2.2), bodyPat: scales(2.6) });
    // domed volcanic shell with glowing seams
    const sc: V = [q.bodyY > 0 ? (q.sh[0] + q.hip[0]) / 2 : 42, q.bodyY - 5];
    c.U([c.e(sc, 19, 12), c.e(add(sc, [0, 6]), 21, 5)], 2, TURTLE.shell, 6.5, { bevel: 7,
      pat: (x, y) => { const cx = (x - sc[0]) / 6, cy = (y - sc[1]) / 5 + (Math.floor((x - sc[0]) / 6 + 10) % 2) * 0.5; const fx = Math.abs(cx - Math.round(cx)), fy = Math.abs(cy - Math.round(cy)); return fx > 0.42 || fy > 0.44 ? -0.9 : 0.1; },
      alt: (x, y) => { const cx = (x - sc[0]) / 6, cy = (y - sc[1]) / 5 + (Math.floor((x - sc[0]) / 6 + 10) % 2) * 0.5; const fx = Math.abs(cx - Math.round(cx)), fy = Math.abs(cy - Math.round(cy)); return (fx > 0.46 || fy > 0.47) && y > sc[1] - 8 ? TURTLE.crack : null; } });
    c.C(add(sc, [-20, 6.5]), add(sc, [20, 6.5]), 1.4, 1.4, TURTLE.rock, 6.55, { bevel: 1 });
    // little volcano on the rear of the shell
    const vb = add(sc, [-8, -10]);
    c.P([add(vb, [-6, 3]), add(vb, [-2.5, -6]), add(vb, [2.5, -6]), add(vb, [6, 3])], 1, TURTLE.rock, 6.6, { bevel: 2, pat: (x, y) => (hash(x, y, 2) > 0.85 ? -0.5 : 0) });
    c.E(add(vb, [0, -6]), 2.8, 1.1, 0, TURTLE.crack, 6.61, { glow: 1, flat: true, line: false });
    c.T(chain(add(vb, [0, -7]), -1.57, 2.6, 3, 0, p.p, 0.25), [1, 1.6, 2, 2.2], TURTLE.crack, 6.62, { glow: 0.9, line: false, dither: 0.9 });
    c.E(add(q.tail, [-2, 2]), 3, 2, 0.3, TURTLE.skin, 4.5, { bevel: 1.5 });
    return A(q, { saddle: add(sc, [5, -11]), rein: q.mouth });
  },
};

const CROC = { hide: R('#5f8f5c', 5, 0.5), belly: R('#d8d096', 4, 0.35), ridge: R('#3e6a46', 4, 0.4), lotus: R('#ff9ccc', 4, 0.45), leaf: R('#4caa5a', 4, 0.5), seed: R('#ffe26a', 3, 0.3) };
const ngacthu: ArtDef = {
  w: 104,
  draw(c, p) {
    const g = gait(p, 3.5, 1.8);
    const a = atkCurve(p);
    const sway = p.mode === 'move' ? Math.sin(p.p) * 1.4 : Math.sin(p.p) * 0.4;
    const gy = 61, by = 50 + g.bob * 0.5;
    const spine: V[] = [[10, by - 1 + sway], [24, by + 0.5 - sway * 0.6], [40, by], [58, by - 0.5], [70, by - 0.5]];
    const leg4 = (h: V, i: number, far: boolean) => leg(c, add(h, far ? [2, -1] : [0, 0]), [h[0] + g.legs[i][0] + (far ? 2 : 0), gy - 1.5 - g.legs[i][1] - (far ? 1 : 0)], 13, 3, 2.4, i % 2 ? -0.45 : 0.45, CROC.hide, far ? 1 + i * 0.01 : 6 + i * 0.01, { paw: 2.4, bias: far ? -0.25 : 0, pawRamp: CROC.ridge });
    leg4([60, by + 3], 2, true); leg4([32, by + 3], 3, true);
    // long tail with sway, tapering
    c.T(chain([22, by], Math.PI + 0.05, 5, 4, 0.02, p.p + 1, 0.1), [6, 5, 3.6, 2.2, 0.8], CROC.hide, 4.5, { group: 1, bevel: 3, pat: scales(2.4), alt: (_x, y) => (y > by + 2.5 ? CROC.belly : null) });
    c.T(spine.slice(1), [7, 7.6, 7.2, 6], CROC.hide, 5, { group: 1, bevel: 4, pat: scales(2.6), alt: (_x, y) => (y > by + 3.4 ? CROC.belly : null) });
    // scute ridges along back
    for (let i = 0; i < 9; i++) { const x = 6 + i * 6, y = by - 6.2 + (i < 3 ? 1.5 + (3 - i) * 0.6 : 0); c.P([[x - 2, y + 1.5], [x, y - 1.5], [x + 2, y + 1.5]], 0.4, CROC.ridge, 5.1, { bevel: 1 }); }
    leg4([60, by + 3], 0, false); leg4([32, by + 3], 1, false);
    // head: flat long snout with teeth and open jaw on attack
    const hx = 72 + a.push, hy = by - 2;
    c.U([c.e([hx, hy], 6.5, 4.8), c.c([hx + 2, hy + 0.5], [hx + 18, hy + 1.2], 4, 2.6)], 1.5, CROC.hide, 7, { group: 2, bevel: 2.5, pat: scales(2) });
    const op = a.open;
    c.C([hx + 1, hy + 3], [hx + 17, hy + 4 + op * 5], 2.6, 1.8, CROC.belly, 6.95, { group: 3, bevel: 1.5 });
    for (let i = 0; i < 5; i++) c.P([[hx + 5 + i * 2.6, hy + 3.2], [hx + 6.2 + i * 2.6, hy + 5], [hx + 7.2 + i * 2.6, hy + 3.2]], 0, WHITE, 7.05, { flat: true, line: false });
    c.E([hx + 1, hy - 4.2], 2.4, 2, 0, CROC.hide, 7.1, { bevel: 1 });
    eye(c, [hx + 1.5, hy - 4.4], 1.3, '#ffe24a', 7.3, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8, 0.5);
    c.E([hx + 17, hy - 1.4], 1.2, 0.9, 0, CROC.ridge, 7.2, { line: false });
    // lotus blooming on the back (rear), saddle mid-back
    const lc: V = [24, by - 8];
    c.E(add(lc, [0, 2]), 7, 2.2, 0, CROC.leaf, 5.3, { bevel: 1.5 });
    for (let i = 0; i < 7; i++) { const ang = -Math.PI + (i / 6) * Math.PI; const tip = add(lc, polar(ang, 6 + (i % 2))); c.P([add(lc, polar(ang - 0.35, 1.5)), tip, add(lc, polar(ang + 0.35, 1.5)), lc], 0.6, CROC.lotus, 5.4 + (i % 2) * 0.01 + (Math.abs(i - 3) < 2 ? 0.02 : 0), { bevel: 1.5, glow: 0.25 }); }
    c.E(add(lc, [0, -1]), 1.8, 1.2, 0, CROC.seed, 5.45, { glow: 0.8, line: false });
    return { saddle: [46, by - 7], rein: [hx + 6, hy + 2], bodyZ: 5, gy, seat: 'back' };
  },
};

const PANGOLIN = { crys: R('#a77cf0', 5, 0.6), skin: R('#5a4a6e', 4, 0.4), shine: R('#f0dcff', 3, 0.3) };
const tinhthach: ArtDef = {
  w: 76,
  draw(c, p) {
    const q = quad(c, p, { cx: 38, legLen: 9, bodyLen: 22, bodyH: 17, chest: 9, haunch: 11, legR: [3.2, 2.6], paw: 2.6, neck: [9, 1], neckR: 3, headR: 4.6, snout: [6, 2, 0.35],
      fur: PANGOLIN.skin, nose: R('#2a1e3a', 2), stride: 3, lift: 2, iris: '#ffffff', eyeGlow: 0.6, eyeR: 1, spread: 2.2 });
    const tailPts = chain(q.tail, Math.PI - 0.3, 5, 4, 0.32, p.p, 0.08);
    c.T(tailPts, [5, 4.2, 3.2, 2.2, 1], PANGOLIN.crys, 4.5, { bevel: 2.5, pat: scales(2.6), glow: 0.15 });
    // overlapping crystal plates, arched
    const cx = (q.sh[0] + q.hip[0]) / 2;
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) {
      const ang = Math.PI + 0.35 + (i / (5 - row)) * (Math.PI - 0.7), rr = 12 - row * 3.4;
      const at = add([cx, q.bodyY + 1], [Math.cos(ang) * rr * 1.15, Math.sin(ang) * rr]);
      c.P([add(at, polar(ang + 1.57, 3)), add(at, polar(ang, 3.6)), add(at, polar(ang - 1.57, 3)), add(at, polar(ang + 3.14, 1.2))], 0.4, PANGOLIN.crys, 5.5 + row * 0.1 + i * 0.001, { spec: 1, bevel: 1.6, glow: 0.25 + row * 0.1 });
    }
    return A(q);
  },
};

/* ---------------- small hoppers / gliders ---------------- */
const TOAD = { skin: R('#86c83a', 5, 0.55), belly: R('#f2ecaa', 4, 0.3), wart: R('#d8ff5a', 3, 0.35), coin: R('#ffcc3a', 4, 0.55), dark: R('#3e5a24', 3) };
const docthiem: ArtDef = {
  w: 60,
  draw(c, p) {
    const a = atkCurve(p);
    const hop = p.mode === 'move' ? Math.max(0, Math.sin(p.p)) : 0;
    const gy = 61, lift = hop * 9, sq = p.mode === 'move' ? (Math.cos(p.p) > 0.6 ? 1.2 : -hop * 0.8) : Math.sin(p.p) * 0.4;
    const b: V = [28 + a.push * 0.6, gy - 12 - lift + sq];
    // hind leg folded (thigh + long foot), stretched in the air
    const ext = hop;
    const thigh: V = add(b, [-9 + ext * -2, 6 + ext * 3]);
    leg(c, add(b, [-6, 4]), [b[0] - 13 - ext * 6, gy - 1.5 - lift * (1 - ext) - (1 - ext) * 0], 16, 4.5, 2.4, 1, TOAD.skin, 1.5, { paw: 3.2, bias: -0.25 });
    c.E(thigh, 6, 4.5, -0.4, TOAD.skin, 6.2, { bevel: 3, pat: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), 1) > 0.88 ? 0.8 : 0), alt: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), 1) > 0.88 ? TOAD.wart : null), glow: 0 });
    leg(c, add(thigh, [-2, 2]), [b[0] - 9 - ext * 8, gy - 1.5 - lift * (1 - ext)], 12, 2.8, 2, 1, TOAD.skin, 6.25, { paw: 3.4 });
    c.U([c.e(b, 14, 10.5), c.e(add(b, [7, -5]), 8.5, 7)], 3, TOAD.skin, 5, { bevel: 6, alt: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), 1) > 0.9 && y < b[1] + 2 ? TOAD.wart : y > b[1] + 4 ? TOAD.belly : null), pat: (x, y) => (hash(Math.floor(x / 2), Math.floor(y / 2), 1) > 0.9 ? 0.9 : 0) });
    // glowing warts layer for bloom
    for (let i = 0; i < 6; i++) c.E(add(b, [-9 + i * 3.4, -6 + Math.sin(i * 2.3) * 2.5]), 1.1, 1.1, 0, TOAD.wart, 5.2, { glow: 0.9, line: false, bevel: 0.8 });
    leg(c, add(b, [7, 3]), [b[0] + 10 + a.push * 0.3, gy - 1.5 - lift * 0.9], 11, 2.2, 1.8, -1, TOAD.skin, 6.3, { paw: 2.4 });
    // wide mouth line, bulging eye, golden coin
    c.C(add(b, [6, 0]), add(b, [15, -2]), 0.5, 0.5, TOAD.dark, 5.3, { flat: true, line: false });
    c.E(add(b, [8, -11]), 4, 3.6, 0, TOAD.skin, 5.4, { bevel: 2 });
    eye(c, add(b, [9, -11.5]), 2.2, '#ff3a5a', 5.5, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8, 0.6);
    const coin = add(b, [15.5, -1.5 + a.open * 3]);
    c.E(coin, 3, 3.2, 0, TOAD.coin, 5.6, { spec: 1, bevel: 1.5, glow: 0.35 });
    c.P([add(coin, [-1, -1]), add(coin, [1, -1]), add(coin, [1, 1]), add(coin, [-1, 1])], 0, R('#8a5a10', 2), 5.61, { flat: true, line: false });
    return { saddle: add(b, [0, -10]), rein: coin, bodyZ: 5, gy };
  },
};

const SQ = { fur: R('#9ee8c8', 5, 0.55), belly: R('#fff8ea', 4, 0.3), memb: R('#68c8b8', 4, 0.4), dark: R('#2a5a5a', 3), wind: R('#e8fff8', 3, 0.2) };
const phongthu: ArtDef = {
  w: 64,
  draw(c, p) {
    const a = atkCurve(p);
    const glide = Math.sin(p.p) * 1.5;
    const b: V = [32 + a.push, 40 + glide];
    // membrane spans fore-to-hind paws (glider pose)
    const fl: V = add(b, [11, 5 + Math.sin(p.p + 1) * 1.2]), hl: V = add(b, [-11, 6 - Math.sin(p.p + 1) * 1.2]);
    c.P([add(b, [8, -2]), fl, add(b, [0, 9 + Math.sin(p.p) * 1]), hl, add(b, [-8, -1])], 1.2, SQ.memb, 4.8, { bevel: 2, pat: (x, _y) => (Math.abs(Math.sin(x * 0.8)) < 0.15 ? -0.4 : 0) });
    c.E(fl, 1.8, 1.4, 0, SQ.dark, 4.85, { line: false }); c.E(hl, 1.8, 1.4, 0, SQ.dark, 4.85, { line: false });
    fluffTail(c, add(b, [-8, -2]), Math.PI + 0.6, 3.6, [3, 5, 6, 5.6, 4, 2], p.p, 0.12, SQ.fur, SQ.belly, 4.5, -0.3);
    c.E(b, 10, 6.5, 0, SQ.fur, 5, { bevel: 4, pat: furStroke, alt: (_x, y) => (y > b[1] + 2 ? SQ.belly : null) });
    const h: V = add(b, [9, -5]);
    c.E(h, 6, 5.4, 0, SQ.fur, 6, { bevel: 3, alt: (x, y) => (y > h[1] + 1.5 && x > h[0] - 1 ? SQ.belly : null) });
    ear(c, add(h, [-1, -4]), -1.8, 4.5, 2, SQ.fur, R('#ffc0d4', 3), 6.2, 1);
    eye(c, add(h, [2, -0.6]), 2, '#2a1a40', 6.3, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8);
    c.E(add(h, [5.6, 1]), 0.9, 0.7, 0, SQ.dark, 6.31, { line: false, spec: 1 });
    c.E(add(h, [2.5, 2.6]), 1.6, 1, 0, R('#ffaacc', 2), 6.32, { flat: true, line: false });
    // wind ribbon it rides
    c.T(chain(add(b, [-14, 14]), -0.1, 5, 6, 0.03, p.p * 2, 0.18), [0.6, 1, 1.2, 1.2, 1, 0.7, 0.3], SQ.wind, 3, { glow: 0.7, line: false, flat: true });
    return { saddle: b, rein: h, bodyZ: 5, gy: 61 };
  },
};

import { ART2 } from './bestiary2';
export const ART: Record<string, ArtDef> = { ...ART2, linhho, viemlang, truchung, thanhloc, hoakylan, nhamquy, ngacthu, tinhthach, docthiem, phongthu };
export { eye, EYE_DARK, hex, wing };
