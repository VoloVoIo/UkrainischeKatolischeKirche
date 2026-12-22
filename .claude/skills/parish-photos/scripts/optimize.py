#!/usr/bin/env python3
"""Для кожного фото в img/ створює img/web/<назва>-800.webp і -1600.webp без метаданих.

Наявні копії пропускає. Щоб переробити замінене фото, спершу видали дві його копії.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

IMG = Path(__file__).resolve().parents[4] / "img"
SIZES = (800, 1600)
SKIP = ("favicon", "apple-", "web-app", "UkPG", "logo-")


def target(src, size):
    return IMG / "web" / f"{src.stem}-{size}.webp"


def convert(src):
    try:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
    except OSError as e:
        print(f"! {src.name}: {e}", file=sys.stderr)
        return 0
    for size in SIZES:
        small = im.copy()
        small.thumbnail((size, size), Image.LANCZOS)
        small.save(target(src, size), "WEBP", quality=76, method=5)
    return 1


if __name__ == "__main__":
    (IMG / "web").mkdir(exist_ok=True)
    todo = [p for p in sorted(IMG.iterdir())
            if p.suffix.lower() in (".jpg", ".jpeg", ".png") and not p.name.startswith(SKIP)
            and not all(target(p, s).exists() for s in SIZES)]
    with ProcessPoolExecutor() as pool:
        done = sum(pool.map(convert, todo))
    print(f"підготовлено фото: {done}")
    sys.exit(done != len(todo))
