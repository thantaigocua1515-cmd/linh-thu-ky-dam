import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** HD-2D finishing: tilt-shift depth-of-field band, warm/cool grade, vignette, film grain, damage pulse. */
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTilt: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1.04 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTilt, uTime, uHurt, uSat; uniform vec3 uTint; varying vec2 vUv;
    void main(){
      float band = smoothstep(0.18, 0.5, abs(vUv.y - 0.48)) * uTilt;
      vec2 px = 1.0 / uRes * band * 3.2;
      vec4 c = texture2D(tDiffuse, vUv) * 0.2;
      c += texture2D(tDiffuse, vUv + vec2(px.x, 0.0)) * 0.1; c += texture2D(tDiffuse, vUv - vec2(px.x, 0.0)) * 0.1;
      c += texture2D(tDiffuse, vUv + vec2(0.0, px.y)) * 0.1; c += texture2D(tDiffuse, vUv - vec2(0.0, px.y)) * 0.1;
      c += texture2D(tDiffuse, vUv + px) * 0.1; c += texture2D(tDiffuse, vUv - px) * 0.1;
      c += texture2D(tDiffuse, vUv + vec2(px.x, -px.y)) * 0.1; c += texture2D(tDiffuse, vUv + vec2(-px.x, px.y)) * 0.1;
      vec3 col = c.rgb * uTint;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);
      col = mix(col, col * vec3(1.05, 0.98, 0.92), smoothstep(0.3, 1.0, l));
      col = mix(col * vec3(0.92, 0.97, 1.08), col, smoothstep(0.0, 0.35, l));
      float v = smoothstep(1.15, 0.35, length((vUv - 0.5) * vec2(1.25, 1.0)));
      col *= mix(0.62, 1.0, v);
      col = mix(col, vec3(0.9, 0.05, 0.05), uHurt * (1.0 - v) * 0.7);
      col += (fract(sin(dot(vUv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.025;
      gl_FragColor = vec4(col, c.a);
    }`,
};

/** Optical impact pass (display space, after OutputPass): radial shockwave refraction + chromatic fringe + flash wash.
 *  Disabled (zero cost) whenever no impact is live. */
const ImpactShader = {
  uniforms: { tDiffuse: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uProg: { value: 0 }, uStr: { value: 0 }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(1, 1, 1) }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uC; uniform float uProg, uStr, uFlash, uAspect; uniform vec3 uFlashC; varying vec2 vUv;
    void main(){
      vec2 d = vUv - uC; d.x *= uAspect; float r = length(d);
      float w = uProg * 0.55; float x = (r - w) / 0.045; float band = exp(-x * x) * (1.0 - uProg);
      vec2 dir = d / max(r, 1e-4); dir.x /= uAspect;
      vec2 off = dir * band * uStr * 0.028;
      vec3 c = vec3(texture2D(tDiffuse, vUv - off * 1.35).r, texture2D(tDiffuse, vUv - off).g, texture2D(tDiffuse, vUv - off * 0.65).b);
      c += uFlashC * band * uStr * 0.12;
      c = mix(c, c + uFlashC * 0.5, uFlash * (1.0 - smoothstep(0.0, 0.8, r)));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly finish: ShaderPass;
  readonly impact: ShaderPass;
  private impT = 1; private impLife = 0.6; private impK = 0; private flashK = 0;
  enabled = true;
  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples = 2) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.3, 1.05);
    this.composer.addPass(this.bloom);
    this.finish = new ShaderPass(FinishShader);
    this.composer.addPass(this.finish);
    this.composer.addPass(new OutputPass());
    this.impact = new ShaderPass(ImpactShader);
    this.impact.enabled = false;
    this.composer.addPass(this.impact);
  }
  /** Fire an optical shockwave centred on screen uv (0..1), strength k in 0..1. */
  shock(u: number, v: number, k: number, color: THREE.Color, flash: boolean): void {
    if (k < this.impK * (1 - this.impT / this.impLife)) return;
    const U = this.impact.uniforms;
    (U.uC.value as THREE.Vector2).set(u, v); (U.uFlashC.value as THREE.Color).copy(color);
    this.impT = 0; this.impLife = 0.45 + k * 0.35; this.impK = k; this.flashK = flash ? 0.35 + k * 0.4 : 0;
  }
  setSize(w: number, h: number, pr: number): void {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w * pr * 0.35, h * pr * 0.35);
    (this.finish.uniforms.uRes.value as THREE.Vector2).set(w * pr, h * pr);
    this.impact.uniforms.uAspect.value = w / Math.max(1, h);
  }
  render(dt: number, scene: THREE.Scene, camera: THREE.Camera): void {
    this.finish.uniforms.uTime.value += dt;
    this.impT += dt;
    const live = this.impT < this.impLife;
    this.impact.enabled = live && this.enabled;
    if (live) { const k = this.impT / this.impLife, U = this.impact.uniforms; U.uProg.value = k; U.uStr.value = this.impK; U.uFlash.value = this.flashK * Math.max(0, 1 - this.impT / 0.09); }
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(scene, camera);
  }
}
