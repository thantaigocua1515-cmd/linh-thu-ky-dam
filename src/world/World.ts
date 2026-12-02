import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Biome } from '../data/species';
import { makeNoise, rng } from './noise';
import { sprite, noiseTexture } from '../render/sprites';
import { liquidMaterial, bindLiquid } from './liquid';
import { spriteInstances, grassField,  makeRock, makeCrystal, makeFence, makeGate, makeFountain, makeStatueBoard, nightMats } from './props';
import { globalTime } from '../render/billboard';

const CELL = 36;
function chunked<T extends { x: number; z: number }>(items: T[]): T[][] {
  const m = new Map<string, T[]>();
  for (const it of items) { const k = Math.floor(it.x / CELL) + ',' + Math.floor(it.z / CELL); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(it); }
  return [...m.values()];
}
export const HALF = 150;
export const PLAY_R = 134;
export const TOWN_R = 27;
const N = 301;
const CENTERS: Record<'bamboo' | 'swamp' | 'volcano', number> = { bamboo: -0.7, swamp: 1.4, volcano: 3.49 };
const polar = (a: number, r: number) => new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r);
export const PORTALS = { bamboo: polar(-0.7, 120), swamp: polar(1.4, 120), volcano: polar(3.49, 120) };
const CONE = polar(3.05, 82);
const GATES = { bamboo: polar(-0.7, TOWN_R), swamp: polar(1.4, TOWN_R), volcano: polar(3.49, TOWN_R) };
export const SPOTS = {
  spawn: new THREE.Vector3(0, 0, 7), shop: new THREE.Vector3(-13, 0, 5.5), market: new THREE.Vector3(-8, 0, 12), sanctuary: new THREE.Vector3(12.5, 0, 9),
  elder: new THREE.Vector3(7.5, 0, 6), incubator: new THREE.Vector3(6, 0, 13), arena: new THREE.Vector3(0, 0, -15), arenaNpc: new THREE.Vector3(4.5, 0, -10), fountain: new THREE.Vector3(0, 0, 0),
};
export const SANCT_BOX = { x0: 7, x1: 19, z0: 5, z1: 13 };

export interface Interact { id: string; pos: THREE.Vector3; label: string; r: number }
interface Circle { x: number; z: number; r: number }

function angDist(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}
function segDist(px: number, pz: number, a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

export class World {
  readonly group = new THREE.Group();
  readonly hm = new Float32Array(N * N);
  readonly interacts: Interact[] = [];
  readonly portals: THREE.ShaderMaterial[] = [];
  readonly lights: THREE.PointLight[] = [];
  private readonly grid = new Map<number, Circle[]>();
  private readonly noise = makeNoise(7);
  private readonly liquids: THREE.ShaderMaterial[] = [];
  private hmTex!: THREE.DataTexture;
  readonly fountainPos = SPOTS.fountain.clone();

  constructor() {
    this.buildHeight();
    this.buildTerrain();
    this.buildLiquid();
    this.buildTown();
    this.buildWilds();
    this.buildBackdrop();
    this.mergeStatic();
  }

  weights(x: number, z: number): { town: number; bamboo: number; swamp: number; volcano: number } {
    const r = Math.hypot(x, z);
    const a = Math.atan2(x, -z) + this.noise.fbm(x * 0.012, z * 0.012, 2) * 0.9;
    const wb = Math.exp(-((angDist(a, CENTERS.bamboo) / 0.62) ** 2) * 2.2), ws = Math.exp(-((angDist(a, CENTERS.swamp) / 0.62) ** 2) * 2.2), wv = Math.exp(-((angDist(a, CENTERS.volcano) / 0.62) ** 2) * 2.2);
    const sum = wb + ws + wv + 1e-6;
    const sharp = (w: number) => Math.pow(w / sum, 2.2);
    const b = sharp(wb), s = sharp(ws), v = sharp(wv), ss = b + s + v;
    const t = 1 - THREE.MathUtils.smoothstep(r, TOWN_R + 1, TOWN_R + 9);
    return { town: t, bamboo: (b / ss) * (1 - t), swamp: (s / ss) * (1 - t), volcano: (v / ss) * (1 - t) };
  }
  biomeAt(x: number, z: number): Biome {
    const w = this.weights(x, z);
    if (w.town > 0.5) return 'town';
    return w.bamboo > w.swamp && w.bamboo > w.volcano ? 'bamboo' : w.swamp > w.volcano ? 'swamp' : 'volcano';
  }
  roadDist(x: number, z: number): number {
    let d = 1e9;
    for (const k of ['bamboo', 'swamp', 'volcano'] as const) d = Math.min(d, segDist(x, z, GATES[k], PORTALS[k]));
    return d;
  }
  private rawHeight(x: number, z: number): number {
    const f = this.noise.fbm, n = this.noise.n2;
    const w = this.weights(x, z);
    const r = Math.hypot(x, z);
    let hb = 0.9 + f(x * 0.03, z * 0.03) * 4 + Math.max(0, f(x * 0.07 + 5, z * 0.07)) * 3;
    if (Math.abs(n(x * 0.018 + 2, z * 0.018)) < 0.05) hb = Math.min(hb, -0.7 + Math.abs(n(x * 0.018 + 2, z * 0.018)) * 10);
    let hs = 0.4 + f(x * 0.05, z * 0.05) * 1.4;
    const pool = f(x * 0.06 + 11, z * 0.06 - 3);
    if (pool > 0.08) hs -= (pool - 0.08) * 9;
    let hv = 1.2 + f(x * 0.035, z * 0.035) * 3.4 + Math.abs(n(x * 0.06, z * 0.06)) * 2;
    const lv = Math.abs(n(x * 0.022 + 3, z * 0.022 - 9));
    if (lv < 0.045) hv = Math.min(hv, -0.6 + lv * 8);
    const dc = Math.hypot(x - CONE.x, z - CONE.z);
    if (dc < 28) hv += dc < 7 ? 13.5 - (7 - dc) * 0.5 : 14 * Math.pow(1 - (dc - 7) / 21, 1.6);
    let ht = 0.32 + f(x * 0.08, z * 0.08) * 0.25;
    const dp = Math.hypot(x - 15, z + 9);
    if (dp < 6) ht -= (1 - dp / 6) * 1.6;
    let h = ht * w.town + hb * w.bamboo + hs * w.swamp + hv * w.volcano;
    const rd = this.roadDist(x, z);
    if (rd < 3.2 && r > TOWN_R - 2) h = THREE.MathUtils.lerp(Math.max(0.3, Math.min(h, 2.2)), h, THREE.MathUtils.smoothstep(rd, 1.8, 3.2));
    for (const k of ['bamboo', 'swamp', 'volcano'] as const) { const d = Math.hypot(x - PORTALS[k].x, z - PORTALS[k].z); if (d < 9) h = THREE.MathUtils.lerp(0.5, h, THREE.MathUtils.smoothstep(d, 6, 9)); }
    if (r > 138) h -= ((r - 138) / 5) ** 2 * 14;
    return h;
  }
  private buildHeight(): void {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.hm[j * N + i] = this.rawHeight(-HALF + (i * 2 * HALF) / (N - 1), -HALF + (j * 2 * HALF) / (N - 1));
  }
  heightAt(x: number, z: number): number {
    const fx = ((x + HALF) / (2 * HALF)) * (N - 1), fz = ((z + HALF) / (2 * HALF)) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(fx))), j = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j));
    const a = this.hm[j * N + i], b = this.hm[j * N + i + 1], c = this.hm[(j + 1) * N + i], d = this.hm[(j + 1) * N + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  groundY(x: number, z: number): number { return Math.max(this.heightAt(x, z), -0.25); }
  liquidAt(x: number, z: number): 'water' | 'poison' | 'lava' | null {
    if (this.heightAt(x, z) > -0.05) return null;
    const w = this.weights(x, z);
    return w.volcano > 0.5 ? 'lava' : w.swamp > 0.5 ? 'poison' : 'water';
  }
  zoneName(x: number, z: number): string {
    return { town: 'Vân Lâm Thành', bamboo: 'Trúc Lâm Cốc', swamp: 'Độc Chiểu Trạch', volcano: 'Hỏa Diệm Sơn' }[this.biomeAt(x, z)];
  }
  levelAt(x: number, z: number): number {
    const r = Math.max(0, Math.hypot(x, z) - TOWN_R);
    const b = this.biomeAt(x, z);
    return Math.max(1, Math.round(b === 'bamboo' ? 1 + r / 11 : b === 'swamp' ? 8 + r / 10 : b === 'volcano' ? 15 + r / 9 : 1));
  }
  slopeBlocked(x: number, z: number, fromY: number): boolean {
    const h = this.heightAt(x, z);
    return h > 6 || h - fromY > 1.2;
  }

  private buildTerrain(): void {
    const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, N - 1, N - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color(), t = new THREE.Color();
    const P = {
      town: new THREE.Color('#86c76a'), town2: new THREE.Color('#a6d77a'), plaza: new THREE.Color('#cdbfa4'), path: new THREE.Color('#c9a26c'),
      bamboo: new THREE.Color('#4fa255'), bamboo2: new THREE.Color('#2f7a44'), swamp: new THREE.Color('#56603a'), swamp2: new THREE.Color('#4c3f62'),
      volc: new THREE.Color('#3b302c'), volc2: new THREE.Color('#6a564a'), scorch: new THREE.Color('#8a3a1c'), rock: new THREE.Color('#7a6d60'), sand: new THREE.Color('#d8c690'), cliff: new THREE.Color('#5a4c44'),
    };
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k);
      const i = Math.round(((x + HALF) / (2 * HALF)) * (N - 1)), j = Math.round(((z + HALF) / (2 * HALF)) * (N - 1));
      const h = this.hm[j * N + i];
      pos.setY(k, h);
      const w = this.weights(x, z);
      const nz = this.noise.fbm(x * 0.15, z * 0.15, 2) + 0.5;
      c.setRGB(0, 0, 0);
      t.copy(P.town).lerp(P.town2, nz); const r = Math.hypot(x, z);
      if (r < 9) t.copy(P.plaza).multiplyScalar(((Math.floor(x * 0.7) + Math.floor(z * 0.7)) & 1) ? 1 : 0.92);
      c.add(t.multiplyScalar(w.town));
      t.copy(P.bamboo).lerp(P.bamboo2, nz); c.add(t.multiplyScalar(w.bamboo));
      t.copy(P.swamp).lerp(P.swamp2, THREE.MathUtils.smoothstep(nz, 0.35, 0.75)); c.add(t.multiplyScalar(w.swamp));
      t.copy(P.volc).lerp(P.volc2, nz); c.add(t.multiplyScalar(w.volcano));
      const sl = Math.abs(this.hm[j * N + Math.min(N - 1, i + 1)] - h) + Math.abs(this.hm[Math.min(N - 1, j + 1) * N + i] - h);
      if (sl > 0.9) c.lerp(P.rock, Math.min(1, (sl - 0.9) * 0.8));
      if (h < 0.15 && h > -0.4) c.lerp(w.volcano > 0.5 ? P.scorch : w.swamp > 0.5 ? P.swamp2 : P.sand, 0.65);
      const rd = this.roadDist(x, z);
      if (r > TOWN_R - 3 && rd < 2.4) c.lerp(P.path, THREE.MathUtils.smoothstep(rd, 2.4, 1.4) * 0.9);
      if (r > 137) c.lerp(P.cliff, Math.min(1, (r - 137) / 3));
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const grain = noiseTexture(64, 3, [235, 235, 235], 38);
    grain.repeat.set(120, 120);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.95 });
    // Tile the heightfield (shared vertex buffers, per-tile index) so frustum culling skips off-screen terrain.
    const T = 30, all = geo.index!.array;
    for (let tz = 0; tz < N - 1; tz += T) for (let tx = 0; tx < N - 1; tx += T) {
      const idx: number[] = [];
      for (let z = tz; z < Math.min(tz + T, N - 1); z++) for (let x = tx; x < Math.min(tx + T, N - 1); x++) { const q = (z * (N - 1) + x) * 6; for (let k = 0; k < 6; k++) idx.push(all[q + k]); }
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setIndex(idx);
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (const i of idx) box.expandByPoint(v.fromBufferAttribute(pos, i));
      g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    // underside skirt so the island reads as a floating diorama
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(140, 60, 60, 48, 6, true), new THREE.MeshStandardMaterial({ color: '#4a3c34', roughness: 1, side: THREE.DoubleSide, map: noiseTexture(32, 9, [120, 100, 86], 50) }));
    skirt.position.y = -42;
    this.group.add(skirt);
  }

  private buildLiquid(): void {
    const data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -HALF + (i * 2 * HALF) / (N - 1), z = -HALF + (j * 2 * HALF) / (N - 1);
      const w = this.weights(x, z);
      data[k * 4] = Math.max(0, Math.min(255, ((this.hm[k] + 4) / 12) * 255));
      data[k * 4 + 1] = Math.round(THREE.MathUtils.smoothstep(w.swamp, 0.35, 0.6) * 255);
      data[k * 4 + 2] = Math.round(THREE.MathUtils.smoothstep(w.volcano, 0.35, 0.6) * 255);
      data[k * 4 + 3] = 255;
    }
    this.hmTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    this.hmTex.magFilter = this.hmTex.minFilter = THREE.LinearFilter;
    this.hmTex.needsUpdate = true;
    const m = liquidMaterial(this.hmTex, HALF);
    bindLiquid(m, this.hmTex);
    this.liquids.push(m);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), m);
    w.rotation.x = -Math.PI / 2;
    w.position.y = -0.12;
    w.renderOrder = 2;
    this.group.add(w);
    const lm = liquidMaterial(this.hmTex, HALF, 2);
    bindLiquid(lm, this.hmTex);
    this.liquids.push(lm);
    const crater = new THREE.Mesh(new THREE.CircleGeometry(5.5, 28), lm);
    crater.rotation.x = -Math.PI / 2;
    crater.position.set(CONE.x, this.heightAt(CONE.x, CONE.z) + 0.6, CONE.z);
    this.group.add(crater);
    const cl = new THREE.PointLight('#ff6a2a', 60, 40, 1.6);
    cl.position.set(CONE.x, crater.position.y + 3, CONE.z);
    this.group.add(cl);
  }
  get cone(): THREE.Vector3 { return new THREE.Vector3(CONE.x, this.heightAt(CONE.x, CONE.z) + 0.6, CONE.z); }

  addBlocker(x: number, z: number, r: number): void {
    const key = (Math.floor(x / 8) + 100) * 1000 + Math.floor(z / 8) + 100;
    let a = this.grid.get(key);
    if (!a) this.grid.set(key, (a = []));
    a.push({ x, z, r });
  }
  /** Push a moving circle out of static blockers. Returns true if collided. */
  resolve(p: THREE.Vector3, r: number): boolean {
    let hit = false;
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const a = this.grid.get((cx + dx + 100) * 1000 + cz + dz + 100);
      if (!a) continue;
      for (const b of a) {
        const ox = p.x - b.x, oz = p.z - b.z, d = Math.hypot(ox, oz), m = b.r + r;
        if (d < m && d > 1e-4) { p.x = b.x + (ox / d) * m; p.z = b.z + (oz / d) * m; hit = true; }
      }
    }
    const R = Math.hypot(p.x, p.z);
    if (R > PLAY_R) { p.x *= PLAY_R / R; p.z *= PLAY_R / R; hit = true; }
    return hit;
  }
  private place(o: THREE.Object3D, x: number, z: number, rotY = 0, block = 0): THREE.Object3D {
    o.position.set(x, this.heightAt(x, z), z);
    o.rotation.y = rotY;
    this.group.add(o);
    if (block) this.addBlocker(x, z, block);
    return o;
  }
  /** PixelLab prop sprite sized by on-ground width (world units). */
  private envSprite(key: string, x: number, z: number, width: number, opts: { flip?: boolean; emissive?: number; sway?: number; shadow?: boolean; tall?: number } = {}): THREE.InstancedMesh {
    const st = sprite('env/' + key), h = opts.tall ?? width / st.aspect;
    const hw = width * 0.45;
    const y = Math.min(this.heightAt(x, z), this.heightAt(x - hw, z), this.heightAt(x + hw, z), this.heightAt(x, z - hw * 0.5), this.heightAt(x, z + hw * 0.5));
    const im = spriteInstances(st, [{ x, y, z, h, flip: !!opts.flip }], { emissive: opts.emissive ?? 0, sway: opts.sway ?? 0, shadow: opts.shadow ?? true });
    this.group.add(im);
    return im;
  }
  private blockBox(x: number, z: number, w: number, d: number): void {
    const step = 1.0;
    for (let a = -w / 2; a <= w / 2 + 0.01; a += step) { this.addBlocker(x + a, z - d / 2, 0.7); this.addBlocker(x + a, z + d / 2, 0.7); }
    for (let b = -d / 2; b <= d / 2 + 0.01; b += step) { this.addBlocker(x - w / 2, z + b, 0.7); this.addBlocker(x + w / 2, z + b, 0.7); }
  }

  private buildTown(): void {
    this.place(makeFountain(), 0, 0, 0, 3.4);
    const houses: [number, number, number, number, number, string][] = [
      [-16, -6, 5, 4, 2.4, '#2f6a5a'], [-9, -18, 4.5, 4, 2.2, '#8a2a2a'], [16, -6, 5, 4, 2.6, '#2a4a7a'], [10, -19, 4, 3.6, 2.2, '#2f6a5a'],
      [-20, 6, 4, 3.6, 2.2, '#8a2a2a'], [-3, 20, 4.5, 3.6, 2.3, '#2a4a7a'], [21, 2, 3.6, 3.4, 2.0, '#6a3a7a'], [-18, 15, 3.6, 3.2, 2.0, '#2f6a5a'],
    ];
    const houseArt: [string, number][] = [['inn', 1.5], ['house_b', 1.35], ['pagoda', 1.35], ['house_a', 1.4], ['house_c', 1.4], ['house_a', 1.4], ['tower', 0.85], ['house_b', 1.35]];
    houses.forEach(([x, z, w, d], i) => { const [k, sc] = houseArt[i]; this.envSprite(k, x, z, w * sc, { flip: i % 2 === 1 && k !== 'inn' }); this.blockBox(x, z, w + 0.4, d + 0.4); });
    this.envSprite('forge', -5.4, -17.6, 2.2, { emissive: 0.8 }); this.addBlocker(-5.4, -17.6, 0.9);
    this.envSprite('well', -6.5, -6.5, 2.2); this.addBlocker(-6.5, -6.5, 0.9);
    this.envSprite('shrine', 2.5, 22.5, 3.2); this.addBlocker(2.5, 22.5, 1.2);
    const stalls = ['#d8423a', '#e8a83a', '#3a8ad8', '#8a3ad8'];
    stalls.forEach((_, i) => { const x = -16 + i * 3.3, z = 9.5; this.envSprite('stall', x, z, 2.9, { flip: i % 2 === 1 }); this.addBlocker(x, z, 1.3); });
    this.place(makeStatueBoard(), SPOTS.market.x, SPOTS.market.z - 1.2, 0, 1.2);
    // Linh Thú Viên: fenced paddock + pavilion + incubator altar
    const B = SANCT_BOX;
    const fw = B.x1 - B.x0, fd = B.z1 - B.z0;
    const f1 = makeFence(fw, 12), f2 = makeFence(fw, 12), f3 = makeFence(fd, 8), f4 = makeFence(fd, 8);
    this.place(f1, (B.x0 + B.x1) / 2, B.z0); this.place(f2, (B.x0 + B.x1) / 2, B.z1); this.place(f3, B.x0, (B.z0 + B.z1) / 2, Math.PI / 2); this.place(f4, B.x1, (B.z0 + B.z1) / 2, Math.PI / 2);
    this.envSprite('barn', 17, 6.5, 4.6);
    this.blockBox(17, 6.5, 3.8, 3);
    this.envSprite('incubator', SPOTS.incubator.x, SPOTS.incubator.z - 0.4, 3, { emissive: 0.7 }); this.addBlocker(SPOTS.incubator.x, SPOTS.incubator.z - 0.4, 1.3);
    // arena ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 5, 40), new THREE.MeshStandardMaterial({ color: '#d8a440', emissive: new THREE.Color('#d8a440'), emissiveIntensity: 0.25 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(SPOTS.arena.x, this.heightAt(SPOTS.arena.x, SPOTS.arena.z) + 0.05, SPOTS.arena.z); ring.receiveShadow = true; this.group.add(ring);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshStandardMaterial({ color: '#b8ab92', map: noiseTexture(32, 21, [200, 190, 170], 30), roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.copy(ring.position).y -= 0.01; floor.receiveShadow = true; this.group.add(floor);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; if (Math.sin(a) < -0.6) continue; const lx = SPOTS.arena.x + Math.cos(a) * 5.6, lz = SPOTS.arena.z + Math.sin(a) * 5.6; this.envSprite('lantern', lx, lz, 0.95, { emissive: 0.9 }); this.addBlocker(lx, lz, 0.3); }
    this.envSprite('arena_gate', SPOTS.arena.x, SPOTS.arena.z - 6, 6.4); this.addBlocker(SPOTS.arena.x - 2.6, SPOTS.arena.z - 6, 0.8); this.addBlocker(SPOTS.arena.x + 2.6, SPOTS.arena.z - 6, 0.8);
    // town wall with three gates
    const wallMat = new THREE.MeshStandardMaterial({ color: '#a89c88', map: noiseTexture(32, 31, [170, 160, 140], 40), roughness: 0.95 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#3a5a4a', roughness: 0.7 });
    const segs = 140;
    const gateA = [CENTERS.bamboo, CENTERS.swamp, CENTERS.volcano];
    const wallGeo = new THREE.BoxGeometry(1.35, 1.3, 0.7), capGeo = new THREE.BoxGeometry(1.45, 0.2, 0.9);
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, segs), caps = new THREE.InstancedMesh(capGeo, capMat, segs);
    let n = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      if (gateA.some((g) => angDist(a, g) < 0.13)) continue;
      const p = polar(a, TOWN_R + 0.5);
      p.y = this.heightAt(p.x, p.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      m4.compose(new THREE.Vector3(p.x, p.y + 0.55, p.z), q, new THREE.Vector3(1, 1, 1)); walls.setMatrixAt(n, m4);
      m4.compose(new THREE.Vector3(p.x, p.y + 1.25, p.z), q, new THREE.Vector3(1, 1, 1)); caps.setMatrixAt(n, m4);
      this.addBlocker(p.x, p.z, 0.75);
      n++;
    }
    walls.count = caps.count = n;
    walls.castShadow = walls.receiveShadow = caps.castShadow = true;
    this.group.add(walls, caps);
    for (const g of gateA) for (const s of [-1, 1]) {
      const p = polar(g + s * 0.15, TOWN_R + 0.5);
      this.envSprite('lantern', p.x, p.z, 1, { emissive: 0.9 }); this.addBlocker(p.x, p.z, 0.4);
      const q2 = polar(g + s * 0.075, TOWN_R - 1.6); this.envSprite('statue', q2.x, q2.z, 1.3, { flip: s > 0 }); this.addBlocker(q2.x, q2.z, 0.6);
    }
    const lampSpots: [number, number][] = [[-5, 5], [5, 5], [-5, -5], [5, -5], [-11, 12], [10, 15], [-12, -11], [12, -12], [0, 13], [-22, -1], [22, -4]];
    for (const [x, z] of lampSpots) { this.envSprite('lantern', x, z, 0.95, { emissive: 0.9 }); this.addBlocker(x, z, 0.3); }
    for (const [x, z] of [[-5, 5], [5, -5], [10, 15], [-12, -11]] as [number, number][]) {
      const l = new THREE.PointLight('#ffb85a', 0, 12, 1.8);
      l.position.set(x + 0.55, this.heightAt(x, z) + 1.9, z);
      this.group.add(l); this.lights.push(l);
    }
    this.interacts.push(
      { id: 'shop', pos: SPOTS.shop, label: 'Tiệm Thương Nhân', r: 2.6 },
      { id: 'market', pos: SPOTS.market, label: 'Chợ Linh Thú (giao dịch)', r: 2.6 },
      { id: 'sanctuary', pos: SPOTS.elder, label: 'Linh Thú Viên', r: 2.6 },
      { id: 'incubator', pos: SPOTS.incubator, label: 'Lò Ấp Trứng', r: 2.4 },
      { id: 'arena', pos: SPOTS.arenaNpc, label: 'Đấu Trường Linh Thú', r: 2.6 },
    );
    // portals
    const pc: Record<string, string> = { bamboo: '#5effa0', swamp: '#c45cff', volcano: '#ff7a2e' };
    const pn: Record<string, string> = { bamboo: 'Trúc Lâm Bí Cảnh', swamp: 'Độc Chiểu Huyệt', volcano: 'Hỏa Diệm Thần Điện' };
    for (const k of ['bamboo', 'swamp', 'volcano'] as const) {
      const p = PORTALS[k];
      const { group, portal } = makeGate(pc[k]);
      for (const c of [...group.children]) if (!(c instanceof THREE.Mesh && c.material === portal)) group.remove(c);
      const pm = group.children[0]; if (pm) { pm.scale.set(0.62, 0.7, 1); pm.position.set(0, 2.05, 0.35); }
      this.place(group, p.x, p.z, 0);
      this.envSprite('dungeon_gate', p.x, p.z, 5.6);
      this.addBlocker(p.x - 2.2, p.z, 0.5); this.addBlocker(p.x + 2.2, p.z, 0.5);
      this.portals.push(portal);
      this.interacts.push({ id: 'dungeon_' + k, pos: new THREE.Vector3(p.x, 0, p.z + 0.6), label: 'Phụ bản: ' + pn[k], r: 3 });
    }
  }

  private buildWilds(): void {
    const R = rng(42);
    const buckets: Record<string, { x: number; y: number; z: number; h: number; flip: boolean }[]> = {};
    const VAR: Record<string, string[]> = { t_bamboo: ['t_bamboo', 't_bamboo', 'env/bamboo_2'], t_maple: ['t_maple', 't_maple', 'env/maple_2', 'env/pine', 'env/sakura', 'env/willow', 'env/pine'], t_bush: ['t_bush', 'env/bush_2'], t_swamp: ['t_swamp', 'env/swamp_2'], t_mushroom: ['t_mushroom', 'env/mushroom_2'] };
    const push = (k: string, it: { x: number; y: number; z: number; h: number; flip: boolean }) => (buckets[k] ??= []).push(it);
    const grass: { x: number; y: number; z: number; c: THREE.Color; s: number }[] = [];
    const flowers: { x: number; y: number; z: number; c: THREE.Color; s: number }[] = [];
    const nearPortal = (x: number, z: number) => Object.values(PORTALS).some((p) => Math.hypot(x - p.x, z - p.z) < 8);
    for (let k = 0; k < 9000; k++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 136;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const h = this.heightAt(x, z);
      if (h < 0.1 || h > 5.5 || this.roadDist(x, z) < 3 || nearPortal(x, z)) continue;
      if (r < TOWN_R + 3) continue;
      const b = this.biomeAt(x, z);
      const dens = this.noise.fbm(x * 0.05 + 40, z * 0.05, 2);
      const roll = R();
      let key = '', size = 0, block = 0.45;
      if (b === 'bamboo') { if (dens > -0.05 && roll < 0.55) { key = 't_bamboo'; size = 4.2 + R() * 2.2; } else if (roll < 0.62) { key = 't_maple'; size = 4 + R() * 1.6; block = 0.7; } else if (roll < 0.75) { key = 't_bush'; size = 1.1 + R() * 0.6; block = 0; } }
      else if (b === 'swamp') { if (dens > 0 && roll < 0.3) { key = 't_swamp'; size = 4 + R() * 2; block = 0.6; } else if (roll < 0.45) { key = 't_mushroom'; size = 1.4 + R() * 1.4; block = 0; } }
      else if (b === 'volcano') { if (roll < 0.16) { key = 't_volcano'; size = 3.5 + R() * 1.8; block = 0.55; } }
      if (!key) continue;
      const vs = VAR[key]; if (vs) key = vs[Math.floor(R() * vs.length)];
      push(key, { x, y: h, z, h: size, flip: R() < 0.5 });
      if (block) this.addBlocker(x, z, block);
    }
    // town decor trees
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2 + 0.1, r = TOWN_R - 2.2;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if ([CENTERS.bamboo, CENTERS.swamp, CENTERS.volcano].some((g) => angDist(a, g) < 0.3)) continue;
      if (Math.hypot(x - SPOTS.arena.x, z - SPOTS.arena.z) < 7 || (x > 5 && x < 21 && z > 3 && z < 15)) continue;
      push(k % 3 ? ['t_maple', 'env/sakura', 'env/willow', 'env/pine'][k % 4] : 'env/bush_2', { x, y: this.heightAt(x, z), z, h: k % 3 ? 4.4 : 1.4, flip: k % 2 === 0 });
      if (k % 3) this.addBlocker(x, z, 0.6);
    }
    for (const [key, items] of Object.entries(buckets)) {
      if (!items.length) continue;
      const em = key === 't_mushroom' ? 1.6 : key === 'env/mushroom_2' ? 1.1 : key === 't_volcano' ? 0.9 : key === 't_swamp' || key === 'env/swamp_2' ? 0.5 : key === 'env/crystal' ? 1.2 : 0;
      const sway = key.includes('bamboo') ? 1.4 : key === 't_volcano' || key.startsWith('env/rock') || key === 'env/crystal' ? 0 : key === 'env/willow' ? 1.1 : 0.8;
      for (const part of chunked(items)) this.group.add(spriteInstances(sprite(key), part, { emissive: em, sway, shadow: !key.includes('bush') }));
    }
    for (let k = 0; k < 16000; k++) {
      const x = (R() - 0.5) * 272, z = (R() - 0.5) * 272;
      const r = Math.hypot(x, z);
      if (r > 136 || r < 9) continue;
      const h = this.heightAt(x, z);
      if (h < 0.12 || h > 5) continue;
      const w = this.weights(x, z);
      if (w.volcano > 0.6 && R() < 0.85) continue;
      if (r > TOWN_R && this.roadDist(x, z) < 1.8) continue;
      const c = new THREE.Color('#9be36a').lerp(new THREE.Color('#5fbf4a'), R()).multiplyScalar(0.9);
      if (w.swamp > 0.5) c.set('#8a9a4a').lerp(new THREE.Color('#9a6ab8'), R() * 0.5);
      if (w.volcano > 0.5) c.set('#7a5a3a');
      if (w.town > 0.5 && R() < 0.25 || w.bamboo > 0.6 && R() < 0.08) flowers.push({ x, y: h, z, c: new THREE.Color().setHSL(R() < 0.5 ? 0.95 : R() * 0.2 + 0.05, 0.75, 0.75), s: 0.5 });
      else grass.push({ x, y: h, z, c, s: 0.55 + R() * 0.45 });
    }
    for (const part of chunked(grass)) this.group.add(grassField(part));
    for (const part of chunked(flowers)) this.group.add(grassField(part, true));
    // rocks and crystals
    for (let k = 0; k < 520; k++) {
      const a = R() * Math.PI * 2, r = TOWN_R + 4 + R() * 106;
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const h = this.heightAt(x, z);
      if (h < 0 || this.roadDist(x, z) < 3 || nearPortal(x, z)) continue;
      const b = this.biomeAt(x, z);
      const size = 0.4 + R() * (b === 'volcano' ? 1.6 : 1.0);
      const col = b === 'volcano' ? '#3a3030' : b === 'swamp' ? '#5a6650' : '#8a8a80';
      if (b === 'volcano' && R() < 0.22) { this.place(makeCrystal(R() < 0.5 ? '#c45cff' : '#ff7a3a'), x, z, R() * 6, 0.6); continue; }
      if (b === 'swamp' && R() < 0.15) { this.place(makeCrystal('#5cffd0'), x, z, R() * 6, 0.6); continue; }
      if (b === 'swamp' && R() < 0.08) { push('env/crystal', { x, y: h, z, h: 1.2 + R() * 0.8, flip: R() < 0.5 }); continue; }
      if (b !== 'volcano' && size > 0.7 && R() < 0.45) { push('env/rock_moss', { x, y: h, z, h: size * 1.3, flip: R() < 0.5 }); this.addBlocker(x, z, size * 0.8); continue; }
      const m = makeRock(k, size, col);
      this.place(m, x, z, R() * 6, size > 0.8 ? size * 0.8 : 0);
    }
    for (const key of ['env/crystal', 'env/rock_moss']) for (const part of chunked(buckets[key] ?? [])) this.group.add(spriteInstances(sprite(key), part, { emissive: key === 'env/crystal' ? 1.2 : 0, sway: 0 }));
  }

  private buildBackdrop(): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: globalTime, uTop: { value: new THREE.Color('#ffffff') }, uDeep: { value: new THREE.Color('#9fc8ef') } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `uniform float uTime; uniform vec3 uTop, uDeep; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 p = vW.xz * 0.012 + vec2(uTime * 0.01, uTime * 0.004);
          float c = n(p) * 0.5 + n(p * 2.3) * 0.3 + n(p * 5.1) * 0.2;
          c = smoothstep(0.35, 0.8, c);
          gl_FragColor = vec4(mix(uDeep, uTop, c), 1.0); }`,
    });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), mat);
    sea.rotation.x = -Math.PI / 2; sea.position.y = -40;
    this.group.add(sea);
    this.seaMat = mat;
  }
  seaMat!: THREE.ShaderMaterial;

  /** Bake static prop meshes into one geometry per material per world cell so the scene costs a few draw calls instead of hundreds. */
  private mergeStatic(): void {
    this.group.updateMatrixWorld(true);
    const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; meshes: THREE.Mesh[] }>();
    const v = new THREE.Vector3();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
      const mat = m.material as THREE.Material;
      if (mat.transparent || mat instanceof THREE.ShaderMaterial || m.customDepthMaterial) return;
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis() > 12) return;
      m.getWorldPosition(v);
      const attrs = Object.keys(g.attributes).sort().join(',') + (g.index ? ':i' : ':n');
      const key = `${mat.uuid}|${m.castShadow}|${m.receiveShadow}|${attrs}|${Math.floor(v.x / CELL)},${Math.floor(v.z / CELL)}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { mat, cast: m.castShadow, recv: m.receiveShadow, meshes: [] }));
      b.meshes.push(m);
    });
    const merged: THREE.Mesh[] = [];
    for (const b of buckets.values()) {
      if (b.meshes.length < 2) continue;
      const geos = b.meshes.map((m) => { const c = m.geometry.clone().applyMatrix4(m.matrixWorld); c.morphAttributes = {}; return c; });
      const g = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      if (!g) continue;
      const mesh = new THREE.Mesh(g, b.mat);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.matrixAutoUpdate = false;
      merged.push(mesh);
      for (const m of b.meshes) m.removeFromParent();
    }
    this.group.add(...merged);
  }

  update(day: number): void {
    for (const m of this.liquids) m.uniforms.uDay.value = day;
    const night = 1 - day;
    for (const m of nightMats) m.emissiveIntensity = 0.6 + night * 2.6;
    for (const l of this.lights) l.intensity = night * 14;
    (this.seaMat.uniforms.uTop.value as THREE.Color).setRGB(0.6 + day * 0.4, 0.62 + day * 0.38, 0.75 + day * 0.25);
    (this.seaMat.uniforms.uDeep.value as THREE.Color).setRGB(0.15 + day * 0.47, 0.2 + day * 0.58, 0.38 + day * 0.56);
  }
}
