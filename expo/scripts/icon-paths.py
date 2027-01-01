# Turns the icons the app draws into outlines for the browser version, which must not depend on a font:
#   pip install fonttools && bun scripts/icon-names.mjs | python3 scripts/icon-paths.py > lib/icon-paths.json
import json, sys
from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONTS = "node_modules/@expo-google-fonts/material-symbols/400Regular%s/MaterialSymbols_400Regular%s.ttf"
codes = json.load(open("node_modules/expo-symbols/build/android/symbols.json"))
fonts = {fill: TTFont(FONTS % (fill, fill)) for fill in ("", "_Filled")}
out = {}
for line in filter(None, map(str.strip, sys.stdin)):
    font = fonts["_Filled" if line.endswith(" filled") else ""]
    glyphs = font.getGlyphSet()
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    # Font units go up from the baseline, SVG goes down from the top; the icon fills a 960 square.
    glyphs[font.getBestCmap()[codes[line.removesuffix(" filled")]]].draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 960)))
    out[line] = pen.getCommands()
print(json.dumps(out, indent=1))
