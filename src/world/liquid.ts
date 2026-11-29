import * as THREE from 'three';
import { globalTime } from '../render/billboard';

export const LIQUID_VERT = /* glsl */ `
  #include <fog_pars_vertex>
  varying vec3 vW; varying vec2 vUv;
  void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
  }`;
export const LIQUID_FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform sampler2D uHm; uniform float uTime, uHalf, uForce, uDay; varying vec3 vW; varying vec2 vUv;
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ return vn(p)*0.55 + vn(p*2.1+3.1)*0.3 + vn(p*4.3+7.7)*0.15; }
  void main(){
    vec2 uv = (vW.xz + uHalf) / (uHalf * 2.0);
    vec4 hm = texture2D(uHm, uv);
    float depth = -(hm.r * 12.0 - 4.0);
    float poison = hm.g, lava = hm.b;
    if (uForce > 1.5) { depth = 1.0; lava = 1.0; poison = 0.0; }
    if (depth < -0.02) discard;
    vec2 p = vW.xz;
    float t = uTime;
    // pixel-snapped coordinates for an HD-2D texel feel
    vec2 q = floor(p * 6.0) / 6.0;
    float w1 = fb(q * 0.35 + vec2(t * 0.15, t * 0.07));
    float w2 = fb(q * 0.6 - vec2(t * 0.11, -t * 0.13));
    float waves = w1 * 0.6 + w2 * 0.4;
    float shore = smoothstep(0.28, 0.0, depth);
    float foamLine = step(0.62, fract(depth * 4.0 - t * 0.6 + w1)) * shore;
    // clear water
    vec3 deepW = vec3(0.07, 0.30, 0.55), shalW = vec3(0.30, 0.78, 0.86);
    vec3 cw = mix(shalW, deepW, smoothstep(0.0, 1.2, depth));
    cw += step(0.78, waves) * 0.18 + foamLine * 0.55;
    float spec = pow(max(0.0, waves - 0.55) * 2.2, 3.0) * uDay;
    cw += spec;
    float aw = clamp(depth * 3.0 + 0.35, 0.0, 0.88) + foamLine * 0.3;
    // poison bog
    vec3 cp = mix(vec3(0.42, 0.78, 0.18), vec3(0.20, 0.07, 0.30), smoothstep(0.0, 0.9, depth));
    float bub = step(0.93, vn(q * 1.6 + vec2(0.0, t * 0.7))) * step(0.5, fract(t * 0.9 + hsh(floor(q * 1.6))));
    cp += bub * vec3(0.5, 0.85, 0.18) + step(0.8, waves) * vec3(0.25, 0.1, 0.35) + foamLine * vec3(0.5, 0.9, 0.2);
    float ap = clamp(depth * 4.0 + 0.5, 0.0, 0.94);
    // lava: dark crust plates over glowing flow, HDR so bloom picks it up
    float crust = smoothstep(0.42, 0.62, fb(q * 0.5 + vec2(t * 0.05, t * 0.03)));
    float vein = 1.0 - smoothstep(0.0, 0.08, abs(fb(q * 0.8 - t * 0.04) - 0.5));
    vec3 hot = mix(vec3(1.35, 0.38, 0.07), vec3(1.75, 0.95, 0.28), waves);
    vec3 cl = mix(hot, vec3(0.16, 0.05, 0.03), crust * 0.85) + vein * vec3(1.3, 0.5, 0.1) * crust;
    cl += shore * vec3(0.8, 0.22, 0.0);
    vec3 col = cw; float a = aw;
    col = mix(col, cp, poison); a = mix(a, ap, poison);
    col = mix(col, cl, lava); a = mix(a, 1.0, lava);
    col *= mix(0.35, 1.0, uDay) + lava * (1.0 - uDay) * 0.6 + poison * (1.0 - uDay) * 0.3;
    gl_FragColor = vec4(col, a);
    #include <fog_fragment>
  }`;

export function liquidMaterial(hm: THREE.Texture, half: number, force = 0): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uHm: { value: null }, uTime: globalTime, uHalf: { value: half }, uForce: { value: force }, uDay: { value: 1 } }]),
    vertexShader: LIQUID_VERT, fragmentShader: LIQUID_FRAG, transparent: true, depthWrite: false, fog: true,
  });
  m.uniforms.uHm.value = hm;
  return m;
}
export function bindLiquid(m: THREE.ShaderMaterial, hm: THREE.Texture): void {
  m.uniforms.uHm.value = hm;
  m.uniforms.uTime = globalTime;
}
