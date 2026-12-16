import calendar
import math
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from playwright.sync_api import expect
from pytest_bdd import given, parsers, scenarios, then, when

from conftest import BASE, PASSWORD

scenarios("features")
STATEMENT = Path(__file__).parent / "fixtures" / "kaspi_sample.pdf"


def today() -> date:
    return datetime.now(timezone(timedelta(hours=5))).date()


def flat(text: str) -> str:
    return re.sub(r"\s+", " ", text)


# ---------- account ----------

@given("the visitor is on the sign-up form")
def signup_form(new_student):
    s = new_student("A")
    s.page.goto(BASE)
    s.page.get_by_role("button", name="Нет аккаунта? Зарегистрироваться").click()


def fill_signup(s, password):
    s.page.get_by_label("Имя").fill("Student A")
    s.page.get_by_label("Юзернейм").fill("@" + s.username)
    s.page.get_by_label("Email").fill(s.email)
    s.page.get_by_label("Пароль").fill(password)
    s.page.get_by_role("button", name="Создать аккаунт").click()


@when("the visitor registers with a valid name, username, email and password")
def register_ok(people):
    fill_signup(people["A"], PASSWORD)


@when(parsers.parse('the visitor registers with the password "{password}"'))
def register_bad(people, password):
    fill_signup(people["A"], password)


@given(parsers.parse('a registered student "{n}" who is signed out'))
def registered(new_student, n):
    s = new_student(n)
    s.register()


@given(parsers.parse('student "{n}" is signed in'))
def signed_in(new_student, n):
    s = new_student(n)
    s.register()
    s.token()
    s.sign_in()
    expect(s.page.get_by_text("Последние записи")).to_be_visible()


@when(parsers.parse('"{n}" signs in with the username and the correct password'))
def sign_in(people, n):
    people[n].sign_in()


@when(parsers.parse('"{n}" signs in with a wrong password'))
def sign_in_wrong(people, n):
    people[n].sign_in("WrongPass1")


@when(parsers.parse('"{n}" signs out from the profile page'))
def sign_out(people, n):
    people[n].page.locator(".side-link", has_text="Профиль").click()
    people[n].page.get_by_role("button", name="Выйти из аккаунта").click()


@then("the sign-in form is shown")
def signin_shown(people):
    expect(people["A"].page.get_by_role("heading", name="Войти")).to_be_visible()


@then("the home page is open")
def home_open(people):
    expect(people["A"].page.get_by_text("Последние записи")).to_be_visible()


@then("the profile page shows the chosen username")
def profile_username(people):
    s = people["A"]
    s.page.locator(".side-link", has_text="Профиль").click()
    expect(s.page.locator(".profile-who")).to_contain_text("@" + s.username)


@then(parsers.parse('the server answers 403 when "{n}" tries to delete that expense'))
def foreign_delete(people, state, n):
    assert people[n].http.delete(f"/expenses/{state['expense']}").status_code == 403


# ---------- common ----------

@then(parsers.parse('the error "{text}" is shown'))
def error_shown(people, text):
    expect(people["A"].page.get_by_role("alert")).to_contain_text(text)


@then(parsers.parse('the message "{text}" is shown'))
def toast(people, text):
    expect(people["A"].page.locator(".toast.show")).to_contain_text(text)


@when(parsers.parse('"{n}" opens the page "{title}"'))
def open_page(people, n, title):
    people[n].open(title)


@then(parsers.parse('"{n}" sees the text "{text}"'))
def sees(people, n, text):
    expect(people[n].page.get_by_text(text).first).to_be_visible()


@then(parsers.parse('"{n}" does not see the text "{text}"'))
def not_sees(people, n, text):
    page = people[n].page
    expect(page.get_by_text("Загружаем записи")).to_have_count(0)
    expect(page.get_by_text(text)).to_have_count(0)


# ---------- records ----------

@given(parsers.parse('"{n}" has an expense of {amount:d} in "{cat}" with the note "{note}"'))
@when(parsers.parse('"{n}" has an expense of {amount:d} in "{cat}" with the note "{note}"'))
def has_expense(people, state, n, amount, cat, note):
    s = people[n]
    r = s.http.post("/expenses", json=dict(
        amount=amount, category_id=s.category(cat), note=note, spent_at=today().isoformat()))
    assert r.status_code == 201, r.text
    state["expense"] = r.json()["id"]


@when(parsers.parse('"{n}" presses Add, types the amount {amount:d} and confirms'))
def add_expense(people, n, amount):
    p = people[n].page
    p.locator(".add-side").click()
    p.get_by_label("Сумма, ₸").fill(str(amount))
    p.locator(".expense-form button[type=submit]").click()


@then(parsers.parse('the latest record on the home page is "{amount}"'))
def latest(people, amount):
    expect(people["A"].page.locator(".rows .row-item").first).to_contain_text(amount)


@when(parsers.parse('"{n}" changes the amount of the record to {amount:d}'))
def edit_record(people, n, amount):
    p = people[n].page
    p.get_by_title("Изменить").first.click()
    p.get_by_label("Сумма, ₸").fill(str(amount))
    p.get_by_role("button", name="Сохранить").click()


@when(parsers.parse('"{n}" deletes the record and confirms'))
def delete_record(people, n):
    people[n].page.get_by_title("Удалить").first.click()


@when(parsers.parse('"{n}" filters the history by "{cat}"'))
def filter_history(people, n, cat):
    sel = people[n].page.get_by_label("Фильтр по категории")
    sel.select_option(str(people[n].category(cat)))


@when(parsers.parse('"{n}" creates the category "{cat}"'))
def create_category(people, n, cat):
    p = people[n].page
    p.get_by_role("button", name="+ Новая категория").click()
    p.get_by_label("Название новой категории").fill(cat)
    p.get_by_role("button", name="Создать").click()


@when(parsers.parse('"{n}" deletes the category "{cat}" and confirms'))
def delete_category(people, n, cat):
    p = people[n].page
    p.get_by_label(f"Удалить категорию «{cat}»").click()
    expect(p.get_by_text("Своих категорий пока нет")).to_be_visible()


@then(parsers.parse('the record "{note}" belongs to the category "{cat}"'))
def record_category(people, note, cat):
    expect(people["A"].page.locator(".row-item", has_text=note)).to_contain_text(cat)


@when(parsers.parse('"{n}" adds an income of {amount:d} with the note "{note}"'))
def add_income(people, n, amount, note):
    p = people[n].page
    p.reload()
    p.locator(".add-side").click()
    p.get_by_role("button", name="Доход", exact=True).click()
    p.get_by_label("Сумма, ₸").fill(str(amount))
    p.get_by_label("Комментарий").fill(note)
    p.locator(".expense-form button[type=submit]").click()


@when(parsers.parse('"{n}" downloads the CSV file'))
def download_csv(people, state, n):
    p = people[n].page
    with p.expect_download() as d:
        p.get_by_role("button", name="Скачать CSV").click()
    state["csv"] = Path(d.value.path()).read_bytes()


@then(parsers.parse('the file has a UTF-8 BOM, the header row and the row "{row}"'))
def csv_ok(state, row):
    assert state["csv"].startswith(b"\xef\xbb\xbf")
    lines = state["csv"].decode("utf-8-sig").splitlines()
    assert lines[0] == "Дата;Тип;Категория;Сумма;Комментарий"
    assert lines[1] == f"{today().isoformat()};{row}"


# ---------- budget ----------

@given(parsers.parse('"{n}" has a monthly budget of {amount:d}'))
def has_budget(people, n, amount):
    r = people[n].http.put("/budgets", json=dict(month=today().strftime("%Y-%m"), limit_amount=amount))
    assert r.status_code == 200, r.text


@when(parsers.parse('"{n}" sets the monthly budget to "{value}" on the home page'))
def set_budget(people, n, value):
    p = people[n].page
    p.get_by_label("Лимит на месяц, ₸").fill(value)
    p.get_by_role("button", name="Сохранить бюджет").click()


@then(parsers.parse('no budget is saved for "{n}"'))
def no_budget(people, n):
    people[n].page.wait_for_timeout(700)
    assert people[n].http.get("/budgets").json() == []


@given(parsers.parse('"{n}" has a limit of {amount:d} for "{cat}"'))
def category_limit(people, n, amount, cat):
    s = people[n]
    r = s.http.put("/budgets", json=dict(
        month=today().strftime("%Y-%m"), limit_amount=amount, category_id=s.category(cat)))
    assert r.status_code == 200, r.text


@then(parsers.parse('the remaining balance of "{cat}" is {rest:d}'))
def category_rest(people, cat, rest):
    a = people["A"]
    expect(a.page.locator(".toast.show")).to_be_visible()
    row = next(c for c in a.http.get("/budget/categories").json() if c["category"] == cat)
    assert row["remaining"] == rest
    a.page.locator(".side-link", has_text="Главная").click()


def limit_row(people, cat):
    card = people["A"].page.locator("section.card", has_text="Лимиты по категориям")
    return card.locator(".cat-row", has_text=cat)


@then(parsers.parse('the limit of "{cat}" has a progress bar with "{percent}"'))
def limit_percent(people, cat, percent):
    expect(limit_row(people, cat)).to_contain_text(percent)
    expect(limit_row(people, cat).get_by_role("progressbar")).to_be_visible()


@then(parsers.parse('the progress bar of "{cat}" is red'))
def red_bar(people, cat):
    expect(limit_row(people, cat).locator(".cat-fill.bad")).to_have_css("background-color", "rgb(255, 93, 108)")


@then(parsers.parse("the sum of the category limits of \"{n}\" equals {total:d}"))
def limits_sum(people, n, total):
    expect(people[n].page.locator(".toast.show")).to_contain_text("Лимиты сохранены")
    rows = people[n].http.get("/budgets").json()
    assert sum(b["limit_amount"] for b in rows if b["category_id"] is not None) == total


@given(parsers.parse('"{n}" has spent so much that the money runs out before the end of the month'))
def fast_spending(people, state, n):
    t = today()
    if t.day < 3:

        pytest.skip("the forecast starts on the third day of the month")
    state["day"] = min(t.day + 4, calendar.monthrange(t.year, t.month)[1] - 1)
    spent = math.ceil(150000 * t.day / state["day"])  # average per day that ends the budget on that day
    s = people[n]
    s.http.post("/expenses", json=dict(amount=spent, category_id=s.category("Еда"), spent_at=t.isoformat()))


@then("the forecast names the correct run-out day")
def run_out_day(people, state):
    expect(people["A"].page.locator(".forecast-msg").first).to_contain_text(f"бюджет закончится {state['day']} ")


@given(parsers.parse('"{n}" had a budget of {b:d} last month and spent {x:d} in "{c1}", {y:d} in "{c2}" and {z:d} in "{c3}"'))
def last_month(people, n, b, x, c1, y, c2, z, c3):
    s = people[n]
    d = today().replace(day=1) - timedelta(days=1)
    s.http.put("/budgets", json=dict(month=d.strftime("%Y-%m"), limit_amount=b))
    for amount, cat in ((x, c1), (y, c2), (z, c3)):
        r = s.http.post("/expenses", json=dict(amount=amount, category_id=s.category(cat), spent_at=d.isoformat()))
        assert r.status_code == 201, r.text


@then(parsers.parse('the report shows the budget "{b}", spent "{s}", saved "{v}" and {k:d} top categories'))
def month_report(people, b, s, v, k):
    report = people["A"].page.get_by_label("Итог месяца")
    for text in (b, s, v):
        expect(report).to_contain_text(text)
    for cat in ("Еда", "Жильё", "Транспорт")[:k]:
        expect(report).to_contain_text(cat)


@when(parsers.parse('"{n}" confirms the form'))
def confirm_form(people, n):
    people[n].page.locator(".expense-form button[type=submit]").click()


@then(parsers.parse('"{n}" has no records'))
def no_records(people, n):
    assert people[n].http.get("/expenses").json() == []


@then(parsers.parse("the daily limit equals {rest:d} divided by the days left in the month"))
def daily_limit(people, rest):
    t = today()
    days = calendar.monthrange(t.year, t.month)[1] - t.day + 1
    hero = people["A"].page.locator(".hero-number")
    expect(hero).to_be_visible()
    shown = float(re.sub(r"[^\d,]", "", hero.inner_text()).replace(",", "."))
    assert abs(shown - rest / days) < 0.01


@then(parsers.parse('the category "{cat}" has the share "{share}"'))
def share(people, cat, share):
    expect(people["A"].page.locator(".cat-row", has_text=cat).first).to_contain_text(share)


@then("the daily chart is displayed")
def chart(people):
    expect(people["A"].page.locator(".daily svg")).to_be_visible()


# ---------- goals and friends ----------

@when(parsers.parse('"{n}" creates the goal "{title}" of {amount:d}'))
def create_goal(people, n, title, amount):
    p = people[n].page
    p.get_by_role("button", name="+ Новая цель").click()
    p.get_by_label("Название").fill(title)
    p.get_by_label("Сколько нужно накопить, ₸").fill(str(amount))
    p.get_by_role("button", name="Создать").click()


@when(parsers.parse('"{n}" deposits {amount:d} to the goal'))
def deposit(people, n, amount):
    p = people[n].page
    p.get_by_role("button", name="Пополнить").click()
    p.get_by_placeholder("Сумма, ₸").fill(str(amount))
    p.locator(".goal-deposit button").click()


@when(parsers.parse('"{a}" sends a friend request to "{b}" and "{b2}" accepts it'))
def befriend(people, a, b, b2):
    people[a].open("Друзья")
    people[a].page.get_by_placeholder("@юзернейм или email друга").fill("@" + people[b].username)
    people[a].page.get_by_role("button", name="Добавить", exact=True).last.click()
    expect(people[a].page.locator(".toast.show")).to_contain_text("Заявка отправлена")
    people[b].open("Друзья")
    people[b].page.get_by_role("button", name="Принять").click()
    expect(people[b].page.locator(".toast.show")).to_contain_text("Заявка принята")


@when(parsers.parse('"{a}" adds a shared expense of {amount:d} with "{b}"'))
def shared(people, a, amount, b):
    people[a].open("Друзья")
    p = people[a].page
    p.get_by_role("button", name="+ Общая трата").click()
    p.get_by_label("Сумма, ₸").fill(str(amount))
    p.get_by_role("button", name="Добавить общую трату").click()
    expect(p.locator(".toast.show")).to_contain_text("Общая трата добавлена")


@then(parsers.parse('"{n}" sees on the friends page "{text}"'))
def friends_text(people, n, text):
    people[n].open("Друзья")
    expect(people[n].page.locator(".row-item", has_text=text).first).to_be_visible()


@when(parsers.parse('"{n}" presses Settled and confirms'))
def settle(people, n):
    people[n].page.get_by_role("button", name="Рассчитались").click()
    expect(people[n].page.locator(".toast.show")).to_contain_text("Долги закрыты")


# ---------- smart features ----------

@when(parsers.parse('"{n}" types the phrase "{phrase}" into quick add'))
def quick_add(people, n, phrase):
    p = people[n].page
    p.locator(".add-side").click()
    p.locator("#quick-add").fill(phrase)
    p.get_by_role("button", name="Заполнить").click()


@then(parsers.parse('the form is filled with the amount "{amount}" and the category "{cat}"'))
def form_filled(people, amount, cat):
    p = people["A"].page
    expect(p.get_by_label("Сумма, ₸")).to_have_value(amount)
    expect(p.locator(".chip.on").first).to_contain_text(cat)


@when(parsers.parse('"{n}" asks for a budget split of "{total}"'))
def ask_split(people, n, total):
    p = people[n].page
    p.get_by_role("button", name=re.compile("Распределить с ИИ")).click()
    expect(p.get_by_text(f"Распределено {total} ₸ из {total} ₸")).to_be_visible(timeout=120_000)


@when(parsers.parse('"{n}" asks for a budget split of "{total}" and applies it'))
def apply_split(people, n, total):
    ask_split(people, n, total)
    people[n].page.get_by_role("button", name="Применить").click()


def open_statement(people, n):
    people[n].open("История")
    p = people[n].page
    p.get_by_role("button", name="Импорт выписки").click()
    p.locator("input[type=file]").set_input_files(STATEMENT)
    expect(p.locator(".import-table")).to_be_visible()


@when(parsers.parse('"{n}" imports the sample bank statement'))
def import_statement(people, n):
    open_statement(people, n)
    people[n].page.get_by_role("button", name=re.compile(r"Импортировать \(")).click()


@when(parsers.parse('"{n}" opens the sample bank statement again'))
def reopen_statement(people, n):
    open_statement(people, n)


@then(parsers.parse('{count:d} rows are marked "{mark}"'))
def marked(people, count, mark):
    expect(people["A"].page.locator(".tag-note", has_text=mark)).to_have_count(count)


@given(parsers.parse('"{n}" spent {a:d} two months ago and {b:d} last month'))
def past_months(people, n, a, b):
    s = people[n]
    last = today().replace(day=1) - timedelta(days=1)
    before = last.replace(day=1) - timedelta(days=1)
    for d, amount in ((before, a), (last, b)):
        r = s.http.post("/expenses", json=dict(amount=amount, category_id=s.category("Еда"), spent_at=d.isoformat()))
        assert r.status_code == 201, r.text


@when(parsers.parse('"{n}" goes to the previous month'))
def prev_month(people, n):
    people[n].page.get_by_label("Предыдущий месяц").click()


@given("the AI model is offline")
def ai_offline():
    """The test environment runs without Ollama, so the assistant endpoint answers 503."""


@when(parsers.parse('"{n}" asks the assistant a question'))
def ask(people, n):
    p = people[n].page
    p.locator(".ask-side").click()
    p.get_by_role("button", name="На чём я могу сэкономить?").click()

# ---------- non-functional requirements ----------

@when(parsers.parse('"{n}" reloads the home page'))
def reload_home(people, state, n):
    start = time.perf_counter()
    people[n].page.goto(BASE)
    expect(people[n].page.get_by_text("Последние записи")).to_be_visible()
    expect(people[n].page.get_by_text("Загружаем")).to_have_count(0)
    state["load"] = time.perf_counter() - start


@then(parsers.parse("the last records are shown within {seconds:d} seconds"))
def fast_enough(state, seconds):
    print(f"home page: {state['load']:.2f} s")
    assert state["load"] < seconds
