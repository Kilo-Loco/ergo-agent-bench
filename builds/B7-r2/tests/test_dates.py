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
