import type { Save } from './save';
import { ITEM } from '../data/items';

const LEGACY = ['phu', 'phuCao', 'phuThan', 'qua'] as const;
type Legacy = (typeof LEGACY)[number];
const isLegacy = (id: string): id is Legacy => (LEGACY as readonly string[]).includes(id);

export function migrateInv(s: Save): void {
  s.bag ??= {};
  s.gear ??= [];
}
export function count(s: Save, id: string): number {
  return isLegacy(id) ? s.items[id] : s.bag?.[id] ?? 0;
}
export function addItem(s: Save, id: string, n = 1): void {
  if (!ITEM[id]) return;
  if (isLegacy(id)) s.items[id] += n;
  else { s.bag ??= {}; s.bag[id] = (s.bag[id] ?? 0) + n; }
}
export function takeItem(s: Save, id: string, n = 1): boolean {
  if (count(s, id) < n) return false;
  if (isLegacy(id)) s.items[id] -= n;
  else { s.bag![id] -= n; if (s.bag![id] <= 0) delete s.bag![id]; }
  return true;
}
export function owned(s: Save): [string, number][] {
  const out: [string, number][] = LEGACY.map((k) => [k, s.items[k]] as [string, number]).filter(([, n]) => n > 0);
  for (const [k, n] of Object.entries(s.bag ?? {})) if (n > 0 && ITEM[k]) out.push([k, n]);
  return out;
}
