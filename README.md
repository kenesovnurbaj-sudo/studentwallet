# StudentWallet

Учёт расходов студента: анализ трат, бюджет на месяц и общие траты с друзьями.

Состав команды и роли: [TEAM.md](TEAM.md). Полный план проекта (требования, backlog, ER-диаграмма, спринты): [docs/StudentWallet_project_plan.md](docs/StudentWallet_project_plan.md).

## Структура репозитория

```
backend/     FastAPI + SQLAlchemy (REST API, БД, тесты)
frontend/    React + Vite (веб-интерфейс, см. frontend/README.md)
docs/        Документация и отчёты по спринтам
design/      Макеты и wireframes
postman/     Postman-коллекция
```

## Запуск backend

Нужен Python 3.10 или новее.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn app.main:app --reload
```

После запуска:
- Swagger-документация и тестирование запросов: http://127.0.0.1:8000/docs
- Проверка работы: http://127.0.0.1:8000/api/health

При первом запуске создаётся файл `studentwallet.db` (SQLite), роли `student` и `admin` и шесть глобальных категорий.

Миграций пока нет: если после обновления кода backend выдаёт ошибки БД, удалите локальный файл `backend/studentwallet.db`, он создастся заново (данные в нём пропадут). Это нужно, например, после удаления поля `source` у трат.

### Переменные окружения (необязательно)

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | Адрес БД. По умолчанию SQLite. Для PostgreSQL: `postgresql+psycopg2://user:pass@localhost:5432/studentwallet` (потребуется `pip install psycopg2-binary`) |
| `SECRET_KEY` | Ключ подписи JWT. На сервере обязательно задайте свой |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Если заданы, при запуске создаётся администратор |

Пример создания администратора:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=ChangeMe123 uvicorn app.main:app --reload
```

## Тесты

```bash
cd backend
pytest
```

## Что уже готово

Backend:
- Регистрация, вход (JWT), профиль `/api/auth/me`
- Роли `student` и `admin`, защита маршрутов
- Категории: глобальные и личные
- Траты и доходы: создание, список с фильтрами и `limit`, изменение, удаление (только своих)
- Месячный бюджет (общий и по категориям) и `GET /api/budget/summary` (остаток, процент, дневной лимит)
- Друзья: заявки по email, общие траты с делением поровну, баланс с каждым другом, «Рассчитались»
- Админ: список пользователей, блокировка

Frontend: главная, история, аналитика, друзья, профиль. Подробно в [frontend/README.md](frontend/README.md).

## Что дальше

См. таблицу спринтов в плане проекта. Ближайшее: уведомления о лимите в базе, цели накопления, админ-панель в интерфейсе.

## Проверка запросов вручную (curl)

```bash
curl -X POST http://127.0.0.1:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123","full_name":"Me"}'

curl -X POST http://127.0.0.1:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}'
```

Полученный `access_token` подставляйте в заголовок `Authorization: Bearer <токен>`.
