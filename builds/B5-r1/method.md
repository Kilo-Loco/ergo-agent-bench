# Method

## Scope and parsing

- Checked all **2,017 data rows** in `expenses.csv` (EXP-00001 through EXP-02017) against all seven rules.
- Parsed `amount` as an exact decimal, `attendees` as an integer, and `date` / `submitted` as ISO calendar dates. Every row parsed cleanly; no missing or malformed values were skipped.
- Category coverage: 733 meals, 419 ground, 302 supplies, 216 lodging, 191 software, 156 airfare.
- Applied each rule independently to every row, then wrote the 30 offending claims to `violations.csv` sorted by claim id. No claim was flagged under more than one rule.

## Rule-by-rule checks

### E1 — Meals (4 violations)
- **Test:** `category = meals` and `amount / attendees > 75`, using exact decimal arithmetic (no rounding). "May not exceed $75" means exactly $75.00 per attendee would be allowed.
- **Flagged:** EXP-00247 ($119.11 / 1), EXP-00278 ($94.49 / 1), EXP-00408 ($187.41 / 2 = $93.705), EXP-00505 ($93.56 / 1).

### E2 — Receipts (4 violations)
- **Test:** `amount >= 25.00` and `receipt` is not `yes`. The threshold is inclusive, so exactly $25.00 requires a receipt.
- There are 8 claims with `receipt = no`; the 4 below $25.00 (EXP-00455, EXP-00634, EXP-01182, EXP-01791) are compliant and were not flagged.
- **Flagged:** EXP-00950 ($55.81), EXP-01014 ($162.64), EXP-01173 ($31.48), EXP-01892 ($26.52).

### E3 — Weekend travel (4 violations)
- **Test:** `category` is `airfare`, `lodging` or `ground`, the expense `date` falls on a Saturday or Sunday (Python weekday: Saturday = 5, Sunday = 6), and `approval_id` is blank.
- Only 16 travel claims are dated on a weekend. Twelve have an `approval_id` (all lodging) and are compliant; the other four have none.
- **Flagged:** EXP-00087 (ground, Sun 2026-07-19), EXP-01121 (airfare, Sat 2026-09-05), EXP-01204 (ground, Sat 2026-07-18), EXP-01651 (ground, Sun 2026-09-06).

### E4 — Duplicates (3 violations)
- **Test:** grouped all rows by `(employee, merchant, date, amount)` using the numeric amount. Three groups contain two identical claims.
- The **later-submitted** claim in each pair is reported as the duplicate, because it is the second submission of the same expense; the earlier claim is the original. The pairs are:

  | Duplicate (flagged) | Original | Employee / merchant / date / amount | Submitted (duplicate vs original) |
  |---|---|---|---|
  | EXP-00222 | EXP-00905 | Lucas Ramos / MetroCab / 2026-09-09 / $41.64 | 2026-09-27 vs 2026-09-24 |
  | EXP-00595 | EXP-01370 | Leah Duarte / PaperWorks / 2026-07-03 / $179.72 | 2026-07-13 vs 2026-07-10 |
  | EXP-00946 | EXP-01778 | Lucas Adeyemi / Harborview Hotel / 2026-07-15 / $188.09 | 2026-08-16 vs 2026-08-13 |

### E5 — Split purchases (8 violations)
- **Single-purchase test:** `amount > 500` with blank `approval_id`. No claim in the file exceeds $500, so this test produced no violations.
- **Split test:** grouped by `(employee, merchant, date)`; flagged groups with more than one claim, a combined total **over** $500, and no `approval_id`. Every claim in such a group is part of the unapproved split and is listed.
- Three groups matched (8 claims total):

  | Employee / merchant / date | Claims | Total |
  |---|---|---|
  | Liam Tanaka / PaperWorks / 2026-09-16 | EXP-00137, EXP-00675, EXP-01527 | $590.34 |
  | Noah Duarte / Studio Supply Co / 2026-09-15 | EXP-00176, EXP-00336, EXP-00729 | $772.44 |
  | Noah Duarte / OfficeMart / 2026-09-14 | EXP-01382, EXP-01549 | $635.73 |

### E6 — Alcohol (3 violations)
- **Test:** merchant name indicates a bar or liquor store (case-insensitive whole-word match for bar/pub/tavern/liquor/wine/spirits/brewery/cocktail), **or** `notes` mentions `wine`, `beer` or `spirits` (case-insensitive whole-word match).
- Only one merchant is a bar: **The Barrel Room Bar** (EXP-01341). Only two rows have non-empty notes, and both mention alcohol: EXP-00017 ("two bottles of wine") and EXP-01573 ("beer and cocktails").
- **Flagged:** EXP-00017, EXP-01341, EXP-01573.

### E7 — Late claims (4 violations)
- **Test:** `(submitted - date)` in calendar days is **greater than 60**. "Within 60 days" includes day 60, so exactly 60 days is allowed.
- **Flagged:** EXP-00054 (83 days), EXP-00703 (75 days), EXP-01116 (108 days), EXP-01464 (134 days).

## Output

`violations.csv` has columns `id` (the claim id), `rule` (the policy rule id), and `reason` (a one-line explanation). Summary of flagged claims:

| Rule | Count |
|---|---:|
| E1 Meals | 4 |
| E2 Receipts | 4 |
| E3 Weekend travel | 4 |
| E4 Duplicates | 3 |
| E5 Split purchases | 8 |
| E6 Alcohol | 3 |
| E7 Late claims | 4 |
| **Total** | **30** |
