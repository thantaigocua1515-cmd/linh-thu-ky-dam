# Generates sprites with PixelLab (pixen = 1 generation each; character-v3 64px = 2 generations).
import json, os, sys, time, base64, urllib.request, concurrent.futures as cf
K = os.environ['K']; OUT = '../public/sprites'; API = 'https://api.pixellab.ai/v2'
STYLE = 'fantasy spirit beast, cute but majestic, vibrant saturated colors, glowing magical accents, clean pixel art'
def call(path, body, method='POST'):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'Authorization': 'Bearer ' + K, 'Content-Type': 'application/json'})
    for i in range(40):
        try: return json.load(urllib.request.urlopen(req, timeout=300))
        except urllib.error.HTTPError as e:
            msg = e.read()[:400]; print('HTTP', e.code, path, msg, flush=True)
            if e.code in (400, 401, 402, 403, 422): raise
            time.sleep(8)
    raise RuntimeError('failed ' + path)
def pixen(name, desc, size=96, view='side', direction='east', style=True):
    out = f'{OUT}/{name}.png'
    if os.path.exists(out): return name + ' (cached)'
    body = {'description': desc + (', ' + STYLE if style else ''), 'image_size': {'width': size, 'height': size}, 'no_background': True, 'outline': 'single color black outline', 'detail': 'highly detailed'}
    if view: body['view'] = view
    if direction: body['direction'] = direction
    r = call('/create-image-pixen', body)
    open(out, 'wb').write(base64.b64decode(r['image']['base64'])); return name + ' ok ' + str(r.get('usage'))
def character(name, desc, size=64):
    d = f'{OUT}/{name}'
    if os.path.exists(d + '/south.png'): return name + ' (cached)'
    r = call('/create-character-v3', {'description': desc, 'image_size': {'width': size, 'height': size}, 'view': 'low top-down', 'no_background': True, 'outline': 'single color black outline', 'detail': 'highly detailed'})
    json.dump(r, open(f'raw/{name}_job.json', 'w'))
    cid = r.get('character_id'); job = r.get('background_job_id')
    print(name, 'queued', cid, job, flush=True)
    for _ in range(120):
        time.sleep(6)
        j = call(f'/background-jobs/{job}', None, 'GET')
        if j.get('status') in ('completed', 'failed'): break
    json.dump(j, open(f'raw/{name}_done.json', 'w'))
    if j.get('status') != 'completed': return name + ' FAILED ' + str(j)[:300]
    c = call(f'/characters/{cid}', None, 'GET'); json.dump(c, open(f'raw/{name}_char.json', 'w'))
    os.makedirs(d, exist_ok=True)
    rot = c.get('rotation_urls') or c.get('rotations') or {}
    n = 0
    for k, v in (rot.items() if isinstance(rot, dict) else []):
        url = v if isinstance(v, str) else (v.get('url') if isinstance(v, dict) else None)
        if url:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
            open(f'{d}/{k}.png', 'wb').write(data); n += 1
    return f'{name} char ok, {n} dirs, keys={list(c.keys())[:20]}'
JOBS = json.load(open('tools/jobs.json'))
sel = set(sys.argv[1:])
with cf.ThreadPoolExecutor(1) as ex:
    fs = [ex.submit(character if j['kind'] == 'char' else pixen, **{k: v for k, v in j.items() if k != 'kind'}) for j in JOBS if not sel or j['name'] in sel]
    for f in cf.as_completed(fs):
        try: print(f.result(), flush=True)
        except Exception as e: print('ERR', e, flush=True)
