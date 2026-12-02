import * as THREE from 'three';
import { globalTime, SPRITE_TILT, BB_GEO } from '../render/billboard';
import type { SpriteTex } from '../render/sprites';
import { noiseTexture } from '../render/sprites';

/** Instanced HD-2D sprite props (trees, bamboo, mushrooms) with wind sway and alpha-correct shadows. */
export const ENV_SPRITES = ['house_a', 'house_b', 'house_c', 'inn', 'pagoda', 'forge', 'tower', 'shrine', 'stall', 'well', 'barn', 'incubator', 'arena_gate', 'dungeon_gate', 'bridge',
  'bamboo_2', 'pine', 'sakura', 'willow', 'maple_2', 'swamp_2', 'mushroom_2', 'bush_2', 'rock_moss', 'crystal', 'lantern', 'statue', 'npc_blacksmith'];

export function spriteInstances(st: SpriteTex, items: { x: number; y: number; z: number; h: number; flip: boolean }[], opts: { emissive?: number; sway?: number; shadow?: boolean } = {}): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({ map: st.tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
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
const shadowed = <T extends THREE.Object3D>(o: T): T => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

/** Curved east-asian roof: extruded profile with upturned eaves. */
function roofGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = w / 2 + 0.5;
  s.moveTo(-hw - 0.2, 0.25);
  s.quadraticCurveTo(-hw * 0.55, -0.05, 0, h);
  s.quadraticCurveTo(hw * 0.55, -0.05, hw + 0.2, 0.25);
  s.lineTo(hw, 0);
  s.quadraticCurveTo(hw * 0.5, -0.25, 0, h - 0.35);
  s.quadraticCurveTo(-hw * 0.5, -0.25, -hw, 0);
  s.lineTo(-hw - 0.2, 0.25);
  const g = new THREE.ExtrudeGeometry(s, { depth: d + 1.0, bevelEnabled: false });
  g.translate(0, 0, -(d + 1.0) / 2);
  return g;
}

export const nightMats: THREE.MeshStandardMaterial[] = [];
function glowMat(color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 1.5, roughness: 0.6 });
  nightMats.push(m);
  return m;
}

export function makeHouse(w: number, d: number, h: number, roof: string, wall = '#efe2c6'): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), texturedMat('stone', '#9a948a', [150, 145, 135], 40, 3));
  base.position.y = 0.25; g.add(base);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), texturedMat('plaster' + wall, wall, [235, 228, 210], 18, 2));
  walls.position.y = 0.5 + h / 2; g.add(walls);
  const wood = mat('wood', '#6b3a22');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, h + 0.2, 8), mat('lacquer', '#a3262a'));
    p.position.set(sx * (w / 2), 0.5 + h / 2, sz * (d / 2)); g.add(p);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3), wood);
  beam.position.y = 0.5 + h; g.add(beam);
  const r = new THREE.Mesh(roofGeometry(w, d, h * 0.75 + 0.6), mat('roof' + roof, roof, { roughness: 0.6 }));
  r.rotation.y = Math.PI / 2;
  r.position.y = 0.55 + h; g.add(r);
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, d + 1.6, 8), mat('gold', '#d8a440', { metalness: 0.6, roughness: 0.35 }));
  ridge.rotation.x = Math.PI / 2; ridge.position.y = 0.5 + h + h * 0.75 + 0.55; g.add(ridge);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), wood);
  door.position.set(0, 1.25, d / 2 + 0.01); g.add(door);
  for (const sx of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), glowMat('#ffcf7a'));
    win.position.set(sx * w * 0.3, 0.5 + h * 0.6, d / 2 + 0.01); g.add(win);
  }
  return shadowed(g);
}

export function makeLantern(color = '#ff5a3a'): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), mat('wood', '#6b3a22'));
  post.position.y = 1.1; g.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), mat('wood', '#6b3a22'));
  arm.position.set(0.3, 2.1, 0); g.add(arm);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), glowMat(color));
  lamp.scale.y = 1.3; lamp.position.set(0.55, 1.75, 0); g.add(lamp);
  return shadowed(g);
}

const rockMats = new Map<string, THREE.MeshStandardMaterial>();
export function makeRock(seed: number, size: number, color: string): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(size, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 + seed * 1.3) * 0.18 + Math.sin(v.y * 4 + seed) * 0.08;
    v.multiplyScalar(1 + n);
    v.y *= 0.7;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  let mat = rockMats.get(color);
  if (!mat) rockMats.set(color, (mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true })));
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function makeCrystal(color: string): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 1.8, roughness: 0.2, metalness: 0.1, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.35 + Math.random() * 0.3, 0), m);
    c.scale.y = 2 + Math.random() * 1.5;
    c.position.set((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8);
    c.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 3, (Math.random() - 0.5) * 0.6);
    g.add(c);
  }
  return shadowed(g);
}

export function makeFence(len: number, posts: number): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('fence', '#8a5a34');
  for (let i = 0; i <= posts; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 6), wood);
    p.position.set(-len / 2 + (len * i) / posts, 0.55, 0); g.add(p);
  }
  for (const y of [0.45, 0.85]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), wood);
    r.position.y = y; g.add(r);
  }
  return shadowed(g);
}

export function makeStall(cloth: string): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('wood', '#6b3a22');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), wood);
    p.position.set(sx * 1.2, 1.1, sz * 0.8); g.add(p);
  }
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 1.4), wood);
  table.position.y = 0.9; g.add(table);
  const aw = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.8, 12, 1, true, 0, Math.PI), mat('cloth' + cloth, cloth, { side: THREE.DoubleSide }));
  aw.rotation.z = Math.PI / 2; aw.scale.set(1, 1, 0.55); aw.position.y = 2.2; g.add(aw);
  const goods = ['#ff6a4a', '#ffd04a', '#6fe38a', '#5cc4ff', '#c86bff'];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat('good' + i, goods[i], { emissive: new THREE.Color(goods[i]), emissiveIntensity: 0.4 }));
    b.position.set(-0.9 + i * 0.45, 1.08, 0.1); g.add(b);
  }
  return shadowed(g);
}

export function makeGate(color: string): { group: THREE.Group; portal: THREE.ShaderMaterial } {
  const g = new THREE.Group();
  const lac = mat('lacquer', '#a3262a');
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 5, 10), lac);
    p.position.set(sx * 2.2, 2.5, 0); g.add(p);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.5, 10), texturedMat('stone', '#9a948a', [150, 145, 135], 40));
    b.position.set(sx * 2.2, 0.25, 0); g.add(b);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 0.6), mat('dark', '#2a1a14'));
  top.position.y = 5.1; g.add(top);
  const top2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.3, 0.45), lac);
  top2.position.y = 4.3; g.add(top2);
  shadowed(g);
  const portal = new THREE.ShaderMaterial({
    uniforms: { uTime: globalTime, uColor: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; p.y *= 1.15; float r = length(p); float a = atan(p.y, p.x);
        float sw = sin(a * 5.0 + r * 12.0 - uTime * 3.5) * 0.5 + 0.5;
        float edge = smoothstep(1.0, 0.82, r);
        float core = smoothstep(0.55, 0.0, r);
        vec3 c = uColor * (sw * 1.4 + 0.4) * edge + vec3(1.0) * core * 0.8 + uColor * smoothstep(0.75, 0.95, r) * edge * 2.5;
        gl_FragColor = vec4(c * 1.6, edge * (0.55 + sw * 0.35)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(4, 4.2), portal);
  pm.position.y = 2.2; g.add(pm);
  return { group: g, portal };
}

export function makeFountain(): THREE.Group {
  const g = new THREE.Group();
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(3.2, 0), new THREE.Vector2(3.3, 0.6), new THREE.Vector2(3.0, 0.65), new THREE.Vector2(2.9, 0.3), new THREE.Vector2(0.6, 0.3), new THREE.Vector2(0.5, 1.6), new THREE.Vector2(1.3, 1.8), new THREE.Vector2(1.2, 2.0), new THREE.Vector2(0.3, 2.1), new THREE.Vector2(0.2, 3.0), new THREE.Vector2(0, 3.1)];
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), texturedMat('marble', '#e8e2d6', [196, 190, 178], 20, 4));
  g.add(b);
  const w = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), new THREE.MeshStandardMaterial({ color: '#59c8e8', emissive: new THREE.Color('#2a8ac0'), emissiveIntensity: 0.6, roughness: 0.1, transparent: true, opacity: 0.85 }));
  w.rotation.x = -Math.PI / 2; w.position.y = 0.55; g.add(w);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), glowMat('#8ff5ff'));
  orb.position.y = 3.4; g.add(orb);
  return shadowed(g);
}

export function makeStatueBoard(): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('wood', '#6b3a22');
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), wood); p.position.set(sx * 1.1, 1.2, 0); g.add(p); }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.12), texturedMat('board', '#c89a5a', [200, 154, 90], 30));
  board.position.y = 1.7; g.add(board);
  const colors = ['#fff3d0', '#ffe0a0', '#f0f0f0', '#ffd0d0'];
  for (let i = 0; i < 6; i++) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.5), mat('note' + (i % 4), colors[i % 4]));
    n.position.set(-0.8 + (i % 3) * 0.8, 1.95 - Math.floor(i / 3) * 0.6, 0.07); n.rotation.z = (i * 0.37) % 0.3 - 0.15; g.add(n);
  }
  const roof = new THREE.Mesh(roofGeometry(2.0, 0.4, 0.5), mat('roof#2f6a5a', '#2f6a5a'));
  roof.rotation.y = Math.PI / 2; roof.position.y = 2.45; g.add(roof);
  return shadowed(g);
}

export function makePedestal(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.8, 8), texturedMat('marble', '#e8e2d6', [196, 190, 178], 20, 4));
  s.position.y = 0.4; g.add(s);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 6, 24), glowMat('#ffd86a'));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.85; g.add(ring);
  return shadowed(g);
}
