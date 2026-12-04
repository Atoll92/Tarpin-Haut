# A queue for the tests that open a browser, shared by every checkout and worktree of this machine: with
# SwiftShader one run takes gigabytes of memory, and several agents testing at once froze a 16 GB Mac.
#   TARPIN_JOBS  how many runs may go at the same time (default 2; 0: no queue)
# A place is a file lock in ~/.cache/tarpin-tests: the system frees it when the process ends, however it ends
# (crash, kill, timeout), so there is never a stale lock to delete. The queue is not first come, first served.
import os, pathlib, sys, time

def take_slot():
    """waits for a free place and returns it: keep the object as long as the browser is open"""
    jobs = int(os.environ.get('TARPIN_JOBS') or 2)
    if jobs <= 0 or sys.platform == 'win32': return None
    import fcntl
    folder = pathlib.Path.home() / '.cache' / 'tarpin-tests'; folder.mkdir(parents=True, exist_ok=True)
    start = time.monotonic(); said = None
    while True:
        for i in range(jobs):
            f = open(folder / f'slot{i}.lock', 'a')
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                f.close(); continue
            if said is not None: print(f'queue: starting after {time.monotonic() - start:.0f} s', flush=True)
            return f
        now = time.monotonic()
        if said is None or now - said >= 60:
            print(f'queue: {jobs} test(s) already running, waiting ({now - start:.0f} s)', flush=True); said = now
        time.sleep(2)
