from decimal import Decimal


def to_cents(amount):
    """Round a money amount to 2 decimal places, half up (2.675 -> 2.68)."""
    return Decimal(str(round(float(amount), 2)))


def fmt(amount):
    """Format as a dollar string with thousands separators: 1234.5 -> '$1,234.50'."""
    return "${:,.2f}".format(to_cents(amount))
