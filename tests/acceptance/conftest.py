"""Acceptance tests: Gherkin scenarios (pytest-bdd) executed in a real browser (Playwright).

Run the backend with EMAIL_CHECK_DELIVERABILITY=0 and the frontend on E2E_BASE_URL first (see README.md).
"""
import os
import uuid

import httpx
import pytest
from playwright.sync_api import sync_playwright

BASE = os.getenv("E2E_BASE_URL", "http://localhost:5173")
PASSWORD = "Student2026"


class Student:
    def __init__(self, browser, name):
        self.name = name
        self.username = f"{name.lower()}{uuid.uuid4().hex[:8]}"
        self.email = f"{self.username}@example.com"
        self.http = httpx.Client(base_url=BASE + "/api", trust_env=False)
        self.ctx = browser.new_context(
            locale="ru-RU", timezone_id="Asia/Almaty", viewport={"width": 1280, "height": 900}, accept_downloads=True
        )
        self.ctx.set_default_timeout(10_000)
        self.ctx.route("**/fonts.g*", lambda r: r.abort())
        self.page = self.ctx.new_page()
        self.page.on("dialog", lambda d: d.accept())

    def register(self):
        r = self.http.post("/auth/register", json=dict(
            email=self.email, username=self.username, full_name=f"Student {self.name}", password=PASSWORD))
        assert r.status_code == 201, r.text

    def token(self):
        r = self.http.post("/auth/login", json=dict(email=self.email, password=PASSWORD))
        self.http.headers["Authorization"] = "Bearer " + r.json()["access_token"]

    def sign_in(self, password=PASSWORD):
        self.page.goto(BASE)
        self.page.get_by_label("Email или @юзернейм").fill("@" + self.username)
        self.page.get_by_label("Пароль").fill(password)
        self.page.get_by_role("button", name="Войти", exact=True).click()

    def category(self, name):
        return next(c["id"] for c in self.http.get("/categories").json() if c["name"] == name)

    def open(self, title):
        # leave and come back, so that the page reloads its data
        self.page.reload()
        self.page.locator(".side-link", has_text=title).click()


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.getenv("E2E_CHROMIUM") or None)
        yield b
        b.close()


@pytest.fixture
def people(browser):
    people = {}
    yield people
    for s in people.values():
        s.ctx.close()


@pytest.fixture
def new_student(browser, people):
    def make(name):
        people[name] = Student(browser, name)
        return people[name]
    return make


@pytest.fixture
def state():
    return {}
