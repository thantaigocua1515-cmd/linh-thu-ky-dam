import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Element } from '../data/species';
import { VERT, frag, SHARD_VERT, SHARD_FRAG } from './shaders';

/** 3-value palette: dark rim, mid body, HDR hot core (only c2 exceeds 1.0, so only cores bloom). */
export interface Pal { c0: THREE.Color; c1: THREE.Color; c2: THREE.Color; hex: string }
export type Shape = 'sword' | 'shard' | 'rock' | 'leaf' | 'drop';
export type Follow = (o: THREE.Vector3, t: number) => void;

const PAL: Record<Element, [string, string, string]> = {
  Kim: ['#5a3c12', '#f0c45a', '#fff4cc'], Mộc: ['#123f22', '#45cc62', '#e6ffb4'], Thủy: ['#0a2458', '#3496f0', '#d4f2ff'],
  Hỏa: ['#4e1004', '#ff641a', '#fff0a0'], Thổ: ['#33200e', '#bf8644', '#ffe2ae'], Lôi: ['#240c52', '#9a6aff', '#f2e8ff'],
  Phong: ['#0a423c', '#4ee0c0', '#e8fff6'], Độc: ['#260838', '#a844f4', '#f0caff'], Quang: ['#5c4410', '#ffdc66', '#fffff0'],
};
export const ENEMY_PAL: Pal = { c0: new THREE.Color('#3a0806'), c1: new THREE.Color('#e8321e'), c2: new THREE.Color('#ffb08a').multiplyScalar(1.6), hex: '#e8321e' };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
const easeOutBack = (t: number) => { const x = clamp01(t) - 1; return 1 + 2.70158 * x * x * x + 1.70158 * x * x; };
const easeInQuad = (t: number) => clamp01(t) * clamp01(t);
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const Y = new THREE.Vector3(0, 1, 0);
const SILVER = new THREE.Color(1.5, 1.45, 1.3);

interface Uni { [k: string]: THREE.IUniform; uC0: THREE.IUniform<THREE.Color>; uC1: THREE.IUniform<THREE.Color>; uC2: THREE.IUniform<THREE.Color>; uA: THREE.IUniform<number>; uT: THREE.IUniform<number>; uP: THREE.IUniform<number>; uK: THREE.IUniform<number>; uSeed: THREE.IUniform<number>; uPix: THREE.IUniform<number> }
interface Item {
  m: THREE.Mesh; u: Uni; t: number; life: number; on: boolean; base: number; fadeOut: number;
  upd: ((it: Item, k: number) => void) | null; follow: Follow | null; stop: (() => boolean) | null;
  strip?: Strip; a: THREE.Vector3; b: THREE.Vector3; w: number; jag: number; frame: number;
}
interface Shard {
  on: boolean; t: number; life: number; delay: number; mode: 0 | 1 | 2 | 3 | 4; s: number;
  o: THREE.Vector3; v: THREE.Vector3; tg: THREE.Vector3; g: number; gy: number; sx: number; sy: number; a0: number; r0: number; w: number; fall: number;
  q: THREE.Quaternion;
}

class Strip {
  readonly pts: THREE.Vector3[];
  readonly geo = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly tan = new THREE.Vector3(); private readonly toCam = new THREE.Vector3(); private readonly side = new THREE.Vector3();
  constructor(readonly n: number) {
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.pos = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4), nor = new Float32Array(n * 6), idx: number[] = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1); uv.set([u, 0, u, 1], i * 4); nor.set([0, 1, 0, 0, 1, 0], i * 6); }
    for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    this.geo.setIndex(idx);
  }
  /** Extrude the spine into a camera-facing strip; width(i) in world units. */
  build(cam: THREE.Vector3, width: (u: number) => number): void {
    const n = this.n, P = this.pts;
    for (let i = 0; i < n; i++) {
      this.tan.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]);
      this.toCam.subVectors(cam, P[i]);
      this.side.crossVectors(this.tan, this.toCam);
      const l = this.side.length();
      if (l < 1e-5) this.side.set(0, 1, 0); else this.side.multiplyScalar(1 / l);
      const w = width(i / (n - 1)) * 0.5, p = P[i], o = i * 6;
      this.pos[o] = p.x - this.side.x * w; this.pos[o + 1] = p.y - this.side.y * w; this.pos[o + 2] = p.z - this.side.z * w;
      this.pos[o + 3] = p.x + this.side.x * w; this.pos[o + 4] = p.y + this.side.y * w; this.pos[o + 5] = p.z + this.side.z * w;
    }
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}

function polarGeo(inner: number, seg = 48, rings = 6): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const r = inner + (1 - inner) * (j / rings), a = (i / seg) * Math.PI * 2;
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); uv.push(i / seg, j / rings); nor.push(0, 1, 0);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
function arcGeo(seg = 28): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, a = (-0.42 + u * 0.84) * Math.PI, bank = Math.sin(u * Math.PI) * 0.18;
    for (const [r, v] of [[0.62, 0], [1, 1]] as const) { pos.push(Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * bank); uv.push(u, v); nor.push(0, 0, 1); }
  }
  for (let i = 0; i < seg; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
function flat(g: THREE.BufferGeometry): THREE.BufferGeometry { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return n; }
function shardGeos(): Record<Shape, THREE.BufferGeometry> {
  const blade = new THREE.CylinderGeometry(0, 0.075, 1.15, 4, 1).translate(0, 0.72, 0);
  const ric = new THREE.CylinderGeometry(0.075, 0.03, 0.1, 4, 1).translate(0, 0.1, 0);
  const guard = new THREE.BoxGeometry(0.34, 0.05, 0.08).translate(0, 0.04, 0);
  const hilt = new THREE.BoxGeometry(0.045, 0.24, 0.045).translate(0, -0.1, 0);
  const pommel = new THREE.OctahedronGeometry(0.05).translate(0, -0.24, 0);
  const sword = mergeGeometries([blade, ric, guard, hilt, pommel].map(flat))!;
  return {
    sword,
    shard: flat(new THREE.OctahedronGeometry(0.35).scale(0.55, 1.8, 0.55)),
    rock: flat(new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.78, 0.92)),
    leaf: flat(new THREE.OctahedronGeometry(0.3).scale(0.7, 1.45, 0.12)),
    drop: flat(new THREE.OctahedronGeometry(0.22).scale(1, 1.5, 1)),
  };
}
function starTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d')!;
  const px = (x: number, y: number, a: number) => { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, 1, 1); };
  for (let i = 0; i < 16; i++) { const d = Math.abs(i - 7.5); const a = Math.max(0, 1 - d / 8); px(i, 7, a); px(i, 8, a); px(7, i, a); px(8, i, a); }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 3.2) px(x, y, 1); else if (d < 4.6 && (x + y) % 2 === 0) px(x, y, 0.5); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Authored, pooled skill VFX: Bát Quái sigils, shock rings, crown walls, sky pillars, tapered beams with helix wraps,
 * talisman domes, fault cracks, singularity discs, crescent slashes, stepped lightning, ribbon trails, instanced
 * swords/shards/rocks/leaves/drops, star flares and pooled lights. Everything is allocated once; update() is zero-alloc.
 */
export class SkillVfx {
  readonly root = new THREE.Group();
  private readonly pools: Record<string, Item[]> = {};
  private readonly cursor: Record<string, number> = {};
  private readonly geo: Record<string, THREE.BufferGeometry>;
  private readonly shardMesh: Record<Shape, THREE.InstancedMesh> = {} as Record<Shape, THREE.InstancedMesh>;
  private readonly debris: Record<Shape, Shard[]> = {} as Record<Shape, Shard[]>;
  private readonly flashes: { s: THREE.Sprite; t: number; life: number; size: number; on: boolean }[] = [];
  private readonly lights: { l: THREE.PointLight; t: number; life: number; k: number }[] = [];
  private readonly palCache = new Map<string, Pal>();
  private readonly cam = new THREE.Vector3();
  private readonly v1 = new THREE.Vector3(); private readonly v2 = new THREE.Vector3(); private readonly v3 = new THREE.Vector3();
  private readonly q1 = new THREE.Quaternion(); private readonly e1 = new THREE.Euler(); private readonly m1 = new THREE.Matrix4();
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly col = new THREE.Color();
  private seed = 1;
  private warm = 2;
  readonly low: boolean;
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera, private readonly groundY: (x: number, z: number) => number, low: boolean,
    private readonly onImpact?: (p: THREE.Vector3, k: number, color: THREE.Color) => void) {
    this.low = low;
    this.root.name = 'skill-vfx';
    scene.add(this.root);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
    this.geo = {
      ring: polarGeo(0.5), disc: polarGeo(0, 48, 10), sigil: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      crack: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), cyl,
      beam: new THREE.CylinderGeometry(1, 0.6, 1, 20, 1, true).translate(0, 0.5, 0),
      dome: new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), arc: arcGeo(),
    };
    const L = low ? 0.5 : 1, N = (n: number) => Math.max(2, Math.round(n * L));
    this.pool('sigil', 1, this.geo.sigil, N(10), THREE.NormalBlending, 2, true);
    this.pool('shock', 0, this.geo.ring, N(12), THREE.NormalBlending, 3, true);
    this.pool('disc', 6, this.geo.disc, N(3), THREE.NormalBlending, 3, true);
    this.pool('crack', 5, this.geo.crack, N(16), THREE.NormalBlending, 2, true);
    this.pool('wall', 7, cyl, N(5), THREE.NormalBlending, 5);
    this.pool('pillar', 3, cyl, N(10), THREE.NormalBlending, 6);
    this.pool('beam', 3, this.geo.beam, N(6), THREE.NormalBlending, 6);
    this.pool('dome', 4, this.geo.dome, N(6), THREE.NormalBlending, 6);
    this.pool('slash', 2, this.geo.arc, N(10), THREE.NormalBlending, 8);
    this.pool('bolt', 8, null, N(14), THREE.AdditiveBlending, 9, false, 14);
    this.pool('trail', 2, null, N(12), THREE.NormalBlending, 7, false, 22);
    const sg = shardGeos();
    const smat = new THREE.ShaderMaterial({ vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG, toneMapped: false });
    for (const k of Object.keys(sg) as Shape[]) {
      const n = Math.round((k === 'sword' ? 140 : 110) * L);
      const im = new THREE.InstancedMesh(sg[k], smat, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, this.col.set(1, 1, 1));
      im.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) im.setMatrixAt(i, this.zero);
      im.frustumCulled = false; im.renderOrder = 6;
      this.shardMesh[k] = im; this.root.add(im);
      this.debris[k] = Array.from({ length: n }, () => ({ on: false, t: 0, life: 1, delay: 0, mode: 0 as const, s: 1, o: new THREE.Vector3(), v: new THREE.Vector3(), tg: new THREE.Vector3(), g: 0, gy: 0, sx: 0, sy: 0, a0: 0, r0: 0, w: 0, fall: 0.3, q: new THREE.Quaternion() }));
    }
    const star = starTexture();
    for (let i = 0; i < N(12); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
      s.visible = false; s.renderOrder = 12; this.root.add(s);
      this.flashes.push({ s, t: 0, life: 0, size: 1, on: false });
    }
    if (!low) for (let i = 0; i < 2; i++) { const l = new THREE.PointLight('#fff', 0, 9, 2); this.root.add(l); this.lights.push({ l, t: 0, life: 0, k: 0 }); }
  }

  private pool(name: string, mode: number, geo: THREE.BufferGeometry | null, n: number, blending: THREE.Blending, order: number, decal = false, strip = 0): void {
    const arr: Item[] = [];
    for (let i = 0; i < n; i++) {
      const u: Uni = { uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uP: { value: 0 }, uK: { value: 0 }, uSeed: { value: 0 }, uPix: { value: 32 } };
      const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag(mode), transparent: true, depthWrite: false, blending, side: THREE.DoubleSide, toneMapped: false,
        polygonOffset: decal, polygonOffsetFactor: decal ? -2 : 0, polygonOffsetUnits: decal ? -2 : 0 });
      const st = strip ? new Strip(strip) : undefined;
      const m = new THREE.Mesh(st ? st.geo : geo!, mat);
      m.renderOrder = order; m.frustumCulled = !st; if (!st) m.position.set(0, -500, 0);
      this.root.add(m);
      arr.push({ m, u, t: 0, life: 1, on: false, base: 1, fadeOut: 0.3, upd: null, follow: null, stop: null, strip: st, a: new THREE.Vector3(), b: new THREE.Vector3(), w: 1, jag: 1, frame: -1 });
    }
    this.pools[name] = arr; this.cursor[name] = 0;
  }
  private take(name: string, P: Pal, life: number, base = 1): Item {
    const arr = this.pools[name];
    let it = arr.find((x) => !x.on);
    if (!it) { it = arr[this.cursor[name]]; this.cursor[name] = (this.cursor[name] + 1) % arr.length; }
    it.on = true; it.t = 0; it.life = life; it.base = base; it.fadeOut = 0.3; it.upd = null; it.follow = null; it.stop = null; it.frame = -1;
    it.u.uC0.value.copy(P.c0); it.u.uC1.value.copy(P.c1); it.u.uC2.value.copy(P.c2);
    it.u.uT.value = 0; it.u.uP.value = 0; it.u.uK.value = 0; it.u.uA.value = 0; it.u.uSeed.value = (this.seed++ % 97) * 0.37;
    it.m.visible = true; it.m.rotation.set(0, 0, 0); it.m.quaternion.identity(); it.m.scale.set(1, 1, 1);
    return it;
  }
  rand(): number { this.seed = (this.seed * 1664525 + 1013904223) | 0; return ((this.seed >>> 0) % 1_000_000) / 1_000_000; }
  private gy(p: THREE.Vector3): number { return this.groundY(p.x, p.z); }

  pal(el: Element, tint?: string): Pal {
    const key = el + (tint ?? '');
    let p = this.palCache.get(key);
    if (!p) {
      const [d, m, h] = PAL[el];
      const c1 = new THREE.Color(m), c0 = new THREE.Color(d), c2 = new THREE.Color(h);
      if (tint) { const t = new THREE.Color(tint); c1.lerp(t, 0.7); c0.lerp(t.clone().multiplyScalar(0.25), 0.6); c2.lerp(t.clone().lerp(new THREE.Color('#fff'), 0.7), 0.5); }
      p = { c0, c1, c2: c2.multiplyScalar(1.45), hex: '#' + c1.getHexString() };
      this.palCache.set(key, p);
    }
    return p;
  }

  /** Rotating Bát Quái sigil decal (telegraph / caster circle). Draws itself in over `reveal` seconds. */
  sigil(p: THREE.Vector3, r: number, P: Pal, life: number, o: { spin?: number; reveal?: number; follow?: Follow } = {}): void {
    const it = this.take('sigil', P, life, 0.8);
    const rev = o.reveal ?? 0.25, sp = o.spin ?? 0.8;
    it.u.uPix.value = Math.min(128, Math.max(36, r * 18)); it.u.uK.value = sp;
    it.m.position.set(p.x, this.gy(p) + 0.06, p.z); it.follow = o.follow ?? null;
    it.upd = (x) => { x.u.uP.value = Math.min(1, x.t / rev); x.m.scale.setScalar(r * (0.8 + 0.2 * easeOutBack(x.t / 0.3))); };
  }
  /** Expanding eroding shock ring on the ground. */
  shock(p: THREE.Vector3, r: number, P: Pal, life = 0.55, y = 0.08): void {
    const it = this.take('shock', P, life, 0.75);
    it.u.uPix.value = Math.min(96, Math.max(20, r * 10));
    it.m.position.set(p.x, this.gy(p) + y, p.z); it.m.rotation.y = this.rand() * 6.28;
    it.upd = (x, k) => { x.m.scale.setScalar(r * (0.12 + 0.88 * easeOutExpo(k * 1.4))); x.u.uP.value = k; };
  }
  /** Flame/energy crown wall that bursts outward (nova). */
  wall(p: THREE.Vector3, r: number, h: number, P: Pal, life = 0.7): void {
    const it = this.take('wall', P, life);
    it.u.uPix.value = Math.max(16, h * 12);
    it.m.position.set(p.x, this.gy(p) - 0.05, p.z);
    it.upd = (x, k) => { const e = easeOutExpo(k * 1.2); x.m.scale.set(r * (0.15 + 0.85 * e), h * (1.2 - 0.5 * k), r * (0.15 + 0.85 * e)); x.u.uP.value = k; };
  }
  /** Vertical pillar; fromSky drops it from above in the first quarter of its life, then it narrows out. */
  pillar(p: THREE.Vector3, r: number, h: number, P: Pal, life = 0.6, fromSky = true, follow?: Follow): void {
    for (let layer = 0; layer < 2; layer++) {
      const it = this.take('pillar', P, life, layer ? 0.8 : 1);
      it.u.uK.value = layer; it.u.uPix.value = Math.max(24, h * 6); it.follow = follow ?? null;
      it.m.position.set(p.x, this.gy(p) - 0.05, p.z);
      const rr = r * (layer ? 1.45 : 1);
      it.upd = (x, k) => { x.u.uP.value = fromSky ? k : 1; const nar = 1 - 0.65 * sstep(0.35, 1, k); x.m.scale.set(rr * nar, h, rr * nar); };
    }
  }
  /** Helix-only aura column that follows a unit (buffs). */
  aura(follow: Follow, r: number, h: number, P: Pal, life: number): void {
    for (let layer = 0; layer < 2; layer++) {
      const it = this.take('pillar', P, life, 0.85);
      it.u.uK.value = 1; it.u.uPix.value = Math.max(24, h * 8); it.follow = follow;
      const rr = r * (layer ? 1.25 : 0.9), sp = layer ? -1 : 1;
      it.upd = (x, k) => { x.u.uP.value = 1; x.u.uT.value = x.t * sp; x.m.scale.set(rr * (1 - 0.3 * k), h * (0.7 + 0.3 * easeOutExpo(k * 3)), rr * (1 - 0.3 * k)); };
    }
  }
  /** Tapered beam core + helix wrap from `from` toward `to`. */
  beam(from: THREE.Vector3, to: THREE.Vector3, r: number, P: Pal, life = 0.8): void {
    const len = from.distanceTo(to);
    this.v1.subVectors(from, to).normalize();
    for (let layer = 0; layer < 2; layer++) {
      const it = this.take('beam', P, life, layer ? 0.85 : 1);
      it.u.uK.value = layer; it.u.uPix.value = Math.max(24, len * 5);
      it.m.position.copy(to); it.m.quaternion.setFromUnitVectors(Y, this.v1);
      const rr = r * (layer ? 1.6 : 1);
      it.upd = (x, k) => { x.u.uP.value = k * 2.2; const pulse = (1 + 0.18 * Math.sin(x.t * 46)) * (k < 0.75 ? 1 : 1 - (k - 0.75) * 3.2); x.m.scale.set(rr * pulse, len, rr * pulse); };
    }
  }
  /** Talisman dome that follows a unit until `stop()` returns true. */
  dome(follow: Follow, r: number, P: Pal, life: number, stop?: () => boolean): void {
    const it = this.take('dome', P, life, 0.9);
    it.follow = follow; it.stop = stop ?? null; it.fadeOut = Math.min(0.3, 0.35 / life);
    it.upd = (x) => { x.m.scale.setScalar(r * easeOutBack(x.t / 0.35)); x.u.uK.value = Math.max(0, 1 - x.t * 4); };
  }
  /** One jagged glowing fault segment that grows, then cools to a dark scar. */
  crack(p: THREE.Vector3, yaw: number, len: number, w: number, P: Pal, life = 1.4): void {
    const it = this.take('crack', P, life, 1);
    it.fadeOut = 0.25; it.u.uPix.value = Math.min(96, Math.max(12, len * 9));
    it.m.position.set(p.x, this.gy(p) + 0.07, p.z); it.m.rotation.y = yaw; it.m.scale.set(len, 1, w);
    it.upd = (x, k) => { x.u.uP.value = k; };
  }
  /** Singularity: black core + photon ring + spiral accretion arms. */
  disc(p: THREE.Vector3, r: number, P: Pal, life: number): void {
    const it = this.take('disc', P, life, 1);
    it.u.uPix.value = Math.min(96, Math.max(24, r * 12));
    it.m.position.set(p.x, this.gy(p) + 0.12, p.z);
    it.upd = (x, k) => { x.u.uK.value = sstep(0, 0.15, k) * (1 - sstep(0.85, 1, k) * 0.8); x.m.scale.setScalar(r * (0.6 + 0.4 * easeOutExpo(k * 4)) * (1 - 0.5 * sstep(0.85, 1, k))); x.m.rotation.y = -x.t * 2.2; };
  }
  /** Crescent slash ribbon facing the camera. */
  slash(p: THREE.Vector3, ang: number, r: number, P: Pal, life = 0.22): void {
    const it = this.take('slash', P, life, 1);
    it.u.uPix.value = 30; it.fadeOut = 0.2;
    it.m.position.copy(p); it.m.lookAt(this.camera.position); it.m.rotateZ(ang);
    it.upd = (x, k) => { x.u.uP.value = Math.min(1.3, easeOutExpo(k * 1.6) * 1.3); x.m.scale.setScalar(r * (1 + k * 0.25)); };
  }
  /** Stepped (24 fps) fractal lightning between two points. */
  bolt(a: THREE.Vector3, b: THREE.Vector3, P: Pal, life = 0.3, w = 0.22, jag = 0.9): void {
    const it = this.take('bolt', P, life, 1);
    it.a.copy(a); it.b.copy(b); it.w = w; it.jag = jag * Math.min(1.6, 0.4 + a.distanceTo(b) * 0.12); it.fadeOut = 0.4;
  }
  /** Ribbon trail sampling `follow(o, age)` each frame; fades when `stop()` is true. */
  trail(follow: Follow, P: Pal, life: number, w: number, stop?: () => boolean): void {
    const it = this.take('trail', P, life, 0.85);
    it.u.uK.value = 1; it.u.uPix.value = 24; it.follow = follow; it.stop = stop ?? null; it.w = w; it.fadeOut = Math.min(0.5, 0.3 / life);
    follow(this.v1, 0);
    for (const p of it.strip!.pts) p.copy(this.v1);
  }
  flash(p: THREE.Vector3, P: Pal, size: number, life = 0.16): void {
    let f = this.flashes.find((x) => !x.on) ?? this.flashes[0];
    f.on = true; f.t = 0; f.life = life; f.size = size;
    f.s.visible = true; f.s.position.copy(p); (f.s.material as THREE.SpriteMaterial).color.copy(P.c1).multiplyScalar(0.8); (f.s.material as THREE.SpriteMaterial).rotation = this.rand() * 0.8;
  }
  light(p: THREE.Vector3, c: THREE.Color, k: number, life = 0.35): void {
    if (!this.lights.length) return;
    const l = this.lights.reduce((a, b) => (a.t / Math.max(0.01, a.life) > b.t / Math.max(0.01, b.life) ? a : b));
    l.t = 0; l.life = life; l.k = k; l.l.color.copy(c).multiplyScalar(0.5); l.l.position.copy(p); l.l.position.y += 1.2;
  }
  /** Climax beat: star flare + light + optical shockwave hook. */
  impact(p: THREE.Vector3, k: number, P: Pal): void {
    this.flash(p, P, 1.0 + k * 1.1, 0.1 + k * 0.05);
    this.light(p, P.c1, 4 + k * 10, 0.4 + k * 0.2);
    if (k >= 0.45) this.onImpact?.(p, k, P.c1);
  }

  /** Instanced solid debris. modes: burst (ballistic), suck (spiral into tg), drop (sky→tg, embeds), rise (erupt from ground), carry (manual). */
  shards(shape: Shape, n: number, at: THREE.Vector3, P: Pal, o: { mode?: 'burst' | 'suck' | 'drop' | 'rise'; speed?: number; up?: number; life?: number; size?: number; spread?: number; tg?: THREE.Vector3; r?: number; delay?: number; fall?: number; hot?: number; gravity?: number; height?: number } = {}): void {
    const list = this.debris[shape], im = this.shardMesh[shape];
    const mode = o.mode === 'suck' ? 1 : o.mode === 'drop' ? 2 : o.mode === 'rise' ? 3 : 0;
    const cnt = Math.max(1, Math.round(n * (this.low ? 0.55 : 1)));
    for (let j = 0; j < cnt; j++) {
      let idx = list.findIndex((x) => !x.on);
      if (idx < 0) idx = Math.floor(this.rand() * list.length);
      const s = list[idx];
      s.on = true; s.t = 0; s.mode = mode as Shard['mode']; s.life = (o.life ?? 0.8) * (0.8 + this.rand() * 0.4); s.delay = (o.delay ?? 0) + (mode === 2 ? 0 : this.rand() * 0.04);
      s.s = (o.size ?? 1) * (0.7 + this.rand() * 0.6); s.g = o.gravity ?? 14; s.sx = (this.rand() - 0.5) * 14; s.sy = (this.rand() - 0.5) * 14;
      const a = this.rand() * Math.PI * 2, sp = (o.speed ?? 5) * (0.5 + this.rand() * 0.7), spr = o.spread ?? 0.3;
      s.o.set(at.x + Math.cos(a) * spr * this.rand(), at.y, at.z + Math.sin(a) * spr * this.rand());
      s.gy = this.gy(s.o);
      s.v.set(Math.cos(a) * sp, (o.up ?? 4) * (0.6 + this.rand() * 0.8), Math.sin(a) * sp);
      s.a0 = a; s.r0 = (o.r ?? 2.5) * (0.6 + this.rand() * 0.6); s.w = (this.rand() < 0.5 ? -1 : 1) * (2 + this.rand() * 2);
      s.fall = o.fall ?? 0.28;
      if (o.tg) s.tg.copy(o.tg); else s.tg.copy(at);
      if (mode === 2) { s.o.copy(s.tg).add(this.v1.set((this.rand() - 0.5) * 2.5, o.height ?? 10, (this.rand() - 0.5) * 2.5)); s.sx = (this.rand() - 0.5) * 0.4; }
      if (mode === 3) { s.sx = (this.rand() - 0.5) * 0.6; s.sy = (this.rand() - 0.5) * 0.6; s.gy = this.gy(s.o); }
      const hot = o.hot ?? (shape === 'sword' ? 0.55 : 0.25);
      this.col.copy(P.c1).lerp(P.c2, hot);
      if (shape === 'sword') this.col.lerp(SILVER, 0.35);
      if (shape === 'rock' && hot < 0.5) this.col.lerp(P.c0, 0.45);
      im.setColorAt(idx, this.col);
      im.instanceColor!.needsUpdate = true;
    }
  }

  update(dt: number): void {
    this.camera.getWorldPosition(this.cam);
    for (const name in this.pools) for (const it of this.pools[name]) {
      if (!it.on) { if (this.warm > 0) { it.m.visible = true; it.u.uA.value = 0; } else if (it.m.visible) it.m.visible = false; continue; }
      it.t += dt;
      if (it.stop && it.stop() && it.t < it.life - 0.3) it.t = it.life - 0.3;
      const k = Math.min(1, it.t / it.life);
      if (k >= 1) { it.on = false; it.m.visible = false; continue; }
      it.u.uT.value = it.t;
      it.u.uA.value = it.base * clamp01(it.t / 0.05) * clamp01((1 - k) / it.fadeOut);
      if (it.follow && !it.strip) { it.follow(this.v1, it.t); it.m.position.set(this.v1.x, this.gy(this.v1) + (name === 'sigil' ? 0.06 : 0), this.v1.z); }
      it.upd?.(it, k);
      if (name === 'bolt') this.updBolt(it, k);
      else if (it.strip) this.updTrail(it);
    }
    if (this.warm > 0) this.warm--;
    this.updShards(dt);
    for (const f of this.flashes) {
      if (!f.on) continue;
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.on = false; f.s.visible = false; continue; }
      f.s.scale.setScalar(f.size * (k < 0.25 ? easeOutExpo(k * 4) : 1 - (k - 0.25) * 0.9));
      (f.s.material as THREE.SpriteMaterial).opacity = 0.8 * (1 - k * k);
    }
    for (const l of this.lights) { l.t += dt; l.l.intensity = l.t < l.life ? l.k * (1 - l.t / l.life) ** 2 : 0; }
  }
  private updBolt(it: Item, k: number): void {
    const st = it.strip!, fr = Math.floor(it.t * 24);
    if (fr !== it.frame) {
      it.frame = fr;
      const n = st.n;
      this.v1.subVectors(it.b, it.a);
      this.v2.crossVectors(this.v1, Y); if (this.v2.lengthSq() < 1e-6) this.v2.set(1, 0, 0); this.v2.normalize();
      this.v3.crossVectors(this.v1, this.v2).normalize();
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), env = Math.sin(u * Math.PI) * it.jag;
        st.pts[i].copy(it.a).addScaledVector(this.v1, u).addScaledVector(this.v2, (this.rand() - 0.5) * env).addScaledVector(this.v3, (this.rand() - 0.5) * env);
      }
    }
    const w = it.w * (1 - k * 0.6) * (0.75 + (it.frame % 3) * 0.15);
    st.build(this.cam, (u) => w * (1 - u * 0.55));
  }
  private updTrail(it: Item): void {
    const st = it.strip!, n = st.n, P = st.pts;
    if (it.follow) {
      it.follow(this.v1, it.t);
      if (this.v1.distanceTo(P[n - 1]) > 0.05) { for (let i = 0; i < n - 1; i++) P[i].copy(P[i + 1]); }
      P[n - 1].copy(this.v1);
    }
    const w = it.w;
    st.build(this.cam, (u) => w * u);
  }
  private updShards(dt: number): void {
    for (const shape in this.debris) {
      const list = this.debris[shape as Shape], im = this.shardMesh[shape as Shape];
      let any = false, dirty = false;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (!s.on) continue;
        dirty = true;
        s.t += dt;
        const t = s.t - s.delay;
        if (t >= s.life) { s.on = false; im.setMatrixAt(i, this.zero); continue; }
        any = true;
        if (t < 0) { im.setMatrixAt(i, this.zero); continue; }
        const k = t / s.life, p = this.v1;
        let sc = s.s * clamp01(t / 0.06);
        if (s.mode === 0) {
          p.copy(s.o).addScaledVector(s.v, t); p.y -= 0.5 * s.g * t * t;
          const fl = s.gy + 0.12 * s.s; if (p.y < fl) p.y = fl;
          this.q1.setFromEuler(this.e1.set(s.sx * t, s.sy * t, 0));
          sc *= 1 - sstep(0.7, 1, k);
        } else if (s.mode === 1) {
          const rr = s.r0 * Math.pow(1 - k, 1.6), ang = s.a0 + s.w * k;
          p.set(s.tg.x + Math.cos(ang) * rr, s.tg.y + (s.o.y - s.tg.y) * (1 - k) + Math.sin(k * 9 + s.a0) * 0.2, s.tg.z + Math.sin(ang) * rr);
          this.q1.setFromEuler(this.e1.set(0, -ang, Math.PI / 2));
          sc *= 0.5 + 0.7 * k; if (k > 0.85) sc *= (1 - k) / 0.15;
        } else if (s.mode === 2) {
          this.v2.subVectors(s.tg, s.o).normalize();
          this.q1.setFromUnitVectors(Y, this.v2);
          if (t < s.fall) { const e = easeInQuad(t / s.fall); p.copy(s.o).lerp(s.tg, e).addScaledVector(this.v2, -0.9 * s.s * e); }
          else { p.copy(s.tg).addScaledVector(this.v2, -0.9 * s.s); p.y -= 0.8 * s.s * sstep(0.75, 1, k); }
        } else if (s.mode === 3) {
          const up = easeOutBack(t / 0.16);
          p.set(s.o.x, s.gy - s.s * 0.9 + s.s * 1.2 * up - s.s * 1.4 * sstep(0.7, 1, k), s.o.z);
          this.q1.setFromEuler(this.e1.set(s.sx, s.a0, s.sy));
        } else {
          p.copy(s.o); this.q1.copy(s.q);
        }
        this.m1.compose(p, this.q1, this.v2.setScalar(Math.max(0, sc)));
        im.setMatrixAt(i, this.m1);
      }
      im.visible = any || this.warm > 0;
      if (dirty) im.instanceMatrix.needsUpdate = true;
    }
  }

  /** A manually driven solid (e.g. a flying sword projectile). Returns a handle for place()/release(). */
  carry(shape: Shape, size: number, P: Pal): number {
    const list = this.debris[shape];
    let idx = list.findIndex((x) => !x.on); if (idx < 0) idx = 0;
    const s = list[idx];
    s.on = true; s.t = 0; s.delay = 0; s.life = 1e9; s.mode = 4; s.s = size;
    this.col.copy(P.c1).lerp(P.c2, 0.6);
    this.shardMesh[shape].setColorAt(idx, this.col); this.shardMesh[shape].instanceColor!.needsUpdate = true;
    return idx;
  }
  place(shape: Shape, h: number, p: THREE.Vector3, dir: THREE.Vector3): void {
    const s = this.debris[shape][h]; if (!s) return;
    s.o.copy(p); this.v3.copy(dir); if (this.v3.lengthSq() < 1e-6) this.v3.set(0, 1, 0);
    s.q.setFromUnitVectors(Y, this.v3.normalize());
  }
  release(shape: Shape, h: number): void { const s = this.debris[shape][h]; if (s && s.mode === 4) s.life = s.t + 0.01; }

  clear(): void {
    for (const name in this.pools) for (const it of this.pools[name]) { it.on = false; it.m.visible = false; }
    for (const shape in this.debris) { const list = this.debris[shape as Shape]; for (let i = 0; i < list.length; i++) { list[i].on = false; this.shardMesh[shape as Shape].setMatrixAt(i, this.zero); } this.shardMesh[shape as Shape].instanceMatrix.needsUpdate = true; }
    for (const f of this.flashes) { f.on = false; f.s.visible = false; }
    for (const l of this.lights) { l.t = l.life; l.l.intensity = 0; }
  }
  active(): number { let n = 0; for (const name in this.pools) for (const it of this.pools[name]) if (it.on) n++; return n; }
}
