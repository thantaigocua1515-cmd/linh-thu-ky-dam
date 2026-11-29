import * as THREE from 'three';

export interface EmitOpts {
  color?: THREE.ColorRepresentation; color2?: THREE.ColorRepresentation; speed?: number; up?: number; life?: number; size?: number;
  gravity?: number; spread?: number; drag?: number; shape?: 0 | 1 | 2; ring?: number; intensity?: number;
}

/** Pooled additive HDR particles (soft glow / 4-point star / ring shapes). Values > 1 feed the bloom pass. */
export class Particles {
  readonly points: THREE.Points;
  private readonly max: number;
  private readonly pos: Float32Array; private readonly vel: Float32Array; private readonly col: Float32Array; private readonly col0: Float32Array;
  private readonly size: Float32Array; private readonly life: Float32Array; private readonly life0: Float32Array; private readonly grav: Float32Array;
  private readonly drag: Float32Array; private readonly shape: Float32Array; private readonly size0: Float32Array;
  private head = 0;
  private readonly geo: THREE.BufferGeometry;
  constructor(max = 6000) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.col0 = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.size0 = new Float32Array(max); this.life = new Float32Array(max); this.life0 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.shape = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('shape', new THREE.BufferAttribute(this.shape, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: /* glsl */ `
        attribute float size; attribute float shape; varying vec3 vC; varying float vS; uniform float uScale;
        void main(){ vC = color; vS = shape; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vS;
        // Pixel-art sprites: snap to a 9x9 texel grid and quantise alpha to 3 steps, so sparks read as hand-placed pixels.
        void main(){ vec2 g = floor(gl_PointCoord * 9.0); vec2 p = (g - 4.0) / 4.0; float d = abs(p.x) + abs(p.y); float a;
          if (vS < 0.5) a = 1.0 - smoothstep(0.5, 1.3, length(p) * 1.15 + d * 0.15);
          else if (vS < 1.5) a = (g.x == 4.0 || g.y == 4.0) ? 1.0 - abs(p.x + p.y) * 0.85 : (d < 0.6 ? 0.7 : 0.0);
          else a = abs(max(abs(p.x), abs(p.y)) * 0.55 + d * 0.45 - 0.78) < 0.16 ? 1.0 : 0.0;
          a = floor(a * 3.0 + 0.5) / 3.0;
          if (a < 0.01) discard; vec3 c = vC * (a > 0.9 ? 1.25 : a > 0.5 ? 0.85 : 0.5); gl_FragColor = vec4(c * a, a); }`,
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }
  setScale(h: number): void { (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.6; }
  emit(p: THREE.Vector3, n: number, o: EmitOpts = {}): void {
    const c1 = new THREE.Color(o.color ?? '#fff'), c2 = new THREE.Color(o.color2 ?? o.color ?? '#fff');
    const k = (o.intensity ?? 2.2) * 0.62, sp = o.speed ?? 2, up = o.up ?? 1, spread = o.spread ?? 0.2;
    for (let j = 0; j < n; j++) {
      const i = this.head; this.head = (this.head + 1) % this.max;
      const a = Math.random() * Math.PI * 2, r = o.ring ?? Math.random();
      const sx = Math.cos(a), sz = Math.sin(a);
      this.pos[i * 3] = p.x + sx * spread * (o.ring !== undefined ? 1 : Math.random()); this.pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * spread; this.pos[i * 3 + 2] = p.z + sz * spread * (o.ring !== undefined ? 1 : Math.random());
      const s = sp * (0.4 + r * 0.6);
      this.vel[i * 3] = sx * s; this.vel[i * 3 + 1] = up * (0.5 + Math.random()); this.vel[i * 3 + 2] = sz * s;
      const t = Math.random(), c = c1.clone().lerp(c2, t);
      this.col0[i * 3] = c.r * k; this.col0[i * 3 + 1] = c.g * k; this.col0[i * 3 + 2] = c.b * k;
      this.life[i] = this.life0[i] = (o.life ?? 0.8) * (0.6 + Math.random() * 0.6);
      this.size0[i] = (o.size ?? 0.25) * (0.6 + Math.random() * 0.8);
      this.grav[i] = o.gravity ?? 0; this.drag[i] = o.drag ?? 1.5; this.shape[i] = o.shape ?? 0;
    }
  }
  update(dt: number): void {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.size[i] !== 0) this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const f = Math.max(0, this.life[i] / this.life0[i]);
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const fade = Math.min(1, f * 3) * Math.min(1, (1 - f) * 8 + 0.2);
      this.col[i * 3] = this.col0[i * 3] * fade; this.col[i * 3 + 1] = this.col0[i * 3 + 1] * fade; this.col[i * 3 + 2] = this.col0[i * 3 + 2] * fade;
      this.size[i] = this.shape[i] === 2 ? this.size0[i] * (1 + (1 - f) * 6) : this.size0[i] * (0.4 + f * 0.6);
    }
    for (const k of ['position', 'color', 'size', 'shape']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }
}
