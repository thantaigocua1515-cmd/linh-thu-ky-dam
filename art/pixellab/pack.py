"""Pack PixelLab clip outputs into cropped strips + public/sprites/anim/manifest.json (keys '<subject>/<clip>')."""
import glob, json, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); DST = os.path.join(HERE, '..', '..', 'public', 'sprites', 'anim')
os.makedirs(DST, exist_ok=True)
groups = {}
for d in sorted(os.listdir(OUT)):
    if d.startswith('env_') or not os.path.exists(os.path.join(OUT, d, 'done.json')): continue
    if d.startswith('hero_'):
        p = d.split('_'); subj, clip = p[0] + '_' + p[1], '_'.join(p[2:])
    else:
        subj, clip = d.rsplit('_', 1)
    fs = sorted(glob.glob(os.path.join(OUT, d, 'f*.png')))
    ims = [Image.open(f).convert('RGBA') for f in fs]
    clips = groups.setdefault(subj, {})
    clips[clip] = ims[1:]
    if subj.startswith('hero_') and clip.startswith('walk_'): clips['stand_' + clip[5:]] = ims[:1]
man = {}
for subj, clips in groups.items():
    box = None
    for ims in clips.values():
        for im in ims:
            b = im.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox()
            if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    w, h = box[2] - box[0], box[3] - box[1]
    for clip, ims in clips.items():
        s = Image.new('RGBA', (w * len(ims), h))
        for i, im in enumerate(ims): s.paste(im.crop(box), (i * w, 0))
        fn = f'{subj}_{clip}.png'; s.save(os.path.join(DST, fn), optimize=True)
        man[f'{subj}/{clip}'] = {'file': fn, 'frames': len(ims), 'w': w, 'h': h}
json.dump(man, open(os.path.join(DST, 'manifest.json'), 'w'), indent=1, sort_keys=True)
print(len(man), 'clips', len(groups), 'subjects')
