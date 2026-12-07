"""Юзернеймы вида @tututu: регистрация, вход, поиск друзей, смена, миграция старых пользователей."""
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

from app.migrations import backfill_usernames, ensure_user_username_column
from app.models import Role, User
from app.security import hash_password
from tests.conftest import register_and_login


def register(client, email, username=None, password="password123"):
    body = {"email": email, "password": password}
    if username is not None:
        body["username"] = username
    return client.post("/api/auth/register", json=body)


def test_register_with_username_normalizes(client):
    r = register(client, "a@example.com", "@TuTuTu")
    assert r.status_code == 201 and r.json()["username"] == "tututu"


def test_register_without_username_generates_from_email(client):
    r = register(client, "ivan.petrov@example.com")
    assert r.json()["username"] == "ivanpetrov"
    # занято -> с номером
    assert register(client, "ivan_petrov@example.com", "ivanpetrov2").status_code == 201
    assert register(client, "ivanpetrov@example.com").json()["username"] == "ivanpetrov3"


def test_username_must_be_unique_ignoring_case(client):
    assert register(client, "a@example.com", "tututu").status_code == 201
    r = register(client, "b@example.com", "TUTUTU")
    assert r.status_code == 409 and r.json()["detail"] == "Username already taken"


def test_bad_usernames_rejected(client):
    for bad in ["ab", "1abc", "has space", "кириллица", "a" * 21, "tu-tu", "tu.tu"]:
        assert register(client, "x@example.com", bad).status_code == 422, bad
    assert register(client, "y@example.com", "admin").status_code == 409  # зарезервировано


def test_login_by_username_and_email(client):
    register(client, "a@example.com", "tututu")
    for ident in ["tututu", "@tututu", "@TuTuTu", "a@example.com"]:
        r = client.post("/api/auth/login", json={"email": ident, "password": "password123"})
        assert r.status_code == 200, ident
    assert client.post("/api/auth/login", json={"email": "@nobody", "password": "password123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "tututu", "password": "wrong"}).status_code == 401


def test_add_friend_by_username(client):
    register(client, "a@example.com", "tututu")
    register(client, "b@example.com", "bob")
    me = register_and_login(client, "a@example.com")
    r = client.post("/api/friends", headers=me, json={"username": "@Bob"})
    assert r.status_code == 201
    assert r.json()["friend"]["username"] == "bob"
    assert client.post("/api/friends", headers=me, json={"username": "@nobody"}).status_code == 404
    assert client.post("/api/friends", headers=me, json={"username": "@tututu"}).status_code == 400
    assert client.post("/api/friends", headers=me, json={}).status_code == 422
    # по email тоже работает
    register(client, "c@example.com", "carl")
    assert client.post("/api/friends", headers=me, json={"email": "c@example.com"}).status_code == 201


def test_change_username(client):
    register(client, "a@example.com", "tututu")
    register(client, "b@example.com", "bob")
    me = register_and_login(client, "a@example.com")
    r = client.patch("/api/auth/username", headers=me, json={"username": "@NewName"})
    assert r.status_code == 200 and r.json()["username"] == "newname"
    assert client.get("/api/auth/me", headers=me).json()["username"] == "newname"
    assert client.patch("/api/auth/username", headers=me, json={"username": "bob"}).status_code == 409
    assert client.patch("/api/auth/username", headers=me, json={"username": "newname"}).status_code == 200  # свой же
    assert client.patch("/api/auth/username", headers=me, json={"username": "x"}).status_code == 422


def test_old_users_get_usernames_by_migration():
    engine = create_engine("sqlite://")
    with engine.begin() as conn:  # старая схема без username
        conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(255), password_hash VARCHAR(255), "
                          "full_name VARCHAR(120), currency VARCHAR(8), monthly_income NUMERIC, is_blocked BOOLEAN, "
                          "role_id INTEGER, created_at DATETIME)"))
        conn.execute(text("INSERT INTO users (id,email,password_hash,full_name,currency,monthly_income,is_blocked,role_id) VALUES "
                          "(1,'Ivan.Petrov@mail.ru','x','','KZT',0,0,1),(2,'ivan_petrov@mail.ru','x','','KZT',0,0,1),(3,'12@mail.ru','x','','KZT',0,0,1)"))
    assert ensure_user_username_column(engine) is True
    assert ensure_user_username_column(engine) is False
    with sessionmaker(bind=engine)() as db:
        assert backfill_usernames(db) == 3
        names = [u for (u,) in db.execute(text("SELECT username FROM users ORDER BY id"))]
    assert names == ["ivanpetrov", "ivan_petrov", "user12"]
    assert all(2 < len(n) <= 20 for n in names)
    assert "username" in {c["name"] for c in inspect(engine).get_columns("users")}


def test_race_on_unique_index_returns_409_not_500(client, db_session, monkeypatch):
    # Имитация гонки: проверка «занято?» врёт, но уникальный индекс в базе всё равно не даст создать дубль
    register(client, "a@example.com", "tututu")
    monkeypatch.setattr("app.routers.auth.usernames.is_taken", lambda *a, **k: False)
    r = register(client, "b@example.com", "tututu")
    assert r.status_code == 409 and r.json()["detail"] == "Username already taken"
    # аккаунт b не создан
    assert client.post("/api/auth/login", json={"email": "b@example.com", "password": "password123"}).status_code == 401
