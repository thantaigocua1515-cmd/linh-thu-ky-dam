import * as THREE from 'three';
import type { Particles } from './particles';
import type { Element } from '../data/species';

/** Mode ids understood by the shared skill shader. */
const enum K { Sigil = 0, Column = 1, Spike = 2, Streak = 3, Hex = 4, Flare = 5 }

const VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const FRAG = `uniform vec3 uC; uniform float uA, uT, uK, uTime, uSeed, uAdd; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  const float PI = 3.14159265;
  float band(float x, float c, float w){ return smoothstep(w, 0.0, abs(x - c)); }
  float hash(float n){ return fract(sin(n * 91.345 + uSeed * 17.13) * 43758.5453); }
  float poly(float ang, float n, float R){ float s = 2.0 * PI / n; return R * cos(PI / n) / max(0.2, cos(mod(ang, s) - PI / n)); }
  void main(){
    float a = 0.0;
    float fres = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.0);
    if (uK < 0.5) {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p); float ang = atan(p.y, p.x + 1e-5);
      float rings = band(r, 0.95, 0.035) + band(r, 0.72, 0.022) + band(r, 0.36, 0.02) * 0.8;
      float ticks = step(0.78, r) * step(r, 0.9) * smoothstep(0.82, 1.0, abs(sin(ang * 18.0 + uTime * 0.7)));
      float star = band(r, poly(ang + uTime * 0.5, 6.0, 0.68), 0.018) + band(r, poly(ang - uTime * 0.8, 3.0, 0.6), 0.016);
      float cell = floor((ang + PI) * 24.0 / (2.0 * PI));
      float glyph = step(0.55, hash(cell)) * step(0.76, r) * step(r, 0.92) * band(fract((ang + PI) * 24.0 / (2.0 * PI)), 0.5, 0.28) * 0.6;
      float reveal = step(fract(ang / (2.0 * PI) + 0.5), uT);
      a = (rings + ticks + star + glyph) * reveal + 0.08 * smoothstep(1.0, 0.0, r) * uT;
      a *= step(r, 1.0);
    } else if (uK < 1.5) {
      float y = vUv.y;
      float stripes = 0.55 + 0.45 * sin(vUv.x * 2.0 * PI * 5.0 + y * 9.0 - uTime * 10.0);
      a = pow(1.0 - y, 1.3) * smoothstep(0.0, 0.08, y) * stripes * (0.2 + fres * 0.9);
    } else if (uK < 2.5) {
      a = mix(1.25, 0.25, vUv.y) * (0.5 + fres) + 0.4 * smoothstep(0.85, 1.0, vUv.y);
    } else if (uK < 3.5) {
      float e = 1.0 - abs(vUv.y * 2.0 - 1.0);
      a = smoothstep(0.0, 0.6, e) * pow(vUv.x, 1.6) * (0.65 + 0.35 * sin(vUv.x * 40.0 - uTime * 30.0)) * 1.6;
    } else if (uK < 4.5) {
      vec2 q = vUv * vec2(28.0, 14.0); q.x += mod(floor(q.y), 2.0) * 0.5;
      vec2 f = abs(fract(q) - 0.5); float edge = smoothstep(0.42, 0.5, max(f.x, f.y));
      float ripple = band(fract(vUv.y * 2.0 - uTime * 0.6), 0.5, 0.06);
      a = fres * 1.0 + edge * (0.25 + 0.35 * sin(uTime * 3.0 + q.y)) + ripple * 0.35 + 0.05;
    } else {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p); float ang = atan(p.y, p.x + 1e-5);
      float core = exp(-r * r * 16.0) * 1.1;
      float rays = pow(abs(cos(ang * 3.0 + uTime * 2.0)), 24.0) * exp(-r * 3.2);
      float rim = band(r, 0.2 + 0.6 * uT, 0.05) * (1.0 - uT);
      a = core + rays * 0.9 + rim * 0.8;
      a *= step(r, 1.0);
    }
    a = clamp(a, 0.0, 2.0);
    if (uAdd > 0.5) gl_FragColor = vec4(uC * a * uA, 1.0);
    else gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(a - 1.0, 0.0, 1.0) * 0.6) * 1.15, clamp(a, 0.0, 1.0) * uA * 0.85);
  }`;

const BASE = new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 }, uK: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uAdd: { value: 0 } },
  vertexShader: VERT, fragmentShader: FRAG,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
});
const PLANE = new THREE.PlaneGeometry(1, 1);
const STREAK = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
const COLUMN = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
const SPIKE = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0);
const SPHERE = new THREE.SphereGeometry(1, 32, 20);

type Anim = (k: number, f: Inst) => void;
interface Inst { m: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; delay: number; life: number; anim: Anim; bill: boolean; follow?: () => THREE.Vector3 | null; base: THREE.Vector3; s: number }

/** Theme per element: palette and which secondary shapes a cast spawns. */
export interface Theme { c: string; c2: string; spikes: boolean; column: boolean; rise: number; gravity: number }
export const THEME: Record<Element, Theme> = {
  Hỏa: { c: '#ff6a1f', c2: '#ffd36a', spikes: true, column: true, rise: 3.5, gravity: -2.5 },
  Thổ: { c: '#d49a52', c2: '#fff0c8', spikes: true, column: false, rise: 2, gravity: 8 },
  Kim: { c: '#c8b4ff', c2: '#ffffff', spikes: true, column: false, rise: 2.5, gravity: 6 },
  Mộc: { c: '#5fe06a', c2: '#e8ff9a', spikes: true, column: true, rise: 2.5, gravity: -0.6 },
  Thủy: { c: '#3fb8ff', c2: '#d8f6ff', spikes: false, column: true, rise: 4, gravity: 9 },
  Lôi: { c: '#a98bff', c2: '#ffffff', spikes: false, column: true, rise: 3, gravity: 0 },
  Phong: { c: '#7fffd0', c2: '#ffffff', spikes: false, column: true, rise: 2.5, gravity: -1 },
  Độc: { c: '#b45cff', c2: '#9dff6a', spikes: false, column: false, rise: 1.2, gravity: -0.8 },
  Quang: { c: '#ffe27a', c2: '#ffffff', spikes: false, column: true, rise: 3.5, gravity: -1.5 },
};

const ease = (k: number) => 1 - Math.pow(1 - k, 3);
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Layered skill VFX: ground sigils, light columns, element spikes, dash ribbons, hex shields and flares.
 * Each cast follows anticipation (flare) → telegraph (sigil) → impact (spikes/column) → payload → aftermath (fading sigil + embers).
 */
export class SkillFx {
  private readonly list: Inst[] = [];
  private time = 0;
  readonly scale = reduced ? 0.5 : 1;
  constructor(private readonly scene: THREE.Scene, private readonly fx: Particles, private readonly camera: THREE.Camera, private readonly groundY: (x: number, z: number) => number) {}

  private add(geo: THREE.BufferGeometry, kind: K, color: string, life: number, anim: Anim, delay = 0, bill = false): Inst {
    const mat = BASE.clone();
    mat.uniforms.uC.value.set(color).multiplyScalar(1.25);
    mat.uniforms.uK.value = kind; mat.uniforms.uSeed.value = Math.random() * 10;
    const add = kind === K.Flare || kind === K.Streak;
    mat.uniforms.uAdd.value = add ? 1 : 0;
    mat.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (!add) mat.uniforms.uC.value.set(color); else if (kind === K.Flare) mat.uniforms.uC.value.multiplyScalar(0.7);
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false; m.renderOrder = 5; m.visible = delay <= 0;
    this.scene.add(m);
    const f: Inst = { m, mat, t: 0, delay, life, anim, bill, base: new THREE.Vector3(), s: 1 };
    this.list.push(f);
    return f;
  }
  private gp(p: THREE.Vector3, y = 0): THREE.Vector3 { return new THREE.Vector3(p.x, this.groundY(p.x, p.z) + y, p.z); }

  /** Ground rune circle: sweeps in, spins, then fades. hold = fraction of life at full strength. */
  sigil(p: THREE.Vector3, r: number, color: string, life = 1.2, delay = 0, y = 0.08, down = false): void {
    const f = this.add(PLANE, K.Sigil, color, life, (k, f) => {
      f.mat.uniforms.uT.value = Math.min(1, k * 5);
      f.mat.uniforms.uA.value = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const s = r * 2 * (0.85 + 0.15 * ease(Math.min(1, k * 4)));
      f.m.scale.set(s, s, 1);
    }, delay);
    f.m.rotation.x = down ? Math.PI / 2 : -Math.PI / 2;
    f.m.position.copy(down ? p : this.gp(p, y));
  }
  /** Vertical energy pillar that shoots up then thins out. */
  column(p: THREE.Vector3, r: number, h: number, color: string, life = 0.7, delay = 0): void {
    const f = this.add(COLUMN, K.Column, color, life, (k, f) => {
      const up = ease(Math.min(1, k * 4));
      const w = r * (k < 0.25 ? 1 : 1 - 0.7 * (k - 0.25) / 0.75);
      f.m.scale.set(w, h * up, w);
      f.mat.uniforms.uA.value = 1 - k * k;
    }, delay);
    f.m.position.copy(this.gp(p, 0.02));
  }
  /** Ring of element spikes erupting outward from the ground then sinking back. */
  spikes(p: THREE.Vector3, r: number, n: number, color: string, life = 0.9, delay = 0, h = 1.6): void {
    n = Math.max(3, Math.round(n * this.scale));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, d = r * (0.35 + Math.random() * 0.6);
      const q = new THREE.Vector3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
      const hh = h * (0.6 + Math.random() * 0.7), w = 0.18 + Math.random() * 0.14;
      const f = this.add(SPIKE, K.Spike, color, life, (k, f) => {
        const g = k < 0.18 ? ease(k / 0.18) : k < 0.6 ? 1 : 1 - ease((k - 0.6) / 0.4);
        f.m.scale.set(w, hh * Math.max(0.001, g), w);
        f.mat.uniforms.uA.value = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      }, delay + i * 0.012);
      f.m.position.copy(this.gp(q, -0.05));
      f.m.rotation.set((Math.random() - 0.5) * 0.5 + Math.sin(a) * 0.35, 0, (Math.random() - 0.5) * 0.5 - Math.cos(a) * 0.35);
    }
  }
  /** Camera-facing flare used for anticipation (charge) and impact frames. */
  flare(p: THREE.Vector3 | (() => THREE.Vector3 | null), size: number, color: string, life = 0.35, delay = 0, grow = true): void {
    const follow = typeof p === 'function' ? p : null;
    const f = this.add(PLANE, K.Flare, color, life, (k, f) => {
      f.mat.uniforms.uT.value = k;
      const s = size * (grow ? 0.3 + 0.9 * ease(k) : 1.2 - 0.9 * k);
      f.m.scale.set(s, s, 1);
      f.mat.uniforms.uA.value = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
    }, delay, true);
    if (follow) f.follow = follow; else f.m.position.copy(p as THREE.Vector3);
  }
  /** Ground-hugging ribbon from a to b (dash afterimage). */
  streak(a: THREE.Vector3, b: THREE.Vector3, width: number, color: string, life = 0.5): void {
    const len = Math.max(0.1, Math.hypot(b.x - a.x, b.z - a.z));
    const f = this.add(STREAK, K.Streak, color, life, (k, f) => {
      f.m.scale.set(len * (0.4 + 0.6 * ease(Math.min(1, k * 3))), width * (1 - k * 0.7), 1);
      f.mat.uniforms.uA.value = 1 - k;
    });
    f.m.position.copy(this.gp(a, 0.6));
    f.m.rotation.set(-Math.PI / 2 + 0.0001, 0, 0);
    f.m.rotation.order = 'YXZ';
    f.m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  }
  /** Hexagonal barrier around a unit while active() is true. */
  hexShield(at: () => THREE.Vector3 | null, r: number, color: string, life: number, active: () => boolean): void {
    const f = this.add(SPHERE, K.Hex, color, life, (k, f) => {
      const pop = k * f.life < 0.25 ? ease(k * f.life / 0.25) : 1;
      f.m.scale.setScalar(r * (0.6 + 0.4 * pop) * (1 + 0.03 * Math.sin(this.time * 6)));
      f.mat.uniforms.uA.value = Math.min(1, (f.life - k * f.life) * 2);
      if (!active() && f.t < f.life - 0.25) f.t = f.life - 0.25;
    });
    f.follow = at;
  }
  /** Element-themed particle payload (embers, leaves, bubbles, droplets...). */
  burst(p: THREE.Vector3, el: Element, n: number, spread = 1): void {
    const th = THEME[el];
    this.fx.emit(p, Math.round(n * this.scale), { color: th.c, color2: th.c2, speed: 2.2 * spread, up: th.rise, life: 0.9, size: 0.34, gravity: th.gravity, drag: 1.2, shape: el === 'Độc' ? 0 : 1, intensity: 1.4 });
  }
  /** Rising helix of motes around a point (heal / buff). */
  helix(p: () => THREE.Vector3 | null, el: Element, turns: number, later: (t: number, fn: () => void) => void): void {
    const th = THEME[el], steps = Math.round(16 * this.scale);
    for (let i = 0; i < steps; i++) later(i * 0.04, () => {
      const c = p(); if (!c) return;
      for (let j = 0; j < 2; j++) {
        const a = (i / steps) * turns * Math.PI * 2 + j * Math.PI;
        const q = new THREE.Vector3(c.x + Math.cos(a) * 0.8, c.y + (i / steps) * 1.6, c.z + Math.sin(a) * 0.8);
        this.fx.emit(q, 2, { color: th.c, color2: th.c2, speed: 0.2, up: 1.4, life: 0.8, size: 0.32, gravity: -0.5, shape: 1, intensity: 2.4 });
      }
    });
  }

  update(dt: number): void {
    this.time += dt;
    const q = this.camera.quaternion;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      if (f.delay > 0) { f.delay -= dt; if (f.delay > 0) continue; f.m.visible = true; }
      f.t += dt;
      const k = Math.min(1, f.t / f.life);
      f.mat.uniforms.uTime.value = this.time;
      if (f.follow) { const p = f.follow(); if (p) f.m.position.copy(p); }
      if (f.bill) f.m.quaternion.copy(q);
      f.anim(k, f);
      if (f.t >= f.life) { this.scene.remove(f.m); f.mat.dispose(); this.list.splice(i, 1); }
    }
  }
  clear(): void { for (const f of this.list) { this.scene.remove(f.m); f.mat.dispose(); } this.list.length = 0; }
}
