"""Names the functions behind the +0x… numbers of a crash. where.py VERSION [linux] < report
It reads the map of that release from ~/paperview-maps/VERSION, or else of your own last build."""
import bisect, gzip, pathlib, re, struct, sys

def from_pdb(path):
    d = path.read_bytes()
    size, _, _, dir_len, _, dir_map = struct.unpack_from("<6I", d, 32)
    pages = lambda n: (n + size - 1) // size
    block = lambda i: d[i * size:(i + 1) * size]
    where = struct.unpack_from(f"<{pages(dir_len)}I", d, dir_map * size)
    index = b"".join(map(block, where))[:dir_len]
    count = struct.unpack_from("<I", index)[0]
    sizes = [0 if n == 0xffffffff else n for n in struct.unpack_from(f"<{count}I", index, 4)]
    at, streams = 4 + 4 * count, []
    for n in sizes:
        streams.append((n, struct.unpack_from(f"<{pages(n)}I", index, at)))
        at += 4 * pages(n)
    stream = lambda i: b"".join(map(block, streams[i][1]))[:streams[i][0]]
    info = stream(3)
    symbols = stream(struct.unpack_from("<H", info, 20)[0])
    # The list of other streams is the last part, after the five before it and the one for the editor.
    extra = 64 + sum(struct.unpack_from("<5i", info, 24)) + struct.unpack_from("<i", info, 52)[0]
    sections = stream(struct.unpack_from("<H", info, extra + 10)[0])
    starts = [struct.unpack_from("<I", sections, i + 12)[0] for i in range(0, len(sections) - 39, 40)]
    out, at = [], 0
    while at + 4 <= len(symbols):
        n, kind = struct.unpack_from("<HH", symbols, at)
        if kind == 0x110e:
            offset, section = struct.unpack_from("<IH", symbols, at + 8)
            if 0 < section <= len(starts): out.append((starts[section - 1] + offset, symbols[at + 14:at + n + 2].split(b"\0")[0].decode()))
        at += n + 2
    return sorted(out)

def from_list(path):
    lines = (l.split(maxsplit=2) for l in gzip.open(path, "rt"))
    return sorted((int(a, 16), name.strip()) for a, _, name in lines)

version, linux = sys.argv[1], "linux" in sys.argv[2:]
home = pathlib.Path.home() / "paperview-maps" / version
if not home.exists():
    home = pathlib.Path(__file__).resolve().parent.parent / "dist/symbols"
    print(f"There's no {pathlib.Path.home()}/paperview-maps/{version}, so these names are from your own last build. They're wrong for a released one.", file=sys.stderr)
known = from_list(home / f"Paperview-{version}-linux.gz") if linux else from_pdb(home / f"Paperview-{version}.pdb")
for number in re.findall(r"\+0x([0-9a-f]+)", sys.stdin.read()):
    a = int(number, 16)
    i = bisect.bisect_right(known, (a, "\x7f")) - 1
    print(f"+0x{number}", f"{known[i][1]} +{a - known[i][0]:#x}" if i >= 0 else "?")
