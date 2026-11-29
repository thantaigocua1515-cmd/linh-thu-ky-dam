import { chromium } from 'playwright';
const ids = (process.argv[2] || 'linhho,truchung,loiung,thuymang,hoakylan,phongthu').split(',');
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5180/?autostart');
await p.waitForFunction(() => window.__ltkd, null, { timeout: 120000 });
if (process.env.TP) await p.evaluate((t) => window.__ltkd.tp(...t.split(',').map(Number)), process.env.TP);
await p.waitForTimeout(2000);
for (const id of ids) {
  const r = await p.evaluate((id) => window.__ltkd.ride(id), id);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `artifacts/shots/ride_${id}_idle.png`, clip: { x: 230, y: 60, width: 500, height: 400 } });
  await p.keyboard.down('d');
  for (let i = 0; i < 3; i++) { await p.waitForTimeout(160); await p.screenshot({ path: `artifacts/shots/ride_${id}_run${i}.png`, clip: { x: 230, y: 60, width: 500, height: 400 } }); }
  await p.keyboard.up('d');
  console.log(id, JSON.stringify(r));
}
console.log(JSON.stringify(await p.evaluate(() => window.__ltkd.state())));
console.log('errors', errs);
await b.close();
