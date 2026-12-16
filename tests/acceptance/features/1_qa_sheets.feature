Feature: QA test sheets of stories 1 to 9

  Scenario: QA 1.1 Successful registration
    Given the visitor is on the sign-up form
    When the visitor registers with a valid name, username, email and password
    Then the home page is open
    And the profile page shows the chosen username

  Scenario: QA 1.2 Login with wrong password
    Given a registered student "A" who is signed out
    When "A" signs in with a wrong password
    Then the error "Неверный email или пароль" is shown
    And the sign-in form is shown

  Scenario: QA 2.1 Enter a valid budget
    Given student "A" is signed in
    When "A" sets the monthly budget to "150000" on the home page
    Then "A" sees the text "Осталось 150 000 ₸ из 150 000 ₸"

  Scenario Outline: QA 2.2 Enter an invalid budget
    Given student "A" is signed in
    When "A" sets the monthly budget to "<value>" on the home page
    Then no budget is saved for "A"

    Examples:
      | value |
      | -5000 |
      | 0     |

  Scenario: QA 3.1 Get a budget plan
    Given student "A" is signed in
    And "A" has a monthly budget of 150000
    When "A" opens the page "Аналитика"
    And "A" asks for a budget split of "150 000" and applies it
    Then the sum of the category limits of "A" equals 150000

  Scenario: QA 3.2 AI service is unavailable
    Given student "A" is signed in
    And the AI model is offline
    And "A" has a monthly budget of 150000
    When "A" opens the page "Аналитика"
    And "A" asks for a budget split of "150 000"
    Then "A" sees the text "ИИ сейчас недоступен, поэтому показано типичное распределение"

  Scenario: QA 4.1 Add a valid expense
    Given student "A" is signed in
    And "A" has a limit of 30000 for "Еда"
    When "A" presses Add, types the amount 2500 and confirms
    Then the remaining balance of "Еда" is 27500
    And the latest record on the home page is "2 500 ₸"

  Scenario: QA 4.2 Delete an expense
    Given student "A" is signed in
    And "A" has a limit of 30000 for "Еда"
    And "A" has an expense of 2500 in "Еда" with the note "Lunch"
    When "A" opens the page "История"
    And "A" deletes the record and confirms
    Then the message "Запись удалена" is shown
    And the remaining balance of "Еда" is 30000

  Scenario: QA 5.1 Text is recognized
    Given student "A" is signed in
    When "A" types the phrase "taxi 1200" into quick add
    Then the form is filled with the amount "1200" and the category "Транспорт"
    When "A" confirms the form
    Then the message "Трата добавлена" is shown

  Scenario: QA 5.2 Amount is missing
    Given student "A" is signed in
    When "A" types the phrase "bought something" into quick add
    Then the error "Не нашёл сумму" is shown
    And "A" has no records

  Scenario: QA 6.1 View balance
    Given student "A" is signed in
    And "A" has a monthly budget of 150000
    And "A" has a limit of 80000 for "Еда"
    And "A" has an expense of 60000 in "Еда" with the note "Food"
    When "A" opens the page "Главная"
    Then "A" sees the text "Потрачено 60 000 ₸"
    And "A" sees the text "Осталось 90 000 ₸"
    When "A" opens the page "Аналитика"
    Then the limit of "Еда" has a progress bar with "75%"

  Scenario: QA 6.2 Category over limit
    Given student "A" is signed in
    And "A" has a limit of 10000 for "Развлечения"
    And "A" has an expense of 12000 in "Развлечения" with the note "Fun"
    When "A" opens the page "Аналитика"
    Then the progress bar of "Развлечения" is red
    And "A" sees the text "Лимит превышен на 2 000 ₸"

  Scenario: QA 7.1 Category reaches 80%
    Given student "A" is signed in
    And "A" has a limit of 40000 for "Еда"
    And "A" has an expense of 31000 in "Еда" with the note "Food"
    When "A" presses Add, types the amount 1500 and confirms
    And "A" opens the page "Аналитика"
    Then the limit of "Еда" has a progress bar with "81%"
    And "A" sees the text "Потрачено больше 80% лимита"

  Scenario: QA 7.2 Run-out forecast
    Given student "A" is signed in
    And "A" has a monthly budget of 150000
    And "A" has spent so much that the money runs out before the end of the month
    When "A" opens the page "Аналитика"
    Then the forecast names the correct run-out day

  Scenario: QA 9.1 View last month
    Given student "A" is signed in
    And "A" had a budget of 100000 last month and spent 40000 in "Еда", 20000 in "Жильё" and 5000 in "Транспорт"
    When "A" opens the page "Аналитика"
    And "A" goes to the previous month
    Then the report shows the budget "100 000 ₸", spent "65 000 ₸", saved "35 000 ₸" and 3 top categories

  Scenario: QA 9.2 No history
    Given student "A" is signed in
    When "A" opens the page "История"
    And "A" goes to the previous month
    Then "A" sees the text "За этот месяц записей нет"
