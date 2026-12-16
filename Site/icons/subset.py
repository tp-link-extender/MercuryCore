"""Builds static/fonts/Icons.woff2, a subset of Font Awesome Pro, from the icons the site uses.

Run from Site/, with the full font files passed in. They are read where they are and never copied into the repo:

    python3 icons/subset.py --solid PATH/fa-solid-900.woff2 --regular PATH/fa-regular-400.woff2

To type-check it, install the FontForge stubs into a virtual environment in icons/ (ignored by git) and point ty at it:

    uv venv icons/.venv && uv pip install --python icons/.venv fontforge-stubs
    uvx ty check --python icons/.venv icons/subset.py

Icons are found by scanning src/ for fa-* names and mapping each name to its codepoint with src/icons.json. Each codepoint is taken from the solid font if it has one, otherwise from the regular font, and is written at the same codepoint, so the CSS in src/icons.css still matches. Use --out to write somewhere other than the repo's font, and --allow-missing to keep going when a used icon isn't in either font. Requires FontForge with its Python module.
"""

import argparse
import json
import re
import sys
from pathlib import Path

import fontforge

SITE = Path(__file__).resolve().parent.parent
TOKEN = re.compile(r"\bfa-([a-z0-9-]+)")


def used_names(src: Path) -> set[str]:
    names: set[str] = set()
    for path in src.rglob("*"):
        if path.suffix in {".svelte", ".ts"}:
            names.update(TOKEN.findall(path.read_text(encoding="utf-8")))
    return names


def glyphs_by_codepoint(path: Path) -> dict[int, str]:
    font = fontforge.open(str(path))
    primary: dict[int, str] = {}
    alternate: dict[int, str] = {}
    for glyph in font.glyphs():
        if glyph.unicode != -1:
            primary.setdefault(glyph.unicode, glyph.glyphname)
        for alt in glyph.altuni or ():
            codepoint = alt[0] if isinstance(alt, tuple) else alt
            alternate.setdefault(codepoint, glyph.glyphname)
    font.close()
    return {**alternate, **primary}


def plan(
    names: set[str],
    icons: dict[str, str],
    solid: dict[int, str],
    regular: dict[int, str],
) -> tuple[dict[int, tuple[str, str]], list[str], list[str]]:
    chosen: dict[int, tuple[str, str]] = {}
    missing: list[str] = []
    unmapped: list[str] = []
    for name in sorted(names):
        hex_code = icons.get(name)
        if hex_code is None:
            unmapped.append(name)
            continue
        codepoint = int(hex_code, 16)
        if codepoint in chosen:
            continue
        if codepoint in solid:
            chosen[codepoint] = ("solid", solid[codepoint])
        elif codepoint in regular:
            chosen[codepoint] = ("regular", regular[codepoint])
        else:
            missing.append(name)
    return chosen, missing, unmapped


def build(
    chosen: dict[int, tuple[str, str]],
    solid_path: Path,
    regular_path: Path,
    out: Path,
) -> None:
    sources = {
        "solid": fontforge.open(str(solid_path)),
        "regular": fontforge.open(str(regular_path)),
    }
    subset = fontforge.font()
    subset.encoding = "UnicodeFull"
    subset.em = sources["solid"].em
    subset.ascent = sources["solid"].ascent
    subset.descent = sources["solid"].descent
    subset.familyname = "Icons"
    subset.fontname = "Icons-Regular"
    subset.fullname = "Icons Regular"

    for codepoint, (style, glyph) in sorted(chosen.items()):
        source = sources[style]
        subset.createChar(codepoint)
        source.selection.none()
        source.selection.select(glyph)
        source.copy()
        subset.selection.none()
        subset.selection.select(("unicode", None), codepoint)
        subset.paste()

    subset.generate(str(out))
    subset.close()
    for source in sources.values():
        source.close()


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--solid", type=Path, required=True, help="Font Awesome Pro solid font file"
    )
    parser.add_argument(
        "--regular", type=Path, required=True, help="Font Awesome Pro regular font file"
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=SITE / "static/fonts/Icons.woff2",
        help="where to write the subset",
    )
    parser.add_argument(
        "--src",
        type=Path,
        default=SITE / "src",
        help="source folder to scan for icon names",
    )
    parser.add_argument(
        "--icons",
        type=Path,
        default=SITE / "src/icons.json",
        help="map of icon names to codepoints",
    )
    parser.add_argument(
        "--allow-missing",
        action="store_true",
        help="keep going when an icon is in neither font",
    )
    parser.add_argument(
        "--dry-run", action="store_true", help="print the plan without writing a font"
    )
    args = parser.parse_args()

    icons: dict[str, str] = json.loads(args.icons.read_text(encoding="utf-8"))
    names = used_names(args.src)
    solid = glyphs_by_codepoint(args.solid)
    regular = glyphs_by_codepoint(args.regular)
    chosen, missing, unmapped = plan(names, icons, solid, regular)

    from_solid = sum(1 for style, _ in chosen.values() if style == "solid")
    print(
        f"{len(names)} fa-* names found, {len(chosen)} icons to keep ({from_solid} solid, {len(chosen) - from_solid} regular)"
    )
    if unmapped:
        print(f"not in src/icons.json, skipped: {', '.join(sorted(unmapped))}")
    if missing:
        print(f"in neither font: {', '.join(sorted(missing))}", file=sys.stderr)
        if not args.allow_missing:
            return 1

    if args.dry_run:
        return 0
    build(chosen, args.solid, args.regular, args.out)
    print(f"wrote {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
