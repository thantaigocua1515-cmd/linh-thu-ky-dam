import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
await p.goto('http://localhost:4173/?autostart');
await p.waitForFunction(() => window.__ltkd, null, { timeout: 60000 });
await p.evaluate(() => { window.__ltkd.tp(40, -40); });
await p.waitForTimeout(2500);
await p.evaluate(() => { const a = window.__ltkd.spawn('loiung', 3); a.ai = 'idle'; });
await p.waitForTimeout(800);
for (let i = 0; i < 6; i++) { await p.screenshot({ path: `artifacts/shots/motion_${i}.png`, clip: { x: 300, y: 120, width: 420, height: 300 } }); await p.waitForTimeout(90); }
await p.keyboard.press('Space'); await p.waitForTimeout(60);
await p.screenshot({ path: 'artifacts/shots/motion_attack.png', clip: { x: 300, y: 120, width: 420, height: 300 } });
console.log(JSON.stringify(await p.evaluate(() => window.__ltkd.state())));
await b.close();
