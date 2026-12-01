"""PixelLab job runner: one worker per API key (free tier = 1 concurrent job/key).
jobs.json: list of {name, kind: 'anim'|'object', ...payload}. Results -> out/<name>/."""
import base64, json, os, sys, threading, time, queue, urllib.request, urllib.error
API = 'https://api.pixellab.ai/v2'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
PUB = os.path.join(HERE, '..', '..', 'public', 'sprites')

def req(key, method, path, body=None, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(API + path if path.startswith('/') else path, data=data, method=method,
                               headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=120) as f:
            b = f.read(); return f.status, (b if raw else json.loads(b or b'{}'))
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:600]

def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()

def save_imgs(name, imgs):
    d = os.path.join(OUT, name); os.makedirs(d, exist_ok=True)
    for i, im in enumerate(imgs):
        s = im.get('base64') if isinstance(im, dict) else im
        if s and s.startswith('data:'): s = s.split(',', 1)[1]
        open(os.path.join(d, f'f{i:02d}.png'), 'wb').write(base64.b64decode(s))
    return len(imgs)

def run_job(key, job, log):
    name = job['name']
    if os.path.exists(os.path.join(OUT, name, 'done.json')): return 'skip'
    if job['kind'] == 'anim':
        body = {k: v for k, v in job.items() if k not in ('name', 'kind', 'src')}
        body['first_frame'] = {'type': 'base64', 'base64': b64(os.path.join(PUB, job['src']))}
        st, r = req(key, 'POST', '/animate-pixminimax', body)
        if st >= 300: return f'POST {st} {r}'
        jid = r.get('background_job_id')
        for _ in range(150):
            time.sleep(8)
            st, r = req(key, 'GET', f'/background-jobs/{jid}')
            if st >= 300: continue
            s = r.get('status')
            if s == 'completed':
                lr = r.get('last_response') or {}
                n = save_imgs(name, lr.get('images') or [])
                json.dump({'job': jid, 'frames': n, 'usage': r.get('usage')}, open(os.path.join(OUT, name, 'done.json'), 'w'))
                return f'ok {n} frames'
            if s == 'failed': return f'failed {str(r)[:400]}'
        return 'timeout'
    if job['kind'] == 'object':
        body = {k: v for k, v in job.items() if k not in ('name', 'kind')}
        st, r = req(key, 'POST', '/map-objects', body)
        if st >= 300: return f'POST {st} {r}'
        oid = r.get('object_id')
        for _ in range(60):
            time.sleep(8)
            st, r = req(key, 'GET', f'/map-objects/{oid}')
            if st < 300 and r.get('status') == 'completed':
                st2, png = req(key, 'GET', r['download_url'], raw=True)
                d = os.path.join(OUT, name); os.makedirs(d, exist_ok=True)
                open(os.path.join(d, 'f00.png'), 'wb').write(png)
                json.dump({'object': oid}, open(os.path.join(d, 'done.json'), 'w'))
                return 'ok'
            if st < 300 and r.get('status') == 'failed': return f'failed {str(r)[:300]}'
        return 'timeout'

def main():
    jobs = json.load(open(sys.argv[1]))
    keys = [k for k in (os.environ.get(f'PIXELLAB_API_KEY_{i}') for i in range(1, 5)) if k]
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    q = queue.Queue()
    for j in jobs:
        if only and j['name'] not in only: continue
        q.put(j)
    lock = threading.Lock()
    def log(*a):
        with lock: print(time.strftime('%H:%M:%S'), *a, flush=True)
    def worker(i, key):
        while True:
            try: j = q.get_nowait()
            except queue.Empty: return
            try: res = run_job(key, j, log)
            except Exception as e: res = f'exc {e}'
            log(f'k{i}', j['name'], res)
            if res.startswith('POST 429') or res.startswith('POST 402'):
                log(f'k{i} retiring'); q.put(j); return
    ts = [threading.Thread(target=worker, args=(i + 1, k)) for i, k in enumerate(keys)]
    [t.start() for t in ts]; [t.join() for t in ts]
    for i, k in enumerate(keys):
        st, r = req(k, 'GET', '/balance'); log(f'k{i+1} balance', r.get('subscription', {}).get('generations') if isinstance(r, dict) else r)

if __name__ == '__main__': main()
