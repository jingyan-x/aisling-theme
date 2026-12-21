"""Pack the Latin faces used by the offline editor. Requires fonttools[woff]."""
import base64
import json
import sys
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


def face(path):
    font = TTFont(path)
    axes = {a.axisTag: a for a in font["fvar"].axes}
    weight = axes["wght"]
    family = font["name"].getBestFamilyName()
    style = "italic" if font["post"].italicAngle else "normal"
    options = subset.Options()
    options.hinting = False
    options.drop_tables.append("meta")
    options.layout_features = ["kern", "liga", "calt", "clig", "mark", "mkmk"]
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=[cp for cp in font.getBestCmap()
                           if cp < 0x100 or 0x2000 <= cp <= 0x206f
                           or (style == "normal" and 0x2190 <= cp <= 0x22ff)])
    sub.subset(font)
    if "opsz" in axes:
        instantiateVariableFont(font, {"opsz": axes["opsz"].defaultValue}, inplace=True)
    font.flavor = "woff2"
    stream = BytesIO()
    font.save(stream)
    data = base64.b64encode(stream.getvalue()).decode("ascii")
    rule = (f'@font-face{{font-family:"{family}";font-style:{style};'
            f'font-weight:{weight.minValue:g} {weight.maxValue:g};font-display:swap;'
            f'src:url(data:font/woff2;base64,{data}) format("woff2")}}')
    return family, style, rule


source, bundled = map(Path, sys.argv[1:])
dirs = [source / "modern-fonts", source / "extra-fonts"]
licenses = {p.stem.split("-")[0]: p.read_text(encoding="utf8")
            for d in dirs for p in d.glob("*-OFL.txt")}
files = [p for d in dirs for p in d.glob("*.ttf")]
files.extend(p for p in bundled.glob("*.woff2") if p.name.startswith(("newsreader", "geist")))
families = {}
for path in sorted(files):
    family, style, rule = face(path)
    key = family.lower().replace(" ", "")
    families.setdefault(family, {"notice": f"/* {licenses[key]} */"})[style] = rule
print(json.dumps(families))
