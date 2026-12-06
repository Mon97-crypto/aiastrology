"""Builds every Astaara brand asset from the final logo (1254x1254)."""
from PIL import Image, ImageDraw, ImageFilter, ImageOps
import os
import pathlib
HERE = pathlib.Path(__file__).resolve().parent
PUB = str(HERE.parent / 'public')
os.makedirs(f'{PUB}/brand', exist_ok=True)
src = Image.open(HERE / 'astaara-logo-master.webp').convert('RGB')
BG = (10, 7, 29)

def vignette(img, inner=.86, outer=.99):
    """Fades everything outside a circle into the logo's own background colour."""
    w = img.width
    mask = Image.new('L', (w, w), 0)
    d = ImageDraw.Draw(mask)
    steps = 40
    for i in range(steps):
        r = (outer - (outer - inner) * i / steps) * w / 2
        d.ellipse((w / 2 - r, w / 2 - r, w / 2 + r, w / 2 + r), fill=int(255 * (i + 1) / steps))
    bg = Image.new('RGB', img.size, BG)
    return Image.composite(img, bg, mask)

# The zodiac ring with the A, faded at the edges so the wordmark below never peeks in.
emblem = vignette(src.crop((264, 40, 989, 765)))
# Just the A and the moon: what stays legible at 16 to 48 px.
mark = src.crop((392, 230, 862, 700))

def save(img, path, size, **kw):
    img.resize((size, size), Image.LANCZOS).save(path, **kw)

save(emblem, f'{PUB}/icons/icon-512.png', 512, optimize=True)
save(emblem, f'{PUB}/icons/icon-192.png', 192, optimize=True)
save(emblem, f'{PUB}/icons/apple-touch-icon.png', 180, optimize=True)
# Maskable: Android may crop to a circle or squircle, so keep the emblem inside the safe zone.
mk = Image.new('RGB', (512, 512), BG)
mk.paste(emblem.resize((400, 400), Image.LANCZOS), (56, 56))
mk.save(f'{PUB}/icons/maskable-512.png', optimize=True)
# Browser tab and the top-bar mark
save(mark, f'{PUB}/icons/favicon-32.png', 32, optimize=True)
save(mark, f'{PUB}/icons/favicon-48.png', 48, optimize=True)
save(vignette(mark, .80, .98), f'{PUB}/brand/mark-96.png', 96, optimize=True)
# Android notification badge: white silhouette of the gold A on transparent
g = ImageOps.grayscale(mark.resize((96, 96), Image.LANCZOS))
alpha = g.point(lambda v: 0 if v < 95 else min(255, (v - 95) * 3))
badge = Image.new('RGBA', (96, 96), (255, 255, 255, 0)); badge.putalpha(alpha)
badge.save(f'{PUB}/icons/badge-96.png', optimize=True)
# Full logo for the sign-in and welcome screens
src.resize((720, 720), Image.LANCZOS).save(f'{PUB}/brand/logo.webp', quality=86, method=6)
# Link preview (WhatsApp, Instagram, X): 1200x630, logo centred, edges melted into the background
og = Image.new('RGB', (1200, 630), BG)
lg = src.resize((630, 630), Image.LANCZOS)
m = Image.new('L', (630, 630), 0); d = ImageDraw.Draw(m)
d.rectangle((60, 0, 570, 630), fill=255)
m = m.filter(ImageFilter.GaussianBlur(45))
og.paste(lg, (285, 0), m)
og.save(f'{PUB}/brand/og.jpg', quality=88, optimize=True, progressive=True)
for f in ['icons/icon-512.png', 'icons/maskable-512.png', 'icons/favicon-32.png', 'brand/mark-96.png', 'icons/badge-96.png', 'brand/logo.webp', 'brand/og.jpg']:
    print(f, os.path.getsize(f'{PUB}/{f}') // 1024, 'KB')
# Round emblem with a transparent edge for the welcome screen
e256 = src.crop((264, 40, 989, 765)).resize((256, 256), Image.LANCZOS)
rm = Image.new('L', (1024, 1024), 0); ImageDraw.Draw(rm).ellipse((8, 8, 1016, 1016), fill=255)
round256 = Image.new('RGBA', (256, 256), (0, 0, 0, 0)); round256.paste(e256, (0, 0), rm.resize((256, 256), Image.LANCZOS))
round256.save(f'{PUB}/brand/emblem-256.png', optimize=True)
