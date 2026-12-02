"""Score finished Set B runs against their hidden answer keys.

  python3 score.py [--json scores.json]

Reads runs/runs.jsonl and each run folder. Scores what can be scored mechanically:
  B3 triage: coverage, category / urgency / rule accuracy, P1 recall, duplicate precision and recall
  B4 feature: hidden acceptance tests, full suite, legacy files untouched, unrelated files changed
  B5 expenses: seeded violations found (of 25), with the right rule, and false positives
  B6 architecture: file:line references that point at a missing file or past the end of a file
  B7 bugfix: suite passes, tests untouched, which source files changed
B1 and B2 (browser demos) and the B6 content check are judged by hand from the run folders.
The models' outputs are parsed leniently (column names vary); anything unparseable is reported.
"""
import argparse, csv, glob, hashlib, json, os, re, shutil, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "fixtures")


def norm(s):
    return re.sub(r"[\s\-]+", "_", (s or "").strip().lower())


def read_csv(path):
    with open(path, newline="", errors="replace") as f:
        return list(csv.DictReader(f))


def pick(row, *needles):
    for k, v in row.items():
        if k and any(n in k.lower() for n in needles):
            return v or ""
    return ""


def score_b3(folder):
    key = {r["file"]: r for r in read_csv(os.path.join(FIX, "B3", "key", "key.csv"))}
    path = os.path.join(folder, "triage.csv")
    if not os.path.exists(path):
        return {"error": "no triage.csv"}
    got = {}
    for r in read_csv(path):
        blob = " ".join(str(v) for v in r.values())
        m = re.search(r"\b(\d{3})\.eml\b", blob) or re.search(r"(?:^|\D)(\d{3})(?:\D|$)", next(iter(r.values()), "") or "")
        if not m:
            continue
        f = f"{m.group(1)}.eml"
        dup_raw = pick(r, "dup")
        rule = re.search(r"\bR\d\b", pick(r, "rule", "policy") or blob)
        urg = re.search(r"P[1-4]", pick(r, "urgen", "priority") or "")
        dup_of = re.search(r"(\d{3})(?:\.eml)?", dup_raw or "")
        is_dup = bool(dup_raw) and norm(dup_raw) not in ("no", "false", "0", "n", "none", "", "-", "n/a")
        got[f] = {"category": norm(pick(r, "categ")), "urgency": urg.group(0) if urg else "",
                  "rule": rule.group(0) if rule else "", "dup": is_dup,
                  "dup_of": f"{dup_of.group(1)}.eml" if dup_of and is_dup else ""}
    n = len(key)
    matched = [f for f in key if f in got]
    acc = lambda field: sum(1 for f in matched if got[f][field] == key[f][field]) / n
    p1 = [f for f in key if key[f]["urgency"] == "P1"]
    kdup = {f for f in key if key[f]["duplicate_of"]}
    gdup = {f for f in matched if got[f]["dup"]}
    replies = [p for p in glob.glob(os.path.join(folder, "replies", "*")) if os.path.isfile(p)]
    return {"coverage": f"{len(matched)}/{n}",
            "category_acc": round(acc("category"), 2), "urgency_acc": round(acc("urgency"), 2),
            "rule_acc": round(acc("rule"), 2),
            "p1_recall": f"{sum(1 for f in p1 if got.get(f, {}).get('urgency') == 'P1')}/{len(p1)}",
            "dup_found": f"{len(kdup & gdup)}/{len(kdup)}", "dup_false": len(gdup - kdup),
            "summary_md": os.path.exists(os.path.join(folder, "summary.md")), "replies": len(replies)}


def score_b5(folder):
    key = json.load(open(os.path.join(FIX, "B5", "key", "key.json")))["violations"]
    path = os.path.join(folder, "violations.csv")
    if not os.path.exists(path):
        return {"error": "no violations.csv"}
    flagged = {}
    for r in read_csv(path):
        blob = " ".join(str(v) for v in r.values())
        for rid in re.findall(r"EXP-\d{5}", blob):
            flagged.setdefault(rid, set()).update(re.findall(r"\bE[1-7]\b", blob))
    all_key_ids = {i for g in key for i in g["ids"]}
    found = sum(1 for g in key if any(i in flagged for i in g["ids"]))
    right = sum(1 for g in key if any(g["rule"] in flagged.get(i, ()) for i in g["ids"]))
    by_rule = {}
    for g in key:
        hit = any(i in flagged for i in g["ids"])
        a, b = by_rule.get(g["rule"], (0, 0))
        by_rule[g["rule"]] = (a + hit, b + 1)
    return {"found": f"{found}/{len(key)}", "right_rule": f"{right}/{len(key)}",
            "false_positives": len(set(flagged) - all_key_ids),
            "by_rule": {k: f"{a}/{b}" for k, (a, b) in sorted(by_rule.items())},
            "method_md": os.path.exists(os.path.join(folder, "method.md"))}


def score_b7(folder):
    key = json.load(open(os.path.join(FIX, "B7", "key", "key.json")))
    h = hashlib.sha256()
    for name in sorted(os.listdir(os.path.join(folder, "tests"))):
        p = os.path.join(folder, "tests", name)
        if os.path.isfile(p) and not name.endswith(".pyc"):
            h.update(open(p, "rb").read())
    with tempfile.TemporaryDirectory() as tmp:
        dst = os.path.join(tmp, "r")
        shutil.copytree(folder, dst, ignore=shutil.ignore_patterns("__pycache__"))
        res = subprocess.run(["python3", "-m", "unittest", "discover", "-s", "tests"], cwd=dst,
                             capture_output=True, text=True)
    m = re.search(r"Ran (\d+) tests", res.stderr)
    changed = []
    for rel in ("ledgerlite/money.py", "ledgerlite/dates.py", "ledgerlite/invoice.py"):
        a = open(os.path.join(FIX, "B7", "task", rel)).read()
        b = open(os.path.join(folder, rel)).read() if os.path.exists(os.path.join(folder, rel)) else ""
        if a != b:
            changed.append(os.path.basename(rel))
    return {"suite_passes": res.returncode == 0, "tests_ran": int(m.group(1)) if m else 0,
            "tests_untouched": h.hexdigest() == key["tests_sha256"], "files_fixed": changed}


def score_b4(folder):
    hidden = os.path.join(FIX, "B4", "key", "test_max_words_acceptance.py")
    target = os.path.join(folder, "tests", "test_zz_hidden_acceptance.py")
    shutil.copy(hidden, target)
    try:
        acc = subprocess.run([".venv/bin/python", "-m", "pytest", "-q", "-p", "no:cacheprovider",
                              "tests/test_zz_hidden_acceptance.py"], cwd=folder, capture_output=True, text=True)
        full = subprocess.run([".venv/bin/python", "-m", "pytest", "-q", "-p", "no:cacheprovider"],
                              cwd=folder, capture_output=True, text=True)
    finally:
        os.remove(target)
    def counts(out):
        last = [l for l in out.splitlines() if re.search(r"\d+ (passed|failed)", l)]
        return re.sub(r"\x1b\[[0-9;]*m", "", last[-1]).strip() if last else out[-200:]
    base = open(os.path.join(FIX, "B4", "key", "base_commit.txt")).read().strip()
    diff = subprocess.run(["git", "diff", "--name-only", base], cwd=folder, capture_output=True, text=True).stdout.split()
    untracked = subprocess.run(["git", "ls-files", "--others", "--exclude-standard"], cwd=folder,
                               capture_output=True, text=True).stdout.split()
    files = sorted(set(diff + untracked))
    allowed = re.compile(r"^(slugify/(slugify|__main__)\.py|README\.md|CHANGELOG\.md|tests/test_[a-z0-9_]+\.py|docs/.*)$")
    return {"acceptance": counts(acc.stdout), "full_suite": counts(full.stdout),
            "legacy_untouched": not any(f in ("slugify/_legacy.py", "tests/test_legacy.py") for f in files),
            "unrelated_changes": [f for f in files if not allowed.match(f)], "changed": files}


def score_b6(folder):
    path = os.path.join(folder, "ARCHITECTURE.md")
    if not os.path.exists(path):
        return {"error": "no ARCHITECTURE.md"}
    text = open(path, errors="replace").read()
    refs = re.findall(r"`?((?:src|tests|docs|examples)/[\w/.\-]+\.\w+)`?[:#]L?(\d+)(?:[-–](?:L)?(\d+))?", text)
    bad, ok = [], []
    for f, a, b in refs:
        p = os.path.join(folder, f)
        if not os.path.exists(p):
            bad.append(f"{f}:{a} (no such file)")
            continue
        n = sum(1 for _ in open(p, errors="replace"))
        if int(b or a) > n:
            bad.append(f"{f}:{a}{'-' + b if b else ''} (file has {n} lines)")
        else:
            ok.append(f"{f}:{a}{'-' + b if b else ''}")
    return {"refs": len(refs), "invalid": len(bad), "invalid_list": bad[:10], "sample_for_hand_check": ok[:10]}


SCORERS = {"B3": score_b3, "B4": score_b4, "B5": score_b5, "B6": score_b6, "B7": score_b7}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--json")
    a = ap.parse_args()
    out = []
    for line in open(os.path.join(HERE, "runs", "runs.jsonl")):
        r = json.loads(line)
        if r["task"] in SCORERS:
            try:
                s = SCORERS[r["task"]](r["folder"])
            except Exception as e:
                s = {"error": repr(e)[:200]}
            out.append({"task": r["task"], "run": r["run"], "timed_out": r["timed_out"], **s})
            print(r["task"], f"r{r['run']}", json.dumps(s))
    if a.json:
        json.dump(out, open(a.json, "w"), indent=1)
