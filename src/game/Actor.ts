import * as THREE from 'three';
import { Billboard, SPRITE_TILT } from '../render/billboard';
import { anim, sprite, type SpriteTex } from '../render/sprites';
import { type Beast, stats, beastName } from '../data/beast';
import { SPECIES_BY_ID, ELEMENT_COLOR, type Species, type Stats, type Element } from '../data/species';

export type Side = 'ally' | 'wild' | 'enemy';
const BAR_GEO = new THREE.PlaneGeometry(1, 0.13);

export function labelTexture(text: string, sub: string, color: string): { tex: THREE.CanvasTexture; w: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = 'bold 26px Nunito, sans-serif';
  const w = Math.max(g.measureText(text).width, 60) + 70;
  c.width = Math.ceil(w); c.height = 40;
  g.font = 'bold 26px Nunito, sans-serif';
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
  readonly frames: SpriteTex[] | undefined;
  private readonly clips: { idle?: SpriteTex[]; walk?: SpriteTex[]; attack?: SpriteTex[] };
  private atkT = -1;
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
    this.fly = this.sp.fly ? 0.55 * this.sp.size : 0;
    const glow = beast.shiny ? '#ffffff' : ELEMENT_COLOR[this.sp.element];
    this.clips = { idle: anim(beast.sp + '/idle'), walk: anim(beast.sp + '/walk'), attack: anim(beast.sp + '/attack') };
    this.frames = this.clips.walk ?? this.clips.idle ?? anim(beast.sp);
    if (!this.clips.walk && this.frames) this.clips.walk = this.frames;
    this.bb = new Billboard((this.clips.idle ?? this.frames)?.[0] ?? sprite(beast.sp), this.sp.size * scale, { outline: true, glow });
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
  lunge(dx: number): void { this.bb.setFacing(dx); this.bb.lunge(); if (this.clips.attack) this.atkT = 0; }
  flash(): void { this.bb.u.uFlash.value = 1; this.hurtT = 0.12; }
  get radius(): number { return 0.35 + this.sp.size * 0.22; }
  get alive(): boolean { return !this.dead; }
  showBars(v: boolean): void { this.bar.visible = v; this.label.visible = v; }
  setHp(v: number): void { this.hp = Math.max(0, Math.min(this.st.hp, v)); this.barU.value = this.hp / this.st.hp; }
  moveSpeed(): number { return this.st.spd * (this.slow > 0 ? 0.55 : 1) * (this.isBoss ? 0.8 : 1); }
  sync(dt: number, ground: number): void {
    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (3 + moving * 2.2);
    this.bb.setFacing(this.vel.x);
    const frames = this.frames, c = this.clips, fps = this.isBoss ? 8 : 11;
    if (this.atkT >= 0 && c.attack) {
      this.atkT += dt;
      const n = c.attack.length, i = Math.floor(this.atkT * 16);
      if (i >= n) this.atkT = -1; else this.bb.setSprite(c.attack[i]);
    }
    if (this.atkT < 0 && frames) {
      const fly = this.fly > 0;
      if (moving > 0.3 || (fly && !c.idle)) { this.animT += dt * (fly ? 0.8 + moving / 12 : Math.min(1.5, 0.5 + moving / (this.st.spd || 6))); this.bb.playFrames(c.walk ?? frames, this.animT, fps); }
      else if (c.idle) { this.animT += dt; this.bb.playFrames(c.idle, this.animT, 6); }
      else { this.animT = 0; this.bb.playFrames(frames, 0, fps); }
    }
    this.bb.root.position.set(this.pos.x, ground, this.pos.z);
    this.bb.animate(dt, moving, this.phase, this.fly, !!frames);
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
