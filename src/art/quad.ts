/** Quadruped base body shared by fox, bear, deer, qilin, wolf, turtle, crocodile, pangolin. */
import type { RGB } from './painter';
import { Ctx, type V, type Pose, gait, atkCurve, leg, leg3, eye, add, polar, R } from './rig';

export interface QCfg {
  cx: number; legLen: number; bodyLen: number; bodyH: number; chest?: number; haunch?: number;
  legR: [number, number]; paw: number; hoof?: boolean; pawRamp?: RGB[];
  neck: V; neckR: number; headR: number; snout: [number, number, number];
  fur: RGB[]; belly?: RGB[]; legRamp?: RGB[]; nose: RGB[];
  stride: number; lift: number; iris: string; eyeGlow?: number; eyeR?: number;
  bodyPat?: (x: number, y: number) => number; headPat?: (x: number, y: number) => number;
  spread?: number; mouth?: RGB[]; jaw?: number; noHead?: boolean;
}
export interface Q { gy: number; sh: V; hip: V; head: V; snout: V; mouth: V; tail: V; back: V; bodyY: number; top: number; open: number; pose: Pose; facing: number }

const MOUTH: RGB[] = R('#9a2a3e', 3, 0.4);
export function quad(c: Ctx, pose: Pose, q: QCfg): Q {
  const gy = 61;
  const g = gait(pose, q.stride, q.lift);
  const a = atkCurve(pose);
  const cx = q.cx + a.push;
  const bodyY = gy - q.legLen - q.bodyH * 0.5 + g.bob + a.crouch;
  const chest = q.chest ?? q.bodyH * 0.55, haunch = q.haunch ?? q.bodyH * 0.52;
  const sh: V = [cx + q.bodyLen / 2 - chest * 0.6, bodyY - q.bodyH * 0.12];
  const hip: V = [cx - q.bodyLen / 2 + haunch * 0.6, bodyY - q.bodyH * 0.05];
  const sp = q.spread ?? 1.6;
  // legs: [front-near, hind-near, front-far, hind-far]
  const fHip: V = [sh[0] + 0.5, sh[1] + q.bodyH * 0.25], hHip: V = [hip[0] - 0.5, hip[1] + q.bodyH * 0.22];
  const foot = (h: V, i: number, far: boolean): V => [h[0] + g.legs[i][0] + (far ? sp : 0), gy - q.paw * 0.55 - g.legs[i][1] - (far ? 0.8 : 0)];
  const lr = q.legRamp ?? q.fur;
  const short = q.legLen < 13;
  const L = (h: V, i: number, bend: number, far: boolean) => {
    const hp = far ? add(h, [sp, -0.5]) : h, ft = foot(h, i, far), len = (gy - h[1]) * 1.05;
    const r0 = q.legR[0] * (far ? 0.92 : 1), z = far ? 1 + i * 0.01 : 6 + i * 0.01;
    const o = { paw: q.paw, pawRamp: q.pawRamp, hoof: q.hoof, bias: far ? -0.2 : 0 };
    const lift = q.lift > 0 ? g.legs[i][1] / q.lift : 0;
    if (short) leg(c, hp, ft, len, r0, q.legR[1], -bend * 0.35, lr, z, o);
    else leg3(c, hp, ft, len, r0, q.legR[1], bend < 0, lift, lr, z, o);
  };
  L(fHip, 2, -1, true); L(hHip, 3, 1, true);
  L(fHip, 0, -1, false); L(hHip, 1, 1, false);
  // torso: chest + haunch + belly sling, one soft mass
  c.U([c.e([sh[0] - 1, bodyY - 0.5], chest, q.bodyH * 0.55, -0.15 + g.pitch), c.e([hip[0], bodyY], haunch, q.bodyH * 0.5),
    c.c([hip[0], bodyY + q.bodyH * 0.1], [sh[0], bodyY + q.bodyH * 0.08], q.bodyH * 0.4, q.bodyH * 0.42)], 3, q.fur, 5,
  { group: 1, bevel: q.bodyH * 0.35, pat: q.bodyPat, alt: q.belly ? (x, y) => (y > bodyY + q.bodyH * 0.2 + Math.sin(x * 0.5) * 0.6 ? q.belly! : null) : undefined });
  const lowerHead = pose.mode === 'atk' ? a.open * 2.5 : pose.mode === 'move' ? -g.bob * 0.6 : Math.sin(pose.p + 1) * 0.4;
  const head: V = [sh[0] + q.neck[0] + a.open * 2, sh[1] + q.neck[1] + lowerHead];
  const top = Math.min(bodyY - q.bodyH * 0.55, head[1] - q.headR);
  let snout: V = head, mouth: V = head;
  if (!q.noHead) {
    c.C([sh[0] - 1, sh[1] + 1], [head[0] - q.headR * 0.4, head[1] + q.headR * 0.2], q.neckR * 1.15, q.neckR * 0.85, q.fur, 5.2, { group: 1, bevel: q.neckR * 0.7, pat: q.bodyPat });
    const [sl, sr, droop] = q.snout;
    const sa = droop + (pose.mode === 'atk' ? -a.open * 0.15 : 0);
    const sBase: V = add(head, [q.headR * 0.35, q.headR * 0.18]);
    snout = add(sBase, polar(sa, sl));
    c.U([c.e(head, q.headR, q.headR * 0.9), c.c(sBase, snout, sr, sr * 0.72)], 1.8, q.fur, 7, { group: 2, bevel: q.headR * 0.6, pat: q.headPat ?? q.bodyPat, alt: q.belly ? (x, y) => (y > head[1] + q.headR * 0.35 && x > head[0] - q.headR * 0.4 ? q.belly! : null) : undefined });
    const open = a.open * (q.jaw ?? 1);
    mouth = add(sBase, polar(sa + 0.3, sl * 0.7));
    if (open > 0.05) {
      const ja = sa + 0.25 + open * 0.55, jTip = add(sBase, polar(ja, sl * 0.9));
      c.C(add(sBase, [-1, 1]), add(sBase, polar(sa + 0.35, sl * 0.85)), sr * 0.75, sr * 0.4, q.mouth ?? MOUTH, 6.9, { line: false, bevel: 1 });
      c.C(add(sBase, [-1, 1.2]), jTip, sr * 0.62, sr * 0.45, q.belly ?? q.fur, 7.05, { group: 3, bevel: 1.2 });
      c.C(add(snout, [-0.6, sr * 0.55]), add(snout, [-0.4, sr * 0.55 + 1.2]), 0.5, 0.35, [[255, 250, 235]], 7.06, { flat: true, line: false });
    }
    c.E(add(snout, [-0.2, -sr * 0.35]), Math.max(0.9, sr * 0.38), Math.max(0.7, sr * 0.3), 0, q.nose, 7.1, { bevel: 0.8, spec: 1, line: false });
    const blink = pose.mode === 'idle' && pose.t > 0.7 && pose.t < 0.8;
    eye(c, add(head, [q.headR * 0.3, -q.headR * 0.18]), q.eyeR ?? Math.max(1.1, q.headR * 0.24), q.iris, 7.3, blink, q.eyeGlow);
  }
  const tail: V = [hip[0] - haunch * 0.75, bodyY - q.bodyH * 0.22];
  const back: V = [(sh[0] + hip[0]) / 2 + 1, bodyY - q.bodyH * 0.5];
  return { gy, sh, hip, head, snout, mouth, tail, back, bodyY, top, open: a.open, pose, facing: 1 };
}
