// Motion evidence: one representative skill per kind (+ hero skills), 4 frames each covering anticipation → climax → payload → aftermath.
import { chromium } from 'playwright';
const url = process.env.URL || 'http://127.0.0.1:5188/?autostart';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGE ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(() => { if (!sessionStorage.getItem('k')) { localStorage.clear(); sessionStorage.setItem('k', '1'); } });
await p.goto(url);
await p.waitForFunction(() => window.__ltkd, null, { timeout: 30000 });
await p.waitForTimeout(2500);
const D = 'artifacts/qa/vfx2/';
const only = (process.env.KINDS || '').split(',').filter(Boolean);
const plan = await p.evaluate(async () => {
  const m = await import('/src/data/skills.ts');
  const seen = {}, out = [];
  for (const [sp, l] of Object.entries(m.SKILLS)) { if (sp.startsWith('boss')) continue; l.forEach((s, i) => { const key = s.kind + (s.unlock >= 25 ? '+' : ''); if (!seen[key]) { seen[key] = 1; out.push([sp, i, s.name, key]); } }); }
  return out;
});
const run = plan.filter(([, , , k]) => !only.length || only.includes(k.replace('+', '')));
const heroIdx = (process.env.HERO ?? '0,1,2,3,4,5,6,7').split(',').filter(Boolean).map(Number);
await p.evaluate(() => { const L = window.__ltkd, g = L.game; g.zoom = 0.65; g.save.lvl = 30; g.hero.setLevel(30); g.hero.invuln = 1e9; });
const foes = () => p.evaluate(() => {
  const L = window.__ltkd, g = L.game;
  for (const w of g.wilds) if (w.side === 'wild') w.setHp(0);
  g.combat.clear(); g.vfx.clear();
  window.__qaFoes = [];
  for (let i = 0; i < 4; i++) { const e = L.spawn('phongthu', 30); window.__qaFoes.push(e); e.pos.x = g.hero.pos.x + 3 + (i % 2) * 1.2; e.pos.z = g.hero.pos.z + (i - 1.5) * 1.3; e.aggro = false; e.stun = 99; e.st.hp *= 40; e.setHp(e.st.hp); }
});
// SwiftShader renders ~1-20 fps, so advance simulated time deterministically (60 Hz steps) before each capture.
const step = (ms) => p.evaluate((ms) => { const g = window.__ltkd.game; for (let i = 0; i < Math.round(ms / 16.7); i++) g.update(1 / 60); g.renderer.info.reset(); g.post.render(1 / 60, g.scene, g.camera); return g.renderer.info.render.calls; }, ms);
const frames = async (tag) => {
  let peak = 0;
  for (const [i, ms] of [[0, 200], [1, 250], [2, 300], [3, 550]]) {
    peak = Math.max(peak, await step(ms));
    await p.screenshot({ path: `${D}${tag}-f${i}.png`, clip: { x: 240, y: 60, width: 800, height: 450 } });
  }
  return peak;
};
for (const [sp, k, name, kind] of run) {
  await foes();
  await p.evaluate(([sp, k]) => {
    const L = window.__ltkd, g = L.game;
    L.spawn(sp, 30); const w = g.wilds[g.wilds.length - 1]; const bb = w.beast; g.scene.remove(w.bb.root); g.wilds.pop();
    bb.uid = 'qa' + sp + k; g.save.beasts.push(bb); g.setFighter(0, bb.uid);
    const a = g.fighters[0]; a.refreshSkills(); a.atkCd = 99;
    a.pos.set(g.hero.pos.x + 1, 0, g.hero.pos.z);
  }, [sp, k]);
  await step(300);
  await p.evaluate((k) => { const g = window.__ltkd.game, a = g.fighters[0]; const fs = window.__qaFoes; g.combat.cast(a, a.skills[k], 30, fs[0], fs, [g.hero, a]); }, k);
  const calls = await frames(kind.replace('+', 'U'));
  console.log(kind.padEnd(8), sp.padEnd(10), name, 'calls', calls);
}
for (const i of heroIdx) {
  await foes();
  await p.evaluate((i) => { const g = window.__ltkd.game; g.heroCds.fill(0); g.heroTarget = window.__qaFoes[0]; g.castHero(i); }, i);
  const calls = await frames('hero' + i);
  console.log('hero', i, 'calls', calls);
}
console.log('idle calls', await step(100));
console.log('errors', errs.length ? errs.slice(0, 6).join('\n') : 'none');
await b.close();
