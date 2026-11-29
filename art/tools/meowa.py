#!/usr/bin/env python3
"""Meowa.ai helper: submit animation / UI jobs, poll /api/jobs/{id}, download outputs. Needs MEOWA_API_KEY."""
import json, os, sys, time, urllib.request, subprocess, pathlib

API = 'https://api.meowa.ai'
KEY = os.environ['MEOWA_API_KEY']

def curl(args):
    out = subprocess.run(['curl', '-s', '-m', '300', '-H', f'Authorization: Bearer {KEY}', *args], capture_output=True, text=True).stdout
    try: return json.loads(out)
    except Exception: return {'raw': out[:500]}

def poll(job_id, every=6, limit=900):
    t0 = time.time()
    while time.time() - t0 < limit:
        j = curl([f'{API}/api/jobs/{job_id}'])
        st = j.get('status')
        if st in ('success', 'failure', 'cancelled'): return j
        time.sleep(every)
    return {'status': 'timeout', 'job_id': job_id}

def urls(obj):
    found = []
    def walk(o):
        if isinstance(o, dict): [walk(v) for v in o.values()]
        elif isinstance(o, list): [walk(v) for v in o]
        elif isinstance(o, str) and o.startswith('http') and any(o.split('?')[0].lower().endswith(e) for e in ('.png', '.webp', '.gif', '.json', '.zip', '.jpg')): found.append(o)
    walk(obj)
    return list(dict.fromkeys(found))

def download(j, outdir):
    p = pathlib.Path(outdir); p.mkdir(parents=True, exist_ok=True)
    (p / 'job.json').write_text(json.dumps(j, ensure_ascii=False, indent=1))
    files = []
    for i, u in enumerate(urls(j)):
        name = f'{i:02d}_' + u.split('?')[0].split('/')[-1]
        subprocess.run(['curl', '-s', '-L', '-m', '300', '-A', 'Mozilla/5.0', '-o', str(p / name), u], check=True); files.append(name)
    return files

def animate(src, prompt, outdir, duration='1', mode='loop'):
    pr = curl(['-X', 'POST', f'{API}/api/workflows/meowa_animation/prompts', '-F', f'source_image=@{src}', '-F', f'prompt={prompt}', '-F', 'style_mode=pixel', '-F', f'duration_seconds={duration}', '-F', 'output_language=en', '-F', f'animation_mode={mode}'])
    tl = pr.get('action_timeline')
    if not tl: return {'status': 'failure', 'error': pr}
    r = curl(['-X', 'POST', f'{API}/api/workflows/meowa_animation/run', '-F', f'source_image=@{src}', '-F', f'action_timeline={tl}', '-F', 'style_mode=pixel', '-F', f'duration_seconds={duration}', '-F', f'animation_mode={mode}', '-F', 'remove_bg_method=standard'])
    if not r.get('job_id'): return {'status': 'failure', 'error': r}
    j = poll(r['job_id'])
    if j.get('status') == 'success': j['_files'] = download(j, outdir)
    return j

def ui(prompt, outdir, aspect='16:9', ref=None, provider='image2_5', quality='medium'):
    a = ['-X', 'POST', f'{API}/api/workflows/general_ui_gen/run', '-F', f'prompt={prompt}', '-F', f'generation_provider={provider}', '-F', 'resolution=2K', '-F', f'aspect_ratio={aspect}', '-F', f'image2_quality={quality}', '-F', 'remove_background=true', '-F', 'split_components=true']
    if ref: a += ['-F', f'reference_file=@{ref}']
    r = curl(a)
    if not r.get('job_id'): return {'status': 'failure', 'error': r}
    j = poll(r['job_id'])
    if j.get('status') == 'success': j['_files'] = download(j, outdir)
    return j

if __name__ == '__main__':
    kind = sys.argv[1]
    if kind == 'anim':
        j = animate(sys.argv[2], sys.argv[3], sys.argv[4], *(sys.argv[5:]))
    elif kind == 'ui':
        j = ui(sys.argv[2], sys.argv[3], *(sys.argv[4:]))
    if kind in ('anim', 'ui'): print(json.dumps({'status': j.get('status'), 'error': j.get('error'), 'files': j.get('_files'), 'job': j.get('job_id')}, ensure_ascii=False)[:1500])

    if kind == 'fetch':
        j = json.load(open(sys.argv[2] + '/job.json')); print(download(j, sys.argv[2]))
