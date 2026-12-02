# Amazon Ergo one-shot results (OpenCode 2.4.3, 4x B300, SGLang, Dec 2026)

Medians over runs. Time = first prompt to finished. Pod $ = minutes x $41.96/hr. Bedrock $ = the same tokens at
$1 / $0.03 cached / $3 per 1M (list price on the model card; estimate). Energy = GPU board energy only,
above-idle subtracts 248 W per GPU. 'First answer' is the verdict on the first answer, before any follow-up.

## Set B (3 runs each)

| Task | Works first try | Median min (range) | Reasoning share | Peak context | Pod $ | Bedrock $ | GPU Wh (above idle) |
|---|---|---|---|---|---|---|---|
| B1 Chess vs computer | 3/3 | 16.0 (10.8-16.7) | 49% | 112k | $11.16 | $0.54 | 447 (184) |
| B2 Black hole ray tracer | 3/3 | 11.4 (10.5-21.8) | 68% | 100k | $7.99 | $0.39 | 337 (149) |
| B3 Support inbox triage | 3/3 | 3.6 (2.7-3.8) | 53% | 46k | $2.49 | $0.13 | 110 (51.1) |
| B4 Design doc to feature (slugify) | 3/3 | 3.7 (3.5-4.8) | 72% | 69k | $2.62 | $0.19 | 116 (53.5) |
| B5 Expense policy violations | 3/3 | 3.3 (2.2-4.8) | 68% | 154k | $2.32 | $0.26 | 108 (53.4) |
| B6 Flask architecture (1M ctx) | 3/3 | 10.0 (7.1-11.1) | 77% | 254k | $7.01 | $0.67 | 324 (158) |
| B7 Fix failing tests | 3/3 | 0.6 (0.5-0.7) | 59% | 15k | $0.43 | $0.03 | 18.9 (8.7) |

## Set A (1 run each, showcase)

| Task | Minutes | Reasoning share | Peak context | Pod $ | Bedrock $ | GPU Wh (above idle) | Harness outcome |
|---|---|---|---|---|---|---|---|
| A1 Marketing site | 4.0 | 32% | 36k | $2.78 | $0.13 | 123 (57.3) | succeeded |
| A2 GPU dashboard | 9.2 | 37% | 76k | $6.43 | $0.31 | 281 (129) | succeeded |
| A3 Arcade game | 12.3 | 44% | 76k | $8.61 | $0.31 | 335 (132) | succeeded |
| A4 SVG comic | 4.7 | 39% | 44k | $3.27 | $0.16 | 143 (65.9) | succeeded |
| A5 Blender previz | 7.0 | 56% | 74k | $4.87 | $0.26 | 204 (89.4) | succeeded |
| A6 Sprite stacking | 11.3 | 61% | 106k | $7.91 | $0.42 | 343 (156) | succeeded |
| A8 SwiftUI habit tracker | 9.4 | 59% | 64k | $6.54 | $0.24 | 247 (93.1) | succeeded |

## Totals

- Set B: 21 runs, 150 min of agent time, pod $104.50, Bedrock-equivalent $6.45, 4.4 kWh GPU energy (2.0 kWh above idle)
- Everything: 28 runs, 207 min, 1,257,336 generated tokens (59% reasoning)
