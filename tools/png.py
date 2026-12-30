"""png.py FROM.bmp TO.png: a screenshot of the Windows tools as a PNG."""
import struct, sys, zlib
d = open(sys.argv[1], "rb").read()
w, h = struct.unpack("<ii", d[18:26])
rows, out = d[54:], bytearray()
# The rows go down when the height is below zero.
for y in range(-h) if h < 0 else range(h - 1, -1, -1):
    r = rows[y * w * 4:(y + 1) * w * 4]
    q = bytearray(w * 3)
    q[0::3], q[1::3], q[2::3] = r[2::4], r[1::4], r[0::4]
    out += b"\0" + q
part = lambda name, x: struct.pack(">I", len(x)) + name + x + struct.pack(">I", zlib.crc32(name + x))
open(sys.argv[2], "wb").write(b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, abs(h), 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(bytes(out))) + part(b"IEND", b""))
