import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://127.0.0.1:5191/?autostart';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto(url);
await p.waitForFunction(() => window.__ltkd, null, { timeout: 90000 });
await p.evaluate(() => { window.__ltkd.tp(0, 14); window.__ltkd.setTime(0.5); window.__ltkd.game.zoom = 0.65; });
await p.waitForTimeout(2500);
const ids = ['hoakylan', 'nhamquy', 'docthiem', 'loiung', 'thanhloc', 'truchung', 'linhho', 'phongthu', 'thuymang', 'hoatuoc', 'tinhthach', 'docdiep', 'linhdang', 'viemlang', 'ngacthu'];
const kinds = await p.evaluate((ids) => { const o = {}; for (const id of ids) { const a = window.__ltkd.spawn(id, 3); const k = a.sp.skill.kind; a.dead = true; a.bb.root.visible = false; (o[k] ??= []).push(id); } return o; }, ids);
console.log(JSON.stringify(kinds));
const pick = process.argv[3] ? process.argv[3].split(',') : Object.values(kinds).map((v) => v[0]);
for (const id of pick) {
  await p.evaluate((id) => {
    const L = window.__ltkd, g = L.game;
    for (const w of g.wilds) { w.dead = true; w.bb.root.visible = false; }
    const c = L.spawn(id, 5); c.pos.set(g.hero.pos.x - 1.5, 0, g.hero.pos.z + 0.5); c.aggro = false;
    const t1 = L.spawn('linhho', 3); t1.pos.set(g.hero.pos.x + 3.5, 0, g.hero.pos.z + 0.5);
    const t2 = L.spawn('linhho', 3); t2.pos.set(g.hero.pos.x + 4.5, 0, g.hero.pos.z - 1.5);
    for (const t of [t1, t2]) { t.st.hp = t.hp = 1e6; t.aggro = false; }
    window.__cast = () => g.combat.cast(c, c.sp.skill, t1, [t1, t2], [c, g.hero]);
  }, id);
  await p.waitForTimeout(400);
  await p.evaluate(() => window.__cast());
  let last = 0;
  for (const [i, ms] of [60, 200, 420, 800, 1300].entries()) { await p.waitForTimeout(ms - last); last = ms; await p.screenshot({ path: `artifacts/vfx/${id}_${i}.png`, clip: { x: 200, y: 60, width: 560, height: 400 } }); }
  await p.waitForTimeout(1500);
}
await b.close();
