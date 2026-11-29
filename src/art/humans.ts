/** Humanoid rig: hero / NPC in side, front and back views, plus the riding pose used inside mount composites. */
import type { RGB } from './painter';
import { Ctx, type V, type Pose, R, chain, add, polar, eye, leg } from './rig';

export type View = 'side' | 'front' | 'back';
export interface HumanCfg {
  skin: RGB[]; hair: RGB[]; robe: RGB[]; inner: RGB[]; sash: RGB[]; boots: RGB[]; trim: RGB[];
  hairStyle: 'ponytail' | 'topknot' | 'hat' | 'elder'; iris: string; skirt?: number; beard?: RGB[]; staff?: boolean;
}
export const HUMANS: Record<string, HumanCfg> = {
  hero_nu: { skin: R('#f6cfae', 4, 0.32, 14), hair: R('#2c2654', 5, 0.4), robe: R('#e04656', 5, 0.5), inner: R('#f6f0e2', 4, 0.28), sash: R('#f4c04a', 4, 0.45), boots: R('#4a2e2a', 3, 0.35), trim: R('#ffe27a', 3, 0.3), hairStyle: 'ponytail', iris: '#6a3a9a', skirt: 1 },
  hero_nam: { skin: R('#eec2a0', 4, 0.32, 14), hair: R('#2a201e', 5, 0.38), robe: R('#3a78c8', 5, 0.5), inner: R('#f2eee2', 4, 0.28), sash: R('#e84a3a', 4, 0.45), boots: R('#3a2a28', 3, 0.35), trim: R('#ffd25a', 3, 0.3), hairStyle: 'topknot', iris: '#3a2a1a' },
  npc_thuongnhan: { skin: R('#e8b890', 4, 0.32, 14), hair: R('#3a2a1e', 4, 0.38), robe: R('#d8862e', 5, 0.5), inner: R('#f4e8c8', 4, 0.28), sash: R('#7a3a2a', 4, 0.4), boots: R('#3a2a28', 3, 0.35), trim: R('#ffe27a', 3, 0.3), hairStyle: 'hat', iris: '#2a1a10', skirt: 1.4 },
  npc_truonglao: { skin: R('#e6c0a0', 4, 0.32, 14), hair: R('#eceae6', 4, 0.3), robe: R('#6a4ab8', 5, 0.5), inner: R('#f0eadc', 4, 0.28), sash: R('#f4c04a', 4, 0.45), boots: R('#2a2030', 3, 0.35), trim: R('#ffe27a', 3, 0.3), hairStyle: 'elder', iris: '#2a1a10', skirt: 2, beard: R('#f4f2ee', 3, 0.25), staff: true },
};

export interface ZMap { farArm: number; farLeg: number; body: number; nearLeg: number; nearArm: number; head: number; alpha?: number }
const ZN: ZMap = { farArm: 2, farLeg: 3, body: 5, nearLeg: 6, nearArm: 7, head: 8 };
const TALIS = R('#ffe9a0', 3, 0.3);

/** Draw a human. `ride` places the pelvis at a seat with reins to a target, legs straddling the mount. */
export function human(c: Ctx, p: Pose, view: View, h: HumanCfg, ride?: { rein: V; speed: number; z: ZMap }): V {
  let handOut: V = [0, 0];
  const z = ride?.z ?? ZN, al = z.alpha;
  const o = { alpha: al } as const;
  const walk = p.mode === 'move' && !ride, atk = p.mode === 'atk';
  const sw = walk ? Math.sin(p.p) : 0;
  const bob = walk ? -Math.abs(Math.cos(p.p)) * 1.2 + 0.6 : ride ? Math.sin(p.p * 2 - 0.7) * 0.6 * ride.speed : Math.sin(p.p) * 0.35;
  const lean = ride ? 0.08 + ride.speed * 0.12 + Math.sin(p.p * 2) * 0.04 * ride.speed : atk ? [0, -0.1, 0.18, 0.12, 0.04][Math.floor(p.t * 5)] : walk ? 0.06 : 0;
  const hip: V = [32, 41 + bob];
  const neck: V = add(hip, polar(-Math.PI / 2 + lean, 15));
  const head: V = add(neck, [lean * 6 + (view === 'side' ? 1 : 0), -8.5]);
  const S = view === 'side';
  // ---- legs
  if (ride) {
    const knee: V = add(hip, [5.5, 4.5]), foot: V = add(knee, [-1.5 + Math.sin(p.p * 2) * 0.5 * ride.speed, 9]);
    c.C(hip, knee, 4, 3.2, h.robe, z.nearLeg, { ...o, group: 40, bevel: 2 });
    c.C(knee, foot, 2.8, 2.2, h.inner, z.nearLeg + 0.001, { ...o, group: 40, bevel: 1.5 });
    c.E(add(foot, [1.2, 0.8]), 3, 1.8, 0, h.boots, z.nearLeg + 0.01, { ...o, bevel: 1 });
  } else if (S) {
    for (const [far, ph] of [[true, Math.PI], [false, 0]] as const) {
      const s = walk ? Math.sin(p.p + ph) : 0, lift = walk ? Math.max(0, -Math.cos(p.p + ph)) * 3 : 0;
      const hp = add(hip, [far ? -1 : 1, 1]), ft: V = [hp[0] + s * 6 + (atk ? (far ? -3 : 4) * Math.min(1, p.t * 3) : 0), 59 - lift];
      leg(c, hp, ft, 20.5, 3.2, 2.4, -1, h.inner, far ? z.farLeg : z.nearLeg, { ...o, bias: far ? -0.22 : 0 });
      c.P([[ft[0] - 2.4, ft[1] - 3], [ft[0] + 2, ft[1] - 3], [ft[0] + 4, ft[1] + 1.5], [ft[0] - 2.6, ft[1] + 1.5]], 0.8, h.boots, (far ? z.farLeg : z.nearLeg) + 0.01, { ...o, bevel: 1, bias: far ? -0.2 : 0 });
    }
  } else {
    for (const sx of [-1, 1]) {
      const s = walk ? Math.sin(p.p + (sx > 0 ? 0 : Math.PI)) : 0;
      const ft: V = [hip[0] + sx * 3.6, 59 - Math.max(0, s) * 2.6];
      c.C(add(hip, [sx * 3, 1]), ft, 3.2, 2.5, h.inner, z.nearLeg, { ...o, group: 41, bevel: 1.5 });
      c.E(add(ft, [0, 1]), 2.8, 2, 0, h.boots, z.nearLeg + 0.01, { ...o, bevel: 1 });
    }
  }
  // ---- robe / torso
  const sk = h.skirt ?? 0;
  const rb = (x: number) => (view === 'back' ? -x : x);
  const torso: V[] = S
    ? [add(neck, [-4.5, 0]), add(neck, [4.5, 0]), add(hip, [5 + lean * 4, 0]), add(hip, [6 + sk + sw * 1.5, 8 + sk * 2]), add(hip, [-6 - sk - sw * 1.5 - (ride ? 3 : 0), 8 + sk * 2 - (ride ? 4 : 0)]), add(hip, [-5, 0])]
    : [add(neck, [-6, 0.5]), add(neck, [6, 0.5]), add(hip, [6.5, 0]), add(hip, [7.5 + sk, 9 + sk * 2]), add(hip, [-7.5 - sk, 9 + sk * 2]), add(hip, [-6.5, 0])];
  c.P(torso, 1.6, h.robe, z.body, { ...o, bevel: 4, group: 42, pat: (x, y) => (Math.abs(Math.sin(x * 1.3 + y * 0.2)) < 0.12 && y > hip[1] ? -0.5 : 0) });
  if (view !== 'back') c.P(S ? [add(neck, [1.5, 0.2]), add(neck, [4.6, 0.2]), add(hip, [5.2, -1])] : [add(neck, [-2.6, 0.2]), add(neck, [2.6, 0.2]), add(hip, [0, -2])], 0.3, h.inner, z.body + 0.01, { ...o, bevel: 1, line: false });
  c.C(add(hip, [rb(S ? -5.4 : -6.6), -1.5]), add(hip, [rb(S ? 5.6 : 6.6), -1.5]), 1.8, 1.8, h.sash, z.body + 0.02, { ...o, bevel: 1, spec: 1 });
  if (S && !ride) c.T(chain(add(hip, [-4, -1]), 1.9, 3, 3, 0.15, p.p, walk ? 0.25 : 0.06), [1.2, 1.1, 0.9, 0.5], h.sash, z.body + 0.03, { ...o, line: false });
  c.C(add(hip, [-7 - sk, 8.6 + sk * 2]), add(hip, [7 + sk, 8.6 + sk * 2]), 0.7, 0.7, h.trim, z.body + 0.021, { ...o, line: false, flat: true });
  // ---- arms
  const shN: V = add(neck, S ? [1, 2] : [6, 2.4]), shF: V = add(neck, S ? [-1.5, 2] : [-6, 2.4]);
  const arm = (sh: V, hand: V, zz: number, bias: number, talisman = false) => {
    const el: V = add([(sh[0] + hand[0]) / 2, (sh[1] + hand[1]) / 2], [S ? -1.2 : 0, 1.2]);
    c.C(sh, el, 2.6, 2.2, h.robe, zz, { ...o, group: 43 + zz, bias, bevel: 1.5 });
    c.C(el, hand, 2.3, 2.4, h.robe, zz + 0.001, { ...o, group: 43 + zz, bias, bevel: 1.5 });
    c.E(hand, 1.7, 1.7, 0, h.skin, zz + 0.01, { ...o, bevel: 1, bias });
    if (talisman) { c.P([add(hand, [1, -4]), add(hand, [5, -4]), add(hand, [5, 3]), add(hand, [1, 3])], 0.2, TALIS, zz + 0.02, { ...o, glow: 0.9, bevel: 1, line: false }); c.C(add(hand, [2.2, -2]), add(hand, [3.8, 1.5]), 0.45, 0.45, R('#d83a2a', 2), zz + 0.03, { ...o, flat: true, line: false, glow: 0.6 }); }
  };
  if (ride) {
    const rp = ride.rein;
    const tgt: V = [Math.min(rp[0], neck[0] + 12), Math.max(neck[1] + 6, Math.min(rp[1], neck[1] + 11))];
    arm(shF, add(tgt, [-1, -0.5]), z.farArm, -0.2);
    arm(shN, tgt, z.nearArm, 0);
    handOut = tgt;
  } else if (S) {
    const a = atk ? [0, -0.6, 1.4, 1.2, 0.5][Math.floor(p.t * 5)] : 0;
    arm(shF, add(shF, [-sw * 4, 10]), z.farArm, -0.22);
    arm(shN, atk ? add(shN, [3 + a * 6, 8 - a * 6]) : add(shN, [sw * 4, 10]), z.nearArm, 0, atk && p.t > 0.25);
  } else {
    arm(shF, add(shF, [-1.2, 10.5 + sw * 1.2]), view === 'back' ? z.nearArm : z.farArm + 4.5, 0);
    arm(shN, add(shN, [1.2, 10.5 - sw * 1.2]), view === 'back' ? z.nearArm : z.farArm + 4.5, 0, atk && p.t > 0.25);
  }
  if (h.staff && !ride) { const g: V = add(shN, S ? [3, 10] : [2, 10]); c.C(add(g, [0, -22]), add(g, [0, 16]), 0.9, 0.9, R('#7a4a2a', 3), z.nearArm - 0.01, { ...o, bevel: 0.6 }); c.E(add(g, [0, -23]), 2.6, 2.6, 0, R('#8af0ff', 3), z.nearArm, { ...o, glow: 1, spec: 1 }); }
  // ---- head
  const hz = z.head;
  c.C(add(neck, [0, 1]), add(neck, [0, -2]), 2, 2, h.skin, hz - 0.05, { ...o, bevel: 1, line: false });
  c.E(head, 7.6, 7.8, 0, h.skin, hz, { ...o, bevel: 4 });
  const hairTop = add(head, [S ? -1.2 : 0, -2.2]);
  if (h.hairStyle !== 'hat') c.E(hairTop, 8.4, 7.2, 0, h.hair, hz + (view === 'back' ? 0.1 : -0.02), { ...o, bevel: 3, spec: 1, pat: (x, y) => (Math.abs(Math.sin((x - y * 0.6) * 0.9)) < 0.18 ? -0.4 : 0) });
  if (view !== 'back') {
    // face, bangs and side locks
    if (S) {
      c.P([add(head, [-6, -6]), add(head, [6.5, -6.8]), add(head, [7.6, -2]), add(head, [3.5, -3.5]), add(head, [0.5, -1.5]), add(head, [-6, 2])], 1.2, h.hair, hz + 0.05, { ...o, bevel: 2, spec: 1 });
      eye(c, add(head, [3.6, 0.6]), 1.25, h.iris, hz + 0.1, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8);
      c.E(add(head, [3.8, 3.4]), 1.3, 0.7, 0, R('#ff9a9a', 2), hz + 0.09, { ...o, flat: true, line: false });
    } else {
      c.P([add(head, [-8, -2]), add(head, [-7, -7]), add(head, [7, -7]), add(head, [8, -2]), add(head, [3, -4]), add(head, [0, -2.5]), add(head, [-3, -4])], 1.2, h.hair, hz + 0.05, { ...o, bevel: 2, spec: 1 });
      for (const dx of [-3, 3]) eye(c, add(head, [dx, 0.8]), 1.25, h.iris, hz + 0.1, p.mode === 'idle' && p.t > 0.7 && p.t < 0.8);
      for (const dx of [-4.5, 4.5]) c.E(add(head, [dx, 3.4]), 1.2, 0.7, 0, R('#ff9a9a', 2), hz + 0.09, { ...o, flat: true, line: false });
    }
  }
  const flow = walk || ride ? 0.28 : 0.08, back = view === 'back';
  if (h.hairStyle === 'ponytail') {
    const root = add(head, [S ? -6 : 0, -4]);
    const pts = chain(root, S ? Math.PI * 0.8 : Math.PI / 2, 4, 5, S ? -0.2 : 0, p.p * (ride ? 2 : 1), flow);
    c.T(pts, [2.6, 3.2, 3, 2.4, 1.6, 0.6], h.hair, S || back ? hz + (back ? 0.2 : -0.5) : hz - 0.5, { ...o, bevel: 1.5, spec: 1 });
    c.E(root, 1.8, 1.8, 0, h.trim, hz + (back || S ? 0.21 : -0.49), { ...o, spec: 1, line: false });
  } else if (h.hairStyle === 'topknot') {
    c.E(add(head, [S ? -2 : 0, -9.5]), 3.2, 2.8, 0, h.hair, hz + 0.06, { ...o, spec: 1, bevel: 1.5 });
    c.C(add(head, [-7.5, -3.5]), add(head, [7.5, -3.5]), 1, 1, h.sash, hz + 0.07, { ...o, line: false, bevel: 0.6 });
    if (S) c.T(chain(add(head, [-7, -3.5]), Math.PI * 0.85, 3, 3, 0.1, p.p * 1.5, flow), [1, 0.9, 0.8, 0.4], h.sash, hz - 0.3, { ...o, line: false });
  } else if (h.hairStyle === 'hat') {
    c.E(add(head, [0, -5.5]), 12, 3, 0, R('#c8a060', 4, 0.4), hz + 0.12, { ...o, bevel: 1.5, pat: (x) => (Math.floor(x) % 3 === 0 ? -0.3 : 0) });
    c.E(add(head, [0, -8]), 5, 3.5, 0, R('#c8a060', 4, 0.4), hz + 0.13, { ...o, bevel: 2 });
  } else {
    c.E(add(head, [S ? -2 : 0, -9]), 3.4, 3, 0, h.hair, hz + 0.06, { ...o, spec: 1 });
  }
  if (h.beard && view !== 'back') c.T([add(head, [S ? 3 : 0, 4]), add(head, [S ? 3.5 : 0, 9]), add(head, [S ? 2 : 0, 14 + Math.sin(p.p) * 0.6])], [3.4, 2.6, 0.8], h.beard, hz + 0.11, { ...o, bevel: 1.5 });
  return handOut;
}
