import * as THREE from 'three';
import { makeRock, makeCrystal, makeLantern, mat, texturedMat } from '../world/props';
import { spriteInstances } from '../world/props';
import { sprite } from '../render/sprites';
import { globalTime } from '../render/billboard';
import type { Biome } from '../data/species';

export const DUN_X = 700;
export const DUN_R = 24;
const THEME: Record<Exclude<Biome, 'town'> | 'arena', { floor: [number, number, number]; edge: string; glow: string; fog: string; crystal: string; tree: string | null }> = {
  bamboo: { floor: [0.36, 0.5, 0.28], edge: '#6f8a54', glow: '#7dffa0', fog: '#a8d8b0', crystal: '#8affc0', tree: 't_bamboo' },
  swamp: { floor: [0.28, 0.24, 0.34], edge: '#4a3e5a', glow: '#c45cff', fog: '#5a4a70', crystal: '#d08aff', tree: 't_swamp' },
  volcano: { floor: [0.3, 0.2, 0.18], edge: '#3a2a26', glow: '#ff7a2e', fog: '#5a2a1a', crystal: '#ffb05a', tree: 't_volcano' },
  arena: { floor: [0.62, 0.56, 0.46], edge: '#8a6a4a', glow: '#ffd36a', fog: '#c8b89a', crystal: '#fff0a0', tree: null },
};
/** Floating circular battle diorama used for dungeons and arena duels (far from the overworld). */
export class Dungeon {
  readonly group = new THREE.Group();
  readonly fog: THREE.Color;
  readonly glow: string;
  private readonly blockers: { x: number; z: number; r: number }[] = [];
  private readonly ring: THREE.ShaderMaterial;
  constructor(readonly theme: Exclude<Biome, 'town'> | 'arena') {
    const t = THEME[theme];
    this.fog = new THREE.Color(t.fog); this.glow = t.glow;
    const top = new THREE.Mesh(new THREE.CircleGeometry(DUN_R + 2, 96), texturedMat('dun_' + theme, '#ffffff', t.floor.map((v) => v * 255) as [number, number, number], 26, 14));
    top.rotation.x = -Math.PI / 2; top.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.ConeGeometry(DUN_R + 2, 16, 64, 4, true), mat('dside_' + theme, t.edge, { roughness: 1, side: THREE.DoubleSide }));
    side.rotation.x = Math.PI; side.position.y = -8;
    const tiles = new THREE.Mesh(new THREE.RingGeometry(6, 6.6, 64), mat('dtile_' + theme, t.edge, { roughness: 0.7 }));
    tiles.rotation.x = -Math.PI / 2; tiles.position.y = 0.02; tiles.receiveShadow = true;
    this.ring = new THREE.ShaderMaterial({
      uniforms: { uT: globalTime, uC: { value: new THREE.Color(t.glow).multiplyScalar(2.2) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uT; uniform vec3 uC; varying vec2 vUv; void main(){ float a = atan(vUv.y - 0.5, vUv.x - 0.5); float r = length(vUv - 0.5) * 2.0; float rune = step(0.5, fract(a * 6.0 + uT * 0.2)) * smoothstep(0.9, 0.93, r) * smoothstep(1.0, 0.97, r); float band = smoothstep(0.8, 0.83, r) * smoothstep(0.86, 0.83, r); float a2 = (rune * 0.8 + band) * (0.7 + 0.3 * sin(uT * 2.0 + a * 3.0)); gl_FragColor = vec4(uC * a2, a2); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.ring);
    glyph.rotation.x = -Math.PI / 2; glyph.position.y = 0.04;
    this.group.add(top, side, tiles, glyph);
    const rnd = mulberry(theme.length * 77);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.2, r = DUN_R - 1 + rnd() * 2;
      const pillar = i % 2 === 0;
      const o = pillar ? makeCrystal(t.crystal) : makeRock(i * 13 + 1, 1.4 + rnd() * 1.4, t.edge);
      o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      o.scale.multiplyScalar(pillar ? 1.6 : 1);
      this.group.add(o);
      this.blockers.push({ x: o.position.x, z: o.position.z, r: pillar ? 0.9 : 1.4 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, r = 15;
      const l = makeLantern(t.glow); l.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); l.scale.setScalar(1.5); this.group.add(l);
      const p = new THREE.PointLight(t.glow, 18, 16, 1.8); p.position.set(l.position.x, 2.4, l.position.z); this.group.add(p);
      this.blockers.push({ x: l.position.x, z: l.position.z, r: 0.5 });
    }
    if (t.tree) {
      const items: { x: number; y: number; z: number; h: number; flip: boolean }[] = [];
      for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = DUN_R + 0.5 + rnd() * 1.5; items.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, h: 4 + rnd() * 3, flip: rnd() < 0.5 }); }
      this.group.add(spriteInstances(sprite(t.tree), items, { sway: 0.6 }));
    }
    this.group.position.x = DUN_X;
  }
  heightAt(): number { return 0; }
  resolve(p: THREE.Vector3, r: number): boolean {
    let hit = false;
    for (const b of this.blockers) {
      const ox = p.x - DUN_X - b.x, oz = p.z - b.z, d = Math.hypot(ox, oz), m = b.r + r;
      if (d < m && d > 1e-4) { p.x = DUN_X + b.x + (ox / d) * m; p.z = b.z + (oz / d) * m; hit = true; }
    }
    const dx = p.x - DUN_X, R = Math.hypot(dx, p.z), lim = DUN_R - 1.5;
    if (R > lim) { p.x = DUN_X + (dx * lim) / R; p.z = (p.z * lim) / R; hit = true; }
    return hit;
  }
  dispose(): void {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    this.ring.dispose();
  }
}
function mulberry(a: number): () => number {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
