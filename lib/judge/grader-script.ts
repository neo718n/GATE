// The grader that runs INSIDE the Vercel Sandbox, as root (sudo). It is kept
// as a TS string so it ships with the server bundle and can be written into
// the sandbox with writeFiles(). Python 3 only, standard library only.
//
// Isolation model inside the (already single-use, network-locked) microVM:
// - test data lives in /judge/tests, owned by root, mode 0700;
// - the contestant's code is compiled AND run as the unprivileged user
//   "judge", so it can neither read the answers (not even with
//   #include "/judge/tests/01.ans" at compile time) nor signal the grader;
// - every run gets rlimits (CPU, address space, stack = memory, output file
//   size, process count, no core dumps), its own session (killed as a
//   group afterwards) and a wall-clock limit;
// - CPU time comes from os.wait4() rusage, which is correct even when the
//   process was SIGKILLed (the POC's /usr/bin/time could not report that).
//
// Subcommands (all print one JSON object on the last stdout line):
//   setup <inbox> <lang>          create user + dirs, lock the inbox, copy the source
//   fetch <url-file> <sha256>     download + verify + unpack the test tarball
//   compile <lang>                compile /judge/work/<source> as "judge"
//   calibrate                     CPU benchmark (min of N runs), as "judge"
//   run <plan.json>               run tests per subtask, check, report
//   check <kind> <exp> <act>      checker only (used by the parity test)
//
// Avoid backticks and dollar-brace sequences below: this is a JS template.

export const GRADER_PATH = "/judge/grader.py";

export const GRADER_PY = String.raw`#!/usr/bin/env python3
import hashlib, json, os, re, shutil, signal, subprocess, sys, tarfile, time, urllib.request

ROOT = "/judge"
TESTS = ROOT + "/tests"
WORK = ROOT + "/work"
RUN = ROOT + "/run"  # root-only: program output and logs (written through inherited fds)
USER = "judge"
PY = sys.executable or "python3"
GXX = shutil.which("g++") or "g++"
CHILD_PATH = os.environ.get("PATH") or "/usr/local/bin:/usr/bin:/bin"
OUT_LIMIT = 64 * 1024 * 1024
LOG_LIMIT = 8000
CANON = re.compile(rb"^-?(0|[1-9][0-9]*)$")
I64_MIN = -(2 ** 63)
I64_MAX = 2 ** 63 - 1


def emit(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


# ---------------------------------------------------------------- checkers
def tokens(data):
    return data.split()


def wcmp(exp, act):
    e, a = tokens(exp), tokens(act)
    for i in range(min(len(e), len(a))):
        if e[i] != a[i]:
            return False
    return len(e) == len(a)


def parse_i64(tok):
    if not CANON.match(tok) or tok == b"-0":
        return None
    v = int(tok)
    if v < I64_MIN or v > I64_MAX:
        return None
    return v


def ncmp(exp, act):
    e, a = tokens(exp), tokens(act)
    for i in range(min(len(e), len(a))):
        v = parse_i64(a[i])
        if v is None or int(e[i]) != v:
            return False
    return len(e) == len(a)


def check(kind, exp, act):
    return ncmp(exp, act) if kind == "ncmp" else wcmp(exp, act)


# ---------------------------------------------------------------- process
def judge_ids():
    import pwd
    p = pwd.getpwnam(USER)
    return p.pw_uid, p.pw_gid


def open_private(path):
    """Open for writing as root without following symlinks (paths live in root-only RUN)."""
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_NOFOLLOW", 0), 0o600)
    return os.fdopen(fd, "wb")


def run_limited(cmd, stdin_path, stdout_path, cpu_ms, wall_ms, mem_mb, stderr_path=None, nproc=64, slack_mb=64):
    """Run cmd as the judge user. Returns dict(cpu_ms, rss_kb, wall_ms, exit, sig, wall_killed).

    The address-space limit is the memory limit plus slack_mb for code and
    shared libraries; a peak RSS above the memory limit itself is reported as MLE.
    """
    import resource
    uid, gid = judge_ids()
    mem = (int(mem_mb) + int(slack_mb)) * 1024 * 1024
    cpu_s = int(cpu_ms // 1000) + 1

    def pre():
        os.setsid()
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_s, cpu_s + 1))
        resource.setrlimit(resource.RLIMIT_AS, (mem, mem))
        resource.setrlimit(resource.RLIMIT_STACK, (mem, mem))
        resource.setrlimit(resource.RLIMIT_FSIZE, (OUT_LIMIT, OUT_LIMIT))
        resource.setrlimit(resource.RLIMIT_NPROC, (nproc, nproc))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        os.setgroups([])
        os.setgid(gid)
        os.setuid(uid)

    fin = open(stdin_path, "rb") if stdin_path else subprocess.DEVNULL
    fout = open_private(stdout_path) if stdout_path else subprocess.DEVNULL
    ferr = open_private(stderr_path) if stderr_path else subprocess.DEVNULL
    env = {"PATH": CHILD_PATH, "HOME": WORK, "LANG": "C.UTF-8", "PYTHONDONTWRITEBYTECODE": "1"}
    t0 = time.monotonic()
    proc = subprocess.Popen(cmd, stdin=fin, stdout=fout, stderr=ferr, cwd=WORK, env=env,
                            preexec_fn=pre, close_fds=True)
    wall_killed = False
    status, ru = 0, None
    while True:
        pid, status, ru = os.wait4(proc.pid, os.WNOHANG)
        if pid == proc.pid:
            break
        if (time.monotonic() - t0) * 1000 > wall_ms:
            wall_killed = True
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except OSError:
                pass
            pid, status, ru = os.wait4(proc.pid, 0)
            break
        time.sleep(0.002)
    wall = (time.monotonic() - t0) * 1000
    proc.returncode = 0  # reaped by wait4; keep Popen quiet
    try:
        os.killpg(proc.pid, signal.SIGKILL)  # stray children
    except OSError:
        pass
    # Children that left the session (setsid) are still the judge user's.
    try:
        subprocess.run(["pkill", "-KILL", "-u", USER], capture_output=True, timeout=5)
    except (OSError, subprocess.SubprocessError):
        pass
    for f in (fin, fout, ferr):
        if hasattr(f, "close"):
            f.close()
    sig = os.WTERMSIG(status) if os.WIFSIGNALED(status) else 0
    code = os.WEXITSTATUS(status) if os.WIFEXITED(status) else -1
    return {
        "cpu_ms": int(round((ru.ru_utime + ru.ru_stime) * 1000)),
        "rss_kb": int(ru.ru_maxrss),
        "wall_ms": int(wall),
        "exit": code,
        "sig": sig,
        "wall_killed": wall_killed,
    }


def classify(r, tl_ms, mem_mb):
    if r["wall_killed"] or r["cpu_ms"] > tl_ms or r["sig"] == signal.SIGXCPU:
        return "TLE"
    if r["sig"] == signal.SIGKILL:
        return "MLE"  # killed without hitting the CPU or wall limit: the kernel OOM killer
    if r["rss_kb"] > int(mem_mb) * 1024:
        return "MLE"
    if r["sig"] == signal.SIGXFSZ:
        return "OLE"
    if r["sig"] != 0 or r["exit"] != 0:
        return "RE"
    return None


# ---------------------------------------------------------------- commands
def cmd_fetch(url_file, sha):
    with open(url_file) as f:
        url = f.read().strip()
    os.remove(url_file)
    dest = ROOT + "/tests.tgz"
    h = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=120) as resp, open(dest, "wb") as out:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            h.update(chunk)
            out.write(chunk)
    if h.hexdigest() != sha:
        emit({"ok": False, "error": "sha256 mismatch"})
        return
    with tarfile.open(dest, "r:gz") as tf:
        for m in tf.getmembers():
            if not m.isfile() or "/" in m.name or m.name.startswith("."):
                emit({"ok": False, "error": "unexpected tar member"})
                return
        if hasattr(tarfile, "data_filter"):
            tf.extractall(TESTS, filter="data")
        else:
            tf.extractall(TESTS)
    os.remove(dest)
    for name in os.listdir(TESTS):
        p = os.path.join(TESTS, name)
        os.chown(p, 0, 0)
        os.chmod(p, 0o600)
    emit({"ok": True, "files": len(os.listdir(TESTS))})


PYCHECK = """
import sys, traceback
try:
    compile(open(sys.argv[1], "rb").read(), "sol.py", "exec")
except SyntaxError as e:
    sys.stderr.write("".join(traceback.format_exception_only(type(e), e)))
    sys.exit(1)
"""


def cmd_setup(inbox, lang):
    if subprocess.run(["id", "-u", USER], capture_output=True).returncode != 0:
        subprocess.run(["useradd", "-M", "-s", "/usr/sbin/nologin", USER], check=True)
    uid, gid = judge_ids()
    os.chmod(inbox, 0o700)
    for d, mode, owner, group in ((ROOT, 0o711, 0, 0), (TESTS, 0o700, 0, 0), (RUN, 0o700, 0, 0), (WORK, 0o755, uid, gid)):
        os.makedirs(d, exist_ok=True)
        os.chown(d, owner, group)
        os.chmod(d, mode)
    src = "sol.cpp" if lang == "cpp" else "sol.py"
    shutil.copyfile(os.path.join(inbox, src), os.path.join(WORK, src))
    os.chown(os.path.join(WORK, src), uid, gid)
    os.chmod(os.path.join(WORK, src), 0o644)
    try:
        gxx = subprocess.run([GXX, "-dumpfullversion"], capture_output=True, text=True, timeout=10).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        gxx = ""
    emit({"ok": True, "toolchain": "g++ " + (gxx or "?") + ", Python " + sys.version.split()[0]})


def cmd_compile(lang):
    log = RUN + "/compile.log"
    if lang == "cpp":
        cmd = [GXX, "-O2", "-std=gnu++20", "-pipe", "-o", WORK + "/sol", WORK + "/sol.cpp"]
    else:
        cmd = [PY, "-c", PYCHECK, WORK + "/sol.py"]
    r = run_limited(cmd, None, None, 30000, 60000, 4096, stderr_path=log, nproc=256, slack_mb=0)
    try:
        with open(log, "rb") as f:
            text = f.read(LOG_LIMIT + 1).decode("utf-8", "replace")
    except OSError:
        text = ""
    if len(text) > LOG_LIMIT:
        text = text[:LOG_LIMIT] + "\n[... truncated]"
    text = text.replace(WORK + "/", "")
    ok = r["exit"] == 0 and r["sig"] == 0 and not r["wall_killed"]
    emit({"ok": ok, "log": text, "ms": r["wall_ms"]})


BENCH = r"""
#include <cstdio>
int main() {
  unsigned long long x = 88172645463325252ULL, s = 0;
  for (long i = 0; i < 100000000L; i++) { x ^= x << 13; x ^= x >> 7; x ^= x << 17; s += x & 1023; }
  std::printf("%llu\n", s);
  return 0;
}
"""


def cmd_calibrate():
    src, binp = WORK + "/bench.cpp", WORK + "/bench"
    with open(src, "w") as f:
        f.write(BENCH)
    os.chmod(src, 0o644)
    c = run_limited([GXX, "-O2", "-o", binp, src], None, None, 30000, 60000, 4096, nproc=256, slack_mb=0)
    if c["exit"] != 0:
        emit({"ok": False, "benchMs": None})
        return
    best = None
    for _ in range(2):
        r = run_limited([binp], None, None, 10000, 20000, 256)
        if r["exit"] == 0 and r["sig"] == 0:
            best = r["cpu_ms"] if best is None else min(best, r["cpu_ms"])
    emit({"ok": best is not None, "benchMs": best})


def cmd_run(plan_file):
    with open(plan_file) as f:
        plan = json.load(f)
    tl, mem, kind = plan["timeLimitMs"], plan["memoryLimitMb"], plan["checker"]
    wall = tl * 3 + 1000
    deadline = time.monotonic() + plan.get("budgetSec", 240)
    cmd = [WORK + "/sol"] if plan["language"] == "cpp" else [PY, "-B", WORK + "/sol.py"]
    out = RUN + "/out.txt"
    # From here on the contestant's program cannot change anything in WORK
    # (no state carried between tests, no swapping of its own binary).
    for name in os.listdir(WORK):
        os.lchown(os.path.join(WORK, name), 0, 0)
    os.chown(WORK, 0, 0)
    os.chmod(WORK, 0o755)
    results = {}
    truncated = False
    for st in plan["subtasks"]:
        for name in st:
            if name in results:
                if results[name]["verdict"] != "OK":
                    break
                continue
            if time.monotonic() > deadline:
                truncated = True
                break
            r = run_limited(cmd, TESTS + "/" + name + ".in", out, tl, wall, mem)
            verdict = classify(r, tl, mem)
            if verdict is None:
                with open(TESTS + "/" + name + ".ans", "rb") as fa, open(out, "rb") as fo:
                    verdict = "OK" if check(kind, fa.read(), fo.read()) else "WA"
            results[name] = {"verdict": verdict, "timeMs": r["cpu_ms"], "memoryKb": r["rss_kb"]}
            if verdict != "OK":
                break
        if truncated:
            break
    try:
        os.remove(out)
    except OSError:
        pass
    emit({"ok": True, "truncated": truncated, "tests": results})


def cmd_check(kind, exp_path, act_path):
    with open(exp_path, "rb") as fe, open(act_path, "rb") as fa:
        emit({"ok": check(kind, fe.read(), fa.read())})


def main():
    a = sys.argv[1:]
    if not a:
        emit({"ok": False, "error": "no command"})
        return 2
    c = a[0]
    if c == "setup":
        cmd_setup(a[1], a[2])
    elif c == "fetch":
        cmd_fetch(a[1], a[2])
    elif c == "compile":
        cmd_compile(a[1])
    elif c == "calibrate":
        cmd_calibrate()
    elif c == "run":
        cmd_run(a[1])
    elif c == "check":
        cmd_check(a[1], a[2], a[3])
    else:
        emit({"ok": False, "error": "unknown command"})
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
`;
