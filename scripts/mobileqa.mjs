import { chromium, devices } from 'playwright';
const url = process.env.URL || 'http://127.0.0.1:5188/?autostart';
const land = !!process.env.LAND;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ ...devices['iPhone 13'], ...(land ? { viewport: { width: 844, height: 390 } } : {}) });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGE ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('err ' + m.text()); });
await p.addInitScript(() => { if (!sessionStorage.getItem('k')) { localStorage.clear(); sessionStorage.setItem('k', '1'); } });
await p.goto(url);
await p.waitForFunction(() => window.__ltkd, null, { timeout: 40000 });
await p.waitForTimeout(3000);
const D = 'artifacts/qa/mobile/' + (land ? 'land-' : '');
const counts = await p.evaluate(async () => {
  const m = await import('/src/data/skills.ts').catch(() => null);
  if (!m) return 'n/a (prod build)';
  return { hero: m.HERO_SKILLS.length, sp: Object.fromEntries(Object.entries(m.SKILLS).map(([k, v]) => [k, v.length])) };
});
console.log('skills', JSON.stringify(counts));
console.log('touchdev', await p.evaluate(() => document.body.classList.contains('touchdev')), 'skb', await p.locator('.skb').count());
await p.screenshot({ path: D + 'hud-lv1.png' });
// overlap check of HUD controls
const boxes = await p.evaluate(() => {
  const r = (s) => [...document.querySelectorAll(s)].map((e) => { const b = e.getBoundingClientRect(); return { s, x: b.x, y: b.y, w: b.width, h: b.height }; }).filter((b) => b.w > 0);
  return [...r('.skbar'), ...r('.touch'), ...r('.stick'), ...r('.team'), ...r('.menu'), ...r('.minimap'), ...r('.herobox')];
});
const ov = [];
for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], c = boxes[j]; if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) ov.push(a.s + '×' + c.s); }
console.log('boxes', boxes.map((b) => `${b.s}@${b.x|0},${b.y|0} ${b.w|0}x${b.h|0}`).join(' | '));
console.log('overlaps', ov.join(', ') || 'none');
// level up and spawn targets
await p.evaluate(() => { const L = window.__ltkd, g = L.game; g.save.lvl = 20; g.hero.invuln = 999; L.tp(-38, -46);
  for (let i = 0; i < 4; i++) { const e = L.spawn('phongthu', 12); e.pos.x = g.hero.pos.x + 4 + i * 0.7; e.pos.z = g.hero.pos.z + (i - 1.5) * 1.2; e.aggro = false; e.stun = 99; e.st.hp *= 40; e.setHp(e.st.hp); } });
await p.waitForTimeout(800);
for (let k = 0; k < 8; k++) {
  await p.locator('.skb').nth(k).tap();
  await p.waitForTimeout(k === 7 ? 500 : 350);
  if (k === 3 || k === 7 || k === 5) await p.screenshot({ path: `${D}hero-s${k + 1}.png` });
  await p.waitForTimeout(400);
}
console.log('heroCds', await p.evaluate(() => window.__ltkd.game.heroCds.map((c) => c.toFixed(1)).join(',')));
await p.screenshot({ path: D + 'cooldowns.png' });
// long-press on a button and on a card: contextmenu must be cancelled, no selection
const lp = await p.evaluate(() => {
  const out = {};
  for (const s of ['.skb', '.tb-atk', '.card', '.zone', '.herobox']) {
    const el = document.querySelector(s); if (!el) continue;
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); el.dispatchEvent(ev);
    const st = new Event('selectstart', { bubbles: true, cancelable: true }); el.dispatchEvent(st);
    out[s] = { ctx: ev.defaultPrevented, sel: st.defaultPrevented, us: getComputedStyle(el).webkitUserSelect || getComputedStyle(el).userSelect, callout: getComputedStyle(el).webkitTouchCallout };
  }
  return out;
});
console.log('longpress', JSON.stringify(lp));
// team card tap -> beast skill; menu buttons
await p.locator('.team .card').nth(1).tap(); await p.waitForTimeout(300);
for (const k of ['beasts', 'bag', 'dex', 'map', 'help']) {
  await p.locator(`.menu [data-k="${k}"]`).tap({ timeout: 20000 }); await p.waitForTimeout(500);
  const cur = await p.evaluate(() => window.__ltkd.game.panels.current);
  if (k === 'help' || k === 'bag') await p.screenshot({ path: `${D}panel-${k}.png` });
  console.log('menu', k, '->', cur);
  await p.locator('.layer.on .x').first().tap({ timeout: 20000 }); console.log('  closed ->', await p.evaluate(() => window.__ltkd.game.panels.current));
  await p.waitForTimeout(250);
}
// input stays selectable
console.log('inputSel', await p.evaluate(() => { const i = document.createElement('input'); document.body.append(i); const v = getComputedStyle(i).webkitUserSelect || getComputedStyle(i).userSelect; i.remove(); return v; }));
console.log('errors', errs.slice(0, 8).join('\n') || 'none');
await b.close();
