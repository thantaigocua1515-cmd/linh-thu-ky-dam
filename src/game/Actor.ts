import { unlocked, skillCd, type BeastSkill } from '../data/skills';
import * as THREE from 'three';
import { Billboard, SPRITE_TILT } from '../render/billboard';
import { beastFrames, rideTex, sprite, type ModeFrames, type RideTex } from '../render/sprites';
import { type Beast, stats, beastName } from '../data/beast';
import { SPECIES_BY_ID, ELEMENT_COLOR, type Species, type Stats, type Element } from '../data/species';

export type Side = 'ally' | 'wild' | 'enemy';
const BAR_GEO = new THREE.PlaneGeometry(1, 0.13);

export function labelTexture(text: string, sub: string, color: string): { tex: THREE.CanvasTexture; w: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = '32px VT323, monospace';
  const w = Math.max(g.measureText(text).width, 60) + 70;
  c.width = Math.ceil(w); c.height = 40;
  g.font = '32px VT323, monospace';
  g.lineWidth = 6; g.strokeStyle = 'rgba(10,12,20,0.9)'; g.fillStyle = color; g.textBaseline = 'middle';
  g.strokeText(sub, 6, 21); g.fillStyle = '#ffe9a8'; g.fillText(sub, 6, 21);
  const sw = g.measureText(sub + ' ').width;
  g.strokeText(text, 6 + sw, 21); g.fillStyle = color; g.fillText(text, 6 + sw, 21);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, w: c.width / c.height };
}

export class Actor {
  readonly bb: Billboard;
  readonly sp: Species;
  readonly st: Stats;
  hp: number;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly home = new THREE.Vector3();
  target: Actor | null = null;
  atkCd = 0; skillCd = 0; phase = 0; animT = 0; dead = false; deathT = 0;
  wanderT = 0; readonly wanderTo = new THREE.Vector3();
  poison = 0; slow = 0; shield = 0; stun = 0; buff = 0; hurtT = 0;
  aggro = false; isBoss = false; fly: number;
  readonly frames: ModeFrames | undefined;
  /** Rider composite currently shown (only for rideable species). */
  ride: RideTex | null = null;
  atkT = 0;
  skills: BeastSkill[] = []; cds: number[] = []; cdMax: number[] = [];
  private readonly baseH: number;
  private readonly bar: THREE.Mesh;
  private readonly barU: { value: number };
  private readonly label: THREE.Mesh;
  readonly shadowDisc: THREE.Mesh;
  constructor(readonly beast: Beast, public side: Side, scale = 1) {
    this.sp = SPECIES_BY_ID[beast.sp];
    this.st = stats(beast);
    this.isBoss = !!this.sp.boss;
    if (this.isBoss) { this.st.hp = Math.round(this.st.hp * 1); }
    this.hp = this.st.hp;
    this.refreshSkills();
    this.fly = this.sp.fly ? 0.55 * this.sp.size : 0;
    const glow = beast.shiny ? '#ffffff' : ELEMENT_COLOR[this.sp.element];
    this.frames = beastFrames(beast.sp);
    this.baseH = this.sp.size * scale * 1.3;
    this.bb = new Billboard(this.frames?.idle[0] ?? sprite(beast.sp), this.baseH, { outline: true, glow });
    this.phase = [...beast.uid].reduce((a, c) => a + c.charCodeAt(0), 0) % 10;
    this.bb.u.uHue.value = beast.shiny ? beast.hue + 0.5 : 0;
    this.bb.u.uShiny.value = beast.shiny ? 1 : 0;
    this.bb.u.uGlowAmt.value = side === 'wild' && !this.isBoss ? 0.55 : 1.0;
    this.barU = { value: 1 };
    const barMat = new THREE.ShaderMaterial({
      uniforms: { uV: this.barU, uC: { value: new THREE.Color(side === 'ally' ? '#5cff8a' : side === 'enemy' ? '#ff5a4a' : '#ffcf4a') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uV; uniform vec3 uC; varying vec2 vUv; void main(){ vec2 p = vUv; float b = step(0.04, p.x) * step(p.x, 0.96) * step(0.18, p.y) * step(p.y, 0.82); vec3 c = mix(vec3(0.05), vec3(0.25,0.08,0.08), b); if (b > 0.5 && (p.x - 0.04) / 0.92 < uV) c = uC * (0.8 + 0.4 * p.y); gl_FragColor = vec4(c, 0.92); }',
      transparent: true, depthTest: false, toneMapped: false,
    });
    this.bar = new THREE.Mesh(BAR_GEO, barMat);
    this.bar.renderOrder = 20;
    const lv = side === 'ally' ? '' : `Lv${beast.lvl}`;
    const lt = labelTexture(beastName(beast) + (beast.shiny ? ' ✦' : ''), lv, beast.shiny ? '#ffb3f5' : side === 'enemy' || this.sp.aggressive ? '#ff9a8a' : '#ffffff');
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(lt.w * 0.32, 0.32), new THREE.MeshBasicMaterial({ map: lt.tex, transparent: true, depthTest: false, toneMapped: false }));
    this.label.renderOrder = 21;
    const hpH = this.bb.height + this.fly + 0.35;
    this.bar.position.y = hpH; this.label.position.y = hpH + 0.26;
    this.bar.rotation.x = this.label.rotation.x = -SPRITE_TILT - 0.6;
    const bw = Math.min(2.4, 0.9 + this.sp.size * 0.25);
    this.bar.scale.x = bw;
    this.bb.root.add(this.bar, this.label);
    this.shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.42 * this.sp.size * scale * 0.6, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.04;
    this.bb.root.add(this.shadowDisc);
    this.showBars(side !== 'ally');
  }
  get element(): Element { return this.sp.element; }
  get passive(): string { return this.beast.passive; }
  get height(): number { return this.bb.height + this.fly; }
  lunge(dx: number): void { this.bb.setFacing(dx); this.bb.lunge(); this.atkT = 0.42; }
  /** Show or remove the hero riding on this beast. Non-rideable species always return false. */
  setRider(heroKey: string | null): boolean {
    this.ride = heroKey ? rideTex(this.beast.sp, heroKey) ?? null : null;
    this.bb.setHeight(this.baseH * (this.ride?.hScale ?? 1));
    return !!this.ride;
  }
  flash(): void { this.bb.u.uFlash.value = 1; this.hurtT = 0.12; }
  get radius(): number { return 0.35 + this.sp.size * 0.22; }
  get alive(): boolean { return !this.dead; }
  showBars(v: boolean): void { this.bar.visible = v; this.label.visible = v; }
  setHp(v: number): void { this.hp = Math.max(0, Math.min(this.st.hp, v)); this.barU.value = this.hp / this.st.hp; }
  /** Re-evaluate level-gated skills; returns names of newly learned ones. */
  refreshSkills(): string[] {
    const prev = new Set(this.skills.map((k) => k.id));
    const lvl = this.isBoss ? 99 : this.beast.lvl;
    const old = new Map(this.skills.map((k, i) => [k.id, this.cds[i]]));
    this.skills = unlocked(this.beast.sp, lvl);
    this.cds = this.skills.map((k) => old.get(k.id) ?? 0);
    this.cdMax = this.skills.map((k) => skillCd(k, this.beast.lvl) * (this.beast.passive === 'toc' ? 0.88 : 1));
    return prev.size ? this.skills.filter((k) => !prev.has(k.id)).map((k) => k.name) : [];
  }
  tickCds(dt: number): void { this.skillCd -= dt; for (let i = 0; i < this.cds.length; i++) this.cds[i] -= dt; }
  /** Highest-tier ready skill; auto casters (allies) keep the top skill for the player. */
  readySkill(auto: boolean): number {
    if (this.skillCd > 0) return -1;
    const top = auto && this.side === 'ally' && !this.isBoss ? this.skills.length - 1 : this.skills.length;
    const order = auto && this.side !== 'ally' ? [...this.skills.keys()].sort(() => Math.random() - 0.5) : [...this.skills.keys()].reverse();
    for (const i of order) if (i < top && this.cds[i] <= 0) return i;
    return -1;
  }
  useSkill(i: number, mult = 1): void { this.cds[i] = this.cdMax[i] * mult; this.skillCd = 0.8; }
  cdFrac(): number { let best = 1; for (let i = 0; i < this.cds.length; i++) best = Math.min(best, Math.max(0, this.cds[i]) / this.cdMax[i]); return this.cds.length ? best : 1; }
  moveSpeed(): number { return this.st.spd * (this.slow > 0 ? 0.55 : 1) * (this.isBoss ? 0.8 : 1); }
  sync(dt: number, ground: number): void {
    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (3 + moving * 2.2);
    this.bb.setFacing(this.vel.x);
    const frames = this.frames;
    this.atkT = Math.max(0, this.atkT - dt);
    if (frames) {
      const fly = this.fly > 0, go = fly || moving > 0.3;
      const rate = go ? (fly ? 0.8 + moving / 12 : Math.min(1.6, 0.45 + moving / (this.st.spd || 6))) : 0.55;
      this.animT += dt * rate;
      const set = this.ride ?? frames;
      if (this.atkT > 0 && !this.ride) {
        const a = frames.atk; this.bb.setSprite(a[Math.min(a.length - 1, Math.floor((1 - this.atkT / 0.42) * a.length))]);
      } else this.bb.playFrames(go ? set.move : set.idle, this.animT, go ? (this.isBoss ? 9 : 12) : 6);
    }
    this.bb.root.position.set(this.pos.x, ground, this.pos.z);
    this.bb.animate(dt, this.ride ? 0 : moving, this.phase, this.fly, !!frames);
    this.barU.value = this.hp / this.st.hp;
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = this.fly > 0 ? 0.22 : 0.3;
  }
  dispose(): void {
    this.bb.dispose();
    (this.bar.material as THREE.Material).dispose();
    const lm = this.label.material as THREE.MeshBasicMaterial; lm.map?.dispose(); lm.dispose();
    this.label.geometry.dispose();
    this.shadowDisc.geometry.dispose();
  }
}
