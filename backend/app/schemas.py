from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, EmailStr, Field, field_validator, model_validator

from .clock import today
from .usernames import USERNAME_RE, normalize as normalize_username
from .security import BCRYPT_MAX_BYTES, password_too_long

# Деньги: строго больше нуля, не больше 2 знаков после запятой и с верхней границей.
# Раньше был float: 0.001 проходил проверку gt=0, а в Numeric(12, 2) сохранялся как 0.
MAX_AMOUNT = Decimal("100000000")  # 100 млн KZT, с запасом для студенческого бюджета


def _drop_float_noise(value):
    """JS присылает 0.1 + 0.2 как 0.30000000000000004. Такой шум округляем до копеек,
    а настоящие лишние знаки (0.001) оставляем, чтобы их отклонила проверка decimal_places."""
    if isinstance(value, float):
        exact = Decimal(repr(value))
        rounded = round(exact, 2)
        if abs(exact - rounded) < Decimal("1e-9"):
            return rounded
        return exact
    return value


Money = Annotated[
    Decimal,
    BeforeValidator(_drop_float_noise),
    Field(gt=0, le=MAX_AMOUNT, max_digits=12, decimal_places=2),
]


def _not_in_future(value: date | None) -> date | None:
    if value is not None and value > today():
        raise ValueError("Date cannot be in the future")
    return value


def _valid_username(value: str | None) -> str | None:
    """'@Tututu' -> 'tututu'; пустое значение = не задано (выдадим из email)."""
    if value is None:
        return None
    value = normalize_username(value)
    if not value:
        return None
    if not USERNAME_RE.match(value):
        raise ValueError("Username must be 3-20 characters: latin letters, digits and _, starting with a letter")
    return value


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(default="", max_length=120)
    username: str | None = Field(default=None, max_length=40)

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str | None) -> str | None:
        return _valid_username(value)

    @field_validator("password")
    @classmethod
    def password_rules(cls, value: str) -> str:
        # Требования из User Story 1: минимум 8 символов, хотя бы 1 буква и 1 цифра.
        # Пароль из одних пробелов теперь не пройдёт.
        if password_too_long(value):
            raise ValueError(f"Password is too long (max {BCRYPT_MAX_BYTES} bytes, Cyrillic letters take 2)")
        if not any(ch.isalpha() for ch in value) or not any(ch.isdigit() for ch in value):
            raise ValueError("Password must contain at least one letter and one digit")
        return value

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        return value.strip()


class LoginRequest(BaseModel):
    email: str = Field(max_length=255)  # email или @юзернейм
    password: str


class UsernameUpdate(BaseModel):
    username: str = Field(max_length=40)

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str) -> str:
        checked = _valid_username(value)
        if checked is None:
            raise ValueError("Username cannot be blank")
        return checked


class UserOut(BaseModel):
    id: int
    email: str
    username: str | None = None
    full_name: str
    currency: str
    role: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class CategoryCreate(BaseModel):
    name: str = Field(max_length=60)
    icon: str = Field(default="", max_length=16)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        value = " ".join(value.split())  # убираем пробелы по краям и двойные пробелы
        if not value:
            raise ValueError("Category name cannot be blank")
        return value


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=60)
    icon: str | None = Field(default=None, max_length=16)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = " ".join(value.split())
        if not value:
            raise ValueError("Category name cannot be blank")
        return value


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    icon: str
    user_id: int | None


class ExpenseCreate(BaseModel):
    amount: Money
    category_id: int
    type: Literal["expense", "income"] = "expense"
    note: str = Field(default="", max_length=255)
    spent_at: date = Field(default_factory=today)

    @field_validator("spent_at")
    @classmethod
    def date_not_in_future(cls, value: date | None) -> date | None:
        return _not_in_future(value)


class ExpenseUpdate(BaseModel):
    amount: Money | None = None
    category_id: int | None = None
    type: Literal["expense", "income"] | None = None
    note: str | None = Field(default=None, max_length=255)
    spent_at: date | None = None

    @field_validator("spent_at")
    @classmethod
    def date_not_in_future(cls, value: date | None) -> date | None:
        return _not_in_future(value)


class BulkCategoryChange(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=1000)
    category_id: int


class BulkCategoryResult(BaseModel):
    updated: int


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    amount: float
    category_id: int
    type: str
    note: str
    spent_at: date
    # Не None, если трата разделена с друзьями (в amount тогда ваша доля)
    shared_expense_id: int | None = None


class BudgetSet(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    limit_amount: Money
    category_id: int | None = None  # None = общий лимит


class BudgetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    month: str
    limit_amount: float
    category_id: int | None


class SplitItemIn(BaseModel):
    category_id: int
    limit_amount: float = Field(gt=0)


class BudgetSplitSet(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    items: list[SplitItemIn] = Field(min_length=1, max_length=30)


class BudgetSplitSaved(BaseModel):
    saved: int


class BudgetSummary(BaseModel):
    month: str
    limit: float
    spent: float
    remaining: float
    percent_used: float
    days_left: int
    daily_limit: float


class CategoryBalance(BaseModel):
    category_id: int
    category: str
    icon: str
    limit: float | None  # None = лимит на категорию не задан
    spent: float
    remaining: float | None
    percent_used: float | None
    status: str  # ok | watch | over | no_limit


class AlertOut(BaseModel):
    code: str
    level: str
    message: str


class ForecastOut(BaseModel):
    month: str
    limit: float
    spent: float
    days_in_month: int
    days_elapsed: int
    daily_average: float | None
    projected_total: float | None
    run_out_date: date | None
    days_early: int | None
    safe_daily_limit: float | None
    level: str
    alerts: list[AlertOut]


# ---------- Друзья и общие траты ----------


class FriendUser(BaseModel):
    id: int
    email: str
    username: str | None = None
    full_name: str


class FriendRequest(BaseModel):
    """Друга ищем по email или по @юзернейму (хотя бы одно поле)."""

    email: EmailStr | None = None
    username: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def need_one(self):
        if self.username is not None:
            self.username = normalize_username(self.username) or None
        if self.email is None and self.username is None:
            raise ValueError("Provide email or username")
        return self


class FriendshipUpdate(BaseModel):
    status: Literal["accepted", "declined"]


class FriendshipOut(BaseModel):
    id: int
    status: Literal["pending", "accepted", "declined"]
    # Для заявок: incoming = прислали мне, outgoing = отправил я; для друзей None
    direction: Literal["incoming", "outgoing"] | None
    friend: FriendUser


class BalanceOut(BaseModel):
    friendship_id: int
    friend: FriendUser
    # > 0: друг должен мне, < 0: я должен другу
    balance: float


class SharedExpenseCreate(BaseModel):
    amount: float = Field(gt=0)
    note: str = Field(default="", max_length=255)
    spent_at: date = Field(default_factory=today)
    payer_id: int | None = None  # None = платил я
    participant_ids: list[int] = Field(min_length=1, max_length=20)
    # Категория для своей доли: она попадает в обычные расходы
    category_id: int


class SharedPartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    share_amount: float
    settled: bool


class SplitExpenseRequest(BaseModel):
    """Разделить уже записанную трату поровну между вами и этими друзьями."""

    participant_ids: list[int] = Field(min_length=1, max_length=19)


class SharedExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payer_id: int
    created_by_id: int
    amount: float
    note: str
    spent_at: date
    parts: list[SharedPartOut]


# ---------- Месячные отчёты ----------


class MonthlyCategory(BaseModel):
    category_id: int
    name: str
    icon: str
    spent: float
    change_percent: float | None  # к прошлому месяцу; None — сравнивать не с чем


class MonthlyReport(BaseModel):
    month: str
    budget: float | None  # None — общий лимит на месяц не задавали
    spent: float
    saved: float | None  # бюджет минус траты; отрицательное значение — перерасход
    previous_month: str
    has_previous: bool
    change_percent: float | None
    top_categories: list[MonthlyCategory]


class GoalCreate(BaseModel):
    title: str = Field(max_length=120)
    target_amount: Money
    deadline: date | None = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("Goal title cannot be blank")
        return value

    @field_validator("deadline")
    @classmethod
    def deadline_not_past(cls, value: date | None) -> date | None:
        if value is not None and value < today():
            raise ValueError("Deadline cannot be in the past")
        return value


class GoalUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    target_amount: Money | None = None
    deadline: date | None = None  # передайте null, чтобы убрать срок

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = " ".join(value.split())
        if not value:
            raise ValueError("Goal title cannot be blank")
        return value


class GoalDeposit(BaseModel):
    amount: Money


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    target_amount: Decimal
    saved_amount: Decimal
    deadline: date | None
    percent: int = 0
    achieved: bool = False
