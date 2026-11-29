import * as THREE from 'three';
import type { Particles } from '../render/particles';
import { glowTexture } from '../render/sprites';
import { elementMult, ELEMENT_COLOR, type Element, type Stats } from '../data/species';
import { skillPower, type BeastSkill } from '../data/skills';
import type { SheetFx } from '../render/vfxsheet';
import type { Side } from './Actor';

export interface Unit {
  pos: THREE.Vector3; side: Side; readonly radius: number; readonly alive: boolean; hp: number; st: Stats; readonly element: Element;
  shield: number; poison: number; slow: number; stun: number; buff: number; dead: boolean; readonly height: number; readonly passive: string;
  setHp(v: number): void; flash(): void; lunge?(dx: number): void;
}
export interface CombatHost {
  scene: THREE.Scene; fx: Particles; camera: THREE.Camera; sheets: SheetFx;
  groundY(x: number, z: number): number;
  onHit(t: Unit, dmg: number, crit: boolean, color: string, heal?: boolean): void;
  onKill(t: Unit, by: Unit | null): void;
  shake(n: number): void;
  sfx(kind: 'hit' | 'crit' | 'cast' | 'boom' | 'zap' | 'heal' | 'shoot'): void;
}
interface Proj { s: THREE.Sprite; from: Unit; to: Unit; pow: number; speed: number; color: THREE.Color; life: number; homing: boolean; vel: THREE.Vector3; onHit?: (t: Unit) => void }
interface Timed { t: number; fn: () => void }
interface Fx { m: THREE.Mesh; t: number; life: number; kind: 'ring' | 'bolt' | 'bubble' | 'tele' | 'slash'; size: number; follow?: Unit }

const RING_GEO = new THREE.RingGeometry(0.82, 1, 64, 1);
const DISC_GEO = new THREE.CircleGeometry(1, 48);
const BUBBLE_GEO = new THREE.SphereGeometry(1, 24, 16);
function fxMat(color: THREE.Color, kind: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: color.clone() }, uA: { value: 1 }, uK: { value: kind }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv0; varying vec3 vN; varying vec3 vV; void main(){ vUv0 = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uA, uK, uT; varying vec2 vUv0; varying vec3 vN; varying vec3 vV;
      void main(){
        vec2 vUv = (floor(vUv0 * 28.0) + 0.5) / 28.0;
        float a = 1.0;
        if (uK < 0.5) { a = smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y)) * 2.0; }
        else if (uK < 1.5) { a = 1.0; }
        else if (uK < 2.5) { float f = pow(1.0 - abs(dot(vN, vV)), 2.5); a = f * 1.4 + 0.08 + 0.1 * sin(vUv.y * 40.0 + uT * 6.0); }
        else { vec2 p = vUv * 2.0 - 1.0; float r = length(p); a = smoothstep(1.0, 0.94, r) * (smoothstep(0.86, 0.98, r) + 0.18 + 0.2 * step(r, uT)); }
        a = floor(clamp(a, 0.0, 1.6) * 3.0 + 0.4) / 3.0;
        gl_FragColor = vec4(uC * a, a * uA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
}

export class Combat {
  private readonly projs: Proj[] = [];
  private readonly timed: Timed[] = [];
  private readonly fxs: Fx[] = [];
  private readonly glow = glowTexture();
  constructor(private readonly h: CombatHost) {}

  static mitigated(atk: number, def: number, pierce: boolean): number { const d = pierce ? def * 0.8 : def; return atk * (60 / (60 + d * 2.2)); }

  damage(a: Unit | null, t: Unit, power: number, color = '#fff', element?: Element): number {
    if (!t.alive) return 0;
    const el = element ?? a?.element ?? 'Kim';
    let atk = a ? a.st.atk : 20;
    if (a && a.passive === 'cuong' && a.hp < a.st.hp * 0.5) atk *= 1.2;
    if (a && a.buff > 0) atk *= 1.25;
    let dmg = Combat.mitigated(atk, t.st.def, a?.passive === 'xuyen') * power * elementMult(el, t.element);
    const crit = !!a && Math.random() < a.st.crit;
    if (crit) dmg *= 1.7;
    if (t.passive === 'giap') dmg *= 0.9;
    if (t.passive === 'hero') dmg *= 0.55;
    dmg *= 0.9 + Math.random() * 0.2;
    dmg = Math.max(1, Math.round(dmg));
    if (t.shield > 0) { const ab = Math.min(t.shield, dmg); t.shield -= ab; dmg -= ab; }
    t.setHp(t.hp - dmg);
    t.flash();
    if (a && a.passive === 'hut' && a.alive) a.setHp(a.hp + dmg * 0.08);
    const p = t.pos.clone(); p.y = this.h.groundY(p.x, p.z) + t.height * 0.55;
    this.h.fx.emit(p, crit ? 26 : 12, { color, color2: '#ffffff', speed: crit ? 6 : 4, up: 2, life: 0.45, size: crit ? 0.42 : 0.3, gravity: 6, shape: 1, intensity: 1.5 });
    this.h.onHit(t, dmg, crit, color);
    this.h.sfx(crit ? 'crit' : 'hit');
    if (crit) this.h.shake(0.25);
    if (t.hp <= 0 && !t.dead) { t.dead = true; this.h.onKill(t, a); }
    return dmg;
  }
  heal(t: Unit, amt: number): void {
    if (!t.alive) return;
    const v = Math.round(amt);
    t.setHp(t.hp + v);
    this.h.onHit(t, v, false, '#7dffa0', true);
  }

  private at(u: Unit, h = 0.5): THREE.Vector3 { const p = u.pos.clone(); p.y = this.h.groundY(p.x, p.z) + u.height * h; return p; }

  basic(a: Unit, t: Unit, ranged: boolean, power = 1, color?: string): void {
    const c = color ?? ELEMENT_COLOR[a.element];
    a.lunge?.(t.pos.x - a.pos.x);
    if (ranged) { this.shoot(a, t, power, c, 14, true); this.h.sfx('shoot'); return; }
    const p = this.at(t, 0.5);
    this.slash(p, c, a.pos);
    this.h.sheets.play('impacts/hit-spark', p, { width: 1.6, flip: Math.random() < 0.5, front: 0.6 });
    this.damage(a, t, power, c);
  }
  shoot(a: Unit, t: Unit, pow: number, color: string, speed: number, homing: boolean, onHit?: (t: Unit) => void, from?: THREE.Vector3): void {
    const col = new THREE.Color(color);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: col.clone().multiplyScalar(1.7), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(0.9);
    s.position.copy(from ?? this.at(a, 0.6));
    this.h.scene.add(s);
    const dir = this.at(t, 0.5).sub(s.position).normalize();
    this.projs.push({ s, from: a, to: t, pow, speed, color: col, life: 3, homing, vel: dir.multiplyScalar(speed), onHit });
  }
  private slash(p: THREE.Vector3, color: string, from: THREE.Vector3): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.9, 24, 1, 0, Math.PI * 0.9), fxMat(new THREE.Color(color).multiplyScalar(1.6), 1));
    m.position.copy(p);
    m.lookAt(this.h.camera.position);
    m.rotateZ(Math.atan2(p.z - from.z, p.x - from.x) + Math.random() * 0.6);
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life: 0.22, kind: 'slash', size: 1 });
  }
  ring(p: THREE.Vector3, r: number, color: string, life = 0.5): void {
    const m = new THREE.Mesh(RING_GEO, fxMat(new THREE.Color(color).multiplyScalar(1.4), 0));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, this.h.groundY(p.x, p.z) + 0.15, p.z);
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life, kind: 'ring', size: r });
  }
  telegraph(p: THREE.Vector3, r: number, delay: number, color = '#ff3a2a'): void {
    const m = new THREE.Mesh(DISC_GEO, fxMat(new THREE.Color(color).multiplyScalar(1.2), 3));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, this.h.groundY(p.x, p.z) + 0.12, p.z);
    m.scale.setScalar(r);
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life: delay, kind: 'tele', size: r });
  }
  bubble(u: Unit, color: string, life: number): void {
    const m = new THREE.Mesh(BUBBLE_GEO, fxMat(new THREE.Color(color).multiplyScalar(1.1), 2));
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life, kind: 'bubble', size: Math.max(0.9, u.height * 0.7), follow: u });
  }
  lightning(a: THREE.Vector3, b: THREE.Vector3, color: string): void {
    const pts: THREE.Vector3[] = [];
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8));
      pts.push(p);
    }
    const camDir = new THREE.Vector3().subVectors(this.h.camera.position, a).normalize();
    const pos: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const d = (i < pts.length - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
      const side = new THREE.Vector3().crossVectors(d, camDir).normalize().multiplyScalar(0.09 + Math.random() * 0.05);
      pos.push(pts[i].x - side.x, pts[i].y - side.y, pts[i].z - side.z, pts[i].x + side.x, pts[i].y + side.y, pts[i].z + side.z);
    }
    const idx: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, fxMat(new THREE.Color(color).multiplyScalar(2.2), 1));
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life: 0.28, kind: 'bolt', size: 1 });
    this.h.fx.emit(b, 14, { color, color2: '#fff', speed: 5, up: 1, life: 0.35, size: 0.4, shape: 1, intensity: 1.4 });
  }
  later(t: number, fn: () => void): void { this.timed.push({ t, fn }); }

  private followU(u: Unit, h: number): (out: THREE.Vector3) => void { return (o) => { o.set(u.pos.x, this.h.groundY(u.pos.x, u.pos.z) + u.height * h, u.pos.z); }; }
  private ground(p: THREE.Vector3): THREE.Vector3 { return new THREE.Vector3(p.x, this.h.groundY(p.x, p.z) + 0.05, p.z); }
  private applyStatus(sk: BeastSkill, f: Unit): void {
    if (!sk.status || !f.alive) return;
    const sh = this.h.sheets;
    if (sk.status === 'poison') { f.poison = Math.max(f.poison, 4); sh.play('status/poisoned', f.pos, { width: 1.8, dur: 2.5, follow: this.followU(f, 0.2) }); }
    else if (sk.status === 'burn') { f.poison = Math.max(f.poison, 3); sh.play('status/burning', f.pos, { width: 1.9, dur: 2.4, follow: this.followU(f, 0.05) }); }
    else if (sk.status === 'slow') { f.slow = Math.max(f.slow, 3); sh.play('status/slowed', f.pos, { width: 1.5, dur: 2.5, follow: this.followU(f, 0.85) }); }
    else if (sk.status === 'stun') { f.stun = Math.max(f.stun, 0.9); sh.play('status/stunned', f.pos, { width: 1.4, dur: 1.4, follow: this.followU(f, 0.95) }); }
  }

  /** Cast one of a beast's level-gated skills with layered flipbook + particle VFX. */
  cast(a: Unit, sk: BeastSkill, lvl: number, target: Unit | null, foes: Unit[], allies: Unit[]): void {
    const c = sk.fx.tint ?? ELEMENT_COLOR[a.element];
    const fx = this.h.fx, sh = this.h.sheets, F = sk.fx, sc = (F.scale ?? 1) * (sk.unlock >= 25 ? 1.3 : sk.unlock >= 16 ? 1.12 : 1);
    const pw = skillPower(sk, lvl);
    const center = this.at(a, 0.4);
    const ally = a.side === 'ally';
    const wind = (F.cast ? 0.38 : 0.18) + (ally ? 0 : 0.45);
    const tint = F.tint;
    this.h.sfx('cast');
    // Beat 1 — anticipation: energy gathers on the caster.
    fx.emit(center, 22, { color: c, color2: '#ffffff', speed: -2.2, up: 0.6, life: wind + 0.1, size: 0.3, shape: 1, intensity: 1.2, drag: 1 });
    if (F.cast && sk.kind !== 'beam') sh.play(F.cast, a.pos, { width: Math.max(2.4, a.height * 1.8) * Math.min(sc, 1.4), dur: wind + 0.6, follow: this.followU(a, 0), tint, front: 0.5 });
    if (F.self) sh.play(F.self, a.pos, { width: Math.max(2.2, a.height * 1.7), dur: 1.6, follow: this.followU(a, 0), tint, front: 0.45 });
    const inR = (p: THREE.Vector3, r: number) => foes.filter((f) => f.alive && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r + f.radius);
    const hitFx = (f: Unit, d = 0) => { if (F.hit) sh.play(F.hit, this.ground(f.pos), { width: Math.max(2, f.height * 1.5) * sc * 0.8, delay: d, tint, front: 0.6 }); };
    const pick = () => (target && target.alive ? target : foes.find((f) => f.alive) ?? null);
    const flipTo = (p: THREE.Vector3) => { const e = this.h.camera.matrixWorld.elements; return (p.x - a.pos.x) * e[0] + (p.z - a.pos.z) * e[2] < 0; };
    switch (sk.kind) {
      case 'nova': {
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 2.3, tint, front: 0.2 });
          this.ring(a.pos, sk.radius, c, 0.5);
          fx.emit(center, 46, { color: c, color2: '#fff', speed: sk.radius * 2, up: 0.5, life: 0.6, size: 0.4, shape: 0, ring: 1, intensity: 1.3, drag: 2 });
          let i = 0;
          for (const f of inR(a.pos, sk.radius)) { const d = 0.08 + Math.min(0.4, f.pos.distanceTo(a.pos) * 0.05); hitFx(f, d); this.later(d, () => { this.damage(a, f, pw, c); this.applyStatus(sk, f); }); i++; }
          this.h.shake(0.25 + sc * 0.1); this.h.sfx('boom');
        });
        break;
      }
      case 'bolt': {
        const t = pick(); if (!t) break;
        const n = sk.hits ?? 3;
        for (let i = 0; i < n; i++) this.later(wind * 0.6 + i * 0.11, () => {
          if (!t.alive) return;
          const off = new THREE.Vector3((i - (n - 1) / 2) * 0.5, 0.3 + (i % 2) * 0.3, 0);
          this.shoot(a, t, pw / Math.max(1.6, n * 0.75), c, 15, true, (u) => { hitFx(u); this.applyStatus(sk, u); }, this.at(a, 0.8).add(off));
        });
        break;
      }
      case 'strike': {
        const t = pick(); if (!t) break;
        const p = t.pos.clone();
        if (!ally) this.telegraph(p, sk.radius, wind, '#ff3a2a');
        this.later(wind, () => {
          const q = t.alive ? t.pos : p;
          if (F.area) sh.play(F.area, this.ground(q), { width: sk.radius * 2.4 * Math.min(sc, 1.3), tint, front: 0.4 });
          const n = sk.hits ?? 1;
          const land = F.area && sh.meta(F.area) && sh.meta(F.area)!.frames > 120 ? 0.75 : 0.22;
          for (let i = 0; i < n; i++) this.later(land + i * 0.13, () => {
            if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.6 * sc, tint, flip: i % 2 === 1, front: 0.7 });
            for (const f of inR(q, sk.radius)) { this.damage(a, f, pw / n, c); if (i === n - 1) this.applyStatus(sk, f); }
            if (i === n - 1) { this.ring(q, sk.radius, c, 0.45); this.h.shake(0.3 + sc * 0.12); this.h.sfx('boom'); fx.emit(this.ground(q).setY(q.y + 1), 34, { color: c, color2: '#fff', speed: 6, up: 3, life: 0.6, size: 0.35, gravity: 8, shape: 1, intensity: 1.3 }); }
          });
        });
        break;
      }
      case 'beam': {
        const t = pick(); if (!t) break;
        const tp = t.pos.clone();
        const len = Math.min(11, Math.hypot(tp.x - a.pos.x, tp.z - a.pos.z) + 2.5);
        const dir = new THREE.Vector3(tp.x - a.pos.x, 0, tp.z - a.pos.z).normalize();
        this.later(wind * 0.7, () => {
          const flip = flipTo(tp);
          const id = F.cast ?? 'arcane/arcane-beam';
          sh.play(id, this.at(a, 0.45), { width: len * 1.15, flip, tint, dur: 0.9, front: 0.5 });
          const hit = new Set<Unit>();
          const n = sk.hits ?? 1;
          for (let k = 0; k < n; k++) this.later(0.12 + k * 0.2, () => {
            for (const f of foes) {
              if (!f.alive || (n === 1 && hit.has(f))) continue;
              const vx = f.pos.x - a.pos.x, vz = f.pos.z - a.pos.z, along = vx * dir.x + vz * dir.z;
              if (along < 0 || along > len) continue;
              if (Math.abs(vx * dir.z - vz * dir.x) < sk.radius + f.radius) { hit.add(f); hitFx(f); this.damage(a, f, pw / n, c); this.applyStatus(sk, f); }
            }
          });
          this.h.shake(0.2); this.h.sfx('shoot');
        });
        break;
      }
      case 'vortex': {
        const t = pick(); if (!t) break;
        const p = t.pos.clone();
        if (!ally) this.telegraph(p, sk.radius, wind, '#ff3a2a');
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(p), { width: sk.radius * 2.3, dur: 2.4, tint, front: 0.15 });
          if (F.hit) sh.play(F.hit, this.ground(p).setY(p.y + 1), { width: sk.radius * 1.6, delay: 1.6, tint, front: 0.5 });
          for (let k = 0; k < 12; k++) this.later(k * 0.12, () => {
            for (const f of inR(p, sk.radius * 1.3)) { const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz); if (d > 0.4) { f.pos.x += (dx / d) * 0.16; f.pos.z += (dz / d) * 0.16; } f.slow = Math.max(f.slow, 0.5); }
            fx.emit(this.ground(p).setY(p.y + 0.4), 5, { color: c, color2: '#fff', speed: -sk.radius * 1.2, up: 0.4, life: 0.6, size: 0.3, shape: 0, ring: 1, intensity: 1.1 });
            if (k % 3 === 2) for (const f of inR(p, sk.radius)) this.damage(a, f, pw / 5, c);
          });
          this.later(1.7, () => { for (const f of inR(p, sk.radius)) { this.damage(a, f, pw / 3, c); this.applyStatus(sk, f); } this.h.shake(0.3); this.h.sfx('boom'); });
        });
        break;
      }
      case 'quake': {
        const t = pick(); if (!t) break;
        const dir = new THREE.Vector3(t.pos.x - a.pos.x, 0, t.pos.z - a.pos.z).normalize();
        const hit = new Set<Unit>();
        const steps = Math.max(3, Math.round(sk.radius / 1.8));
        for (let i = 1; i <= steps; i++) this.later(wind + i * 0.13, () => {
          const q = a.pos.clone().addScaledVector(dir, i * 1.9);
          if (F.area && (i === 1 || i === Math.ceil(steps / 2))) sh.play(F.area, this.ground(q), { width: sk.radius * 1.5, flip: flipTo(t.pos), tint, front: 0.3 });
          if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.4 * sc * (0.8 + i * 0.08), tint, front: 0.4, flip: i % 2 === 0 });
          fx.emit(this.ground(q).setY(q.y + 0.3), 12, { color: '#c8a070', color2: c, speed: 3, up: 4, life: 0.6, size: 0.3, gravity: 12, shape: 1, intensity: 0.9 });
          for (const f of inR(q, 1.9)) if (!hit.has(f)) { hit.add(f); this.damage(a, f, pw, c); this.applyStatus(sk, f); }
          this.h.shake(0.22);
        });
        this.later(wind, () => this.h.sfx('boom'));
        break;
      }
      case 'buff': {
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.4, tint, front: 0.2 });
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            u.buff = Math.max(u.buff, 8);
            if (F.status) sh.play(F.status, u.pos, { width: Math.max(1.6, u.height * 1.3), dur: 2.5, follow: this.followU(u, 0), front: 0.5 });
            fx.emit(this.at(u, 0.2), 16, { color: c, color2: '#fff6a8', speed: 0.6, up: 3, life: 1, size: 0.3, gravity: -1, shape: 1, intensity: 1.1 });
          }
          this.h.sfx('heal');
        });
        break;
      }
      case 'heal': {
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.6 * Math.min(sc, 1.2), tint, front: 0.2 });
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            this.heal(u, u.st.hp * pw); if (pw > 0.5) u.poison = 0;
            if (F.status) sh.play(F.status, u.pos, { width: Math.max(1.6, u.height * 1.3), follow: this.followU(u, 0), front: 0.5, delay: 0.1 });
            fx.emit(this.at(u, 0.2), 18, { color: '#7dffa0', color2: '#fff6a8', speed: 0.6, up: 3, life: 1.1, size: 0.3, gravity: -1, shape: 1, intensity: 1.1 });
          }
          if (sk.status) for (const f of inR(a.pos, sk.radius)) { this.damage(a, f, 1.6 + pw, c); this.applyStatus(sk, f); }
          this.h.sfx('heal');
        });
        break;
      }
      case 'shield': {
        this.later(wind * 0.6, () => {
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            u.shield = Math.max(u.shield, u.st.hp * pw * 0.6);
            if (pw >= 1) this.heal(u, u.st.hp * 0.25);
            if (F.status) sh.play(F.status, u.pos, { width: Math.max(1.8, u.height * 1.5), dur: 6, follow: this.followU(u, 0), front: 0.55, alpha: 0.85 });
            else this.bubble(u, c, 6);
          }
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.6, tint, front: 0.2 });
          this.ring(a.pos, sk.radius, c, 0.6); this.h.sfx('heal');
        });
        break;
      }
      case 'dash': {
        const t = pick(); if (!t) break;
        const from = a.pos.clone();
        const dir = new THREE.Vector3(t.pos.x - from.x, 0, t.pos.z - from.z).normalize();
        const len = Math.min(9, from.distanceTo(t.pos) + 2.5);
        const hit = new Set<Unit>();
        const w0 = wind * 0.6;
        for (let i = 0; i <= 8; i++) this.later(w0 + i * 0.028, () => {
          a.pos.copy(from).addScaledVector(dir, (len * i) / 8);
          fx.emit(this.at(a, 0.5), 7, { color: c, color2: '#fff', speed: 0.6, up: 0.4, life: 0.45, size: 0.45, shape: 0, intensity: 1.2 });
          for (const f of inR(a.pos, sk.radius * 0.6)) if (!hit.has(f)) { hit.add(f); hitFx(f); this.damage(a, f, pw, c); this.applyStatus(sk, f); }
        });
        this.later(w0, () => this.h.sfx('boom'));
        break;
      }
      case 'rain': {
        const t = pick();
        const p = (t ? t.pos : a.pos).clone();
        const delay = wind + (ally ? 0.15 : 0.45);
        this.telegraph(p, sk.radius, delay, ally ? c : '#ff3a2a');
        if (F.area) this.later(delay - 0.1, () => sh.play(F.area!, this.ground(p), { width: sk.radius * 2.3, tint, front: 0.2 }));
        const n = sk.hits ?? 8;
        for (let i = 0; i < n; i++) {
          const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * sk.radius * 1.5, 0, (Math.random() - 0.5) * sk.radius * 1.5));
          this.later(delay + 0.15 + i * 0.09, () => {
            if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.2 * sc, tint, front: 0.3, flip: i % 2 === 1 });
            else if (a.element === 'Lôi') { const top = q.clone(); top.y = this.h.groundY(q.x, q.z) + 9; this.lightning(top, this.ground(q), c); }
            fx.emit(this.ground(q).setY(q.y + 0.3), 10, { color: c, color2: '#fff', speed: 3, up: 3, life: 0.5, size: 0.35, gravity: 9, shape: 1, intensity: 1.2 });
            for (const f of inR(q, 1.6)) this.damage(a, f, pw / (n * 0.45), c);
            if (i % 3 === 0) this.h.shake(0.18);
          });
        }
        this.later(delay + 0.2 + n * 0.09, () => { for (const f of inR(p, sk.radius)) this.applyStatus(sk, f); this.h.sfx('boom'); });
        break;
      }
      case 'chain': {
        let cur: Unit | null = pick();
        let src = this.at(a, 0.7);
        const hit = new Set<Unit>();
        for (let i = 0; i < 5 && cur; i++) {
          const u: Unit = cur;
          hit.add(u);
          const dst = this.at(u, 0.5);
          const s0 = src.clone();
          this.later(wind * 0.6 + i * 0.09, () => { this.lightning(s0, dst, c); if (u.alive) { hitFx(u); this.damage(a, u, pw * (1 - i * 0.12), c); this.applyStatus(sk, u); } });
          src = dst;
          cur = foes.filter((f) => f.alive && !hit.has(f) && f.pos.distanceTo(u.pos) < sk.radius).sort((x, y) => x.pos.distanceTo(u.pos) - y.pos.distanceTo(u.pos))[0] ?? null;
        }
        this.later(wind * 0.6, () => this.h.sfx('zap'));
        break;
      }
    }
  }

  tickStatus(u: Unit, dt: number): void {
    if (!u.alive) return;
    if (u.poison > 0) {
      u.poison -= dt;
      const before = Math.floor((u.poison + dt) * 2), after = Math.floor(u.poison * 2);
      if (before !== after) this.damage(null, u, 0.25, '#c45cff', 'Độc');
    }
    if (u.passive === 'hoi') u.setHp(u.hp + u.st.hp * 0.01 * dt);
    u.slow = Math.max(0, u.slow - dt); u.stun = Math.max(0, u.stun - dt); u.buff = Math.max(0, u.buff - dt);
  }

  update(dt: number): void {
    for (let i = this.timed.length - 1; i >= 0; i--) { const t = this.timed[i]; t.t -= dt; if (t.t <= 0) { this.timed.splice(i, 1); t.fn(); } }
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      p.life -= dt;
      const tp = this.at(p.to, 0.5);
      if (p.homing && p.to.alive) { const want = tp.clone().sub(p.s.position).normalize().multiplyScalar(p.speed); p.vel.lerp(want, Math.min(1, dt * 8)); }
      p.s.position.addScaledVector(p.vel, dt);
      this.h.fx.emit(p.s.position, 2, { color: p.color, speed: 0.3, life: 0.35, size: 0.45, shape: 0, intensity: 1.1 });
      const d = p.s.position.distanceTo(tp);
      if ((p.to.alive && d < 0.5 + p.to.radius * 0.5) || p.life <= 0 || !p.to.alive) {
        if (p.to.alive && p.life > 0) { this.damage(p.from, p.to, p.pow, '#' + p.color.getHexString()); p.onHit?.(p.to); }
        this.h.fx.emit(p.s.position, 10, { color: p.color, color2: '#fff', speed: 3, up: 1, life: 0.3, size: 0.4, shape: 1, intensity: 1.3 });
        this.h.scene.remove(p.s); p.s.material.dispose();
        this.projs.splice(i, 1);
      }
    }
    for (let i = this.fxs.length - 1; i >= 0; i--) {
      const f = this.fxs[i];
      f.t += dt;
      const k = f.t / f.life;
      const mat = f.m.material as THREE.ShaderMaterial;
      if (f.kind === 'ring') { f.m.scale.setScalar(f.size * (0.2 + 0.8 * Math.sqrt(k))); mat.uniforms.uA.value = 1 - k; }
      else if (f.kind === 'tele') { mat.uniforms.uT.value = k; mat.uniforms.uA.value = 0.6 + 0.4 * Math.sin(f.t * 20); }
      else if (f.kind === 'bubble' && f.follow) {
        const u = f.follow; f.m.position.copy(this.at(u, 0.45)); f.m.scale.setScalar(f.size);
        mat.uniforms.uT.value = f.t; mat.uniforms.uA.value = Math.min(1, (f.life - f.t) * 2);
        if (u.shield <= 0 || !u.alive) f.t = Math.max(f.t, f.life - 0.2);
      } else { mat.uniforms.uA.value = 1 - k; if (f.kind === 'slash') f.m.scale.setScalar(1 + k * 0.6); }
      if (f.t >= f.life) {
        this.h.scene.remove(f.m); mat.dispose();
        if (f.m.geometry !== RING_GEO && f.m.geometry !== DISC_GEO && f.m.geometry !== BUBBLE_GEO) f.m.geometry.dispose();
        this.fxs.splice(i, 1);
      }
    }
  }
  clear(): void {
    for (const p of this.projs) { this.h.scene.remove(p.s); p.s.material.dispose(); }
    for (const f of this.fxs) { this.h.scene.remove(f.m); (f.m.material as THREE.Material).dispose(); }
    this.projs.length = 0; this.fxs.length = 0; this.timed.length = 0; this.h.sheets.clear();
  }
}
