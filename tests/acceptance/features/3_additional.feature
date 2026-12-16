Feature: Additional functions

  Scenario: US-11 Student filters the history by category
    Given student "A" is signed in
    And "A" has an expense of 700 in "Еда" with the note "Lunch"
    And "A" has an expense of 300 in "Транспорт" with the note "Bus"
    When "A" opens the page "История"
    And "A" filters the history by "Транспорт"
    Then "A" sees the text "Bus"
    And "A" does not see the text "Lunch"

  Scenario: US-12 Own category is created and then deleted safely
    Given student "A" is signed in
    When "A" opens the page "Профиль"
    And "A" creates the category "Coffee"
    Then the message "Категория «Coffee» создана" is shown
    When "A" has an expense of 900 in "Coffee" with the note "Latte"
    And "A" deletes the category "Coffee" and confirms
    And "A" opens the page "История"
    Then the record "Latte" belongs to the category "Другое"

  Scenario: US-13 Income is recorded and does not reduce the budget
    Given student "A" is signed in
    And "A" has a monthly budget of 60000
    When "A" adds an income of 52000 with the note "Scholarship"
    Then the message "Доход добавлен" is shown
    And "A" sees the text "Осталось 60 000 ₸ из 60 000 ₸"
    And "A" sees the text "+52 000 ₸"

  Scenario: US-14 Analytics shows category shares and the daily chart
    Given student "A" is signed in
    And "A" has an expense of 3000 in "Еда" with the note "Food"
    And "A" has an expense of 1000 in "Транспорт" with the note "Bus"
    When "A" opens the page "Аналитика"
    Then the category "Еда" has the share "75%"
    And the category "Транспорт" has the share "25%"
    And the daily chart is displayed

  Scenario: US-15 Student creates a goal and reaches it
    Given student "A" is signed in
    When "A" opens the page "Цели"
    And "A" creates the goal "Laptop" of 10000
    And "A" deposits 4000 to the goal
    Then "A" sees the text "40%, осталось 6 000 ₸"
    When "A" deposits 6000 to the goal
    Then "A" sees the text "Цель достигнута 🎉"

  Scenario: US-16 History is exported to a CSV file that Excel can open
    Given student "A" is signed in
    And "A" has an expense of 1500 in "Еда" with the note "Обед"
    When "A" opens the page "История"
    And "A" downloads the CSV file
    Then the file has a UTF-8 BOM, the header row and the row "Расход;Еда;1500;Обед"

  Scenario: US-17 Friends split a bill and settle up
    Given student "A" is signed in
    And student "B" is signed in
    When "A" sends a friend request to "B" and "B" accepts it
    And "A" adds a shared expense of 3000 with "B"
    Then "A" sees on the friends page "Вам должны 1 500 ₸"
    And "B" sees on the friends page "Вы должны 1 500 ₸"
    When "A" presses Settled and confirms
    Then "A" sees on the friends page "Вы в расчёте"
    And "B" sees on the friends page "Вы в расчёте"

  Scenario: US-18 Bank statement is imported once and never duplicated
    Given student "A" is signed in
    When "A" imports the sample bank statement
    Then the message "Добавлено операций: 6" is shown
    When "A" opens the sample bank statement again
    Then 6 rows are marked "уже загружено"
