"""Pure-stdlib PNG icon generator for ThreadVault (16x16, 48x48, 128x128)."""

import os
import struct
import zlib


def write_png(path, width, height, pixels):
    def chunk(tag, data):
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    for y in range(height):
        raw.append(0)  # filter type 0
        row_start = y * width * 4
        raw.extend(pixels[row_start : row_start + width * 4])

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def render_icon(size):
    pixels = bytearray(size * size * 4)
    radius = size * 0.24
    margin = max(1, size // 16)
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0

    for y in range(size):
        for x in range(size):
            # Signed distance to rounded box
            dx = max(abs(x - cx) - (size / 2.0 - margin - radius), 0.0)
            dy = max(abs(y - cy) - (size / 2.0 - margin - radius), 0.0)
            dist = (dx * dx + dy * dy) ** 0.5 - radius

            if dist > 0.7:
                continue

            alpha = 255 if dist < -0.5 else int(max(0.0, min(1.0, (0.7 - dist) / 1.2)) * 255)
            # Indigo -> Violet gradient
            t = (x + y) / (2.0 * max(1, size - 1))
            r = int(79 + (124 - 79) * t)
            g = int(70 + (58 - 70) * t)
            b = int(229 + (237 - 229) * t)

            # Draw a clean white bookmark/folder glyph in the center
            nx = x / size
            ny = y / size
            in_glyph = False
            # Folder tab + body silhouette
            if 0.24 <= nx <= 0.76 and 0.30 <= ny <= 0.72:
                if ny <= 0.37:
                    in_glyph = nx <= 0.48
                else:
                    in_glyph = True
            # Inner dark cut lines (representing organized chat threads)
            if in_glyph and 0.33 <= nx <= 0.67:
                if (0.45 <= ny <= 0.50) or (0.56 <= ny <= 0.61 and nx <= 0.59):
                    in_glyph = False

            if in_glyph:
                r, g, b = 255, 255, 255

            idx = (y * size + x) * 4
            pixels[idx : idx + 4] = bytes((r, g, b, alpha))

    return pixels


def main():
    os.makedirs("icons", exist_ok=True)
    for size in (16, 48, 128):
        out_path = os.path.join("icons", f"icon-{size}.png")
        write_png(out_path, size, size, render_icon(size))
        print(f"Generated {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()
