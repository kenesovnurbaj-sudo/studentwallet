from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..email_check import email_domain_exists
from ..models import Role, User
from .. import usernames
from ..schemas import LoginRequest, TokenOut, UserCreate, UserOut, UsernameUpdate
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        currency=user.currency,
        role=user.role.name,
    )


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: UserCreate, db: Session = Depends(get_db)):
    email = data.email.lower()
    if not email_domain_exists(email):
        raise HTTPException(status_code=422, detail="Email domain does not exist")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    if data.username is not None:
        if usernames.is_taken(db, data.username):
            raise HTTPException(status_code=409, detail="Username already taken")
        username = data.username
    else:
        username = usernames.generate(db, email)
    student_role = db.query(Role).filter_by(name="student").one()
    user = User(
        email=email,
        username=username,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        role_id=student_role.id,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Гонка: другой запрос успел занять этот email или юзернейм между проверкой и записью
        db.rollback()
        taken = db.query(User.id).filter(User.email == email).first() is not None
        raise HTTPException(
            status_code=409, detail="Email already registered" if taken else "Username already taken"
        )
    db.refresh(user)
    return user_out(user)


@router.post("/login", response_model=TokenOut)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    # Войти можно по email или по @юзернейму
    login_id = data.email.strip().lower()
    if login_id.startswith("@") or "@" not in login_id:
        user = db.query(User).filter(User.username == usernames.normalize(login_id)).first()
    else:
        user = db.query(User).filter(User.email == login_id).first()
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if user.is_blocked:
        raise HTTPException(status_code=403, detail="User is blocked")
    return TokenOut(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user_out(user)


@router.patch("/username", response_model=UserOut)
def change_username(
    data: UsernameUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if usernames.is_taken(db, data.username, except_user_id=user.id):
        raise HTTPException(status_code=409, detail="Username already taken")
    user.username = data.username
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username already taken")
    db.refresh(user)
    return user_out(user)
