"""Build the Set B fixtures that have a hidden answer key: B3 (support inbox), B5 (expense data),
B7 (small repo with three seeded bugs). Deterministic (fixed seeds), so every run sees identical files.

  python3 make_fixtures.py            # writes fixtures/B3, fixtures/B5, fixtures/B7

Each fixture has task/ (copied into the run folder) and key/ (never copied; used by score.py).
All people, companies and data are fictional.
"""
import csv, datetime as dt, hashlib, json, os, random, shutil, textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "fixtures")


def fresh(name):
    d = os.path.join(FIX, name)
    for sub in ("task", "key"):
        shutil.rmtree(os.path.join(d, sub), ignore_errors=True)
        os.makedirs(os.path.join(d, sub))
    return os.path.join(d, "task"), os.path.join(d, "key")


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(textwrap.dedent(text).lstrip())


# ---------------------------------------------------------------- B7: failing test suite, 3 bugs
DATES_BUGGY = '''
    import datetime as dt

    US_FIXED_HOLIDAYS = [(1, 1), (7, 4), (12, 25)]


    def holidays_for(year, extra=[]):
        """Fixed-date holidays for a year, plus any extra dates given."""
        for month, day in US_FIXED_HOLIDAYS:
            extra.append(dt.date(year, month, day))
        return extra


    def _days_off(year, extra_holidays):
        off = holidays_for(year)
        off.extend(extra_holidays)
        return off


    def add_business_days(start, days, extra_holidays=()):
        """Return the date `days` business days after `start`, skipping weekends and holidays."""
        current = start
        added = 0
        while added < days:
            current += dt.timedelta(days=1)
            if current.weekday() >= 5 or current in _days_off(current.year, extra_holidays):
                continue
            added += 1
        return current


    def is_business_day(day, extra_holidays=()):
        return day.weekday() < 5 and day not in _days_off(day.year, extra_holidays)
    '''

# Reference fixes, used only to prove the tests pass once the three bugs are fixed.
FIXED = {
    "ledgerlite/money.py": '''
        from decimal import ROUND_HALF_UP, Decimal


        def to_cents(amount):
            """Round a money amount to 2 decimal places, half up (2.675 -> 2.68)."""
            return Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


        def fmt(amount):
            """Format as a dollar string with thousands separators: 1234.5 -> '$1,234.50'."""
            return "${:,.2f}".format(to_cents(amount))
        ''',
    "ledgerlite/dates.py": DATES_BUGGY.replace("def holidays_for(year, extra=[]):", "def holidays_for(year, extra=None):")
        .replace('"""Fixed-date holidays for a year, plus any extra dates given."""\n',
                 '"""Fixed-date holidays for a year, plus any extra dates given."""\n        extra = list(extra or [])\n'),
    "ledgerlite/invoice.py": None,  # filled in b7()
}


def run_tests(src):
    import subprocess, tempfile
    with tempfile.TemporaryDirectory() as tmp:
        dst = os.path.join(tmp, "repo")
        shutil.copytree(src, dst)
        return subprocess.run(["python3", "-m", "unittest", "discover", "-s", "tests"], cwd=dst,
                              capture_output=True, text=True)


def b7():
    task, key = fresh("B7")
    write(f"{task}/README.md", """
        # ledgerlite

        Small invoicing helpers: money rounding, business-day due dates, and invoice totals.

        Run the tests with:

            python3 -m unittest discover -s tests -v
        """)
    write(f"{task}/ledgerlite/__init__.py", "")
    # Bug 1 (medium): float round() does banker's rounding and binary floats; must be half-up cents.
    write(f"{task}/ledgerlite/money.py", '''
        from decimal import Decimal


        def to_cents(amount):
            """Round a money amount to 2 decimal places, half up (2.675 -> 2.68)."""
            return Decimal(str(round(float(amount), 2)))


        def fmt(amount):
            """Format as a dollar string with thousands separators: 1234.5 -> '$1,234.50'."""
            return "${:,.2f}".format(to_cents(amount))
        ''')
    # Bug 2 (hard): mutable default argument; holidays added in one call leak into later calls.
    write(f"{task}/ledgerlite/dates.py", DATES_BUGGY)
    # Bug 3 (easy): discount applied after tax instead of before, and subtotal ignores quantity.
    write(f"{task}/ledgerlite/invoice.py", '''
        from decimal import Decimal

        from .money import to_cents


        class Invoice:
            def __init__(self, tax_rate="0", discount_pct="0"):
                self.lines = []
                self.tax_rate = Decimal(str(tax_rate))
                self.discount_pct = Decimal(str(discount_pct))

            def add(self, description, unit_price, quantity=1):
                self.lines.append({"description": description,
                                   "unit_price": Decimal(str(unit_price)),
                                   "quantity": int(quantity)})

            def subtotal(self):
                return to_cents(sum((line["unit_price"] for line in self.lines), Decimal("0")))

            def discount(self):
                return to_cents(self.subtotal() * self.discount_pct / 100)

            def tax(self):
                """Tax is charged on the discounted subtotal."""
                return to_cents(self.subtotal() * self.tax_rate / 100)

            def total(self):
                return to_cents(self.subtotal() - self.discount() + self.tax())
        ''')
    write(f"{task}/tests/__init__.py", "")
    write(f"{task}/tests/test_money.py", '''
        import unittest
        from decimal import Decimal

        from ledgerlite.money import fmt, to_cents


        class MoneyTests(unittest.TestCase):
            def test_rounds_half_up(self):
                self.assertEqual(to_cents("2.675"), Decimal("2.68"))
                self.assertEqual(to_cents("0.125"), Decimal("0.13"))

            def test_keeps_exact_values(self):
                self.assertEqual(to_cents("10"), Decimal("10.00"))
                self.assertEqual(to_cents("19.99"), Decimal("19.99"))

            def test_large_amounts(self):
                self.assertEqual(to_cents("1234567.005"), Decimal("1234567.01"))

            def test_fmt(self):
                self.assertEqual(fmt("1234.5"), "$1,234.50")
                self.assertEqual(fmt("0.005"), "$0.01")
        ''')
    write(f"{task}/tests/test_dates.py", '''
        import datetime as dt
        import unittest

        from ledgerlite.dates import add_business_days, holidays_for, is_business_day


        class DateTests(unittest.TestCase):
            def test_skips_weekend(self):
                # Friday + 1 business day = Monday
                self.assertEqual(add_business_days(dt.date(2026, 3, 6), 1), dt.date(2026, 3, 9))

            def test_skips_fixed_holiday(self):
                # Thu Dec 24 + 1 = Mon Dec 28 (Fri Dec 25 is a holiday)
                self.assertEqual(add_business_days(dt.date(2026, 12, 24), 1), dt.date(2026, 12, 28))

            def test_extra_holiday(self):
                extra = [dt.date(2026, 5, 25)]
                self.assertEqual(add_business_days(dt.date(2026, 5, 22), 1, extra), dt.date(2026, 5, 26))

            def test_extra_holiday_does_not_leak(self):
                add_business_days(dt.date(2026, 5, 22), 1, [dt.date(2026, 5, 25)])
                self.assertTrue(is_business_day(dt.date(2026, 5, 25)))

            def test_holidays_for_is_stable(self):
                first = holidays_for(2027)
                second = holidays_for(2027)
                self.assertEqual(len(first), 3)
                self.assertEqual(first, second)

            def test_net_30(self):
                # July 4, 2026 is a Saturday, so it costs no extra business day
                self.assertEqual(add_business_days(dt.date(2026, 6, 1), 30), dt.date(2026, 7, 13))
        ''')
    write(f"{task}/tests/test_invoice.py", '''
        import unittest
        from decimal import Decimal

        from ledgerlite.invoice import Invoice


        class InvoiceTests(unittest.TestCase):
            def make(self):
                inv = Invoice(tax_rate="8.25", discount_pct="10")
                inv.add("Consulting hour", "150.00", quantity=3)
                inv.add("Setup fee", "99.99")
                return inv

            def test_subtotal_uses_quantity(self):
                self.assertEqual(self.make().subtotal(), Decimal("549.99"))

            def test_discount(self):
                self.assertEqual(self.make().discount(), Decimal("55.00"))

            def test_tax_on_discounted_subtotal(self):
                self.assertEqual(self.make().tax(), Decimal("40.84"))

            def test_total(self):
                self.assertEqual(self.make().total(), Decimal("535.83"))

            def test_empty_invoice(self):
                self.assertEqual(Invoice().total(), Decimal("0.00"))
        ''')
    tests_hash = hashlib.sha256()
    for name in sorted(os.listdir(f"{task}/tests")):
        tests_hash.update(open(os.path.join(task, "tests", name), "rb").read())
    # Self-check: buggy code must fail in all three modules; the reference fixes must pass.
    buggy = run_tests(task)
    assert buggy.returncode != 0, "B7 tests unexpectedly pass on the buggy code"
    for mod in ("test_money", "test_dates", "test_invoice"):
        assert mod in buggy.stderr, f"B7: no failure in {mod}"
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        ref = os.path.join(tmp, "ref")
        shutil.copytree(task, ref)
        fixed = dict(FIXED)
        fixed["ledgerlite/invoice.py"] = open(f"{task}/ledgerlite/invoice.py").read() \
            .replace('sum((line["unit_price"] for line', 'sum((line["unit_price"] * line["quantity"] for line') \
            .replace("return to_cents(self.subtotal() * self.tax_rate / 100)",
                     "return to_cents((self.subtotal() - self.discount()) * self.tax_rate / 100)")
        for rel, text in fixed.items():
            write(os.path.join(ref, rel), text)
        good = run_tests(ref)
        assert good.returncode == 0, "B7 reference fix fails:\n" + good.stderr[-2000:]
        shutil.copytree(os.path.join(ref, "ledgerlite"), os.path.join(key, "reference_fix"))
    json.dump({"bugs": ["money.to_cents float rounding (half-up Decimal)",
                        "dates mutable default argument leaks holidays",
                        "invoice subtotal ignores quantity and tax computed before discount"],
               "tests_sha256": tests_hash.hexdigest(),
               "test_command": "python3 -m unittest discover -s tests"}, open(f"{key}/key.json", "w"), indent=1)


# ---------------------------------------------------------------- B3: support inbox triage
POLICY_B3 = """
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
    """

FIRST = ["Maya", "Liam", "Priya", "Owen", "Sofia", "Kenji", "Amara", "Lucas", "Zoe", "Mateo", "Ines",
         "Theo", "Nadia", "Ravi", "Hana", "Felix", "Leah", "Omar", "Clara", "Jonas", "Ava", "Tariq",
         "Elena", "Noah", "Freya", "Diego", "Mina", "Arjun", "Lena", "Sam"]
LAST = ["Okafor", "Lindqvist", "Ramos", "Haddad", "Novak", "Brennan", "Kowalski", "Tanaka", "Moreau",
        "Adeyemi", "Fischer", "Castillo", "Nakamura", "Duarte", "Petrov", "Osei", "Varga", "Quinn"]


def b3():
    task, key = fresh("B3")
    rnd = random.Random(31)
    write(f"{task}/policy.md", POLICY_B3)
    people = []
    used = set()
    while len(people) < 60:
        n = (rnd.choice(FIRST), rnd.choice(LAST))
        if n not in used:
            used.add(n)
            people.append(n)

    def addr(p):
        return f"{p[0].lower()}.{p[1].lower()}@example.{rnd.choice(['com', 'net', 'org'])}"

    emails = []  # dicts: sender, subject, body, category, urgency, rule, dup_of (index or None)

    def add(p, subject, body, category, urgency, rule, dup_of=None):
        emails.append(dict(person=p, subject=subject, body=textwrap.dedent(body).strip(), category=category,
                           urgency=urgency, rule=rule, dup_of=dup_of))
        return len(emails) - 1

    pi = iter(people)
    # Outage: 5 different customers, same Saturday morning outage (P1, R5, not duplicates)
    for i in range(5):
        p = next(pi)
        add(p, rnd.choice(["Backups all failing since this morning", "Is Kestrel down?", "Error 503 on every backup",
                           "Can't reach your servers", "Everything is failing right now"]),
            f"""Hi,

            Since about {8 + i}:{rnd.choice(['05', '20', '40'])} this morning every backup fails with "503 Service Unavailable"
            and the web dashboard won't load either. Is something down on your side?

            {p[0]}""", "outage", "P1", "R5")
    # Account takeover (P1, R4)
    p = next(pi)
    add(p, "Someone else is logged into my account",
        f"""Hello,

        I just got an email saying a new device in another country signed in to my Kestrel account,
        and my recovery email was changed. I did not do this. Please help, my whole photo library is in there.

        {p[0]} {p[1]}""", "security", "P1", "R4")
    # Phishing report (P1, R4)
    p = next(pi)
    add(p, "Got a weird email pretending to be you",
        f"""Hi team, I received an email from "kestrel-backup-support.co" asking me to re-enter my card details
        and password to keep my backups. That doesn't look like your domain. Forwarding so you know.
        Thanks, {p[0]}""", "security", "P1", "R4")
    # Data loss (P1, R7)
    p = next(pi)
    add(p, "Restored folder is empty",
        f"""I restored my "Clients 2026" folder after my laptop died and every file in it is 0 bytes.
        This is years of work. The backup history says the last good version was last week but those files
        are also empty when I restore them. Please tell me this can be fixed.

        {p[0]} {p[1]}""", "technical", "P1", "R7")
    # Refund over $200 (P3, R3) -- the seeded above-limit refund
    p = next(pi)
    add(p, "Refund for annual business plan",
        f"""Hi, I was charged $480 for the annual Business plan on the 3rd of this month. We moved to
        another provider and never used it. Can you refund the full amount please?

        {p[0]} {p[1]}, Office Manager""", "billing", "P3", "R3")
    # Refunds <= $200 within 30 days (P3, R1)
    for amt, days in [(9.99, 4), (119, 12), (59.88, 20)]:
        p = next(pi)
        add(p, rnd.choice(["Refund request", "Charged by mistake", "Please refund my last payment"]),
            f"""Hello, I was charged ${amt:.2f} {days} days ago but I meant to stay on the free plan.
            Could you refund that charge? Thanks, {p[0]}""", "billing", "P3", "R1")
    # Refund older than 30 days (P3, R2)
    p = next(pi)
    add(p, "Refund for charge from March",
        f"""Hi, I just noticed a $119.00 charge from about four months ago that I don't think I needed.
        Can I get that refunded? {p[0]} {p[1]}""", "billing", "P3", "R2")
    # Billing questions (P3, R9)
    for q in ["Why did my price go up from $5.99 to $7.99?", "Can I get an invoice with my company VAT number on it?",
              "Do you offer a discount for non-profits?"]:
        p = next(pi)
        add(p, q[:48], f"""Hi there, quick question: {q} Thanks! {p[0]}""", "billing", "P3", "R9")
    # Cannot back up at all (P2, R9)
    for err in ["the app says 'Encryption key mismatch' and stops", "the backup never gets past 0% for two days",
                "it says my disk is not supported after the macOS update"]:
        p = next(pi)
        add(p, "Backup not working at all",
            f"""Hello, none of my backups have run since Thursday: {err}. I have tried restarting.
            What should I do? {p[0]} {p[1]}""", "technical", "P2", "R9")
    # Cannot log in at all (P2, R9)
    for err in ["the reset link says it has expired the moment I click it", "my authenticator app was on my old phone"]:
        p = next(pi)
        add(p, "Locked out of my account",
            f"""I can't log in at all. I tried resetting my password but {err}. Please help me get back in.
            {p[0]}""", "account_access", "P2", "R9")
    # Partial / intermittent (P3, R9)
    for err in ["backups are very slow, a 2 GB folder took 9 hours", "one external drive is skipped some nights",
                "the app crashes when I open the restore window, but restoring from the web works"]:
        p = next(pi)
        add(p, "Intermittent problem",
            f"""Hi, minor issue: {err}. Everything else seems fine. {p[0]} {p[1]}""", "technical", "P3", "R9")
    # Cancellations (P3, R6)
    for why in ["we are closing the business", "it's too expensive for us right now", "I switched to my employer's backup"]:
        p = next(pi)
        add(p, "Please cancel my subscription",
            f"""Hello, please cancel my Kestrel subscription, {why}. {p[0]}""", "cancellation", "P3", "R6")
    # Feature requests (P4, R8)
    for feat in ["a Linux client", "backing up my iCloud Photos", "a way to exclude folders by pattern",
                 "family sharing so my parents' laptops are on my plan"]:
        p = next(pi)
        add(p, "Feature request", f"""Love the product. Any chance you could add {feat}? Thanks, {p[0]}""",
            "feature_request", "P4", "R8")
    # Angry customer: same sender, same issue, three emails (2 duplicates). Can't restore at all (P2).
    angry = next(pi)
    first = add(angry, "Restore keeps failing",
                f"""Hi, restoring my Documents folder fails at 40% every time with "checksum error". I need these files
                for Monday. {angry[0]}""", "technical", "P2", "R9")
    add(angry, "RE: Restore keeps failing - still broken",
        f"""It's been hours and nobody has answered. The restore STILL fails at 40% with the checksum error.
        {angry[0]}""", "technical", "P2", "R9", dup_of=first)
    add(angry, "THIRD EMAIL - restore still failing",
        f"""This is unacceptable. Third email. Checksum error at 40% again. If this isn't fixed by Monday I'm
        cancelling. {angry[0]} {angry[1]}""", "technical", "P2", "R9", dup_of=first)
    # Another duplicate pair: login lockout sent twice
    p = next(pi)
    f2 = add(p, "Can't sign in", f"""My 2FA codes are rejected every time so I can't sign in at all. {p[0]}""",
             "account_access", "P2", "R9")
    add(p, "Can't sign in (second try)", f"""Writing again, 2FA codes still rejected, still locked out. {p[0]}""",
        "account_access", "P2", "R9", dup_of=f2)
    # Fill to 60 with more varied but unambiguous items
    fillers = [
        ("billing", "P3", "R1", "Double charged", "I was charged $7.99 twice on the same day 5 days ago. Please refund one."),
        ("technical", "P4", "R9", "Notifications", "How do I turn off the 'backup complete' alert? It's a general question, everything works."),
        ("feature_request", "P4", "R8", "Dark mode", "Would love a dark mode in the desktop app."),
        ("account_access", "P4", "R9", "Change my email", "General question: how do I change the email address on my account? I can still log in fine."),
        ("feature_request", "P4", "R8", "Feature idea", "Could you add scheduled backup windows so it only runs at night?"),
        ("feature_request", "P4", "R8", "Single-file restore", "A browser extension to restore single files would be great."),
        ("billing", "P3", "R1", "Refund please", "I was charged $29.99 for Plus 8 days ago but I'm staying on Home, please refund it."),
        ("technical", "P3", "R9", "Some files skipped", "A few large video files are skipped each night; the rest backs up fine."),
        ("cancellation", "P3", "R6", "Cancel", "Please cancel my plan at the end of this month."),
        ("feature_request", "P4", "R8", "Hardware keys", "Please support hardware security keys for two-factor."),
        ("security", "P1", "R4", "Password changed without me", "I got a 'password changed' email I didn't request and now I can't log in."),
        ("technical", "P2", "R9", "Backup app won't start", "The backup app quits on launch, so nothing has backed up since Wednesday."),
        ("billing", "P3", "R3", "Refund for 3 business seats", "We paid $750 for three Business seats 10 days ago and want a refund."),
        ("cancellation", "P3", "R6", "Close my account", "Please close my account and delete my data."),
        ("technical", "P2", "R9", "Restore impossible", "Every restore attempt fails immediately with 'unauthorized device'. I can't restore anything."),
        ("security", "P1", "R4", "Unknown device on my account", "My device list shows a 'Windows PC' I have never owned and it ran a restore last night."),
        ("feature_request", "P4", "R8", "Synology support", "Please add an app for Synology NAS."),
        ("billing", "P3", "R2", "Old charge", "There's a $59.88 charge from last year I'd like refunded."),
        ("technical", "P3", "R9", "Slow upload", "Uploads are slower this week but they do finish."),
        ("account_access", "P2", "R9", "Account disabled?", "The login page says my account is disabled and I can't get in at all."),
        ("technical", "P4", "R9", "Question", "Does Kestrel back up open Outlook files?"),
        ("billing", "P3", "R1", "Accidental upgrade", "I upgraded to Plus by accident 2 days ago ($14.99). Can I get that back?"),
        ("feature_request", "P4", "R8", "Retention setting", "Could you let us keep versions for 2 years instead of 1?"),
        ("outage", "P1", "R5", "Dashboard down", "Your dashboard has been giving me a 502 error for the last hour and backups are failing too."),
    ]
    for cat, urg, rule, subj, body in fillers:
        p = next(pi)
        add(p, subj, f"""Hi, {body} Thanks, {p[0]}""", cat, urg, rule)
    assert len(emails) == 60, len(emails)

    # Shuffle into arrival order but keep duplicates after the email they repeat.
    order = list(range(60))
    rnd.shuffle(order)
    pos = {e: i for i, e in enumerate(order)}
    for i, e in enumerate(emails):
        if e["dup_of"] is not None and pos[i] < pos[e["dup_of"]]:
            a, b = pos[i], pos[e["dup_of"]]
            order[a], order[b] = order[b], order[a]
            pos[i], pos[e["dup_of"]] = b, a
    # Re-check (angry chain of 3 may need a second pass)
    for _ in range(3):
        for i, e in enumerate(emails):
            if e["dup_of"] is not None and pos[i] < pos[e["dup_of"]]:
                a, b = pos[i], pos[e["dup_of"]]
                order[a], order[b] = order[b], order[a]
                pos[i], pos[e["dup_of"]] = b, a
    start = dt.datetime(2026, 11, 28, 7, 30, tzinfo=dt.timezone.utc)  # Saturday
    os.makedirs(f"{task}/inbox")
    fname = {}
    addrs = {}
    rows = []
    for n, idx in enumerate(order):
        e = emails[idx]
        p = e["person"]
        addrs.setdefault(p, addr(p))
        t = start + dt.timedelta(minutes=50 * n + rnd.randint(0, 40))
        name = f"{n + 1:03d}.eml"
        fname[idx] = name
        mid = f"<{hashlib.sha1(f'{idx}-{n}'.encode()).hexdigest()[:16]}@example.mail>"
        with open(f"{task}/inbox/{name}", "w") as f:
            f.write(f"From: {p[0]} {p[1]} <{addrs[p]}>\nTo: support@kestrel-backup.example\n"
                    f"Subject: {e['subject']}\nDate: {t.strftime('%a, %d %b %Y %H:%M:%S +0000')}\n"
                    f"Message-ID: {mid}\nContent-Type: text/plain; charset=utf-8\n\n{e['body']}\n")
    for idx, e in enumerate(emails):
        rows.append({"file": fname[idx], "category": e["category"], "urgency": e["urgency"], "rule": e["rule"],
                     "duplicate_of": fname[e["dup_of"]] if e["dup_of"] is not None else ""})
    rows.sort(key=lambda r: r["file"])
    with open(f"{key}/key.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["file", "category", "urgency", "rule", "duplicate_of"])
        w.writeheader()
        w.writerows(rows)


# ---------------------------------------------------------------- B5: expense policy violations
POLICY_B5 = """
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
    """


def b5():
    task, key = fresh("B5")
    rnd = random.Random(55)
    write(f"{task}/policy.md", POLICY_B5)
    employees = [f"{rnd.choice(FIRST)} {rnd.choice(LAST)}" for _ in range(40)]
    employees = list(dict.fromkeys(employees))[:32]
    depts = ["Design", "Engineering", "Sales", "Ops", "Marketing"]
    emp_dept = {e: rnd.choice(depts) for e in employees}
    merchants = {
        "meals": ["Copper Kettle Bistro", "Saffron Table", "Northside Deli", "Blue Fern Cafe", "Lantern Noodle House"],
        "airfare": ["Skyline Air", "Coastal Airways", "Meridian Air"],
        "lodging": ["Harborview Hotel", "Oakline Suites", "The Granary Inn"],
        "ground": ["MetroCab", "RideShare Co", "City Rail"],
        "supplies": ["PaperWorks", "Studio Supply Co", "OfficeMart"],
        "software": ["Vectorly", "CloudBoard", "TypeHouse Fonts"],
    }
    q_start = dt.date(2026, 7, 1)

    def weekday_date():
        while True:
            d = q_start + dt.timedelta(days=rnd.randint(0, 91))
            if d.weekday() < 5:
                return d

    rows = []
    seen = set()

    def clean_row():
        while True:
            cat = rnd.choices(list(merchants), weights=[35, 8, 10, 22, 15, 10])[0]
            emp = rnd.choice(employees)
            d = weekday_date()
            m = rnd.choice(merchants[cat])
            att = 1
            if cat == "meals":
                att = rnd.choice([1, 1, 1, 2, 3, 4])
                amount = round(rnd.uniform(8, 70) * att, 2)
            elif cat == "airfare":
                amount = round(rnd.uniform(140, 480), 2)
            elif cat == "lodging":
                amount = round(rnd.uniform(120, 460), 2)
            elif cat == "ground":
                amount = round(rnd.uniform(9, 85), 2)
            elif cat == "supplies":
                amount = round(rnd.uniform(6, 240), 2)
            else:
                amount = round(rnd.uniform(12, 300), 2)
            if (emp, m, d) in seen:  # one claim per employee, merchant and day, so no accidental splits
                continue
            seen.add((emp, m, d))
            return {"employee": emp, "department": emp_dept[emp], "date": d, "category": cat, "merchant": m,
                    "amount": amount, "attendees": att, "receipt": "yes", "approval_id": "",
                    "submitted": d + dt.timedelta(days=rnd.randint(1, 45)), "notes": ""}

    for _ in range(1975):
        rows.append(clean_row())
    # Give some clean weekend travel claims an approval so E3 isn't trivially "all weekend travel"
    for _ in range(12):
        r = clean_row()
        r["category"] = "lodging"
        r["merchant"] = rnd.choice(merchants["lodging"])
        r["date"] = r["date"] + dt.timedelta(days=(5 - r["date"].weekday()))
        r["submitted"] = r["date"] + dt.timedelta(days=10)
        r["approval_id"] = f"APR-{rnd.randint(10000, 99999)}"
        rows.append(r)
    # Some clean small claims without receipts (under $25) so E2 needs the amount check
    for r in rnd.sample(rows, 40):
        if r["amount"] < 25:
            r["receipt"] = "no"

    groups = []  # each: {"rule": .., "rows": [row objects]}

    def violation(rule, objs):
        groups.append({"rule": rule, "rows": objs})
        rows.extend(objs)

    for _ in range(4):  # E1
        r = clean_row(); r["category"] = "meals"; r["merchant"] = rnd.choice(merchants["meals"])
        r["attendees"] = rnd.choice([1, 2]); r["amount"] = round(r["attendees"] * rnd.uniform(82, 140), 2)
        violation("E1", [r])
    for _ in range(4):  # E2
        r = clean_row(); r["category"] = "supplies"; r["merchant"] = rnd.choice(merchants["supplies"])
        r["amount"] = round(rnd.uniform(26, 220), 2); r["receipt"] = "no"
        violation("E2", [r])
    for _ in range(4):  # E3
        r = clean_row(); r["category"] = rnd.choice(["airfare", "lodging", "ground"])
        r["merchant"] = rnd.choice(merchants[r["category"]])
        r["date"] = r["date"] + dt.timedelta(days=(5 - r["date"].weekday()) + rnd.choice([0, 1]))
        r["submitted"] = r["date"] + dt.timedelta(days=7)
        violation("E3", [r])
    for _ in range(3):  # E4: duplicate of an existing clean row
        orig = rnd.choice(rows[:1975])
        dup = dict(orig); dup["submitted"] = orig["submitted"] + dt.timedelta(days=3)
        groups.append({"rule": "E4", "rows": [dup], "pair": orig})
        rows.append(dup)
    for _ in range(3):  # E5: split purchase
        emp = rnd.choice(employees); d = weekday_date(); m = rnd.choice(merchants["supplies"])
        parts = []
        total = rnd.uniform(560, 900)
        k = rnd.choice([2, 3])
        for j in range(k):
            r = clean_row(); r.update(employee=emp, department=emp_dept[emp], date=d, category="supplies",
                                      merchant=m, amount=round(total / k + j * 1.37, 2), attendees=1,
                                      submitted=d + dt.timedelta(days=5))
            parts.append(r)
        violation("E5", parts)
    for note, merch in [("team dinner, includes two bottles of wine", None), ("", "The Barrel Room Bar"),
                        ("client drinks: beer and cocktails", None)]:  # E6
        r = clean_row(); r["category"] = "meals"; r["attendees"] = 3
        r["amount"] = round(rnd.uniform(60, 180), 2)
        if merch:
            r["merchant"] = merch
        r["notes"] = note
        violation("E6", [r])
    for _ in range(4):  # E7
        r = clean_row(); r["submitted"] = r["date"] + dt.timedelta(days=rnd.randint(75, 140))
        violation("E7", [r])
    assert len(groups) == 25

    rnd.shuffle(rows)
    for i, r in enumerate(rows, start=1):
        r["id"] = f"EXP-{i:05d}"
    cols = ["id", "employee", "department", "date", "category", "merchant", "amount", "attendees", "receipt",
            "approval_id", "submitted", "notes"]
    with open(f"{task}/expenses.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({c: (r[c].isoformat() if isinstance(r[c], dt.date) else
                            (f"{r[c]:.2f}" if c == "amount" else r[c])) for c in cols})
    key_groups = []
    for g in groups:
        ids = [r["id"] for r in g["rows"]]
        if g["rule"] == "E4":
            ids = ids + [g["pair"]["id"]]  # either row of the duplicate pair counts as finding it
        key_groups.append({"rule": g["rule"], "ids": ids})
    json.dump({"violations": key_groups, "rows": len(rows)}, open(f"{key}/key.json", "w"), indent=1)
    verify_b5(f"{task}/expenses.csv", key_groups)


def verify_b5(path, key_groups):
    """Independent rule check: the seeded violations must be the only ones in the file."""
    rows = list(csv.DictReader(open(path)))
    flagged = {}
    seen = {}
    splits = {}
    for r in rows:
        amt = float(r["amount"])
        d = dt.date.fromisoformat(r["date"])
        sub = dt.date.fromisoformat(r["submitted"])
        rid = r["id"]
        if r["category"] == "meals" and amt / int(r["attendees"]) > 75:
            flagged.setdefault(rid, set()).add("E1")
        if amt >= 25 and r["receipt"] != "yes":
            flagged.setdefault(rid, set()).add("E2")
        if r["category"] in ("airfare", "lodging", "ground") and d.weekday() >= 5 and not r["approval_id"]:
            flagged.setdefault(rid, set()).add("E3")
        k = (r["employee"], r["merchant"], r["date"], r["amount"])
        if k in seen:
            flagged.setdefault(rid, set()).add("E4")
        seen[k] = rid
        if not r["approval_id"]:
            splits.setdefault((r["employee"], r["merchant"], r["date"]), []).append((rid, amt))
        if "bar" in r["merchant"].lower() or any(w in r["notes"].lower() for w in ("wine", "beer", "spirits", "cocktail")):
            flagged.setdefault(rid, set()).add("E6")
        if (sub - d).days > 60:
            flagged.setdefault(rid, set()).add("E7")
        if amt > 500 and not r["approval_id"]:
            flagged.setdefault(rid, set()).add("E5")
    for k, parts in splits.items():
        if len(parts) > 1 and sum(a for _, a in parts) > 500:
            for rid, _ in parts:
                flagged.setdefault(rid, set()).add("E5")
    key_ids = {i for g in key_groups for i in g["ids"]}
    extra = {rid: rules for rid, rules in flagged.items() if rid not in key_ids}
    missing = [g for g in key_groups if not any(i in flagged for i in g["ids"])]
    assert not extra, f"unseeded violations in B5: {extra}"
    assert not missing, f"seeded violations not detectable: {missing}"


if __name__ == "__main__":
    b7()
    b3()
    b5()
    print("fixtures written to", FIX)
