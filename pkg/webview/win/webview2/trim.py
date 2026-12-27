"""Cuts Microsoft's WebView2 SDK down to what webview_win.c uses. Run it again to update:

    python3 trim.py <unpacked Microsoft.Web.WebView2 package> <llvm bin folder>
"""
import pathlib, re, struct, subprocess, sys, tempfile


def without_debug(obj):
    """Empties the debug sections of a COFF object, which are most of it."""
    count, = struct.unpack_from('<H', obj, 2)
    symbols_at, symbols = struct.unpack_from('<II', obj, 8)
    head, body = bytearray(obj[:20 + 40 * count]), bytearray()
    for i in range(count):
        at = 20 + 40 * i
        size, raw, relocs = struct.unpack_from('<III', head, at + 16)
        n, = struct.unpack_from('<H', head, at + 32)
        flags, = struct.unpack_from('<I', head, at + 36)
        if obj[at:at + 7] == b'.debug$':
            struct.pack_into('<IIIIHH', head, at + 16, 0, 0, 0, 0, 0, 0)
            continue
        if raw:
            struct.pack_into('<I', head, at + 20, len(head) + len(body))
            body += obj[raw:raw + size]
        if n:
            if n == 0xffff and flags & 0x01000000: n, = struct.unpack_from('<I', obj, relocs)
            struct.pack_into('<I', head, at + 24, len(head) + len(body))
            body += obj[relocs:relocs + 10 * n]
    struct.pack_into('<I', head, 8, len(head) + len(body))
    return bytes(head + body + obj[symbols_at:])


sdk, llvm = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
here = pathlib.Path(__file__).resolve().parent
text = (sdk / 'build/native/include/WebView2.h').read_text('utf-8-sig')
code = (here.parent / 'webview_win.c').read_text()

ids = {m[1]: m[0] for m in re.finditer(r'EXTERN_C __declspec\(selectany\) const IID IID_(\w+) = .*?;', text)}
words = {w.removeprefix('IID_') for w in re.findall(r'\w+', code)}
# webview_win.c makes some names from parts: ON(NavigationStarting, ..), SET(IsScriptEnabled, ..).
start = {}
for m in re.finditer(r'#define (ON|SET)\(.*\b(ICoreWebView2\w+_)##|\b(ON|SET)\((\w+), ', code):
    if m[1]: start[m[1]] = m[2]
    else: words.add(start[m[3]] + m[4])
wanted = {n for n in ids if n in words or n + 'Vtbl' in words or any(re.match(n + r'_[A-Za-z]', w) for w in words)
          or re.sub('^ICoreWebView2|EventHandler$', '', n) in words and n.endswith('EventHandler')
          or n == 'ICoreWebView2FocusChangedEventHandler'}

blocks = {}
for m in re.finditer(r'#ifndef __(\w+)_INTERFACE_DEFINED__\n(.*?)#endif \t/\* __\1_INTERFACE_DEFINED__ \*/', text, re.S):
    if m[1] in wanted:
        c = m[2].split('#else \t/* C style interface */')[1]
        c = re.sub(r'DECLSPEC_XFGVIRT\([^)]*\)', '', c)
        c = re.sub(r'/\*.*?\*/', '', c, flags=re.S)
        macros = [x[0] for x in re.finditer(r'#define (\w+)\(.*?\)\t\\\n.*?\n', c) if x[1] in words]
        if not macros and m[1] + 'Vtbl' not in words: continue
        c = c.split('#ifdef COBJMACROS')[0]
        blocks[m[1]] = '\n'.join(line.rstrip() for line in (c + ''.join(macros)).splitlines() if line.strip())

body = '\n\n'.join(ids[n] + ('\n' + blocks[n] if n in blocks else '') for n in ids if n in wanted)
enums = [m[0] for m in re.finditer(r'typedef \s*(?:/\*.*?\*/\s*)*(?:enum|struct) (COREWEBVIEW2_\w+)\s*\{.*?\}\s*\1;', text, re.S)
         if words.union(re.findall(r'\w+', body)) & set(re.findall(r'COREWEBVIEW2_\w+', m[0]))]
exports = [m[0] for m in re.finditer(r'(?:STDAPI|EXTERN_C HRESULT)\s+(?:\w+\s+)*?(\w+)\(.*?;', text, re.S) if m[1] in words]
names = sorted(set(re.findall(r'\bICoreWebView2\w*?(?=\b)', '\n'.join([body, code, *exports]))) & (set(ids) | {n for n in re.findall(r'typedef interface (\w+)', text)}))
notice = (sdk / 'LICENSE.txt').read_text('utf-8-sig').strip()
out = ['/* Cut from WebView2.h of the Microsoft.Web.WebView2 package by trim.py.\n\n' + notice + '\n*/',
       '#pragma once', '#include <windows.h>', '#include <objidl.h>', '#include <oaidl.h>', '#include <EventToken.h>', '',
       *[f'typedef interface {n} {n};' for n in names], '', *enums, '', body, '', *exports, '']
result = '\n'.join(out).replace('\r', '')
(here / 'WebView2.h').write_text('\n'.join(line.rstrip() for line in result.splitlines()) + '\n')
(here / 'LICENSE.txt').write_text(notice.replace('\r', '') + '\n')

with tempfile.TemporaryDirectory() as t:
    lib = (sdk / 'build/native/x64/WebView2LoaderStatic.lib').resolve()
    subprocess.run([llvm / 'llvm-ar', 'x', lib], cwd=t, check=True)
    objs = sorted(pathlib.Path(t).rglob('*.obj'))
    for o in objs:
        o.write_bytes(without_debug(o.read_bytes()))
    dest = here / 'WebView2LoaderStatic.lib'
    dest.unlink(missing_ok=True)
    subprocess.run([llvm / 'llvm-ar', '--format=coff', 'rcs', dest, *objs], check=True)
