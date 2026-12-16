Feature: Additional checks of the main stories

  Scenario: US-1 Password without a digit is rejected
    Given the visitor is on the sign-up form
    When the visitor registers with the password "onlyletters"
    Then the error "Пароль: не короче 8 символов, хотя бы одна буква и одна цифра" is shown

  Scenario: US-1 Student signs in by username and signs out
    Given a registered student "A" who is signed out
    When "A" signs in with the username and the correct password
    Then the home page is open
    When "A" signs out from the profile page
    Then the sign-in form is shown

  Scenario: US-1 One student cannot see or change another student's records
    Given student "A" is signed in
    And student "B" is signed in
    And "A" has an expense of 5000 in "Еда" with the note "Secret"
    When "B" opens the page "История"
    Then "B" does not see the text "Secret"
    And the server answers 403 when "B" tries to delete that expense

  Scenario: US-4 Zero amount is rejected
    Given student "A" is signed in
    When "A" presses Add, types the amount 0 and confirms
    Then the error "Введите сумму больше нуля" is shown

  Scenario: US-4 Student edits a record
    Given student "A" is signed in
    And "A" has an expense of 1000 in "Еда" with the note "Lunch"
    When "A" opens the page "История"
    And "A" changes the amount of the record to 1200
    Then the message "Запись изменена" is shown
    And "A" sees the text "−1 200 ₸"

  Scenario: US-6 Daily limit is the remainder divided by the days left
    Given student "A" is signed in
    And "A" has a monthly budget of 60000
    And "A" has an expense of 12000 in "Еда" with the note "Food"
    When "A" opens the page "Главная"
    Then the daily limit equals 48000 divided by the days left in the month

  Scenario Outline: US-7 Warning for the whole budget
    Given student "A" is signed in
    And "A" has a monthly budget of 10000
    And "A" has an expense of <spent> in "Еда" with the note "Food"
    When "A" opens the page "Главная"
    Then "A" sees the text "<warning>"

    Examples:
      | spent | warning                |
      | 8000  | Пора притормозить      |
      | 10000 | Лимит месяца достигнут |

  Scenario: US-8 Assistant explains when the AI model is offline
    Given student "A" is signed in
    And the AI model is offline
    When "A" asks the assistant a question
    Then the error "WALL·E сейчас недоступен. Попробуйте позже" is shown

  Scenario: US-9 Finished month is compared with the month before
    Given student "A" is signed in
    And "A" spent 20000 two months ago and 25000 last month
    When "A" opens the page "Аналитика"
    And "A" goes to the previous month
    Then "A" sees the text "+25%"

  Scenario: NFR 3.3 Home page opens within 2 seconds
    Given student "A" is signed in
    When "A" reloads the home page
    Then the last records are shown within 2 seconds
