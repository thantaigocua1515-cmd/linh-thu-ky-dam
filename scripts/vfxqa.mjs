import { chromium } from 'playwright';
const url = process.env.URL || 'http://127.0.0.1:5188/?autostart';
const vw = +(process.env.W || 1280), vh = +(process.env.H || 720);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: vw, height: vh } });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGE ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
p.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url()));
p.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
await p.addInitScript(() => { if (!sessionStorage.getItem('k')) { localStorage.clear(); sessionStorage.setItem('k', '1'); } });
await p.goto(url);
await p.waitForFunction(() => window.__ltkd, null, { timeout: 30000 });
await p.waitForTimeout(2500);
const P = process.env.P || '';
const shot = (n) => p.screenshot({ path: `artifacts/qa/vfx/${P}${n}.png` });
const species = (process.env.SP ?? 'hoakylan,loiung,thuymang,docdiep').split(',').filter(Boolean);
await p.evaluate(() => { const g = window.__ltkd.game; g.save.gold = 99999; g.persist(); });
for (const sp of species) {
  await p.evaluate((sp) => {
    const L = window.__ltkd, g = L.game;
    g.mode === 'world' && L.tp(-38, -46);
    const mk = g.save.beasts.find((x) => x.sp === sp) ?? (() => { const bb = { ...g.save.beasts[0] }; return null; })();
    void mk;
  }, sp);
  // add a Lv30 beast of the species as fighter slot 0 via game api
  const names = await p.evaluate((sp) => {
    const L = window.__ltkd, g = L.game;
    const before = g.save.beasts.length;
    L.spawn(sp, 30); const w = g.wilds[g.wilds.length - 1]; const b = w.beast; g.scene.remove(w.bb.root); g.wilds.pop();
    b.uid = 'qa' + sp; g.save.beasts.push(b); g.setFighter(0, b.uid);
    const a = g.fighters[0]; a.refreshSkills();
    for (let i = 0; i < 4; i++) { const e = L.spawn('phongthu', 30); e.pos.x = g.hero.pos.x + 4 + i * 0.6; e.pos.z = g.hero.pos.z + (i - 1.5) * 1.2; e.aggro = false; e.stun = 99; g.hero.invuln = 999; e.setHp(e.st.hp); e.st.hp *= 30; e.setHp(e.st.hp); }
    void before; return a.skills.map((s) => s.name + '/' + s.kind);
  }, sp);
  console.log(sp, names.join(', '));
  await p.waitForTimeout(800);
  for (let k = 0; k < names.length; k++) {
    await p.evaluate((k) => { const g = window.__ltkd.game; const a = g.fighters[0]; a.cds.fill(0); a.skillCd = 0; a.atkCd = 9; const foes = g.wilds.filter((w) => !w.dead); const t = foes[0]; g.combat.cast(a, a.skills[k], a.beast.lvl, t, foes, [g.hero, a]); a.useSkill(k); }, k);
    for (const [i, ms] of [[0, 120], [1, 250], [2, 350], [3, 500]].entries()) { await p.waitForTimeout(ms[1]); if (k < 4) await shot(`${sp}-s${k}-f${i}`); }
    await p.waitForTimeout(600);
  }
  await p.evaluate(() => { const g = window.__ltkd.game; for (const w of g.wilds) if (w.side === 'wild') w.setHp(0); g.combat.clear?.(); });
  await p.waitForTimeout(400);
}
// items
await p.evaluate(() => { const g = window.__ltkd.game; ['ruongGo', 'ruongNgoc', 'danLuc', 'danHo', 'cuonVe', 'danTinh', 'tuiVang', 'trungHoa', 'phuHoa'].forEach((id) => (g.save.bag[id] = (g.save.bag[id] ?? 0) + 2)); g.refresh(); });
await p.keyboard.press('KeyI'); await p.waitForTimeout(700); await shot('bag-all');
const ui = await p.evaluate(() => [...document.querySelectorAll('.irow')].length);
console.log('bag rows', ui);
await p.evaluate(() => window.__ltkd.game.useItem('ruongNgoc')); await p.waitForTimeout(600); await shot('chest-open');
await p.evaluate(() => { const g = window.__ltkd.game; g.useItem('danLuc'); g.useItem('danHo'); g.useItem('danTinh'); }); await p.waitForTimeout(500); await shot('buffs');
await p.evaluate(() => window.__ltkd.game.panels.bag('gear')); await p.waitForTimeout(300); await shot('bag-gear');
const eq = await p.evaluate(() => { const g = window.__ltkd.game; const gr = g.save.gear[0]; if (!gr) return 'no gear'; const before = g.fighters[0].st.atk; g.equipGear(gr.uid, g.save.fighters[0]); return `equip ${gr.name} ${JSON.stringify(gr.bonus)} atk ${before}->${g.fighters[0].st.atk}`; });
console.log(eq); await shot('bag-gear-eq');
await p.evaluate(() => window.__ltkd.game.panels.shop('dan')); await p.waitForTimeout(300); await shot('shop');
await p.evaluate(() => { const g = window.__ltkd.game; g.buy('danHoi', 1); g.sellItem('tuiVang'); g.useItem('cuonVe'); g.panels.close(); }); await p.waitForTimeout(1500); await shot('home');
console.log('state', JSON.stringify(await p.evaluate(() => ({ ...window.__ltkd.state(), bag: window.__ltkd.game.save.bag, gear: window.__ltkd.game.save.gear.length, sheets: window.__ltkd.game.sheets.active() }))));
await p.evaluate(() => window.__ltkd.tp(40, 44)); await p.waitForTimeout(3000); await shot('volcano');
console.log('ERRORS:\n' + [...new Set(errs)].slice(0, 25).join('\n'));
await b.close();
