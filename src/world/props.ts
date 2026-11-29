import * as THREE from 'three';
import { globalTime, SPRITE_TILT, BB_GEO } from '../render/billboard';
import type { SpriteTex } from '../render/sprites';
import { noiseTexture, sprite } from '../render/sprites';
import { ARCH_PPU, fountainFrames } from '../art/architecture';

/** Instanced HD-2D sprite props (trees, bamboo, mushrooms) with wind sway and alpha-correct shadows. */
export function spriteInstances(st: SpriteTex, items: { x: number; y: number; z: number; h: number; flip: boolean }[], opts: { emissive?: number; sway?: number; shadow?: boolean; glow?: boolean } = {}): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({ map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
  if (opts.glow && st.glow) { mat.emissiveMap = st.glow; mat.emissive.set('#ffffff'); mat.emissiveIntensity = 0.4; archGlowMats.push(mat); }
  const sway = (opts.sway ?? 1).toFixed(2), em = (opts.emissive ?? 0).toFixed(2);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = globalTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec4 ipw = instanceMatrix[3];\ntransformed.x += sin(uTime * 1.4 + ipw.x * 0.35 + ipw.z * 0.21) * 0.07 * ${sway} * transformed.y * transformed.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${em} * smoothstep(0.35, 0.9, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));`);
  };
  const im = new THREE.InstancedMesh(BB_GEO, mat, Math.max(1, items.length));
  im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-SPRITE_TILT * 0.6, 0, 0)), s = new THREE.Vector3(), p = new THREE.Vector3();
  items.forEach((it, i) => {
    s.set(it.h * st.aspect * (it.flip ? -1 : 1), it.h, 1);
    p.set(it.x, it.y - 0.08, it.z);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  });
  im.count = items.length;
  im.castShadow = opts.shadow ?? true;
  im.receiveShadow = false;
  im.computeBoundingSphere();
  return im;
}

function tuftTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 9; i++) {
    const x = 4 + Math.random() * 24, h = 10 + Math.random() * 20, lean = (Math.random() - 0.5) * 8;
    g.strokeStyle = `hsl(0,0%,${55 + Math.random() * 45}%)`;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, 32); g.quadraticCurveTo(x + lean * 0.3, 32 - h * 0.6, x + lean, 32 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function flowerTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a8a3a'; g.fillRect(7, 8, 2, 8);
  g.fillStyle = '#fff'; g.fillRect(5, 3, 6, 6); g.fillRect(4, 5, 8, 2); g.fillRect(7, 2, 2, 8);
  g.fillStyle = '#ffd84a'; g.fillRect(7, 5, 2, 2);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function grassField(items: { x: number; y: number; z: number; c: THREE.Color; s: number }[], flower = false): THREE.InstancedMesh {
  const mat = new THREE.MeshLambertMaterial({ map: flower ? flowerTexture() : tuftTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = globalTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec4 ipg = instanceMatrix[3];\ntransformed.x += sin(uTime * 2.2 + ipg.x * 0.5 + ipg.z * 0.3) * 0.18 * transformed.y;`);
  };
  const im = new THREE.InstancedMesh(BB_GEO, mat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, 0));
  items.forEach((it, i) => {
    m.compose(new THREE.Vector3(it.x, it.y - 0.05, it.z), q, new THREE.Vector3(it.s * (i % 2 ? 1 : -1), it.s * 0.8, 1));
    im.setMatrixAt(i, m);
    im.setColorAt(i, it.c);
  });
  im.computeBoundingSphere();
  return im;
}

const MATS: Record<string, THREE.Material> = {};
export function mat(key: string, color: string, o: THREE.MeshStandardMaterialParameters = {}): THREE.Material {
  if (!MATS[key]) MATS[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
  return MATS[key];
}
export function texturedMat(key: string, color: string, base: [number, number, number], vari: number, rep = 2): THREE.Material {
  if (!MATS[key]) {
    const t = noiseTexture(32, key.length * 977, base, vari);
    t.repeat.set(rep, rep);
    MATS[key] = new THREE.MeshStandardMaterial({ color, map: t, roughness: 0.9 });
  }
  return MATS[key];
}

export const nightMats: THREE.MeshStandardMaterial[] = [];
/** Code-painted architecture materials whose emissive (paper windows, lanterns, runes) brightens at night. */
export const archGlowMats: THREE.MeshStandardMaterial[] = [];
export const ARCH_TILT = -SPRITE_TILT * 0.6;

const archMats = new Map<string, { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }>();
function archMat(key: string): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  let m = archMats.get(key);
  if (m) return m;
  const st = sprite(key);
  const mat = new THREE.MeshStandardMaterial({ map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.92 });
  if (st.glow) { mat.emissiveMap = st.glow; mat.emissive.set('#ffffff'); mat.emissiveIntensity = 0.4; archGlowMats.push(mat); }
  m = { mat, depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide }) };
  archMats.set(key, m);
  return m;
}
/** World height of a painted architecture sprite at scale 1. */
export const archHeight = (key: string): number => sprite(key).h / ARCH_PPU;

/** One HD-2D standing sprite prop (tilted toward the camera, real shadow). The group is camera-facing: callers must not rotate it. */
export function archSprite(key: string, scale = 1, z = 0): THREE.Group {
  const st = sprite(key), { mat, depth } = archMat(key), h = (st.h / ARCH_PPU) * scale;
  const m = new THREE.Mesh(BB_GEO, mat);
  m.scale.set(h * st.aspect, h, 1);
  m.rotation.x = ARCH_TILT;
  m.position.set(0, -0.05, z);
  m.customDepthMaterial = depth;
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  g.userData.face = true;
  return g;
}
/** Many copies of one painted prop as a single instanced draw. */
export function archInstances(key: string, items: { x: number; y: number; z: number; s: number; flip?: boolean }[]): THREE.InstancedMesh {
  const st = sprite(key), h = st.h / ARCH_PPU;
  return spriteInstances(st, items.map((it) => ({ x: it.x, y: it.y, z: it.z, h: h * it.s, flip: !!it.flip })), { sway: 0, glow: true });
}

export function makeHouse(w: number, d: number, h: number, roof: string, _wall = '#efe2c6', seed = 1, tier = 1, ornate = false): THREE.Group {
  return archSprite(`a_house:${w},${d},${h},${roof},${seed},${tier},${ornate ? 1 : 0}`, 1, d / 2 - 0.15);
}
export const makePavilion = (): THREE.Group => archSprite('a_pavilion', 1, 0.6);
export function makeLantern(color = '#ff5a3a', kind: 'lamp' | 'post' = 'lamp'): THREE.Group {
  return archSprite(`a_${kind}:${color}`, kind === 'lamp' ? 0.85 : 0.9);
}
export const rockKey = (look: string, seed: number): string => `a_rock:${look},${seed % 4}`;
export function makeRock(seed: number, size: number, look: string): THREE.Group {
  return archSprite(rockKey(look, seed), size * 0.95, 0.1);
}
export function makeCrystal(color: string): THREE.Group {
  return archSprite('a_crystal:' + color, 0.85);
}
/** Fence run along local X (front-facing sections) or Z (side-on posts). */
export function makeFence(len: number, _posts: number, alongZ = false): THREE.Group {
  const g = new THREE.Group();
  g.userData.face = true;
  const items: { x: number; y: number; z: number; s: number }[] = [];
  if (!alongZ) { const n = Math.max(1, Math.round(len / 2)); for (let i = 0; i < n; i++) items.push({ x: -len / 2 + (i + 0.5) * (len / n), y: 0, z: 0, s: (len / n) / 2.2 + 0.02 }); }
  else { const n = Math.max(2, Math.round(len / 0.55)); for (let i = 0; i <= n; i++) items.push({ x: 0, y: 0, z: -len / 2 + (i / n) * len, s: 1 }); }
  g.add(archInstances(alongZ ? 'a_fpost' : 'a_fence', items));
  return g;
}
export const makeStall = (cloth: string): THREE.Group => archSprite('a_stall:' + cloth, 1, 0.3);
export const makeStatueBoard = (): THREE.Group => archSprite('a_board', 1, 0.2);
export const makePedestal = (): THREE.Group => archSprite('a_altar', 1, 0.8);

export function makeGate(color: string): { group: THREE.Group; portal: THREE.ShaderMaterial } {
  const g = archSprite('a_gate:' + color, 1, -0.05);
  const portal = new THREE.ShaderMaterial({
    uniforms: { uTime: globalTime, uColor: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        vec2 q = floor(vUv * vec2(48.0, 52.0)) / vec2(48.0, 52.0);
        vec2 p = q * 2.0 - 1.0; p.y *= 1.1; float r = length(p); float a = atan(p.y, p.x);
        float sw = sin(a * 5.0 + r * 12.0 - uTime * 3.5) * 0.5 + 0.5;
        float edge = 1.0 - step(0.96, max(abs(p.x), abs(p.y) * 0.95));
        float core = smoothstep(0.55, 0.0, r);
        float band = step(0.5, sw);
        vec3 c = uColor * (band * 1.2 + 0.35) + vec3(1.0) * core * 0.7;
        float al = edge * (0.4 + band * 0.4 + core * 0.3);
        gl_FragColor = vec4(c * 1.6, al); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(3.5, 3.75); geo.translate(0, 1.875 + 0.55, 0);
  const pm = new THREE.Mesh(geo, portal);
  pm.rotation.x = ARCH_TILT; pm.position.z = 0.02;
  g.add(pm);
  return { group: g, portal };
}

/** Jade lotus fountain: 4-frame code-painted flipbook (ripples, spray, bobbing spirit orb). */
export function makeFountain(): THREE.Group {
  const frames = fountainFrames(4), fw = frames[0].color.width, fh = frames[0].color.height;
  const atlas = (pick: (i: number) => HTMLCanvasElement | null) => {
    const c = document.createElement('canvas'); c.width = fw * 4; c.height = fh;
    const x = c.getContext('2d')!;
    frames.forEach((_, i) => { const s = pick(i); if (s) x.drawImage(s, i * fw, 0); });
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.repeat.x = 0.25;
    return t;
  };
  const map = atlas((i) => frames[i].color), glow = atlas((i) => frames[i].glow);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.8, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  const m = new THREE.Mesh(BB_GEO, mat);
  const h = fh / ARCH_PPU;
  m.scale.set(h * (fw / fh), h, 1); m.rotation.x = ARCH_TILT; m.position.set(0, -0.05, 2.4);
  m.castShadow = true;
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeRender = () => { map.offset.x = glow.offset.x = (Math.floor(globalTime.value * 6) % 4) * 0.25; };
  const g = new THREE.Group(); g.add(m); g.userData.face = true;
  return g;
}

/** Pixel textures for the remaining 3D pieces (town wall, glazed caps, flagstones). */
function pixCanvas(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, rep: [number, number] = [1, 1]): THREE.Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const hsh = (x: number, y: number, s: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
export function wallTexture(): THREE.Texture {
  return pixCanvas(32, 32, (g) => {
    const pal = ['#5a5044', '#8a7e6a', '#a49884', '#b8ad96', '#cfc4aa'];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const row = y >> 3, off = (row & 1) * 8, bx = (x + off) >> 4;
      const mortar = (y & 7) === 0 || ((x + off) & 15) === 0;
      let k = mortar ? 0 : 2 + Math.floor(hsh(bx, row, 3) * 2.2) - ((y & 7) === 7 ? 1 : 0) + ((y & 7) === 1 ? 1 : 0);
      if (!mortar && hsh(x, y, 5) > 0.93) k -= 1;
      g.fillStyle = pal[Math.max(0, Math.min(4, k))];
      if (!mortar && y > 24 && hsh(x >> 1, y >> 1, 8) > 0.72) g.fillStyle = hsh(x, y, 2) > 0.5 ? '#4a7a3a' : '#6a9a44';
      g.fillRect(x, y, 1, 1);
    }
  });
}
export function capTexture(): THREE.Texture {
  return pixCanvas(16, 8, (g) => {
    const pal = ['#173a32', '#2a5a4a', '#3a7a62', '#5aa080', '#9ad8b0'];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
      const u = x & 3; let k = u === 0 ? 0 : u === 1 ? 3 : 2;
      if (y === 0) k = Math.min(4, k + 1);
      if (y === 7) k = 0;
      g.fillStyle = pal[k]; g.fillRect(x, y, 1, 1);
    }
  });
}
export function flagstoneTexture(base = '#b8ab92', rep: [number, number] = [6, 6]): THREE.Texture {
  const c = new THREE.Color(base);
  return pixCanvas(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const cx = Math.floor(x / 8 + (Math.floor(y / 8) & 1) * 0.5), cy = Math.floor(y / 8);
      const lx = (x + (cy & 1) * 4) & 7, ly = y & 7;
      const seam = lx === 0 || ly === 0;
      const t = seam ? 0.55 : 0.85 + hsh(cx, cy, 1) * 0.18 + (ly === 1 || lx === 1 ? 0.08 : 0) - (ly === 7 ? 0.08 : 0) + (hsh(x, y, 4) > 0.94 ? -0.1 : 0);
      g.fillStyle = `rgb(${(c.r * 255 * t) | 0},${(c.g * 255 * t) | 0},${(c.b * 255 * t) | 0})`;
      g.fillRect(x, y, 1, 1);
    }
  }, rep);
}
/** Grey detail tile multiplied over the biome vertex colours: pixel grass blades, clover, pebbles, ordered dither. */
export function terrainDetail(): THREE.Texture {
  return pixCanvas(64, 64, (g) => {
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const v = new Float32Array(64 * 64).fill(0.9);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) v[y * 64 + x] += Math.sin((x + Math.sin(y * 0.39) * 3) * 0.2945) * Math.sin((y + Math.sin(x * 0.29) * 3) * 0.1963) * 0.05 + (B[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.04;
    for (let i = 0; i < 70; i++) {
      const bx = Math.floor(hsh(i, 1, 7) * 64), by = Math.floor(hsh(i, 2, 7) * 64), h = 2 + Math.floor(hsh(i, 3, 7) * 3), lean = hsh(i, 4, 7) < 0.5 ? -1 : 1;
      for (let k = 0; k < h; k++) { const x = (bx + (k === h - 1 ? lean : 0) + 64) & 63, y = (by - k + 64) & 63; v[y * 64 + x] = k === h - 1 ? 1.08 : 1.0; }
      v[((by + 1) & 63) * 64 + bx] = 0.7;
    }
    for (let i = 0; i < 10; i++) {
      const px = Math.floor(hsh(i, 5, 9) * 64), py = Math.floor(hsh(i, 6, 9) * 64);
      for (const [dx, dy, t] of [[0, 0, 1.12], [1, 0, 0.95], [0, 1, 0.8], [1, 1, 0.72]] as [number, number, number][]) v[((py + dy) & 63) * 64 + ((px + dx) & 63)] = t;
    }
    for (let i = 0; i < 64 * 64; i++) { const t = Math.round(Math.max(0, Math.min(1.1, v[i])) * 20) / 20; const c = Math.min(255, Math.round(t * 232)); g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(i & 63, i >> 6, 1, 1); }
  }, [120, 120]);
}
/** Layered earth strata for the floating island's underside. */
export function strataTexture(): THREE.Texture {
  return pixCanvas(64, 32, (g) => {
    const pal = ['#2a1e1a', '#4a3a30', '#6a5444', '#8a7056', '#5a7a4a'];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
      const band = Math.floor((y + Math.sin(x * 0.2) * 1.5 + hsh(x >> 2, 0, 3) * 2) / 4);
      let k = 1 + (band % 3);
      if (y < 3) k = 4;
      if (hsh(x, y, 4) > 0.92) k = Math.max(0, k - 1);
      if (((y + (x >> 3)) & 7) === 0) k = 0;
      g.fillStyle = pal[k]; g.fillRect(x, y, 1, 1);
    }
  }, [24, 4]);
}
