import { SheetFx } from '../render/vfxsheet';
import { SkillVfx } from '../vfx/SkillVfx';
import { fxOf, HERO_SKILLS, skillCd } from '../data/skills';
import { ITEM, ITEMS, rollGear, SELL_PRICE, type ItemDef, type Gear } from '../data/items';
import { migrateInv, count, addItem, takeItem } from '../state/inv';
import { NATURES, PASSIVES } from '../data/beast';
import * as THREE from 'three';
import { Post } from '../render/post';
import { Particles } from '../render/particles';
import { globalTime, Billboard } from '../render/billboard';
import { sprite } from '../render/sprites';
import { World, SPOTS, PORTALS, SANCT_BOX, TOWN_R, HALF } from '../world/World';
import { Dungeon, DUN_X } from './Dungeon';
import { Actor, labelTexture } from './Actor';
import { Hero } from './Hero';
import { Combat, type Unit } from './Combat';
import { Sfx } from './Sfx';
import { Hud, type TeamCard } from '../ui/hud';
import { Panels, SHOP, type GameApi } from '../ui/panels';
import { Net, type Presence, type Opponent, type InboxMsg } from '../net/net';
import { type Save, writeSave, eggId, type Egg } from '../state/save';
import { type Beast, makeBeast, stats, xpNeed, beastName, value } from '../data/beast';
import { SPECIES, SPECIES_BY_ID, CATCHABLE, RESOURCE_NAME, type Biome, type Resource, type Element } from '../data/species';
import { rng } from '../world/noise';

type Mode = 'world' | 'dungeon' | 'duel';
type DKey = 'bamboo' | 'swamp' | 'volcano';
interface Ghost { bb: Billboard; pet: Billboard | null; label: THREE.Mesh; to: THREE.Vector3; p: Presence }
interface Capture { a: Actor; t: number; stage: number; chance: number; ok: boolean; seal: THREE.Sprite }
const HOURS = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const DUN_LV: Record<DKey, number> = { bamboo: 7, swamp: 15, volcano: 23 };
const DUN_NAME: Record<DKey, string> = { bamboo: 'Trúc Lâm Bí Cảnh', swamp: 'Độc Chiểu Huyệt', volcano: 'Hỏa Diệm Thần Điện' };
const BOSS: Record<DKey, string> = { bamboo: 'boss_truc', swamp: 'boss_dam', volcano: 'boss_lua' };
const QUESTS: [string, string][] = [
  ['Thu phục linh thú đầu tiên', 'Ra khỏi thành, đánh linh thú hoang (Space) xuống dưới 35% máu rồi bấm <kbd>F</kbd> ném Bùa Thu Phục.'],
  ['Xây dựng Linh Thú Viên', 'Về thành, nói chuyện với Trưởng Lão Linh Viên (<kbd>F</kbd>) và đưa một linh thú vào Viên để tự sản xuất tài nguyên.'],
  ['Ấp trứng linh thú', 'Đặt một quả trứng vào Lò Ấp Trứng cạnh Linh Viên.'],
  ['Càn quét phụ bản', 'Cưỡi thú (<kbd>R</kbd>) tới cổng Trúc Lâm Bí Cảnh ở rìa rừng trúc và hạ Trúc Long Vương.'],
  ['Danh chấn Đấu Trường', 'Thắng một trận ở Đấu Trường Linh Thú (phía bắc thành).'],
  ['Thương nhân Linh Giới', 'Bày bán hoặc mua một linh thú ở Chợ Linh Thú.'],
  ['Chinh phục Linh Giới', 'Hạ cả ba trùm: Trúc Long Vương, Tam Đầu Độc Xà, Viêm Đế Phượng.'],
];

const RARITY_TINT = ['', '#ffffff', '#b8ffd0', '#b0e0ff', '#e0c0ff', '#ffe8a0'];
const BIOME_MAT: Record<string, string[]> = { bamboo: ['ngocTruc', 'nanhSoi'], swamp: ['docNang', 'tinhThe'], volcano: ['hoaTam', 'longVu'] };
const sellPrice = (d: ItemDef): number => SELL_PRICE(d);
export class Game implements GameApi {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 600);
  readonly post: Post;
  readonly fx = new Particles(7000);
  readonly combat: Combat;
  readonly sheets: SheetFx;
  readonly vfx: SkillVfx;
  readonly world: World;
  readonly sun = new THREE.DirectionalLight('#fff2dc', 3.2);
  readonly hemi = new THREE.HemisphereLight('#cfe6ff', '#5a4a3a', 1.1);
  readonly hero: Hero;
  readonly net: Net;
  readonly hud: Hud;
  readonly panels: Panels;
  readonly sfx = new Sfx();
  mountA: Actor | null = null;
  fighters: (Actor | null)[] = [null, null];
  wilds: Actor[] = [];
  enemies: Actor[] = [];
  sanctA: Actor[] = [];
  readonly npcs: Billboard[] = [];
  readonly ghosts = new Map<string, Ghost>();
  mode: Mode = 'world';
  dungeon: Dungeon | null = null;
  dKey: DKey = 'bamboo'; wave = 0; waveT = 0; opp: Opponent | null = null; endT = 0;
  riding = false; zoom = 1; shakeAmt = 0; time = 0.3; elapsed = 0; frame = 0;
  readonly keys = new Set<string>();
  readonly stickV = new THREE.Vector2();
  touchAtk = false;
  heroTarget: Unit | null = null;
  private readonly heroCds = HERO_SKILLS.map(() => 0);
  private readonly heroCdFrac = HERO_SKILLS.map(() => -1);
  readonly targetRing: THREE.Mesh;
  capture: Capture | null = null;
  private zoneKey = ''; private netT = 0; private miniT = 0; private saveT = 0; private spawnT = 0; private prevHp = 1;
  private readonly rnd = rng(Date.now() & 0xffff);
  private miniBg: HTMLCanvasElement | null = null;
  private readonly ray = new THREE.Vector3();
  private readonly ambient: THREE.Points;
  muted = false;
  private readonly loopFn = (t: number) => this.loop(t);
  private last = 0;
  /** Phones/tablets and weak GPUs: lower shadow map, no MSAA, lower render scale. */
  readonly lowEnd = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4 || new URLSearchParams(location.search).has('low');
  /** Frame cap: 60 by default, 30 in battery-saver mode. */
  fpsCap = Number(localStorage.getItem('ltkd:fps') || 60);
  /** Dynamic resolution multiplier driven by measured frame time. */
  renderScale = 1;
  private frameMs = 16;
  private scaleTimer = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly save: Save, ui: HTMLElement) {
    migrateInv(save);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: this.lowEnd ? 'low-power' : 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.info.autoReset = false;
    this.post = new Post(this.renderer, this.scene, this.camera, this.lowEnd ? 0 : 2);
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.fog = new THREE.Fog('#bfd8ee', 70, 230);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.lowEnd ? 1024 : 2048);
    const sc = this.sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.fx.points);
    this.world = new World();
    this.scene.add(this.world.group);
    this.sheets = new SheetFx(this.scene, this.camera);
    const sv = new THREE.Vector3();
    this.vfx = new SkillVfx(this.scene, this.camera, (x, z) => this.groundY(x, z), this.lowEnd, (p, k, col) => {
      if (this.vfx.reducedMotion) return;
      sv.copy(p).project(this.camera);
      if (Math.abs(sv.x) > 1.2 || Math.abs(sv.y) > 1.2) return;
      this.post.shock(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5, k, col, k >= 0.85);
    });
    this.combat = new Combat({
      scene: this.scene, fx: this.fx, camera: this.camera, sheets: this.sheets, vfx: this.vfx,
      hitstop: (t) => { this.hitStop = Math.max(this.hitStop, this.vfx.reducedMotion ? 0 : t); },
      groundY: (x, z) => this.groundY(x, z),
      onHit: (t, d, c, col, heal) => this.onHit(t, d, c, col, heal),
      onKill: (t, by) => this.onKill(t, by),
      shake: (n) => { this.shakeAmt = Math.min(1, this.shakeAmt + n); },
      sfx: (k) => this.sfx.play(k),
    });
    this.hero = new Hero(save.hero);
    this.hero.setLevel(save.lvl); this.hero.hp = this.hero.st.hp;
    this.hero.pos.copy(SPOTS.spawn);
    this.scene.add(this.hero.bb.root);
    this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a4a').multiplyScalar(1.3), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.targetRing.rotation.x = -Math.PI / 2; this.scene.add(this.targetRing);
    this.ambient = this.makeAmbient(); this.scene.add(this.ambient);
    this.net = new Net(() => this.save);
    this.hud = new Hud(ui, save.hero, (k) => this.menu(k), (k, d) => this.touchAction(k, d));
    void this.sheets.ready.then(() => {
      const ids = HERO_SKILLS.flatMap((s) => [s.fx.cast, s.fx.hit, s.fx.area, s.fx.self, s.fx.status]).filter((v): v is string => !!v && this.sheets.has(v));
      this.sheets.preload(ids);
      this.hud.setHeroSkills(HERO_SKILLS.map((s) => ({ name: s.name, desc: s.desc, unlock: s.unlock, icon: this.sheets.icon(s.fx.hit && s.kind !== 'bolt' ? s.fx.area ?? s.fx.hit : s.fx.cast ?? s.fx.hit ?? s.fx.area ?? s.fx.self ?? '') })));
    });
    this.panels = new Panels(ui, this);
    this.spawnNpcs();
    this.rebuildTeam();
    this.rebuildSanct();
    this.bindInput();
    this.applyOffline();
    this.updateHud(true);
    this.onResize();
    window.addEventListener('resize', () => this.onResize());
    this.installHooks();
  }
  start(): void { this.last = performance.now(); requestAnimationFrame(this.loopFn); }

  /* ============================== setup ============================== */
  private makeAmbient(): THREE.Points {
    const n = 500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (this.rnd() - 0.5) * 70; pos[i * 3 + 1] = this.rnd() * 9; pos[i * 3 + 2] = (this.rnd() - 0.5) * 70; sz[i] = 0.12 + this.rnd() * 0.22; col[i * 3] = 1; col[i * 3 + 1] = 1; col[i * 3 + 2] = 0.8; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uT: globalTime, uC: { value: new THREE.Vector3() }, uI: { value: 1 } },
      vertexShader: 'attribute float size; attribute vec3 color; uniform float uT; uniform vec3 uC; varying float vA; void main(){ vec3 p = position; p.x = mod(p.x - uC.x + 35.0 + sin(uT*0.3 + p.y)*1.5, 70.0) - 35.0 + uC.x; p.z = mod(p.z - uC.z + 35.0 + cos(uT*0.25 + p.x)*1.5, 70.0) - 35.0 + uC.z; p.y = uC.y + mod(p.y + uT * 0.35, 9.0); vec4 mv = modelViewMatrix * vec4(p,1.0); vA = 0.5 + 0.5 * sin(uT * 3.0 + position.x * 7.0); gl_PointSize = size * 900.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uI; varying float vA; uniform vec3 uCol; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.92, 0.6) * 3.0 * a * vA * uI, a * vA * uI); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const p = new THREE.Points(g, m); p.frustumCulled = false;
    return p;
  }
  private spawnNpcs(): void {
    const add = (key: string, pos: THREE.Vector3, hue = 0, glow = '#ffe9a8') => {
      const b = new Billboard(sprite(key), 1.9, { outline: true, glow });
      b.u.uHue.value = hue; b.u.uGlowAmt.value = 0.6;
      b.root.position.set(pos.x, this.world.heightAt(pos.x, pos.z), pos.z);
      this.scene.add(b.root); this.npcs.push(b);
      this.world.addBlocker(pos.x, pos.z, 0.5);
    };
    add('npc_thuongnhan', SPOTS.shop); add('npc_thuongnhan', SPOTS.market, 0.35, '#ffd36a');
    add('npc_truonglao', SPOTS.elder, 0, '#7dffa0'); add('npc_truonglao', SPOTS.arenaNpc, -0.25, '#ff8a6a');
  }

  /* ============================== team ============================== */
  private beast(uid: string | null): Beast | null { return uid ? this.save.beasts.find((b) => b.uid === uid) ?? null : null; }
  private removeActor(a: Actor | null): void { if (!a) return; this.scene.remove(a.bb.root); a.dispose(); }
  rebuildTeam(): void {
    const s = this.save;
    s.fighters = s.fighters.filter((u) => this.beast(u));
    if (s.mount && !this.beast(s.mount)) s.mount = null;
    const keep = new Map<string, Actor>();
    for (const a of this.fighters) if (a) keep.set(a.beast.uid, a);
    const next: (Actor | null)[] = [null, null];
    for (let i = 0; i < 2; i++) {
      const b = this.beast(s.fighters[i] ?? null);
      if (!b) continue;
      let a = keep.get(b.uid);
      if (a) keep.delete(b.uid);
      else { a = new Actor(b, 'ally'); a.pos.copy(this.hero.pos).add(new THREE.Vector3(i ? 1.5 : -1.5, 0, 1.2)); this.scene.add(a.bb.root); }
      next[i] = a;
    }
    for (const a of keep.values()) this.removeActor(a);
    this.fighters = next;
    const mb = this.beast(s.mount);
    if (!mb || this.mountA?.beast.uid !== mb.uid) {
      this.removeActor(this.mountA); this.mountA = null;
      if (mb) { this.mountA = new Actor(mb, 'ally'); this.mountA.pos.copy(this.hero.pos); this.scene.add(this.mountA.bb.root); }
    }
    if (!this.mountA) this.riding = false;
    this.mountA?.bb.root.traverse((o) => { o.visible = o.visible; });
    for (const a of [this.mountA, ...this.fighters]) if (a) this.sheets.preload(fxOf(a.beast.sp));
    this.setTeamHud();
  }
  private setTeamHud(): void {
    const card = (a: Actor | null, key: string): TeamCard | null => a ? { sp: a.beast.sp, name: beastName(a.beast), hp: a.hp / a.st.hp, cd: 0, key, shiny: a.beast.shiny, hue: a.beast.hue, fainted: a.dead, skill: a.skills.map((k) => k.name).join(' · ') } : null;
    this.hud.setTeam([card(this.mountA, 'R'), card(this.fighters[0], 'Q'), card(this.fighters[1], 'E')]);
  }
  rebuildSanct(): void {
    for (const a of this.sanctA) this.removeActor(a);
    this.sanctA = [];
    for (const uid of this.save.sanct) {
      const b = this.beast(uid); if (!b) continue;
      const a = new Actor(b, 'ally', 0.9); a.showBars(false);
      a.pos.set(SANCT_BOX.x0 + 1 + this.rnd() * (SANCT_BOX.x1 - SANCT_BOX.x0 - 2), 0, SANCT_BOX.z0 + 1 + this.rnd() * (SANCT_BOX.z1 - SANCT_BOX.z0 - 2));
      a.home.copy(a.pos); this.scene.add(a.bb.root); this.sanctA.push(a);
    }
  }
  teamSnapshot(): Beast[] { return [this.save.mount, ...this.save.fighters].map((u) => this.beast(u)).filter((b): b is Beast => !!b); }

  /* ============================== GameApi ============================== */
  private detach(uid: string): void {
    const s = this.save;
    if (s.mount === uid) s.mount = null;
    s.fighters = s.fighters.filter((u) => u !== uid);
    if (s.sanct.includes(uid)) { this.collectSanct(true); s.sanct = s.sanct.filter((u) => u !== uid); }
  }
  setMount(uid: string | null): void {
    if (uid) { const b = this.beast(uid); if (!b || !SPECIES_BY_ID[b.sp].mount) { this.toast('Loài này không thể cưỡi', 'warn'); return; } this.detach(uid); }
    this.save.mount = uid; this.riding = false;
    this.rebuildTeam(); this.rebuildSanct(); this.persist();
  }
  setFighter(slot: number, uid: string | null): void {
    const f = [...this.save.fighters];
    if (uid) { this.detach(uid); const i = this.save.fighters.indexOf(uid); if (i >= 0) f.splice(i, 1); }
    const cur = this.save.fighters.filter((u) => u !== uid);
    if (uid) cur.splice(Math.min(slot, cur.length), slot < cur.length ? 1 : 0, uid); else cur.splice(slot, 1);
    this.save.fighters = cur.slice(0, 2);
    this.rebuildTeam(); this.rebuildSanct(); this.persist();
  }
  toSanct(uid: string): void {
    const s = this.save;
    if (s.sanct.length >= s.sanctSlots) { this.toast('Linh Thú Viên đã đầy — hãy nâng cấp', 'warn'); return; }
    if (this.teamSnapshot().length <= 1 && (s.mount === uid || s.fighters.includes(uid))) { this.toast('Cần giữ lại ít nhất một linh thú bên mình', 'warn'); return; }
    this.collectSanct(true); this.detach(uid); s.sanct.push(uid);
    this.rebuildTeam(); this.rebuildSanct(); this.persist(); this.checkQuest();
  }
  fromSanct(uid: string): void { this.collectSanct(true); this.save.sanct = this.save.sanct.filter((u) => u !== uid); this.rebuildSanct(); this.persist(); }
  release(uid: string): void {
    if (this.save.beasts.length <= 1) { this.toast('Không thể phóng sinh linh thú cuối cùng', 'warn'); return; }
    const b = this.beast(uid); if (!b) return;
    this.removeBeast(uid);
    const r = SPECIES_BY_ID[b.sp].produce; this.save.res[r] += 3 + b.lvl;
    this.toast(`Đã phóng sinh ${beastName(b)} · nhận ${3 + b.lvl} ${RESOURCE_NAME[r]}`);
  }
  rename(uid: string, n: string): void { const b = this.beast(uid); if (b) { b.nick = n.trim().slice(0, 16) || undefined; this.persist(); this.rebuildTeam(); } }
  private sanctRate(b: Beast): number { const sp = SPECIES_BY_ID[b.sp]; return (0.8 + b.lvl * 0.06) * (1 + 0.25 * (sp.rarity - 1)) * (b.passive === 'phu' ? 1.25 : 1) * (b.shiny ? 1.5 : 1); }
  sanctPending(): Record<Resource, number> {
    const out = { linhThao: 0, thuyChau: 0, hoaTinh: 0, khoangThach: 0, phongVu: 0, docDich: 0, quangTinh: 0 } as Record<Resource, number>;
    const mins = Math.min(480, (Date.now() - this.save.sanctTick) / 60000);
    for (const uid of this.save.sanct) { const b = this.beast(uid); if (b) out[SPECIES_BY_ID[b.sp].produce] += this.sanctRate(b) * mins; }
    for (const k in out) out[k as Resource] = Math.floor(out[k as Resource]);
    return out;
  }
  collectSanct(silent = false): void {
    const p = this.sanctPending(); let tot = 0;
    for (const k in p) { this.save.res[k as Resource] += p[k as Resource]; tot += p[k as Resource]; }
    this.save.sanctTick = Date.now();
    if (!silent) {
      if (tot > 0) { this.toast(`Thu hoạch ${tot} tài nguyên từ Linh Thú Viên`, 'good'); this.sfx.play('coin'); this.fx.emit(new THREE.Vector3(SPOTS.sanctuary.x, 1.5, SPOTS.sanctuary.z), 60, { color: '#ffe27a', color2: '#7dffa0', speed: 5, up: 5, life: 1.2, size: 0.35, gravity: -6, shape: 1, intensity: 3 }); }
      else this.toast('Chưa có gì để thu hoạch');
      this.persist(); this.refresh();
    }
  }
  private pay(gold: number, res: Partial<Record<Resource, number>> = {}): boolean {
    const s = this.save;
    if (s.gold < gold) { this.toast('Không đủ vàng', 'warn'); this.sfx.play('fail'); return false; }
    for (const k in res) if (s.res[k as Resource] < (res[k as Resource] ?? 0)) { this.toast('Không đủ ' + RESOURCE_NAME[k as Resource], 'warn'); this.sfx.play('fail'); return false; }
    s.gold -= gold; for (const k in res) s.res[k as Resource] -= res[k as Resource] ?? 0;
    this.sfx.play('coin'); return true;
  }
  upgradeSanct(): void {
    const n = this.save.sanctSlots; if (n >= 8) { this.toast('Linh Thú Viên đã đạt cấp tối đa'); return; }
    if (!this.pay(250 * n, { khoangThach: 8 * n, linhThao: 6 * n })) return;
    this.collectSanct(true); this.save.sanctSlots++; this.toast(`Linh Thú Viên mở rộng: ${this.save.sanctSlots} chỗ`, 'good'); this.persist(); this.refresh();
  }
  upgradeIncub(): void {
    const n = this.save.incubSlots; if (n >= 3) { this.toast('Lò ấp đã tối đa'); return; }
    if (!this.pay(400 * n, { hoaTinh: 10 * n, quangTinh: 4 * n })) return;
    this.save.incubSlots++; this.toast(`Lò ấp: ${this.save.incubSlots} ô`, 'good'); this.persist(); this.refresh();
  }
  incubate(id: string): void {
    const s = this.save;
    if (s.incub.length >= s.incubSlots) { this.toast('Lò ấp đã đầy', 'warn'); return; }
    const i = s.eggs.findIndex((e) => e.id === id); if (i < 0) return;
    const egg = s.eggs.splice(i, 1)[0];
    s.incub.push({ egg, start: Date.now(), dur: [0, 90, 200, 420][egg.tier] * 1000 });
    this.toast('Đã đặt trứng vào lò ấp', 'good'); this.persist(); this.refresh(); this.checkQuest();
  }
  hatch(i: number): void {
    const s = this.save, inc = s.incub[i]; if (!inc) return;
    if (Date.now() < inc.start + inc.dur) { this.toast('Trứng chưa nở'); return; }
    s.incub.splice(i, 1);
    const pool = inc.egg.el === 'any' ? CATCHABLE : CATCHABLE.filter((x) => x.element === inc.egg.el);
    const list = pool.length ? pool : CATCHABLE;
    const w = list.map((x) => 1 / Math.pow(x.rarity, inc.egg.tier === 3 ? 0.6 : 1.3));
    let r = this.rnd() * w.reduce((a, c) => a + c, 0), sp = list[0];
    for (let k = 0; k < list.length; k++) { r -= w[k]; if (r <= 0) { sp = list[k]; break; } }
    const b = makeBeast(sp.id, 1 + inc.egg.tier * 2, this.rnd, inc.egg.tier - 1);
    this.addBeast(b);
    this.sfx.play('catch');
    this.hud.showBanner(b.shiny ? '✦ Dị Sắc Linh Thú! ✦' : 'Trứng đã nở!', `${sp.name} · ${'★'.repeat(sp.rarity)}`);
    this.fx.emit(new THREE.Vector3(SPOTS.incubator.x, 1.4, SPOTS.incubator.z), 90, { color: '#fff3a0', color2: b.shiny ? '#ff8af5' : '#7dffa0', speed: 6, up: 6, life: 1.4, size: 0.4, gravity: -5, shape: 1, intensity: 4 });
    this.persist(); this.refresh();
  }
  speedHatch(i: number): void {
    const inc = this.save.incub[i]; if (!inc) return;
    const left = Math.max(0, inc.start + inc.dur - Date.now()) / 1000;
    if (!this.pay(0, { quangTinh: Math.max(1, Math.ceil(left / 30)) })) return;
    inc.start = Date.now() - inc.dur; this.persist(); this.refresh();
  }
  buy(item: string, qty = 1): void {
    const s = this.save;
    if (item === 'egg') {
      const it = SHOP.find((x) => x.id === item); if (!it || !this.pay(it.price)) return;
      s.eggs.push({ id: eggId(), el: 'any', tier: 1 });
      this.toast('Đã mua ' + it.name, 'good'); this.persist(); this.refresh(); return;
    }
    const d = ITEM[item]; if (!d || d.price <= 0 || !this.pay(d.price * qty)) return;
    addItem(s, item, qty); this.sfx.play('coin');
    this.toast(`Đã mua ${d.name} ×${qty}`, 'good'); this.persist(); this.refresh();
  }
  sellItem(id: string, n = 1): void {
    const d = ITEM[id]; if (!d || !takeItem(this.save, id, n)) return;
    const g = sellPrice(d) * n; this.save.gold += g; this.sfx.play('coin');
    this.toast(`Bán ${d.name} ×${n} được ${g} vàng`, 'good'); this.persist(); this.refresh();
  }
  sellGear(uid: string): void {
    const s = this.save, i = (s.gear ?? []).findIndex((g) => g.uid === uid); if (i < 0) return;
    const g = s.gear![i]; s.gear!.splice(i, 1); const v = 30 * g.rarity * g.rarity + g.lvl * 4; s.gold += v;
    this.sfx.play('coin'); this.toast(`Bán ${g.name} được ${v} vàng`, 'good'); this.persist(); this.refresh();
  }
  equipGear(uid: string, beastUid: string): void {
    const s = this.save, b = this.beast(beastUid), i = (s.gear ?? []).findIndex((g) => g.uid === uid); if (!b || i < 0) return;
    const g = s.gear!.splice(i, 1)[0];
    if (b.gear) s.gear!.push(b.gear);
    b.gear = g; this.restat(b);
    this.toast(`${beastName(b)} trang bị ${g.name}`, 'good'); this.sfx.play('level'); this.persist(); this.refresh();
  }
  unequipGear(beastUid: string): void {
    const b = this.beast(beastUid); if (!b?.gear) return;
    (this.save.gear ??= []).push(b.gear); b.gear = undefined; this.restat(b); this.persist(); this.refresh();
  }
  private restat(b: Beast): void {
    for (const a of [...this.fighters, this.mountA]) if (a && a.beast.uid === b.uid) { const f = a.hp / a.st.hp; Object.assign(a.st, stats(b)); a.setHp(a.st.hp * f); }
  }
  private teamUnits(): Actor[] { return [...this.fighters, this.mountA].filter((a): a is Actor => !!a); }
  useItem(id: string): void {
    const d = ITEM[id]; if (!d || count(this.save, id) <= 0) return;
    const s = this.save, fx = d.fx, team = this.teamUnits(), live = team.filter((a) => !a.dead);
    const all: Unit[] = [this.hero, ...live];
    const vfx = (sheet: string, us: Unit[]) => { for (const u of us) this.sheets.play(sheet, u.pos, { width: Math.max(2.2, u.height * 1.8), follow: (o) => o.set(u.pos.x, this.groundY(u.pos.x, u.pos.z), u.pos.z) }); };
    let ok = true;
    switch (fx.t) {
      case 'healTeam': for (const u of all) this.combat.heal(u, u.st.hp * fx.v); vfx('holy/heal-aoe', all); this.sfx.play('heal'); break;
      case 'healHero': this.combat.heal(this.hero, this.hero.st.hp * fx.v); vfx('holy/heal-aoe', [this.hero]); this.sfx.play('heal'); break;
      case 'revive': {
        const dead = team.filter((a) => a.dead); if (!dead.length) { this.toast('Không có linh thú nào kiệt sức', 'warn'); ok = false; break; }
        for (const a of dead) { this.reviveT.delete(a); a.dead = false; a.bb.root.visible = true; a.bb.u.uDissolve.value = 0; a.setHp(a.st.hp * fx.v); a.pos.copy(this.hero.pos).add(new THREE.Vector3(0, 0, 1.5)); }
        vfx('holy/holy-pillar', dead); this.setTeamHud(); this.sfx.play('heal'); break;
      }
      case 'buff': for (const u of all) u.buff = Math.max(u.buff, fx.v); vfx('holy/blessing', all); this.sfx.play('level'); break;
      case 'shield': for (const u of all) u.shield = Math.max(u.shield, u.st.hp * fx.v); vfx('holy/divine-shield', all); this.sfx.play('heal'); break;
      case 'cleanse': for (const u of all) { u.poison = 0; u.slow = 0; u.stun = 0; this.combat.heal(u, u.st.hp * 0.3); } vfx('holy/heal-aoe', all); this.sfx.play('heal'); break;
      case 'cdReset': for (const a of live) { a.cds.fill(0); a.skillCd = 0; } vfx('arcane/magic-circle-cast', live); this.sfx.play('level'); break;
      case 'xp': {
        const fs = this.save.fighters.map((u) => this.beast(u)).filter((b): b is Beast => !!b);
        if (!fs.length) { ok = false; break; }
        for (const b of fs) b.xp += fx.v; this.gainXp(0, true); vfx('ui/level-up', live); break;
      }
      case 'iv': case 'nature': case 'passive': {
        const b = this.beast(this.save.fighters[0] ?? ''); if (!b) { this.toast('Cần một thú chiến ở ô 1', 'warn'); ok = false; break; }
        if (fx.t === 'iv') { const ks = Object.keys(b.iv) as (keyof Beast['iv'])[]; for (let i = 0; i < fx.v; i++) { const k = ks[Math.floor(this.rnd() * ks.length)]; b.iv[k] = Math.min(31, b.iv[k] + 1 + Math.floor(this.rnd() * 3)); } }
        else if (fx.t === 'nature') b.nature = Math.floor(this.rnd() * NATURES.length);
        else b.passive = PASSIVES[Math.floor(this.rnd() * PASSIVES.length)].id;
        this.restat(b); vfx('arcane/magic-circle-cast', live.filter((a) => a.beast.uid === b.uid));
        this.toast(`${beastName(b)}: ${fx.t === 'nature' ? 'tính cách ' + NATURES[b.nature].name : fx.t === 'passive' ? 'thiên phú ' + (PASSIVES.find((p) => p.id === b.passive)?.name ?? '') : 'tiềm năng tăng'}`, 'good'); break;
      }
      case 'speed': this.speedT = fx.v; vfx('nature/leaf-storm', [this.hero]); this.toast(`Tốc độ di chuyển +40% trong ${fx.v}s`, 'good'); break;
      case 'home':
        if (this.mode !== 'world') { this.toast('Không thể dùng trong phụ bản', 'warn'); ok = false; break; }
        this.hero.pos.copy(SPOTS.spawn); this.snapTeam(); vfx('arcane/portal', [this.hero]); this.sfx.play('level'); break;
      case 'gold': { const g = Math.round(fx.v * (0.7 + this.rnd() * 0.8)); s.gold += g; this.sfx.play('coin'); this.toast(`+${g} vàng`, 'good'); vfx('spawn/coin-drop', [this.hero]); break; }
      case 'chest': this.openChest(fx.tier); break;
      case 'egg': s.eggs.push({ id: eggId(), el: fx.el, tier: fx.tier }); this.toast('Trứng đã vào kho — mang tới Đài Ấp', 'good'); vfx('spawn/egg-hatch', [this.hero]); break;
      case 'lure': this.lureT = fx.v; this.toast(`Linh thú hiếm xuất hiện nhiều hơn trong ${Math.round(fx.v / 60)} phút`, 'good'); vfx('nature/healing-bloom', [this.hero]); break;
      case 'sanct': s.sanctTick -= fx.v * 3600000; this.toast(`Linh Thú Viên tăng tốc ${fx.v} giờ — tới thu hoạch`, 'good'); break;
      case 'catch': this.toast('Bùa tự dùng khi thu phục (phím F)', ''); ok = false; break;
      default: this.toast('Nguyên liệu — bán ở Tiệm Thương Nhân', ''); ok = false;
    }
    if (!ok) return;
    takeItem(s, id); this.persist(); this.updateHud(true); this.panels.refresh();
  }
  private openChest(tier: 1 | 2 | 3 | 4): void {
    const s = this.save, got: string[] = [];
    const pool = ITEMS.filter((d) => d.cat !== 'ruong' && d.cat !== 'vat' && d.rarity >= Math.min(tier, 3) - 1 && d.rarity <= tier + 1);
    for (let i = 0; i < 2 + tier; i++) { const d = pool[Math.floor(this.rnd() * pool.length)]; const n = d.cat === 'phu' && d.rarity === 1 ? 5 : 1; addItem(s, d.id, n); got.push(`${d.name}${n > 1 ? ' ×' + n : ''}`); }
    const g = 40 * tier * tier + Math.floor(this.rnd() * 60); s.gold += g; got.push(`${g} vàng`);
    if (this.rnd() < [0, 0.25, 0.6, 0.9, 1][tier]) { const gr = this.dropGear(Math.min(5, tier + (this.rnd() < 0.3 ? 1 : 0)) as Gear['rarity']); got.push(gr.name); }
    this.sheets.play('pickups/chest-open', this.hero.pos, { width: 3, follow: (o) => o.set(this.hero.pos.x, this.groundY(this.hero.pos.x, this.hero.pos.z), this.hero.pos.z) });
    this.sheets.play('pickups/loot-beam', this.hero.pos, { width: 2.4, delay: 0.3, dur: 2 });
    this.hud.showBanner('Mở Bảo Rương', got.join(' · ')); this.sfx.play('catch');
  }
  private dropGear(r: Gear['rarity']): Gear {
    const g = rollGear(r, Math.max(1, ...this.save.beasts.map((b) => b.lvl)), this.rnd);
    (this.save.gear ??= []).push(g); return g;
  }
  private loot(p: THREE.Vector3, id: string, n = 1): void {
    const d = ITEM[id]; if (!d) return; addItem(this.save, id, n);
    this.toast(`Nhặt được ${d.name}${n > 1 ? ' ×' + n : ''}`, d.rarity >= 3 ? 'good' : '');
    if (d.rarity >= 3) this.sheets.play('pickups/loot-beam', p, { width: 2, tint: RARITY_TINT[d.rarity], dur: 1.6 });
  }
  speedT = 0; lureT = 0;
  sellRes(r: Resource): void {
    const n = this.save.res[r]; if (n <= 0) return;
    const price = r === 'quangTinh' ? 6 : r === 'hoaTinh' || r === 'docDich' ? 4 : 3;
    this.save.res[r] = 0; this.save.gold += n * price; this.sfx.play('coin');
    this.toast(`Bán ${n} ${RESOURCE_NAME[r]} được ${n * price} vàng`, 'good'); this.persist(); this.refresh();
  }
  addBeast(b: Beast): void {
    const s = this.save; b.owner = s.id; s.beasts.push(b);
    const d = (s.dex[b.sp] ??= { seen: 0, caught: 0 }); d.seen++; d.caught++;
    if (s.fighters.length < 2 && s.mount !== b.uid) { s.fighters.push(b.uid); this.rebuildTeam(); }
    this.marketTouched = true; this.persist(); this.checkQuest();
  }
  marketTouched = false;
  removeBeast(uid: string): void {
    this.detach(uid);
    this.save.beasts = this.save.beasts.filter((b) => b.uid !== uid);
    if (!this.save.mount && !this.save.fighters.length && this.save.beasts[0]) this.save.fighters.push(this.save.beasts[0].uid);
    this.marketTouched = true;
    this.rebuildTeam(); this.rebuildSanct(); this.persist(); this.checkQuest();
  }
  toast(m: string, k = ''): void { this.hud.toast(m, k); }
  persist(): void { writeSave(this.save); }
  refresh(): void { this.updateHud(true); this.panels.refresh(); }
  close(): void { this.panels.close(); }
  setMuted(m: boolean): void { this.muted = m; this.sfx.setMuted(m); }
  get tier(): number { return 1; }

  /* ============================== maps ============================== */
  private buildMiniBg(): HTMLCanvasElement {
    const N = 300, c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d')!, img = x.createImageData(N, N);
    const col: Record<Biome, [number, number, number]> = { town: [196, 178, 136], bamboo: [88, 150, 78], swamp: [96, 78, 116], volcano: [120, 62, 46] };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = (i / N) * HALF * 2 - HALF, wz = (j / N) * HALF * 2 - HALF, k = (j * N + i) * 4;
      const h = this.world.heightAt(wx, wz), liq = this.world.liquidAt(wx, wz);
      let c3: [number, number, number];
      if (h < -3) c3 = [70, 120, 170];
      else if (liq === 'water') c3 = [80, 160, 210]; else if (liq === 'poison') c3 = [150, 80, 200]; else if (liq === 'lava') c3 = [255, 120, 40];
      else { const b = col[this.world.biomeAt(wx, wz)]; const l = 0.8 + Math.min(0.5, Math.max(-0.2, h * 0.04)); c3 = [b[0] * l, b[1] * l, b[2] * l]; if (this.world.roadDist(wx, wz) < 1.6) c3 = [214, 196, 150]; }
      img.data[k] = c3[0]; img.data[k + 1] = c3[1]; img.data[k + 2] = c3[2]; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  private drawMini(): void {
    if (this.mode !== 'world') return;
    this.miniBg ??= this.buildMiniBg();
    const c = this.hud.mini, x = c.getContext('2d')!, W = c.width, R = 55, s = W / (R * 2);
    const N = this.miniBg.width, px = (v: number) => ((v + HALF) / (HALF * 2)) * N;
    const hx = this.hero.pos.x, hz = this.hero.pos.z;
    x.save(); x.clearRect(0, 0, W, W);
    x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#3d6e98'; x.fillRect(0, 0, W, W);
    const sp = (R * 2 * N) / (HALF * 2);
    x.imageSmoothingEnabled = false;
    x.drawImage(this.miniBg, px(hx) - sp / 2, px(hz) - sp / 2, sp, sp, 0, 0, W, W);
    const dot = (wx: number, wz: number, r: number, f: string) => { const X = W / 2 + (wx - hx) * s, Y = W / 2 + (wz - hz) * s; x.beginPath(); x.arc(X, Y, r, 0, Math.PI * 2); x.fillStyle = f; x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.stroke(); };
    for (const k of Object.keys(PORTALS) as DKey[]) dot(PORTALS[k].x, PORTALS[k].z, 6, '#c08aff');
    for (const w of this.wilds) if (!w.dead) dot(w.pos.x, w.pos.z, 3, w.aggro || w.sp.aggressive ? '#ff5a4a' : '#ffd84a');
    for (const g of this.ghosts.values()) dot(g.bb.root.position.x, g.bb.root.position.z, 3.5, '#5ae6ff');
    x.restore();
    x.save(); x.translate(W / 2, W / 2); x.rotate(Math.atan2(this.hero.vel.z, this.hero.vel.x) + Math.PI / 2 || 0);
    x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.fillStyle = '#fff6c8'; x.fill(); x.strokeStyle = '#2a1a0a'; x.lineWidth = 1.5; x.stroke(); x.restore();
  }
  drawMap(c: HTMLCanvasElement): void {
    this.miniBg ??= this.buildMiniBg();
    const x = c.getContext('2d')!, W = c.width, H = c.height, s = Math.min(W, H);
    x.fillStyle = '#2d5878'; x.fillRect(0, 0, W, H);
    const ox = (W - s) / 2, oy = (H - s) / 2, m = (v: number) => ((v + HALF) / (HALF * 2)) * s;
    x.imageSmoothingEnabled = true; x.drawImage(this.miniBg, ox, oy, s, s);
    x.font = '17px VT323, monospace'; x.textAlign = 'center';
    const label = (wx: number, wz: number, t: string, c2: string) => { x.lineWidth = 3; x.strokeStyle = 'rgba(20,12,4,.85)'; x.strokeText(t, ox + m(wx), oy + m(wz)); x.fillStyle = c2; x.fillText(t, ox + m(wx), oy + m(wz)); };
    label(0, 0, 'Vân Lâm Thành', '#ffe9a8');
    const names: Record<DKey, string> = { bamboo: 'Trúc Lâm Cốc', swamp: 'Độc Chiểu Trạch', volcano: 'Hỏa Diệm Sơn' };
    for (const k of Object.keys(PORTALS) as DKey[]) {
      const p = PORTALS[k]; label(p.x * 0.6, p.z * 0.6, names[k], '#ffffff');
      x.beginPath(); x.arc(ox + m(p.x), oy + m(p.z), 6, 0, Math.PI * 2); x.fillStyle = '#c08aff'; x.fill(); label(p.x, p.z - 6, DUN_NAME[k] + (this.save.clears[k] ? ' ✓' : ''), '#e8c8ff');
    }
    for (const g of this.ghosts.values()) { x.beginPath(); x.arc(ox + m(g.bb.root.position.x), oy + m(g.bb.root.position.z), 4, 0, Math.PI * 2); x.fillStyle = '#5ae6ff'; x.fill(); }
    const hp = this.mode === 'world' ? this.hero.pos : SPOTS.spawn;
    x.beginPath(); x.arc(ox + m(hp.x), oy + m(hp.z), 7, 0, Math.PI * 2); x.fillStyle = '#fff6c8'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#3a2008'; x.stroke();
  }

  /* ============================== input ============================== */
  private bindInput(): void {
    const typing = (e: Event) => { const t = e.target as HTMLElement; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); };
    window.addEventListener('keydown', (e) => {
      this.sfx.unlock();
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { this.panels.close(); return; }
      if (this.panels.current) { if (k === 'b' || k === 'n' || k === 'm' || k === 'i') this.panels.close(); return; }
      if (e.repeat && k !== ' ' && k !== 'j') return;
      this.keys.add(k);
      if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
      if (k === 'f') this.actF(); else if (k === 'q') this.actSkill(0); else if (k === 'e') this.actSkill(1);
      else if (k === 'r') this.toggleRide(); else if (k === 'h') this.useFruit();
      else if (k === 'i') this.menu('bag');
      else if (k === 'b') this.menu('beasts'); else if (k === 'n') this.menu('dex'); else if (k === 'm') this.menu('map');
      else if (k >= '1' && k <= '8') this.castHero(+k - 1);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('wheel', (e) => { this.zoom = THREE.MathUtils.clamp(this.zoom + Math.sign(e.deltaY) * 0.08, 0.65, 1.5); }, { passive: true });
    this.canvas.addEventListener('pointerdown', () => this.sfx.unlock());
    const pts = new Map<number, { x: number; y: number }>(); let pinch = 0;
    const spread = () => { const [a, b] = [...pts.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    this.canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = spread(); });
    this.canvas.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      const d = spread(); if (pinch > 0 && d > 0) { this.zoom = THREE.MathUtils.clamp(this.zoom * pinch / d, 0.65, 1.5); pinch = d; }
    });
    const lift = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = spread(); };
    this.canvas.addEventListener('pointerup', lift); this.canvas.addEventListener('pointercancel', lift);
    const st = this.hud.stick, knob = st.firstElementChild as HTMLElement;
    let pid = -1;
    const mv = (e: PointerEvent) => {
      const r = st.getBoundingClientRect(), R = r.width / 2;
      let dx = (e.clientX - r.left - R) / R, dz = (e.clientY - r.top - R) / R; const l = Math.hypot(dx, dz);
      if (l > 1) { dx /= l; dz /= l; }
      this.stickV.set(dx, dz); knob.style.transform = `translate(${dx * R * 0.55}px,${dz * R * 0.55}px)`;
    };
    st.addEventListener('pointerdown', (e) => { pid = e.pointerId; st.setPointerCapture(pid); this.sfx.unlock(); mv(e); });
    st.addEventListener('pointermove', (e) => { if (e.pointerId === pid) mv(e); });
    const up = (e: PointerEvent) => { if (e.pointerId !== pid) return; pid = -1; this.stickV.set(0, 0); knob.style.transform = ''; };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  }
  private touchAction(k: string, down: boolean): void {
    this.sfx.unlock();
    if (k === 'atk') { this.touchAtk = down; return; }
    if (!down) return;
    if (k.startsWith('hs')) { this.castHero(+k.slice(2)); return; }
    if (k === 'f') this.actF(); else if (k === 'q') this.actSkill(0); else if (k === 'e') this.actSkill(1); else if (k === 'r') this.toggleRide(); else if (k === 'h') this.useFruit();
  }
  menu(k: string): void {
    this.sfx.play('ui');
    if (this.panels.current === k) { this.panels.close(); return; }
    this.panels.open(k);
  }
  private toggleRide(): void {
    if (this.mode === 'duel') return;
    if (!this.mountA) { this.toast('Chưa chọn thú cưỡi — mở bảng Linh Thú (B)', 'warn'); return; }
    if (this.mountA.dead) { this.toast('Thú cưỡi đang kiệt sức', 'warn'); return; }
    this.riding = !this.riding;
    this.fx.emit(this.hero.pos.clone().setY(this.groundY(this.hero.pos.x, this.hero.pos.z) + 0.4), 30, { color: '#ffffff', color2: '#d8f0ff', speed: 3, up: 1.5, life: 0.7, size: 0.5, drag: 2, intensity: 1.2 });
    this.sfx.play('throw');
  }
  private useFruit(): void {
    if (this.save.items.qua <= 0) { this.toast('Hết Linh Quả — mua ở Tiệm Thương Nhân', 'warn'); return; }
    if (this.hero.atkCd > 0.3 && this.fruitCd > 0) return;
    this.save.items.qua--; this.fruitCd = 1.5;
    for (const u of [this.hero as Unit, ...this.liveFighters(), ...(this.mountA && !this.mountA.dead ? [this.mountA] : [])]) this.combat.heal(u, u.st.hp * 0.5);
    this.sfx.play('heal'); this.updateHud(true);
  }
  private fruitCd = 0;
  private liveFighters(): Actor[] { return this.fighters.filter((a): a is Actor => !!a && !a.dead); }
  private allies(): Unit[] {
    if (this.mode === 'duel') return [...this.liveFighters(), ...(this.mountA && !this.mountA.dead ? [this.mountA] : [])];
    return [this.hero, ...this.liveFighters()];
  }
  private foes(): Actor[] {
    if (this.mode === 'world') return this.wilds.filter((w) => !w.dead && w.aggro && this.capture?.a !== w);
    return this.enemies.filter((e) => !e.dead);
  }
  private nearestFoe(p: THREE.Vector3, r: number, pool: Actor[]): Actor | null {
    let best: Actor | null = null, bd = r;
    for (const a of pool) { if (a.dead || this.capture?.a === a) continue; const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  private heroAttack(): void {
    const h = this.hero;
    if (h.atkCd > 0 || this.mode === 'duel' || h.dead) return;
    const pool = this.mode === 'world' ? this.wilds : this.enemies;
    const cur = this.heroTarget as Actor | null;
    const t = cur && !cur.dead && cur.pos.distanceTo(h.pos) < 13 ? cur : this.nearestFoe(h.pos, 12, pool);
    h.atkCd = 0.38;
    if (!t) { this.sfx.play('shoot'); return; }
    this.heroTarget = t; t.aggro = true;
    h.face(t.pos.x - h.pos.x, t.pos.z - h.pos.z);
    this.combat.shoot(h, t, 1, '#ffe08a', 24, true);
  }
  private actSkill(i: number): void {
    const a = this.fighters[i];
    if (!a) { this.toast('Ô chiến thú trống — mở bảng Linh Thú (B)', 'warn'); return; }
    if (a.dead) { this.toast(beastName(a.beast) + ' đang kiệt sức', 'warn'); return; }
    if (a.readySkill(false) < 0) return;
    const foes = this.mode === 'world' ? this.wilds.filter((w) => !w.dead && this.capture?.a !== w) : this.foes();
    const ht = this.heroTarget as Actor | null;
    const t = ht && !ht.dead ? ht : this.nearestFoe(a.pos, 16, foes);
    const j = a.readySkill(false);
    if (j < 0) return;
    const sk = a.skills[j];
    const self = sk.kind === 'heal' || sk.kind === 'shield' || sk.kind === 'buff';
    if (!t && !self) { this.toast('Không có mục tiêu'); return; }
    if (t) { t.aggro = true; this.tg.set(a, t); }
    this.combat.cast(a, sk, a.beast.lvl, t, foes, this.allies());
    a.useSkill(j);
    this.toast(beastName(a.beast) + ': ' + sk.name, j === a.skills.length - 1 ? 'good' : '');
  }
  private castHero(i: number): void {
    const sk = HERO_SKILLS[i], h = this.hero;
    if (!sk || h.dead) return;
    if (this.mode === 'duel') { this.toast('Đấu thú: chỉ linh thú ra trận', 'warn'); return; }
    const lv = this.save.lvl;
    if (lv < sk.unlock) { this.toast(`${sk.name} — mở ở cấp ${sk.unlock}`, 'warn'); return; }
    if (this.heroCds[i] > 0 || h.stun > 0) return;
    const pool = this.mode === 'world' ? this.wilds.filter((w) => !w.dead && this.capture?.a !== w) : this.foes();
    const cur = this.heroTarget as Actor | null;
    const t = cur && !cur.dead && cur.pos.distanceTo(h.pos) < 16 ? cur : this.nearestFoe(h.pos, 14, pool);
    const self = sk.kind === 'heal' || sk.kind === 'shield' || sk.kind === 'buff';
    if (!t && !self) { this.toast('Không có mục tiêu'); return; }
    if (t) { this.heroTarget = t; t.aggro = true; h.face(t.pos.x - h.pos.x, t.pos.z - h.pos.z); h.lunge(t.pos.x - h.pos.x); } else h.lunge(0);
    if (sk.kind === 'heal') for (const u of this.allies()) { u.poison = 0; u.slow = 0; }
    this.combat.cast(h, sk, lv, t, pool, this.allies());
    this.heroCds[i] = skillCd(sk, lv);
    this.toast('Công pháp: ' + sk.name, i === HERO_SKILLS.length - 1 ? 'good' : '');
  }
  private readonly tg = new Map<Actor, Unit>();

  /* ============================== F: interact / capture ============================== */
  private actF(): void {
    if (this.capture) return;
    if (this.mode === 'dungeon' || this.mode === 'duel') {
      if (this.endT > 0) { this.endT = 0.01; }
      return;
    }
    const it = this.nearInteract();
    if (it) { this.interact(it.id); return; }
    this.tryCapture();
  }
  private nearInteract(): { id: string; label: string } | null {
    const p = this.hero.pos;
    for (const it of this.world.interacts) if (Math.hypot(it.pos.x - p.x, it.pos.z - p.z) < it.r) return it;
    return null;
  }
  private interact(id: string): void {
    this.sfx.play('ui');
    if (id.startsWith('dungeon_')) { this.panels.dungeonGate(id.slice(8) as DKey); return; }
    this.panels.open(id);
  }
  private sealTex: THREE.Texture | null = null;
  private talismanTex(): THREE.Texture {
    if (this.sealTex) return this.sealTex;
    const c = document.createElement('canvas'); c.width = 32; c.height = 48; const x = c.getContext('2d')!;
    x.fillStyle = '#f3d36a'; x.fillRect(4, 2, 24, 44); x.strokeStyle = '#8a4a10'; x.lineWidth = 2; x.strokeRect(4, 2, 24, 44);
    x.strokeStyle = '#c8261a'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(16, 6); x.lineTo(16, 42); x.moveTo(9, 12); x.lineTo(23, 12); x.moveTo(10, 20); x.quadraticCurveTo(16, 28, 22, 20); x.moveTo(9, 32); x.lineTo(23, 36); x.moveTo(23, 30); x.lineTo(9, 38); x.stroke();
    x.beginPath(); x.arc(16, 26, 4, 0, Math.PI * 2); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
    return (this.sealTex = t);
  }
  private captureChance(a: Actor, mult: number): number {
    const f = a.hp / a.st.hp;
    let c = a.sp.catchRate * mult * (1.6 - 1.4 * f) * (a.poison > 0 || a.slow > 0 || a.stun > 0 ? 1.25 : 1);
    if (f > 0.6) c *= 0.35;
    if (a.beast.shiny) c *= 0.8;
    return THREE.MathUtils.clamp(c, 0.03, 0.97);
  }
  private pickTalisman(a: Actor): { k: string; m: number } | null {
    const it = this.save.items;
    const el = a.sp.element === 'Kim' ? 'Thổ' : a.sp.element;
    const spec = ITEMS.find((d) => d.fx.t === 'catch' && d.fx.el === el && count(this.save, d.id) > 0);
    if (spec && spec.fx.t === 'catch' && !(it.phuThan > 0 && a.sp.rarity >= 4)) return { k: spec.id, m: spec.fx.m };
    if (it.phuThan > 0 && a.sp.rarity >= 4) return { k: 'phuThan', m: 3.5 };
    if (it.phuCao > 0 && a.sp.rarity >= 3) return { k: 'phuCao', m: 1.8 };
    if (it.phu > 0) return { k: 'phu', m: 1 };
    if (it.phuCao > 0) return { k: 'phuCao', m: 1.8 };
    if (it.phuThan > 0) return { k: 'phuThan', m: 3.5 };
    return null;
  }
  private tryCapture(): void {
    const a = this.nearestFoe(this.hero.pos, 9, this.wilds);
    if (!a) { this.toast('Không có linh thú hoang nào ở gần'); return; }
    const tal = this.pickTalisman(a);
    if (!tal) { this.toast('Hết Bùa Thu Phục — mua ở Tiệm Thương Nhân trong thành', 'warn'); return; }
    takeItem(this.save, tal.k);
    const chance = this.captureChance(a, tal.m);
    const seal = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.talismanTex(), transparent: true, toneMapped: false, color: new THREE.Color(1.6, 1.5, 1.2) }));
    seal.scale.set(0.6, 0.9, 1);
    seal.position.copy(this.hero.pos).setY(this.groundY(this.hero.pos.x, this.hero.pos.z) + 1.6);
    this.scene.add(seal);
    a.stun = 99; a.vel.set(0, 0, 0);
    this.capture = { a, t: 0, stage: 0, chance, ok: this.rnd() < chance, seal };
    if (tal.k === 'phuThan' && this.capture.ok) a.beast.iv = { hp: Math.max(a.beast.iv.hp, 20), atk: Math.max(a.beast.iv.atk, 20), def: Math.max(a.beast.iv.def, 20), spd: Math.max(a.beast.iv.spd, 20), crit: Math.max(a.beast.iv.crit, 20) };
    this.hero.face(a.pos.x - this.hero.pos.x, a.pos.z - this.hero.pos.z);
    this.sfx.play('throw'); this.updateHud(true);
  }
  private updateCapture(dt: number): void {
    const c = this.capture; if (!c) return;
    c.t += dt;
    const a = c.a, gy = this.groundY(a.pos.x, a.pos.z);
    const tgt = new THREE.Vector3(a.pos.x, gy + 0.9, a.pos.z + 0.1);
    if (c.stage === 0) {
      const k = Math.min(1, c.t / 0.45);
      const from = this.hero.pos.clone().setY(this.groundY(this.hero.pos.x, this.hero.pos.z) + 1.6);
      c.seal.position.lerpVectors(from, tgt, k); c.seal.position.y += Math.sin(k * Math.PI) * 2.2;
      c.seal.material.rotation = k * 12;
      this.fx.emit(c.seal.position, 2, { color: '#ffe08a', speed: 0.4, life: 0.4, size: 0.25, intensity: 2.5 });
      if (k >= 1) { c.stage = 1; c.t = 0; c.seal.material.rotation = 0; this.combat.ring(new THREE.Vector3(a.pos.x, gy + 0.05, a.pos.z), 2, '#ffe08a', 0.6); this.sfx.play('cast'); }
    } else if (c.stage === 1) {
      const k = Math.min(1, c.t / 0.55);
      a.bb.u.uDissolve.value = k; a.bb.u.uFlash.value = 0.6;
      this.fx.emit(tgt, 4, { color: '#fff3a0', color2: '#ffb84a', speed: 1.5, up: 1, life: 0.5, size: 0.3, gravity: 0, intensity: 3 });
      if (k >= 1) { c.stage = 2; c.t = 0; a.bb.root.visible = false; }
      c.seal.position.lerp(new THREE.Vector3(a.pos.x, gy + 0.45, a.pos.z), 0.15);
    } else {
      const shakes = c.ok ? 3 : 1 + Math.floor(c.chance * 3);
      const n = Math.floor(c.t / 0.6), f = (c.t % 0.6) / 0.6;
      c.seal.material.rotation = f < 0.4 ? Math.sin(f * Math.PI * 5) * 0.5 : 0;
      if (f < dt / 0.6 && n < shakes) { this.sfx.play('shake'); this.fx.emit(c.seal.position, 10, { color: '#ffe08a', speed: 2, life: 0.4, size: 0.2, intensity: 2 }); }
      if (n >= shakes) this.finishCapture();
    }
  }
  private finishCapture(): void {
    const c = this.capture!; const a = c.a;
    this.scene.remove(c.seal); c.seal.material.dispose();
    this.capture = null;
    const p = new THREE.Vector3(a.pos.x, this.groundY(a.pos.x, a.pos.z) + 0.8, a.pos.z);
    if (c.ok) {
      const b = a.beast; b.owner = this.save.id; b.xp = 0;
      this.wilds = this.wilds.filter((w) => w !== a); this.removeActor(a);
      this.addBeast(b);
      this.fx.emit(p, 120, { color: '#fff3a0', color2: b.shiny ? '#ff8af5' : '#ffb84a', speed: 7, up: 5, life: 1.3, size: 0.45, gravity: -4, shape: 1, intensity: 4.5 });
      this.combat.ring(p.clone().setY(p.y - 0.75), 4, '#ffe08a', 0.9);
      this.sfx.play('catch'); this.gainXp(10 + a.beast.lvl * 3 * a.sp.rarity);
      const rare = b.shiny || a.sp.rarity >= 4;
      if (rare) this.hud.showBanner(b.shiny ? '✦ Thu phục Dị Sắc! ✦' : 'Thu phục linh thú hiếm!', `${a.sp.name} Lv${b.lvl}`);
      this.toast(`Thu phục thành công ${a.sp.name} Lv${b.lvl}!`, 'good');
    } else {
      a.bb.root.visible = true; a.bb.u.uDissolve.value = 0; a.stun = 0; a.aggro = true; a.flash();
      this.fx.emit(p, 40, { color: '#ffd36a', color2: '#ff6a3a', speed: 6, up: 3, life: 0.6, size: 0.3, gravity: -8, intensity: 2.5 });
      this.sfx.play('fail'); this.toast(`${a.sp.name} đã phá bùa thoát ra!`, 'warn');
    }
    this.updateHud(true);
  }

  /* ============================== combat events ============================== */
  private groundY(x: number, z: number): number { return x > DUN_X - 120 ? 0 : this.world.groundY(x, z); }
  private toScreen(p: THREE.Vector3, h: number): { x: number; y: number } | null {
    this.ray.set(p.x, this.groundY(p.x, p.z) + h, p.z).project(this.camera);
    if (this.ray.z > 1) return null;
    return { x: (this.ray.x * 0.5 + 0.5) * window.innerWidth, y: (-this.ray.y * 0.5 + 0.5) * window.innerHeight };
  }
  private onHit(t: Unit, dmg: number, crit: boolean, _col: string, heal?: boolean): void {
    const s = this.toScreen(t.pos, t.height + 0.3);
    if (s) this.hud.num(s.x, s.y, (heal ? '+' : '') + Math.round(dmg), heal ? 'heal' : crit ? 'crit' : t === this.hero || t.side === 'ally' ? 'hurt' : '');
    if (heal) return;
    if (crit) this.hitStop = 0.07;
    if (t === this.hero) { this.sfx.play('hurt'); this.shakeAmt = Math.min(1, this.shakeAmt + 0.25); }
    const w = t as Actor;
    if (w.side === 'wild' && !w.aggro) {
      w.aggro = true;
      for (const o of this.wilds) if (o !== w && o.sp.id === w.sp.id && o.pos.distanceTo(w.pos) < 9) o.aggro = true;
    }
  }
  private hitStop = 0;
  private onKill(t: Unit, _by: Unit | null): void {
    if (t === this.hero) { this.heroDown(); return; }
    const a = t as Actor;
    a.deathT = 0;
    if (a.side === 'wild') this.wildDefeated(a);
    else if (a.side === 'enemy') { this.gainXp(6 + a.beast.lvl * 3, true); if (a.isBoss) this.hud.setBoss(null); }
    else { this.toast(`${beastName(a.beast)} đã kiệt sức`, 'warn'); this.reviveT.set(a, this.mode === 'world' ? 20 : 1e9); if (a === this.mountA) this.riding = false; this.setTeamHud(); }
    if (this.heroTarget === t) this.heroTarget = null;
  }
  private readonly reviveT = new Map<Actor, number>();
  private wildDefeated(a: Actor): void {
    const s = this.save, lv = a.beast.lvl, r = a.sp.rarity, bio = this.world.biomeAt(a.pos.x, a.pos.z);
    const gold = Math.round((4 + lv * 2) * (1 + (r - 1) * 0.5));
    s.gold += gold; s.res[a.sp.produce] += 1 + Math.floor(this.rnd() * 2);
    this.gainXp(8 + lv * 4 * r, true);
    const p = new THREE.Vector3(a.pos.x, this.groundY(a.pos.x, a.pos.z) + 0.6, a.pos.z);
    this.fx.emit(p, 26, { color: '#ffd84a', speed: 4, up: 4, life: 0.9, size: 0.3, gravity: -9, shape: 1, intensity: 2.5 });
    const sc = this.toScreen(a.pos, a.height);
    if (sc) this.hud.num(sc.x, sc.y - 20, `+${gold} vàng`, 'gold');
    if (this.rnd() < 0.09 + r * 0.02) {
      const tier = (this.rnd() < 0.08 * r ? 3 : this.rnd() < 0.3 ? 2 : 1) as 1 | 2 | 3;
      s.eggs.push({ id: eggId(), el: a.sp.element, tier });
      this.toast(`Nhặt được ${this.panels.eggName({ id: '', el: a.sp.element, tier } as Egg)}!`, 'good');
      this.fx.emit(p, 40, { color: '#fff3a0', color2: '#9affc8', speed: 3, up: 6, life: 1.2, size: 0.4, gravity: -6, shape: 1, intensity: 3.5 });
    }
    const mats = BIOME_MAT[bio] ?? [];
    if (mats.length && this.rnd() < 0.35) this.loot(p, mats[Math.floor(this.rnd() * mats.length)]);
    if (this.rnd() < 0.012 * r && bio === 'volcano') this.loot(p, 'vayRong');
    if (this.rnd() < 0.15) { const pool = ITEMS.filter((d) => d.price > 0 && d.rarity <= Math.min(3, r) && d.cat !== 'ruong'); this.loot(p, pool[Math.floor(this.rnd() * pool.length)].id); }
    if (this.rnd() < 0.06) this.loot(p, 'tuiVang');
    if (this.rnd() < 0.03 + r * 0.01) this.loot(p, r >= 4 ? 'ruongNgoc' : r >= 3 ? 'ruongDong' : 'ruongGo');
    if (this.rnd() < 0.025 * r) { const g = this.dropGear(Math.min(5, Math.max(1, r - 1 + (this.rnd() < 0.2 ? 1 : 0))) as Gear['rarity']); this.toast(`Nhặt được linh khí ${g.name}!`, 'good'); this.sheets.play('pickups/loot-beam', p, { width: 2.2, dur: 1.8 }); }
    this.sfx.play('coin');
  }
  private gainXp(n: number, team = false): void {
    const s = this.save;
    s.xp += n;
    while (s.xp >= xpNeed(s.lvl) * 2) {
      s.xp -= xpNeed(s.lvl) * 2; s.lvl++;
      for (const k of HERO_SKILLS) if (k.unlock === s.lvl) this.toast('Lĩnh ngộ công pháp: ' + k.name, 'good');
      this.hero.setLevel(s.lvl); this.hero.setHp(this.hero.st.hp);
      this.hud.showBanner('Thăng cấp!', `Ngự Thú Sư cấp ${s.lvl}`); this.sfx.play('level');
      this.sheets.play('ui/level-up', this.hero.pos, { width: 3, follow: (o) => o.set(this.hero.pos.x, this.groundY(this.hero.pos.x, this.hero.pos.z), this.hero.pos.z) });
      this.fx.emit(this.hero.pos.clone().setY(this.groundY(this.hero.pos.x, this.hero.pos.z) + 1), 80, { color: '#fff3a0', color2: '#ffd36a', speed: 4, up: 7, life: 1.4, size: 0.4, gravity: -3, shape: 1, intensity: 4 });
    }
    if (!team) return;
    for (const a of [...this.fighters, this.mountA]) {
      if (!a) continue;
      const b = a.beast; b.xp += Math.round(n * (a === this.mountA ? 0.5 : 0.8));
      while (b.xp >= xpNeed(b.lvl) && b.lvl < 60) {
        b.xp -= xpNeed(b.lvl); b.lvl++;
        const frac = a.hp / a.st.hp; Object.assign(a.st, stats(b)); a.setHp(a.st.hp * Math.max(frac, 0.6));
        this.toast(`${beastName(b)} lên cấp ${b.lvl}!`, 'good');
        for (const nm of a.refreshSkills()) { this.hud.showBanner('Lĩnh ngộ kỹ năng', `${beastName(b)} học được ${nm}`); this.sfx.play('level'); }
        this.sheets.play('ui/level-up', a.pos, { width: Math.max(2.6, a.height * 2), follow: (o) => o.set(a.pos.x, this.groundY(a.pos.x, a.pos.z), a.pos.z) });
        this.fx.emit(a.pos.clone().setY(this.groundY(a.pos.x, a.pos.z) + 0.8), 50, { color: '#9affc8', color2: '#fff3a0', speed: 3, up: 6, life: 1.1, size: 0.35, gravity: -3, shape: 1, intensity: 3.5 });
      }
    }
  }
  private heroDown(): void {
    if (this.mode === 'duel') return;
    if (this.mode === 'dungeon') { this.hud.showBanner('Thất bại', 'Đội của bạn đã bị đánh bại trong phụ bản'); this.sfx.play('fail'); this.exitArena(); }
    else {
      const lost = Math.floor(this.save.gold * 0.1); this.save.gold -= lost;
      this.hud.showBanner('Kiệt sức', `Bạn được đưa về Vân Lâm Thành · mất ${lost} vàng`);
      this.hero.pos.copy(SPOTS.spawn); this.snapTeam();
    }
    this.hero.dead = false; this.hero.setHp(this.hero.st.hp); this.hero.poison = 0; this.hero.invuln = 3;
    for (const w of this.wilds) w.aggro = false;
  }
  private snapTeam(): void {
    const p = this.hero.pos;
    this.fighters.forEach((a, i) => a?.pos.set(p.x + (i ? 1.6 : -1.6), 0, p.z + 1.2));
    this.mountA?.pos.set(p.x, 0, p.z + 0.6);
    this.camSnap = true;
  }
  private camSnap = true;

  /* ============================== dungeon & duel ============================== */
  startDungeon(k: DKey): void {
    if (this.mode !== 'world') return;
    if (!this.liveFighters().length) { this.toast('Cần ít nhất một chiến thú còn sức để vào phụ bản', 'warn'); return; }
    this.panels.close(); this.enterArena(new Dungeon(k));
    this.mode = 'dungeon'; this.dKey = k; this.wave = 0; this.waveT = 2.5; this.endT = 0;
    this.hud.showBanner(DUN_NAME[k], `Cấp đề nghị ${DUN_LV[k]}+ · 3 đợt quái và Trùm`);
  }
  startDuel(o: Opponent | null): void {
    if (this.mode !== 'world') return;
    const mine = [...this.fighters, this.mountA].filter((a): a is Actor => !!a);
    if (!mine.length) { this.toast('Cần có linh thú trong đội', 'warn'); return; }
    this.panels.close();
    let team = o?.team?.slice(0, 3) ?? [];
    if (!team.length) {
      const lv = Math.max(1, Math.round(mine.reduce((s2, a) => s2 + a.beast.lvl, 0) / mine.length));
      for (let i = 0; i < 3; i++) team.push(makeBeast(CATCHABLE[Math.floor(this.rnd() * CATCHABLE.length)].id, lv, this.rnd));
    }
    team = team.filter((b) => SPECIES_BY_ID[b.sp]);
    this.opp = o;
    this.enterArena(new Dungeon('arena'));
    this.mode = 'duel'; this.waveT = 3.5; this.endT = 0; this.duelT = 0; this.riding = false;
    this.hero.pos.set(DUN_X, 0, 19); this.hero.invuln = 1e9;
    mine.forEach((a, i) => { a.setHp(a.st.hp); a.dead = false; a.bb.root.visible = true; a.bb.u.uDissolve.value = 0; a.pos.set(DUN_X - 4 + i * 4, 0, 7); a.showBars(true); });
    team.forEach((b, i) => { const e = new Actor(b, 'enemy'); e.aggro = true; e.pos.set(DUN_X - 4 + i * 4, 0, -7); this.scene.add(e.bb.root); this.enemies.push(e); });
    this.hud.showBanner('Đấu Trường Linh Thú', `Đối thủ: ${o ? o.name : 'Võ sư Đấu Trường'}`);
  }
  private duelT = 0;
  private enterArena(d: Dungeon): void {
    for (const w of this.wilds) this.removeActor(w); this.wilds = [];
    this.heroTarget = null; this.combat.clear();
    this.dungeon = d; this.scene.add(d.group); this.world.group.visible = false;
    this.hero.pos.set(DUN_X, 0, 16); this.snapTeam();
    (this.scene.fog as THREE.Fog).color.copy(d.fog); (this.scene.fog as THREE.Fog).near = 40; (this.scene.fog as THREE.Fog).far = 130;
    this.scene.background = d.fog.clone();
    this.sfx.mood = 'battle'; this.updateHud(true);
  }
  private spawnWave(): void {
    const k = this.dKey; this.wave++;
    const pool = CATCHABLE.filter((s) => s.biome === k);
    const base = DUN_LV[k] + this.wave - 1;
    const add = (id: string, lv: number, ang: number, r: number, boss = false) => {
      const e = new Actor(makeBeast(id, lv, this.rnd), 'enemy', boss ? 1 : 1);
      e.aggro = true; e.pos.set(DUN_X + Math.cos(ang) * r, 0, Math.sin(ang) * r - 4);
      this.scene.add(e.bb.root); this.enemies.push(e);
      this.fx.emit(e.pos.clone().setY(0.5), 40, { color: this.dungeon!.glow, speed: 4, up: 4, life: 0.8, size: 0.4, gravity: -4, intensity: 3 });
      this.combat.ring(e.pos.clone().setY(0.05), 2.4, this.dungeon!.glow, 0.7);
      return e;
    };
    if (this.wave <= 3) {
      const n = 2 + this.wave;
      for (let i = 0; i < n; i++) add(pool[Math.floor(this.rnd() * pool.length)].id, base + (i === 0 && this.wave === 3 ? 3 : 0), -Math.PI / 2 + (i - (n - 1) / 2) * 0.55, 9);
      this.hud.setWave(`Đợt ${this.wave}/3`);
    } else {
      const b = add(BOSS[k], DUN_LV[k] + 4, -Math.PI / 2, 8, true);
      add(pool[0].id, base, -Math.PI / 2 - 0.9, 9); add(pool[1 % pool.length].id, base, -Math.PI / 2 + 0.9, 9);
      this.hud.setBoss(b.sp.name, 1); this.hud.setWave('Trùm!');
      this.hud.showBanner(b.sp.name, b.sp.desc); this.shakeAmt = 0.6; this.sfx.play('boom');
    }
  }
  private updateArena(dt: number): void {
    const alive = this.enemies.filter((e) => !e.dead).length;
    if (this.mode === 'dungeon') {
      if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) this.exitArena(); return; }
      if (this.waveT > 0) { this.waveT -= dt; if (this.waveT <= 0) this.spawnWave(); return; }
      if (alive === 0 && this.wave > 0) {
        if (this.wave < 4) { this.waveT = 3; this.toast(`Đợt ${this.wave} hoàn thành!`, 'good'); this.hud.setWave(null); }
        else this.dungeonWin();
      }
      const boss = this.enemies.find((e) => e.isBoss && !e.dead);
      if (boss) this.hud.setBoss(boss.sp.name, boss.hp / boss.st.hp);
      if (!this.liveFighters().length && this.hero.dead) this.heroDown();
    } else {
      if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) this.exitArena(); return; }
      if (this.waveT > 0) { const prev = Math.ceil(this.waveT); this.waveT -= dt; const n = Math.ceil(this.waveT); this.hud.setWave(this.waveT > 0 ? `${n}` : 'Chiến!'); if (n !== prev) this.sfx.play('ui'); return; }
      this.duelT += dt;
      const mine = this.allies() as Actor[];
      if (alive === 0 || !mine.length || this.duelT > 90) {
        const hpF = (l: Actor[]) => l.reduce((s2, a) => s2 + (a.dead ? 0 : a.hp / a.st.hp), 0);
        const win = alive === 0 || (mine.length > 0 && hpF(mine) > hpF(this.enemies));
        this.duelEnd(win);
      }
    }
  }
  private dungeonWin(): void {
    const k = this.dKey, s = this.save, first = !s.clears[k];
    s.clears[k] = (s.clears[k] ?? 0) + 1;
    const tier = ({ bamboo: 1, swamp: 2, volcano: 3 } as const)[k];
    const gold = 150 * tier * (first ? 2 : 1);
    s.gold += gold;
    const el = ({ bamboo: 'Mộc', swamp: 'Độc', volcano: 'Hỏa' } as const)[k] as Element;
    s.eggs.push({ id: eggId(), el, tier: (first || this.rnd() < 0.3 ? 3 : 2) as 2 | 3 });
    addItem(s, first ? 'ruongThien' : tier >= 3 ? 'ruongNgoc' : 'ruongDong');
    this.dropGear(Math.min(5, tier + 1 + (first ? 1 : 0)) as Gear['rarity']);
    const rk = ({ bamboo: 'linhThao', swamp: 'docDich', volcano: 'hoaTinh' } as const)[k] as Resource;
    s.res[rk] += 12 * tier; s.res.quangTinh += 2 * tier;
    this.gainXp(120 * tier, true);
    this.hud.setBoss(null); this.hud.setWave(null);
    this.hud.showBanner('Phụ Bản Chinh Phục!', `+${gold} vàng · Trứng quý · ${12 * tier} ${RESOURCE_NAME[rk]}`);
    this.sfx.play('level');
    for (let i = 0; i < 6; i++) this.combat.later(i * 0.25, () => this.fx.emit(new THREE.Vector3(DUN_X + (this.rnd() - 0.5) * 16, 4 + this.rnd() * 3, (this.rnd() - 0.5) * 16), 70, { color: '#ffe08a', color2: '#ff8af5', speed: 7, life: 1.4, size: 0.4, gravity: -4, shape: 1, intensity: 4.5 }));
    this.endT = 7; this.persist(); this.checkQuest();
    this.toast('Bấm F để rời phụ bản ngay', '');
  }
  private duelEnd(win: boolean): void {
    if (this.endT > 0) return;
    const s = this.save; s.gold += win ? 90 : 25; if (win) s.wins++; else s.losses++;
    this.hud.showBanner(win ? 'Chiến Thắng!' : 'Thất Bại', win ? '+90 vàng · Danh vọng tăng' : '+25 vàng · Hãy rèn luyện thêm');
    this.sfx.play(win ? 'level' : 'fail'); this.hud.setWave(null);
    for (const e of this.enemies) if (!e.dead && win) { e.dead = true; }
    if (this.opp) void this.net.call<{ rating: number }>('result', { opp: this.opp.id, win }).then((r) => { if (r.ok && r.rating) { s.rating = r.rating; this.toast(`Điểm đấu trường: ${Math.round(r.rating)}`); this.persist(); } });
    this.gainXp(win ? 60 : 20, true);
    this.endT = 5; this.persist(); this.checkQuest();
  }
  exitArena(): void {
    for (const e of this.enemies) this.removeActor(e); this.enemies = [];
    this.combat.clear(); this.heroTarget = null;
    if (this.dungeon) { this.scene.remove(this.dungeon.group); this.dungeon.dispose(); this.dungeon = null; }
    this.world.group.visible = true; this.scene.background = null;
    const wasDuel = this.mode === 'duel';
    this.mode = 'world'; this.hero.invuln = 2;
    if (wasDuel) this.hero.pos.set(SPOTS.arenaNpc.x, 0, SPOTS.arenaNpc.z + 3);
    else { const p = PORTALS[this.dKey]; const d = Math.hypot(p.x, p.z); this.hero.pos.set(p.x - (p.x / d) * 4, 0, p.z - (p.z / d) * 4); }
    for (const a of [...this.fighters, this.mountA]) if (a) { if (a.dead || wasDuel) { a.dead = false; a.bb.u.uDissolve.value = 0; a.bb.root.visible = true; a.setHp(a.st.hp * (wasDuel ? 1 : 0.4)); } a.showBars(false); a.poison = a.slow = a.stun = 0; this.reviveT.delete(a); }
    this.snapTeam(); this.hud.setBoss(null); this.hud.setWave(null); this.sfx.mood = 'town';
    this.setTeamHud(); this.persist(); this.updateHud(true);
  }

  /* ============================== AI ============================== */
  private moveActor(a: Actor, tx: number, tz: number, spd: number, dt: number, stopAt = 0): number {
    const dx = tx - a.pos.x, dz = tz - a.pos.z, d = Math.hypot(dx, dz);
    if (d <= stopAt + 0.05) { a.vel.multiplyScalar(Math.max(0, 1 - dt * 10)); return d; }
    const v = Math.min(spd, (d - stopAt) * 4);
    a.vel.x += ((dx / d) * v - a.vel.x) * Math.min(1, dt * 8); a.vel.z += ((dz / d) * v - a.vel.z) * Math.min(1, dt * 8);
    a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt;
    if (this.mode === 'world') {
      const liq = this.world.liquidAt(a.pos.x, a.pos.z);
      if (liq === 'lava' && a.sp.mount?.terrain !== 'lava' && !a.sp.fly && a.side !== 'ally') { a.pos.x -= a.vel.x * dt; a.pos.z -= a.vel.z * dt; a.vel.set(0, 0, 0); }
      this.world.resolve(a.pos, a.radius * 0.6);
    } else this.dungeon?.resolve(a.pos, a.radius * 0.6);
    return d;
  }
  private fight(a: Actor, foes: Unit[], allies: Unit[], dt: number, autoSkill: boolean, seek: number): boolean {
    if (a.stun > 0) { a.vel.multiplyScalar(0.8); return true; }
    let t = this.tg.get(a) ?? null;
    if (!t || !t.alive || (t as Actor).dead || !foes.includes(t) || Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z) > seek * 1.6) {
      t = null; let bd = seek;
      for (const f of foes) { const d = Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z); if (d < bd) { bd = d; t = f; } }
      if (t) this.tg.set(a, t); else this.tg.delete(a);
    }
    if (!t) return false;
    const range = (a.sp.ranged ? a.sp.range : a.sp.range) + t.radius * 0.6;
    const d = this.moveActor(a, t.pos.x, t.pos.z, a.moveSpeed(), dt, range * 0.85);
    if (d < range + 0.3) {
      a.vel.x *= 0.85; a.vel.z *= 0.85;
      a.bb.setFacing(t.pos.x - a.pos.x);
      if (a.atkCd <= 0) { this.combat.basic(a, t, a.sp.ranged); a.atkCd = 1 / (a.sp.attackRate * (a.beast.passive === 'toc' ? 1.12 : 1)); }
    }
    if (d < range + 5) {
      const j = autoSkill || a.side === 'ally' ? a.readySkill(true) : -1;
      if (j >= 0) {
        const sk = a.skills[j];
        if (sk.kind === 'heal' && !allies.some((u) => u.alive && u.hp < u.st.hp * 0.75)) { /* hold heal */ }
        else { this.combat.cast(a, sk, a.isBoss ? 30 : a.beast.lvl, t, foes, allies); a.useSkill(j, a.isBoss ? 1 : 1.25); }
      }
    }
    return true;
  }
  private follow(a: Actor, slot: number, dt: number): void {
    const h = this.hero, back = this.riding ? 2.2 : 1.6;
    const fx = h.pos.x + (slot === 0 ? -1.6 : slot === 1 ? 1.6 : 0), fz = h.pos.z + back + (slot === 2 ? 0.8 : 0);
    const d = Math.hypot(fx - a.pos.x, fz - a.pos.z);
    if (d > 28) { a.pos.set(fx, 0, fz); return; }
    const spd = Math.max(a.moveSpeed(), this.heroSpeed() * 1.15) * (d > 6 ? 1.35 : 1);
    this.moveActor(a, fx, fz, spd, dt, 0.4);
  }
  private heroSpeed(): number { const m = this.riding && this.mountA ? this.mountA : null; return this.hero.st.spd * (m ? m.sp.mount!.speed * (1 + m.beast.lvl * 0.004) : 1); }
  private updateAllies(dt: number): void {
    const foes = this.foes(), allies = this.allies();
    const tick = (a: Actor) => { a.atkCd -= dt; a.tickCds(dt); this.combat.tickStatus(a, dt); if (a.beast.passive === 'hoi' && !a.dead) a.setHp(a.hp + a.st.hp * 0.01 * dt); };
    this.fighters.forEach((a, i) => {
      if (!a) return; tick(a);
      if (a.dead) { this.deathFx(a, dt); return; }
      const ht = this.heroTarget as Actor | null;
      if (ht && !ht.dead && foes.includes(ht) && this.mode !== 'duel') this.tg.set(a, ht);
      const engaged = this.fight(a, foes, allies, dt, this.mode === 'duel', this.mode === 'world' ? 11 : 40);
      if (!engaged && this.mode !== 'duel') this.follow(a, i, dt);
      if (engaged && this.mode === 'world' && a.pos.distanceTo(this.hero.pos) > 18) { this.tg.delete(a); this.follow(a, i, dt); }
    });
    const m = this.mountA;
    if (m) {
      tick(m);
      if (m.dead) this.deathFx(m, dt);
      else if (this.mode === 'duel') this.fight(m, foes, allies, dt, true, 40);
      else if (this.riding) { m.pos.copy(this.hero.pos); m.vel.copy(this.hero.vel); m.bb.facing = this.hero.vel.x < -0.1 ? -1 : this.hero.vel.x > 0.1 ? 1 : m.bb.facing; }
      else this.follow(m, 2, dt);
    }
    for (const [a, t] of this.reviveT) {
      const nt = t - dt; this.reviveT.set(a, nt);
      if (nt <= 0 && this.mode === 'world') { this.reviveT.delete(a); a.dead = false; a.bb.root.visible = true; a.bb.u.uDissolve.value = 0; a.setHp(a.st.hp * 0.4); a.pos.copy(this.hero.pos).add(new THREE.Vector3(0, 0, 1.5)); this.toast(`${beastName(a.beast)} đã hồi phục`); this.setTeamHud(); }
    }
  }
  private deathFx(a: Actor, dt: number): void {
    if (!a.bb.root.visible) return;
    a.deathT += dt; a.bb.u.uDissolve.value = Math.min(1, a.deathT * 1.2);
    if (a.deathT > 0.9) a.bb.root.visible = false;
  }
  private updateEnemies(dt: number): void {
    const targets = this.allies();
    for (const e of this.enemies) {
      e.atkCd -= dt; e.tickCds(dt); this.combat.tickStatus(e, dt);
      if (e.dead) { this.deathFx(e, dt); continue; }
      if (this.waveT > 0 && this.mode === 'duel') continue;
      if (this.endT > 0) continue;
      this.fight(e, targets, this.enemies.filter((x) => !x.dead), dt, true, 60);
    }
  }
  private updateWilds(dt: number): void {
    const h = this.hero, inTown = Math.hypot(h.pos.x, h.pos.z) < TOWN_R;
    const targets = this.allies();
    for (const w of this.wilds) {
      w.atkCd -= dt; w.tickCds(dt); this.combat.tickStatus(w, dt);
      if (w.dead) { this.deathFx(w, dt); continue; }
      if (this.capture?.a === w) continue;
      const dh = Math.hypot(h.pos.x - w.pos.x, h.pos.z - w.pos.z);
      if (!w.aggro && w.sp.aggressive && dh < 6.5 && !inTown && h.invuln <= 0) w.aggro = true;
      if (w.aggro) {
        const leash = Math.hypot(w.pos.x - w.home.x, w.pos.z - w.home.z);
        if (leash > 26 || inTown || (h.invuln > 0 && h.invuln < 100)) { w.aggro = false; w.setHp(w.st.hp); this.tg.delete(w); continue; }
        this.fight(w, targets, [], dt, w.sp.rarity >= 3, 14);
      } else {
        w.wanderT -= dt;
        if (w.wanderT <= 0) { w.wanderT = 2.5 + this.rnd() * 4; const a = this.rnd() * Math.PI * 2, r = this.rnd() * 5; w.wanderTo.set(w.home.x + Math.cos(a) * r, 0, w.home.z + Math.sin(a) * r); if (this.rnd() < 0.35) w.wanderTo.copy(w.pos); }
        this.moveActor(w, w.wanderTo.x, w.wanderTo.z, w.moveSpeed() * 0.35, dt, 0.2);
        if (w.hp < w.st.hp) w.setHp(w.hp + w.st.hp * 0.02 * dt);
      }
    }
    for (let i = this.wilds.length - 1; i >= 0; i--) {
      const w = this.wilds[i];
      const far = Math.hypot(h.pos.x - w.pos.x, h.pos.z - w.pos.z) > 62;
      if ((w.dead && !w.bb.root.visible) || (far && !w.aggro)) { this.wilds.splice(i, 1); this.tg.delete(w); this.removeActor(w); }
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.wilds.length < 18) { this.spawnT = 0.35; this.trySpawn(); }
  }
  private trySpawn(): void {
    const h = this.hero.pos, a = this.rnd() * Math.PI * 2, r = 20 + this.rnd() * 22;
    const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
    if (Math.hypot(x, z) < TOWN_R + 5 || Math.hypot(x, z) > 132) return;
    const b = this.world.biomeAt(x, z); if (b === 'town') return;
    if (this.world.liquidAt(x, z) || this.world.heightAt(x, z) < -0.1) return;
    const night = this.daylight() < 0.35;
    const pool = CATCHABLE.filter((s) => s.biome === b);
    const w = pool.map((s) => Math.pow(1 / s.rarity, this.lureT > 0 ? 0.4 : 1.5) * (night && s.element === 'Quang' ? 3 : 1));
    let k = this.rnd() * w.reduce((p, c) => p + c, 0), sp = pool[0];
    for (let i = 0; i < pool.length; i++) { k -= w[i]; if (k <= 0) { sp = pool[i]; break; } }
    const lv = Math.max(1, this.world.levelAt(x, z) + Math.floor(this.rnd() * 3) - 1);
    const n = sp.aggressive && this.rnd() < 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const bst = makeBeast(sp.id, lv, this.rnd);
      const act = new Actor(bst, 'wild');
      act.pos.set(x + i * 1.6, 0, z + i * 0.8); act.home.copy(act.pos); act.wanderT = this.rnd() * 3;
      this.world.resolve(act.pos, act.radius);
      act.bb.u.uDissolve.value = 1; act.deathT = -1;
      this.scene.add(act.bb.root); this.wilds.push(act);
      const d = (this.save.dex[sp.id] ??= { seen: 0, caught: 0 }); d.seen++;
      if (bst.shiny) this.toast(`✦ Cảm nhận được linh khí dị sắc gần đây... (${sp.name})`, 'good');
    }
  }

  /* ============================== hero ============================== */
  private toastCd = 0;
  private updateHero(dt: number): void {
    const h = this.hero;
    h.atkCd -= dt; for (let i = 0; i < this.heroCds.length; i++) this.heroCds[i] -= dt; this.fruitCd -= dt; this.speedT = Math.max(0, this.speedT - dt); this.lureT = Math.max(0, this.lureT - dt); this.combat.tickStatus(h, dt);
    let ix = 0, iz = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) iz -= 1; if (k.has('s') || k.has('arrowdown')) iz += 1;
    if (k.has('a') || k.has('arrowleft')) ix -= 1; if (k.has('d') || k.has('arrowright')) ix += 1;
    ix += this.stickV.x; iz += this.stickV.y;
    const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
    if (this.panels.current || this.capture || h.stun > 0 || (this.mode === 'duel')) { ix = 0; iz = 0; }
    if (k.has(' ') || k.has('j') || this.touchAtk) this.heroAttack();
    const m = this.riding && this.mountA && !this.mountA.dead ? this.mountA : null;
    let spd = this.heroSpeed() * (h.slow > 0 ? 0.6 : 1) * (this.speedT > 0 ? 1.4 : 1);
    const terr = m?.sp.mount?.terrain ?? null;
    if (this.mode === 'world') {
      const nx = h.pos.x + ix * spd * dt * 2, nz = h.pos.z + iz * spd * dt * 2;
      const liq = this.world.liquidAt(nx, nz);
      if (liq === 'lava' && terr !== 'lava' && terr !== 'fly') { ix = 0; iz = 0; if (this.toastCd <= 0) { this.toast('Dung nham! Cần thú cưỡi hệ Hỏa hoặc biết bay', 'warn'); this.toastCd = 3; } }
      else if (terr !== 'fly' && this.world.slopeBlocked(nx, nz, this.world.groundY(h.pos.x, h.pos.z))) { ix = 0; iz = 0; if (this.toastCd <= 0) { this.toast('Vách đá quá dốc — cần thú cưỡi biết bay', 'warn'); this.toastCd = 3; } }
      const here = this.world.liquidAt(h.pos.x, h.pos.z);
      if ((here === 'water' || here === 'poison') && terr !== 'water' && terr !== 'fly') {
        spd *= 0.55;
        if (here === 'poison' && h.invuln <= 0) { h.setHp(h.hp - h.st.hp * 0.04 * dt); if (this.toastCd <= 0) { this.toast('Nước độc ăn mòn! Cưỡi thú hệ Thủy để lội qua', 'warn'); this.toastCd = 4; } if (h.hp <= 0) this.heroDown(); }
      }
    }
    this.toastCd -= dt;
    h.vel.x += (ix * spd - h.vel.x) * Math.min(1, dt * 12); h.vel.z += (iz * spd - h.vel.z) * Math.min(1, dt * 12);
    h.pos.x += h.vel.x * dt; h.pos.z += h.vel.z * dt;
    if (this.mode === 'world') this.world.resolve(h.pos, h.radius); else this.dungeon?.resolve(h.pos, h.radius);
    if (l > 0.1 && !this.capture) h.face(ix, iz);
    h.riding = m ? m.bb.height * 0.55 + m.fly : 0;
    if (h.hp < h.st.hp && !this.foes().length) h.setHp(h.hp + h.st.hp * 0.015 * dt);
    if (Math.hypot(h.vel.x, h.vel.z) > 1 && Math.floor(h.phase / Math.PI) !== Math.floor((h.phase - dt * 6) / Math.PI) && !m) this.sfx.play('step');
    if (m && Math.hypot(h.vel.x, h.vel.z) > 3 && this.frame % 3 === 0) this.fx.emit(new THREE.Vector3(h.pos.x, this.groundY(h.pos.x, h.pos.z) + 0.2 + m.fly, h.pos.z + 0.3), 1, { color: terr === 'lava' ? '#ff8a3a' : terr === 'water' ? '#8fd8ff' : terr === 'fly' ? '#e8f4ff' : '#d8c8a0', speed: 0.8, up: 0.8, life: 0.6, size: 0.35, drag: 2, intensity: terr === 'lava' ? 2.5 : 0.9 });
    if (m && Math.hypot(h.vel.x, h.vel.z) > 3 && this.frame % 7 === 0) this.fx.emit(new THREE.Vector3(h.pos.x - h.vel.x * 0.06, this.groundY(h.pos.x, h.pos.z) + 0.6 + m.fly, h.pos.z), 2, { color: m.sp.color, color2: '#fff6d0', speed: 0.5, up: 0.6, life: 0.9, size: 0.22, gravity: 0.4, shape: 1, intensity: 2.2 });
  }

  /* ============================== net ============================== */
  private async netTick(): Promise<void> {
    const s = this.save, f = this.beast(s.fighters[0] ?? null);
    const p = this.mode === 'world' ? this.hero.pos : SPOTS.arena;
    const r = await this.net.call<{ players: Presence[]; inbox: InboxMsg[] }>('presence', { x: +p.x.toFixed(1), z: +p.z.toFixed(1), hero: s.hero, pet: f?.sp ?? '', shiny: !!f?.shiny, lvl: s.lvl });
    this.hud.setNet(this.net.online && r.ok, r.players?.length ?? 0);
    if (!r.ok) return;
    const seen = new Set<string>();
    for (const pl of r.players ?? []) {
      seen.add(pl.id);
      let g = this.ghosts.get(pl.id);
      if (!g) {
        const key = (pl.hero === 'hero_nu' ? 'hero_nu' : 'hero_nam') + '/south';
        const bb = new Billboard(sprite(key), 1.75, { outline: true, glow: '#7ae8ff' }); bb.u.uGlowAmt.value = 0.5;
        const pet = SPECIES_BY_ID[pl.pet] ? new Billboard(sprite(pl.pet), SPECIES_BY_ID[pl.pet].size * 0.85, { outline: true, glow: pl.shiny ? '#ffffff' : '#7ae8ff' }) : null;
        if (pet && pl.shiny) pet.u.uShiny.value = 1;
        const lt = labelTexture(pl.name, `Lv${pl.lvl}`, '#9af0ff');
        const label = new THREE.Mesh(new THREE.PlaneGeometry(lt.w * 0.32, 0.32), new THREE.MeshBasicMaterial({ map: lt.tex, transparent: true, depthTest: false, toneMapped: false }));
        label.position.y = 2.2; label.rotation.x = -0.9; label.renderOrder = 21; bb.root.add(label);
        bb.root.position.set(pl.x, this.world.groundY(pl.x, pl.z), pl.z);
        this.scene.add(bb.root); if (pet) { pet.root.position.copy(bb.root.position); this.scene.add(pet.root); }
        g = { bb, pet, label, to: new THREE.Vector3(pl.x, 0, pl.z), p: pl };
        this.ghosts.set(pl.id, g);
      }
      g.to.set(pl.x, 0, pl.z); g.p = pl;
    }
    for (const [id, g] of this.ghosts) if (!seen.has(id)) { this.scene.remove(g.bb.root); if (g.pet) { this.scene.remove(g.pet.root); g.pet.dispose(); } g.bb.dispose(); this.ghosts.delete(id); }
    for (const m of r.inbox ?? []) {
      if (m.kind === 'sold') { s.gold += m.gold ?? 0; this.toast(`${m.buyer ?? 'Người chơi'} đã mua ${SPECIES_BY_ID[m.sp ?? '']?.name ?? 'linh thú'} của bạn · +${m.gold} vàng`, 'good'); this.sfx.play('coin'); this.persist(); }
      else if (m.kind === 'duel') this.toast(`${m.by ?? 'Người chơi'} đã khiêu chiến đội phòng thủ của bạn — ${m.win ? 'bạn thua' : 'bạn thắng'}`, '');
    }
  }
  private updateGhosts(dt: number): void {
    for (const g of this.ghosts.values()) {
      const r = g.bb.root.position, dx = g.to.x - r.x, dz = g.to.z - r.z, d = Math.hypot(dx, dz);
      const k = Math.min(1, dt * 3);
      r.x += dx * k; r.z += dz * k; r.y = this.world.groundY(r.x, r.z);
      g.bb.setFacing(dx); g.bb.animate(dt, d > 0.2 ? 2 : 0, this.elapsed * 6);
      if (g.pet) { const pr = g.pet.root.position; pr.x += (r.x - 1.4 - pr.x) * dt * 2; pr.z += (r.z + 1 - pr.z) * dt * 2; pr.y = this.world.groundY(pr.x, pr.z); g.pet.setFacing(dx); g.pet.animate(dt, d > 0.2 ? 2 : 0, this.elapsed * 5); }
    }
  }

  /* ============================== world time & camera ============================== */
  daylight(): number { return THREE.MathUtils.clamp(Math.sin((this.time - 0.25) * Math.PI * 2) * 0.75 + 0.55, 0, 1); }
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private updateEnv(dt: number): void {
    this.time = (this.time + dt / 420) % 1;
    const day = this.mode === 'world' ? this.daylight() : 0.85;
    const hp = this.hero.pos;
    const ang = (this.time - 0.25) * Math.PI * 2;
    this.sun.position.set(hp.x + Math.cos(ang) * 40 - 15, 34 + Math.max(0, Math.sin(ang)) * 30, hp.z + 26);
    this.sun.target.position.set(hp.x, 0, hp.z);
    const warm = 1 - Math.min(1, Math.abs(Math.sin(ang)) * 1.6);
    this.sun.color.setRGB(1, 0.95 - warm * 0.25, 0.86 - warm * 0.45);
    this.sun.intensity = 0.35 + day * 2.9;
    this.hemi.intensity = 0.5 + day * 0.75;
    this.hemi.color.setRGB(0.55 + day * 0.3, 0.62 + day * 0.28, 0.85 + day * 0.1);
    if (this.mode === 'world') {
      this.world.update(day);
      const f = this.scene.fog as THREE.Fog;
      f.color.setRGB(0.18 + day * 0.56, 0.22 + day * 0.63, 0.36 + day * 0.58); f.near = 70; f.far = 230;
      const sec = Math.floor(((this.time * 24 + 1) % 24) / 2);
      this.hud.setClock(`Giờ ${HOURS[sec]} · ${day > 0.5 ? 'Ngày' : 'Đêm'}`);
    }
    const am = this.ambient.material as THREE.ShaderMaterial;
    am.uniforms.uC.value.set(hp.x, this.groundY(hp.x, hp.z), hp.z);
    am.uniforms.uI.value = this.mode === 'world' ? 0.25 + (1 - day) * 1.1 : 0.7;
  }
  private updateCamera(dt: number): void {
    const h = this.hero, gy = this.groundY(h.pos.x, h.pos.z);
    const duel = this.mode === 'duel';
    const dist = (duel ? 30 : 21) * this.zoom + (this.riding ? 2.5 : 0), pitch = THREE.MathUtils.degToRad(50);
    const look = duel ? new THREE.Vector3(DUN_X, 1, 9) : new THREE.Vector3(h.pos.x + h.vel.x * 0.25, gy + 1, h.pos.z + h.vel.z * 0.2);
    const pos = look.clone().add(new THREE.Vector3(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist));
    const k = this.camSnap ? 1 : 1 - Math.exp(-dt * 5);
    this.camLook.lerp(look, k); this.camPos.lerp(pos, k); this.camSnap = false;
    this.camera.position.copy(this.camPos);
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt * this.shakeAmt * 0.6, t = this.elapsed * 40;
      this.camera.position.x += Math.sin(t * 1.3) * s; this.camera.position.y += Math.sin(t * 1.7 + 1) * s; this.camera.position.z += Math.sin(t * 1.1 + 2) * s * 0.5;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    }
    this.camera.lookAt(this.camLook);
  }

  /* ============================== HUD & quests ============================== */
  private updateHud(full = false): void {
    const s = this.save, h = this.hero;
    this.hud.setHero(s.name, s.lvl, h.hp / h.st.hp, s.xp / (xpNeed(s.lvl) * 2));
    for (let i = 0; i < HERO_SKILLS.length; i++) { const s = HERO_SKILLS[i]; this.heroCdFrac[i] = this.save.lvl < s.unlock ? -1 : Math.max(0, this.heroCds[i]) / skillCd(s, this.save.lvl); }
    this.hud.updateHeroSkills(this.heroCdFrac, this.mode === 'duel');
    this.hud.updateTeam([this.mountA, ...this.fighters].map((a) => a ? { hp: a.hp / a.st.hp, cd: a === this.mountA ? 0 : a.cdFrac(), fainted: a.dead } : { hp: 0, cd: 0, fainted: false }));
    if (!full && this.frame % 6 !== 0) return;
    this.hud.setItems(s.gold, s.items.phu + s.items.phuCao + s.items.phuThan, s.items.qua);
    this.hud.setRes(s.res);
    if (this.mode === 'world') {
      const z = this.world.zoneName(h.pos.x, h.pos.z), safe = Math.hypot(h.pos.x, h.pos.z) < TOWN_R;
      const lv = `Linh thú Lv ${this.world.levelAt(h.pos.x, h.pos.z)}–${this.world.levelAt(h.pos.x, h.pos.z) + 2}`;
      const key = z + safe;
      if (key !== this.zoneKey) { if (this.zoneKey) this.hud.showBanner(z, safe ? 'Khu an toàn · giao dịch tự do' : lv); this.zoneKey = key; this.sfx.mood = safe ? 'town' : 'wild'; }
      this.hud.setZone(z, lv, safe);
    } else this.hud.setZone(this.mode === 'duel' ? 'Đấu Trường Linh Thú' : DUN_NAME[this.dKey], this.mode === 'duel' ? 'Linh thú tự chiến đấu · Q/E không dùng' : `Phụ bản · Lv ${DUN_LV[this.dKey]}+`, false);
    let prompt: string | null = null;
    if (this.mode === 'world' && !this.capture) {
      const it = this.nearInteract();
      if (it) prompt = `<kbd>F</kbd> ${it.label}`;
      else {
        const w = this.nearestFoe(h.pos, 9, this.wilds);
        if (w) { const tal = this.pickTalisman(w); const c = tal ? Math.round(this.captureChance(w, tal.m) * 100) : 0; prompt = tal ? `<kbd>F</kbd> Thu phục ${w.sp.name} · ${c}%` : `Hết Bùa Thu Phục`; }
      }
    } else if (this.endT > 0) prompt = '<kbd>F</kbd> Rời khỏi';
    this.hud.setPrompt(prompt);
  }
  private checkQuest(): void {
    const s = this.save;
    const done = [
      () => s.beasts.length > 2 || s.dex && Object.values(s.dex).some((d) => d.caught > 0 && s.beasts.length > 2),
      () => s.sanct.length > 0,
      () => s.incub.length > 0 || s.beasts.length > 4,
      () => !!s.clears.bamboo,
      () => s.wins > 0,
      () => this.marketTouched,
      () => !!(s.clears.bamboo && s.clears.swamp && s.clears.volcano),
    ];
    let changed = false;
    while (s.tutorial < QUESTS.length && done[s.tutorial]()) { s.tutorial++; changed = true; this.sfx.play('level'); this.toast('Hoàn thành nhiệm vụ! +100 vàng', 'good'); s.gold += 100; }
    if (changed) this.persist();
    const q = QUESTS[s.tutorial];
    this.hud.setQuest(q ? q[0] : 'Linh Giới đã thuộc về bạn', q ? q[1] : 'Tiếp tục săn dị sắc, leo hạng Đấu Trường và giao thương.');
  }
  private applyOffline(): void {
    const p = this.sanctPending(), tot = Object.values(p).reduce((a, c) => a + c, 0);
    if (tot > 0) this.toast(`Linh Thú Viên đã sản xuất ${tot} tài nguyên khi bạn vắng mặt`, 'good');
    this.checkQuest();
    this.hud.showBanner('Linh Thú Kỳ Đàm', 'Vân Lâm Thành · Khu an toàn');
  }

  /* ============================== loop ============================== */
  private onResize(): void {
    const w = window.innerWidth, h = window.innerHeight, pr = Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 50 : 34; this.camera.updateProjectionMatrix();
    this.post.setSize(w, h, pr); this.fx.setScale(h * pr);
  }
  private loop(t: number): void {
    requestAnimationFrame(this.loopFn);
    const raw = t - this.last;
    if (raw < 1000 / this.fpsCap - 2) return;
    let dt = Math.min(0.05, raw / 1000); this.last = t;
    this.adaptQuality(raw);
    this.fps = this.fps * 0.95 + (1000 / Math.max(raw, 1)) * 0.05;
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.15; }
    this.renderer.info.reset(); this.frame++; this.elapsed += dt; globalTime.value = this.elapsed;
    this.update(dt);
    if (this.frame % (this.lowEnd ? 3 : 2) === 0) this.renderer.shadowMap.needsUpdate = true;
    this.post.render(dt, this.scene, this.camera);
  }

  /** Lower the internal resolution when frames run long; raise it back once there is headroom. */
  private adaptQuality(raw: number): void {
    this.frameMs += (Math.min(raw, 100) - this.frameMs) * 0.05;
    this.scaleTimer += raw / 1000;
    if (this.scaleTimer < 1.5) return;
    this.scaleTimer = 0;
    const budget = 1000 / this.fpsCap;
    const next = this.frameMs > budget * 1.25 ? this.renderScale - 0.1 : this.frameMs < budget * 1.05 ? this.renderScale + 0.05 : this.renderScale;
    const clamped = Math.min(1, Math.max(0.6, next));
    if (Math.abs(clamped - this.renderScale) > 0.01) { this.renderScale = clamped; this.onResize(); }
  }

  setFpsCap(n: number): void { this.fpsCap = n; localStorage.setItem('ltkd:fps', String(n)); }
  fps = 60;
  update(dt: number): void {
    this.updateHero(dt);
    if (this.mode === 'world') { this.updateWilds(dt); this.updateGhosts(dt); } else { this.updateEnemies(dt); this.updateArena(dt); }
    this.updateAllies(dt);
    this.updateCapture(dt);
    const sync = (a: Actor) => { if (a.bb.u.uDissolve.value > 0 && !a.dead && this.capture?.a !== a) a.bb.u.uDissolve.value = Math.max(0, a.bb.u.uDissolve.value - dt * 1.6); a.sync(dt, this.groundY(a.pos.x, a.pos.z)); };
    for (const a of this.wilds) sync(a);
    for (const a of this.enemies) sync(a);
    for (const a of this.fighters) if (a) sync(a);
    const rideNow = this.riding && !!this.mountA && !this.mountA.dead;
    if (this.mountA && !!this.mountA.ride !== rideNow && !this.mountA.setRider(rideNow ? this.hero.key : null) && rideNow) this.riding = false;
    if (this.mountA) { if (rideNow && this.hero.atkT > 0.36) this.mountA.bb.lunge(); sync(this.mountA); }
    for (const a of this.sanctA) {
      a.wanderT -= dt;
      if (a.wanderT <= 0) { a.wanderT = 2 + this.rnd() * 4; a.wanderTo.set(SANCT_BOX.x0 + 1 + this.rnd() * (SANCT_BOX.x1 - SANCT_BOX.x0 - 2), 0, SANCT_BOX.z0 + 1 + this.rnd() * (SANCT_BOX.z1 - SANCT_BOX.z0 - 2)); }
      const dx = a.wanderTo.x - a.pos.x, dz = a.wanderTo.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.2) { a.vel.set((dx / d) * 1.4, 0, (dz / d) * 1.4); a.pos.addScaledVector(a.vel, dt); } else a.vel.set(0, 0, 0);
      a.sync(dt, this.world.groundY(a.pos.x, a.pos.z));
      if (this.mode === 'world' && this.rnd() < dt * 0.25) this.fx.emit(new THREE.Vector3(a.pos.x, this.world.groundY(a.pos.x, a.pos.z) + a.height + 0.3, a.pos.z), 6, { color: RESOURCE_COLOR_OF(a), speed: 0.6, up: 1.6, life: 1.2, size: 0.3, gravity: 0, shape: 1, intensity: 2.5 });
    }
    for (const n of this.npcs) n.animate(dt, 0, this.elapsed * 2);
    const h = this.hero;
    h.sync(dt, this.groundY(h.pos.x, h.pos.z));
    const blink = h.invuln > 0 && h.invuln < 100 ? Math.floor(this.elapsed * 12) % 2 === 0 : true;
    h.bb.mesh.visible = blink && !this.mountA?.ride;
    if (this.mountA?.ride) this.mountA.bb.mesh.visible = blink;
    const ht = this.heroTarget as Actor | null;
    if (ht && !ht.dead && this.mode !== 'duel') { this.targetRing.visible = true; this.targetRing.position.set(ht.pos.x, this.groundY(ht.pos.x, ht.pos.z) + 0.06, ht.pos.z); const s = ht.radius * 1.8 * (1 + Math.sin(this.elapsed * 6) * 0.06); this.targetRing.scale.setScalar(s); } else this.targetRing.visible = false;
    if (this.hero.hp <= 0 && !this.hero.dead && this.mode !== 'duel') { this.hero.dead = true; this.heroDown(); }
    this.combat.update(dt);
    this.sheets.update(dt);
    this.vfx.update(dt);
    this.fx.update(dt);
    this.updateEnv(dt);
    this.updateCamera(dt);
    this.updateHud();
    this.hud.tick(dt);
    this.sfx.tick();
    this.netT -= dt; if (this.netT <= 0) { this.netT = 3; void this.netTick(); }
    this.miniT -= dt; if (this.miniT <= 0) { this.miniT = 0.2; this.drawMini(); if (this.panels.current === 'incubator') this.panels.tickIncub(); }
    this.saveT -= dt; if (this.saveT <= 0) { this.saveT = 10; this.persist(); this.checkQuest(); }
    if (this.prevHp > 0.3 && h.hp / h.st.hp <= 0.3 && this.mode !== 'duel') this.toast('Máu thấp! Bấm H để dùng Linh Quả', 'warn');
    this.prevHp = h.hp / h.st.hp;
  }

  /* ============================== test hooks ============================== */
  private installHooks(): void {
    const self = this;
    (window as unknown as { __THREE_GAME_DIAGNOSTICS__: unknown }).__THREE_GAME_DIAGNOSTICS__ = { get frame() { return self.frame; }, player: { position: this.hero.pos }, get mode() { return self.mode; } };
    (window as unknown as { __ltkd: unknown }).__ltkd = {
      game: this,
      state: () => ({ mode: this.mode, x: +this.hero.pos.x.toFixed(2), z: +this.hero.pos.z.toFixed(2), hp: Math.round(this.hero.hp), lvl: this.save.lvl, gold: this.save.gold, beasts: this.save.beasts.length, wilds: this.wilds.filter((w) => !w.dead).length, enemies: this.enemies.filter((e) => !e.dead).length, riding: this.riding, wave: this.wave, fps: Math.round(this.fps), calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles }),
      tp: (x: number, z: number) => { this.hero.pos.set(x, 0, z); this.snapTeam(); },
      ride: (id: string) => { if (this.riding) this.toggleRide(); this.setMount(null); const b = makeBeast(id, 10, this.rnd); this.save.beasts.push(b); this.setMount(b.uid); if (this.save.mount === b.uid) this.toggleRide(); return { riding: this.riding, mount: this.save.mount ? this.beast(this.save.mount)?.sp ?? null : null }; },
      setTime: (t: number) => { this.time = t; },
      dungeon: (k: DKey) => this.startDungeon(k),
      duel: () => this.startDuel(null),
      spawn: (id: string, lv = 3) => { const a = new Actor(makeBeast(id, lv, this.rnd), 'wild'); a.pos.set(this.hero.pos.x + 4, 0, this.hero.pos.z - 2); a.home.copy(a.pos); this.scene.add(a.bb.root); this.wilds.push(a); return a; },
    };
  }
  dispose(): void { this.renderer.dispose(); }
}
const RESOURCE_COLOR_OF = (a: Actor): string => ({ linhThao: '#6fe38a', thuyChau: '#5cc4ff', hoaTinh: '#ff8a3a', khoangThach: '#d8b27a', phongVu: '#9ff7de', docDich: '#c86bff', quangTinh: '#fff09a' })[a.sp.produce];
void value; void SPECIES;
