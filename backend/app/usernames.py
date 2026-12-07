"""Юзернеймы вида @tututu: латиница, цифры и _, 3-20 символов, начинается с буквы, без учёта регистра."""
import re

from sqlalchemy.orm import Session

from .models import User

USERNAME_RE = re.compile(r"^[a-z][a-z0-9_]{2,19}$")
RESERVED = {"admin", "administrator", "root", "support", "system", "studentwallet", "wallet", "wall_e", "walle"}
MAX_LEN = 20


def normalize(raw: str) -> str:
    """'@Tututu ' -> 'tututu' (без проверки формата)."""
    return raw.strip().lstrip("@").lower()


def is_taken(db: Session, username: str, except_user_id: int | None = None) -> bool:
    if username in RESERVED:
        return True
    q = db.query(User.id).filter(User.username == username)
    if except_user_id is not None:
        q = q.filter(User.id != except_user_id)
    return q.first() is not None


def generate(db: Session, email: str) -> str:
    """Свободный юзернейм из начала email: ivan.petrov@mail.ru -> ivanpetrov, затем ivanpetrov2 и т.д."""
    base = re.sub(r"[^a-z0-9_]", "", email.split("@", 1)[0].lower())
    if not base or not base[0].isalpha():
        base = "user" + base
    if len(base) < 3:
        base += "user"
    base = base[:MAX_LEN]
    candidate, n = base, 1
    while is_taken(db, candidate):
        n += 1
        suffix = str(n)
        candidate = base[: MAX_LEN - len(suffix)] + suffix
    return candidate
