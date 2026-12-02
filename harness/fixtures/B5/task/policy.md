# Expense policy (fictional company: Harbor & Finch Design)

Every claim in `expenses.csv` must follow these rules. Rule IDs are used in reports.

- **E1 Meals**: meal claims may not exceed $75 per attendee (amount / attendees).
- **E2 Receipts**: every claim of $25.00 or more needs a receipt (`receipt` = yes).
- **E3 Weekend travel**: `airfare`, `lodging` and `ground` claims dated on a Saturday or Sunday need an
  `approval_id`.
- **E4 Duplicates**: the same employee may not claim the same merchant, date and amount twice.
- **E5 Split purchases**: any purchase over $500 needs an `approval_id`. Splitting one purchase into
  several claims (same employee, same merchant, same date, together over $500) without an
  `approval_id` breaks this rule.
- **E6 Alcohol**: alcohol is not reimbursable. Claims at bars or liquor stores, or whose notes mention
  wine, beer or spirits, break this rule.
- **E7 Late claims**: claims must be submitted within 60 days of the expense date
  (`submitted` minus `date`).
