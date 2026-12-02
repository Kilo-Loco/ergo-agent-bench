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
