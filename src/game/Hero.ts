import * as THREE from 'three';
import { Billboard } from '../render/billboard';
import { anim, sprite, type SpriteTex } from '../render/sprites';
import type { Stats, Element } from '../data/species';
import type { Side } from './Actor';

const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export class Hero {
  readonly bb: Billboard;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  side: Side = 'ally';
  st: Stats = { hp: 120, atk: 12, def: 8, spd: 6.4, crit: 0.05 };
  hp = 120; shield = 0; poison = 0; slow = 0; stun = 0; buff = 0; dead = false;
  readonly element: Element = 'Quang';
  readonly passive = 'hero';
  readonly radius = 0.45;
  walkT = 0; idleT = 0;
  phase = 0; dir = 2; riding = 0; atkCd = 0; invuln = 0;
  constructor(private readonly key: string) {
    this.bb = new Billboard(sprite(key + '/south'), 1.75, { outline: true, glow: '#ffe9a8' });
    this.bb.u.uGlowAmt.value = 0.35;
  }
  get alive(): boolean { return !this.dead; }
  get height(): number { return this.bb.height + this.riding; }
  setLevel(l: number): void { this.st = { hp: 150 + l * 24, atk: 11 + l * 2.4, def: 9 + l * 1.3, spd: 6.4, crit: 0.06 }; }
  setHp(v: number): void { this.hp = Math.max(0, Math.min(this.st.hp, v)); }
  private atkT = -1;
  lunge(dx: number): void {
    if (Math.abs(dx) > 0.05) this.dir = dx > 0 ? (this.dir === 1 || this.dir === 7 ? this.dir : this.dir === 2 || this.dir === 6 ? this.dir : 0) : (this.dir === 3 || this.dir === 5 ? this.dir : this.dir === 2 || this.dir === 6 ? this.dir : 4);
    this.bb.lunge(); this.atkT = 0;
  }
  flash(): void { this.bb.u.uFlash.value = 1; }
  face(dx: number, dz: number): void {
    if (Math.hypot(dx, dz) < 0.05) return;
    const a = Math.atan2(dz, dx);
    this.dir = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  }
  sync(dt: number, ground: number): void {
    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (4 + moving * 1.6);
    const walking = moving > 0.3 && this.riding <= 0;
    const k = this.key + '/', d = this.dir;
    let frames: SpriteTex[] | undefined, t = 0, fps = 11, face = 1;
    if (this.atkT >= 0) {
      this.atkT += dt;
      const [n, f] = ATK_ANIM[d]; const fr = anim(k + 'attack_' + n);
      if (fr && this.atkT * 16 < fr.length) { frames = fr; t = this.atkT; fps = 16; face = f; } else this.atkT = -1;
    }
    if (!frames && walking) {
      const [n, f] = WALK_ANIM[d]; frames = anim(k + 'walk_' + n);
      this.walkT += dt * Math.min(1.4, 0.55 + moving / 9); t = this.walkT; face = f;
    }
    if (!frames) {
      this.walkT = 0; this.idleT += dt;
      const [n, f] = IDLE_ANIM[d]; frames = anim(k + n); t = this.idleT; fps = 5; face = f;
    }
    if (frames) { this.bb.facing = face; this.bb.playFrames(frames, t, fps); }
    else { this.bb.facing = 1; this.bb.setSprite(sprite(k + DIRS[d])); }
    this.bb.root.position.set(this.pos.x, ground, this.pos.z);
    this.bb.animate(dt, moving, this.phase, this.riding, !!frames);
    this.invuln = Math.max(0, this.invuln - dt);
  }
}
export const HERO_DIRS = DIRS;
/** Direction index (E, SE, S, SW, W, NW, N, NE) -> [clip suffix, facing]; west-side directions mirror the east-side clips. */
const WALK_ANIM: [string, number][] = [['east', 1], ['south-east', 1], ['south', 1], ['south-east', -1], ['east', -1], ['north-east', -1], ['north', 1], ['north-east', 1]];
const IDLE_ANIM: [string, number][] = [['idle_east', 1], ['stand_south-east', 1], ['idle_south', 1], ['stand_south-east', -1], ['idle_east', -1], ['stand_north-east', -1], ['idle_north', 1], ['stand_north-east', 1]];
const ATK_ANIM: [string, number][] = [['east', 1], ['east', 1], ['south', 1], ['east', -1], ['east', -1], ['east', -1], ['north', 1], ['east', 1]];
