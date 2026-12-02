import './styles.css';
if (navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches) document.body.classList.add('touchdev');
const editable = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
for (const ev of ['contextmenu', 'selectstart', 'dragstart'] as const) document.addEventListener(ev, (e) => { if (!editable(e.target)) e.preventDefault(); });
import { Game } from './game/Game';
import { loadAnims, loadSprite } from './render/sprites';
import { SPECIES } from './data/species';
import { HERO_DIRS } from './game/Hero';
import { ENV_SPRITES } from './world/props';
import { loadSave, newSave, writeSave, type Save } from './state/save';
import { h, esc } from './ui/dom';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const BASE = import.meta.env.BASE_URL;

const title = h('div', 'title');
title.innerHTML = `<div class="tbg"></div><div class="tcard">
  <div class="logo"><small>HD-2D · Săn bắt · Thu phục · Đấu linh thú</small><h1>Linh Thú Kỳ Đàm</h1><div class="sub">靈獸奇譚</div></div>
  <div class="tparade">${['linhho', 'hoakylan', 'thuymang', 'loiung', 'thanhloc', 'docdiep'].map((s, i) => `<img src="${BASE}sprites/${s}.png" style="--i:${i}" alt="">`).join('')}</div>
  <div class="tbody"><div class="load"><div class="lbar"><i></i></div><span>Đang triệu hồi linh khí…</span></div></div>
</div>`;
ui.append(title);
const body = title.querySelector('.tbody') as HTMLElement;
const bar = title.querySelector('.lbar i') as HTMLElement;

async function preload(): Promise<void> {
  const keys: [string, string][] = SPECIES.map((s) => [s.id, s.id + '.png']);
  for (const hk of ['hero_nam', 'hero_nu']) for (const d of HERO_DIRS) keys.push([`${hk}/${d}`, `${hk}/${d}.png`]);
  for (const t of ['t_bamboo', 't_maple', 't_swamp', 't_mushroom', 't_volcano', 't_bush', 'npc_thuongnhan', 'npc_truonglao', 'egg']) keys.push([t, t + '.png']);
  for (const e of ENV_SPRITES) keys.push(['env/' + e, 'env/' + e + '.png']);
  let done = 0;
  await Promise.all([loadAnims(), ...keys.map(([k, p]) => loadSprite(k, p).then(() => { done++; bar.style.width = ((done / keys.length) * 100).toFixed(0) + '%'; }))]);
}

function start(save: Save): void {
  title.classList.add('out');
  setTimeout(() => title.remove(), 900);
  const g = new Game(canvas, save, ui);
  g.start();
}

function menu(): void {
  const ex = loadSave();
  body.innerHTML = '';
  if (ex) {
    const c = h('button', 'btn big gold', `Tiếp tục hành trình<small>${esc(ex.name)} · Lv ${ex.lvl} · ${ex.beasts.length} linh thú</small>`);
    c.onclick = () => start(ex);
    body.append(c);
  }
  const form = h('div', 'newg');
  let hero: Save['hero'] = 'hero_nu';
  form.innerHTML = `<div class="pick">${(['hero_nu', 'hero_nam'] as const).map((k) => `<button type="button" class="hpick${k === hero ? ' on' : ''}" data-k="${k}"><img src="${BASE}sprites/${k}/south.png" alt=""><span>${k === 'hero_nu' ? 'Nữ Ngự Thú Sư' : 'Nam Ngự Thú Sư'}</span></button>`).join('')}</div>
    <label class="nm">Danh hiệu<input maxlength="16" placeholder="Nhập tên của bạn" value="${ex ? '' : 'Lữ Khách'}"></label>`;
  const go = h('button', 'btn big' + (ex ? '' : ' gold'), ex ? 'Hành trình mới' : 'Bắt đầu hành trình');
  form.append(go);
  body.append(form);
  form.querySelectorAll<HTMLButtonElement>('.hpick').forEach((b) => b.addEventListener('click', () => { hero = b.dataset.k as Save['hero']; form.querySelectorAll('.hpick').forEach((x) => x.classList.toggle('on', x === b)); }));
  const inp = form.querySelector('input')!;
  go.onclick = () => {
    if (ex && !confirm('Bắt đầu lại sẽ xoá dữ liệu cũ trên máy này. Tiếp tục?')) return;
    const s = newSave(inp.value.trim() || 'Lữ Khách', hero); writeSave(s); start(s);
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
}

void preload().then(() => {
  const q = new URLSearchParams(location.search);
  if (q.has('autostart')) { const s = loadSave() ?? newSave('Thử Nghiệm', 'hero_nu'); writeSave(s); start(s); return; }
  menu();
});
