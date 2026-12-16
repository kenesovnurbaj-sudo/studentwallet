"""Examples from the QA sheets that need an exact date or an exact text (stories 5 and 7)."""
from datetime import date

import pytest

from app.expense_parser import parse_expense_text
from app.forecast import build_forecast
from app.importer import guess_category


def test_qa_7_2_money_runs_out_on_day_20():
    f = build_forecast("2026-10", 150000, 75000, date(2026, 10, 10))
    assert f.run_out_date == date(2026, 10, 20)


def test_us7_no_forecast_before_three_days_of_data():
    f = build_forecast("2026-10", 150000, 75000, date(2026, 10, 2))
    assert f.projected_total is None


@pytest.mark.parametrize(
    "text, amount, category",
    [("taxi 1200", 1200, "Транспорт"), ("обед в столовой 2500", 2500, "Еда"), ("lunch at canteen 2500", 2500, "Еда")],
)
def test_us5_examples_from_the_sheet(text, amount, category):
    parsed = parse_expense_text(text, date(2026, 12, 16))
    assert (parsed.amount, guess_category(parsed.note)) == (amount, category)


def test_us5_text_without_amount():
    assert parse_expense_text("bought something", date(2026, 12, 16)) is None
