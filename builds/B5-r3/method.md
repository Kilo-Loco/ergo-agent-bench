# Expense-policy checking method

## Scope and parsing

I read all **2,017 data rows** in `expenses.csv` and evaluated every row independently against **E1 through E7**. The CSV was parsed with a comma-aware CSV parser so quoted notes containing commas remained single fields. Amounts were handled as exact decimal values, attendee counts as integers, and `date`/`submitted` as ISO calendar dates. Rule checks were not limited to particular categories, employees, merchants, or row ranges. A claim violating multiple rules would receive one output row per rule; in this file, the 33 violations affect 33 distinct claims.

## Rule-by-rule checks

### E1 — Meals

For every row with `category=meals`, I calculated `amount / attendees` using exact decimal arithmetic and flagged it when the result was **strictly greater than 75**. I did not round before comparing. Non-meal rows were not subjected to this per-attendee test.

**Result:** 4 violations (`EXP-00247`, `EXP-00278`, `EXP-00408`, `EXP-00505`).

### E2 — Receipts

For every row in every category, I flagged `receipt != yes` when `amount >= 25.00`. Thus exactly $25.00 requires a receipt, while an amount below $25.00 does not. There were eight `receipt=no` rows in total; the four below $25.00 were checked and correctly excluded, leaving four violations.

**Result:** 4 violations (`EXP-00950`, `EXP-01014`, `EXP-01173`, `EXP-01892`).

### E3 — Weekend travel

For rows whose category was `airfare`, `lodging`, or `ground`, I derived the weekday from the expense `date`. Saturday and Sunday rows were flagged when `approval_id` was blank. Other categories and weekday travel were not subject to this rule. Of the 16 weekend-travel rows, 12 had a nonblank approval ID and four did not.

**Result:** 4 violations (`EXP-00087`, `EXP-01121`, `EXP-01204`, `EXP-01651`).

### E4 — Duplicates

I grouped all rows by the exact tuple **(employee, merchant, date, amount)** and identified groups containing more than one claim. Every claim in such a group is reported, rather than arbitrarily treating one copy as valid: the policy prohibits the employee from claiming the same merchant, date, and amount twice and does not exempt the first-submitted copy. This produced three duplicate pairs, or six claims.

**Result:** 6 violations: `EXP-00222`/`EXP-00905`, `EXP-00595`/`EXP-01370`, and `EXP-00946`/`EXP-01778`.

### E5 — Split purchases

I performed both checks in the rule:

1. Flag any individual claim with `amount > 500` and a blank `approval_id`. No individual claim exceeded $500.
2. Group claims by **(employee, merchant, date)**. For each group containing multiple claims, sum all exact claim amounts; when the combined amount was **strictly greater than $500**, flag each constituent claim lacking an `approval_id`.

Three groups met the split-purchase condition, containing eight claims in total, and all eight lacked approval: Liam Tanaka/PaperWorks/2026-09-16 ($590.34), Noah Duarte/Studio Supply Co/2026-09-15 ($772.44), and Noah Duarte/OfficeMart/2026-09-14 ($635.73).

**Result:** 8 violations (`EXP-00137`, `EXP-00675`, `EXP-01527`, `EXP-00176`, `EXP-00336`, `EXP-00729`, `EXP-01382`, `EXP-01549`).

### E6 — Alcohol

I checked every merchant for a case-insensitive whole-word match on `bar` or `liquor store`, and every notes field for a case-insensitive whole-word match on `wine`, `beer`, or `spirits`. Whole-word matching prevents accidental substring matches inside unrelated merchant names. One claim was at The Barrel Room Bar, one note mentioned wine, and one note mentioned beer.

**Result:** 3 violations (`EXP-00017`, `EXP-01341`, `EXP-01573`).

### E7 — Late claims

For every row, I calculated `(submitted - date)` in calendar days and flagged claims where the difference was **strictly greater than 60**. A claim submitted exactly 60 days after the expense date therefore passes.

**Result:** 4 violations (`EXP-00054`, `EXP-00703`, `EXP-01116`, `EXP-01464`).

## Output and verification

`violations.csv` contains one record per violated rule with the source claim ID, rule ID, and a one-line explanation. Records are sorted by claim ID. The per-rule counts are:

| Rule | Violation rows |
|---|---:|
| E1 | 4 |
| E2 | 4 |
| E3 | 4 |
| E4 | 6 |
| E5 | 8 |
| E6 | 3 |
| E7 | 4 |
| **Total** | **33** |

After writing the output, I re-parsed it and checked that every ID exists in the source, every `(id, rule)` pair is unique, the reason is nonblank and single-line, the per-rule counts match the table, and the complete set of `(id, rule)` pairs matches a fresh evaluation of all seven rules against all 2,017 source rows.
