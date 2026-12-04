# A queue for the tests that open a browser, shared by every checkout and worktree of this machine: with
# SwiftShader one run takes gigabytes of memory, and several agents testing at once froze a 16 GB Mac.
#   TARPIN_JOBS  how many runs may go at the same time (default 2; 0: no queue)
#   ~/.cache/tarpin-tests/jobs  the same number for the whole machine, read again while waiting (the owner
#                allowed 4 on 4 December 2026, « si la charge le permet »); TARPIN_JOBS wins when set
#   TARPIN_LOAD  places beyond the first two are taken only while the 1-minute load average is under this
#                (default 16, about 1.6 a core of the M1 Pro)
# A place is a file lock in ~/.cache/tarpin-tests: the system frees it when the process ends, however it ends
# (crash, kill, timeout), so there is never a stale lock to delete. The queue is not first come, first served.
import os, pathlib, sys, time

def _jobs(folder):
    env = os.environ.get('TARPIN_JOBS')
    if env: return int(env)
    try: return int((folder / 'jobs').read_text().strip())
    except (OSError, ValueError): return 2

def take_slot():
    """waits for a free place and returns it: keep the object as long as the browser is open"""
    if os.environ.get('TARPIN_JOBS') == '0' or sys.platform == 'win32': return None
    import fcntl
    folder = pathlib.Path.home() / '.cache' / 'tarpin-tests'; folder.mkdir(parents=True, exist_ok=True)
    load_max = float(os.environ.get('TARPIN_LOAD') or 16)
    start = time.monotonic(); said = None
    while True:
        jobs = _jobs(folder)
        if jobs <= 0: return None
        for i in range(jobs):
            if i >= 2 and os.getloadavg()[0] >= load_max: break
            f = open(folder / f'slot{i}.lock', 'a')
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                f.close(); continue
            if said is not None: print(f'queue: starting after {time.monotonic() - start:.0f} s', flush=True)
            return f
        now = time.monotonic()
        if said is None or now - said >= 60:
            print(f'queue: {jobs} place(s) taken or held back by the load ({os.getloadavg()[0]:.0f}), waiting ({now - start:.0f} s)', flush=True); said = now
        time.sleep(2)
