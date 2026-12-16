# Тесты StudentWallet

| Что | Где | Запуск |
|---|---|---|
| Unit- и API-тесты backend | `backend/tests/` | `cd backend && pytest` |
| Покрытие кода | `backend/` | `pip install -r requirements-dev.txt && pytest --cov=app` |
| Unit-тесты frontend | `frontend/tests/` | `cd frontend && npm test` |
| Приёмочные тесты (Gherkin, браузер) | `tests/acceptance/` | см. ниже |
| Скорость API | `tests/performance/` | `python tests/performance/measure.py` |

`backend/tests/test_open_problems.py` описывает известные проблемы P-1…P-5. Пока они не исправлены, pytest показывает их как `xfailed`.
Когда проблема исправлена, уберите у теста пометку `@open_problem`.

## Приёмочные тесты

Запускайте только на отдельной локальной базе: тесты создают пользователей. Ollama должна быть выключена (сценарии QA 3.2 и US-8 проверяют работу без ИИ).

```bash
# терминал 1
cd backend
EMAIL_CHECK_DELIVERABILITY=0 DATABASE_URL=sqlite:///./acceptance.db uvicorn app.main:app

# терминал 2
cd frontend && npm install && npm run dev

# терминал 3
cd tests/acceptance
pip install -r requirements.txt && playwright install chromium
pytest --gherkin-terminal-reporter -vv
```

В Windows PowerShell переменные задаются так: `$env:EMAIL_CHECK_DELIVERABILITY="0"; $env:DATABASE_URL="sqlite:///./acceptance.db"; uvicorn app.main:app`.

Номера историй в сценариях (QA 1.1, US-11 и т. д.) взяты из таблицы команды. Соответствие с `docs/user-stories.md`: [docs/qa/README.md](../docs/qa/README.md).
