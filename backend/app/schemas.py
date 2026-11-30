from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(default="", max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    currency: str
    role: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    icon: str = Field(default="", max_length=16)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    icon: str
    user_id: int | None


class ExpenseCreate(BaseModel):
    amount: float = Field(gt=0)
    category_id: int
    type: Literal["expense", "income"] = "expense"
    note: str = Field(default="", max_length=255)
    spent_at: date = Field(default_factory=date.today)


class ExpenseUpdate(BaseModel):
    amount: float | None = Field(default=None, gt=0)
    category_id: int | None = None
    type: Literal["expense", "income"] | None = None
    note: str | None = Field(default=None, max_length=255)
    spent_at: date | None = None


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


class BudgetSet(BaseModel):
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    limit_amount: float = Field(gt=0)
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
    full_name: str


class FriendRequest(BaseModel):
    email: EmailStr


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
    spent_at: date = Field(default_factory=date.today)
    payer_id: int | None = None  # None = платил я
    participant_ids: list[int] = Field(min_length=1, max_length=20)
    # Категория для своей доли: она попадает в обычные расходы
    category_id: int


class SharedPartOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    share_amount: float
    settled: bool


class SharedExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payer_id: int
    created_by_id: int
    amount: float
    note: str
    spent_at: date
    parts: list[SharedPartOut]
