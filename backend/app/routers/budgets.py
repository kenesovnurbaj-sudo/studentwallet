import calendar
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..clock import current_month, today
from ..deps import get_current_user, visible_category
from ..forecast import build_forecast
from ..models import Budget, Category, Expense, User
from ..schemas import (
    BudgetOut,
    BudgetSet,
    BudgetSplitSaved,
    BudgetSplitSet,
    BudgetSummary,
    CategoryBalance,
    ForecastOut,
    MonthlyCategory,
    MonthlyReport,
)

router = APIRouter(prefix="/api", tags=["budgets"])

MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


def _month_bounds(month: str) -> tuple[date, date]:
    year, mon = int(month[:4]), int(month[5:7])
    last_day = calendar.monthrange(year, mon)[1]
    return date(year, mon, 1), date(year, mon, last_day)


@router.get("/budgets", response_model=list[BudgetOut])
def list_budgets(
    month: str = Query(default_factory=current_month, pattern=MONTH_PATTERN),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(Budget).filter(Budget.user_id == user.id, Budget.month == month).all()


@router.put("/budgets", response_model=BudgetOut)
def set_budget(
    data: BudgetSet,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Создаёт или обновляет лимит на месяц (общий или по категории)."""
    if data.category_id is not None:
        # Раньше лимит можно было поставить на несуществующую или чужую категорию.
        visible_category(db, user, data.category_id)
    budget = (
        db.query(Budget)
        .filter(
            Budget.user_id == user.id,
            Budget.month == data.month,
            Budget.category_id.is_(None) if data.category_id is None else Budget.category_id == data.category_id,
        )
        .first()
    )
    if budget is None:
        budget = Budget(user_id=user.id, month=data.month, category_id=data.category_id, limit_amount=data.limit_amount)
        db.add(budget)
    else:
        budget.limit_amount = data.limit_amount
    db.commit()
    db.refresh(budget)
    return budget


@router.put("/budgets/split", response_model=BudgetSplitSaved)
def save_budget_split(
    data: BudgetSplitSet,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Сохраняет лимиты по категориям на месяц одним запросом (например, принятое предложение ИИ)."""
    ids = [i.category_id for i in data.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(status_code=400, detail="Duplicate category")
    allowed = {
        c.id for c in db.query(Category).filter((Category.user_id.is_(None)) | (Category.user_id == user.id))
    }
    if any(i not in allowed for i in ids):
        raise HTTPException(status_code=400, detail="Unknown category")

    existing = {
        b.category_id: b
        for b in db.query(Budget).filter(Budget.user_id == user.id, Budget.month == data.month, Budget.category_id.isnot(None))
    }
    for item in data.items:
        if item.category_id in existing:
            existing[item.category_id].limit_amount = item.limit_amount
        else:
            db.add(Budget(user_id=user.id, month=data.month, category_id=item.category_id, limit_amount=item.limit_amount))
    db.commit()
    return BudgetSplitSaved(saved=len(data.items))


@router.get("/budget/summary", response_model=BudgetSummary)
def budget_summary(
    month: str = Query(default_factory=current_month, pattern=MONTH_PATTERN),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Остаток общего бюджета месяца и дневной лимит (блок «Можно потратить сегодня»)."""
    budget = (
        db.query(Budget)
        .filter(Budget.user_id == user.id, Budget.month == month, Budget.category_id.is_(None))
        .first()
    )
    if budget is None:
        raise HTTPException(status_code=404, detail="No budget set for this month")

    first_day, last_day = _month_bounds(month)
    spent = (
        db.query(func.coalesce(func.sum(Expense.amount), 0))
        .filter(
            Expense.user_id == user.id,
            Expense.type == "expense",
            Expense.spent_at >= first_day,
            Expense.spent_at <= last_day,
        )
        .scalar()
    )
    limit = float(budget.limit_amount)
    spent = float(spent)
    remaining = limit - spent

    today_ = today()
    if today_ < first_day:
        days_left = (last_day - first_day).days + 1
    elif today_ > last_day:
        days_left = 0
    else:
        days_left = (last_day - today_).days + 1
    daily_limit = remaining / days_left if days_left > 0 and remaining > 0 else 0.0

    return BudgetSummary(
        month=month,
        limit=round(limit, 2),
        spent=round(spent, 2),
        remaining=round(remaining, 2),
        # limit > 0 гарантирует схема, но в старой базе мог остаться лимит 0 (баг с 0.001)
        percent_used=round(spent / limit * 100, 1) if limit > 0 else 0.0,
        days_left=days_left,
        daily_limit=round(daily_limit, 2),
    )


@router.get("/budget/forecast", response_model=ForecastOut)
def budget_forecast(
    month: str = Query(default_factory=current_month, pattern=MONTH_PATTERN),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Прогноз расходов до конца месяца и предупреждения о слишком быстрых тратах."""
    summary = budget_summary(month=month, user=user, db=db)  # 404, если бюджет на месяц не задан
    return build_forecast(month, summary.limit, summary.spent, today())


@router.get("/budget/categories", response_model=list[CategoryBalance])
def category_balances(
    month: str = Query(default_factory=current_month, pattern=MONTH_PATTERN),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Траты и остаток по каждой категории за месяц. Показываем категории с заданным лимитом или с тратами."""
    first_day, last_day = _month_bounds(month)
    spent_by_cat = dict(
        db.query(Expense.category_id, func.sum(Expense.amount))
        .filter(
            Expense.user_id == user.id,
            Expense.type == "expense",
            Expense.spent_at >= first_day,
            Expense.spent_at <= last_day,
        )
        .group_by(Expense.category_id)
        .all()
    )
    limits = {
        b.category_id: float(b.limit_amount)
        for b in db.query(Budget).filter(Budget.user_id == user.id, Budget.month == month, Budget.category_id.isnot(None))
    }
    ids = set(spent_by_cat) | set(limits)
    categories = {c.id: c for c in db.query(Category).filter(Category.id.in_(ids))} if ids else {}

    result = []
    for cid in ids:
        cat = categories.get(cid)
        if cat is None:
            continue
        spent = float(spent_by_cat.get(cid, 0))
        limit = limits.get(cid)
        if limit is None:
            remaining = percent = None
            status = "no_limit"
        else:
            remaining = round(limit - spent, 2)
            percent = round(spent / limit * 100, 1)
            status = "over" if spent > limit else "watch" if percent >= 80 else "ok"
        result.append(
            CategoryBalance(
                category_id=cid, category=cat.name, icon=cat.icon, limit=limit, spent=round(spent, 2),
                remaining=remaining, percent_used=percent, status=status,
            )
        )
    # сначала то, что тратится больше всего
    return sorted(result, key=lambda r: (-r.spent, r.category))


def _change(value: Decimal, previous: Decimal) -> float | None:
    """Изменение в процентах; при нулевой базе процент не считается (кроме 0 -> 0)."""
    if previous == 0:
        return 0.0 if value == 0 else None
    return round(float((value - previous) / previous * 100), 1)


@router.get("/reports/monthly", response_model=list[MonthlyReport])
def monthly_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Отчёты по завершённым месяцам: бюджет, траты, экономия, сравнение с прошлым месяцем, топ-3 категории.
    Только чтение и только данные текущего пользователя. Доходы в траты не входят."""
    cutoff = today().replace(day=1)
    cutoff_month = cutoff.strftime("%Y-%m")
    months: dict[str, dict] = {}

    def bucket(month: str) -> dict:
        return months.setdefault(month, {"budget": None, "spent": Decimal("0"), "categories": {}})

    for budget in db.query(Budget).filter(
        Budget.user_id == user.id, Budget.month < cutoff_month, Budget.category_id.is_(None)
    ):
        bucket(budget.month)["budget"] = Decimal(budget.limit_amount)

    rows = (
        db.query(Expense, Category)
        .join(Category, Category.id == Expense.category_id)
        .filter(Expense.user_id == user.id, Expense.type == "expense", Expense.spent_at < cutoff)
        .all()
    )
    for expense, category in rows:
        item = bucket(expense.spent_at.strftime("%Y-%m"))
        amount = Decimal(expense.amount)
        item["spent"] += amount
        cat = item["categories"].setdefault(
            category.id, {"name": category.name, "icon": category.icon, "spent": Decimal("0")}
        )
        cat["spent"] += amount

    result = []
    for month in sorted(months, reverse=True):
        item = months[month]
        year, mon = int(month[:4]), int(month[5:7])
        previous_month = f"{year - 1}-12" if mon == 1 else f"{year}-{mon - 1:02d}"
        previous = months.get(previous_month)
        top = sorted(item["categories"].items(), key=lambda kv: (-kv[1]["spent"], kv[1]["name"], kv[0]))[:3]
        result.append(
            MonthlyReport(
                month=month,
                budget=float(item["budget"]) if item["budget"] is not None else None,
                spent=float(item["spent"]),
                saved=float(item["budget"] - item["spent"]) if item["budget"] is not None else None,
                previous_month=previous_month,
                has_previous=previous is not None,
                change_percent=_change(item["spent"], previous["spent"]) if previous else None,
                top_categories=[
                    MonthlyCategory(
                        category_id=cid,
                        name=cat["name"],
                        icon=cat["icon"],
                        spent=float(cat["spent"]),
                        change_percent=(
                            _change(cat["spent"], previous["categories"].get(cid, {}).get("spent", Decimal("0")))
                            if previous
                            else None
                        ),
                    )
                    for cid, cat in top
                ],
            )
        )
    return result
