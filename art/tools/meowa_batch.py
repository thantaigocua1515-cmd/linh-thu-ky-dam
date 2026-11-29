#!/usr/bin/env python3
"""Generate looping walk/hover animations for every creature + hero direction via Meowa."""
import json, pathlib, sys, time, concurrent.futures as cf
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import meowa

FLY = {'loiung', 'phongthu', 'linhdang', 'docdiep', 'hoatuoc', 'boss_lua'}
GROUND = ['docthiem', 'hoakylan', 'linhho', 'ngacthu', 'nhamquy', 'thanhloc', 'thuymang', 'tinhthach', 'truchung', 'viemlang', 'boss_dam', 'boss_truc']
jobs = []
for k in sorted(FLY) + GROUND:
    p = ('hovering in place loop, wings flap smoothly up and down, body bobs gently, tail and trailing parts flutter' if k in FLY
         else 'side view walk cycle loop, the creature walks forward in place with a natural gait, legs alternate, body bobs gently, tail and ears sway')
    jobs.append((f'../public/sprites/{k}.png', p, f'meowa/anim/{k}'))
for h in ('hero_nam', 'hero_nu'):
    for d in ('east', 'south', 'north'):
        view = {'east': 'side view', 'south': 'front view facing camera', 'north': 'back view'}[d]
        jobs.append((f'../public/sprites/{h}/{d}.png', f'{view} walk cycle loop, the character walks in place, legs step alternately, arms swing, clothes and hair sway, head bobs slightly', f'meowa/anim/{h}_{d}'))

def run(j):
    src, prompt, out = j
    if list(pathlib.Path(out).glob('00_*.webp')): return out, 'exists'
    for attempt in range(8):
        r = meowa.animate(src, prompt, out)
        if 'rate_limited' not in str(r.get('error')): break
        time.sleep(25 + attempt * 15)
    return out, r.get('status'), str(r.get('error'))[:200]

with cf.ThreadPoolExecutor(1) as ex:
    for res in ex.map(run, jobs): print(res, flush=True)
