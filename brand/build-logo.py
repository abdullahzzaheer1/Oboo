"""Builds every Oboo logo file from one set of shapes. Run: python brand/build-logo.py"""
from pathlib import Path
import pymupdf

OUT = Path(__file__).parent
ORANGE, DEEP, INK, WHITE = "#F26A1B", "#B94305", "#2B211B", "#FFFFFF"

# One corner block of the square "O" (40 x 40). The other three are rotations of it.
BLOCK = "M0 24A24 24 0 0 1 24 0H40V21H27A6 6 0 0 0 21 27V40H0Z"


def mark(main, moving):
    """Four blocks form an O; the top-right one is sliding into place. Box: 100 x 100."""
    def block(x, y, turn, fill):
        return f'<path transform="translate({x} {y}) rotate({turn} 20 20)" fill="{fill}" d="{BLOCK}"/>'
    return (block(2, 13, 0, main) + block(47, 58, 180, main)
            + block(2, 58, 270, main) + block(58, 2, 90, moving))


def rounded(x, y, w, h, r):
    """Rounded rectangle path with Bezier corners (renders smoothly everywhere)."""
    c = r * 0.4477
    f = lambda *n: " ".join(f"{v:.2f}".rstrip("0").rstrip(".") for v in n)
    return (f"M{f(x+r, y)}H{f(x+w-r)}C{f(x+w-c, y, x+w, y+c, x+w, y+r)}V{f(y+h-r)}"
            f"C{f(x+w, y+h-c, x+w-c, y+h, x+w-r, y+h)}H{f(x+r)}"
            f"C{f(x+c, y+h, x, y+h-c, x, y+h-r)}V{f(y+r)}C{f(x, y+c, x+c, y, x+r, y)}Z")


def word(fill):
    """Custom squared letters: O b o o. Box: 246 x 72, baseline at 72."""
    t = 14
    def ring(x, y, w, h, r):
        return rounded(x, y, w, h, r) + rounded(x + t, y + t, w - 2*t, h - 2*t, r - t + 2)
    rings = (ring(0, 0, 66, 72, 22) + ring(76, 20, 52, 52, 18)
             + ring(135, 20, 52, 52, 18) + ring(194, 20, 52, 52, 18))
    return f'<path fill="{fill}" fill-rule="evenodd" d="{rings}"/><path fill="{fill}" d="M76 0H90V20H100V34H90V58H100V72H76Z"/>'


def svg(w, h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" aria-label="Oboo">{body}</svg>\n')


def lockup(main, moving, text):
    return svg(390, 120, f'<g transform="translate(10 10)">{mark(main, moving)}</g>'
                         f'<g transform="translate(132 27)">{word(text)}</g>')


def icon():
    return svg(128, 128, f'<rect width="128" height="128" rx="28" fill="{ORANGE}"/>'
                         f'<g transform="translate(24 24) scale(.8)">{mark(WHITE, "#FFD9BF")}</g>')


files = {
    "oboo-logo": (lockup(ORANGE, DEEP, INK), 4),
    "oboo-logo-white": (lockup(WHITE, "#FFD9BF", WHITE), 4),
    "oboo-mark": (svg(100, 100, mark(ORANGE, DEEP)), 10.24),
    "oboo-app-icon": (icon(), 8),
}
for name, (code, scale) in files.items():
    (OUT / f"{name}.svg").write_text(code, encoding="utf-8", newline="\n")
    page = pymupdf.open(stream=code.encode(), filetype="svg")[0]
    k = scale * float(code.split('width="')[1].split('"')[0]) / page.rect.width
    page.get_pixmap(matrix=pymupdf.Matrix(k, k), alpha=True).save(OUT / f"{name}.png")
