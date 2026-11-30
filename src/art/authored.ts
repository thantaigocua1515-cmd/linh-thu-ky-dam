/** Decodes the hand-drawn AssetStudio hero sheets into painted frames. */
import type { Painted } from './painter';
import type { Mode } from './rig';
import type { View } from './humans';
import { AUTHORED_HEROES } from './authoredData';

export const AW = 52, AH = 64;
/** Rider pelvis (sheet pixels) that sits on the mount's saddle point. */
export const A_SEAT: [number, number] = [28, 46];
const TOK = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MODE_TAG: Record<Mode, string> = { idle: 'idle', move: 'walk', atk: 'atk' };
const cache = new Map<string, Painted>();

export const isAuthored = (key: string) => !!AUTHORED_HEROES[key];

function decode(key: string, tag: string, i: number): Painted {
  const id = key + '|' + tag + '|' + i;
  let p = cache.get(id);
  if (p) return p;
  const s = AUTHORED_HEROES[key], src = s.tags[tag][i];
  const rgb = s.pal.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const glowSet = new Set(s.glow);
  const col = new Uint8ClampedArray(new ArrayBuffer(AW * AH * 4)), glow = new Uint8ClampedArray(new ArrayBuffer(AW * AH * 4));
  let k = 0, n = 0, anyGlow = false;
  for (const ch of src) {
    if (ch >= '0' && ch <= '9') { n = n * 10 + +ch; continue; }
    const run = n || 1; n = 0;
    if (ch !== '.') {
      const pi = TOK.indexOf(ch), c = rgb[pi], g = glowSet.has(pi);
      for (let j = k; j < k + run; j++) {
        col.set([c[0], c[1], c[2], 255], j * 4);
        if (g) { glow.set([c[0], c[1], c[2], 255], j * 4); anyGlow = true; }
      }
    }
    k += run;
  }
  const mk = (d: Uint8ClampedArray<ArrayBuffer>) => {
    const c = document.createElement('canvas'); c.width = AW; c.height = AH;
    c.getContext('2d')!.putImageData(new ImageData(d, AW, AH), 0, 0);
    return c;
  };
  p = { color: mk(col), glow: anyGlow ? mk(glow) : null };
  cache.set(id, p);
  return p;
}

/** Authored views are front, side and back; quarter views reuse the side art (the billboard mirrors west). */
export function authoredFrames(key: string, view: View, mode: Mode): Painted[] {
  const v = view === 'front' || view === 'back' ? view : 'side';
  const tag = MODE_TAG[mode] + '_' + v;
  return AUTHORED_HEROES[key].tags[tag].map((_, i) => decode(key, tag, i));
}

/** Seated rider frame for a mount frame: far leg (drawn behind the mount), body, and rein hand. */
export function authoredRider(key: string, mode: 'idle' | 'move', i: number, n: number) {
  const s = AUTHORED_HEROES[key], tag = 'ride_' + mode, m = s.tags[tag].length, j = Math.floor((i / n) * m) % m;
  return { far: decode(key, 'ridefar_' + mode, j), body: decode(key, tag, j), hand: s.hands[tag][j] };
}
