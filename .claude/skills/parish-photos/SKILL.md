---
name: parish-photos
description: Підготовка фото для сайту УГКЦ Аугсбург - стиснення, WebP, видалення GPS/EXIF, правильна вставка в HTML. Use when adding, replacing or optimising images or galleries, or when the site loads slowly.
---

# Фото

```bash
python3 .claude/skills/parish-photos/scripts/optimize.py img/Kirche.jpg --width 1920
python3 .claude/skills/parish-photos/scripts/optimize.py img/Chor*.jpg --width 1200
```

Скрипт створює `.webp` поруч, повертає фото за EXIF, прибирає метадані (зокрема GPS), не збільшує малі фото, не чіпає оригінал і не перезаписує наявні файли без `--force`. Якщо немає Pillow: `pip install pillow`.

Ширина: головне фото 1920, галерея 1200, картка 800.

## Правила

- **Не видаляй і не перейменовуй оригінали** лише тому, що їх немає в HTML: на них може посилатися таблиця новин. Спершу запитай.
- Нові імена: латиниця, малі літери, дефіси, рік: `velykden-2026-01.webp`.
- У HTML: `width` і `height`, змістовний `alt` українською («Хор співає під час Літургії», не «Фото»); `loading="lazy"` усюди, крім першого екрана.
- Головне фото — без lazy, з `fetchpriority="high"`, якщо це `<img>`.
- Плакат з текстом: `--quality 90`, текст має читатися; дату й місце продублюй звичайним текстом.
- Після обробки подивись на результат, а не лише на розмір.
