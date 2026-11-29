import * as THREE from 'three';
import type { SpriteTex } from './sprites';

export const SPRITE_TILT = 0.32;
export const globalTime = { value: 0 };

export interface BillboardUniforms {
  uFlash: { value: number }; uHue: { value: number }; uShiny: { value: number };
  uGlow: { value: THREE.Color }; uGlowAmt: { value: number }; uTexel: { value: THREE.Vector2 }; uDissolve: { value: number };
  uGlowMap: { value: THREE.Texture };
}

const BLACK = (() => { const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 2, 2); return new THREE.CanvasTexture(c); })();
const HUE_GLSL = /* glsl */ `
vec3 bbHue(vec3 c, float h){
  const vec3 k = vec3(0.57735);
  float ca = cos(h * 6.2831853);
  return c * ca + cross(k, c) * sin(h * 6.2831853) + k * dot(k, c) * (1.0 - ca);
}`;

/** Lit billboard material: hit flash, hue shift (variants), shiny rainbow sweep, glowing pixel outline (bloom aura), dissolve. */
export function makeBillboardMaterial(st: SpriteTex, opts: { outline?: boolean; glow?: string; emissive?: number } = {}): { mat: THREE.MeshStandardMaterial; u: BillboardUniforms; depth: THREE.MeshDepthMaterial } {
  const u: BillboardUniforms = {
    uFlash: { value: 0 }, uHue: { value: 0 }, uShiny: { value: 0 }, uGlow: { value: new THREE.Color(opts.glow ?? '#ffffff') },
    uGlowAmt: { value: opts.outline ? 1.2 : 0 }, uTexel: { value: new THREE.Vector2(1 / st.w, 1 / st.h) }, uDissolve: { value: 0 },
    uGlowMap: { value: st.glow ?? BLACK },
  };
  const mat = new THREE.MeshStandardMaterial({ map: st.tex, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, transparent: false });
  if (opts.emissive) { mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = 0; }
  const emiss = opts.emissive ?? 0;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uTime: globalTime });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uFlash, uHue, uShiny, uGlowAmt, uTime, uDissolve; uniform vec3 uGlow; uniform vec2 uTexel; uniform sampler2D uGlowMap;\n${HUE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 bbT = texture2D(map, vMapUv);
        float bbEdge = 0.0;
        if (bbT.a < 0.5 && uGlowAmt > 0.0) {
          float n = texture2D(map, vMapUv + vec2(uTexel.x, 0.)).a + texture2D(map, vMapUv - vec2(uTexel.x, 0.)).a
                  + texture2D(map, vMapUv + vec2(0., uTexel.y)).a + texture2D(map, vMapUv - vec2(0., uTexel.y)).a
                  + texture2D(map, vMapUv + uTexel * 2.0).a + texture2D(map, vMapUv - uTexel * 2.0).a;
          bbEdge = step(0.5, n);
        }
        float bbOwn = step(0.96, bbT.a);
        if (uHue != 0.0 && bbOwn > 0.5) bbT.rgb = max(bbHue(bbT.rgb, uHue), 0.0);
        float bbN = fract(sin(dot(floor(vMapUv / uTexel), vec2(12.9898, 78.233))) * 43758.5453);
        if (uDissolve > 0.0 && bbN < uDissolve) discard;
        diffuseColor *= bbT;
        if (bbEdge > 0.0) diffuseColor = vec4(0.0, 0.0, 0.0, 1.0);
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        #include <emissivemap_fragment>
        float bbPulse = 0.75 + 0.25 * sin(uTime * 3.0 + vMapUv.y * 6.0);
        totalEmissiveRadiance += uGlow * bbEdge * uGlowAmt * bbPulse * 1.3;
        totalEmissiveRadiance += vec3(uFlash) * bbT.a * 1.6;
        totalEmissiveRadiance += bbT.rgb * ${emiss.toFixed(2)};
        vec3 bbG = texture2D(uGlowMap, vMapUv).rgb;
        if (uHue != 0.0 && bbOwn > 0.5) bbG = max(bbHue(bbG, uHue), 0.0);
        totalEmissiveRadiance += bbG * bbG * (1.0 + 0.4 * sin(uTime * 4.0 + vMapUv.x * 9.0));
        float bbBand = smoothstep(0.82, 1.0, sin((vMapUv.x * 0.7 + vMapUv.y) * 7.0 - uTime * 2.6));
        vec3 bbRain = 0.5 + 0.5 * cos(6.2831 * (vMapUv.x + uTime * 0.3 + vec3(0.0, 0.33, 0.67)));
        totalEmissiveRadiance += uShiny * bbOwn * (bbBand * 1.4 + 0.12) * bbRain;
        if (uDissolve > 0.0 && bbN < uDissolve + 0.08) totalEmissiveRadiance += uGlow * 3.0;
      `);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide });
  return { mat, u, depth };
}

/** Plane anchored at its bottom-centre, tilted toward the camera like HD-2D sprites. */
export function billboardGeometry(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  return g;
}
export const BB_GEO = billboardGeometry();

export class Billboard {
  readonly root = new THREE.Group();
  readonly pivot = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly u: BillboardUniforms;
  height: number;
  width: number;
  facing = 1;
  /** Lunge direction override for directional sprites that never mirror (0 = use facing). */
  push = 0;
  /** Empty rows below the feet, as a fraction of height. */
  foot = 0;
  constructor(st: SpriteTex, height: number, opts: { outline?: boolean; glow?: string; emissive?: number } = {}) {
    const { mat, u, depth } = makeBillboardMaterial(st, opts);
    this.u = u;
    this.height = height;
    this.width = height * st.aspect;
    this.mesh = new THREE.Mesh(BB_GEO, mat);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = true;
    this.mesh.scale.set(this.width, height, 1);
    this.foot = st.foot ?? 0;
    this.mesh.position.y = -this.foot * height;
    this.pivot.rotation.x = -SPRITE_TILT;
    this.pivot.add(this.mesh);
    this.root.add(this.pivot);
  }
  setSprite(st: SpriteTex): void {
    const m = this.mesh.material as THREE.MeshStandardMaterial;
    if (m.map === st.tex) return;
    m.map = st.tex; (this.mesh.customDepthMaterial as THREE.MeshDepthMaterial).map = st.tex;
    this.u.uTexel.value.set(1 / st.w, 1 / st.h);
    this.u.uGlowMap.value = st.glow ?? BLACK;
    this.foot = st.foot ?? 0;
    this.width = this.height * st.aspect;
    this.mesh.scale.x = this.facing * this.width;
  }
  setFacing(dir: number): void {
    if (Math.abs(dir) < 0.05) return;
    this.facing = Math.sign(dir);
  }
  /** Show frame `t` (seconds) of a looping frame strip at `fps`. */
  setHeight(h: number): void {
    if (h === this.height) return;
    this.width = h * (this.width / this.height); this.height = h; this.mesh.scale.y = h;
  }
  playFrames(frames: SpriteTex[], t: number, fps = 10): void {
    this.setSprite(frames[Math.floor(t * fps) % frames.length]);
  }
  /** Attack anticipation + lunge toward facing; decays over ~0.25s. */
  lunge(): void { this.lungeT = 1; }
  lungeT = 0;
  private moveW = 0;
  /** Squash-stretch + hop driven by gait phase. `framed` = real walk frames are playing, so procedural bounce is toned down. */
  animate(dt: number, moving: number, phase: number, flyHeight = 0, framed = false): void {
    const target = this.facing * this.width;
    this.mesh.scale.x += (target - this.mesh.scale.x) * Math.min(1, dt * 14);
    this.moveW += ((moving > 0.05 ? 1 : 0) - this.moveW) * Math.min(1, dt * 8);
    const w = this.moveW * (framed ? 0.12 : 1);
    const hop = Math.abs(Math.sin(phase)) * 0.063 * this.height * w;
    const breathe = Math.sin(phase * 0.35 + 1) * 0.025 * (1 - this.moveW);
    const squash = Math.cos(phase * 2) * 0.05 * w + breathe;
    this.lungeT = Math.max(0, this.lungeT - dt * 4);
    const l = this.lungeT, wind = l > 0.75 ? (1 - l) * 4 : l / 0.75;
    const punch = l > 0.75 ? -wind * 0.12 : wind * 0.22;
    this.mesh.scale.y = this.height * (1 + squash - (l > 0.75 ? wind * 0.08 : -wind * 0.06));
    const sg = this.push || Math.sign(this.facing);
    this.mesh.position.x = punch * this.width * sg;
    this.mesh.position.y = -this.foot * this.height + hop + flyHeight + (flyHeight > 0 ? Math.sin(phase * 0.5) * 0.15 : 0);
    this.mesh.rotation.z = Math.sin(phase) * 0.06 * this.facing * w - punch * 0.25 * sg;
    this.u.uFlash.value = Math.max(0, this.u.uFlash.value - dt * 5);
  }
  dispose(): void {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}
