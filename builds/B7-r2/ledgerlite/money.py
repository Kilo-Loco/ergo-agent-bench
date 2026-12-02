from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal("0.01")


def to_cents(amount):
    """Round a money amount to 2 decimal places, half up (2.675 -> 2.68)."""
    return Decimal(str(amount)).quantize(CENT, rounding=ROUND_HALF_UP)


def fmt(amount):
    """Format as a dollar string with thousands separators: 1234.5 -> '$1,234.50'."""
    return "${:,.2f}".format(to_cents(amount))
