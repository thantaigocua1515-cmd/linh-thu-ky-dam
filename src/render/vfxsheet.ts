import * as THREE from 'three';

/** Flipbook VFX from assets.scode.pw pixelfx sheets (bundled in public/vfx, MIT). */
interface Meta { fps: number; frames: number; w: number; h: number; cols: number; pivot: [number, number]; loop: boolean }
export interface PlayOpt {
  /** World width of one frame (default: sheet px × PX). */ width?: number;
  tint?: string; delay?: number; add?: boolean; rate?: number;
  /** Seconds to keep a looping sheet alive (default 1 cycle). */ dur?: number;
  flip?: boolean; alpha?: number; bright?: number;
  /** Pull toward camera so it reads in front of the unit it sits on. */ front?: number;
  follow?: (out: THREE.Vector3) => void;
}
interface Inst {
  m: THREE.Mesh; u: { map: { value: THREE.Texture | null }; uFr: { value: THREE.Vector4 }; uTint: { value: THREE.Color }; uA: { value: number }; uB: { value: number } };
  id: string; meta: Meta | null; tex: THREE.Texture | null; t: number; wait: number; delay: number; dur: number; rate: number; alpha: number;
  anchor: THREE.Vector3; W: number; flip: boolean; front: number; follow?: (out: THREE.Vector3) => void; on: boolean;
}

const BASE = import.meta.env.BASE_URL + 'vfx/';
const PX = 1 / 26;
const GEO = new THREE.PlaneGeometry(1, 1);
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FS = `uniform sampler2D map; uniform vec4 uFr; uniform vec3 uTint; uniform float uA, uB; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, uFr.xy + vUv * uFr.zw); float a = c.a * uA; if (a < 0.02) discard;
  vec3 col = c.rgb * uTint * uB; gl_FragColor = vec4(min(col, vec3(4.0)), a); }`;

export class SheetFx {
  private readonly pool: Inst[] = [];
  private index: Record<string, Meta> = {};
  private readonly tex = new Map<string, THREE.Texture | 'loading'>();
  private readonly loader = new THREE.TextureLoader();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  ready: Promise<void>;
  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera, size = 72) {
    for (let i = 0; i < size; i++) {
      const u = { map: { value: null as THREE.Texture | null }, uFr: { value: new THREE.Vector4(0, 0, 1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 }, uB: { value: 1 } };
      const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(GEO, mat);
      m.visible = false; m.frustumCulled = false; m.renderOrder = 5;
      scene.add(m);
      this.pool.push({ m, u, id: '', meta: null, tex: null, t: 0, wait: 0, delay: 0, dur: 0, rate: 1, alpha: 1, anchor: new THREE.Vector3(), W: 1, flip: false, front: 0, on: false });
    }
    this.ready = fetch(BASE + 'index.json').then((r) => r.json()).then((j) => { this.index = j; }).catch(() => undefined);
  }
  has(id: string): boolean { return !!this.index[id]; }
  meta(id: string): Meta | undefined { return this.index[id]; }
  /** Natural aspect (h/w) of a sheet. */
  aspect(id: string): number { const m = this.index[id]; return m ? m.h / m.w : 1; }
  /** Static HUD icon from the sheet's peak frame, cropped to its opaque bounds. */
  icon(id: string, size = 48): HTMLCanvasElement {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const m = this.index[id]; if (!m) return c;
    const img = new Image();
    img.onload = () => {
      const t = document.createElement('canvas'); t.width = m.w; t.height = m.h;
      const tg = t.getContext('2d', { willReadFrequently: true }); const g = c.getContext('2d'); if (!tg || !g) return;
      const f = Math.floor(m.frames * 0.4);
      tg.drawImage(img, (f % m.cols) * m.w, Math.floor(f / m.cols) * m.h, m.w, m.h, 0, 0, m.w, m.h);
      const d = tg.getImageData(0, 0, m.w, m.h).data;
      let x0 = m.w, y0 = m.h, x1 = 0, y1 = 0;
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (d[(y * m.w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < x0) { x0 = 0; y0 = 0; x1 = m.w - 1; y1 = m.h - 1; }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, k = size / Math.max(bw, bh), w = bw * k, hh = bh * k;
      g.imageSmoothingEnabled = false;
      g.drawImage(t, x0, y0, bw, bh, (size - w) / 2, (size - hh) / 2, w, hh);
    };
    img.src = BASE + id + '.webp';
    return c;
  }
  preload(ids: Iterable<string>): void { for (const id of ids) this.load(id); }
  private load(id: string): THREE.Texture | null {
    const t = this.tex.get(id);
    if (t === 'loading') return null;
    if (t) return t;
    this.tex.set(id, 'loading');
    this.loader.load(BASE + id + '.webp', (tx) => {
      tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; tx.colorSpace = THREE.SRGBColorSpace;
      this.tex.set(id, tx);
    }, undefined, () => this.tex.delete(id));
    return null;
  }
  play(id: string, at: THREE.Vector3, o: PlayOpt = {}): void {
    const meta = this.index[id];
    if (!meta) return;
    let it = this.pool.find((p) => !p.on);
    if (!it) { it = this.pool.reduce((a, b) => (a.t > b.t ? a : b)); }
    it.on = true; it.id = id; it.meta = meta; it.tex = this.load(id); it.t = 0; it.wait = 0;
    it.delay = o.delay ?? 0; it.rate = o.rate ?? 1; it.alpha = o.alpha ?? 1;
    it.dur = meta.loop ? (o.dur ?? meta.frames / meta.fps) : (meta.frames / meta.fps) / it.rate;
    it.anchor.copy(at); it.W = o.width ?? meta.w * PX; it.flip = !!o.flip; it.front = o.front ?? 0.35; it.follow = o.follow;
    it.u.uTint.value.set(o.tint ?? '#ffffff'); it.u.uB.value = o.bright ?? 1;
    const mat = it.m.material as THREE.ShaderMaterial;
    mat.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    it.m.visible = false;
  }
  update(dt: number): void {
    const e = this.camera.matrixWorld.elements;
    this.right.set(e[0], e[1], e[2]).normalize(); this.up.set(e[4], e[5], e[6]).normalize(); this.fwd.set(e[8], e[9], e[10]).normalize();
    for (const it of this.pool) {
      if (!it.on) continue;
      if (it.delay > 0) { it.delay -= dt; continue; }
      if (!it.tex) {
        const t = this.tex.get(it.id);
        if (t && t !== 'loading') it.tex = t;
        else { if (t === undefined) this.load(it.id); it.wait += dt; if (it.wait > 2) it.on = false; continue; }
      }
      const m = it.meta!;
      it.t += dt;
      if (it.t >= it.dur) { it.on = false; it.m.visible = false; continue; }
      let f = Math.floor(it.t * m.fps * it.rate);
      f = m.loop ? f % m.frames : Math.min(m.frames - 1, f);
      const img = it.tex.image as { width: number; height: number };
      const col = f % m.cols, row = Math.floor(f / m.cols);
      it.u.map.value = it.tex;
      it.u.uFr.value.set((col * m.w) / img.width, 1 - ((row + 1) * m.h) / img.height, m.w / img.width, m.h / img.height);
      const fadeIn = m.loop ? Math.min(1, it.t / 0.15) : 1;
      const fadeOut = Math.min(1, (it.dur - it.t) / (m.loop ? 0.3 : 0.12));
      it.u.uA.value = it.alpha * fadeIn * fadeOut;
      if (it.follow) it.follow(it.anchor);
      const s = it.W / m.w, H = m.h * s;
      const dx = (m.w / 2 - m.pivot[0]) * s * (it.flip ? -1 : 1), dy = (m.pivot[1] - m.h / 2) * s;
      this.tmp.copy(it.anchor).addScaledVector(this.right, dx).addScaledVector(this.up, dy).addScaledVector(this.fwd, it.front);
      it.m.position.copy(this.tmp);
      it.m.quaternion.copy(this.camera.quaternion);
      it.m.scale.set(it.flip ? -it.W : it.W, H, 1);
      it.m.visible = true;
    }
  }
  clear(): void { for (const it of this.pool) { it.on = false; it.m.visible = false; } }
  active(): number { let n = 0; for (const it of this.pool) if (it.on) n++; return n; }
}
