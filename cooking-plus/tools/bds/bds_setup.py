#!/usr/bin/env python3
"""Make a throw-away Bedrock Dedicated Server run folder.
usage: bds_setup.py <bds_base> <run_dir> <level_name> [--bp label=path ...] [--rp label=path ...]
Packs are listed in world_*_packs.json in the order given (first = highest priority)."""
import json, os, shutil, subprocess, sys
base, run, level = sys.argv[1:4]
bps, rps = [], []
args = sys.argv[4:]
i = 0
while i < len(args):
    kind, val = args[i], args[i + 1]
    label, path = val.split('=', 1)
    (bps if kind == '--bp' else rps).append((label, path))
    i += 2
if not os.path.exists(run):
    subprocess.check_call(['cp', '-al', base, run])          # hard links: the big files are shared, never edited in place
# server.properties: write a NEW file (do not edit the hard-linked one in place)
props = open(os.path.join(base, 'server.properties'), encoding='utf-8').read().splitlines()
want = {
    'level-name': level, 'online-mode': 'false', 'allow-list': 'false', 'enable-lan-visibility': 'false',
    'allow-cheats': 'true', 'content-log-file-enabled': 'true', 'content-log-console-output-enabled': 'true',
    'content-log-level': 'info', 'gamemode': 'creative', 'view-distance': '5', 'tick-distance': '4', 'max-threads': '4',
}
outl, seen = [], set()
for line in props:
    k = line.split('=', 1)[0].strip() if '=' in line and not line.lstrip().startswith('#') else None
    if k in want:
        outl.append('%s=%s' % (k, want[k])); seen.add(k)
    else:
        outl.append(line)
for k, v in want.items():
    if k not in seen:
        outl.append('%s=%s' % (k, v))
outl.append('level-type=FLAT')
p = os.path.join(run, 'server.properties')
if os.path.exists(p):
    os.unlink(p)
open(p, 'w', encoding='utf-8').write('\n'.join(outl) + '\n')

def strip_comments(s):
    return s
def install(kind_dir, world_json, packs):
    d = os.path.join(run, kind_dir)
    if os.path.isdir(d):
        shutil.rmtree(d)
    os.makedirs(d)
    entries = []
    for label, path in packs:
        dest = os.path.join(d, label)
        shutil.copytree(path, dest)
        m = json.load(open(os.path.join(dest, 'manifest.json'), encoding='utf-8-sig'))
        entries.append({'pack_id': m['header']['uuid'], 'version': m['header']['version']})
        print('  installed', kind_dir, label, m['header']['name'], m['header']['uuid'], m['header']['version'])
    wdir = os.path.join(run, 'worlds', level)
    os.makedirs(wdir, exist_ok=True)
    json.dump(entries, open(os.path.join(wdir, world_json), 'w'), indent=1)
install('development_behavior_packs', 'world_behavior_packs.json', bps)
install('development_resource_packs', 'world_resource_packs.json', rps)
print('run folder ready:', run)
