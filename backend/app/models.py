"""Модели БД. Соответствуют ER-диаграмме из StudentWallet_project_plan.md."""
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(20), unique=True)  # student | admin


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # @юзернейм в нижнем регистре; у старых пользователей заполняется миграцией
    username: Mapped[str | None] = mapped_column(String(20), unique=True, index=True, nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120), default="")
    currency: Mapped[str] = mapped_column(String(8), default="KZT")
    monthly_income: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    role: Mapped[Role] = relationship()


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    icon: Mapped[str] = mapped_column(String(16), default="")
    # NULL = глобальная категория (видна всем), иначе личная категория пользователя
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    amount: Mapped[float] = mapped_column(Numeric(12, 2))
    type: Mapped[str] = mapped_column(String(10), default="expense")  # expense | income
    note: Mapped[str] = mapped_column(String(255), default="")
    spent_at: Mapped[date] = mapped_column(Date, default=date.today, index=True)
    source: Mapped[str] = mapped_column(String(10), default="web")  # web | import
    # Если трата разделена с друзьями: ссылка на общую трату (своя доля лежит в amount)
    shared_expense_id: Mapped[int | None] = mapped_column(ForeignKey("shared_expenses.id"), nullable=True)

    category: Mapped[Category] = relationship()


class Budget(Base):
    __tablename__ = "budgets"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # NULL = общий лимит на месяц
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"), nullable=True)
    limit_amount: Mapped[float] = mapped_column(Numeric(12, 2))
    month: Mapped[str] = mapped_column(String(7))  # формат 2026-10


class Goal(Base):
    __tablename__ = "goals"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    target_amount: Mapped[float] = mapped_column(Numeric(12, 2))
    saved_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    deadline: Mapped[date | None] = mapped_column(Date, nullable=True)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(String(255))
    kind: Mapped[str] = mapped_column(String(20))  # 80pct | 100pct | goal
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Friendship(Base):
    """Заявка в друзья. user_id отправил заявку, friend_id получил."""

    __tablename__ = "friendships"
    __table_args__ = (UniqueConstraint("user_id", "friend_id", name="uq_friendship_pair"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    friend_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending | accepted
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped[User] = relationship(foreign_keys=[user_id])
    friend: Mapped[User] = relationship(foreign_keys=[friend_id])


class SharedExpense(Base):
    """Общая трата: один платит, сумма делится поровну между участниками."""

    __tablename__ = "shared_expenses"

    id: Mapped[int] = mapped_column(primary_key=True)
    payer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    amount: Mapped[float] = mapped_column(Numeric(12, 2))
    note: Mapped[str] = mapped_column(String(255), default="")
    spent_at: Mapped[date] = mapped_column(Date, default=date.today)

    parts: Mapped[list["SharedExpensePart"]] = relationship(
        back_populates="shared_expense", cascade="all, delete-orphan", order_by="SharedExpensePart.id"
    )


class SharedExpensePart(Base):
    """Доля участника. settled = долг по этой доле закрыт (у плательщика всегда True)."""

    __tablename__ = "shared_expense_parts"

    id: Mapped[int] = mapped_column(primary_key=True)
    shared_expense_id: Mapped[int] = mapped_column(ForeignKey("shared_expenses.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    share_amount: Mapped[float] = mapped_column(Numeric(12, 2))
    settled: Mapped[bool] = mapped_column(Boolean, default=False)

    shared_expense: Mapped[SharedExpense] = relationship(back_populates="parts")


class MerchantRule(Base):
    """Запомненная пользователем категория для получателя из выписки («ИП NANGO» -> Еда)."""

    __tablename__ = "merchant_rules"
    __table_args__ = (UniqueConstraint("user_id", "note", name="uq_merchant_rule"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    note: Mapped[str] = mapped_column(String(255))  # описание в нижнем регистре
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))


class AppMeta(Base):
    """Служебные отметки, например какие разовые миграции данных уже выполнены."""

    __tablename__ = "app_meta"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[str] = mapped_column(String(255), default="")
