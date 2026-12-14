"""Packs the rendered logo into src/app/favicon.ico (16, 32 and 48 px). Run after scripts/brand-assets.mjs."""
from PIL import Image

Image.open("/tmp/favicon-256.png").convert("RGBA").save(
    "src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)]
)
print("wrote src/app/favicon.ico")
