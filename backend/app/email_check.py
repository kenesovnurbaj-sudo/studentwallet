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


def email_domain_exists(email: str) -> bool:
    if not enabled():
        return True
    try:
        validate_email(email, check_deliverability=True, timeout=5)
    except EmailNotValidError:
        return False
    return True
