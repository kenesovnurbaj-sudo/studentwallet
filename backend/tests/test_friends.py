"""Друзья, общие траты, балансы и расчёт."""
import pytest

from tests.conftest import register_and_login


def me_id(client, headers) -> int:
    return client.get("/api/auth/me", headers=headers).json()["id"]


def category_id(client, headers) -> int:
    return client.get("/api/categories", headers=headers).json()[0]["id"]


def make_friends(client, a_headers, b_headers, b_email) -> int:
    """a отправляет заявку b, b принимает. Возвращает id дружбы."""
    fid = client.post("/api/friends", headers=a_headers, json={"email": b_email}).json()["id"]
    r = client.patch(f"/api/friends/{fid}", headers=b_headers, json={"status": "accepted"})
    assert r.status_code == 200
    return fid


@pytest.fixture()
def trio(client):
    a = register_and_login(client, "a@example.com")
    b = register_and_login(client, "b@example.com")
    c = register_and_login(client, "c@example.com")
    return a, b, c


# ---------- заявки ----------


def test_friend_request_flow(client, trio):
    a, b, _ = trio
    r = client.post("/api/friends", headers=a, json={"email": "B@example.com"})
    assert r.status_code == 201
    req = r.json()
    assert req["status"] == "pending" and req["direction"] == "outgoing"
    assert req["friend"]["email"] == "b@example.com"

    incoming = client.get("/api/friends", headers=b).json()
    assert len(incoming) == 1 and incoming[0]["direction"] == "incoming"

    # Отправитель не может сам принять свою заявку
    assert client.patch(f"/api/friends/{req['id']}", headers=a, json={"status": "accepted"}).status_code == 400

    r = client.patch(f"/api/friends/{req['id']}", headers=b, json={"status": "accepted"})
    assert r.status_code == 200 and r.json()["status"] == "accepted" and r.json()["direction"] is None
    assert client.get("/api/friends", headers=a).json()[0]["status"] == "accepted"


def test_decline_removes_request(client, trio):
    a, b, _ = trio
    fid = client.post("/api/friends", headers=a, json={"email": "b@example.com"}).json()["id"]
    r = client.patch(f"/api/friends/{fid}", headers=b, json={"status": "declined"})
    assert r.status_code == 200 and r.json()["status"] == "declined"
    assert client.get("/api/friends", headers=a).json() == []


def test_friend_request_errors(client, trio):
    a, b, _ = trio
    assert client.post("/api/friends", headers=a, json={"email": "nobody@example.com"}).status_code == 404
    assert client.post("/api/friends", headers=a, json={"email": "a@example.com"}).status_code == 400
    assert client.post("/api/friends", headers=a, json={"email": "b@example.com"}).status_code == 201
    assert client.post("/api/friends", headers=a, json={"email": "b@example.com"}).status_code == 409


def test_counter_request_accepts(client, trio):
    a, b, _ = trio
    client.post("/api/friends", headers=a, json={"email": "b@example.com"})
    r = client.post("/api/friends", headers=b, json={"email": "a@example.com"})
    assert r.status_code == 201 and r.json()["status"] == "accepted"
    assert client.post("/api/friends", headers=a, json={"email": "b@example.com"}).status_code == 409


def test_strangers_cannot_touch_friendship(client, trio):
    a, b, c = trio
    fid = client.post("/api/friends", headers=a, json={"email": "b@example.com"}).json()["id"]
    assert client.get("/api/friends", headers=c).json() == []
    assert client.patch(f"/api/friends/{fid}", headers=c, json={"status": "accepted"}).status_code == 404
    assert client.delete(f"/api/friends/{fid}", headers=c).status_code == 404
    assert client.post(f"/api/friends/{fid}/settle", headers=c).status_code == 404


def test_friends_require_auth(client):
    assert client.get("/api/friends").status_code == 401
    assert client.get("/api/friends/balances").status_code == 401
    assert client.get("/api/shared-expenses").status_code == 401


# ---------- общие траты и балансы ----------


def test_shared_expense_split_and_balances(client, trio):
    a, b, c = trio
    make_friends(client, a, b, "b@example.com")
    make_friends(client, a, c, "c@example.com")
    ids = [me_id(client, h) for h in trio]

    r = client.post(
        "/api/shared-expenses",
        headers=a,
        json={"amount": 1000, "note": "Пицца", "participant_ids": ids, "category_id": category_id(client, a)},
    )
    assert r.status_code == 201
    parts = r.json()["parts"]
    assert [p["share_amount"] for p in parts] == [333.34, 333.33, 333.33]
    assert sum(p["share_amount"] for p in parts) == pytest.approx(1000)
    assert parts[0]["settled"] is True  # доля плательщика

    # Своя доля попала в обычные расходы
    expenses = client.get("/api/expenses", headers=a).json()
    assert len(expenses) == 1 and expenses[0]["amount"] == 333.34 and expenses[0]["note"] == "Пицца"
    assert client.get("/api/expenses", headers=b).json() == []

    balances_a = {x["friend"]["email"]: x["balance"] for x in client.get("/api/friends/balances", headers=a).json()}
    assert balances_a == {"b@example.com": 333.33, "c@example.com": 333.33}
    balances_b = client.get("/api/friends/balances", headers=b).json()
    assert balances_b[0]["balance"] == -333.33

    # Трату видят участники
    assert len(client.get("/api/shared-expenses", headers=b).json()) == 1


def test_friend_paid_and_netting(client, trio):
    a, b, _ = trio
    make_friends(client, a, b, "b@example.com")
    a_id, b_id = me_id(client, a), me_id(client, b)
    cat = category_id(client, a)

    client.post("/api/shared-expenses", headers=a, json={"amount": 4000, "participant_ids": [a_id, b_id], "category_id": cat})
    # a записывает, что b заплатил за обоих 1000: долг a перед b 500
    r = client.post(
        "/api/shared-expenses",
        headers=a,
        json={"amount": 1000, "payer_id": b_id, "participant_ids": [a_id, b_id], "category_id": cat},
    )
    assert r.status_code == 201
    assert client.get("/api/friends/balances", headers=a).json()[0]["balance"] == 1500


def test_shared_expense_access_rules(client, trio):
    a, b, c = trio
    make_friends(client, a, b, "b@example.com")
    a_id, b_id, c_id = (me_id(client, h) for h in trio)
    cat = category_id(client, a)

    def post(headers, **body):
        return client.post("/api/shared-expenses", headers=headers, json={"amount": 900, "category_id": cat, **body})

    # c не друг a
    assert post(a, participant_ids=[a_id, c_id]).status_code == 400
    assert post(a, payer_id=c_id, participant_ids=[a_id, c_id]).status_code == 400
    # Платил друг: нельзя делить без себя
    assert post(a, payer_id=b_id, participant_ids=[b_id]).status_code == 400
    # Только я сам
    assert post(a, participant_ids=[a_id]).status_code == 400
    # Заявка не принята: ещё не друзья
    client.post("/api/friends", headers=a, json={"email": "c@example.com"})
    assert post(a, participant_ids=[a_id, c_id]).status_code == 400
    # Чужие общие траты не видны
    post(a, participant_ids=[a_id, b_id])
    assert client.get("/api/shared-expenses", headers=c).json() == []


def test_settle_and_delete_friend(client, trio):
    a, b, _ = trio
    fid = make_friends(client, a, b, "b@example.com")
    a_id, b_id = me_id(client, a), me_id(client, b)
    client.post(
        "/api/shared-expenses",
        headers=a,
        json={"amount": 2000, "participant_ids": [a_id, b_id], "category_id": category_id(client, a)},
    )

    # С долгом удалить друга нельзя
    assert client.delete(f"/api/friends/{fid}", headers=b).status_code == 409

    r = client.post(f"/api/friends/{fid}/settle", headers=b)
    assert r.status_code == 200 and r.json()["balance"] == 0
    assert client.get("/api/friends/balances", headers=a).json()[0]["balance"] == 0
    assert all(p["settled"] for p in client.get("/api/shared-expenses", headers=a).json()[0]["parts"])

    assert client.delete(f"/api/friends/{fid}", headers=b).status_code == 204
    assert client.get("/api/friends", headers=a).json() == []
