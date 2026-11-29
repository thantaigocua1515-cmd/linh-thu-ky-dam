#!/usr/bin/env python3
"""Cut Meowa UI sheets into named web assets under public/ui/."""
import json, pathlib
from PIL import Image
OUT = pathlib.Path('public/ui'); OUT.mkdir(parents=True, exist_ok=True)
SHEETS = {
  'art/meowa/ui/kit1': {0: ('ribbon', 640), 1: ('close', 96), 2: ('window', 900), 3: ('tooltip', 420), 4: ('btn_red', 420), 5: ('btn_jade', 420),
    6: ('minimap', 320), 7: ('portrait', 240), 8: ('slot', 160), 9: ('orb', 180), 10: ('scroll', 72), 11: ('bar_hp', 640), 12: ('tab_jade', 240),
    13: ('tab_red', 240), 14: ('tab_dark', 240), 15: ('divider', 360), 16: ('bar_xp', 640), 17: ('slots', 560), 18: ('divider2', 360)},
  'art/meowa/ui/icons1': {5: 'gold', 2: 'talisman', 0: 'fruit', 4: 'egg', 1: 'beasts', 3: 'map', 8: 'dex', 10: 'cog', 6: 'sword', 11: 'mount', 7: 'heal', 9: 'capture',
    15: 'el_kim', 14: 'el_moc', 16: 'el_thuy', 12: 'el_hoa', 17: 'el_tho', 13: 'el_loi', 20: 'el_phong', 23: 'el_doc', 18: 'el_quang', 21: 'market', 22: 'swords', 19: 'home'},
}
for d, names in SHEETS.items():
    im = Image.open(f'{d}/00_ui_output.png').convert('RGBA')
    comps = json.load(open(f'{d}/job.json'))['result']['component_split']['components']
    for i, spec in names.items():
        name, w = spec if isinstance(spec, tuple) else (spec, 128)
        c = im.crop(tuple(comps[i]['bbox']))
        c = c.crop(c.getbbox())
        if c.width > w: c = c.resize((w, round(c.height * w / c.width)), Image.LANCZOS)
        c.save(OUT / f'{name}.webp', 'WEBP', quality=88, method=6)
print(sorted(p.name for p in OUT.iterdir()), sum(p.stat().st_size for p in OUT.iterdir()) // 1024, 'KB')
