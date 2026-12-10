"""Genera el ZIP para la Chrome Web Store en dist/framenotes-<versión>.zip.

Uso, desde la raíz del proyecto:
    python scripts/package.py
"""
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INCLUDE = ["manifest.json", "LICENSE", "_locales", "assets", "src"]
EXCLUDE = {"assets/icon.svg"}

manifest_text = (ROOT / "manifest.json").read_text(encoding="utf-8")
version = json.loads(manifest_text)["version"]

files = []
for entry in INCLUDE:
    path = ROOT / entry
    candidates = [path] if path.is_file() else sorted(p for p in path.rglob("*") if p.is_file())
    files += [p.relative_to(ROOT).as_posix() for p in candidates]
files = [f for f in files if f not in EXCLUDE]

referenced = set(re.findall(r'"((?:src|assets|_locales)/[^"*]+)"', manifest_text))
missing = sorted(referenced - set(files))
if missing:
    raise SystemExit(f"Faltan archivos que usa el manifest: {missing}")

out = ROOT / "dist" / f"framenotes-{version}.zip"
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(ROOT / name, name)

print(f"{out.relative_to(ROOT).as_posix()}: {len(files)} archivos, {out.stat().st_size // 1024} KB")
