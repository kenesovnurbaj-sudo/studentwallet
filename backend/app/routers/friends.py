"""Друзья, общие траты и долги.

Правила доступа:
- заявки и дружбы видны и меняются только их участниками;
- в общую трату можно добавить только себя и своих друзей (статус accepted);
- если платил друг, делить можно только между собой и им:
  нельзя записать долг между двумя другими людьми.
"""
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Expense, Friendship, SharedExpense, SharedExpensePart, User
from ..deps import visible_category
from ..schemas import (
    BalanceOut,
    FriendRequest,
    FriendshipOut,
    FriendshipUpdate,
    FriendUser,
    SharedExpenseCreate,
    SharedExpenseOut,
    SplitExpenseRequest,
)

router = APIRouter(prefix="/api", tags=["friends"])

CENT = Decimal("0.01")


# ---------- вспомогательные функции ----------


def _friend_user(user: User) -> FriendUser:
    return FriendUser(id=user.id, email=user.email, username=user.username, full_name=user.full_name)


def _other(f: Friendship, me: User) -> User:
    return f.friend if f.user_id == me.id else f.user


def _friendship_out(f: Friendship, me: User, status: str | None = None) -> FriendshipOut:
    status = status or f.status
    direction = None
    if status == "pending":
        direction = "outgoing" if f.user_id == me.id else "incoming"
    return FriendshipOut(id=f.id, status=status, direction=direction, friend=_friend_user(_other(f, me)))


def _pair_filter(a: int, b: int):
    return or_(
        and_(Friendship.user_id == a, Friendship.friend_id == b),
        and_(Friendship.user_id == b, Friendship.friend_id == a),
    )


def _get_own_friendship(db: Session, me: User, friendship_id: int) -> Friendship:
    f = db.get(Friendship, friendship_id)
    # Чужие дружбы отдаём как «не найдено», чтобы не раскрывать их существование
    if f is None or me.id not in (f.user_id, f.friend_id):
        raise HTTPException(status_code=404, detail="Friendship not found")
    return f


def _friend_ids(db: Session, me: User) -> set[int]:
    rows = (
        db.query(Friendship)
        .filter(Friendship.status == "accepted", or_(Friendship.user_id == me.id, Friendship.friend_id == me.id))
        .all()
    )
    return {f.friend_id if f.user_id == me.id else f.user_id for f in rows}


def _open_parts(db: Session, payer_id: int, debtor_id: int):
    """Незакрытые доли, которые debtor должен payer."""
    return (
        db.query(SharedExpensePart)
        .join(SharedExpense)
        .filter(
            SharedExpense.payer_id == payer_id,
            SharedExpensePart.user_id == debtor_id,
            SharedExpensePart.settled.is_(False),
        )
    )


def _balance(db: Session, me_id: int, friend_id: int) -> Decimal:
    owed_to_me = sum((Decimal(p.share_amount) for p in _open_parts(db, me_id, friend_id)), Decimal(0))
    i_owe = sum((Decimal(p.share_amount) for p in _open_parts(db, friend_id, me_id)), Decimal(0))
    return owed_to_me - i_owe


def _split(amount: Decimal, n: int) -> list[Decimal]:
    """Делит сумму поровну до копейки; лишние копейки достаются первым участникам."""
    total_cents = int((amount / CENT).to_integral_value(ROUND_HALF_UP))
    base, extra = divmod(total_cents, n)
    return [Decimal(base + (1 if i < extra else 0)) * CENT for i in range(n)]


# ---------- друзья ----------


@router.get("/friends", response_model=list[FriendshipOut])
def list_friends(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Друзья и заявки (входящие и исходящие)."""
    rows = (
        db.query(Friendship)
        .filter(or_(Friendship.user_id == me.id, Friendship.friend_id == me.id))
        .order_by(Friendship.id)
        .all()
    )
    return [_friendship_out(f, me) for f in rows]


@router.post("/friends", response_model=FriendshipOut, status_code=201)
def add_friend(data: FriendRequest, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Отправить заявку по email или @юзернейму. Если этот человек уже прислал заявку мне, она сразу принимается."""
    if data.username is not None:
        other = db.query(User).filter(User.username == data.username).first()
    else:
        other = db.query(User).filter(User.email == data.email.lower()).first()
    if other is None:
        raise HTTPException(status_code=404, detail="User not found")
    if other.id == me.id:
        raise HTTPException(status_code=400, detail="Cannot add yourself")

    existing = db.query(Friendship).filter(_pair_filter(me.id, other.id)).first()
    if existing is not None:
        if existing.status == "accepted":
            raise HTTPException(status_code=409, detail="Already friends")
        if existing.user_id == me.id:
            raise HTTPException(status_code=409, detail="Friend request already sent")
        existing.status = "accepted"
        db.commit()
        db.refresh(existing)
        return _friendship_out(existing, me)

    f = Friendship(user_id=me.id, friend_id=other.id, status="pending")
    db.add(f)
    db.commit()
    db.refresh(f)
    return _friendship_out(f, me)


@router.patch("/friends/{friendship_id}", response_model=FriendshipOut)
def answer_request(
    friendship_id: int,
    data: FriendshipUpdate,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Принять или отклонить входящую заявку. Отклонённая заявка удаляется."""
    f = _get_own_friendship(db, me, friendship_id)
    if f.status != "pending" or f.friend_id != me.id:
        raise HTTPException(status_code=400, detail="Only incoming requests can be answered")
    if data.status == "accepted":
        f.status = "accepted"
        db.commit()
        db.refresh(f)
        return _friendship_out(f, me)
    out = _friendship_out(f, me, status="declined")
    db.delete(f)
    db.commit()
    return out


@router.delete("/friends/{friendship_id}", status_code=204)
def remove_friend(friendship_id: int, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Удалить друга или отменить заявку. Друга с незакрытым долгом удалить нельзя."""
    f = _get_own_friendship(db, me, friendship_id)
    if f.status == "accepted" and _balance(db, me.id, _other(f, me).id) != 0:
        raise HTTPException(status_code=409, detail="Settle debts first")
    db.delete(f)
    db.commit()
    return Response(status_code=204)


@router.get("/friends/balances", response_model=list[BalanceOut])
def balances(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Баланс с каждым другом: > 0 — друг должен мне, < 0 — я должен другу."""
    rows = (
        db.query(Friendship)
        .filter(Friendship.status == "accepted", or_(Friendship.user_id == me.id, Friendship.friend_id == me.id))
        .order_by(Friendship.id)
        .all()
    )
    result = []
    for f in rows:
        other = _other(f, me)
        result.append(
            BalanceOut(friendship_id=f.id, friend=_friend_user(other), balance=float(_balance(db, me.id, other.id)))
        )
    return result


@router.post("/friends/{friendship_id}/settle", response_model=BalanceOut)
def settle(friendship_id: int, me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """«Рассчитались»: закрывает все долги в обе стороны между мной и другом."""
    f = _get_own_friendship(db, me, friendship_id)
    if f.status != "accepted":
        raise HTTPException(status_code=400, detail="Not friends yet")
    other = _other(f, me)
    for part in [*_open_parts(db, me.id, other.id), *_open_parts(db, other.id, me.id)]:
        part.settled = True
    db.commit()
    return BalanceOut(friendship_id=f.id, friend=_friend_user(other), balance=0.0)


# ---------- общие траты ----------


@router.post("/shared-expenses", response_model=SharedExpenseOut, status_code=201)
def create_shared_expense(
    data: SharedExpenseCreate,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payer_id = data.payer_id or me.id
    participants = list(dict.fromkeys(data.participant_ids))  # без повторов, порядок сохраняется
    friends = _friend_ids(db, me)

    if payer_id != me.id and payer_id not in friends:
        raise HTTPException(status_code=400, detail="Payer must be you or your friend")
    for uid in participants:
        if uid != me.id and uid not in friends:
            raise HTTPException(status_code=400, detail="Participants must be your friends")
    if payer_id != me.id and (me.id not in participants or not set(participants) <= {me.id, payer_id}):
        raise HTTPException(status_code=400, detail="If a friend paid, split only between you and them")
    if set(participants) | {payer_id} == {me.id}:
        raise HTTPException(status_code=400, detail="Add at least one friend")

    if me.id in participants:
        visible_category(db, me, data.category_id)

    amount = Decimal(str(data.amount)).quantize(CENT, ROUND_HALF_UP)
    shared = SharedExpense(
        payer_id=payer_id, created_by_id=me.id, amount=amount, note=data.note, spent_at=data.spent_at
    )
    my_expense = None
    for uid, share in zip(participants, _split(amount, len(participants))):
        # Доля плательщика — не долг, она сразу «закрыта»
        shared.parts.append(SharedExpensePart(user_id=uid, share_amount=share, settled=uid == payer_id))
        if uid == me.id:
            # Своя доля попадает в обычные расходы
            my_expense = Expense(
                user_id=me.id,
                category_id=data.category_id,
                amount=share,
                type="expense",
                note=data.note or "Общая трата",
                spent_at=data.spent_at,
            )
            db.add(my_expense)
    db.add(shared)
    db.flush()
    if my_expense is not None:
        my_expense.shared_expense_id = shared.id
    db.commit()
    db.refresh(shared)
    return shared


@router.post("/expenses/{expense_id}/split", response_model=SharedExpenseOut, status_code=201)
def split_expense(
    expense_id: int,
    data: SplitExpenseRequest,
    me: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Делит свою уже записанную трату с друзьями: платили вы, сумма делится поровну.
    В вашей трате остаётся только ваша доля, друзьям создаются долги."""
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise HTTPException(status_code=404, detail="Expense not found")
    if expense.user_id != me.id:
        raise HTTPException(status_code=403, detail="Not your expense")
    if expense.type != "expense":
        raise HTTPException(status_code=400, detail="Only expenses can be split")
    if expense.shared_expense_id is not None:
        raise HTTPException(status_code=409, detail="Expense already split")

    friend_ids = list(dict.fromkeys(data.participant_ids))
    friends = _friend_ids(db, me)
    if me.id in friend_ids or any(uid not in friends for uid in friend_ids):
        raise HTTPException(status_code=400, detail="Participants must be your friends")

    total = Decimal(expense.amount).quantize(CENT, ROUND_HALF_UP)
    participants = [me.id, *friend_ids]
    shared = SharedExpense(
        payer_id=me.id, created_by_id=me.id, amount=total, note=expense.note, spent_at=expense.spent_at
    )
    for uid, share in zip(participants, _split(total, len(participants))):
        shared.parts.append(SharedExpensePart(user_id=uid, share_amount=share, settled=uid == me.id))
        if uid == me.id:
            expense.amount = share  # в расходах остаётся только ваша доля
    db.add(shared)
    db.flush()
    expense.shared_expense_id = shared.id
    db.commit()
    db.refresh(shared)
    return shared


@router.get("/shared-expenses", response_model=list[SharedExpenseOut])
def list_shared_expenses(me: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Общие траты, где я платил или участвую."""
    mine = db.query(SharedExpensePart.shared_expense_id).filter(SharedExpensePart.user_id == me.id)
    return (
        db.query(SharedExpense)
        .filter(or_(SharedExpense.payer_id == me.id, SharedExpense.id.in_(mine)))
        .order_by(SharedExpense.spent_at.desc(), SharedExpense.id.desc())
        .all()
    )
