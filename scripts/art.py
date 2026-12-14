"""Cut the creature sheet into 9 transparent PNGs (difference matting against the navy background).

Usage: python3 scripts/art.py   (run from the repo root)
Output: assets/creature/{egg,baby,young,adult,legendary,face-happy,face-excited,face-sleeping,face-eating}.png
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = 'design/creature-sheet.jpg'
OUT = 'assets/creature'
os.makedirs(OUT, exist_ok=True)

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
lum = im.mean(axis=2)

# Background model: per-row median of dark pixels, plus a gentle horizontal term (radial vignette).
dark = lum < 70
bg = np.zeros_like(im)
for y in range(H):
    row = im[y][dark[y]]
    bg[y] = np.median(row, axis=0) if len(row) > 20 else (bg[y - 1][0] if y else im[y][0])
# horizontal correction: compare column medians of dark pixels to the row model
diff = np.where(dark[..., None], im - bg, np.nan)
col = np.nanmedian(diff, axis=0)
col = np.nan_to_num(ndimage.uniform_filter1d(np.nan_to_num(col), 61, axis=0))
bg = bg + col[None, :, :]
bg = ndimage.gaussian_filter(bg, sigma=(6, 6, 0))


def matte(box, bgbox):
    """Alpha from colour distance to the background, then un-premultiply."""
    x0, y0, x1, y1 = box
    c = im[y0:y1, x0:x1]
    b = bgbox[y0:y1, x0:x1]
    # alpha: how far is the pixel from the background, relative to how far it could go (towards white)
    d = c - b
    room = np.where(d >= 0, 255 - b, b)
    a = np.max(np.abs(d) / np.maximum(room, 1), axis=2)
    a = np.clip((a - 0.06) / 0.6, 0, 1) ** 0.85
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    a = a * np.clip(edge / 14, 0, 1)
    a = ndimage.gaussian_filter(a, 0.6)
    fg = b + d / np.maximum(a[..., None], 1e-3)
    fg = np.clip(fg, 0, 255)
    rgba = np.dstack([fg, a * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')


def crop_tight(img, pad=8):
    a = np.asarray(img)[..., 3]
    ys, xs = np.where(a > 6)
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad, img.width)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad, img.height)
    return img.crop((x0, y0, x1, y1))


def square(img, size):
    s = max(img.width, img.height)
    canvas = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    canvas.paste(img, ((s - img.width) // 2, s - img.height if img.height < s else 0))
    return canvas.resize((size, size), Image.LANCZOS)


# Stages: generous boxes, the matte decides the real outline
stages = {
    'egg': (40, 370, 200, 550),
    'baby': (225, 355, 372, 545),
    'young': (385, 295, 590, 545),
    'adult': (600, 190, 895, 548),
    'legendary': (885, 85, 1300, 560),
}
for name, box in stages.items():
    img = crop_tight(matte(box, bg))
    # bottom-aligned square canvas so every stage stands on the same floor
    s = max(img.width, img.height)
    canvas = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    canvas.paste(img, ((s - img.width) // 2, s - img.height))
    out = canvas.resize((1024, 1024), Image.LANCZOS) if s < 1024 else canvas
    out.save(f'{OUT}/{name}.png', optimize=True)
    print(name, img.size)

# Faces: circular medallions. Keep their own lighter disc, fade the edge softly.
faces = ['happy', 'excited', 'sleeping', 'eating']
centers = [(722, 645), (878, 645), (1037, 645), (1194, 645)]
R = 66
for name, (cx, cy) in zip(faces, centers):
    box = (cx - R - 8, cy - R - 8, cx + R + 8, cy + R + 8)
    m = matte(box, bg)
    arr = np.asarray(m).astype(np.float32)
    # circle mask (soft) combined with the matte so sparks outside the disc survive
    yy, xx = np.mgrid[box[1]:box[3], box[0]:box[2]]
    r = np.hypot(xx - cx, yy - cy)
    disc = np.clip((R + 2 - r) / 4, 0, 1)
    orig = im[box[1]:box[3], box[0]:box[2]]
    a_m = arr[..., 3] / 255
    a = np.maximum(disc, a_m)
    rgb = np.where(disc[..., None] > a_m[..., None], orig, arr[..., :3])
    out = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    out = out.resize((512, 512), Image.LANCZOS)
    out.save(f'{OUT}/face-{name}.png', optimize=True)
    print('face', name)

# Preview sheet on the app background colour, for checking edges
import sys
BG = (60, 70, 110, 255) if 'light' in sys.argv else (10, 16, 34, 255)
prev = Image.new('RGBA', (1800, 700), BG)
x = 10
for name in stages:
    p = Image.open(f'{OUT}/{name}.png')
    p.thumbnail((340, 340))
    prev.alpha_composite(p, (x, 10))
    x += 350
x = 10
for name in faces:
    p = Image.open(f'{OUT}/face-{name}.png')
    p.thumbnail((300, 300))
    prev.alpha_composite(p, (x, 380))
    x += 320
os.makedirs('build-tmp', exist_ok=True)
prev.convert('RGB').save('build-tmp/art-preview.png')

# Web-sized copies used by the app (the PNGs above are the masters)
os.makedirs('public/creature', exist_ok=True)
for name in list(stages) + [f'face-{f}' for f in faces]:
    p = Image.open(f'{OUT}/{name}.png')
    p.thumbnail((768, 768) if not name.startswith('face') else (384, 384), Image.LANCZOS)
    p.save(f'public/creature/{name}.webp', quality=88, method=6)
