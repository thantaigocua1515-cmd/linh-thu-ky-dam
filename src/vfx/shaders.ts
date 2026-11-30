/** Pixel-quantised authored VFX shaders. Every mode maps a scalar value through a 3-tone element ramp
 *  (dark rim → mid body → HDR core), so silhouettes read without bloom and only the hottest band blooms. */
export const VERT = /* glsl */ `
varying vec2 vUv; varying float vRim;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal + vec3(1e-5));
  vRim = 1.0 - abs(dot(n, normalize(-mv.xyz + vec3(1e-5))));
  gl_Position = projectionMatrix * mv;
}`;

const HEAD = /* glsl */ `
uniform vec3 uC0, uC1, uC2; uniform float uA, uT, uP, uK, uSeed, uPix;
varying vec2 vUv; varying float vRim;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 17.13) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
vec4 shade(float v, float a){
  a = clamp(a, 0.0, 1.0); a = floor(a * 4.0 + 0.5) * 0.25;
  if (a < 0.01) discard;
  vec3 c;
  if (v < -0.5) c = uC0 * 0.12;
  else { float q = floor(clamp(v, 0.0, 1.0) * 4.0 + 0.5) * 0.25; c = q < 0.8 ? mix(uC0, uC1, q / 0.75) : mix(uC1, uC2, 0.6 + (q - 0.75) * 1.6); }
  return vec4(c, a * uA);
}
const float TAU = 6.2831853;
`;

/** Modes: 0 shock ring · 1 Bát Quái sigil · 2 ribbon/trail · 3 beam/pillar · 4 dome · 5 fault crack · 6 singularity disc · 7 crown wall · 8 lightning */
const BODY: Record<number, string> = {
  0: `vec2 uv = (floor(vUv * vec2(uPix * 3.0, uPix * 0.35)) + 0.5) / vec2(uPix * 3.0, uPix * 0.35);
    float band = smoothstep(0.4, 0.85, uv.y) * (1.0 - smoothstep(0.9, 1.0, uv.y));
    float er = vn(vec2(uv.x * 26.0, uv.y * 3.0 - uT * 2.0));
    float a = band * smoothstep(uP - 0.2, uP + 0.05, er * 0.75 + uv.y * 0.45);
    gl_FragColor = shade(uv.y * uv.y * 0.5 + er * 0.3 - uP * 0.4, a);`,
  1: `vec2 p = (floor(vUv * uPix) + 0.5) / uPix * 2.0 - 1.0; float r = length(p);
    float a0 = atan(p.y, p.x); float ang = a0 + uT * uK;
    float sec = fract(ang / TAU * 8.0 + 8.0); float idx = floor(mod(ang / TAU * 8.0 + 8.0, 8.0));
    float px = 1.1 / uPix;
    float rings = step(abs(r - 0.94), px) + step(abs(r - 0.84), px * 0.7) + step(abs(r - 0.5), px * 0.8);
    float tri = 0.0;
    for (int k = 0; k < 3; k++) { float rr = 0.61 + float(k) * 0.075; float bit = mod(floor(idx / exp2(float(k)) + uSeed), 2.0);
      float bar = step(abs(r - rr), px * 0.8) * step(0.12, sec) * step(sec, 0.88); if (bit > 0.5) bar *= step(0.09, abs(sec - 0.5)); tri += bar; }
    float ticks = step(0.86, r) * step(r, 0.92) * step(0.82, fract(ang / TAU * 36.0));
    float sw = step(r, 0.46) * step(0.12, r) * step(0.8, fract(ang / TAU * 2.0 + r * 1.6 - uT * 0.25));
    float cen = step(r, 0.08);
    float reveal = step(fract((a0 / TAU) + 1.0), uP * 1.8) * step(r, 0.97);
    float line = clamp(rings + tri + ticks + sw + cen, 0.0, 1.0);
    float back = step(r, 0.95) * 0.32;
    gl_FragColor = shade(line > 0.5 ? 0.42 + 0.22 * clamp(rings, 0.0, 1.0) + 0.5 * cen : 0.0, max(line * 0.85, back) * reveal);`,
  2: `vec2 uv = (floor(vUv * vec2(uPix, 8.0)) + 0.5) / vec2(uPix, 8.0);
    if (uK > 0.5) {
      float c = 1.0 - abs(uv.y - 0.5) * 2.0; float al = uv.x;
      float n = vn(vec2(uv.x * 12.0 - uT * 6.0, uv.y * 3.0));
      gl_FragColor = shade(al * 0.35 + c * c * 0.6 + n * 0.1, pow(max(0.0001, al), 1.5) * smoothstep(0.05, 0.45, c + n * 0.2) * 1.2);
    } else {
      float head = uP * 1.5, tail = head - 0.95;
      float m = step(tail, uv.x) * step(uv.x, head);
      float al = clamp((uv.x - tail) / 0.95, 0.0, 1.0);
      float th = sin(3.14159 * uv.x) * mix(0.3, 1.0, al);
      float a = m * step(1.0 - th, uv.y);
      gl_FragColor = shade(al * 0.5 + uv.y * 0.55, a);
    }`,
  3: `vec2 uv = (floor(vUv * vec2(48.0, uPix)) + 0.5) / vec2(48.0, uPix);
    float core = 1.0 - vRim; float s = vn(vec2(uv.x * 14.0, uv.y * 7.0 - uT * 9.0));
    float v, a;
    if (uK < 0.5) { v = core * core * 0.95 + s * 0.15; a = smoothstep(0.55, 0.85, core * 0.8 + s * 0.45); }
    else { float hel = step(0.7, fract(uv.x * 2.0 + uv.y * 3.0 - uT * 2.8)); v = 0.65 + 0.35 * s; a = hel * (0.45 + 0.55 * core); }
    float drop = step(1.0 - clamp(uP * 4.0, 0.0, 1.0), uv.y);
    a *= drop * smoothstep(1.0, 0.82, uv.y);
    v += step(uv.y, 0.05) * 0.4;
    gl_FragColor = shade(v, a);`,
  4: `vec2 uv = (floor(vUv * vec2(48.0, 32.0)) + 0.5) / vec2(48.0, 32.0);
    float hg = clamp((uv.y - 0.5) * 2.0, 0.0, 1.0);
    vec2 g = vec2(uv.x * 18.0, hg * 6.0); g.x += mod(floor(g.y), 2.0) * 0.5;
    vec2 cl = fract(g); float hex = step(0.88, max(cl.x, cl.y * 1.04));
    float rim = pow(max(0.0001, vRim), 2.2);
    float seam = 1.0 - smoothstep(0.0, 0.14, hg);
    float rip = step(0.93, fract(hg * 2.5 - uT * 0.7));
    float a = 0.1 + rim * 0.75 + seam * 0.8 + hex * 0.32 + rip * 0.3 + uK * 0.5;
    gl_FragColor = shade(rim * 0.55 + seam * 0.6 + hex * 0.35 + rip * 0.35 + uK, a);`,
  5: `vec2 uv = (floor(vUv * vec2(uPix, 12.0)) + 0.5) / vec2(uPix, 12.0);
    float off = (vn(vec2(uv.x * 7.0, uSeed)) - 0.5) * 0.55; float d = abs(uv.y - 0.5 - off);
    float grow = step(uv.x, uP * 4.0);
    float cool = clamp(uP * 1.5 - 0.25, 0.0, 1.0);
    float core = 1.0 - step(0.09, d); float glow = 1.0 - smoothstep(0.0, 0.32, d);
    float a = grow * (core + glow * 0.5 * (1.0 - cool));
    gl_FragColor = shade(core * (1.0 - cool) * 0.98 + glow * 0.3 * (1.0 - cool), a);`,
  6: `vec2 uv = (floor(vUv * vec2(uPix * 3.0, uPix * 0.5)) + 0.5) / vec2(uPix * 3.0, uPix * 0.5); float r = uv.y;
    float arms = step(0.55, fract(uv.x * 3.0 + r * 1.8 - uT * 1.1));
    float hole = 1.0 - step(0.26 * uK, r);
    float photon = step(abs(r - 0.29 * uK), 0.035);
    float fall = 1.0 - smoothstep(0.65, 1.0, r);
    float a = max(hole, max(photon, arms * fall * 0.85 * step(0.28 * uK, r)));
    gl_FragColor = shade(hole > 0.5 ? -1.0 : photon * 1.0 + arms * (1.0 - r) * 0.9, a);`,
  7: `vec2 uv = (floor(vUv * vec2(56.0, uPix * 0.5)) + 0.5) / vec2(56.0, uPix * 0.5);
    float fl = vn(vec2(uv.x * 18.0, uv.y * 3.0 - uT * 5.0));
    float top = 1.0 - uv.y;
    float a = step(uv.y * 1.1, fl * 0.55 + 0.5 * top + 0.2 - uP * 0.45);
    gl_FragColor = shade(top * 0.8 + fl * 0.35, a);`,
  8: `float c = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float a = step(0.12, c);
    gl_FragColor = shade(c > 0.55 ? 1.0 : 0.5, a);`,
};

export function frag(mode: number): string {
  return HEAD + 'void main(){\n' + BODY[mode] + '\n}';
}

export const SHARD_VERT = /* glsl */ `
varying vec3 vC; varying float vL;
void main(){
  mat4 im = modelMatrix * instanceMatrix;
  vec3 n = normalize(mat3(im) * normal + vec3(1e-5));
  vL = 0.42 + 0.58 * max(0.0, dot(n, normalize(vec3(-0.4, 0.82, 0.42))));
  #ifdef USE_INSTANCING_COLOR
    vC = instanceColor;
  #else
    vC = vec3(1.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * im * vec4(position, 1.0);
}`;
export const SHARD_FRAG = /* glsl */ `
varying vec3 vC; varying float vL;
void main(){ float q = floor(vL * 3.0 + 0.5) / 3.0; gl_FragColor = vec4(vC * q, 1.0); }`;
