# Amazon Ergo agent benchmark

The prompts, scoring scripts, results and built outputs behind our post
[How to Run Amazon Ergo on Runpod](https://www.runpod.io/blog) (link to be added when it's live).

We ran Amazon Ergo (MXFP4, SGLang) on four NVIDIA B300 GPUs on Runpod and gave it 14 agent tasks through
OpenCode 2.4.3, one agent at a time. Seven tasks ran three times each (Set B) and seven showcase builds ran once (Set A).
Every run was judged on its first answer, before any follow-up. There were no follow-up prompts.

## Results

See [`results/results.md`](results/results.md) for the full tables and [`results/results.csv`](results/results.csv) for the raw rows.

| Task | First answer | Median minutes (range) | Reasoning share | Median peak context | Pod cost | GPU Wh |
|---|---|---|---|---|---|---|
| B1 Chess vs. a computer | 3 of 3 | 16.0 (10.8 to 16.7) | 49% | 112k | $11.16 | 447 |
| B2 Black hole ray tracer | 3 of 3 | 11.4 (10.5 to 21.8) | 68% | 100k | $7.99 | 337 |
| B6 Flask codebase explained | 3 of 3 | 10.0 (7.1 to 11.1) | 77% | 254k | $7.01 | 324 |
| B4 Design doc to feature | 3 of 3 | 3.7 (3.5 to 4.8) | 72% | 69k | $2.62 | 116 |
| B3 Support inbox triage | 3 of 3 | 3.6 (2.7 to 3.8) | 53% | 46k | $2.49 | 110 |
| B5 Expense policy violations | 3 of 3 | 3.3 (2.2 to 4.8) | 68% | 154k | $2.32 | 108 |
| B7 Fix failing tests | 3 of 3 | 0.6 (0.5 to 0.7) | 59% | 15k | $0.43 | 19 |

Pod cost is an estimate from uptime (minutes at $41.96 an hour). Energy is GPU board power only.

## Layout

- `harness/run_bench.py`: the prompts for every task (`SET_B` and `set_a()`) and the runner.
- `harness/score.py`: scripted scoring for the tasks that have an answer key (B3 triage, B4 feature, B5 expense policy, B6 file references, B7 failing tests).
- `harness/make_fixtures.py` and `harness/fixtures/`: the generated inputs (support inbox, expense policy, design doc and so on).
- `harness/ergo_metrics.py`: reads OpenCode's local database and computes minutes, tokens, reasoning share and peak context per run.
- `harness/build_results.py`: builds `results/` from the metrics, scores, energy files and manual verdicts.
- `results/manual_verdicts.json`: the by-eye verdicts for the chess, black hole and showcase builds, with notes.
- `builds/<task>-r<n>/`: what Ergo built in each run. Open `index.html` for the web builds.
- `screenshots/`: stills of the showcase builds.

## Methods

- **Harness:** OpenCode 2.4.3 on a laptop, with the Pod serving only the model (SGLang `lmsysorg/sglang:ergo`, MXFP4 weights, 4x B300, $41.96 an hour). Each task was one prompt, with no follow-ups. A1 and A2 went through the Runpod HTTP proxy. After the arcade game (A3) looped on proxy connection resets, the A3 rerun and later runs used a direct TCP port.
- **Speed:** output tokens per second after the first token, streamed, counting reasoning tokens. The median of 15 requests (5 prompts, 3 runs each), run from inside the Pod on December 1. Each request was capped at 1,500 tokens. The p10 to p90 range was 125.2 to 125.5, and time to the first streamed token (a reasoning token) was 0.023 seconds. Cost per 1M output tokens is the hourly price divided by tokens per hour, for a Pod busy all hour with one request at a time.
- **Time per task:** first prompt to a finished result, from OpenCode's local database (`harness/ergo_metrics.py`). Reasoning share is reasoning tokens over all generated tokens. Peak context is the largest input size OpenCode recorded for any single step in a run.
- **Scoring:** `harness/score.py` checks B3 (60 of 60 emails), B4 (acceptance tests, full suite, legacy code untouched), B5 (25 planted violations, no false positives), B6 (every cited file exists and every cited line number falls inside the file; the content is judged by hand) and B7 (three bugs fixed, tests untouched). A person judged B1, B2 and the Set A builds by eye on the first answer. Verdicts and notes are in `results/manual_verdicts.json`.
- **Pod cost:** minutes at $41.96 an hour. It's an estimate from task minutes, because the billing rows were empty, and it excludes boot, idle time, failed attempts and test pods.
- **Energy:** `nvidia-smi` board power, one sample per second per GPU. The above-idle figure subtracts 248 W per GPU, the idle median measured before a restart. It covers GPU board power only.
- **Context cache:** the 4.75 million tokens is the server's allocation for the global-attention layers with a bf16 cache. Our longest needle test, a fact hidden in the prompt, used 839,630 tokens and was found in 43.5 seconds.

## What's not here

- The Flask and python-slugify checkouts used by B4 and B6 are included inside `builds/` as Ergo left them. Their licenses are in those folders.
- Raw OpenCode transcripts and run logs, and the screen recordings.
- The model weights. Get them from [Amazon-FMR/Ergo](https://huggingface.co/Amazon-FMR/Ergo).

## Caveats

- One agent at a time on one Pod. We can't say what several agents on one Pod cost per task.
- Chess and black hole were judged by eye. The Flask task is scored only on whether every file it cites exists and every cited line number falls inside the file.
- One chess run (B1 r1) ended on a harness error after Ergo's own tests passed: OpenCode sent the text-only model a screenshot. The fix is in the post.
- The first arcade-game attempt (A3) looped on proxy connection resets and is not counted. The A3 result is the rerun over a direct TCP port.

## License

Apache-2.0 for the scripts and harness (see `LICENSE`). Third-party code under `builds/`, such as the Flask and python-slugify checkouts, keeps its own license, and the files Ergo generated are provided as is.
