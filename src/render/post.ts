import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** HD-2D finishing: tilt-shift depth-of-field band, warm/cool grade, vignette, film grain, damage pulse. */
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTilt: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1.12 } },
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

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly finish: ShaderPass;
  enabled = true;
  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples = 2) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.finish = new ShaderPass(FinishShader);
    this.composer.addPass(this.finish);
    this.composer.addPass(new OutputPass());
  }
  setSize(w: number, h: number, pr: number): void {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w * pr * 0.35, h * pr * 0.35);
    (this.finish.uniforms.uRes.value as THREE.Vector2).set(w * pr, h * pr);
  }
  render(dt: number, scene: THREE.Scene, camera: THREE.Camera): void {
    this.finish.uniforms.uTime.value += dt;
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(scene, camera);
  }
}
