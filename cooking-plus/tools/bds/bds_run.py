#!/usr/bin/env python3
"""Start the server offline (own network namespace), wait for the tester's DONE line (or a timeout), then type `stop`.
usage: bds_run.py <run_dir> <log_file> [timeout_seconds] [extra console commands separated by ';']
With BDS_STRICT=1 in the environment the exit status is 3 unless the tester said DONE and the server then
stopped the normal way (it did not end by itself, was not ended by force, exit code 0)."""
import os, subprocess, sys, threading, time
run, log = sys.argv[1], sys.argv[2]
timeout = float(sys.argv[3]) if len(sys.argv) > 3 else 150
extra = [c for c in (sys.argv[4].split(';') if len(sys.argv) > 4 else []) if c.strip()]
env = {k: v for k, v in os.environ.items() if 'proxy' not in k.lower()}
env['LD_LIBRARY_PATH'] = '.'
p = subprocess.Popen(['unshare', '-n', './bedrock_server'], cwd=run, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     stderr=subprocess.STDOUT, env=env, text=True, bufsize=1, errors='replace')
done = threading.Event(); started = threading.Event()
lines = []
def reader():
    with open(log, 'w', encoding='utf-8') as f:
        for line in p.stdout:
            f.write(line); f.flush(); lines.append(line)
            if '[TESTER] DONE' in line: done.set()
            if 'Server started' in line: started.set()
t = threading.Thread(target=reader, daemon=True); t.start()
t0 = time.time()
while time.time() - t0 < timeout and p.poll() is None and not done.is_set():
    time.sleep(0.25)
early = p.poll()
print('tester done:', done.is_set(), ' server started:', started.is_set(), ' after %.1fs' % (time.time() - t0), ' exited early:', early)
if p.poll() is None:
    for c in extra:
        p.stdin.write(c + '\n'); p.stdin.flush(); time.sleep(1.5)
    time.sleep(2)
    try:
        p.stdin.write('stop\n'); p.stdin.flush()
    except Exception as e:
        print('could not send stop:', e)
    try:
        p.wait(60)
    except subprocess.TimeoutExpired:
        print('server did not stop in 60s, terminating the process I started'); p.terminate()
        try: p.wait(15)
        except subprocess.TimeoutExpired: p.kill()
t.join(5)
print('exit code:', p.returncode, ' log lines:', len(lines))
if os.environ.get('BDS_STRICT') == '1' and not (done.is_set() and early is None and p.returncode == 0):
    print('NOT a normal run: the tester must say DONE and the server must then stop by "stop" with exit code 0')
    sys.exit(3)
