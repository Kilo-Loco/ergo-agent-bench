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
        return to_cents(sum((line["unit_price"] * line["quantity"]
                             for line in self.lines), Decimal("0")))

    def discount(self):
        return to_cents(self.subtotal() * self.discount_pct / 100)

    def tax(self):
        """Tax is charged on the discounted subtotal."""
        discounted = self.subtotal() - self.discount()
        return to_cents(discounted * self.tax_rate / 100)

    def total(self):
        return to_cents(self.subtotal() - self.discount() + self.tax())
