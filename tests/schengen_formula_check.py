"""Check the spreadsheet formula on the Schengen calculator page.

Formula (Google Sheets and Excel): =COUNTIFS(A:A,">="&(B1-179),A:A,"<="&B1)
A:A holds one stay day per row as a date serial; B1 is the check date.
The formula must equal a direct count of stay days in the 180 days ending on the check date.
Run: python -X utf8 tests/schengen_formula_check.py
"""
import random
import re
from datetime import date, timedelta

EPOCH = date(1899, 12, 30)  # spreadsheet date serial origin


def serial(d):
    return (d - EPOCH).days


def from_serial(n):
    return EPOCH + timedelta(days=n)


def countifs(column, *criteria):
    """Simulate COUNTIFS: each criteria is a string such as '>=46000' built by the formula's "&" concatenation."""
    ops = {">=": lambda a, b: a >= b, "<=": lambda a, b: a <= b, ">": lambda a, b: a > b, "<": lambda a, b: a < b}
    total = 0
    for v in column:
        if all(ops[m.group(1)](v, float(m.group(2))) for m in (re.fullmatch(r"(>=|<=|>|<)(-?\d+(?:\.\d+)?)", c) for c in criteria)):
            total += 1
    return total


def formula_count(stay_serials, check_serial):
    # Mirrors the cell formula: B1-179 and B1 become criteria strings via "&".
    lo = ">=" + str(check_serial - 179)
    hi = "<=" + str(check_serial)
    return countifs(stay_serials, lo, hi)


def direct_count(stay_dates, check):
    window = {check - timedelta(days=i) for i in range(180)}  # the 180 days ending on the check date
    return sum(1 for d in stay_dates if d in window)


def main():
    # Worked example from the page: 90 days from 1 Jan to 31 Mar 2026.
    stays = [date(2026, 1, 1) + timedelta(days=i) for i in range(90)]
    stay_serials = [serial(d) for d in stays]
    assert formula_count(stay_serials, serial(date(2026, 6, 29))) == 90
    assert formula_count(stay_serials, serial(date(2026, 6, 30))) == 89  # 1 Jan leaves the window
    assert direct_count(stays, date(2026, 6, 29)) == 90 and direct_count(stays, date(2026, 6, 30)) == 89
    print("PASS worked example: 90 on 2026-06-29, 89 on 2026-06-30")

    # Boundaries: day 179 back is in, day 180 back is out, check day is in, day after is out.
    check = date(2027, 5, 1)
    edge = [check - timedelta(days=179), check - timedelta(days=180), check, check + timedelta(days=1)]
    edge_serials = [serial(d) for d in edge]
    for d in edge:
        assert formula_count([serial(d)], serial(check)) == direct_count([d], check), d
    assert formula_count(edge_serials, serial(check)) == 2 == direct_count(edge, check)
    print("PASS boundaries: window is exactly 180 days inclusive of the check date")

    # Random itineraries: formula and direct count must agree for every check date.
    rng = random.Random(20261212)
    base = date(2024, 1, 1)
    trials = 0
    for _ in range(300):
        days = {base + timedelta(days=rng.randrange(0, 900)) for _ in range(rng.randrange(1, 400))}
        stay_dates = sorted(days)
        stay_serials = [serial(d) for d in stay_dates]
        for _ in range(20):
            check = base + timedelta(days=rng.randrange(0, 1100))
            assert formula_count(stay_serials, serial(check)) == direct_count(stay_dates, check), (check, len(days))
            trials += 1
    print(f"PASS random: {trials} check dates agree with the direct 180-day count")


if __name__ == "__main__":
    main()
