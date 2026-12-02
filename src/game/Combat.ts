import * as THREE from 'three';
import type { Particles } from '../render/particles';
import { glowTexture } from '../render/sprites';
import { SkillFx, THEME } from '../render/skillfx';
import { elementMult, ELEMENT_COLOR, type Element, type Stats, type Skill } from '../data/species';
import type { Side } from './Actor';

export interface Unit {
  pos: THREE.Vector3; side: Side; readonly radius: number; readonly alive: boolean; hp: number; st: Stats; readonly element: Element;
  shield: number; poison: number; slow: number; stun: number; buff: number; dead: boolean; readonly height: number; readonly passive: string;
  setHp(v: number): void; flash(): void; lunge?(dx: number): void;
}
export interface CombatHost {
  scene: THREE.Scene; fx: Particles; camera: THREE.Camera;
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
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uA, uK, uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float a = 1.0;
        if (uK < 0.5) { a = smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y)) * 2.0; }
        else if (uK < 1.5) { a = 1.0; }
        else if (uK < 2.5) { float f = pow(1.0 - abs(dot(vN, vV)), 2.5); a = f * 1.4 + 0.08 + 0.1 * sin(vUv.y * 40.0 + uT * 6.0); }
        else { vec2 p = vUv * 2.0 - 1.0; float r = length(p); a = smoothstep(1.0, 0.94, r) * (smoothstep(0.86, 0.98, r) + 0.18 + 0.2 * step(r, uT)); }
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
  readonly sfx: SkillFx;
  constructor(private readonly h: CombatHost) { this.sfx = new SkillFx(h.scene, h.fx, h.camera, (x, z) => h.groundY(x, z)); }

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
    this.damage(a, t, power, c);
  }
  shoot(a: Unit, t: Unit, pow: number, color: string, speed: number, homing: boolean, onHit?: (t: Unit) => void, from?: THREE.Vector3): void {
    const col = new THREE.Color(color);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: col.clone().multiplyScalar(1.8), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(0.9);
    s.position.copy(from ?? this.at(a, 0.6));
    this.h.scene.add(s);
    const dir = this.at(t, 0.5).sub(s.position).normalize();
    this.projs.push({ s, from: a, to: t, pow, speed, color: col, life: 3, homing, vel: dir.multiplyScalar(speed), onHit });
  }
  private slash(p: THREE.Vector3, color: string, from: THREE.Vector3): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.9, 24, 1, 0, Math.PI * 0.9), fxMat(new THREE.Color(color).multiplyScalar(1.8), 1));
    m.position.copy(p);
    m.lookAt(this.h.camera.position);
    m.rotateZ(Math.atan2(p.z - from.z, p.x - from.x) + Math.random() * 0.6);
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life: 0.22, kind: 'slash', size: 1 });
  }
  ring(p: THREE.Vector3, r: number, color: string, life = 0.5): void {
    const m = new THREE.Mesh(RING_GEO, fxMat(new THREE.Color(color).multiplyScalar(1.6), 0));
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
    const m = new THREE.Mesh(BUBBLE_GEO, fxMat(new THREE.Color(color).multiplyScalar(1.6), 2));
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
    const m = new THREE.Mesh(g, fxMat(new THREE.Color(color).multiplyScalar(2.6), 1));
    this.h.scene.add(m);
    this.fxs.push({ m, t: 0, life: 0.28, kind: 'bolt', size: 1 });
    this.h.fx.emit(b, 14, { color, color2: '#fff', speed: 5, up: 1, life: 0.35, size: 0.4, shape: 1, intensity: 3 });
  }
  later(t: number, fn: () => void): void { this.timed.push({ t, fn }); }

  /** Cast species signature skill. foes/allies are candidate unit lists. */
  cast(a: Unit, sk: Skill, target: Unit | null, foes: Unit[], allies: Unit[]): void {
    const c = ELEMENT_COLOR[a.element];
    const fx = this.h.fx;
    const center = this.at(a, 0.4);
    const el = a.element, th = THEME[el], X = this.sfx;
    const track = (u: Unit, k = 0.5) => () => (u.alive ? this.at(u, k) : null);
    X.flare(track(a, 0.55), 1.4 + a.height * 0.3, th.c2, 0.3);
    this.h.sfx('cast');
    fx.emit(center, 30, { color: c, color2: '#ffffff', speed: 2.5, up: 3, life: 0.7, size: 0.4, shape: 1, intensity: 2.5 });
    const inR = (p: THREE.Vector3, r: number) => foes.filter((f) => f.alive && Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < r + f.radius);
    switch (sk.kind) {
      case 'nova': {
        this.ring(a.pos, sk.radius, c, 0.55); this.ring(a.pos, sk.radius * 0.6, '#ffffff', 0.35);
        X.sigil(a.pos, sk.radius, th.c, 1.4);
        if (th.spikes) X.spikes(a.pos, sk.radius, 12, th.c, 0.9, 0.05, el === 'Hỏa' ? 2.2 : 1.5);
        if (th.column) X.column(a.pos, 1.1, 5, th.c2, 0.6);
        X.flare(this.at(a, 0.3), Math.min(4, sk.radius), th.c, 0.4, 0.02);
        X.burst(center, el, 50, sk.radius * 0.6);
        this.later(0.35, () => X.burst(center, el, 24, 0.4));
        fx.emit(center, 60, { color: c, color2: '#fff', speed: sk.radius * 2.2, up: 0.6, life: 0.6, size: 0.5, shape: 0, ring: 1, intensity: 2.4, drag: 2 });
        for (const f of inR(a.pos, sk.radius)) { this.damage(a, f, sk.power, c); if (a.element === 'Độc') { f.slow = 3; f.poison = 4; } }
        this.h.shake(0.3); this.h.sfx('boom');
        break;
      }
      case 'bolt': {
        const t = target && target.alive ? target : foes.find((f) => f.alive) ?? null;
        if (!t) break;
        X.sigil(a.pos, 1.6, th.c, 0.9);
        for (let i = 0; i < 3; i++) {
          const off = new THREE.Vector3((i - 1) * 0.6, 0.3, 0);
          X.flare(() => (a.alive ? this.at(a, 0.8).add(off) : null), 1.1, th.c2, 0.22, i * 0.14);
          this.later(i * 0.14, () => { if (t.alive) this.shoot(a, t, sk.power / 2.2, c, 16, true, (h) => { X.flare(this.at(h, 0.5), 2.4, th.c2, 0.28, 0, false); X.burst(this.at(h, 0.5), el, 14, 0.8); if (th.spikes && i === 2) X.spikes(h.pos, 1.2, 5, th.c, 0.6, 0, 1); }, this.at(a, 0.8).add(off)); });
        }
        break;
      }
      case 'heal': {
        for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
          this.heal(u, u.st.hp * sk.power);
          fx.emit(this.at(u, 0.2), 24, { color: '#7dffa0', color2: '#fff6a8', speed: 0.6, up: 3.2, life: 1.1, size: 0.35, gravity: -1, shape: 1, intensity: 2 });
          X.helix(track(u, 0.05), el, 2.5, (t, fn) => this.later(t, fn));
          X.column(u.pos, 0.7, 3, '#5fe06a', 0.9, 0.1);
        }
        this.ring(a.pos, sk.radius, '#7dffa0', 0.8); this.h.sfx('heal');
        X.sigil(a.pos, sk.radius, '#7dffa0', 1.8);
        break;
      }
      case 'shield': {
        for (const u of allies) if (u.alive && Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z) < sk.radius) {
          u.shield = u.st.hp * sk.power;
          X.hexShield(track(u, 0.45), Math.max(0.95, u.height * 0.75), th.c, 6, () => u.alive && u.shield > 0);
          X.flare(this.at(u, 0.5), 2.6, th.c2, 0.3, 0.05);
          X.sigil(u.pos, 1.3, th.c, 1.1, 0.05);
        }
        this.ring(a.pos, sk.radius, c, 0.6); this.h.sfx('heal');
        if (th.spikes) X.spikes(a.pos, 1.6, 8, th.c, 0.8, 0.05, 1.2);
        break;
      }
      case 'dash': {
        const t = target && target.alive ? target : foes.find((f) => f.alive);
        if (!t) break;
        const from = a.pos.clone();
        const dir = new THREE.Vector3(t.pos.x - from.x, 0, t.pos.z - from.z).normalize();
        const len = Math.min(9, from.distanceTo(t.pos) + 2.5);
        const hit = new Set<Unit>();
        const end = from.clone().addScaledVector(dir, len);
        X.streak(from, end, 1.6, th.c, 0.55); X.streak(from, end, 0.6, th.c2, 0.35);
        X.flare(this.at(a, 0.5), 2.4, th.c2, 0.25);
        this.later(0.22, () => { X.flare(this.at(a, 0.5), 3, th.c, 0.3, 0, false); X.burst(this.at(a, 0.4), el, 30, 1); this.ring(end, sk.radius, c, 0.4); });
        for (let i = 0; i <= 8; i++) this.later(i * 0.025, () => {
          a.pos.copy(from).addScaledVector(dir, (len * i) / 8);
          fx.emit(this.at(a, 0.5), 8, { color: c, color2: '#fff', speed: 0.6, up: 0.4, life: 0.4, size: 0.5, shape: 0, intensity: 2.2 });
          for (const f of inR(a.pos, sk.radius * 0.6)) if (!hit.has(f)) { hit.add(f); this.damage(a, f, sk.power, c); }
        });
        this.h.sfx('boom');
        break;
      }
      case 'rain': {
        const t = target && target.alive ? target : foes.find((f) => f.alive);
        const p = (t ? t.pos : a.pos).clone();
        const delay = a.side === 'ally' ? 0.35 : 1.0;
        this.telegraph(p, sk.radius, delay, a.side === 'ally' ? c : '#ff3a2a');
        const sky = p.clone(); sky.y = this.h.groundY(p.x, p.z) + 8.5;
        X.sigil(sky, sk.radius * 0.9, th.c, delay + 0.9, 0, 0, true);
        X.sigil(p, sk.radius, a.side === 'ally' ? th.c : '#ff3a2a', delay + 1.1);
        for (let i = 0; i < 9; i++) {
          const q = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * sk.radius * 1.6, 0, (Math.random() - 0.5) * sk.radius * 1.6));
          this.later(delay + i * 0.06, () => {
            const top = q.clone(); top.y = this.h.groundY(q.x, q.z) + 9;
            const bot = q.clone(); bot.y = this.h.groundY(q.x, q.z) + 0.2;
            if (a.element === 'Lôi') this.lightning(top, bot, c);
            else { X.column(q, 0.22, 9, th.c2, 0.25); fx.emit(bot, 14, { color: c, color2: '#fff', speed: 3.5, up: 3, life: 0.5, size: 0.4, gravity: 9, shape: 1, intensity: 2.5 }); }
            X.flare(bot.clone().setY(bot.y + 0.3), 1.6, th.c2, 0.22, 0, false);
            if (th.spikes && i % 3 === 0) X.spikes(q, 0.8, 3, th.c, 0.6, 0, 1);
          });
        }
        this.later(delay + 0.1, () => {
          this.ring(p, sk.radius, c, 0.45); this.h.shake(0.35); this.h.sfx('boom');
          for (const f of inR(p, sk.radius)) { this.damage(a, f, sk.power, c); if (a.element === 'Độc') f.poison = 5; }
        });
        break;
      }
      case 'chain': {
        let cur: Unit | null = target && target.alive ? target : foes.find((f) => f.alive) ?? null;
        let src = this.at(a, 0.7);
        const hit = new Set<Unit>();
        for (let i = 0; i < 5 && cur; i++) {
          const u: Unit = cur;
          hit.add(u);
          const dst = this.at(u, 0.5);
          const s0 = src.clone();
          this.later(i * 0.09, () => { this.lightning(s0, dst, c); X.flare(dst, 2.2, th.c2, 0.25, 0, false); X.sigil(u.pos, 0.9, th.c, 0.6); if (u.alive) { this.damage(a, u, sk.power * (1 - i * 0.12), c); u.stun = 0.4; } });
          src = dst;
          cur = foes.filter((f) => f.alive && !hit.has(f) && f.pos.distanceTo(u.pos) < sk.radius).sort((x, y) => x.pos.distanceTo(u.pos) - y.pos.distanceTo(u.pos))[0] ?? null;
        }
        X.column(a.pos, 0.8, 4, th.c2, 0.4);
        this.h.sfx('zap');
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
    this.sfx.update(dt);
    for (let i = this.timed.length - 1; i >= 0; i--) { const t = this.timed[i]; t.t -= dt; if (t.t <= 0) { this.timed.splice(i, 1); t.fn(); } }
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      p.life -= dt;
      const tp = this.at(p.to, 0.5);
      if (p.homing && p.to.alive) { const want = tp.clone().sub(p.s.position).normalize().multiplyScalar(p.speed); p.vel.lerp(want, Math.min(1, dt * 8)); }
      p.s.position.addScaledVector(p.vel, dt);
      this.h.fx.emit(p.s.position, 2, { color: p.color, speed: 0.3, life: 0.35, size: 0.45, shape: 0, intensity: 2 });
      const d = p.s.position.distanceTo(tp);
      if ((p.to.alive && d < 0.5 + p.to.radius * 0.5) || p.life <= 0 || !p.to.alive) {
        if (p.to.alive && p.life > 0) { this.damage(p.from, p.to, p.pow, '#' + p.color.getHexString()); p.onHit?.(p.to); }
        this.h.fx.emit(p.s.position, 10, { color: p.color, color2: '#fff', speed: 3, up: 1, life: 0.3, size: 0.4, shape: 1, intensity: 2.5 });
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
    this.projs.length = 0; this.fxs.length = 0; this.timed.length = 0; this.sfx.clear();
  }
}
