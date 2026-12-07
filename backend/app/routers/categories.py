from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Budget, Category, Expense, MerchantRule, User
from ..schemas import CategoryCreate, CategoryOut, CategoryUpdate

router = APIRouter(prefix="/api/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut])
def list_categories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Глобальные категории и личные категории текущего пользователя."""
    return (
        db.query(Category)
        .filter(or_(Category.user_id.is_(None), Category.user_id == user.id))
        .order_by(Category.id)
        .all()
    )


@router.post("", response_model=CategoryOut, status_code=201)
def create_category(
    data: CategoryCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Дубликат: такое же имя среди глобальных или своих категорий, без учёта регистра.
    # Сравниваем в Python: lower() в SQLite не работает с кириллицей ("Еда" != "еда").
    wanted = data.name.casefold()
    visible = db.query(Category.name).filter(or_(Category.user_id.is_(None), Category.user_id == user.id))
    if any(name.casefold() == wanted for (name,) in visible):
        raise HTTPException(status_code=409, detail="Category already exists")

    category = Category(name=data.name, icon=data.icon, user_id=user.id)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


def _own_category(db: Session, user: User, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    # Стандартные категории общие для всех: менять и удалять их может только админ (отдельная история)
    if category.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your category")
    return category


@router.put("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: int,
    data: CategoryUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    category = _own_category(db, user, category_id)
    if data.name is not None:
        wanted = data.name.casefold()
        visible = (
            db.query(Category.id, Category.name)
            .filter(or_(Category.user_id.is_(None), Category.user_id == user.id))
        )
        if any(cid != category.id and name.casefold() == wanted for cid, name in visible):
            raise HTTPException(status_code=409, detail="Category already exists")
        category.name = data.name
    if data.icon is not None:
        category.icon = data.icon
    db.commit()
    db.refresh(category)
    return category


@router.delete("/{category_id}", status_code=204)
def delete_category(
    category_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Удаляет свою категорию. Траты из неё переходят в «Другое», лимиты по ней удаляются."""
    category = _own_category(db, user, category_id)
    fallback = db.query(Category).filter(Category.user_id.is_(None), Category.name == "Другое").first()
    if fallback is None:
        raise HTTPException(status_code=500, detail="Fallback category is missing")
    db.query(Expense).filter(Expense.category_id == category.id).update({"category_id": fallback.id})
    db.query(MerchantRule).filter(MerchantRule.category_id == category.id).update({"category_id": fallback.id})
    db.query(Budget).filter(Budget.category_id == category.id).delete()
    db.delete(category)
    db.commit()
