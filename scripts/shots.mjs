import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/?autostart';
const out = 'artifacts/shots/';
const b = await chromium.launch({ channel: 'chromium' });
const errs = [];
for (const [name, vp, mobile] of [['desk', { width: 1280, height: 720 }, false], ['mob', { width: 390, height: 780 }, true]]) {
  const p = await b.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  p.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.__ltkd, null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  const s0 = await p.evaluate(() => window.__ltkd.state());
  await p.screenshot({ path: out + name + '_town.png' });
  await p.evaluate(() => window.__ltkd.tp(-60, 40));
  await p.keyboard.down('d'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out + name + '_walk.png' });
  await p.keyboard.up('d'); await p.waitForTimeout(3000);
  const s1 = await p.evaluate(() => ({ ...window.__ltkd.state(), scale: window.__ltkd.game.renderScale, low: window.__ltkd.game.lowEnd }));
  await p.keyboard.press('b'); await p.waitForTimeout(800);
  await p.screenshot({ path: out + name + '_panel.png' });
  console.log(name, JSON.stringify(s0), JSON.stringify(s1));
  await p.close();
}
console.log('errors', errs);
await b.close();
