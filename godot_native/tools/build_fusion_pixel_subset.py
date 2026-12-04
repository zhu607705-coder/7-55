#!/usr/bin/env python3
"""Build a deterministic, verifiable runtime subset of Fusion Pixel 12px for core boot.

Keeps src/assets/rpg/fonts/fusion_pixel_12px_proportional_zh_hans.ttf completely untouched
as the OFL master source, while producing godot_native/ui_assets/fonts/FusionPixel-CoreSubset.ttf
covering:
  1. 100% of every printable character appearing in authored game scripts/data/scenes/UI.
  2. Complete ASCII, Latin-1, punctuation, arrows, math, box drawing, geometric & UI symbols,
     CJK punctuation, and fullwidth forms.
  3. Complete GB2312 Level-1 common Simplified Chinese characters (3,755 Hanzi) so dynamic
     user names, saved logs, credits, and future copy never render missing glyphs.

Requires fonttools==4.61.1 (e.g. `python3 -m uv run --python 3.12 --with fonttools==4.61.1`).
Use --check for read-only CI verification.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import unicodedata
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT / "godot_native"
SOURCE_FONT = ROOT / "src/assets/rpg/fonts/fusion_pixel_12px_proportional_zh_hans.ttf"
EXPECTED_SOURCE_SHA256 = "a6122b69f7ba5d0951a259954fcac8bf8dcb03779bccfeabada457f945b3ae08"
DEST_DIR = PROJECT / "ui_assets/fonts"
DEST_FONT = DEST_DIR / "FusionPixel-CoreSubset.ttf"
DEST_MANIFEST = DEST_DIR / "fusion_pixel_subset_manifest.json"

SYMBOL_RANGES = [
    (0x0020, 0x007E),  # Basic Latin (ASCII)
    (0x00A0, 0x00FF),  # Latin-1 Supplement
    (0x2000, 0x206F),  # General Punctuation
    (0x2070, 0x209F),  # Superscripts and Subscripts
    (0x20A0, 0x20CF),  # Currency Symbols
    (0x2100, 0x218F),  # Letterlike & Number Forms
    (0x2190, 0x21FF),  # Arrows
    (0x2200, 0x22FF),  # Mathematical Operators
    (0x2300, 0x23FF),  # Misc Technical
    (0x2460, 0x24FF),  # Enclosed Alphanumerics
    (0x2500, 0x27BF),  # Box Drawing, Block Elements, Geometric Shapes, Misc Symbols, Dingbats
    (0x3000, 0x303F),  # CJK Symbols and Punctuation
    (0xFF00, 0xFFEF),  # Halfwidth and Fullwidth Forms
]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def gb2312_level1_chars() -> set[str]:
    chars: set[str] = set()
    for lead in range(0xB0, 0xD8):
        for trail in range(0xA1, 0xFF):
            if lead == 0xD7 and trail >= 0xFA:
                continue
            try:
                chars.add(bytes([lead, trail]).decode("gb2312"))
            except UnicodeDecodeError:
                pass
    return chars


def authored_chars() -> set[str]:
    chars: set[str] = set()
    scan_dirs = [
        ROOT / "src/data",
        PROJECT / "scripts",
        PROJECT / "data",
        PROJECT / "scenes",
        PROJECT / "campuses/future_learning_center",
        PROJECT / "web",
    ]
    suffixes = {".gd", ".json", ".tscn", ".ts", ".js", ".html"}
    for directory in scan_dirs:
        if not directory.exists():
            continue
        for file in sorted(directory.rglob("*")):
            if not file.is_file() or file.suffix not in suffixes:
                continue
            if any(part in {".godot", "exports", "review", "docs"} for part in file.parts):
                continue
            try:
                text = file.read_text(encoding="utf-8")
            except UnicodeDecodeError:
                continue
            chars.update(c for c in text if c.isprintable() and not unicodedata.category(c).startswith("C"))
            if file.suffix == ".json":
                try:
                    decoded = json.dumps(json.loads(text), ensure_ascii=False)
                    chars.update(c for c in decoded if c.isprintable() and not unicodedata.category(c).startswith("C"))
                except json.JSONDecodeError:
                    pass
    chars.update("晨札像素七点五十五求是校园签到成功图书馆启真湖梁祝剧场舟")
    return chars


def collect_target_codepoints(source_cmap: dict[int, str]) -> list[int]:
    wanted: set[int] = set()
    for start, end in SYMBOL_RANGES:
        wanted.update(range(start, end + 1))
    for ch in gb2312_level1_chars():
        wanted.add(ord(ch))
    for ch in authored_chars():
        wanted.add(ord(ch))
    return sorted(cp for cp in wanted if cp in source_cmap)


def build_subset(check_only: bool) -> dict:
    source_bytes = SOURCE_FONT.read_bytes()
    source_hash = sha256_bytes(source_bytes)
    if source_hash != EXPECTED_SOURCE_SHA256:
        raise RuntimeError(
            f"Unexpected source font SHA-256: {source_hash} != {EXPECTED_SOURCE_SHA256}"
        )

    source_font = TTFont(str(SOURCE_FONT))
    source_cmap = source_font.getBestCmap() or {}
    codepoints = collect_target_codepoints(source_cmap)

    if check_only:
        if not DEST_FONT.exists() or not DEST_MANIFEST.exists():
            raise RuntimeError("Missing FusionPixel-CoreSubset.ttf or manifest; run without --check")
        dest_bytes = DEST_FONT.read_bytes()
        manifest = json.loads(DEST_MANIFEST.read_text(encoding="utf-8"))
        if manifest.get("sourceSha256") != source_hash:
            raise RuntimeError("Subset manifest sourceSha256 mismatch")
        if manifest.get("outputSha256") != sha256_bytes(dest_bytes):
            raise RuntimeError("Subset font SHA-256 differs from manifest")
        if manifest.get("outputBytes") != len(dest_bytes):
            raise RuntimeError("Subset font byte length differs from manifest")
        dest_font = TTFont(str(DEST_FONT))
        dest_cmap = set((dest_font.getBestCmap() or {}).keys())
        missing = [cp for cp in codepoints if cp not in dest_cmap]
        if missing:
            sample = "".join(chr(cp) for cp in missing[:20])
            raise RuntimeError(f"Subset font is missing {len(missing)} required glyphs: {sample}")
        return {
            "checked": True,
            "sourceBytes": len(source_bytes),
            "outputBytes": len(dest_bytes),
            "savedBytes": len(source_bytes) - len(dest_bytes),
            "coveredCodepoints": len(codepoints),
            "subsetCodepoints": len(dest_cmap),
        }

    options = Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.hinting = True
    options.glyph_names = False
    options.recalc_timestamp = False

    subsetter = Subsetter(options=options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(source_font)

    DEST_DIR.mkdir(parents=True, exist_ok=True)
    source_font.save(str(DEST_FONT))
    out_bytes = DEST_FONT.read_bytes()

    dest_verify = TTFont(str(DEST_FONT))
    dest_cmap = dest_verify.getBestCmap() or {}
    missing = [cp for cp in codepoints if cp not in dest_cmap]
    if missing:
        raise RuntimeError(f"Post-subset verification missing {len(missing)} codepoints")

    manifest = {
        "schema": "755-fusion-pixel-subset-v1",
        "source": "src/assets/rpg/fonts/fusion_pixel_12px_proportional_zh_hans.ttf",
        "sourceSha256": source_hash,
        "sourceBytes": len(source_bytes),
        "license": "assets/rpg/fonts/licenses/FUSION_PIXEL_FONT_OFL.txt",
        "output": "godot_native/ui_assets/fonts/FusionPixel-CoreSubset.ttf",
        "outputSha256": sha256_bytes(out_bytes),
        "outputBytes": len(out_bytes),
        "savedBytes": len(source_bytes) - len(out_bytes),
        "codepointCount": len(dest_cmap),
        "policy": "All authored game characters + ASCII/Latin-1/punctuation/arrows/math/box/geometric/UI symbols + full GB2312 Level-1 (3,755 Hanzi)",
    }
    DEST_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify existing subset and manifest without writing")
    args = parser.parse_args()
    result = build_subset(check_only=args.check)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
