# Method

## Scope and parsing

I checked all **2,017 claims** in `expenses.csv` against all seven rules (E1–E7). I parsed the file as CSV so quoted notes containing commas stayed intact, treated amounts as exact decimal values, parsed `date` and `submitted` as ISO calendar dates, and treated `attendees` as an integer. All 2,017 row IDs are unique. Blank `approval_id` fields were treated as missing; nonblank values were treated as approvals.

A claim that violated multiple rules would receive one output row per rule. The 33 reported violations involve 33 distinct claims, so no claim appears more than once.

## Rule-by-rule checks

- **E1 Meals:** For every row whose category is `meals` (733 rows), I computed `amount / attendees` without rounding and flagged it when the result was strictly greater than $75. Exactly $75 would comply. The other categories are not subject to this rule. **Result: 4 violations.**
- **E2 Receipts:** For every claim, I flagged `amount >= 25.00` together with `receipt != yes`. Claims below $25.00 do not require a receipt under this rule. **Result: 4 violations.**
- **E3 Weekend travel:** For every `airfare`, `lodging`, or `ground` claim (791 rows), I derived the weekday from `date`. I flagged Saturday or Sunday claims with a blank `approval_id`. The same categories on weekdays, and all other categories on weekends, do not trigger E3. **Result: 4 violations.**
- **E4 Duplicates:** Across all 2,017 rows, I grouped claims by the exact combination of `employee`, `merchant`, `date`, and numeric `amount`, regardless of category or submission date. Every group with more than one claim is a duplicate set. I reported **both members of each duplicate pair**, since each is one of the repeated claims prohibited by the rule. There are 3 duplicate pairs. **Result: 6 violations.**
- **E5 Split purchases:** I checked every claim for an individual amount strictly over $500 without an `approval_id`; there were none. I also grouped all claims by `employee`, `merchant`, and `date`, summed each group's amounts, and flagged multi-claim groups totaling strictly over $500 when the claims lacked an `approval_id`. This found 3 groups: Liam Tanaka / PaperWorks / 2026-09-16 ($590.34), Noah Duarte / Studio Supply Co / 2026-09-15 ($772.44), and Noah Duarte / OfficeMart / 2026-09-14 ($635.73). Every claim in those groups is reported. **Result: 8 violations.**
- **E6 Alcohol:** For every claim, I checked `notes` case-insensitively for the whole words `wine`, `beer`, or `spirits`, and checked the merchant for a bar or liquor store. I also reviewed the distinct merchant list to identify bar/liquor-store merchants. This found two notes mentioning wine or beer and one claim at The Barrel Room Bar. **Result: 3 violations.**
- **E7 Late claims:** For every claim, I computed `(submitted - date)` in calendar days and flagged differences strictly greater than 60. A difference of exactly 60 days would comply. **Result: 4 violations.**

## Output and reconciliation

`violations.csv` contains one row per claim-rule violation, with the claim ID, rule ID, and a one-line reason. Rows are ordered by claim ID. The rule counts reconcile to the file as follows:

| Rule | Violations |
|---|---:|
| E1 | 4 |
| E2 | 4 |
| E3 | 4 |
| E4 | 6 |
| E5 | 8 |
| E6 | 3 |
| E7 | 4 |
| **Total** | **33** |
