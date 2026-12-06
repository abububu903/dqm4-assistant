#!/usr/bin/env python3
"""把 sprites/*.png 转成 WebP（保留 PNG 兜底）。
用法：python3 to_webp.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
SRC = ROOT / 'sprites'

converted = 0
saved = 0
for png in sorted(SRC.glob('*-thumb.png')):
    webp = png.with_suffix('.webp')
    im = Image.open(png).convert('RGBA')
    im.save(webp, 'WEBP', quality=82, method=6)
    saved += png.stat().st_size - webp.stat().st_size
    converted += 1

print(f'转换 {converted} 张，共节省 {saved / 1024 / 1024:.2f} MB')
