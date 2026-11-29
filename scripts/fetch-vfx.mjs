// Downloads the pixelfx sheets referenced by src/data/skills.ts (+ extras) from assets.scode.pw (MIT).
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
const BASE = 'https://assets.scode.pw';
const src = ['src/data/skills.ts', 'src/game/Game.ts', 'src/game/Combat.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
const extra = ['ui/level-up', 'spawn/egg-hatch', 'spawn/coin-drop', 'pickups/chest-open', 'pickups/loot-beam', 'status/stunned', 'status/slowed', 'impacts/hit-spark'];
const ids = [...new Set([...src.matchAll(/'([a-z]+\/[a-z-]+)'/g)].map((m) => m[1]).concat(extra))];
const index = {};
for (const id of ids) {
  const out = `public/vfx/${id}`;
  mkdirSync(dirname(out), { recursive: true });
  const meta = await (await fetch(`${BASE}/vfx/${id}.json`)).json();
  if (!existsSync(out + '.webp')) writeFileSync(out + '.webp', Buffer.from(await (await fetch(`${BASE}/vfx/${id}.webp`)).arrayBuffer()));
  index[id] = { fps: meta.fps, frames: meta.frames?.length ?? meta.frameCount ?? meta.frames, w: meta.frameWidth, h: meta.frameHeight, cols: meta.columns, pivot: meta.pivot, loop: !!meta.loop };
  console.log(id, JSON.stringify(index[id]));
}
writeFileSync('public/vfx/index.json', JSON.stringify(index));
