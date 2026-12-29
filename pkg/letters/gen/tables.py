"""Writes ../tables.blood, the letters of older encodings, from Python's own copies of them.

python3 -I gen/tables.py
"""
import base64
import pathlib
import zlib

SINGLE = {
    437: "cp437", 737: "cp737", 775: "cp775", 850: "cp850", 852: "cp852", 855: "cp855", 857: "cp857", 860: "cp860",
    861: "cp861", 862: "cp862", 863: "cp863", 864: "cp864", 865: "cp865", 866: "cp866", 869: "cp869", 874: "cp874",
    1250: "cp1250", 1251: "cp1251", 1253: "cp1253", 1254: "cp1254", 1255: "cp1255", 1256: "cp1256", 1257: "cp1257",
    1258: "cp1258", 10000: "mac_roman", 20866: "koi8_r", 21866: "koi8_u",
    **{28590 + n: f"iso8859_{n}" for n in (2, 3, 4, 5, 6, 7, 8, 10, 13, 14, 15, 16)},
}


def letter(raw, *names):
    """The one letter `raw` is in the first of these encodings that has it, or 0."""
    for name in names:
        try:
            s = raw.decode(name)
        except UnicodeDecodeError:
            continue
        # Big5 leaves room for letters of one's own, which its Hong Kong letters are in.
        if len(s) == 1 and not (0xE000 <= ord(s) < 0xF900 and len(names) > 1):
            return ord(s)
    return 0


def pairs(first, second, *names):
    return [letter(bytes([a, b]), *names) for a in first for b in second]


def one(page):
    # Windows reads the bytes a page of its own leaves out in 0x80 to 0x9f as they are.
    return [letter(bytes([b]), SINGLE[page]) or (b if page // 10 == 125 and b < 0xA0 else 0) for b in range(0x80, 0x100)]


def packed(letters):
    """Each letter as how far it is from the one before, high bytes first, then which are past 0xffff."""
    steps = [(c - (letters[i - 1] if i else 0)) & 0xFFFF for i, c in enumerate(letters)]
    raw = bytes(s >> 8 for s in steps) + bytes(s & 255 for s in steps)
    if any(c > 0xFFFF for c in letters):
        assert all(c < 0x10000 or c >> 16 == 2 for c in letters)
        raw += bytes(c >> 16 for c in letters)
    squeezed = zlib.compressobj(9, zlib.DEFLATED, -15)
    return base64.b64encode(squeezed.compress(raw) + squeezed.flush()).decode()


def but(low, high, *left_out):
    return [b for b in range(low, high) if b not in left_out]


tables = {
    "ONES": [c for page in SINGLE for c in one(page)],
    "CHINESE": pairs(but(0x81, 0xFF), but(0x40, 0xFF, 0x7F), "gb18030"),
    "TAIWAN": pairs(but(0x87, 0xFF), but(0x40, 0x7F) + but(0xA1, 0xFF), "cp950", "big5hkscs"),
    "JAPANESE": pairs(but(0x81, 0xA0) + but(0xE0, 0xFD), but(0x40, 0xFD, 0x7F), "cp932"),
    "KOREAN": pairs(but(0x81, 0xFF), but(0x41, 0xFF), "cp949"),
}

# GB18030 gives every letter it has no pair for four bytes, in order, so they need no table.
held, at = set(tables["CHINESE"]), 0
for c in range(0x80, 0x10000):
    if c in held or 0xD800 <= c < 0xE000:
        continue
    four = bytes([0x81 + at // 12600, 0x30 + at // 1260 % 10, 0x81 + at // 10 % 126, 0x30 + at % 10])
    assert letter(four, "gb18030") == c, (hex(c), four)
    at += 1

out = ["/// Made by gen/tables.py. Each is squeezed, and `unpacked` in letters.blood says how to read it.", "namespace letters", ""]
out += ["/// The pages in ONES, which has the letters from 0x80 up of each.", f"priv const PAGES: [u32; {len(SINGLE)}] = [{', '.join(map(str, SINGLE))}]", ""]
out += [f'priv const {name}: str = "{packed(letters)}"' for name, letters in tables.items()]
pathlib.Path(__file__).parent.parent.joinpath("tables.blood").write_text("\n".join(out) + "\n")
