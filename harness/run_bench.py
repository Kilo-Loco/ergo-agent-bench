"""Unattended one-shot benchmark runner for OpenCode.

  python3 run_bench.py --pod POD_ID [--only B1,B3] [--runs 3] [--set B|A|all] [--dry-run]

Runs each task one at a time (single user), each in a fresh copy of its fixture under runs/,
through the OpenCode CLI bundled with the desktop app, and appends one JSON line per run to
runs/runs.jsonl (task, run, folder, title, start/end ms, exit code, timed_out). Session titles are
"ergo-bench <task> r<n>", so metrics can find them in opencode.db. Set B runs round-robin
(all tasks r1, then r2, then r3) so a slow period on the pod doesn't hit one task only.
"""
import argparse, json, os, shutil, signal, sqlite3, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "fixtures")
RUNS = os.path.join(HERE, "runs")
OC = "/Applications/OpenCode.app/Contents/Resources/opencode-cli"
MODEL = "runpod-ergo/Amazon-FMR/Ergo"
TIMEOUT_S = 45 * 60
STALL_GRACE_S = 60  # after the session goes idle, stop leftover processes (browsers, servers) the agent left running
SKIP = {"A7"}  # A7 needs image input; Ergo is text only (model card)
DB = os.path.expanduser("~/.local/share/opencode/opencode.db")


def session_idle_ms(title, after_ms):
    """Time the session's first prompt went idle, or None while it is still working."""
    try:
        db = sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=5)
        row = db.execute("select id from session_v2 where title=? and time_created>=? order by time_created desc limit 1",
                         (title, after_ms - 60000)).fetchone()
        if not row:
            return None
        hit = db.execute("select data from session_message where session_id=? and type='idle' order by seq limit 1",
                         (row[0],)).fetchone()
        return json.loads(hit[0])["time"]["created"] if hit else None
    except Exception:
        return None


def kill_tree(pid):
    kids = subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True).stdout.split()
    for k in kids:
        kill_tree(int(k))
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.kill(pid, sig)
        except ProcessLookupError:
            break
        time.sleep(1)

SET_B = {
    "B1": ("Build a complete chess game in the browser where I play white against a computer opponent. "
           "Enforce every rule: legal moves only, check, checkmate, stalemate, castling, en passant, promotion "
           "with a piece choice, and the fifty-move and threefold repetition draws. Include a move list in "
           "algebraic notation, undo, and three difficulty levels. Use plain HTML, CSS, and JS with no build step "
           "and no backend. Do not ask me questions. Only stop when you have played a full game against it, "
           "checked the special moves work, and it's open in my default browser.", None),
    "B2": ("Build an interactive real-time visualization of a Schwarzschild black hole that ray-traces light "
           "bending around it in the browser. Show gravitational lensing of a background star field, a thin "
           "accretion disk with Doppler beaming (brighter on the approaching side), and the photon ring. Add "
           "orbit-and-zoom camera controls and sliders for disk tilt and observer distance. Use WebGL in plain "
           "HTML and JS with no build step. Do not ask me questions. Only stop when it runs smoothly, the lensing "
           "visibly distorts the star field, and it's open in my default browser.", None),
    "B3": ("The folder `inbox/` has a weekend's worth of support email as .eml files, and `policy.md` is our "
           "support policy. Triage every email: write `triage.csv` with category, urgency (P1 to P4), whether "
           "it's a duplicate of another email, and the policy rule that applies. Then write `summary.md` with the "
           "P1 items first, and draft replies for the five most urgent emails in `replies/`. Do not ask me "
           "questions. Only stop when every email is triaged and you have checked the CSV against the files.", "B3"),
    "B4": ("Read `DESIGN.md` and implement the feature it describes in this repository. Follow the existing code "
           "style, add tests for the new behavior, and update the README. Run the full test suite. Do not ask me "
           "questions. Only stop when every test passes, including the existing ones.", "B4"),
    "B5": ("`expenses.csv` is last quarter's expense claims and `policy.md` is our expense policy. Find every "
           "claim that breaks the policy and write `violations.csv` with the row id, the rule broken, and a "
           "one-line reason. Also write `method.md` explaining how you checked each rule. Do not ask me "
           "questions. Only stop when you have checked every rule against every row.", "B5"),
    "B6": ("Without running anything, read this repository and write `ARCHITECTURE.md`: how a request flows from "
           "entry point to response, every place configuration is loaded, and the three riskiest pieces of code "
           "with file and line references. Do not ask me questions. Only stop when every file and line reference "
           "you give is correct.", "B6"),
    "B7": ("The test suite in this repository is failing. Find out why, fix the code (not the tests), and run "
           "the full suite. Do not ask me questions. Only stop when every test passes.", "B7"),
}


def set_a():
    prompts = json.load(open(os.path.join(FIX, "set_a_prompts.json")))
    return {k: (v["prompt"], "A7" if k == "A7" else None) for k, v in prompts.items()}


def healthy(pod, base_url=None):
    url = f"{base_url.rstrip('/')}/health" if base_url else f"https://{pod}-30000.proxy.runpod.net/health"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ergo-bench"}), timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def prepare(task, fixture, folder):
    if os.path.exists(folder):
        shutil.rmtree(folder)
    src = os.path.join(FIX, fixture, "task") if fixture and fixture != "A7" else None
    if src:
        shutil.copytree(src, folder, symlinks=True)
    else:
        os.makedirs(folder)
    attach = None
    if fixture == "A7":
        attach = os.path.join(folder, "reference.jpg")
        shutil.copy(os.path.join(FIX, "A7", "reference.jpg"), attach)
    if task == "B4":  # dev environment named in DESIGN.md; set up before the clock starts
        # venv refuses paths containing ':' (this project lives in "Amazon-FMR:Ergo"), so the venv
        # lives in a colon-free cache path and .venv in the run folder is a symlink to it.
        venv = os.path.expanduser(f"~/.cache/ergo-bench/venvs/{os.path.basename(folder)}")
        shutil.rmtree(venv, ignore_errors=True)
        os.makedirs(os.path.dirname(venv), exist_ok=True)
        subprocess.run(["/opt/homebrew/bin/python3.15", "-m", "venv", venv], check=True)
        os.symlink(venv, os.path.join(folder, ".venv"))
        subprocess.run([".venv/bin/pip", "-q", "install", "-e", ".", "pytest"], cwd=folder, check=True,
                       capture_output=True)
    return attach


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pod", required=True)
    ap.add_argument("--base-url", help="health check against this server URL (e.g. direct TCP) instead of the proxy")
    ap.add_argument("--set", default="all", choices=["A", "B", "all"])
    ap.add_argument("--only", default="")
    ap.add_argument("--runs", type=int, default=3, help="runs per Set B task (Set A always runs once)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    only = {x.strip() for x in a.only.split(",") if x.strip()}
    plan = []
    if a.set in ("B", "all"):
        for r in range(1, a.runs + 1):
            plan += [(t, r, p, f) for t, (p, f) in SET_B.items() if not only or t in only]
    if a.set in ("A", "all"):
        plan += [(t, 1, p, f) for t, (p, f) in set_a().items() if (not only or t in only) and t not in SKIP]
    os.makedirs(RUNS, exist_ok=True)
    done = set()
    log_path = os.path.join(RUNS, "runs.jsonl")
    if os.path.exists(log_path):
        for line in open(log_path):
            j = json.loads(line)
            if not j.get("skipped"):
                done.add((j["task"], j["run"]))
    print(f"{len(plan)} runs planned, {len([1 for t, r, _, _ in plan if (t, r) in done])} already done", flush=True)
    for task, run, prompt, fixture in plan:
        if (task, run) in done:
            continue
        folder = os.path.join(RUNS, f"{task}-r{run}")
        title = f"ergo-bench {task} r{run}"
        if a.dry_run:
            print("would run", title, "in", folder, flush=True)
            continue
        for _ in range(10):
            if healthy(a.pod, a.base_url):
                break
            print("pod not healthy, waiting 60 s", flush=True)
            time.sleep(60)
        else:
            sys.exit("pod unhealthy for 10 minutes; stopping")
        attach = prepare(task, fixture, folder)
        cmd = [OC, "run", "--standalone", "--auto", "--title", title, "-m", MODEL]
        if attach:
            cmd += ["-f", attach]
        cmd.append(prompt)
        print(time.strftime("%H:%M:%S"), "start", title, flush=True)
        start = int(time.time() * 1000)
        timed_out = stalled = False
        with open(os.path.join(RUNS, f"{task}-r{run}.log"), "w") as out:
            p = subprocess.Popen(cmd, cwd=folder, stdout=out, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
            code = None
            while True:
                try:
                    code = p.wait(timeout=15)
                    break
                except subprocess.TimeoutExpired:
                    pass
                now = time.time() * 1000
                idle = session_idle_ms(title, start)
                if idle and now - idle > STALL_GRACE_S * 1000:
                    stalled = True  # finished, but waiting on something the agent left running
                    kill_tree(p.pid)
                    code = p.wait()
                    break
                if now - start > TIMEOUT_S * 1000:
                    timed_out = True
                    kill_tree(p.pid)
                    code = p.wait()
                    break
        end = int(time.time() * 1000)
        rec = {"task": task, "run": run, "title": title, "folder": folder, "start_ms": start, "end_ms": end,
               "exit": code, "timed_out": timed_out, "stopped_after_idle": stalled}
        with open(log_path, "a") as f:
            f.write(json.dumps(rec) + "\n")
        print(time.strftime("%H:%M:%S"), "end", title, f"{(end - start) / 60000:.1f} min", "exit", code,
              "TIMEOUT" if timed_out else "", flush=True)


if __name__ == "__main__":
    main()
