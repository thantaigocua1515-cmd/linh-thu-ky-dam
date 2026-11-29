import { speciesFrames, humanFrames, rideFrames } from './index';
import { ART } from './bestiary';
import { HUMANS } from './humans';
import { SPECIES_BY_ID } from '../data/species';
import { upscale } from './painter';
import { FLORA } from './flora';
import { archPaint, fountainFrames } from './architecture';
import { loadCutouts, cutFrames, CUT_DIRS, CUT_RIG } from './cutout';

const q = new URLSearchParams(location.search);
const out = document.getElementById('out')!;
const only = q.get('s');
await loadCutouts('/sprites/');
const zoom = Number(q.get('z') ?? 3);
const row = (label: string, fill: (r: HTMLDivElement) => void) => {
  const r = document.createElement('div'); r.className = 'row';
  const t0 = performance.now(); fill(r);
  r.prepend(`${(performance.now() - t0).toFixed(0)}ms ${label} `); out.appendChild(r);
};
if (q.get('h')) for (const k of Object.keys(HUMANS)) row(k, (r) => {
  for (const v of ['side', 'front', 'back'] as const) for (const m of ['idle', 'move', 'atk'] as const) for (const f of humanFrames(k, v, m)) r.appendChild(upscale(f.color, zoom));
});
const rides = q.get('r');
if (rides) for (const id of rides.split(',')) row('ride ' + id, (r) => {
  const s = rideFrames(id, SPECIES_BY_ID[id].size, q.get('hero') ?? 'hero_nu');
  for (const f of [...s.idle, ...s.move]) r.appendChild(upscale(f.color, zoom));
});
if (only) for (const id of Object.keys(ART)) {
  if (!only.split(',').includes(id)) continue;
  row(id, (r) => { for (const m of ['idle', 'move', 'atk'] as const) for (const f of speciesFrames(id, SPECIES_BY_ID[id].size, m)) r.appendChild(upscale(f.color, zoom)); });
}
if (q.get('f')) row('flora', (r) => { for (const k of Object.keys(FLORA)) r.appendChild(upscale(FLORA[k]().color, zoom)); });
if (q.get('a')) {
  const keys = ['a_house:5,4,2.4,#2f6a5a,1,2,0', 'a_house:4.5,4,2.2,#8a2a2a,2,1,0', 'a_house:5,4,2.6,#2a4a7a,3,2,1', 'a_pavilion', 'a_gate:#5effa0', 'a_stall:#d8423a', 'a_board', 'a_altar', 'a_lamp:#ffcf5a', 'a_post:#ff5a3a', 'a_fence', 'a_fpost', 'a_rock:bamboo,0', 'a_rock:swamp,1', 'a_rock:volcano,2', 'a_crystal:#c45cff', 'a_crystal:#5cffd0'];
  row('arch', (r) => { for (const k of keys) { const p = archPaint(k)!; r.appendChild(upscale(p.color, zoom)); } });
  row('fountain', (r) => { for (const f of fountainFrames(4)) r.appendChild(upscale(f.color, zoom)); });
}
if (q.get('c')) {
  for (const k of Object.keys(CUT_RIG)) for (const m of ['idle', 'move', 'atk'] as const) row(k + ' ' + m, (r) => { for (const d of CUT_DIRS) for (const f of cutFrames(k, d, m)) r.appendChild(upscale(f.color, zoom)); });
}
(window as unknown as { done: boolean }).done = true;
