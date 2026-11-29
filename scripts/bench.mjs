import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium' });
const measure = (p) => p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(+(n / 6).toFixed(1)); }; requestAnimationFrame(f); }));
for (const port of process.argv.slice(2)) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://localhost:${port}/?autostart`);
  await p.waitForFunction(() => window.__ltkd, null, { timeout: 60000 });
  await p.waitForTimeout(3000);
  const out = { port };
  for (const [name, x, z] of [['town', 0, 7], ['volcano', -60, 40], ['bamboo', 60, 40]]) {
    await p.evaluate(([x, z]) => window.__ltkd.tp(x, z), [x, z]); await p.waitForTimeout(2500);
    const g = await p.evaluate(() => { const s = window.__ltkd.state(); return { calls: s.calls, tris: s.tris, scale: window.__ltkd.game.renderScale }; });
    out[name] = { raf: await measure(p), ...g };
  }
  console.log(JSON.stringify(out));
  await p.close();
}
await b.close();
