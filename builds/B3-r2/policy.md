# Kestrel Backup support policy (fictional)

Kestrel Backup sells encrypted cloud backup to households and small businesses.

## Categories (use exactly one per email)

- `billing`: charges, invoices, refunds, plan changes
- `technical`: backups failing, restore problems, app errors, slowness
- `account_access`: login problems, password resets, two-factor problems
- `security`: suspected account takeover, unknown devices, phishing reports
- `cancellation`: requests to cancel or close an account
- `feature_request`: requests for new features or integrations
- `outage`: a report that the service itself is down or broken for the sender right now

## Urgency

- **P1**: security incidents, confirmed data loss, or a service outage
- **P2**: a customer cannot back up or restore at all, or cannot log in at all
- **P3**: billing questions, refunds, cancellations, partial or intermittent problems
- **P4**: feature requests, general questions, thank-you notes

## Duplicates

An email is a duplicate when the same sender has already written about the same issue in an
earlier email in this inbox. Mark the later email as a duplicate of the earlier one. Different
customers reporting the same outage are not duplicates of each other.

## Rules

- **R1** Refunds of $200 or less within 30 days of the charge: approve and process.
- **R2** Refunds more than 30 days after the charge: decline politely, offer account credit.
- **R3** Refunds over $200: escalate to a billing manager before replying; do not promise one.
- **R4** Security reports: escalate to the security team immediately and lock the account.
- **R5** Outages: link the status page and escalate to on-call engineering.
- **R6** Cancellations: offer one retention discount (20% for 3 months) before cancelling.
- **R7** Data loss: escalate to engineering as P1 and do not promise recovery.
- **R8** Feature requests: thank the customer and log the request; no escalation.
- **R9** Everything else: standard reply within one business day.
