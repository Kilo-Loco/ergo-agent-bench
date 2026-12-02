"""Per-task metrics from OpenCode's local database, for one-shot model runs.

  python3 ergo_metrics.py MODEL_SUBSTRING [--title-prefix "ergo-bench"] [--power power.csv]
                          [--price 41.96] [--idle-watts 240] [--since 2026-12-01] [--json out.json]

Reads ~/.local/share/opencode/opencode.db read-only. One row per session whose model id contains
MODEL_SUBSTRING (case-insensitive), measured on the FIRST prompt only (one-shot):

  minutes    first prompt -> first idle event (time per finished task)
  steps      assistant turns (model calls) in that window
  out_tok    visible output tokens (OpenCode records reasoning separately)
  reas_tok   reasoning tokens, and reas% = reasoning / (output + reasoning): share spent thinking
  peak_ctx   largest input (context) of any step: what the task needed to fit
  len_hits   steps that ended on the output-token limit
  model_min  minutes the model spent generating (each step's start -> end of streaming, summed);
             the rest of the wall time is tool execution and harness overhead
  followups  later prompts in the same session
  pod_$      minutes x pod $/hr (pod time, single user)
  api_$      the same tokens at Amazon Bedrock list prices ($1 input, $0.03 cached input, $3 output
             per 1M tokens, from the model card). Each step's input is treated as cached up to the
             previous step's input size (an agent resends its growing context), the rest as new.
  gpu_Wh     GPU board energy over the window, if --power is given (nvidia-smi log from the pod;
             GPUs only, not the whole server); gpu_Wh_above_idle subtracts --idle-watts per GPU.

--power expects the CSV written in the pod by:
  nvidia-smi --query-gpu=timestamp,index,power.draw --format=csv,noheader,nounits -l 1
"""
import argparse, csv, datetime as dt, json, os, sqlite3, sys

BEDROCK_IN, BEDROCK_CACHED, BEDROCK_OUT = 1.00, 0.03, 3.00  # $ per 1M tokens

ap = argparse.ArgumentParser()
ap.add_argument("model")
ap.add_argument("--title-prefix", default="")
ap.add_argument("--power")
ap.add_argument("--price", type=float, default=None, help="pod $/hr")
ap.add_argument("--idle-watts", type=float, default=240.0, help="idle draw per GPU, for above-idle energy")
ap.add_argument("--since", help="only sessions created on/after this date (YYYY-MM-DD, UTC)")
ap.add_argument("--json", help="also write the rows as JSON here")
ap.add_argument("--db", default=os.path.expanduser("~/.local/share/opencode/opencode.db"))
a = ap.parse_args()

db = sqlite3.connect(f"file:{a.db}?mode=ro", uri=True)
since_ms = int(dt.datetime.strptime(a.since, "%Y-%m-%d").replace(tzinfo=dt.timezone.utc).timestamp() * 1000) if a.since else 0

power = []  # (epoch_ms, watts) per GPU sample
if a.power:
    for row in csv.reader(open(a.power)):
        if len(row) < 3:
            continue
        try:
            t = dt.datetime.strptime(row[0].strip(), "%Y/%m/%d %H:%M:%S.%f").replace(tzinfo=dt.timezone.utc)
            power.append((t.timestamp() * 1000, float(row[2])))
        except ValueError:
            continue


def gpu_wh(t0, t1):
    # Each sample is one GPU for about 1 s, so watts x 1 s summed over all GPUs, in Wh.
    if not power:
        return None, None
    samples = [w for t, w in power if t0 <= t <= t1]
    total = sum(samples) / 3600
    above = sum(max(w - a.idle_watts, 0) for w in samples) / 3600
    return round(total, 1), round(above, 1)


rows = []
for sid, title, model, created, version in db.execute(
        "select id, title, model, time_created, version from session_v2 order by time_created"):
    if a.model.lower() not in str(model).lower() or created < since_ms:
        continue
    if a.title_prefix and not (title or "").startswith(a.title_prefix):
        continue
    msgs = [(t, s, json.loads(d)) for t, s, d in db.execute(
        "select type, seq, data from session_message where session_id=? order by seq", (sid,))]
    users = [(s, d) for t, s, d in msgs if t == "user"]
    if not users:
        continue
    s0, first = users[0]
    t0 = first["time"]["created"]
    idle = next(((s, d) for t, s, d in msgs if t == "idle" and s > s0), None)
    if not idle:
        continue
    s1, idle_d = idle
    t1 = idle_d["time"]["created"]
    steps = [d for t, s, d in msgs if t == "assistant" and s0 < s < s1]
    if not steps:
        continue
    tok = [d.get("tokens") or {} for d in steps]
    out = sum(x.get("output", 0) for x in tok)  # OpenCode counts reasoning separately from output
    reas = sum(x.get("reasoning", 0) for x in tok)
    gen_ms = sum((d["time"].get("streamed") or d["time"]["created"]) - d["time"]["created"] for d in steps)
    new_in = cached_in = prev = 0
    for x in tok:
        inp = x.get("input", 0)
        c = min(prev, inp)
        cached_in += c
        new_in += inp - c
        prev = inp
    api = (new_in * BEDROCK_IN + cached_in * BEDROCK_CACHED + (out + reas) * BEDROCK_OUT) / 1e6
    minutes = (t1 - t0) / 60000
    wh, wh_above = gpu_wh(t0, t1)
    rows.append({
        "task": (title or sid)[:34],
        "minutes": round(minutes, 1),
        "steps": len(steps),
        "out_tok": out,
        "reas_tok": reas,
        "reas%": round(100 * reas / (out + reas)) if out + reas else 0,
        "peak_ctx": max((x.get("input", 0) for x in tok), default=0),
        "len_hits": sum(1 for d in steps if d.get("finish") == "length"),
        "model_min": round(gen_ms / 60000, 1),
        "followups": len(users) - 1,
        "outcome": idle_d.get("outcome"),
        "pod_$": round(minutes / 60 * a.price, 2) if a.price else None,
        "api_$": round(api, 2),
        "gpu_Wh": wh,
        "gpu_Wh_above_idle": wh_above,
        "opencode": version,
        "session": sid,
        "start_ms": t0,
        "end_ms": t1,
    })

if not rows:
    sys.exit(f"no finished sessions for model matching {a.model!r}")
if a.json:
    json.dump(rows, open(a.json, "w"), indent=1)
hide = {"session", "start_ms", "end_ms"}
cols = [c for c in rows[0] if c not in hide and any(r[c] is not None for r in rows)]
print(" | ".join(cols))
print(" | ".join("---" for _ in cols))
for r in rows:
    print(" | ".join(str(r[c]) for c in cols))
