"""Known open problems. Every test describes the correct behaviour and is expected to fail now.

When a problem is fixed, the test starts to pass, strict xfail reports it, and the mark has to be removed.
"""
import pytest

from app.clock import current_month
from tests.conftest import register_and_login
from tests.test_friends import category_id, make_friends, me_id


def open_problem(reason: str):
    return pytest.mark.xfail(strict=True, raises=AssertionError, reason=reason)


@pytest.fixture()
def pair(client):
    a = register_and_login(client, "a@example.com")
    b = register_and_login(client, "b@example.com")
    make_friends(client, a, b, "b@example.com")
    return a, b


def share(client, payer, other, amount):
    r = client.post("/api/shared-expenses", headers=payer, json={
        "amount": amount, "category_id": category_id(client, payer),
        "participant_ids": [me_id(client, payer), me_id(client, other)]})
    assert r.status_code == 201


@open_problem("P-1: there is no operation for deleting an account (QA 10.2)")
def test_user_can_delete_account_with_all_records(client, auth_headers):
    client.post("/api/expenses", headers=auth_headers, json={"amount": 100, "category_id": category_id(client, auth_headers)})
    assert client.delete("/api/auth/me", headers=auth_headers).status_code == 204


@open_problem("P-2: a deposit to a goal is counted as spending and reduces the monthly budget")
def test_deposit_to_goal_does_not_reduce_budget(client, auth_headers):
    client.put("/api/budgets", headers=auth_headers, json={"month": current_month(), "limit_amount": 50000})
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "Laptop", "target_amount": 400000}).json()
    client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 10000})
    assert client.get("/api/budget/summary", headers=auth_headers).json()["remaining"] == 50000


@open_problem("P-3: the share of a participant who did not enter the bill is not added to their expenses")
def test_share_appears_in_expenses_of_every_participant(client, pair):
    a, b = pair
    share(client, a, b, 3000)
    assert [e["amount"] for e in client.get("/api/expenses", headers=b).json()] == [1500]


@open_problem("P-4: deleting a record of a split bill keeps the debt of the friend")
def test_deleting_split_record_removes_debt(client, pair):
    a, b = pair
    share(client, a, b, 3000)
    expense = client.get("/api/expenses", headers=a).json()[0]
    client.delete(f"/api/expenses/{expense['id']}", headers=a)
    assert client.get("/api/friends/balances", headers=b).json()[0]["balance"] == 0


@open_problem("P-5: deleting a deposit from the history does not reduce the goal")
def test_deleting_deposit_reduces_goal(client, auth_headers):
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "Laptop", "target_amount": 1000}).json()
    client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 500})
    expense = client.get("/api/expenses", headers=auth_headers).json()[0]
    client.delete(f"/api/expenses/{expense['id']}", headers=auth_headers)
    assert float(client.get("/api/goals", headers=auth_headers).json()[0]["saved_amount"]) == 0
