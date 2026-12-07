"""US-13 (цели накопления) и US-7 (редактирование и удаление своих категорий)."""
from app.clock import today
from tests.conftest import register_and_login


def make_category(client, headers, name="Кофе"):
    return client.post("/api/categories", headers=headers, json={"name": name, "icon": "☕"}).json()


# ---------- US-7 ----------

def test_rename_own_category(client, auth_headers):
    cat = make_category(client, auth_headers)
    r = client.put(f"/api/categories/{cat['id']}", headers=auth_headers, json={"name": "  Чай  ", "icon": "🍵"})
    assert r.status_code == 200
    assert r.json()["name"] == "Чай"
    assert r.json()["icon"] == "🍵"


def test_rename_to_existing_name_conflicts(client, auth_headers):
    cat = make_category(client, auth_headers)
    r = client.put(f"/api/categories/{cat['id']}", headers=auth_headers, json={"name": "еда"})
    assert r.status_code == 409


def test_keep_same_name_when_changing_icon(client, auth_headers):
    cat = make_category(client, auth_headers)
    r = client.put(f"/api/categories/{cat['id']}", headers=auth_headers, json={"name": "Кофе", "icon": "🍵"})
    assert r.status_code == 200


def test_cannot_edit_or_delete_global_category(client, auth_headers):
    global_cat = client.get("/api/categories", headers=auth_headers).json()[0]
    assert client.put(f"/api/categories/{global_cat['id']}", headers=auth_headers, json={"name": "X"}).status_code == 403
    assert client.delete(f"/api/categories/{global_cat['id']}", headers=auth_headers).status_code == 403


def test_cannot_touch_other_users_category(client, auth_headers):
    cat = make_category(client, auth_headers)
    other = register_and_login(client, "other@example.com")
    assert client.put(f"/api/categories/{cat['id']}", headers=other, json={"name": "Мой"}).status_code == 403
    assert client.delete(f"/api/categories/{cat['id']}", headers=other).status_code == 403


def test_unknown_category_404(client, auth_headers):
    assert client.delete("/api/categories/99999", headers=auth_headers).status_code == 404


def test_delete_category_moves_expenses_to_other_and_drops_budget(client, auth_headers):
    cat = make_category(client, auth_headers)
    client.post("/api/expenses", headers=auth_headers, json={"amount": 500, "category_id": cat["id"], "note": "latte"})
    month = today().strftime("%Y-%m")
    client.put("/api/budgets", headers=auth_headers, json={"month": month, "limit_amount": 10000, "category_id": cat["id"]})

    assert client.delete(f"/api/categories/{cat['id']}", headers=auth_headers).status_code == 204

    cats = client.get("/api/categories", headers=auth_headers).json()
    assert cat["id"] not in [c["id"] for c in cats]
    other_id = next(c["id"] for c in cats if c["name"] == "Другое")
    expenses = client.get("/api/expenses", headers=auth_headers).json()
    assert len(expenses) == 1 and expenses[0]["category_id"] == other_id
    budgets = client.get(f"/api/budgets?month={month}", headers=auth_headers).json()
    assert all(b["category_id"] != cat["id"] for b in budgets)


# ---------- US-13 ----------

def test_create_and_list_goal(client, auth_headers):
    r = client.post("/api/goals", headers=auth_headers, json={"title": "Ноутбук", "target_amount": 300000})
    assert r.status_code == 201
    body = r.json()
    assert body["title"] == "Ноутбук" and body["percent"] == 0 and body["achieved"] is False
    assert len(client.get("/api/goals", headers=auth_headers).json()) == 1


def test_deposit_updates_progress_and_achieves(client, auth_headers):
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "Поездка", "target_amount": 1000}).json()
    r = client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 250})
    assert r.json()["percent"] == 25 and float(r.json()["saved_amount"]) == 250
    r = client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 900})
    assert r.json()["percent"] == 100 and r.json()["achieved"] is True


def test_goal_validation(client, auth_headers):
    assert client.post("/api/goals", headers=auth_headers, json={"title": "  ", "target_amount": 10}).status_code == 422
    assert client.post("/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 0}).status_code == 422
    assert client.post("/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 0.001}).status_code == 422
    past = {"title": "A", "target_amount": 10, "deadline": "2000-01-01"}
    assert client.post("/api/goals", headers=auth_headers, json=past).status_code == 422
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 10}).json()
    assert client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": -5}).status_code == 422


def test_update_goal_and_clear_deadline(client, auth_headers):
    goal = client.post(
        "/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 100, "deadline": today().isoformat()}
    ).json()
    r = client.put(f"/api/goals/{goal['id']}", headers=auth_headers, json={"title": "B", "target_amount": 200, "deadline": None})
    assert r.status_code == 200
    assert r.json()["title"] == "B" and float(r.json()["target_amount"]) == 200 and r.json()["deadline"] is None


def test_delete_goal(client, auth_headers):
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 100}).json()
    assert client.delete(f"/api/goals/{goal['id']}", headers=auth_headers).status_code == 204
    assert client.get("/api/goals", headers=auth_headers).json() == []


def test_goals_are_private(client, auth_headers):
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "A", "target_amount": 100}).json()
    other = register_and_login(client, "other@example.com")
    assert client.get("/api/goals", headers=other).json() == []
    assert client.post(f"/api/goals/{goal['id']}/deposit", headers=other, json={"amount": 5}).status_code == 403
    assert client.delete(f"/api/goals/{goal['id']}", headers=other).status_code == 403


def test_goals_require_login(client):
    assert client.get("/api/goals").status_code in (401, 403)


def test_goal_deposit_appears_in_history(client, auth_headers):
    goal = client.post("/api/goals", headers=auth_headers, json={"title": "Ноутбук", "target_amount": 100000}).json()
    client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 5000})
    client.post(f"/api/goals/{goal['id']}/deposit", headers=auth_headers, json={"amount": 2500.5})
    items = client.get("/api/expenses", headers=auth_headers).json()
    assert sorted((e["amount"], e["note"], e["type"]) for e in items) == [
        (2500.5, "Цель: Ноутбук", "expense"),
        (5000, "Цель: Ноутбук", "expense"),
    ]
    cats = {c["id"]: c["name"] for c in client.get("/api/categories", headers=auth_headers).json()}
    assert {cats[e["category_id"]] for e in items} == {"Накопления"}
    assert float(client.get("/api/goals", headers=auth_headers).json()[0]["saved_amount"]) == 7500.5
