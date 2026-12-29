#!/usr/bin/env python3
"""Tiny little-endian NBT reader/writer for a Bedrock level.dat (8-byte header + uncompressed NBT).
usage: leveldat.py show <level.dat> [key ...]
       leveldat.py enable-beta-apis <level.dat>      (sets experiments.gametest = 1, the "Beta APIs" toggle)"""
import struct, sys

class R:
    def __init__(s, b): s.b = b; s.i = 0
    def take(s, n): v = s.b[s.i:s.i + n]; s.i += n; return v
    def u(s, fmt): n = struct.calcsize(fmt); return struct.unpack('<' + fmt, s.take(n))[0]
    def string(s): n = s.u('H'); return s.take(n).decode('utf-8')

def read_payload(r, t):
    if t == 1: return ('b', r.u('b'))
    if t == 2: return ('h', r.u('h'))
    if t == 3: return ('i', r.u('i'))
    if t == 4: return ('q', r.u('q'))
    if t == 5: return ('f', r.take(4))            # keep raw bytes so floats round-trip exactly
    if t == 6: return ('d', r.take(8))
    if t == 7: n = r.u('i'); return ('B', r.take(n))
    if t == 8: return ('s', r.string())
    if t == 9:
        et = r.u('B'); n = r.u('i')
        return ('l', (et, [read_payload(r, et) for _ in range(n)]))
    if t == 10:
        items = []
        while True:
            tt = r.u('B')
            if tt == 0: break
            name = r.string()
            items.append([name, tt, read_payload(r, tt)])
        return ('c', items)
    if t == 11: n = r.u('i'); return ('I', r.take(4 * n))
    if t == 12: n = r.u('i'); return ('L', r.take(8 * n))
    raise ValueError('bad tag %d' % t)

def write_payload(out, t, v):
    k, x = v
    if t == 1: out += struct.pack('<b', x)
    elif t == 2: out += struct.pack('<h', x)
    elif t == 3: out += struct.pack('<i', x)
    elif t == 4: out += struct.pack('<q', x)
    elif t in (5, 6): out += x
    elif t == 7: out += struct.pack('<i', len(x)) + x
    elif t == 8: b = x.encode('utf-8'); out += struct.pack('<H', len(b)) + b
    elif t == 9:
        et, items = x
        out += struct.pack('<Bi', et, len(items))
        for it in items: write_payload(out, et, it)
    elif t == 10:
        for name, tt, pv in x:
            nb = name.encode('utf-8')
            out += struct.pack('<B', tt) + struct.pack('<H', len(nb)) + nb
            write_payload(out, tt, pv)
        out += b'\x00'
    elif t == 11: out += struct.pack('<i', len(x) // 4) + x
    elif t == 12: out += struct.pack('<i', len(x) // 8) + x

def load(path):
    raw = open(path, 'rb').read()
    ver, length = struct.unpack('<ii', raw[:8])
    r = R(raw[8:8 + length])
    t = r.u('B'); name = r.string()
    assert t == 10
    root = read_payload(r, 10)
    return ver, name, root, raw

def dump(path, ver, name, root):
    body = bytearray()
    nb = name.encode('utf-8')
    body += struct.pack('<B', 10) + struct.pack('<H', len(nb)) + nb
    write_payload(body, 10, root)
    open(path, 'wb').write(struct.pack('<ii', ver, len(body)) + bytes(body))

def simple(v):
    k, x = v
    if k == 'c': return {n: simple(pv) for n, _, pv in x}
    if k == 'l': return [simple(i) for i in x[1]]
    if k in ('f',): return struct.unpack('<f', x)[0]
    if k in ('d',): return struct.unpack('<d', x)[0]
    if k in ('B', 'I', 'L'): return '<%d bytes>' % len(x)
    return x

if __name__ == '__main__':
    cmd, path = sys.argv[1], sys.argv[2]
    ver, name, root, raw = load(path)
    if cmd == 'show':
        d = simple(root)
        keys = sys.argv[3:] or sorted(d)
        for k in keys: print(k, '=', d.get(k))
    elif cmd == 'enable-beta-apis':
        # round-trip check first: re-encoding the untouched tree must give the same bytes
        chk = bytearray(); nb = name.encode('utf-8'); chk += struct.pack('<B', 10) + struct.pack('<H', len(nb)) + nb; write_payload(chk, 10, root)
        assert bytes(chk) == raw[8:8 + struct.unpack('<ii', raw[:8])[1]], 'round trip mismatch'
        items = root[1]
        exp = None
        for it in items:
            if it[0] == 'experiments': exp = it
        if exp is None:
            exp = ['experiments', 10, ('c', [])]; items.append(exp)
        cur = {n: i for i, (n, _, _) in enumerate(exp[2][1])}
        for key in ('gametest', 'experiments_ever_used', 'saved_with_toggled_experiments'):
            if key in cur: exp[2][1][cur[key]] = [key, 1, ('b', 1)]
            else: exp[2][1].append([key, 1, ('b', 1)])
        dump(path, ver, name, root)
        print('experiments now:', simple(exp[2]))
