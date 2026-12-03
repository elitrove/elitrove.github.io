#!/usr/bin/env python3
"""tools/make-assets.py: draws the icons and the share image with Pillow. No downloads.

Run it from the repository root, only when the gem, the fonts or the headline change:

    python tools/make-assets.py

It writes
    favicon.ico             16, 32 and 48 px
    apple-touch-icon.png    180 px, solid forest square
    icon-192.png            192 px, rounded square
    icon-512.png            512 px, rounded square
    icon-mask.png           512 px, full forest square, gem inside the safe circle
    og/elitrove-share-v1.jpg   1200 x 630 share image (DESIGN.md section 11)

The gem is the one in icon.svg and src/partials/wordmark.tpl: six polygons with a round stroke.
The line on the share image is "share.line" from src/copy.json. A changed share image gets a new
file name (v2), and site.config.json "site.shareImage" is set to it.
"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

FOREST = "#183f2a"
PAPER = "#f5f3ec"
INK = "#16201a"
ICON_GEM = ["#f5f3ec", "#cfe9d3", "#8fd3a6", "#5fbf83"]      # the colors in icon.svg
LIGHT_GEM = ["#183f2a", "#22603c", "#2b7f4f", "#3fa367"]     # --gem-1 to --gem-4, light theme

# (band, points) in the units of icon.svg. The gem spans x 88 to 424 and y 70 to 470.
GEM = [
    (0, [(168.0, 70.0), (205.8, 70.0), (169.8, 160.0), (88.0, 160.0)]),
    (0, [(238.2, 70.0), (273.8, 70.0), (309.8, 160.0), (202.2, 160.0)]),
    (0, [(306.2, 70.0), (344.0, 70.0), (424.0, 160.0), (342.2, 160.0)]),
    (1, [(104.3, 190.0), (407.7, 190.0), (363.3, 272.0), (148.7, 272.0)]),
    (2, [(165.0, 302.0), (347.0, 302.0), (306.9, 376.0), (205.1, 376.0)]),
    (3, [(221.3, 406.0), (290.7, 406.0), (256.0, 470.0)]),
]
GEM_STROKE = 12


def draw_gem(draw, colors, scale, origin_x, origin_y):
    """Draw the gem. A point (x, y) of icon.svg lands at (origin_x + x * scale, origin_y + y * scale)."""
    radius = GEM_STROKE * scale / 2
    for band, points in GEM:
        color = colors[band]
        mapped = [(origin_x + x * scale, origin_y + y * scale) for x, y in points]
        draw.polygon(mapped, fill=color)
        draw.line(mapped + [mapped[0]], fill=color, width=max(1, round(GEM_STROKE * scale)), joint="curve")
        for x, y in mapped:                                   # round joins
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)


def icon(size, rounded, gem_scale):
    """The tab icon: the gem on a forest square. gem_scale 0.74 is the value in icon.svg."""
    over = 8
    big = size * over
    unit = big / 512
    image = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    if rounded:
        draw.rounded_rectangle((0, 0, big - 1, big - 1), radius=112 * unit, fill=FOREST)
    else:
        draw.rectangle((0, 0, big, big), fill=FOREST)
    scale = gem_scale * unit
    # icon.svg: translate(256 256) scale(s) translate(-256 -270)
    draw_gem(draw, ICON_GEM, scale, 256 * unit - 256 * scale, 256 * unit - 270 * scale)
    return image.resize((size, size), Image.LANCZOS)


def fraunces(size, optical):
    """Fraunces at weight 600. optical is the type size on the finished image, in px."""
    font = ImageFont.truetype(os.path.join(ROOT, "fonts", "fraunces-normal-latin.woff2"), size)
    values = []
    for axis in font.get_variation_axes():
        name = axis["name"]
        name = name.decode() if isinstance(name, bytes) else name
        if "eight" in name:
            values.append(600)                                # weight 600, as on the page
        else:
            values.append(max(axis["minimum"], min(axis["maximum"], optical)))    # optical size follows the type size
    font.set_variation_by_axes(values)
    return font


def draw_tracked(draw, x, baseline, text, font, fill, tracking):
    """Draw text with letter spacing. Glyph positions keep the kerning of the font."""
    for index in range(len(text)):
        left = font.getlength(text[: index + 1]) - font.getlength(text[index])
        draw.text((x + left + index * tracking, baseline), text[index], font=font, fill=fill, anchor="ls")


def tracked_length(text, font, tracking):
    return font.getlength(text) + (len(text) - 1) * tracking


def share_image(line):
    over = 2                                                  # draw at double size, then shrink
    width, height = 1200 * over, 630 * over
    image = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(image)

    mark_size = 96 * over
    head_size = 68 * over
    mark_font = fraunces(mark_size, 96)
    head_font = fraunces(head_size, 68)
    mark_track = -0.012 * mark_size
    head_track = -0.02 * head_size
    head_lead = round(head_size * 1.08)

    # Four lines, the same breaks as the page headline on a phone.
    words = line.split()
    lines = [" ".join(words[0:2]), " ".join(words[2:5]), " ".join(words[5:7]), " ".join(words[7:])]
    assert " ".join(lines) == line and len(lines) == 4, "share.line no longer fits the four-line layout"
    block_width = max(tracked_length(text, head_font, head_track) for text in lines)
    assert block_width <= 600 * over, "the headline is wider than the safe square"

    mark_line = round(mark_size * 1.1)
    gap = 48 * over
    block_height = mark_line + gap + head_lead * 4
    left = (width - 630 * over) / 2 + (630 * over - block_width) / 2
    top = (height - block_height) / 2

    # Wordmark: "el", a dotless i with the gem above it, "trove".
    ascent, descent = mark_font.getmetrics()
    half_leading = (mark_line - (ascent + descent)) / 2
    baseline = top + half_leading + ascent
    mark = "elıtrove"
    draw_tracked(draw, left, baseline, mark, mark_font, INK, mark_track)
    i_left = left + mark_font.getlength(mark[:3]) - mark_font.getlength(mark[2]) + 2 * mark_track
    i_center = i_left + mark_font.getlength(mark[2]) / 2
    gem_scale = 0.3 * mark_size / 360                         # the gem is 0.3em wide, view box 76 58 360 424
    gem_top = top + 0.06 * mark_size
    draw_gem(draw, LIGHT_GEM, gem_scale, i_center - (76 + 180) * gem_scale, gem_top - 58 * gem_scale)

    # Headline.
    head_ascent, head_descent = head_font.getmetrics()
    y = top + mark_line + gap + (head_lead - (head_ascent + head_descent)) / 2 + head_ascent
    for text in lines:
        draw_tracked(draw, left, y, text, head_font, INK, head_track)
        y += head_lead

    return image.resize((1200, 630), Image.LANCZOS)


def main():
    os.chdir(ROOT)
    icon(512, True, 0.74).save("icon-512.png", optimize=True)
    icon(192, True, 0.74).save("icon-192.png", optimize=True)
    icon(180, False, 0.74).convert("RGB").save("apple-touch-icon.png", optimize=True)
    icon(512, False, 0.58).convert("RGB").save("icon-mask.png", optimize=True)
    icon(256, True, 0.74).save("favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    with open(os.path.join("src", "copy.json"), encoding="utf-8") as handle:
        line = json.load(handle)["share.line"]
    os.makedirs("og", exist_ok=True)
    share_image(line).save(os.path.join("og", "elitrove-share-v1.jpg"), quality=90, optimize=True, subsampling=0)
    for name in ["favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-mask.png", os.path.join("og", "elitrove-share-v1.jpg")]:
        print(f"{os.path.getsize(name):>7} bytes  {name}")


if __name__ == "__main__":
    main()
