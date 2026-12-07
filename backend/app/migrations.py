"""Разовые миграции данных и схемы. Каждая безопасна при повторном запуске."""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from .importer import is_person
from .models import AppMeta, Category, Expense, MerchantRule, User
from .usernames import generate as generate_username

PEOPLE_TO_TRANSFERS = "people_to_transfers_v1"

# Английские названия стандартных категорий (были в одной из версий) -> русские
CATEGORY_RENAMES = {
    "Food": "Еда",
    "Transport": "Транспорт",
    "Education": "Учёба",
    "Entertainment": "Развлечения",
    "Subscriptions": "Подписки",
    "Housing": "Жильё",
    "Savings": "Накопления",
    "Transfers": "Переводы",
    "Other": "Другое",
}


def ensure_expense_source_column(engine: Engine) -> bool:
    """В базах, созданных без колонки expenses.source, добавляет её. Возвращает True, если добавила."""
    columns = {c["name"] for c in inspect(engine).get_columns("expenses")}
    if "source" in columns:
        return False
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE expenses ADD COLUMN source VARCHAR(10) NOT NULL DEFAULT 'web'"))
    return True


def rename_default_categories_to_russian(db: Session) -> int:
    """Переименовывает глобальные категории на месте, чтобы у существующих записей категория сохранилась.
    Вызывать до seed(): иначе seed создаст русские дубликаты рядом с английскими."""
    existing = {c.name: c for c in db.query(Category).filter(Category.user_id.is_(None))}
    changed = 0
    for old, new in CATEGORY_RENAMES.items():
        if old in existing and new not in existing:
            existing[old].name = new
            changed += 1
    if changed:
        db.commit()
    return changed


def move_people_to_transfers(db: Session) -> int:
    """Все записи с описанием «Имя Ф.» переносит в категорию «Переводы» (старые тоже). Возвращает число изменённых."""
    if db.get(AppMeta, PEOPLE_TO_TRANSFERS) is not None:
        return 0
    transfers = db.query(Category).filter(Category.user_id.is_(None), Category.name == "Переводы").first()
    if transfers is None:
        return 0  # категории ещё нет, попробуем при следующем запуске

    changed = 0
    for e in db.query(Expense).filter(Expense.category_id != transfers.id):
        if e.note and is_person(e.note):
            e.category_id = transfers.id
            changed += 1
    # Запомненные ранее исправления для людей больше не нужны: человек всегда идёт в «Переводы»
    for rule in db.query(MerchantRule):
        if is_person(rule.note.title()) or is_person(rule.note):
            db.delete(rule)
    db.add(AppMeta(key=PEOPLE_TO_TRANSFERS, value=str(changed)))
    db.commit()
    return changed


def ensure_user_username_column(engine: Engine) -> bool:
    """В старых базах добавляет users.username. Уникальный индекс создаётся после заполнения."""
    columns = {c["name"] for c in inspect(engine).get_columns("users")}
    if "username" in columns:
        return False
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(20)"))
    return True


def backfill_usernames(db: Session) -> int:
    """Даёт юзернейм всем, у кого его нет (по началу email), и создаёт уникальный индекс. Возвращает число выданных."""
    given = 0
    for user in db.query(User).filter(User.username.is_(None)).order_by(User.id):
        user.username = generate_username(db, user.email)
        db.flush()
        given += 1
    db.commit()
    db.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
    db.commit()
    return given


def ensure_expense_shared_column(engine: Engine) -> bool:
    """В старых базах добавляет expenses.shared_expense_id. Возвращает True, если добавила."""
    columns = {c["name"] for c in inspect(engine).get_columns("expenses")}
    if "shared_expense_id" in columns:
        return False
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE expenses ADD COLUMN shared_expense_id INTEGER"))
    return True
