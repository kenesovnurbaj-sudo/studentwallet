"""Проверка адреса при регистрации: у домена должна быть почта (MX или A-запись в DNS).

Формат адреса проверяет сам EmailStr. Здесь проверяем, что домен существует и принимает почту,
чтобы нельзя было зарегистрироваться на «user@несуществующий-домен.com».
Существует ли конкретный ящик, без письма с подтверждением узнать нельзя.
Отключить проверку (например, без интернета): EMAIL_CHECK_DELIVERABILITY=0.
"""
import os

from email_validator import EmailNotValidError, validate_email


def enabled() -> bool:
    return os.getenv("EMAIL_CHECK_DELIVERABILITY", "1").lower() not in {"0", "false", "no"}


# Частые опечатки в доменах популярных почт: у таких доменов бывают записи, но это не те адреса
TYPO_DOMAINS = {
    "gmial.com", "gmai.com", "gmial.co", "gamil.com", "gmail.co", "gmail.con", "gmail.cm", "gmaill.com",
    "gnail.com", "gmal.com", "gmail.ru", "mail.ry", "mial.ru", "maill.ru", "mail.con", "yandex.con",
    "yaho.com", "yahooo.com", "yahoo.con", "hotmial.com", "hotmai.com", "outlok.com", "outlook.con",
    "icloud.con", "iclod.com",
}


def email_domain_exists(email: str) -> bool:
    """True, если домен принимает почту: у него есть MX-запись и это не опечатка в известном домене."""
    if not enabled():
        return True
    if email.rsplit("@", 1)[-1].lower() in TYPO_DOMAINS:
        return False
    try:
        result = validate_email(email, check_deliverability=True, timeout=5)
    except EmailNotValidError:
        return False
    # Без MX почта доставляется «по запасному пути» на A-запись сайта: так выглядят выдуманные домены
    return bool(result.mx) and result.mx_fallback_type is None
