import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5191/?autostart');
await p.waitForFunction(() => window.__ltkd, null, { timeout: 120000 });
const spots = { town: [0, 6], west: [-12, -2], north: [-4, -12], sanct: [12, 14], arena: [0, -8], gate: [0, 32], bamboo: [0, 60], swamp: [-55, -30], volcano: [55, -30] };
const only = process.argv[2]?.split(',');
for (const [n, [x, z]] of Object.entries(spots)) {
  if (only && !only.includes(n)) continue;
  await p.evaluate(([x, z]) => { const L = window.__ltkd; L.tp(x, z); L.setTime(0.45); L.game.zoom = 1.5; }, [x, z]);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `artifacts/world/${n}.png` });
}
console.log('errors', errs.slice(0, 5));
await b.close();
