"""Build the final results tables from metrics, scores, energy and manual verdicts.

  python3 build_results.py        # reads runs/metrics_all.json, scores.json, energy_*.json,
                                  # manual_verdicts.json; writes runs/results.csv and runs/results.md

Regenerate metrics first:
  python3 ../ergo_metrics.py Ergo --title-prefix ergo-bench --since 2026-12-01 --price 41.96 --json runs/metrics_all.json
  python3 score.py --json runs/scores.json
"""
import csv, json, os, statistics as st

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, "runs")
rows = [r for r in json.load(open(f"{R}/metrics_all.json")) if r["task"].startswith("ergo-bench ") and
        r["task"].split()[1][0] in "AB" and len(r["task"].split()) == 3]
scores = {(s["task"], s["run"]): s for s in json.load(open(f"{R}/scores.json"))}
energy = {}
for name in ("energy_pre_restart.json", "energy_post_restart.json"):
    energy.update(json.load(open(f"{R}/{name}"))["runs"])
manual = json.load(open(f"{R}/manual_verdicts.json"))


def auto_pass(task, s):
    """Mechanical first-answer verdict; None when it needs a human."""
    if s is None:
        return None
    if task == "B3":
        return s.get("coverage") == "60/60" and s["category_acc"] == 1.0 and s["urgency_acc"] == 1.0 and s["p1_recall"] == "11/11"
    if task == "B4":
        return "passed" in s["acceptance"] and "failed" not in s["full_suite"] and s["legacy_untouched"] and not s["unrelated_changes"]
    if task == "B5":
        return s["found"] == "25/25" and s["right_rule"] == "25/25" and s["false_positives"] == 0
    if task == "B7":
        return s["suite_passes"] and s["tests_untouched"]
    if task == "B6":
        return s["invalid"] == 0  # references exist; content spot-checked separately
    return None


out = []
for r in rows:
    _, t, rn = r["task"].split()
    task, run = t, int(rn[1:])
    s = scores.get((task, run))
    e = energy.get(f"{task} r{run}", {})
    m = manual.get(f"{task} r{run}", {})
    verdict = m.get("verdict")
    if verdict is None:
        a = auto_pass(task, s)
        verdict = "pass" if a is True else "fail" if a is False else "needs review"
    out.append({"task": task, "run": run, "minutes": r["minutes"], "steps": r["steps"],
                "out_tok": r["out_tok"], "reas_tok": r["reas_tok"], "reas_pct": r["reas%"],
                "peak_ctx": r["peak_ctx"], "pod_usd": r["pod_$"], "bedrock_usd": r["api_$"],
                "gpu_Wh": e.get("gpu_Wh"), "gpu_Wh_above_idle": e.get("gpu_Wh_above_idle"),
                "first_answer": verdict, "harness_outcome": r["outcome"], "opencode": r["opencode"]})
order = {t: i for i, t in enumerate(["B1", "B2", "B3", "B4", "B5", "B6", "B7", "A1", "A2", "A3", "A4", "A5", "A6", "A8"])}
out.sort(key=lambda x: (order[x["task"]], x["run"]))
with open(f"{R}/results.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(out[0]))
    w.writeheader()
    w.writerows(out)

NAMES = {"B1": "Chess vs computer", "B2": "Black hole ray tracer", "B3": "Support inbox triage",
         "B4": "Design doc to feature (slugify)", "B5": "Expense policy violations", "B6": "Flask architecture (1M ctx)",
         "B7": "Fix failing tests", "A1": "Marketing site", "A2": "GPU dashboard", "A3": "Arcade game",
         "A4": "SVG comic", "A5": "Blender previz", "A6": "Sprite stacking", "A8": "SwiftUI habit tracker"}
med = lambda xs: st.median([x for x in xs if x is not None]) if any(x is not None for x in xs) else None
f1 = lambda v: "-" if v is None else (f"{v:.0f}" if v >= 100 else f"{v:.1f}")
usd = lambda v: "-" if v is None else f"${v:.2f}"
md = ["# Amazon Ergo one-shot results (OpenCode 2.4.3, 4x B300, SGLang, Dec 2026)", "",
      "Medians over runs. Time = first prompt to finished. Pod $ = minutes x $41.96/hr. Bedrock $ = the same tokens at",
      "$1 / $0.03 cached / $3 per 1M (list price on the model card; estimate). Energy = GPU board energy only,",
      "above-idle subtracts 248 W per GPU. 'First answer' is the verdict on the first answer, before any follow-up.", "",
      "## Set B (3 runs each)", "",
      "| Task | Works first try | Median min (range) | Reasoning share | Peak context | Pod $ | Bedrock $ | GPU Wh (above idle) |",
      "|---|---|---|---|---|---|---|---|"]
for t in ["B1", "B2", "B3", "B4", "B5", "B6", "B7"]:
    g = [x for x in out if x["task"] == t]
    ok = sum(1 for x in g if x["first_answer"] == "pass")
    pend = sum(1 for x in g if x["first_answer"] == "needs review")
    verdict = f"{ok}/{len(g)}" + (f" ({pend} to judge)" if pend else "")
    mins = [x["minutes"] for x in g]
    md.append(f"| {t} {NAMES[t]} | {verdict} | {f1(med(mins))} ({f1(min(mins))}-{f1(max(mins))}) | {med([x['reas_pct'] for x in g]):.0f}% | "
              f"{med([x['peak_ctx'] for x in g]) / 1000:.0f}k | {usd(med([x['pod_usd'] for x in g]))} | {usd(med([x['bedrock_usd'] for x in g]))} | "
              f"{f1(med([x['gpu_Wh'] for x in g]))} ({f1(med([x['gpu_Wh_above_idle'] for x in g]))}) |")
md += ["", "## Set A (1 run each, showcase)", "",
       "| Task | Minutes | Reasoning share | Peak context | Pod $ | Bedrock $ | GPU Wh (above idle) | Harness outcome |",
       "|---|---|---|---|---|---|---|---|"]
for t in ["A1", "A2", "A3", "A4", "A5", "A6", "A8"]:
    x = next(x for x in out if x["task"] == t)
    md.append(f"| {t} {NAMES[t]} | {f1(x['minutes'])} | {x['reas_pct']}% | {x['peak_ctx'] / 1000:.0f}k | {usd(x['pod_usd'])} | "
              f"{usd(x['bedrock_usd'])} | {f1(x['gpu_Wh'])} ({f1(x['gpu_Wh_above_idle'])}) | {x['harness_outcome']} |")
b = [x for x in out if x["task"].startswith("B")]
tot = lambda k, xs: sum(x[k] for x in xs if x[k] is not None)
md += ["", "## Totals", "",
       f"- Set B: {len(b)} runs, {tot('minutes', b):.0f} min of agent time, pod ${tot('pod_usd', b):.2f}, Bedrock-equivalent ${tot('bedrock_usd', b):.2f}, "
       f"{tot('gpu_Wh', b) / 1000:.1f} kWh GPU energy ({tot('gpu_Wh_above_idle', b) / 1000:.1f} kWh above idle)",
       f"- Everything: {len(out)} runs, {tot('minutes', out):.0f} min, {tot('out_tok', out) + tot('reas_tok', out):,} generated tokens "
       f"({sum(x['reas_tok'] for x in out) * 100 // (tot('out_tok', out) + tot('reas_tok', out))}% reasoning)", ""]
open(f"{R}/results.md", "w").write("\n".join(md))
print("\n".join(md))
