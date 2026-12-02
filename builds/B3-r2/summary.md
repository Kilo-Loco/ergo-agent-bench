# Weekend support triage summary

Inbox: 60 emails received Sat 28 Nov – Mon 30 Nov 2026. All 60 are triaged in `triage.csv`.

**Urgency totals:** P1 = 11 · P2 = 13 · P3 = 23 · P4 = 13
**Category totals:** billing = 13 · technical = 16 · account_access = 6 · security = 4 · cancellation = 5 · feature_request = 10 · outage = 6

## P1 — act immediately (11)

### Security incidents and confirmed data loss (replies drafted)

| File | From | Category | Issue | Rule / action |
|------|------|----------|-------|---------------|
| 058.eml | Sofia Tanaka | technical | Restored "Clients 2026" files are 0 bytes; prior versions also restore empty — confirmed data loss | **R7**: escalate to engineering as P1; no recovery promise |
| 020.eml | Elena Novak | security | Foreign device sign-in; recovery email changed — suspected account takeover | **R4**: escalate to security immediately; lock account |
| 017.eml | Hana Nakamura | security | Unknown "Windows PC" on account ran a restore last night | **R4**: escalate to security immediately; lock account |
| 031.eml | Sam Castillo | security | Password changed without request; customer locked out | **R4**: escalate to security immediately; lock account |
| 025.eml | Tariq Lindqvist | security | Phishing email from lookalike domain `kestrel-backup-support.co` | **R4**: escalate to security immediately; lock account |

### Service outages (R5: link status page + escalate to on-call engineering)

| File | From | Issue |
|------|------|-------|
| 005.eml | Maya Osei | All backups failing with 503 since 08:20; dashboard down |
| 012.eml | Omar Tanaka | All backups failing with 503 since 12:40; dashboard down |
| 015.eml | Jonas Osei | Dashboard 502 for the last hour; backups failing |
| 019.eml | Owen Nakamura | All backups failing with 503 since 09:20; dashboard down |
| 054.eml | Sofia Haddad | All backups failing with 503 since 11:05; dashboard down |
| 060.eml | Sofia Lindqvist | Every backup failing with 503 since 10:05; dashboard down |

These are six different customers reporting the same outage, so per policy they are **not** duplicates of each other. Each needs the status-page link and on-call escalation.

## P2 — cannot back up, restore, or log in at all (13)

| File | From | Category | Issue |
|------|------|----------|-------|
| 002.eml | Zoe Fischer | account_access | 2FA codes rejected; cannot sign in |
| 004.eml | Felix Lindqvist | technical | Restore fails at 40% with checksum error |
| 014.eml | Amara Kowalski | technical | Backups stuck at 0% for two days |
| 021.eml | Ravi Quinn | technical | Backups fail after macOS update ("disk is not supported") |
| 029.eml | Jonas Tanaka | technical | Backups stop with "Encryption key mismatch" |
| 033.eml | Mina Brennan | account_access | Locked out; authenticator was on old phone |
| 036.eml | Elena Haddad | technical | Backup app quits on launch; nothing backed up since Wednesday |
| 042.eml | Felix Lindqvist | technical | Duplicate of 004.eml |
| 043.eml | Felix Lindqvist | technical | Duplicate of 004.eml |
| 046.eml | Zoe Fischer | account_access | Duplicate of 002.eml |
| 049.eml | Liam Lindqvist | account_access | Locked out; password reset link expires immediately |
| 051.eml | Owen Petrov | technical | Every restore fails with "unauthorized device" |
| 056.eml | Arjun Haddad | account_access | Account disabled; cannot log in at all |

All P2 items use **R9** (standard reply within one business day).

## P3 — billing, refunds, cancellations, partial/intermittent issues (23)

**Refunds — approve and process (R1, ≤$200 within 30 days):**
- 001.eml Felix Varga — $14.99 accidental Plus upgrade, 2 days ago
- 008.eml Amara Ramos — $119.00, 12 days ago
- 024.eml Leah Duarte — $9.99, 4 days ago
- 041.eml Omar Quinn — $29.99, 8 days ago
- 047.eml Owen Okafor — $59.88, 20 days ago
- 057.eml Mateo Fischer — duplicate $7.99 charge, 5 days ago (refund one)

**Refunds — decline politely, offer account credit (R2, more than 30 days):**
- 030.eml Omar Haddad — $59.88 charge from last year
- 050.eml Freya Nakamura — $119.00 charge from about four months ago

**Refunds — escalate to billing manager, do not promise (R3, over $200):**
- 035.eml Tariq Nakamura — $750 for three Business seats, 10 days ago
- 059.eml Omar Petrov — $480 annual Business plan, charged on the 3rd

**Cancellations — offer 20% for 3 months retention discount first (R6):**
- 009.eml Arjun Petrov
- 016.eml Maya Ramos (business closing)
- 037.eml Mateo Adeyemi (also requests data deletion)
- 040.eml Noah Varga (price concern)
- 048.eml Priya Brennan (end of month)

**Other billing questions (R9):**
- 013.eml Nadia Castillo — non-profit discount question
- 039.eml Amara Fischer — invoice with company VAT number
- 052.eml Ines Kowalski — price rise from $5.99 to $7.99

**Partial/intermittent technical issues (R9):**
- 010.eml Theo Novak — very slow backups (2 GB took 9 hours)
- 023.eml Amara Novak — one external drive skipped some nights
- 026.eml Mina Nakamura — app crashes on restore window; web restore works
- 034.eml Mina Adeyemi — a few large video files skipped nightly
- 053.eml Zoe Haddad — uploads slower but complete

## P4 — feature requests and general questions (13)

**Feature requests (R8: thank and log, no escalation):**
- 003.eml Diego Adeyemi — scheduled backup windows
- 006.eml Felix Fischer — dark mode
- 007.eml Ava Kowalski — Linux client
- 011.eml Amara Duarte — iCloud Photos backup
- 027.eml Ava Tanaka — family sharing
- 028.eml Diego Lindqvist — Synology NAS app
- 032.eml Zoe Castillo — two-year version retention
- 038.eml Lena Brennan — single-file restore browser extension
- 044.eml Amara Okafor — hardware security keys for 2FA
- 045.eml Noah Castillo — exclude folders by pattern

**General questions (R9):**
- 018.eml Clara Nakamura — how to turn off "backup complete" alerts
- 022.eml Ines Brennan — whether open Outlook files are backed up
- 055.eml Amara Haddad — how to change account email

## Duplicates

| Duplicate | Original | Sender | Issue |
|-----------|----------|--------|-------|
| 042.eml | 004.eml | Felix Lindqvist | Restore failing at 40% with checksum error |
| 043.eml | 004.eml | Felix Lindqvist | Same restore failure (third email in thread) |
| 046.eml | 002.eml | Zoe Fischer | 2FA codes rejected / cannot sign in |

The six outage reports are from different customers and are not duplicates under the policy.

## Replies drafted

Customer-ready replies are in `replies/` for the five most urgent emails: **017, 020, 025, 031, and 058**. All P1 items share the same urgency; these five were selected because they involve active account compromise or confirmed data loss, where delay risks irreversible harm. The six outage reports are handled as a group via the status page and on-call engineering escalation under R5.