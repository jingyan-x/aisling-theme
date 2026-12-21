"""Build Theme Inject's inline variable fonts with fonttools[woff]."""
import base64
from io import BytesIO
from pathlib import Path
import sys

from fontTools import subset
from fontTools.ttLib import TTFont


def face(path):
    font = TTFont(path)
    family = font["name"].getBestFamilyName()
    style = "italic" if font["post"].italicAngle else "normal"
    weight = next(axis for axis in font["fvar"].axes if axis.axisTag == "wght")
    options = subset.Options()
    options.hinting = False
    options.layout_features = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=[cp for cp in font.getBestCmap()
                           if cp < 0x100 or 0x2000 <= cp <= 0x22ff
                           or 0x2500 <= cp <= 0x259f])
    sub.subset(font)
    font.flavor = "woff2"
    stream = BytesIO()
    font.save(stream)
    data = base64.b64encode(stream.getvalue()).decode("ascii")
    return (f'@font-face{{font-family:"{family}";font-style:{style};'
            f'font-weight:{weight.minValue:g} {weight.maxValue:g};font-display:swap;'
            f'src:url(data:font/woff2;base64,{data}) format("woff2")}}')


directory, target = map(Path, sys.argv[1:])
licenses = [p.read_text(encoding="utf8") for p in sorted(directory.glob("*-OFL.txt"))]
css = "\n".join([f"/* {notice} */" for notice in licenses] +
                [face(p) for p in sorted(directory.glob("*.ttf"))])
content = css.encode("utf8")
if len(content) > 256 * 1024:
    raise ValueError(f"Theme Inject CSS exceeds 256 KiB ({len(content)} bytes)")
target.write_bytes(content)
