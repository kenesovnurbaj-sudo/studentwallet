from datetime import date
from decimal import Decimal
from app.models import Budget, Category, Expense, User
from tests.conftest import register_and_login


def add(db, uid, cid, month, amount, kind="expense"):
    db.add(Expense(user_id=uid, category_id=cid, spent_at=date.fromisoformat(month + "-10"), amount=Decimal(str(amount)), type=kind))


def test_monthly_totals_comparison_and_privacy(client, db_session, auth_headers, monkeypatch):
    monkeypatch.setattr("app.routers.budgets.today", lambda: date(2026, 11, 30))
    uid = db_session.query(User).filter_by(email="student@example.com").one().id
    cats = db_session.query(Category).filter(Category.user_id.is_(None)).limit(4).all()
    for month in ["2026-09", "2026-10"]:
        db_session.add(Budget(user_id=uid, month=month, limit_amount=10000))
    add(db_session, uid, cats[0].id, "2026-09", 1000)
    add(db_session, uid, cats[0].id, "2026-10", 1120)
    add(db_session, uid, cats[1].id, "2026-10", 300)
    add(db_session, uid, cats[2].id, "2026-10", 200)
    add(db_session, uid, cats[3].id, "2026-10", 100)
    add(db_session, uid, cats[0].id, "2026-10", 9999, "income")
    add(db_session, uid, cats[0].id, "2026-11", 9000)
    db_session.commit()
    other = register_and_login(client, "other@example.com")
    other_id = db_session.query(User).filter_by(email="other@example.com").one().id
    add(db_session, other_id, cats[0].id, "2026-10", 7777)
    db_session.commit()
    response = client.get("/api/reports/monthly", headers=auth_headers)
    assert response.status_code == 200
    reports = response.json()
    assert [r["month"] for r in reports] == ["2026-10", "2026-09"]
    r = reports[0]
    assert r["spent"] == 1720
    assert r["saved"] == 8280
    assert r["change_percent"] == 72
    assert len(r["top_categories"]) == 3
    assert r["top_categories"][0]["change_percent"] == 12
    assert client.get("/api/reports/monthly", headers=other).json()[0]["spent"] == 7777


def test_empty_and_auth(client, auth_headers):
    assert client.get("/api/reports/monthly", headers=auth_headers).json() == []
    assert client.get("/api/reports/monthly").status_code == 401


def test_missing_budget_zero_baseline_and_year_boundary(client, db_session, auth_headers, monkeypatch):
    monkeypatch.setattr("app.routers.budgets.today", lambda: date(2026, 3, 1))
    uid = db_session.query(User).filter_by(email="student@example.com").one().id
    cid = db_session.query(Category).first().id
    db_session.add(Budget(user_id=uid, month="2025-12", limit_amount=100))
    db_session.add(Budget(user_id=uid, month="2026-02", limit_amount=10))
    add(db_session, uid, cid, "2026-01", "0.10")
    add(db_session, uid, cid, "2026-01", "0.20")
    add(db_session, uid, cid, "2026-02", 20)
    db_session.commit()
    feb, jan, dec = client.get("/api/reports/monthly", headers=auth_headers).json()
    assert feb["saved"] == -10
    assert jan["spent"] == 0.3
    assert jan["budget"] is None and jan["saved"] is None
    assert jan["previous_month"] == "2025-12" and jan["has_previous"]
    assert jan["change_percent"] is None
    assert dec["spent"] == 0 and dec["saved"] == 100
    assert not dec["has_previous"]



def test_income_only_month_is_not_listed(client, db_session, auth_headers, monkeypatch):
    monkeypatch.setattr("app.routers.budgets.today", lambda: date(2026, 11, 30))
    uid = db_session.query(User).filter_by(email="student@example.com").one().id
    cid = db_session.query(Category).first().id
    add(db_session, uid, cid, "2026-10", 50000, "income")
    db_session.commit()
    assert client.get("/api/reports/monthly", headers=auth_headers).json() == []
