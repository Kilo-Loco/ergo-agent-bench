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
