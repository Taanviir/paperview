"""Makes ../collections.blood: which character is which in the Chinese, Japanese and Korean collections of PDF.

    python3 -I gen/cmaps.py FOLDER

FOLDER/a has the CMaps from github.com/adobe-type-tools/cmap-resources, and FOLDER/m the files Adobe-*-UCS2 of
mapping-resources-pdf without the start and end of their names, such as GB1.
"""
import base64, re, sys, zlib
from pathlib import Path

src = Path(sys.argv[1])
ORDERS = ["GB1", "CNS1", "Japan1", "Korea1"]


def varint(n):
    out = bytearray()
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    out.append(n)
    return bytes(out)


def signed(n):
    return varint(n * 2 if n >= 0 else -n * 2 - 1)


def runs(m):
    """(from, how many, to) of what counts up together. Codes of a run share all but their last byte."""
    out = []
    for k in sorted(m):
        if out and k == out[-1][0] + out[-1][1] and m[k] == out[-1][2] + out[-1][1] and k & 255:
            out[-1][1] += 1
        else:
            out.append([k, 1, m[k]])
    return out


def pack(m):
    out, at, to = bytearray(), 0, 0
    r = runs(m)
    out += varint(len(r))
    for a, n, v in r:
        out += varint(a - at) + varint(n - 1) + signed(v - to)
        at, to = a + n, v + n
    return bytes(out)


def blocks(text, what):
    for b in re.findall(rf"begin{what}\s(.*?)end{what}", text, re.S):
        yield re.findall(r"<([0-9a-fA-F]+)>|(\d+)", b)


maps = {}
for p in sorted((src / "a").iterdir()):
    t = re.sub(r"%.*", "", p.read_text("latin1"))
    spaces = []
    for b in blocks(t, "codespacerange"):
        for (lo, _), (hi, _) in zip(b[::2], b[1::2]):
            spaces.append((len(lo) // 2, int(lo, 16), int(hi, 16)))
    m = {}
    for b in blocks(t, "cidchar"):
        for (c, _), (_, cid) in zip(b[::2], b[1::2]):
            m[int(c, 16)] = int(cid)
    for b in blocks(t, "cidrange"):
        for (lo, _), (hi, _), (_, cid) in zip(b[::3], b[1::3], b[2::3]):
            for c in range(int(lo, 16), int(hi, 16) + 1):
                m[c] = int(cid) + c - int(lo, 16)
    use = re.search(r"/(\S+)\s+usecmap", t)
    maps[p.name] = dict(order=re.search(r"/Ordering\s*\((\w+)\)", t)[1], spaces=spaces, own=m, use=use and use[1])


def whole(name):
    x = maps[name]
    return {**(whole(x["use"]) if x["use"] else {}), **x["own"]}


out = ['/// Which character is which in the Chinese, Japanese and Korean collections of PDF. Made by gen/cmaps.py from\n/// files of Adobe\'s, Copyright 1990-2023 Adobe, BSD 3-Clause.\nnamespace pdfpage\n']
total = 0
for order in ORDERS:
    chars = {}
    t = (src / "m" / order).read_text("latin1")

    def said(h):
        s = bytes.fromhex(h).decode("utf-16-be", "replace")
        return ord(s) if len(s) == 1 else None

    for b in blocks(t, "bfchar"):
        for (c, _), (u, _) in zip(b[::2], b[1::2]):
            if said(u):
                chars[int(c, 16)] = said(u)
    for b in re.findall(r"beginbfrange\s(.*?)endbfrange", t, re.S):
        for lo, hi, u, many in re.findall(r"<(\w+)>\s*<(\w+)>\s*(?:<(\w+)>|\[(.*?)\])", b, re.S):
            each = re.findall(r"<(\w+)>", many)
            for k, c in enumerate(range(int(lo, 16), int(hi, 16) + 1)):
                v = said(each[k]) if many else said(u) and said(u) + k
                if v:
                    chars[c] = v
    blob = bytearray(pack(chars))
    # The largest first, so that the others can be told by what differs.
    names = sorted((n for n in maps if maps[n]["order"] == order), key=lambda n: (n.endswith("V"), -len(whole(n))))
    blob += varint(len(names))
    done = []
    for n in names:
        full, spaces = whole(n), maps[n]["spaces"] or maps[maps[n]["use"]]["spaces"]
        best = (pack(full), 0)
        for i, d in enumerate(done):
            other = whole(d)
            # What only the other has would show up in this one, so there may not be much of it.
            if (maps[d]["spaces"] or maps[maps[d]["use"]]["spaces"]) != spaces:
                continue
            p = pack({c: v for c, v in full.items() if other.get(c) != v})
            if len(p) < len(best[0]):
                best = (p, i + 1)
        done.append(n)
        blob += varint(len(n)) + n.encode() + varint(best[1]) + varint(len(spaces))
        for k, lo, hi in spaces:
            blob += varint(k) + varint(lo) + varint(hi)
        blob += best[0]
    z = zlib.compress(bytes(blob), 9)[2:-4]
    total += len(z)
    print(order, len(chars), len(names), len(blob), len(z), file=sys.stderr)
    out.append(f'priv const {order.upper()}: str = "{base64.b64encode(z).decode()}"')
print(total, file=sys.stderr)
(Path(__file__).resolve().parent.parent / "collections.blood").write_text("\n".join(out) + "\n")
