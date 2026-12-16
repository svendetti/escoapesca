"""Build responsive decorative covers from the user's Notturna ZIP.

Usage: python tools/build_notturna_assets.py /absolute/path/to/cover.zip
Requires Pillow. The unapproved Bolognese stays outside the public directory.
"""
import argparse
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archive", type=Path)
args = parser.parse_args()
public = root / "web-app/public/images/notturna"
source = root / "design/notturna/originals"
public.mkdir(parents=True, exist_ok=True)
source.mkdir(parents=True, exist_ok=True)
approved = ["surfcasting-mare-spiaggia", "spinning-acqua-dolce-lago", "mosca-acqua-dolce-fiume"]
with ZipFile(args.archive) as archive:
    for key in [*approved, "bolognese-mare-scogliera"]:
        (source / f"{key}.png").write_bytes(archive.read(f"images/{key}.png"))
    for name in ["README.txt", "mapping.json"]:
        (source.parent / name).write_bytes(archive.read(name))

for key in approved:
    with Image.open(source / f"{key}.png") as original:
        for width in [480, 960]:
            # Preserve the entire 3:2 frame, including rod and holder.
            original.resize((width, round(width * original.height / original.width)), Image.Resampling.LANCZOS).save(
                public / f"{key}-{width}.webp", quality=82, method=6)

with Image.open(source / "spinning-acqua-dolce-lago.png") as original:
    # Abstract water reflection only: no rod, person, shoreline or identifiable environment.
    # This does NOT infer a lake/river/beach from unstructured trip text.
    neutral = original.crop((850, 390, 1500, 570))
    for width in [480, 960]:
        ImageOps.fit(neutral, (width, round(width / 3)), method=Image.Resampling.LANCZOS).save(
            public / f"acqua-generica-{width}.webp", quality=82, method=6)
