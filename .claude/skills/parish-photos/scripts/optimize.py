#!/usr/bin/env python3
"""Create web-sized .webp copies next to the originals, without metadata."""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageOps

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("files", nargs="+", type=Path)
ap.add_argument("--width", type=int, default=1200, help="maximum width in px")
ap.add_argument("--quality", type=int, default=80)
ap.add_argument("--force", action="store_true", help="overwrite existing .webp")
args = ap.parse_args()

failed = False
for src in args.files:
    dst = src.with_suffix(".webp")
    if src == dst or (dst.exists() and not args.force):
        print(f"skip  {src}: {dst.name} already exists")
        continue
    try:
        with Image.open(src) as original:
            icc = original.info.get("icc_profile")
            im = ImageOps.exif_transpose(original)
            im = im.convert("RGBA" if im.has_transparency_data else "RGB")
        if im.width > args.width:
            im = im.resize((args.width, round(im.height * args.width / im.width)), Image.LANCZOS)
        im.info.clear()
        im.save(dst, "WEBP", quality=args.quality, method=6, icc_profile=icc, exif=b"")
    except (OSError, ValueError) as e:
        print(f"error {src}: {e}", file=sys.stderr)
        failed = True
        continue
    a, b = src.stat().st_size, dst.stat().st_size
    note = "  (not smaller: keep the original)" if b >= a else ""
    print(f"ok    {dst}  {im.width}x{im.height}  {a//1024} KB -> {b//1024} KB{note}")
sys.exit(failed)
