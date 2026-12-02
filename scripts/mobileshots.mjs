import { chromium, devices } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:5191/?autostart';
const tag = process.argv[3] || 'before';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
for (const [vn, vp] of [['portrait', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]]) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: vp });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.__ltkd, null, { timeout: 120000 });
  await p.evaluate(() => { const L = window.__ltkd; L.tp(-12, -2); L.setTime(0.45); });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `artifacts/mobile/${tag}_${vn}_hud.png` });
  for (const k of ['beasts', 'shop', 'help']) {
    await p.evaluate((k) => window.__ltkd.game.menu(k), k);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `artifacts/mobile/${tag}_${vn}_${k}.png` });
    await p.evaluate(() => window.__ltkd.game.panels.close());
  }
  await ctx.close();
}
console.log('errors', errs.slice(0, 5));
await b.close();
