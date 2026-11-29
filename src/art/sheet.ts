import { speciesFrames, humanFrames, rideFrames } from './index';
import { ART } from './bestiary';
import { HUMANS } from './humans';
import { SPECIES_BY_ID } from '../data/species';
import { upscale } from './painter';
import { FLORA } from './flora';

const q = new URLSearchParams(location.search);
const out = document.getElementById('out')!;
const only = q.get('s');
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
(window as unknown as { done: boolean }).done = true;
