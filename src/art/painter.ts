/**
 * Procedural pixel-art painter. Sprites are described as layered soft shapes (signed distance fields in pixel units),
 * rasterised one sample per pixel and shaded the way a pixel artist would: hue-shifted palette ramps, top-left key light,
 * pillow normals from the SDF gradient, ordered dither only inside shade transitions, cast shadow from parts in front,
 * darker contour lines where a part overlaps another, coloured selective outline and an emissive mask for bloom.
 */
export type RGB = [number, number, number];
export type SDF = (x: number, y: number) => number;

export interface Part {
  sdf: SDF;
  bb: [number, number, number, number];
  z: number;
  ramp: RGB[];
  bevel?: number;
  flat?: boolean;
  /** Emissive strength 0..1 written to the glow mask. */
  glow?: number;
  /** Shade offset in [-1,1] added before quantisation (stripes, scales, fur grain). */
  pat?: (x: number, y: number) => number;
  /** Swap the ramp per pixel (spots, belly patches). */
  alt?: (x: number, y: number) => RGB[] | null;
  spec?: number;
  /** Draw a contour against parts behind it (default true). */
  line?: boolean;
  /** Parts sharing a group don't draw contours between each other. */
  group?: number;
  dither?: number;
  /** Output alpha (255 default). Riders use <255 so the shader can skip mount hue-shift on them. */
  alpha?: number;
  /** Constant shade bias, e.g. far limbs are darker. */
  bias?: number;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
const L = (() => { const l = [-0.5, -0.7, 0.62]; const n = Math.hypot(...l); return l.map((v) => v / n); })();

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function rgb2hsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/** Hue-shifted ramp dark -> light: shadows drift toward violet-blue, lights toward warm yellow. */
export function ramp(base: string, n = 5, spread = 0.58, shift = 22): RGB[] {
  const [h, s, l] = rgb2hsl(hex(base));
  const out: RGB[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), k = t - 0.5;
    const toward = (tgt: number, amt: number) => { let d = ((tgt - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), amt); };
    const hh = k < 0 ? toward(250, -k * 2 * shift) : toward(55, k * 2 * shift * 0.8);
    const ll = Math.min(0.96, Math.max(0.05, l + k * spread));
    const ss = Math.min(1, s * (1 - Math.abs(k) * 0.45) + (k < 0 ? 0.08 : 0));
    out.push(hsl2rgb(hh, ss, ll));
  }
  return out;
}
export const flatRamp = (c: string): RGB[] => [hex(c)];

/* ---------------- shape helpers (pixel units, y down) ---------------- */
export function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0): { sdf: SDF; bb: Part['bb'] } {
  const c = Math.cos(rot), s = Math.sin(rot), r = Math.max(rx, ry);
  return {
    sdf: (x, y) => {
      const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
      const k = Math.hypot(u, v);
      return (k - 1) * Math.min(rx, ry);
    },
    bb: [cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1],
  };
}
/** Tapered capsule from (ax,ay) radius ra to (bx,by) radius rb. */
export function capsule(ax: number, ay: number, bx: number, by: number, ra: number, rb = ra): { sdf: SDF; bb: Part['bb'] } {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-6;
  return {
    sdf: (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      return Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) - (ra + (rb - ra) * t);
    },
    bb: [Math.min(ax - ra, bx - rb) - 1, Math.min(ay - ra, by - rb) - 1, Math.max(ax + ra, bx + rb) + 1, Math.max(ay + ra, by + rb) + 1],
  };
}
/** Polygon SDF; `round` inflates it to soften corners. */
export function poly(pts: [number, number][], round = 0): { sdf: SDF; bb: Part['bb'] } {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return {
    sdf: (px, py) => {
      let d = Infinity, inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        const ex = xj - xi, ey = yj - yi, wx = px - xi, wy = py - yi;
        const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-6)));
        d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return (inside ? -d : d) - round;
    },
    bb: [x0 - round - 1, y0 - round - 1, x1 + round + 1, y1 + round + 1],
  };
}
/** Tube along a polyline with per-point radius (tails, necks, serpents, stalks). */
export function tube(pts: [number, number][], radii: number[]): { sdf: SDF; bb: Part['bb'] } {
  const segs = pts.slice(1).map((p, i) => capsule(pts[i][0], pts[i][1], p[0], p[1], radii[i], radii[i + 1]));
  return union(segs);
}
export function union(list: { sdf: SDF; bb: Part['bb'] }[], k = 0): { sdf: SDF; bb: Part['bb'] } {
  const bb: Part['bb'] = [1e9, 1e9, -1e9, -1e9];
  for (const s of list) { bb[0] = Math.min(bb[0], s.bb[0]); bb[1] = Math.min(bb[1], s.bb[1]); bb[2] = Math.max(bb[2], s.bb[2]); bb[3] = Math.max(bb[3], s.bb[3]); }
  return {
    sdf: (x, y) => {
      let d = Infinity;
      for (const s of list) {
        const e = s.sdf(x, y);
        if (k > 0 && d < Infinity) { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (e - d)) / k)); d = e * (1 - h) + d * h - k * h * (1 - h); } else d = Math.min(d, e);
      }
      return d;
    },
    bb,
  };
}
export function subtract(a: { sdf: SDF; bb: Part['bb'] }, b: { sdf: SDF; bb: Part['bb'] }): { sdf: SDF; bb: Part['bb'] } {
  return { sdf: (x, y) => Math.max(a.sdf(x, y), -b.sdf(x, y)), bb: a.bb };
}
/** Quadratic bezier sampled into a polyline. */
export function bez(a: [number, number], c: [number, number], b: [number, number], n = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  return out;
}

/** Cheap deterministic hash noise for fur grain / speckles. */
export const hash = (x: number, y: number, s = 0): number => {
  let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export interface Painted { color: HTMLCanvasElement; glow: HTMLCanvasElement | null }

/** Rasterise `parts` into a W×H sprite. Pixel (x,y) samples at its centre. */
export function paint(W: number, H: number, parts: Part[], opts: { outline?: boolean; scale?: number } = {}): Painted {
  const ps = [...parts].sort((a, b) => b.z - a.z);
  const N = W * H, id = new Int16Array(N).fill(-1), shade = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = x + 0.5, sy = y + 0.5;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], b = p.bb;
      if (sx < b[0] || sx > b[2] || sy < b[1] || sy > b[3]) continue;
      if (p.sdf(sx, sy) < 0) { id[y * W + x] = i; break; }
    }
  }
  const col = new Uint8ClampedArray(N * 4), glow = new Uint8ClampedArray(N * 4);
  let anyGlow = false;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : id[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, i = id[k];
    if (i < 0) continue;
    const p = ps[i], sx = x + 0.5, sy = y + 0.5;
    let s: number;
    let r = p.ramp;
    if (p.alt) { const a = p.alt(sx, sy); if (a) r = a; }
    if (p.flat || r.length === 1) s = 0.6;
    else {
      const d = p.sdf(sx, sy), e = 0.6;
      let gx = p.sdf(sx + e, sy) - p.sdf(sx - e, sy), gy = p.sdf(sx, sy + e) - p.sdf(sx, sy - e);
      const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      const bev = p.bevel ?? 5, h = Math.min(1, -d / bev), hz = Math.sqrt(1 - (1 - h) * (1 - h));
      let nx = gx * (1 - hz * 0.85), ny = gy * (1 - hz * 0.85), nz = hz + 0.15;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const diff = nx * L[0] + ny * L[1] + nz * L[2];
      s = diff * 0.78 + 0.22;
      // cast shadow from a part in front, offset toward the light
      for (const o of [2, 3.5]) {
        const q = at(Math.floor(sx + L[0] * o * 1.4), Math.floor(sy + L[1] * o));
        if (q >= 0 && q !== i && ps[q].z > p.z + 0.01 && (p.group === undefined || ps[q].group !== p.group)) { s -= 0.22; break; }
      }
      if (p.spec) { const hl = Math.max(0, nx * -0.35 + ny * -0.5 + nz * 0.8); if (hl > 0.97 - p.spec * 0.05) s = 1.25; }
    }
    if (p.pat) s += p.pat(sx, sy) * 0.22;
    s += p.bias ?? 0;
    const n = r.length;
    let v = Math.max(0, Math.min(1.08, s)) * (n - 1) + BAYER[(y & 3) * 4 + (x & 3)] * (p.dither ?? 0.55);
    // contour: pixel touching a part in front of it
    let edge = false;
    if (p.line !== false) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = at(x + dx, y + dy);
      if (q >= 0 && q !== i && ps[q].z > p.z && ps[q].line !== false && (p.group === undefined || ps[q].group !== p.group)) { edge = true; break; }
    }
    if (edge) v = Math.min(v, 0.4) - 0.6;
    let c: RGB;
    if (v > n - 0.5 && p.spec) c = [255, 252, 236];
    else c = r[Math.max(0, Math.min(n - 1, Math.round(v)))];
    col[k * 4] = c[0]; col[k * 4 + 1] = c[1]; col[k * 4 + 2] = c[2]; col[k * 4 + 3] = p.alpha ?? 255;
    shade[k] = s;
    if (p.glow) { anyGlow = true; glow[k * 4] = c[0] * p.glow; glow[k * 4 + 1] = c[1] * p.glow; glow[k * 4 + 2] = c[2] * p.glow; glow[k * 4 + 3] = 255; }
  }
  if (opts.outline !== false) {
    // selective outline: darkest tone of the neighbouring part, slightly lifted on the lit (top-left) side
    const add: [number, RGB, number][] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (id[y * W + x] >= 0) continue;
      let best = -1, lit = false;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const q = at(x + dx, y + dy);
        if (q >= 0 && (best < 0 || ps[q].z > ps[best].z)) { best = q; lit = dx > 0 || dy > 0; }
      }
      if (best < 0) continue;
      const r = ps[best].ramp, d = r[0];
      const c: RGB = lit && r.length > 2 ? [d[0] * 0.8 + r[1][0] * 0.2, d[1] * 0.8 + r[1][1] * 0.2, d[2] * 0.8 + r[1][2] * 0.2] : [d[0] * 0.62, d[1] * 0.58, d[2] * 0.7];
      add.push([y * W + x, c, ps[best].alpha ?? 255]);
      if (ps[best].glow) { anyGlow = true; const k = y * W + x; glow[k * 4] = c[0]; glow[k * 4 + 1] = c[1]; glow[k * 4 + 2] = c[2]; glow[k * 4 + 3] = 255; }
    }
    for (const [k, c, al] of add) { col[k * 4] = c[0]; col[k * 4 + 1] = c[1]; col[k * 4 + 2] = c[2]; col[k * 4 + 3] = al; }
  }
  const mk = (data: Uint8ClampedArray) => {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, W, H), 0, 0);
    return cv;
  };
  return { color: mk(col), glow: anyGlow ? mk(glow) : null };
}

/** Nearest-neighbour upscale for DOM use (icons, portraits, UI frames). */
export function upscale(c: HTMLCanvasElement, k: number): HTMLCanvasElement {
  const o = document.createElement('canvas');
  o.width = c.width * k; o.height = c.height * k;
  const g = o.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 0, 0, o.width, o.height);
  return o;
}
