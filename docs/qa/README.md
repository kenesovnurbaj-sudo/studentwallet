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
| 8.1 | не пройден: на один и тот же вопрос ассистент дал два противоположных ответа | вручную на сайте |
| 8.2 | пройден частично: ассистент назвал реальные категории, но советы общие | вручную на сайте |
| 10.1 | пройден | `backend/tests/test_erd.py` |
| 10.2 | не пройден: аккаунт нельзя удалить | `backend/tests/test_open_problems.py`, P-1 |

Итого: 17 пройдены, 1 пройден частично (8.2), 2 не пройдены (8.1, 10.2). Подробности, скриншоты и причины: раздел 7.3 документации.

## Usability-тесты (16.12.2026)

Провёл Yersultan Begzhan, 2 участника (студенты 4 курса), задания на телефоне и анкета SUS.

| Участник | SUS |
|---|---|
| P1 | 67.5 |
| P2 | 92.5 |
| Среднее | 80 из 100 |

Найдена одна проблема: выписка Kaspi на русском языке не читается, импорт работает только с английской версией (P-11). Подробности: раздел 7.1 документации.
