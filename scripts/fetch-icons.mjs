// Resolves item icon queries to CC0 16x16 sprites from assets.scode.pw and stores 64px PNGs in public/items/.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const BASE = 'https://assets.scode.pw';
const src = readFileSync('src/data/items.ts', 'utf8');
const pairs = [...src.matchAll(/I\('(\w+)',[^\n]*'([^']+)'\),?\n/g)].map((m) => [m[1], m[2]]);
for (const [slot, q] of [...src.matchAll(/(\w+): \{ name: \[[^\]]+\], main: [^\n]*icon: '([^']+)' \}/g)].map((m) => [m[1], m[2]])) pairs.push(['gear_' + slot, q]);
const pick = JSON.parse(process.argv[2] ?? '{}');
mkdirSync('public/items', { recursive: true });
const used = {};
for (const [id, q] of pairs) {
  const r = await (await fetch(`${BASE}/api/search?q=${encodeURIComponent(q)}&limit=8`)).json();
  const res = r.results ?? [];
  const sel = pick[id] !== undefined ? res[pick[id]] : res[0];
  if (!sel) { console.log('NONE', id, q); continue; }
  used[id] = { sid: sel.id, caption: sel.caption, alts: res.map((x) => x.caption).slice(0, 6) };
  writeFileSync(`public/items/${id}.png`, Buffer.from(await (await fetch(`${BASE}/api/sprite?id=${sel.id}&scale=4`)).arrayBuffer()));
}
writeFileSync('scripts/icons-used.json', JSON.stringify(used, null, 1));
console.log(Object.keys(used).length, 'icons');
