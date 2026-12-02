import datetime as dt

US_FIXED_HOLIDAYS = [(1, 1), (7, 4), (12, 25)]


def holidays_for(year, extra=None):
    """Fixed-date holidays for a year, plus any extra dates given."""
    holidays = [dt.date(year, month, day) for month, day in US_FIXED_HOLIDAYS]
    if extra:
        holidays.extend(extra)
    return holidays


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
