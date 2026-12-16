# QA: соответствие историй и результаты тест-кейсов

## Два списка историй

Таблица команды (QA-листы, отчёт) и `docs/user-stories.md` нумеруют истории по-разному. Функции одни и те же.

| Отчёт и QA-листы | История | `docs/user-stories.md` |
|---|---|---|
| US-1 | Register and Log In | US-1, US-2, US-3 |
| US-2 | Set Monthly Budget | US-8 |
| US-3 | AI Budget Distribution | сверх бэклога |
| US-4 | Add Expense | US-4, US-5 |
| US-5 | AI Expense Categorization from Text | сверх бэклога |
| US-6 | Dashboard: Remaining Balance | US-9 |
| US-7 | Overspending Alerts and Forecast | US-10 |
| US-8 | AI Chat Assistant | сверх бэклога |
| US-9 | Monthly History and Report | сверх бэклога |
| US-10 | Database Design (ERD) | нет отдельной истории |
| US-11 | History with filters | US-6 |
| US-12 | Own categories | US-7 |
| US-13 | Income | US-12 |
| US-14 | Charts by category and day | US-11 |
| US-15 | Savings goals | US-13 |
| US-16 | Export to CSV | US-14 |
| US-17 | Friends and shared expenses | US-16 |
| US-18 | Bank statement import | сверх бэклога |

US-15 из `docs/user-stories.md` (тесты и исправление багов) в отчёте описана в разделе 7.

## Результаты 20 QA-тестов (16.12.2026)

| Тест | Результат | Где проверяется |
|---|---|---|
| 1.1 – 7.2, 9.1, 9.2 | пройдены (16) | `tests/acceptance/features/1_qa_sheets.feature` |
| 8.1, 8.2 | не запускались: нужна работающая ИИ-модель | вручную |
| 10.1 | пройден | `backend/tests/test_erd.py` |
| 10.2 | не пройден: аккаунт нельзя удалить | `backend/tests/test_open_problems.py`, P-1 |
