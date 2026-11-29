#!/usr/bin/env python3
"""Post-process Meowa UI parts: dark lacquer interiors for panels, hollow minimap ring, bar track geometry."""
import numpy as np
from PIL import Image
from scipy import ndimage
D = 'public/ui/'

def darken_interior(name, lum_min=120):
    im = Image.open(D + name + '.webp').convert('RGBA'); a = np.asarray(im).astype(np.float32)
    rgb = a[..., :3]; lum = rgb.mean(-1); sat = rgb.max(-1) - rgb.min(-1)
    mask = (lum > lum_min) & (sat < 70) & (a[..., 3] > 200)
    lab, _ = ndimage.label(mask)
    h, w = lum.shape; c = lab[h // 2, w // 2]
    region = lab == c
    region = ndimage.binary_fill_holes(region)
    region = ndimage.binary_dilation(region, iterations=2) & (a[..., 3] > 0)
    dark = np.array([30, 20, 12], np.float32)
    tex = (lum[..., None] / 255.0) * np.array([34, 24, 14], np.float32)
    a[..., :3][region] = (dark * 0.55 + tex * 0.75)[region] if False else (dark + tex[region] * 0.9 - 14)
    a[..., 3][region] = 238
    Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(D + name + '.webp', 'WEBP', quality=90, method=6)
    ys, xs = np.where(region); print(name, im.size, 'interior', xs.min(), ys.min(), xs.max(), ys.max())

def hollow_minimap():
    im = Image.open(D + 'minimap.webp').convert('RGBA'); a = np.asarray(im).copy()
    h, w = a.shape[:2]; cy, cx = h / 2, w / 2
    rgb = a[..., :3].astype(int); gold = (rgb[..., 0] > 140) & (rgb[..., 1] > 100) & (rgb[..., 2] < 110) & (rgb[..., 0] - rgb[..., 2] > 60)
    row = gold[int(cy)]; xs = np.where(row)[0]
    inner = min(cx - xs[xs < cx].max(), xs[xs > cx].min() - cx)
    yy, xx = np.mgrid[:h, :w]; a[..., 3][((yy - cy) ** 2 + (xx - cx) ** 2) < (inner - 1) ** 2] = 0
    Image.fromarray(a).save(D + 'minimap.webp', 'WEBP', quality=90, method=6); print('minimap', (w, h), 'inner r', inner)

def bar_track(name):
    a = np.asarray(Image.open(D + name + '.webp').convert('RGBA')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    fill = ((r > 150) & (g < 90) & (b < 80)) | ((g > 120) & (b > 120) & (r < 90))
    track = (a[..., :3].max(-1) < 45) & (a[..., 3] > 200)
    m = fill | track; lab, _ = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, lab.max() + 1)); big = lab == (np.argmax(sizes) + 1)
    ys, xs = np.where(big); h, w = m.shape
    print(name, (w, h), 'track %', round(xs.min() / w * 100, 1), round(ys.min() / h * 100, 1), round((w - xs.max()) / w * 100, 1), round((h - ys.max()) / h * 100, 1))

for n in ('window', 'tooltip'): darken_interior(n)
hollow_minimap()
for n in ('bar_hp', 'bar_xp'): bar_track(n)
for n in ('btn_red', 'btn_jade', 'tab_dark', 'tab_red', 'tab_jade', 'slot', 'ribbon', 'portrait', 'orb', 'close'):
    print(n, Image.open(D + n + '.webp').size)
