"""Type stubs for the parts of FontForge's Python module that icons/subset.py uses.

FontForge ships without type information, so this file lets ty check the script. Only the names the script calls are listed.
"""

from collections.abc import Iterator

class Glyph:
    glyphname: str
    unicode: int
    altuni: tuple[tuple[int, int, int], ...] | None
    width: int

class Selection:
    def none(self) -> None: ...
    def select(self, *args: str | int | tuple[str, int | None]) -> None: ...

class Font:
    em: int
    ascent: int
    descent: int
    encoding: str
    familyname: str
    fontname: str
    fullname: str
    selection: Selection

    def glyphs(self) -> Iterator[Glyph]: ...
    def createChar(self, codepoint: int, name: str | None = None) -> Glyph: ...
    def copy(self) -> None: ...
    def paste(self) -> None: ...
    def generate(self, filename: str) -> None: ...
    def close(self) -> None: ...

def open(filename: str) -> Font: ...
def font() -> Font: ...
