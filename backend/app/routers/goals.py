from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..clock import today
from ..models import Category, Expense, Goal, User
from ..schemas import GoalCreate, GoalDeposit, GoalOut, GoalUpdate

router = APIRouter(prefix="/api/goals", tags=["goals"])


def _out(goal: Goal) -> GoalOut:
    target = Decimal(goal.target_amount)
    saved = Decimal(goal.saved_amount)
    percent = int(min(saved / target, 1) * 100) if target > 0 else 0
    return GoalOut(
        id=goal.id,
        title=goal.title,
        target_amount=target,
        saved_amount=saved,
        deadline=goal.deadline,
        percent=percent,
        achieved=saved >= target,
    )


def _own_goal(db: Session, user: User, goal_id: int) -> Goal:
    goal = db.get(Goal, goal_id)
    if goal is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    if goal.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your goal")
    return goal


@router.get("", response_model=list[GoalOut])
def list_goals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goals = db.query(Goal).filter(Goal.user_id == user.id).order_by(Goal.id).all()
    return [_out(g) for g in goals]


@router.post("", response_model=GoalOut, status_code=201)
def create_goal(data: GoalCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = Goal(user_id=user.id, title=data.title, target_amount=data.target_amount, deadline=data.deadline)
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _out(goal)


@router.put("/{goal_id}", response_model=GoalOut)
def update_goal(
    goal_id: int,
    data: GoalUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = _own_goal(db, user, goal_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("title") is not None:
        goal.title = changes["title"]
    if changes.get("target_amount") is not None:
        goal.target_amount = changes["target_amount"]
    if "deadline" in changes:
        goal.deadline = changes["deadline"]
    db.commit()
    db.refresh(goal)
    return _out(goal)


@router.post("/{goal_id}/deposit", response_model=GoalOut)
def deposit(
    goal_id: int,
    data: GoalDeposit,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Пополняет цель. Можно положить больше, чем нужно: цель просто считается достигнутой.
    Пополнение записывается и в историю как расход в категории «Накопления»."""
    goal = _own_goal(db, user, goal_id)
    goal.saved_amount = Decimal(goal.saved_amount) + data.amount
    savings = (
        db.query(Category)
        .filter(Category.user_id.is_(None), Category.name.in_(["Накопления", "Другое"]))
        .order_by(Category.name != "Накопления")
        .first()
    )
    if savings is not None:
        db.add(
            Expense(
                user_id=user.id,
                category_id=savings.id,
                amount=data.amount,
                type="expense",
                note=f"Цель: {goal.title}",
                spent_at=today(),
            )
        )
    db.commit()
    db.refresh(goal)
    return _out(goal)


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = _own_goal(db, user, goal_id)
    db.delete(goal)
    db.commit()
