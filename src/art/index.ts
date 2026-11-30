/** Sprite factory: turns art definitions into painted frames. */
import { paint, type Painted } from './painter';
import { Ctx, PPU, PAD, type Mode } from './rig';
import { ART } from './bestiary';

export const FRAMES: Record<Mode, number> = { idle: 4, move: 8, atk: 5 };

export function speciesFrames(id: string, size: number, mode: Mode, n?: number): Painted[] {
  const def = ART[id];
  n ??= def.frames ? def.frames[['idle', 'move', 'atk'].indexOf(mode)] : FRAMES[mode];
  const H = Math.round(size * PPU * PAD), k = H / 64, W = Math.round(def.w * k);
  const out: Painted[] = [];
  for (let i = 0; i < n; i++) {
    const c = new Ctx(k);
    def.draw(c, { mode, t: i / n, p: (i / n) * Math.PI * 2 });
    out.push(paint(W, H, c.parts));
  }
  return out;
}

import { human, HUMANS, SEAT_Y, type View } from './humans';
import { R } from './rig';
import { isAuthored, authoredFrames, authoredRider, A_SEAT } from './authored';
import type { V } from './rig';

export const HERO_H = 1.75;
const HW = 52;
export function humanFrames(key: string, view: View, mode: Mode, n = FRAMES[mode]): Painted[] {
  if (isAuthored(key)) return authoredFrames(key, view, mode);
  const H = Math.round(HERO_H * PPU * PAD), k = H / 64, W = Math.round(HW * k);
  const out: Painted[] = [];
  for (let i = 0; i < n; i++) {
    const c = new Ctx(k, (W - 64 * k) / 2, 0);
    human(c, { mode, t: i / n, p: (i / n) * Math.PI * 2 }, view, HUMANS[key]);
    out.push(paint(W, H, c.parts));
  }
  return out;
}

export interface RideSheet { idle: Painted[]; move: Painted[]; hScale: number; wScale: number }
const RIDER_A = 236;
const SADDLE = R('#8a3a2a', 4, 0.45), BLANKET = R('#2e5aa8', 4, 0.45), GOLD = R('#f4c04a', 3, 0.4), REIN = R('#5a2a1e', 2, 0.3);

/** Mount + rider painted together so legs straddle, reins reach the head and both share one gait. */
export function rideFrames(mountId: string, size: number, heroKey: string): RideSheet {
  const def = ART[mountId];
  const Hm = Math.round(size * PPU * PAD), km = Hm / 64, Wm = Math.round(def.w * km);
  const kh = Math.round(HERO_H * PPU * PAD) / 64;
  const probe = new Ctx(km);
  const a0 = def.draw(probe, { mode: 'idle', t: 0, p: 0 });
  const top = Math.max(0, Math.ceil(39 * kh - a0.saddle[1] * km));
  const side = Math.max(0, Math.ceil(22 * kh - a0.saddle[0] * km), Math.ceil(a0.saddle[0] * km + 16 * kh - Wm));
  const W = Wm + side * 2, H = Hm + top;
  const res: RideSheet = { idle: [], move: [], hScale: H / Hm, wScale: W / Wm };
  for (const mode of ['idle', 'move'] as const) {
    const n = def.frames ? def.frames[mode === 'idle' ? 0 : 1] : FRAMES[mode];
    for (let i = 0; i < n; i++) {
      const pose = { mode, t: i / n, p: (i / n) * Math.PI * 2 };
      const mc = new Ctx(km, side, top);
      const an = def.draw(mc, pose);
      const seat = mc.px(an.saddle), rein = mc.px(an.rein);
      const bird = an.seat === 'bird', neck = an.seat === 'neck';
      // saddle + blanket
      const sw = bird ? 6 : neck ? 6.5 : 8;
      const o = { alpha: RIDER_A };
      mc.P([add(an.saddle, [-sw, -0.5]), add(an.saddle, [sw * 0.8, -0.5]), add(an.saddle, [sw * 0.6, 6]), add(an.saddle, [-sw * 0.75, 6.5])], 1.5, BLANKET, 5.3, { ...o, bevel: 2, pat: (x, y) => (Math.abs(((x + y) % 3)) < 0.8 ? -0.3 : 0) });
      mc.C(add(an.saddle, [-sw * 0.8, 6]), add(an.saddle, [sw * 0.65, 5.6]), 0.8, 0.8, GOLD, 5.31, { ...o, line: false, spec: 1 });
      mc.E(add(an.saddle, [0, -0.6]), sw * 0.75, 2.6, 0, SADDLE, 5.32, { ...o, bevel: 1.5, spec: 1 });
      mc.C(add(an.saddle, [-sw * 0.7, -2.5]), add(an.saddle, [-sw * 0.55, 0]), 1.2, 1.4, SADDLE, 5.33, { ...o, bevel: 1 });
      if (isAuthored(heroKey)) { res[mode].push(authoredRide(mc, W, H, seat, rein, km, pose, authoredRider(heroKey, mode, i, n))); continue; }
      // rider: pelvis on the seat, sharing the mount's gait phase
      const rc = new Ctx(kh, seat[0] - 32 * kh, seat[1] - SEAT_Y * kh);
      const hand = human(rc, pose, 'side', HUMANS[heroKey], {
        rein: rc.du(rein), speed: mode === 'move' ? 1 : 0.25,
        z: { farArm: 5.36, farLeg: -1, body: 5.5, nearLeg: 6.6, nearArm: 7.4, head: 5.7, alpha: RIDER_A },
      });
      mc.parts.push(...rc.parts);
      const hp = rc.px(hand);
      // reins: sagging strap from hand to the mount's mouth
      mc.parts.push(...reins(hp, rein, km, pose, o).parts);
      const pt = paint(W, H, mc.parts);
      res[mode].push(pt);
    }
  }
  return res;
}
function reins(hp: V, rein: V, km: number, pose: { mode: Mode; p: number }, o: { alpha: number }): Ctx {
  const mid: V = [(hp[0] + rein[0]) / 2, Math.max(hp[1], rein[1]) + 2 * km + (pose.mode === 'move' ? Math.sin(pose.p * 2) * 0.8 : 0)];
  const pc = new Ctx(1);
  pc.T([hp, [(hp[0] + mid[0]) / 2, (hp[1] + mid[1]) / 2 + 0.6], mid, [(mid[0] + rein[0]) / 2, (mid[1] + rein[1]) / 2 + 0.6], rein], [0.6, 0.6, 0.6, 0.6, 0.6], REIN, 7.5, { ...o, line: false, flat: true });
  pc.E(rein, 1.2, 1.2, 0, GOLD, 7.51, { ...o, line: false, spec: 1 });
  return pc;
}
/** Hand-drawn rider: far leg behind the mount, body over the saddle, reins from the drawn hand. */
function authoredRide(mc: Ctx, W: number, H: number, seat: V, rein: V, km: number, pose: { mode: Mode; p: number }, r: ReturnType<typeof authoredRider>): Painted {
  const mount = paint(W, H, mc.parts);
  const ox = Math.round(seat[0] - A_SEAT[0]), oy = Math.round(seat[1] - A_SEAT[1]);
  const strap = paint(W, H, reins([r.hand[0] + ox + 0.5, r.hand[1] + oy + 0.5], rein, km, pose, { alpha: 255 }).parts);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d')!;
  g.drawImage(r.far.color, ox, oy); g.drawImage(mount.color, 0, 0); g.drawImage(r.body.color, ox, oy); g.drawImage(strap.color, 0, 0);
  return { color: out, glow: mount.glow };
}
function add(a: V, b: V): V { return [a[0] + b[0], a[1] + b[1]]; }
