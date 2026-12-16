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

При первом запуске создаётся файл `studentwallet.db` (SQLite), роли `student` и `admin` и девять стандартных категорий.

При каждом запуске backend сам выполняет небольшие миграции (`app/migrations.py`): переименовывает стандартные категории в русские, если база создана английской версией, и добавляет недостающую колонку `expenses.source`. Данные при этом сохраняются.

### Переменные окружения (необязательно)

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | Адрес БД. По умолчанию SQLite. Для PostgreSQL: `postgresql+psycopg2://user:pass@localhost:5432/studentwallet` (потребуется `pip install psycopg2-binary`) |
| `SECRET_KEY` | Ключ подписи JWT. Если не задан, при первом запуске генерируется случайный и сохраняется в `backend/.secret_key` (файл в .gitignore). На сервере задайте свой: `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `APP_UTC_OFFSET` | Часовой пояс для «сегодня» (проверка дат трат, текущий месяц). По умолчанию `5` (Казахстан) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Если заданы, при запуске создаётся администратор |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Где работает модель для WALL·E и быстрого ввода (по умолчанию `http://127.0.0.1:11434`, `qwen2.5:3b`). Без Ollama остальное приложение работает |
| `CORS_ORIGINS` | Разрешённые адреса frontend через запятую (по умолчанию `http://localhost:5173`) |

Пример создания администратора:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=ChangeMe123 uvicorn app.main:app --reload
```

## Развёртывание на сервере

Пошаговая инструкция (Nginx, systemd, SSH-туннель до Ollama): [deploy/DEPLOY.md](deploy/DEPLOY.md).

## Тесты

```bash
cd backend
pytest
```

Все виды тестов (frontend, приёмочные в браузере, скорость) и команды запуска: [tests/README.md](tests/README.md).

## Что уже готово

Backend:
- Регистрация, вход (JWT), профиль `/api/auth/me`
- Роли `student` и `admin`, защита маршрутов
- Категории: глобальные и личные
- Траты и доходы: создание, список с фильтрами и `limit`, изменение, удаление (только своих)
- Месячный бюджет (общий и по категориям) и `GET /api/budget/summary` (остаток, процент, дневной лимит)
- Друзья: заявки по email, общие траты с делением поровну, баланс с каждым другом, «Рассчитались»
- Админ: список пользователей, блокировка
- ИИ-ассистент WALL·E: чат `POST /api/assistant/chat`, знает бюджет и траты пользователя, отвечает по-русски, работает на локальной модели через Ollama
- Быстрый ввод фразой: `POST /api/ai/parse-expense` разбирает «обед в столовой 2500» в сумму, дату, тип и категорию (правила, а модель только если категорию правила не нашли)
- ИИ-распределение бюджета: `GET /api/ai/budget-split` предлагает лимиты по категориям, `PUT /api/budgets/split` сохраняет их
- Прогноз: `GET /api/budget/forecast` — средний расход в день, прогноз на конец месяца, дата, когда закончится бюджет, безопасный дневной лимит
- Остаток по категориям: `GET /api/budget/categories`
- Месячные отчёты: `GET /api/reports/monthly` — по завершённым месяцам бюджет, траты, экономия, изменение к прошлому месяцу и топ-3 категории (идея и первая версия — Мадина)
- Проверки по итогам QA: пароль с буквой и цифрой, суммы до 2 знаков после запятой, без дат из будущего (время Казахстана), без дубликатов категорий; тесты запускаются в GitHub Actions при каждом push
- Массовая смена категории: `POST /api/expenses/bulk-category`
- Импорт выписки Kaspi Gold (PDF на английском): `POST /api/import/kaspi` (предпросмотр) и `POST /api/import/commit`; повторная загрузка не создаёт дубликатов

Frontend: главная, история, аналитика, друзья, профиль. Подробно в [frontend/README.md](frontend/README.md).

## Что дальше

См. таблицу спринтов в плане проекта. Все истории бэклога (US-1…US-16) реализованы. Админская часть из объёма проекта исключена.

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
