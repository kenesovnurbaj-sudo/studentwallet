"""Разделить уже записанную трату с друзьями (из истории) и сразу при добавлении."""
from tests.conftest import register_and_login


def befriend(client, a_headers, b_email="bob@example.com"):
    b = register_and_login(client, b_email)
    me_b = client.get("/api/auth/me", headers=b).json()
    f = client.post("/api/friends", headers=a_headers, json={"email": b_email}).json()
    client.patch(f"/api/friends/{f['id']}", headers=b, json={"status": "accepted"})
    return b, me_b["id"]


def category_id(client, headers):
    return client.get("/api/categories", headers=headers).json()[0]["id"]


def add_expense(client, headers, amount=3000, note="pizza"):
    r = client.post(
        "/api/expenses", headers=headers,
        json={"amount": amount, "category_id": category_id(client, headers), "note": note},
    )
    return r.json()


def test_split_existing_expense_with_friend(client, auth_headers):
    b, bob_id = befriend(client, auth_headers)
    e = add_expense(client, auth_headers, 3000)
    r = client.post(f"/api/expenses/{e['id']}/split", headers=auth_headers, json={"participant_ids": [bob_id]})
    assert r.status_code == 201
    body = r.json()
    assert body["amount"] == 3000 and len(body["parts"]) == 2
    # в расходах осталась только моя доля
    mine = client.get("/api/expenses", headers=auth_headers).json()
    assert len(mine) == 1 and mine[0]["amount"] == 1500 and mine[0]["shared_expense_id"] == body["id"]
    # друг должен мне 1500
    balances = client.get("/api/friends/balances", headers=auth_headers).json()
    assert balances[0]["balance"] == 1500
    # у друга расходов не появилось (он платит долгом), но видит общую трату
    assert client.get("/api/expenses", headers=b).json() == []
    assert len(client.get("/api/shared-expenses", headers=b).json()) == 1


def test_split_three_ways_loses_no_cent(client, auth_headers):
    b, bob_id = befriend(client, auth_headers)
    c, carl_id = befriend(client, auth_headers, "carl@example.com")
    e = add_expense(client, auth_headers, 1000)
    r = client.post(f"/api/expenses/{e['id']}/split", headers=auth_headers, json={"participant_ids": [bob_id, carl_id]})
    shares = [p["share_amount"] for p in r.json()["parts"]]
    assert shares == [333.34, 333.33, 333.33] and round(sum(shares), 2) == 1000


def test_cannot_split_twice(client, auth_headers):
    _, bob_id = befriend(client, auth_headers)
    e = add_expense(client, auth_headers)
    assert client.post(f"/api/expenses/{e['id']}/split", headers=auth_headers, json={"participant_ids": [bob_id]}).status_code == 201
    r = client.post(f"/api/expenses/{e['id']}/split", headers=auth_headers, json={"participant_ids": [bob_id]})
    assert r.status_code == 409


def test_split_rules(client, auth_headers):
    b, bob_id = befriend(client, auth_headers)
    stranger = register_and_login(client, "eve@example.com")
    eve_id = client.get("/api/auth/me", headers=stranger).json()["id"]
    me_id = client.get("/api/auth/me", headers=auth_headers).json()["id"]
    e = add_expense(client, auth_headers)
    url = f"/api/expenses/{e['id']}/split"
    assert client.post(url, headers=auth_headers, json={"participant_ids": [eve_id]}).status_code == 400  # не друг
    assert client.post(url, headers=auth_headers, json={"participant_ids": [me_id]}).status_code == 400  # сам себя
    assert client.post(url, headers=auth_headers, json={"participant_ids": []}).status_code == 422
    assert client.post(url, headers=b, json={"participant_ids": [bob_id]}).status_code == 403  # чужая трата
    assert client.post("/api/expenses/99999/split", headers=auth_headers, json={"participant_ids": [bob_id]}).status_code == 404
    income = client.post("/api/expenses", headers=auth_headers, json={"amount": 100, "category_id": category_id(client, auth_headers), "type": "income"}).json()
    assert client.post(f"/api/expenses/{income['id']}/split", headers=auth_headers, json={"participant_ids": [bob_id]}).status_code == 400


def test_shared_expense_created_directly_links_my_expense(client, auth_headers):
    _, bob_id = befriend(client, auth_headers)
    me_id = client.get("/api/auth/me", headers=auth_headers).json()["id"]
    r = client.post("/api/shared-expenses", headers=auth_headers, json={
        "amount": 2000, "note": "taxi", "participant_ids": [me_id, bob_id], "category_id": category_id(client, auth_headers)})
    assert r.status_code == 201
    mine = client.get("/api/expenses", headers=auth_headers).json()
    assert mine[0]["amount"] == 1000 and mine[0]["shared_expense_id"] == r.json()["id"]
