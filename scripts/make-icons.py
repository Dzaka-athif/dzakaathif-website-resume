"""Draws the site's pixel-art icons (tab icon, SVG icon, Apple touch icon) from the grid below.

Run from the repo root:  python3 scripts/make-icons.py
"""

import struct
import zlib

# 16x16 portrait of the house's resident: short crop, sideburns, ears, brows, jaw, yellow tee.
# "." = transparent (rounded corners)
ART = [
    ".BBBBBBBBBBBBBB.",
    "BBBBHHHHHHHHBBBB",
    "BBBHHHHHHHHHHBBB",
    "BBBHHHHHHHHHHBBB",
    "BBBHSSSSSSSSHBBB",
    "BBBSSSSSSSSSSBBB",
    "BBSSDDSSSSDDSSBB",
    "BBSSEESSSSEESSBB",
    "BBBSSSSSSSSSSBBB",
    "BBBSSSSSSSSSSBBB",
    "BBBSSSMMMMSSSBBB",
    "BBBBSSSSSSSSBBBB",
    "BBBBBSSSSSSBBBBB",
    "BBYYYYYSSYYYYYBB",
    "BYYYYYYYYYYYYYYB",
    ".YYYYYYYYYYYYYY.",
]
PALETTE = {
    "B": (0xC8, 0x44, 0x3C, 255),  # red background
    "H": (0x21, 0x16, 0x0F, 255),  # hair
    "D": (0x21, 0x16, 0x0F, 255),  # eyebrows
    "S": (0xD9, 0xA2, 0x73, 255),  # skin
    "E": (0x14, 0x14, 0x1C, 255),  # eyes
    "M": (0x8A, 0x4B, 0x34, 255),  # mouth
    "Y": (0xF2, 0xC9, 0x4C, 255),  # shirt
    ".": (0, 0, 0, 0),
}
assert len(ART) == 16 and all(len(r) == 16 for r in ART)


def png(scale, pad=0, bg=None):
    n = 16 * scale + 2 * pad
    rows = []
    for y in range(n):
        row = bytearray([0])
        for x in range(n):
            gx, gy = (x - pad) // scale, (y - pad) // scale
            inside = x >= pad and y >= pad and gx < 16 and gy < 16
            c = PALETTE[ART[gy][gx]] if inside else (0, 0, 0, 0)
            if bg and c[3] == 0:
                c = bg
            row += bytes(c)
        rows.append(bytes(row))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
        + chunk(b"IEND", b"")
    )


# favicon.ico with 16, 32 and 48 px PNG entries
images = [(16, png(1)), (32, png(2)), (48, png(3))]
header = struct.pack("<HHH", 0, 1, len(images))
offset = 6 + 16 * len(images)
entries, data = b"", b""
for size, img in images:
    entries += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(img), offset + len(data))
    data += img
open("src/app/favicon.ico", "wb").write(header + entries + data)

# Apple touch icon: 180 px on the red background
open("src/app/apple-icon.png", "wb").write(png(10, pad=10, bg=(0xC8, 0x44, 0x3C, 255)))

# SVG for modern browsers
rects = "".join(
    f'<rect x="{x}" y="{y}" width="1" height="1" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>'
    for y, row in enumerate(ART)
    for x, ch in enumerate(row)
    if ch != "."
    for c in [PALETTE[ch]]
)
open("src/app/icon.svg", "w").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">{rects}</svg>\n'
)
print("icons written")
