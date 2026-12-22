#!/usr/bin/env python3
"""Оновлює сайт з Google-таблиці новин.

  python3 tools/build.py                 таблиця -> data/news.json, novyny/*, sitemap.xml, img/web/*
  python3 tools/build.py --csv FILE      те саме з локального CSV
  python3 tools/build.py --images-only   лише підготувати фото

Запускається автоматично: .github/workflows/news.yml
"""
import argparse
import csv
import html
import io
import json
import re
import shutil
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://ugkk-augsburg.de"
SHEET = ("https://docs.google.com/spreadsheets/d/e/2PACX-1vT1yNB7bk-0nLbM5Mice_LAbKgksm4PkAYiVgOHNlmBqUaYYbvsolEC7V2wE5raFVb9ZlmWCFSHBu67"
         "/pub?output=csv")
SIZES = (800, 1600)
PAGES = ["", "hromada.html", "news-archive.html", "de/", "impressum.html", "datenschutz.html"]
MONTHS = "січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня".split()
TRANSLIT = dict(zip("абвгґдеєжзиіїйклмнопрстуфхцчшщьюяё'’",
                    "a b v h g d e ie zh z y i i i k l m n o p r s t u f kh ts ch sh shch  iu ia e  ".split(" ")))


def web_path(stem, size):
    return ROOT / "img" / "web" / f"{stem}-{size}.webp"


def make_image(src):
    try:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
    except OSError as e:
        print(f"! фото {src.name}: {e}", file=sys.stderr)
        return 0
    for size in SIZES:
        small = im.copy()
        small.thumbnail((size, size), Image.LANCZOS)
        small.save(web_path(src.stem, size), "WEBP", quality=76, method=5)
    return 1


def make_images():
    (ROOT / "img" / "web").mkdir(exist_ok=True)
    todo = [p for p in sorted((ROOT / "img").iterdir())
            if p.suffix.lower() in (".jpg", ".jpeg", ".png") and not p.name.startswith(("favicon", "apple-", "web-app", "UkPG"))
            and not all(web_path(p.stem, s).exists() for s in SIZES)]
    with ProcessPoolExecutor() as pool:
        print(f"фото підготовлено: {sum(pool.map(make_image, todo))}")


def picture(ref):
    """Посилання з таблиці -> {small, large, w, h}; None, якщо фото немає."""
    ref = ref.strip()
    if re.match(r"https?://", ref) and not ref.startswith(SITE):
        return {"small": ref, "large": ref}
    ref = ref.removeprefix(SITE).lstrip("./")
    if not ref:
        return None
    small = web_path(Path(ref).stem, SIZES[0])
    if (ROOT / ref).is_file() and small.exists():
        with Image.open(small) as im:
            w, h = im.size
        return {"small": "/" + small.relative_to(ROOT).as_posix(),
                "large": "/" + web_path(Path(ref).stem, SIZES[1]).relative_to(ROOT).as_posix(), "w": w, "h": h}
    print(f"! немає файлу фото: {ref}", file=sys.stderr)
    return None


def parse_date(text):
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%m/%d/%Y", "%Y/%m/%d", "%d.%m.%y"):
        try:
            return datetime.strptime(text.strip(), fmt).date()
        except ValueError:
            pass
    return None


def slugify(text):
    text = "".join(TRANSLIT.get(c, c) for c in text.lower())
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:60].rstrip("-")


def rich(text):
    """Порожній рядок = абзац, **текст** = жирний, адреси стають посиланнями."""
    text = html.escape(text.replace("\r", "").strip())
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"https?://[^\s<]+[^\s<.,;:!?)]", lambda m: f'<a href="{m[0]}" rel="noopener">{m[0]}</a>', text)
    return "\n".join("<p>" + p.strip().replace("\n", "<br>") + "</p>" for p in re.split(r"\n\s*\n", text) if p.strip())


def plain(text, limit):
    text = re.sub(r"\s+", " ", text.replace("**", "")).strip()
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0].rstrip(" ,.;:–—-") + "…"


def read_rows(raw):
    reader = csv.DictReader(io.StringIO(raw.lstrip("\ufeff")))
    reader.fieldnames = [(f or "").strip() for f in reader.fieldnames or []]
    missing = {"date", "title", "short_text", "full_text", "image_url", "gallery_urls"} - set(reader.fieldnames)
    if missing:
        sys.exit(f"У таблиці немає колонок: {', '.join(sorted(missing))}. Сайт не змінено.")
    items, slugs = [], set()
    for n, row in enumerate(reader, 2):
        row = {k: (v or "").strip() for k, v in row.items() if k and not isinstance(v, list)}
        if not any(row.values()):
            continue
        day = parse_date(row["date"])
        if not day or not row["title"]:
            print(f"! рядок {n} пропущено: перевірте дату та заголовок", file=sys.stderr)
            continue
        slug = base = f"{day}-{slugify(row['title'])}".rstrip("-")
        k = 2
        while slug in slugs:
            slug, k = f"{base}-{k}", k + 1
        slugs.add(slug)
        cover = picture(row["image_url"])
        gallery = [p for p in map(picture, row["gallery_urls"].split(",")) if p]
        if cover and gallery and gallery[0]["large"] == cover["large"]:
            gallery = gallery[1:]
        items.append({"slug": slug, "date": str(day), "title": row["title"], "short": row["short_text"],
                      "full": row["full_text"], "cover": cover, "gallery": gallery})
    if not items:
        sys.exit("Таблиця порожня. Сайт не змінено.")
    return sorted(items, key=lambda i: i["date"], reverse=True)


def img(p, alt, extra=""):
    size = f' width="{p["w"]}" height="{p["h"]}"' if "w" in p else ""
    return f'<img src="{html.escape(p["small"])}" alt="{html.escape(alt)}"{size}{extra}>'


def article(item, older, newer):
    e = html.escape
    y, m, d = map(int, item["date"].split("-"))
    cover = ""
    if item["cover"]:
        c = item["cover"]
        cover = (f'<button class="article-cover" type="button" data-full="{e(c["large"])}">'
                 + img(c, item["title"], ' fetchpriority="high"').replace(f'src="{e(c["small"])}"', f'src="{e(c["large"])}"', 1) + "</button>")
    gallery = ""
    if item["gallery"]:
        gallery = '<h2 class="gallery-title">Фотографії</h2><div class="gallery" data-gallery>' + "".join(
            f'<button type="button" data-full="{e(p["large"])}">{img(p, item["title"] + ", фото " + str(i), " loading=lazy")}</button>'
            for i, p in enumerate(item["gallery"], 1)) + "</div>"
    nav = "".join(f'<a href="/novyny/{o["slug"]}/"><span>{label}</span>{e(o["title"])}</a>'
                  for o, label in ((newer, "Новіша"), (older, "Попередня")) if o)
    return (f'<article class="article wrap">\n<a class="back" href="/news-archive.html">Усі новини</a>\n'
            f'<h1>{e(item["title"])}</h1>\n<p class="article-date"><time datetime="{item["date"]}">{d} {MONTHS[m-1]} {y}</time></p>\n'
            f'{cover}\n<div class="prose">{rich(item["full"] or item["short"])}</div>\n{gallery}\n'
            f'<p><button class="button button-line" type="button" data-share>Поділитися новиною</button></p>\n'
            f'<nav class="article-nav" aria-label="Інші новини">{nav}</nav>\n</article>')


def write_site(items):
    template = (ROOT / "news-archive.html").read_text("utf-8")
    head, rest = template.split("<!-- page-head -->", 1)
    _, rest = rest.split("<!-- /page-head -->", 1)
    before, rest = rest.split('<main id="main">', 1)
    after = rest.split("</main>", 1)[1]
    out = ROOT / "novyny"
    shutil.rmtree(out, ignore_errors=True)  # тека повністю генерується цим скриптом
    for i, item in enumerate(items):
        e = html.escape
        url = f"{SITE}/novyny/{item['slug']}/"
        desc = e(plain(item["short"] or item["full"], 155))
        pic = item["cover"]["large"] if item["cover"] else "/img/web/80Jahr-1600.webp"
        pic = pic if pic.startswith("http") else SITE + pic
        ld = json.dumps({"@context": "https://schema.org", "@type": "NewsArticle", "headline": item["title"],
                         "datePublished": item["date"], "image": pic, "mainEntityOfPage": url,
                         "publisher": {"@type": "Organization", "name": "УГКЦ Аугсбург"}}, ensure_ascii=False).replace("<", "\\u003c")
        meta = (f'<title>{e(item["title"])} | УГКЦ Аугсбург</title>\n<meta name="description" content="{desc}">\n'
                f'<link rel="canonical" href="{url}">\n<meta property="og:type" content="article">\n'
                f'<meta property="og:title" content="{e(item["title"])}">\n<meta property="og:description" content="{desc}">\n'
                f'<meta property="og:url" content="{url}">\n<meta property="og:image" content="{e(pic)}">\n'
                f'<script type="application/ld+json">{ld}</script>')
        page = head + meta + before + '<main id="main">\n' + article(
            item, items[i + 1] if i + 1 < len(items) else None, items[i - 1] if i else None) + "\n</main>" + after
        (out / item["slug"]).mkdir(parents=True)
        (out / item["slug"] / "index.html").write_text(page, "utf-8")

    (ROOT / "data").mkdir(exist_ok=True)
    cards = [{"slug": i["slug"], "date": i["date"], "title": i["title"], "text": plain(i["short"] or i["full"], 220),
              "image": i["cover"]} for i in items]
    (ROOT / "data" / "news.json").write_text(json.dumps(cards, ensure_ascii=False, indent=1) + "\n", "utf-8")

    urls = [f"  <url><loc>{SITE}/{p}</loc></url>" for p in PAGES]
    urls += [f"  <url><loc>{SITE}/novyny/{i['slug']}/</loc><lastmod>{i['date']}</lastmod></url>" for i in items
             if i["date"] <= str(datetime.now().date())]
    urls += [f"  <url><loc>{SITE}/novyny/{i['slug']}/</loc></url>" for i in items if i["date"] > str(datetime.now().date())]
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                      + "\n".join(urls) + "\n</urlset>\n", "utf-8")
    print(f"новин на сайті: {len(items)}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--csv", type=Path)
    ap.add_argument("--images-only", action="store_true")
    args = ap.parse_args()
    make_images()
    if not args.images_only:
        if args.csv:
            text = args.csv.read_text("utf-8")
        else:
            with urllib.request.urlopen(SHEET, timeout=60) as r:
                text = r.read().decode("utf-8")
        write_site(read_rows(text))
