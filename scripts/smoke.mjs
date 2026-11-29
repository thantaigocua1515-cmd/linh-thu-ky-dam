import { chromium } from 'playwright';
const url = process.env.URL || 'http://127.0.0.1:5188/?autostart';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGE ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
await p.addInitScript(() => localStorage.clear());
await p.goto(url);
await p.waitForTimeout(9000);
const st = await p.evaluate(() => window.__ltkd?.state());
console.log('state', JSON.stringify(st));
await p.screenshot({ path: 'artifacts/qa/smoke-town.png' });
const steps = (process.env.STEPS || '').split(';').filter(Boolean);
for (const s of steps) { await p.evaluate(s); await p.waitForTimeout(3500); }
if (steps.length) { console.log('after', JSON.stringify(await p.evaluate(() => window.__ltkd?.state()))); await p.screenshot({ path: 'artifacts/qa/smoke-step.png' }); }
console.log(errs.slice(0, 15).join('\n'));
await b.close();
