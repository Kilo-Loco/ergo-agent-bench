# Weekend support triage summary

60 emails triaged (Sat 28 Nov – Mon 30 Nov 2026). 11 P1, 13 P2, 23 P3, 13 P4. 3 duplicates.

## P1 — act now

### Security incidents (R4: escalate to security team immediately, lock account)
- **017.eml — Hana Nakamura** (`hana.nakamura@example.com`): unknown "Windows PC" on the account ran a restore last night. Possible account takeover; lock and review.
- **020.eml — Elena Novak** (`elena.novak@example.com`): new device in another country signed in and recovery email was changed. Active takeover; lock and review. Customer's whole photo library is in the account.
- **031.eml — Sam Castillo** (`sam.castillo@example.com`): password changed without requesting it, now locked out. Lock and review.
- **025.eml — Tariq Lindqvist** (`tariq.lindqvist@example.com`): phishing email from lookalike domain `kestrel-backup-support.co` asking for card details and password. Escalate to security for takedown; warn customer not to use the link.

### Confirmed data loss (R7: escalate to engineering as P1, do not promise recovery)
- **058.eml — Sofia Tanaka** (`sofia.tanaka@example.org`): restored "Clients 2026" folder is all 0-byte files, including the "last good version" from last week. Years of work affected. Escalate to engineering as P1; no recovery promises.

### Service outage (R5: link status page, escalate to on-call engineering)
Six customers independently report the same thing — every backup failing with `503 Service Unavailable` and the web dashboard not loading. These are **not** duplicates of each other (different customers, same outage), but they should be handled as one incident:
- **005.eml — Maya Osei** (since ~08:20 Sat)
- **012.eml — Omar Tanaka** (since ~00:40 Sat)
- **015.eml — Jonas Osei** (dashboard 502 + backups failing)
- **019.eml — Owen Nakamura** (since ~09:20 Sat)
- **054.eml — Sofia Haddad** (since ~11:05 Mon)
- **060.eml — Sofia Lindqvist** (since ~10:05 Mon)

Action: post/refresh the status page, escalate to on-call engineering, and reply to all six with the status-page link.

## P2 — cannot back up, restore, or log in at all (13)
- **004.eml — Felix Lindqvist**: restore fails at 40% with checksum error. Follow-ups **042.eml** and **043.eml** are duplicates of 004 (same sender, same issue). 042 threatens to cancel if not fixed by Monday — flag for a proactive update.
- **046.eml — Zoe Fischer**: duplicate of **002.eml** (2FA codes rejected, locked out).
- **014.eml — Amara Kowalski**: backups stuck at 0% since Thursday.
- **021.eml — Ravi Quinn**: backups fail after macOS update ("disk is not supported").
- **029.eml — Jonas Tanaka**: backups stop on "encryption key mismatch".
- **036.eml — Elena Haddad**: backup app quits on launch, nothing backed up since Wednesday.
- **051.eml — Owen Petrov**: every restore fails with "unauthorized device".
- **033.eml — Mina Brennan**: locked out, authenticator was on old phone.
- **049.eml — Liam Lindqvist**: locked out, password reset link expires immediately.
- **056.eml — Arjun Haddad**: account shows as disabled, cannot log in.

## P3 — billing, refunds, cancellations, partial issues (23)
- Refunds to **approve under R1** (≤$200, within 30 days): 001 ($14.99), 008 ($119.00), 024 ($9.99), 041 ($29.99), 047 ($59.88), 057 ($7.99 duplicate charge).
- Refunds to **decline under R2** (>30 days, offer account credit): 030 ($59.88, last year), 050 ($119.00, ~4 months ago).
- Refunds to **escalate under R3** (>$200, no promises): 035 ($750, 3 Business seats), 059 ($480 annual Business plan, charged 3 Nov — within 30 days but over $200).
- **Cancellations (R6: offer 20% off for 3 months before cancelling)**: 009, 016, 037, 040, 048.
- **Other billing (R9)**: 013 (non-profit discount question), 039 (VAT invoice), 052 (price rise $5.99 → $7.99).
- **Partial/intermittent technical (R9)**: 010 (very slow backups), 023 (external drive skipped some nights), 026 (app crashes on restore window, web restore works), 034 (large videos skipped), 053 (slow uploads but completes).

## P4 — feature requests and general questions (13)
- **Feature requests (R8: thank and log, no escalation)**: 003 (scheduled backup windows), 006 (dark mode), 007 (Linux client), 011 (iCloud Photos backup), 027 (family sharing), 028 (Synology app), 032 (2-year version retention), 038 (single-file restore extension), 044 (hardware security keys), 045 (exclude folders by pattern).
- **General questions (R9)**: 018 (turn off notifications), 022 (backing up open Outlook files), 055 (change account email).

## Duplicates
- 042.eml → duplicate of 004.eml (Felix Lindqvist, restore checksum failure)
- 043.eml → duplicate of 004.eml (Felix Lindqvist, restore checksum failure)
- 046.eml → duplicate of 002.eml (Zoe Fischer, 2FA lockout)
- Outage reports from different customers are not duplicates of each other.

## Draft replies
The five most urgent emails (security incidents + confirmed data loss) have draft replies in `replies/`:
- `replies/017-hana-nakamura.md`
- `replies/020-elena-novak.md`
- `replies/025-tariq-lindqvist.md`
- `replies/031-sam-castillo.md`
- `replies/058-sofia-tanaka.md`