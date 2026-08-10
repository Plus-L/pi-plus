# Renders the pi-plus app icon: the WorkingIndicator pixel glyph (PI_PLUS_GRID,
# src/renderer/src/components/WorkingIndicator.tsx) as chunky crisp pixels on
# the ink plate. This script is the single source of truth — it also emits
# build/icon.svg and build/mark.svg.
#
#   python scripts/render_icon.py
#
# Outputs:
#   build/icon.svg / mark.svg   vector masters (pixel rects)
#   build/icon.png              1024 master (electron-builder / BrowserWindow)
#   build/icon.ico              Windows multi-size icon
#   build/icons/icon-N.png      16..1024 individual tiles
#   build/icons/mark-512.png    transparent glyph-only mark
#   src/renderer/public/        favicon + in-app marks (same files, so a re-run
#                               updates every surface at once)
from pathlib import Path
from shutil import copyfile

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "build" / "icons"
PUBLIC = ROOT / "src" / "renderer" / "public"
OUT.mkdir(parents=True, exist_ok=True)
PUBLIC.mkdir(parents=True, exist_ok=True)

# Design tokens (src/renderer/src/styles.css)
INK_950 = (11, 13, 16)  # #0b0d10
INK_900 = (16, 19, 24)  # #101318
INK_700 = (35, 42, 52)  # #232a34
INK_100 = (242, 244, 247)  # #f2f4f7
ACCENT_400 = (52, 211, 153)  # #34d399

# The exact WorkingIndicator grid — keep in sync with PI_PLUS_GRID.
# Cells with x >= 7 are the "+" superscript (accent), the rest are pi (white).
GRID = [
    "#######.#..",
    ".##.##.###.",
    ".##.##..#..",
    ".##.##.....",
    ".##..##....",
    "##...##....",
]
GRID_W, GRID_H = 11, 6

# 1024 canvas = 16x16 virtual cells of 64px, so every power-of-two downscale
# keeps integer cells and perfectly crisp pixel edges.
CELLS = 16
CELL = 1024 // CELLS  # 64
FILL = 0.875  # pixel fill ratio (gap between pixels)
CORNER = 0.14  # pixel corner radius, fraction of pixel size
OFFSET_X = (CELLS - GRID_W) * CELL // 2  # 160
OFFSET_Y = (CELLS - GRID_H) * CELL // 2  # 320

LIT = [(x, y) for y, row in enumerate(GRID) for x, c in enumerate(row) if c == "#"]


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def plate(size):
    """Rounded ink plate, supersampled 4x for smooth corners."""
    ss = 4 if size < 1024 else 1
    c = size * ss
    s = c / 1024
    col = Image.new("RGB", (1, 1024))
    col.putdata([lerp(INK_900, INK_950, y / 1023) for y in range(1024)])
    grad = col.resize((c, c), Image.Resampling.BICUBIC).convert("RGBA")
    mask = Image.new("L", (c, c), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, c - 1, c - 1], radius=232 * s, fill=255
    )
    img = Image.new("RGBA", (c, c), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    hair = Image.new("RGBA", (c, c), (0, 0, 0, 0))
    ImageDraw.Draw(hair).rounded_rectangle(
        [1.5 * s, 1.5 * s, c - 1 - 1.5 * s, c - 1 - 1.5 * s],
        radius=230.5 * s,
        outline=INK_700 + (140,),
        width=max(1, round(3 * s)),
    )
    img = Image.alpha_composite(img, hair)
    return img.resize((size, size), Image.Resampling.LANCZOS) if ss > 1 else img


def draw_glyph(img, background):
    """Draw the pixel glyph at exact 1:1 cell mapping for this size."""
    size = img.width
    scale = size / 1024
    cell = CELL * scale
    px = cell * FILL
    inset = (cell - px) / 2
    r = max(0.0, px * CORNER)
    g = ImageDraw.Draw(img)
    for x, y in LIT:
        color = ACCENT_400 if x >= 7 else INK_100
        x0 = OFFSET_X * scale + x * cell + inset
        y0 = OFFSET_Y * scale + y * cell + inset
        box = [x0, y0, x0 + px, y0 + px]
        if r >= 0.75:
            g.rounded_rectangle(box, radius=r, fill=color + (255,))
        else:
            g.rectangle(box, fill=color + (255,))
    return img


def svg_rects(scale=1.0):
    parts = []
    cell = CELL * scale
    px = cell * FILL
    inset = (cell - px) / 2
    rx = px * CORNER
    for x, y in LIT:
        color = "#34d399" if x >= 7 else "#f2f4f7"
        x0 = OFFSET_X * scale + x * cell + inset
        y0 = OFFSET_Y * scale + y * cell + inset
        parts.append(
            f'<rect x="{x0:g}" y="{y0:g}" width="{px:g}" height="{px:g}" rx="{rx:g}" fill="{color}"/>'
        )
    return "\n    ".join(parts)


def write_svgs():
    plate_svg = """<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#101318"/>
      <stop offset="1" stop-color="#0b0d10"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="1024" height="1024" rx="232" fill="url(#bg)"/>
  <rect x="1.5" y="1.5" width="1021" height="1021" rx="230.5" fill="none" stroke="#232a34" stroke-opacity="0.55" stroke-width="3"/>"""
    (ROOT / "build" / "icon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">\n'
        f"  {plate_svg}\n"
        "  <!-- WorkingIndicator PI_PLUS_GRID as chunky pixels: pi in ink-100, + superscript in accent-400 -->\n"
        f"    {svg_rects()}\n"
        "</svg>\n",
        encoding="utf-8",
    )
    (ROOT / "build" / "mark.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">\n'
        "  <!-- pi-plus pixel glyph only, transparent background -->\n"
        f"    {svg_rects()}\n"
        "</svg>\n",
        encoding="utf-8",
    )
    print("icon.svg / mark.svg")


def main():
    write_svgs()

    sizes = [1024, 512, 256, 128, 64, 48, 32, 24, 16]
    for size in sizes:
        img = draw_glyph(plate(size), background=True)
        img.save(OUT / f"icon-{size}.png")
        print(f"icon-{size}.png")

    draw_glyph(plate(1024), background=True).save(ROOT / "build" / "icon.png")
    print("build/icon.png")

    mark = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    draw_glyph(mark, background=False).save(OUT / "mark-512.png")
    print("mark-512.png")

    ico_sizes = [
        (16, 16),
        (24, 24),
        (32, 32),
        (48, 48),
        (64, 64),
        (128, 128),
        (256, 256),
    ]
    # PIL resamples the base image into each ICO frame, so start from 256.
    Image.open(OUT / "icon-256.png").convert("RGBA").save(
        ROOT / "build" / "icon.ico", format="ICO", sizes=ico_sizes
    )
    print("build/icon.ico")

    # Renderer-facing copies (favicon + in-app marks) stay in lockstep.
    for name in ["icon.svg", "mark.svg"]:
        copyfile(ROOT / "build" / name, PUBLIC / name)
    copyfile(OUT / "icon-64.png", PUBLIC / "icon-64.png")
    print("src/renderer/public/")


if __name__ == "__main__":
    main()
