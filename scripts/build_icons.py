"""Builds the app icons from a machine photo.
Usage: python3 scripts/build_icons.py <machine-photo.png> <out-dir>
Green tile, white plate, the machine, and a yellow stitched seam around the edge.
Produces icon-512.png, icon-192.png, icon-maskable-512.png, apple-touch-icon.png, favicon-32.png."""
import math
import sys

from PIL import Image, ImageDraw

GREEN = (11, 107, 58)
THREAD = (242, 183, 5)
S = 2  # supersampling


def rounded_path(x0, y0, x1, y1, r, step=1.0):
    pts = []
    def arc(cx, cy, a0, a1):
        n = max(4, int(abs(a1 - a0) * r / step))
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    def line(xa, ya, xb, yb):
        n = max(2, int(math.hypot(xb - xa, yb - ya) / step))
        for i in range(n + 1):
            pts.append((xa + (xb - xa) * i / n, ya + (yb - ya) * i / n))
    line(x0 + r, y0, x1 - r, y0); arc(x1 - r, y0 + r, -math.pi / 2, 0)
    line(x1, y0 + r, x1, y1 - r); arc(x1 - r, y1 - r, 0, math.pi / 2)
    line(x1 - r, y1, x0 + r, y1); arc(x0 + r, y1 - r, math.pi / 2, math.pi)
    line(x0, y1 - r, x0, y0 + r); arc(x0 + r, y0 + r, math.pi, 3 * math.pi / 2)
    return pts


def dashed(draw, pts, dash, gap, width, color):
    acc, on, seg = 0.0, True, [pts[0]]
    for p, q in zip(pts, pts[1:]):
        acc += math.hypot(q[0] - p[0], q[1] - p[1])
        seg.append(q)
        if acc >= (dash if on else gap):
            if on and len(seg) > 1:
                draw.line(seg, fill=color, width=width, joint='curve')
            seg, acc, on = [q], 0.0, not on


def make(photo, size, maskable):
    n = size * S
    img = Image.new('RGB', (n, n), GREEN)
    d = ImageDraw.Draw(img)
    pad = n * (0.20 if maskable else 0.085)           # maskable keeps content inside the 80% safe zone
    plate = (pad, pad, n - pad, n - pad)
    d.rounded_rectangle(plate, radius=n * 0.09, fill=(255, 255, 255))
    pw = n - 2 * pad
    m = photo.copy()
    m.thumbnail((int(pw * 0.96), int(pw * 0.96)), Image.LANCZOS)
    img.paste(m, (int((n - m.width) / 2), int((n - m.height) / 2)))
    if not maskable:
        inset = n * 0.04
        pts = rounded_path(inset, inset, n - inset, n - inset, n * 0.10, step=n / 400)
        dashed(d, pts, dash=n * 0.035, gap=n * 0.022, width=max(2, int(n * 0.012)), color=THREAD)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    ph = Image.open(src).convert('RGB')
    # trim the photo to the machine so it fills the plate
    w, h = ph.size
    ph = ph.crop((int(w * 0.01), int(h * 0.05), int(w * 0.99), int(h * 0.92)))
    for name, size, mask in [('icon-512.png', 512, False), ('icon-192.png', 192, False), ('icon-maskable-512.png', 512, True),
                              ('apple-touch-icon.png', 180, False), ('favicon-32.png', 32, False)]:
        make(ph, size, mask).save(f'{out}/{name}', optimize=True)
        print('wrote', name)
