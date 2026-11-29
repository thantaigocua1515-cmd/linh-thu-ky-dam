import * as THREE from 'three';
import { Billboard } from '../render/billboard';
import { sprite } from '../render/sprites';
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
  phase = 0; dir = 2; riding = 0; atkCd = 0; invuln = 0;
  constructor(private readonly key: string) {
    this.bb = new Billboard(sprite(key + '/south'), 1.75, { outline: true, glow: '#ffe9a8' });
    this.bb.u.uGlowAmt.value = 0.35;
  }
  get alive(): boolean { return !this.dead; }
  get height(): number { return this.bb.height + this.riding; }
  setLevel(l: number): void { this.st = { hp: 150 + l * 24, atk: 11 + l * 2.4, def: 9 + l * 1.3, spd: 6.4, crit: 0.06 }; }
  setHp(v: number): void { this.hp = Math.max(0, Math.min(this.st.hp, v)); }
  flash(): void { this.bb.u.uFlash.value = 1; }
  face(dx: number, dz: number): void {
    if (Math.hypot(dx, dz) < 0.05) return;
    const a = Math.atan2(dz, dx);
    this.dir = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  }
  sync(dt: number, ground: number): void {
    const moving = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (4 + moving * 1.6);
    this.bb.facing = 1;
    this.bb.setSprite(sprite(this.key + '/' + DIRS[this.dir]));
    this.bb.root.position.set(this.pos.x, ground, this.pos.z);
    this.bb.animate(dt, this.riding > 0 ? 0 : moving, this.phase, this.riding);
    this.invuln = Math.max(0, this.invuln - dt);
  }
}
export const HERO_DIRS = DIRS;
