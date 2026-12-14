"""Make every icon size from design/app-icon.jpg.

Usage: python3 scripts/icons.py   (from the repo root)
Writes: assets/icons/* (master files), public/icons/* (PWA + favicon), build/icon.ico + build/icons/*.png (Electron),
        android/app/src/main/res/mipmap-*/ (if the android folder exists).
"""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

src = np.asarray(Image.open('design/app-icon.jpg').convert('RGB')).astype(np.float32)
lum = src.mean(axis=2)

# --- squircle with its own dark-grey face, transparent outside ---
mask = ndimage.binary_fill_holes(lum > 12)
mask = ndimage.binary_opening(mask, iterations=2)
ys, xs = np.where(mask)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
side = max(x1 - x0, y1 - y0)
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
alpha = ndimage.gaussian_filter(mask.astype(np.float32), 0.8)
rgba = np.dstack([src, alpha * 255]).astype(np.uint8)
squircle = Image.fromarray(rgba, 'RGBA').crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
# small transparent margin like platform icons
pad = int(side * 0.04)
full = Image.new('RGBA', (side + 2 * pad, side + 2 * pad), (0, 0, 0, 0))
full.paste(squircle, (pad, pad))

# --- neon only (glow over transparent): alpha from brightness above the squircle face ---
face = np.array([23, 23, 23], np.float32)
d = np.clip(src - face, 0, None)
a = np.clip(d.max(axis=2) / (255 - face.max()), 0, 1)
a = np.clip((a - 0.02) / 0.98, 0, 1)
a = a * ndimage.gaussian_filter(ndimage.binary_erosion(mask, iterations=14).astype(np.float32), 3)  # drop the squircle's rim line
fg = np.clip(face + d / np.maximum(a[..., None], 1e-3), 0, 255)
neon = Image.fromarray(np.dstack([fg, a * 255]).astype(np.uint8), 'RGBA')
neon_mask = np.asarray(neon)[..., 3] > 40
nys, nxs = np.where(neon_mask[150:880, 150:880])
ring = max(nxs.max() - nxs.min(), nys.max() - nys.min())
ncx, ncy = 150 + (nxs.min() + nxs.max()) // 2, 150 + (nys.min() + nys.max()) // 2


def neon_canvas(content_frac):
    """Square canvas where the ring fills content_frac of the side."""
    s = int(ring / content_frac)
    return neon.crop((ncx - s // 2, ncy - s // 2, ncx + s // 2, ncy + s // 2))


def on_black(img, size):
    bg = Image.new('RGBA', img.size, (0, 0, 0, 255))
    bg.alpha_composite(img)
    return bg.resize((size, size), Image.LANCZOS)


def save(img, path, size=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    (img.resize((size, size), Image.LANCZOS) if size else img).save(path, optimize=True)


os.makedirs('assets/icons', exist_ok=True)
save(full, 'assets/icons/icon-squircle-1024.png', 1024)
fg_adaptive = neon_canvas(64 / 108)  # ring inside the 66dp safe zone of a 108dp canvas
save(fg_adaptive, 'assets/icons/adaptive-foreground-1024.png', 1024)

# PWA + favicon
save(full, 'public/icons/icon-192.png', 192)
save(full, 'public/icons/icon-512.png', 512)
save(on_black(neon_canvas(0.72), 512), 'public/icons/maskable-512.png')
save(on_black(neon_canvas(0.78), 180), 'public/icons/apple-touch-icon.png')
save(full, 'public/icons/favicon-32.png', 32)
full.save('public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

# Electron
os.makedirs('build/icons', exist_ok=True)
save(full, 'build/icon.png', 512)
full.resize((256, 256), Image.LANCZOS).save('build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
for s in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
    save(full, f'build/icons/{s}x{s}.png', s)

# Android
res = 'android/app/src/main/res'
if os.path.isdir(res):
    dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
    for d, k in dens.items():
        save(fg_adaptive, f'{res}/mipmap-{d}/ic_launcher_foreground.png', int(108 * k))
        save(full, f'{res}/mipmap-{d}/ic_launcher.png', int(48 * k))
        rnd = on_black(neon_canvas(0.74), int(48 * k))
        m = Image.new('L', rnd.size, 0)
        ImageDraw.Draw(m).ellipse((0, 0, rnd.width - 1, rnd.height - 1), fill=255)
        rnd.putalpha(m)
        save(rnd, f'{res}/mipmap-{d}/ic_launcher_round.png')
    os.makedirs(f'{res}/mipmap-anydpi-v26', exist_ok=True)
    xml = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
           '    <background android:drawable="@color/ic_launcher_background"/>\n'
           '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
           '    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')
    for n in ('ic_launcher', 'ic_launcher_round'):
        open(f'{res}/mipmap-anydpi-v26/{n}.xml', 'w').write(xml)
    os.makedirs(f'{res}/values', exist_ok=True)
    open(f'{res}/values/ic_launcher_background.xml', 'w').write(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#000000</color>\n</resources>\n')
    print('android icons written')
print('ring px', ring, 'squircle px', side)

# Android splash images (navy + neon icon), replacing Capacitor's default
if os.path.isdir(res):
    import glob
    for f in glob.glob(f'{res}/drawable*/splash.png'):
        w, h_ = Image.open(f).size
        bg = Image.new('RGBA', (w, h_), (7, 13, 31, 255))
        s = int(min(w, h_) * 0.42)
        ic = neon_canvas(0.8).resize((s, s), Image.LANCZOS)
        bg.alpha_composite(ic, ((w - s) // 2, (h_ - s) // 2))
        bg.convert('RGB').save(f, optimize=True)
    print('splash written')
