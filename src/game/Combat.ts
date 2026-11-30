import * as THREE from 'three';
import type { Particles } from '../render/particles';
import { glowTexture } from '../render/sprites';
import { elementMult, ELEMENT_COLOR, type Element, type Stats } from '../data/species';
import { skillPower, type BeastSkill } from '../data/skills';
import type { SheetFx } from '../render/vfxsheet';
import { ENEMY_PAL, type Pal, type Shape, type SkillVfx, type Follow } from '../vfx/SkillVfx';
import type { SkillFx } from '../data/skills';
import type { Side } from './Actor';

export interface Unit {
  pos: THREE.Vector3; side: Side; readonly radius: number; readonly alive: boolean; hp: number; st: Stats; readonly element: Element;
  shield: number; poison: number; slow: number; stun: number; buff: number; dead: boolean; readonly height: number; readonly passive: string;
  setHp(v: number): void; flash(): void; lunge?(dx: number): void;
}
export interface CombatHost {
  scene: THREE.Scene; fx: Particles; camera: THREE.Camera; sheets: SheetFx; vfx: SkillVfx;
  hitstop(s: number): void;
  groundY(x: number, z: number): number;
  onHit(t: Unit, dmg: number, crit: boolean, color: string, heal?: boolean): void;
  onKill(t: Unit, by: Unit | null): void;
  shake(n: number): void;
  sfx(kind: 'hit' | 'crit' | 'cast' | 'boom' | 'zap' | 'heal' | 'shoot'): void;
}
interface Proj { done?: boolean; shape?: Shape; h?: number; s: THREE.Sprite; from: Unit; to: Unit; pow: number; speed: number; color: THREE.Color; life: number; homing: boolean; vel: THREE.Vector3; onHit?: (t: Unit) => void }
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

/** Pick the solid debris family that fits a skill's element and art. */
export function shapeOf(el: Element, F: SkillFx): Shape {
  const ids = [F.cast, F.hit, F.area, F.self].join(' ');
  if (/sword|blade/.test(ids)) return 'sword';
  if (/ice|frost|crystal/.test(ids)) return 'shard';
  if (/feather|leaf|vine|bloom|thorn|root/.test(ids) || el === 'Mộc' || el === 'Phong') return 'leaf';
  if (el === 'Thổ' || el === 'Hỏa' || /rock|earth|quake|slam|dirt|meteor/.test(ids)) return 'rock';
  if (el === 'Độc' || el === 'Thủy' || /acid|poison|water|bubble/.test(ids)) return 'drop';
  return 'shard';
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
    this.h.vfx.slash(p, Math.atan2(p.z - a.pos.z, p.x - a.pos.x) + (Math.random() - 0.5) * 1.2, 0.95, this.h.vfx.pal(a.element, color));
    this.h.sheets.play('impacts/hit-spark', p, { width: 1.6, flip: Math.random() < 0.5, front: 0.6 });
    this.damage(a, t, power, c);
  }
  shoot(a: Unit, t: Unit, pow: number, color: string, speed: number, homing: boolean, onHit?: (t: Unit) => void, from?: THREE.Vector3, P?: Pal, shape?: Shape): void {
    const col = new THREE.Color(color);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: col.clone().multiplyScalar(1.7), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(shape === 'sword' ? 0.45 : 0.9);
    s.position.copy(from ?? this.at(a, 0.6));
    this.h.scene.add(s);
    const dir = this.at(t, 0.5).sub(s.position).normalize();
    const pr: Proj = { s, from: a, to: t, pow, speed, color: col, life: 3, homing, vel: dir.multiplyScalar(speed), onHit };
    if (P) {
      const V = this.h.vfx;
      V.flash(s.position, P, 1.1, 0.12);
      V.trail((o) => o.copy(s.position), P, 3.2, shape === 'sword' ? 0.24 : 0.42, () => !!pr.done);
      if (shape === 'sword') { pr.shape = shape; pr.h = V.carry('sword', 0.9, P); }
    }
    this.projs.push(pr);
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

  private followV(u: Unit): Follow { return (o) => { o.set(u.pos.x, 0, u.pos.z); }; }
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

  /** Cast a level-gated skill: authored 3D VFX (5-beat: anticipation → telegraph → hold/climax → payload → aftermath)
   *  layered with the pixelfx flipbooks and pixel particles. Each kind has its own silhouette. */
  cast(a: Unit, sk: BeastSkill, lvl: number, target: Unit | null, foes: Unit[], allies: Unit[]): void {
    const c = sk.fx.tint ?? ELEMENT_COLOR[a.element];
    const fx = this.h.fx, sh = this.h.sheets, V = this.h.vfx, F = sk.fx, sc = (F.scale ?? 1) * (sk.unlock >= 25 ? 1.3 : sk.unlock >= 16 ? 1.12 : 1);
    const ult = sk.unlock >= 25 || (a.passive === 'hero' && sk.unlock >= 16);
    const P = V.pal(a.element, F.tint), TP = a.side === 'ally' ? P : ENEMY_PAL;
    const shape = shapeOf(a.element, F), hot = a.element === 'Hỏa' ? 0.85 : undefined;
    const pw = skillPower(sk, lvl);
    const center = this.at(a, 0.4);
    const ally = a.side === 'ally';
    const wind = (F.cast ? 0.38 : 0.18) + (ally ? 0 : 0.45);
    const tint = F.tint;
    const gp = (p: THREE.Vector3, y = 0) => this.ground(p).setY(this.h.groundY(p.x, p.z) + y);
    const yaw = (d: THREE.Vector3) => -Math.atan2(d.z, d.x);
    this.h.sfx('cast');
    // Beat 1 — anticipation: caster sigil draws in, motes spiral into the core, flare on release.
    V.sigil(a.pos, Math.max(1.1, a.height * 0.8) * Math.min(sc, 1.4), P, wind + 0.5, { spin: 2.4, reveal: wind * 0.8 + 0.06, follow: this.followV(a) });
    V.shards(shape === 'rock' ? 'shard' : shape, ult ? 12 : 7, this.at(a, 0.9), P, { mode: 'suck', tg: center, r: 2.1, life: wind + 0.08, size: 0.32, hot: 0.5 });
    this.later(wind, () => V.flash(this.at(a, 0.6), P, ult ? 2.2 : 1.4, 0.14));
    fx.emit(center, 14, { color: c, color2: '#ffffff', speed: -2.2, up: 0.6, life: wind + 0.1, size: 0.3, shape: 1, intensity: 1.2, drag: 1 });
    if (F.cast && sk.kind !== 'beam') sh.play(F.cast, a.pos, { width: Math.max(2.4, a.height * 1.8) * Math.min(sc, 1.4), dur: wind + 0.6, follow: this.followU(a, 0), tint, front: 0.5 });
    if (F.self) sh.play(F.self, a.pos, { width: Math.max(2.2, a.height * 1.7), dur: 1.6, follow: this.followU(a, 0), tint, front: 0.45 });
    const inR = (p: THREE.Vector3, r: number) => foes.filter((f) => f.alive && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r + f.radius);
    const hitFx = (f: Unit, d = 0) => { if (F.hit) sh.play(F.hit, this.ground(f.pos), { width: Math.max(2, f.height * 1.5) * sc * 0.8, delay: d, tint, front: 0.6 }); };
    const pick = () => (target && target.alive ? target : foes.find((f) => f.alive) ?? null);
    const flipTo = (p: THREE.Vector3) => { const e = this.h.camera.matrixWorld.elements; return (p.x - a.pos.x) * e[0] + (p.z - a.pos.z) * e[2] < 0; };
    const climax = (p: THREE.Vector3, k: number) => { V.impact(p, k, P); if (k >= 0.85) this.h.hitstop(0.09); };
    switch (sk.kind) {
      case 'nova': {
        // Crown wall bursting outward + eroding shock ring + debris spray.
        this.later(wind + 0.06, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 2.3, tint, front: 0.2 });
          V.wall(a.pos, sk.radius, 1.1 + sk.radius * 0.22, P, 0.75);
          V.shock(a.pos, sk.radius * 1.15, P, 0.6);
          if (ult) V.sigil(a.pos, sk.radius, P, 1.3, { spin: -0.8, reveal: 0.12 });
          V.shards(shape, ult ? 22 : 12, this.at(a, 0.3), P, { mode: 'burst', speed: sk.radius * 1.7, up: 4, life: 0.9, size: 0.5 * sc, hot, spread: 0.6 });
          climax(this.at(a, 0.5), ult ? 1 : 0.5);
          fx.emit(center, 30, { color: c, color2: '#fff', speed: sk.radius * 2, up: 0.5, life: 0.6, size: 0.4, shape: 0, ring: 1, intensity: 1.2, drag: 2 });
          for (const f of inR(a.pos, sk.radius)) { const d = 0.08 + Math.min(0.4, f.pos.distanceTo(a.pos) * 0.05); hitFx(f, d); this.later(d, () => { this.damage(a, f, pw, c); this.applyStatus(sk, f); }); }
          this.h.shake(0.25 + sc * 0.1); this.h.sfx('boom');
        });
        break;
      }
      case 'bolt': {
        // Comets with ribbon tails (flying swords for blade skills).
        const t = pick(); if (!t) break;
        const n = sk.hits ?? 3;
        for (let i = 0; i < n; i++) this.later(wind * 0.6 + i * 0.11, () => {
          if (!t.alive) return;
          const off = new THREE.Vector3((i - (n - 1) / 2) * 0.5, 0.3 + (i % 2) * 0.3, 0);
          this.shoot(a, t, pw / Math.max(1.6, n * 0.75), c, shape === 'sword' ? 18 : 15, true, (u) => {
            hitFx(u); this.applyStatus(sk, u);
            const q = this.at(u, 0.5);
            V.flash(q, P, 1.3, 0.12); V.shock(u.pos, 1.1, P, 0.35);
            V.shards(shape, 4, q, P, { mode: 'burst', speed: 3, up: 3, life: 0.5, size: 0.35, hot });
          }, this.at(a, 0.8).add(off), P, shape === 'sword' ? 'sword' : undefined);
        });
        break;
      }
      case 'strike': {
        // Sky pillar drops onto a Bát Quái telegraph; radial fault cracks + debris on landing.
        const t = pick(); if (!t) break;
        const p = t.pos.clone();
        V.sigil(p, sk.radius * 1.05, TP, wind + 0.9, { reveal: wind * 0.9 + 0.05, spin: 1.2 });
        this.later(wind, () => {
          const q = t.alive ? t.pos.clone() : p;
          if (F.area) sh.play(F.area, this.ground(q), { width: sk.radius * 2.4 * Math.min(sc, 1.3), tint, front: 0.4 });
          const n = sk.hits ?? 1;
          const land = F.area && sh.meta(F.area) && sh.meta(F.area)!.frames > 120 ? 0.75 : 0.22;
          this.later(Math.max(0, land - 0.16), () => V.pillar(q, Math.max(0.32, sk.radius * 0.22) * Math.min(sc, 1.3), 12, P, 0.7, true));
          for (let i = 0; i < n; i++) this.later(land + i * 0.13, () => {
            if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.6 * sc, tint, flip: i % 2 === 1, front: 0.7 });
            V.flash(gp(q, 1), P, 1.3 + i * 0.2, 0.1);
            for (const f of inR(q, sk.radius)) { this.damage(a, f, pw / n, c); if (i === n - 1) this.applyStatus(sk, f); }
            if (i === n - 1) {
              V.shock(q, sk.radius * 1.35, P, 0.6);
              const y0 = V.rand() * 6.28;
              for (let k = 0; k < 3; k++) V.crack(q, y0 + (k * Math.PI * 2) / 3 + (V.rand() - 0.5) * 0.6, sk.radius * 1.15, 0.9, P, 1.4);
              V.shards(shape === 'leaf' ? 'leaf' : 'rock', ult ? 18 : 12, gp(q, 0.2), P, { mode: 'burst', speed: 5, up: 6, life: 0.95, size: 0.45 * sc, hot });
              climax(gp(q, 1), ult ? 1 : 0.6);
              this.h.shake(0.3 + sc * 0.12); this.h.sfx('boom');
              fx.emit(gp(q, 1), 24, { color: c, color2: '#fff', speed: 6, up: 3, life: 0.6, size: 0.35, gravity: 8, shape: 1, intensity: 1.2 });
            }
          });
        });
        break;
      }
      case 'beam': {
        // Tapered beam core + helix wrap, muzzle flare, scorched lane.
        const t = pick(); if (!t) break;
        const tp = t.pos.clone();
        const len = Math.min(11, Math.hypot(tp.x - a.pos.x, tp.z - a.pos.z) + 2.5);
        const dir = new THREE.Vector3(tp.x - a.pos.x, 0, tp.z - a.pos.z).normalize();
        this.later(wind * 0.7, () => {
          const from = this.at(a, 0.45), to = from.clone().addScaledVector(dir, len);
          V.beam(from, to, Math.max(0.26, sk.radius * 0.36) * Math.min(sc, 1.3), P, 0.85);
          V.flash(from, P, 1.8, 0.2);
          V.crack(this.ground(a.pos), yaw(dir), len, 1.1, P, 1.3);
          const hit = new Set<Unit>();
          const n = sk.hits ?? 1;
          for (let k = 0; k < n; k++) this.later(0.12 + k * 0.2, () => {
            for (const f of foes) {
              if (!f.alive || (n === 1 && hit.has(f))) continue;
              const vx = f.pos.x - a.pos.x, vz = f.pos.z - a.pos.z, along = vx * dir.x + vz * dir.z;
              if (along < 0 || along > len) continue;
              if (Math.abs(vx * dir.z - vz * dir.x) < sk.radius + f.radius) { hit.add(f); hitFx(f); V.flash(this.at(f, 0.5), P, 1.2, 0.1); this.damage(a, f, pw / n, c); this.applyStatus(sk, f); }
            }
          });
          climax(to, ult ? 0.9 : 0.35);
          this.h.shake(0.2); this.h.sfx('shoot');
        });
        break;
      }
      case 'vortex': {
        // Singularity: black core + accretion arms, debris spirals in, implosion dip, then burst.
        const t = pick(); if (!t) break;
        const p = t.pos.clone();
        V.sigil(p, sk.radius * 1.05, TP, wind + 0.3, { reveal: wind * 0.9 + 0.05, spin: -1.5 });
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(p), { width: sk.radius * 2.3, dur: 2.4, tint, front: 0.15, alpha: 0.75 });
          if (F.hit) sh.play(F.hit, gp(p, 1), { width: sk.radius * 1.6, delay: 1.6, tint, front: 0.5 });
          V.disc(p, sk.radius * 1.1, P, 1.85);
          for (let k = 0; k < 12; k++) this.later(k * 0.12, () => {
            V.shards(shape, 2, gp(p, 0.8), P, { mode: 'suck', tg: gp(p, 0.4), r: sk.radius * 1.3, life: 0.75, size: 0.42, hot });
            for (const f of inR(p, sk.radius * 1.3)) { const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz); if (d > 0.4) { f.pos.x += (dx / d) * 0.16; f.pos.z += (dz / d) * 0.16; } f.slow = Math.max(f.slow, 0.5); }
            if (k % 3 === 2) for (const f of inR(p, sk.radius)) this.damage(a, f, pw / 5, c);
          });
          this.later(1.72, () => {
            V.shock(p, sk.radius * 1.45, P, 0.6);
            V.shards(shape, ult ? 20 : 12, gp(p, 0.4), P, { mode: 'burst', speed: sk.radius * 1.8, up: 5, life: 0.8, size: 0.45, hot });
            climax(gp(p, 1), ult ? 1 : 0.65);
            for (const f of inR(p, sk.radius)) { this.damage(a, f, pw / 3, c); this.applyStatus(sk, f); }
            this.h.shake(0.3); this.h.sfx('boom');
          });
        });
        break;
      }
      case 'quake': {
        // Zig-zag fault line racing forward, basalt/crystal slabs erupting along it.
        const t = pick(); if (!t) break;
        const dir = new THREE.Vector3(t.pos.x - a.pos.x, 0, t.pos.z - a.pos.z).normalize();
        const hit = new Set<Unit>();
        const steps = Math.max(3, Math.round(sk.radius / 1.8));
        const slab: Shape = shape === 'shard' || shape === 'leaf' ? shape : 'rock';
        let prev = a.pos.clone();
        for (let i = 1; i <= steps; i++) {
          const q = a.pos.clone().addScaledVector(dir, i * 1.9).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((i % 2 ? 1 : -1) * 0.45));
          const s0 = prev.clone(); prev = q;
          this.later(wind + i * 0.13, () => {
            const seg = new THREE.Vector3().subVectors(q, s0);
            V.crack(s0, yaw(seg), seg.length() + 0.25, 1.0, P, 1.6);
            V.shards(slab, 3, this.ground(q), P, { mode: 'rise', size: (0.85 + i * 0.06) * Math.min(sc, 1.3), life: 1.1, spread: 1.1, hot: hot ?? 0.15 });
            if (F.area && (i === 1 || i === Math.ceil(steps / 2))) sh.play(F.area, this.ground(q), { width: sk.radius * 1.5, flip: flipTo(t.pos), tint, front: 0.3 });
            if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.4 * sc * (0.8 + i * 0.08), tint, front: 0.4, flip: i % 2 === 0 });
            fx.emit(gp(q, 0.3), 10, { color: '#c8a070', color2: c, speed: 3, up: 4, life: 0.6, size: 0.3, gravity: 12, shape: 1, intensity: 0.9 });
            for (const f of inR(q, 1.9)) if (!hit.has(f)) { hit.add(f); this.damage(a, f, pw, c); this.applyStatus(sk, f); }
            if (i === steps) climax(gp(q, 0.8), ult ? 0.9 : 0.5);
            this.h.shake(0.22);
          });
        }
        this.later(wind, () => this.h.sfx('boom'));
        break;
      }
      case 'buff': {
        // Aura pillars rising around each ally.
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.4, tint, front: 0.2 });
          V.sigil(a.pos, Math.min(sk.radius, 5) * 0.7, P, 1.3, { spin: 1, reveal: 0.2 });
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            u.buff = Math.max(u.buff, 8);
            V.aura(this.followV(u), Math.max(0.55, u.height * 0.42), u.height * 1.7, P, 1.3);
            V.shards(shape === 'rock' ? 'shard' : shape, 6, this.at(u, 0.1), P, { mode: 'burst', speed: 0.8, up: 4, gravity: -2, life: 1.1, size: 0.28, hot: 0.6 });
            if (F.status) sh.play(F.status, u.pos, { width: Math.max(1.6, u.height * 1.3), dur: 2.5, follow: this.followU(u, 0), front: 0.5 });
          }
          this.h.sfx('heal');
        });
        break;
      }
      case 'heal': {
        // Lotus sigil + twin helix ribbons spiralling up each ally.
        this.later(wind, () => {
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.6 * Math.min(sc, 1.2), tint, front: 0.2 });
          V.sigil(a.pos, Math.min(sk.radius, 6) * 0.75, P, 1.5, { spin: 0.6, reveal: 0.25 });
          if (ult) V.pillar(a.pos, 1.2, 12, P, 1.0, true);
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            this.heal(u, u.st.hp * pw); if (pw > 0.5) u.poison = 0;
            for (let j = 0; j < 2; j++) {
              const ph = j * Math.PI, r0 = Math.max(0.6, u.height * 0.45), h = u.height;
              V.trail((o, tt) => { const ang = ph + tt * 9; const r = r0 * (1 - tt * 0.35); o.set(u.pos.x + Math.cos(ang) * r, this.h.groundY(u.pos.x, u.pos.z) + tt * h * 1.5, u.pos.z + Math.sin(ang) * r); }, P, 1.1, 0.3);
            }
            V.shards(shape === 'rock' ? 'leaf' : shape, 5, this.at(u, 0.1), P, { mode: 'burst', speed: 0.7, up: 3.5, gravity: -1.5, life: 1.2, size: 0.26, hot: 0.4 });
            if (F.status) sh.play(F.status, u.pos, { width: Math.max(1.6, u.height * 1.3), follow: this.followU(u, 0), front: 0.5, delay: 0.1 });
          }
          if (sk.status) for (const f of inR(a.pos, sk.radius)) { this.damage(a, f, 1.6 + pw, c); this.applyStatus(sk, f); }
          this.h.sfx('heal');
        });
        break;
      }
      case 'shield': {
        // Talisman domes with a glowing base seam, held until the shield breaks.
        this.later(wind * 0.6, () => {
          for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
            u.shield = Math.max(u.shield, u.st.hp * pw * 0.6);
            if (pw >= 1) this.heal(u, u.st.hp * 0.25);
            V.dome(this.followV(u), Math.max(0.95, u.height * 0.72), P, 6, () => u.shield <= 0 || !u.alive);
            V.flash(this.at(u, 0.5), P, 1.4, 0.14);
          }
          if (F.area) sh.play(F.area, this.ground(a.pos), { width: sk.radius * 1.6, tint, front: 0.2 });
          V.shock(a.pos, sk.radius * 0.9, P, 0.55); this.h.sfx('heal');
        });
        break;
      }
      case 'dash': {
        // Linear rail: scorched lane, afterimage ribbon, crescent cuts on every target passed.
        const t = pick(); if (!t) break;
        const from = a.pos.clone();
        const dir = new THREE.Vector3(t.pos.x - from.x, 0, t.pos.z - from.z).normalize();
        const len = Math.min(9, from.distanceTo(t.pos) + 2.5);
        const hit = new Set<Unit>();
        const w0 = wind * 0.6;
        this.later(w0, () => {
          V.crack(this.ground(from), yaw(dir), len, 0.8, P, 1.0);
          V.trail((o) => o.set(a.pos.x, this.h.groundY(a.pos.x, a.pos.z) + a.height * 0.5, a.pos.z), P, 0.75, Math.max(0.5, a.height * 0.45));
          V.flash(this.at(a, 0.5), P, 1.5, 0.12);
          this.h.sfx('boom');
        });
        for (let i = 0; i <= 8; i++) this.later(w0 + i * 0.028, () => {
          a.pos.copy(from).addScaledVector(dir, (len * i) / 8);
          fx.emit(this.at(a, 0.5), 5, { color: c, color2: '#fff', speed: 0.6, up: 0.4, life: 0.45, size: 0.45, shape: 0, intensity: 1.1 });
          for (const f of inR(a.pos, sk.radius * 0.6)) if (!hit.has(f)) {
            hit.add(f); hitFx(f);
            V.slash(this.at(f, 0.5), Math.atan2(dir.z, dir.x) + (V.rand() - 0.5) * 0.8, 1.2 * Math.min(sc, 1.3), P, 0.24);
            this.damage(a, f, pw, c); this.applyStatus(sk, f);
          }
          if (i === 8) { V.flash(this.at(a, 0.5), P, 1.2, 0.1); if (ult) climax(this.at(a, 0.5), 0.7); }
        });
        break;
      }
      case 'rain': {
        // Bát Quái field, then swords / meteors / icicles / leaves / bolts fall from the sky and embed.
        const t = pick();
        const p = (t ? t.pos : a.pos).clone();
        const delay = wind + (ally ? 0.15 : 0.45);
        const n = sk.hits ?? 8;
        V.sigil(p, sk.radius * 1.05, TP, delay + n * 0.09 + 0.7, { reveal: delay * 0.8 + 0.05, spin: 0.5 });
        if (F.area) this.later(delay - 0.1, () => sh.play(F.area!, this.ground(p), { width: sk.radius * 2.3, tint, front: 0.2, alpha: 0.8 }));
        const fall = 0.26;
        for (let i = 0; i < n; i++) {
          const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * sk.radius * 1.5, 0, (Math.random() - 0.5) * sk.radius * 1.5));
          const land = delay + 0.15 + i * 0.09;
          if (a.element !== 'Lôi') this.later(Math.max(0, land - fall), () => V.shards(shape, 1, q, P, { mode: 'drop', tg: this.ground(q), fall, life: fall + 0.9, size: (shape === 'sword' ? 1.8 : 1.15) * Math.min(sc, 1.3), hot, height: 11 }));
          this.later(land, () => {
            if (F.hit) sh.play(F.hit, this.ground(q), { width: 2.2 * sc, tint, front: 0.3, flip: i % 2 === 1 });
            if (a.element === 'Lôi') { const top = q.clone(); top.y = this.h.groundY(q.x, q.z) + 10; V.bolt(top, this.ground(q), P, 0.3, 0.34, 1.6); }
            V.shock(q, 1.2, P, 0.35); V.flash(gp(q, 0.4), P, 1.0, 0.08);
            fx.emit(gp(q, 0.3), 8, { color: c, color2: '#fff', speed: 3, up: 3, life: 0.5, size: 0.35, gravity: 9, shape: 1, intensity: 1.1 });
            for (const f of inR(q, 1.6)) this.damage(a, f, pw / (n * 0.45), c);
            if (i % 3 === 0) this.h.shake(0.18);
          });
        }
        this.later(delay + 0.2 + n * 0.09, () => { V.shock(p, sk.radius * 1.2, P, 0.7); climax(gp(p, 1), ult ? 1 : 0.5); for (const f of inR(p, sk.radius)) this.applyStatus(sk, f); this.h.sfx('boom'); });
        break;
      }
      case 'chain': {
        // Stepped fractal lightning hopping node to node, with a thin flicker fork.
        let cur: Unit | null = pick();
        let src = this.at(a, 0.7);
        const hit = new Set<Unit>();
        for (let i = 0; i < 5 && cur; i++) {
          const u: Unit = cur;
          hit.add(u);
          const dst = this.at(u, 0.5);
          const s0 = src.clone();
          this.later(wind * 0.6 + i * 0.09, () => {
            V.bolt(s0, dst, P, 0.34, 0.28, 1); V.bolt(s0, dst, P, 0.22, 0.12, 2);
            V.flash(dst, P, 1.3, 0.1); V.shock(u.pos, 0.9, P, 0.3);
            fx.emit(dst, 10, { color: c, color2: '#fff', speed: 5, up: 1, life: 0.35, size: 0.4, shape: 1, intensity: 1.3 });
            if (u.alive) { hitFx(u); this.damage(a, u, pw * (1 - i * 0.12), c); this.applyStatus(sk, u); }
          });
          src = dst;
          cur = foes.filter((f) => f.alive && !hit.has(f) && f.pos.distanceTo(u.pos) < sk.radius).sort((x, y) => x.pos.distanceTo(u.pos) - y.pos.distanceTo(u.pos))[0] ?? null;
        }
        this.later(wind * 0.6, () => { this.h.sfx('zap'); if (ult) climax(this.at(a, 0.7), 0.6); });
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
      if (p.shape && p.h !== undefined) this.h.vfx.place(p.shape, p.h, p.s.position, p.vel);
      this.h.fx.emit(p.s.position, 2, { color: p.color, speed: 0.3, life: 0.35, size: 0.45, shape: 0, intensity: 1.1 });
      const d = p.s.position.distanceTo(tp);
      if ((p.to.alive && d < 0.5 + p.to.radius * 0.5) || p.life <= 0 || !p.to.alive) {
        if (p.to.alive && p.life > 0) { this.damage(p.from, p.to, p.pow, '#' + p.color.getHexString()); p.onHit?.(p.to); }
        this.h.fx.emit(p.s.position, 10, { color: p.color, color2: '#fff', speed: 3, up: 1, life: 0.3, size: 0.4, shape: 1, intensity: 1.3 });
        this.h.scene.remove(p.s); p.s.material.dispose();
        p.done = true; if (p.shape && p.h !== undefined) this.h.vfx.release(p.shape, p.h);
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
    for (const p of this.projs) { this.h.scene.remove(p.s); p.s.material.dispose(); p.done = true; }
    for (const f of this.fxs) { this.h.scene.remove(f.m); (f.m.material as THREE.Material).dispose(); }
    this.projs.length = 0; this.fxs.length = 0; this.timed.length = 0; this.h.sheets.clear(); this.h.vfx.clear();
  }
}
