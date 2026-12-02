# Weekend support triage summary

**Inbox:** `inbox/` (60 emails, Sat 28 Nov – Mon 30 Nov 2026) · **Policy:** `policy.md`
**Full triage:** `triage.csv` · **Draft replies:** `replies/`

| Urgency | Count | Meaning |
|---------|-------|---------|
| P1 | 11 | Security incidents, confirmed data loss, service outage |
| P2 | 13 | Cannot back up / restore / log in at all |
| P3 | 23 | Billing, refunds, cancellations, partial/intermittent |
| P4 | 13 | Feature requests and general questions |

Duplicates: 3 (042 and 043 → 004; 046 → 002). All other senders are unique; the six
customers reporting the same 503/502 outage are **not** duplicates of each other per policy.

---

## P1 — act immediately (11)

| File | From | Category | Issue | Rule / required action |
|------|------|----------|-------|------------------------|
| 005.eml | Maya Osei | outage | All backups 503 since 08:20; dashboard down | R5 — link status page, escalate to on-call engineering |
| 012.eml | Omar Tanaka | outage | All backups 503 since 00:40; dashboard down | R5 — link status page, escalate to on-call engineering |
| 015.eml | Jonas Osei | outage | Dashboard 502 for an hour; backups failing | R5 — link status page, escalate to on-call engineering |
| 017.eml | Hana Nakamura | security | Unknown "Windows PC" on account; it ran a restore last night | R4 — escalate to security immediately, lock account · **reply drafted** |
| 019.eml | Owen Nakamura | outage | All backups 503 since 09:20; dashboard down | R5 — link status page, escalate to on-call engineering |
| 020.eml | Elena Novak | security | New device abroad signed in; recovery email changed | R4 — escalate to security immediately, lock account · **reply drafted** |
| 025.eml | Tariq Lindqvist | security | Phishing mail from lookalike domain `kestrel-backup-support.co` | R4 — escalate to security immediately, lock account · **reply drafted** |
| 031.eml | Sam Castillo | security | Password changed without request; now locked out | R4 — escalate to security immediately, lock account · **reply drafted** |
| 054.eml | Sofia Haddad | outage | All backups 503 since 11:05; dashboard down | R5 — link status page, escalate to on-call engineering |
| 058.eml | Sofia Tanaka | technical (data loss) | Restored "Clients 2026" folder is all 0 bytes; prior versions also empty | R7 — escalate to engineering as P1, do **not** promise recovery · **reply drafted** |
| 060.eml | Sofia Lindqvist | outage | All backups 503 since 10:05; dashboard down | R5 — link status page, escalate to on-call engineering |

**Outage cluster:** 005, 012, 015, 019, 054 and 060 are six different customers describing the
same service-side failure (503/502, dashboard unreachable). Treat as one incident: one on-call
escalation, status-page link in every reply. They remain separate tickets, not duplicates.

**Replies drafted (5 most urgent):** 017, 020, 025, 031, 058. All P1s tie on urgency, so the
five were chosen by severity: confirmed data loss (058) and active account compromise / security
reports (017, 020, 025, 031) need individual, careful responses. The six outage reports share a
standard R5 response (status page + on-call escalation) and are next in the queue.

---

## P2 — cannot back up, restore, or log in at all (13)

| File | From | Category | Issue | Rule |
|------|------|----------|-------|------|
| 002.eml | Zoe Fischer | account_access | 2FA codes rejected; cannot sign in | R9 |
| 004.eml | Felix Lindqvist | technical | Restore fails at 40% with checksum error | R9 |
| 014.eml | Amara Kowalski | technical | Backups stuck at 0% for two days | R9 |
| 021.eml | Ravi Quinn | technical | Backups fail: "disk is not supported" after macOS update | R9 |
| 029.eml | Jonas Tanaka | technical | Backups stop: "Encryption key mismatch" | R9 |
| 033.eml | Mina Brennan | account_access | Locked out; authenticator was on old phone | R9 |
| 036.eml | Elena Haddad | technical | App quits on launch; nothing backed up since Wednesday | R9 |
| 042.eml | Felix Lindqvist | technical | Duplicate of 004 (third email, cancellation threatened) | R9 |
| 043.eml | Felix Lindqvist | technical | Duplicate of 004 (still failing at 40%) | R9 |
| 046.eml | Zoe Fischer | account_access | Duplicate of 002 (2FA still rejected) | R9 |
| 049.eml | Liam Lindqvist | account_access | Locked out; password reset link expires instantly | R9 |
| 051.eml | Owen Petrov | technical | Every restore fails: "unauthorized device" | R9 |
| 056.eml | Arjun Haddad | account_access | Account disabled; cannot log in | R9 |

Note: 004 is the priority within P2 — the customer needs the files by Monday and has written three
times; reply once to 004 and close 042/043 as duplicates.

## P3 — billing, refunds, cancellations, partial/intermittent (23)

**Refunds to approve (R1 — ≤$200, within 30 days):**
- 001.eml Felix Varga — $14.99 accidental Plus upgrade, 2 days ago
- 008.eml Amara Ramos — $119.00, 12 days ago
- 024.eml Leah Duarte — $9.99, 4 days ago
- 041.eml Omar Quinn — $29.99, 8 days ago
- 047.eml Owen Okafor — $59.88, 20 days ago
- 057.eml Mateo Fischer — duplicate $7.99 charge, 5 days ago (refund one)

**Refunds to escalate (R3 — over $200; do not promise a refund):**
- 035.eml Tariq Nakamura — $750 for 3 Business seats, 10 days ago
- 059.eml Omar Petrov — $480 annual Business plan, charged on the 3rd, unused

**Refunds to decline with account credit (R2 — more than 30 days):**
- 030.eml Omar Haddad — $59.88 charge from last year
- 050.eml Freya Nakamura — $119.00 charge from ~4 months ago

**Cancellations (R6 — offer 20% for 3 months before cancelling):**
- 009.eml Arjun Petrov · 016.eml Maya Ramos · 037.eml Mateo Adeyemi (also asks data deletion) ·
  040.eml Noah Varga · 048.eml Priya Brennan

**Other billing questions (R9):**
- 013.eml Nadia Castillo — non-profit discount · 039.eml Amara Fischer — VAT invoice ·
  052.eml Ines Kowalski — price rise $5.99 → $7.99

**Partial / intermittent technical (R9):**
- 010.eml Theo Novak — very slow backups · 023.eml Amara Novak — external drive skipped some nights ·
  026.eml Mina Nakamura — app crashes on restore window (web works) · 034.eml Mina Adeyemi — large
  video files skipped · 053.eml Zoe Haddad — slow uploads but they finish

## P4 — feature requests and general questions (13)

**Feature requests (R8 — thank and log, no escalation):**
- 003.eml Diego Adeyemi — scheduled backup windows · 006.eml Felix Fischer — dark mode ·
  007.eml Ava Kowalski — Linux client · 011.eml Amara Duarte — iCloud Photos backup ·
  027.eml Ava Tanaka — family sharing · 028.eml Diego Lindqvist — Synology NAS app ·
  032.eml Zoe Castillo — 2-year version retention · 038.eml Lena Brennan — single-file restore
  extension · 044.eml Amara Okafor — hardware security keys · 045.eml Noah Castillo — exclude
  folders by pattern

**General questions (R9):**
- 018.eml Clara Nakamura — turn off "backup complete" alert · 022.eml Ines Brennan — backing up open
  Outlook files · 055.eml Amara Haddad — change account email

---

## Duplicates (3)

| Later email | Duplicate of | Sender | Issue |
|-------------|--------------|--------|-------|
| 042.eml | 004.eml | felix.lindqvist@example.com | Restore checksum error at 40% |
| 043.eml | 004.eml | felix.lindqvist@example.com | Restore checksum error at 40% |
| 046.eml | 002.eml | zoe.fischer@example.com | 2FA codes rejected, cannot sign in |

Reply to the earliest email in each thread and close the later ones as duplicates.

---

## Category totals

| Category | Count |
|----------|-------|
| billing | 13 |
| technical | 16 |
| account_access | 6 |
| security | 4 |
| cancellation | 5 |
| feature_request | 10 |
| outage | 6 |
| **Total** | **60** |