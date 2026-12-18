# StudentWallet

StudentWallet is a web application that helps students control their monthly money. A student sets a budget for the month, records expenses and income, and the app shows one clear number: **how much can be spent today** without running out of money before the end of the month.

**Project 7, practice group 03P, SDU University, 2026**

| | |
|---|---|
| Working system | http://142.93.163.218/ |
| Video presentation | https://youtu.be/CAirjzQRgG0 |
| Project documentation | [docs/Project 7 documentation - 03P.pdf](docs/Project%207%20documentation%20-%2003P.pdf) |
| Team and roles | [TEAM.md](TEAM.md) |

## Team

| Member | Role |
|---|---|
| Nurbay Kengessov | Back end: FastAPI server, authentication, budget calculations, database |
| Madina Abenova | Front end: React website, forms, dashboard, charts, history |
| Yeskendir Yeraly | AI system: LLM chat assistant, AI budget distribution, expense categorization |
| Yersultan Begzhan | QA and testing: test cases, QA test sheets, bug reports, regression testing |
| Aliya Toregeldiyeva | ERD diagram, presentation, project report and documentation |

## Main features

The project covers 18 user stories (US-1 to US-18 in the documentation).

- Registration and sign-in by email or @username, every user sees only own data
- Monthly budget, remainder of the month and safe daily limit
- Expenses and income with categories; editing, deleting, changing the category of several records
- Quick input by phrase: "обед в столовой 2500" fills in the sum, the date and the category
- AI budget plan: proposed limits by category that always add up exactly to the budget
- WALL·E, an AI assistant that answers questions about the budget of the student
- Analytics: spending by category and by day, forecast of the day when the money runs out
- Category limits with warnings at 80% and 100%
- Monthly reports with comparison to the previous month and the top 3 categories
- Savings goals with progress
- Friends and shared bills: exact split, balance with every friend, "Рассчитались"
- Import of a Kaspi Gold statement (PDF in English) without duplicates
- Export to CSV that opens correctly in Excel

The interface is in Russian. It works on a computer and on a phone, with a light and a dark theme.

## Technologies

| Part | Technologies |
|---|---|
| Back end | Python, FastAPI, SQLAlchemy 2, Pydantic 2, SQLite, JWT, bcrypt |
| Front end | React 18, Vite 5, React Router 6, CSS |
| AI | Ollama with the local model qwen2.5:3b. No financial data is sent to commercial AI services. If the model is offline, rules replace it and the rest of the app works |
| Testing | pytest, pytest-bdd (Gherkin), Playwright, Node.js test runner |
| Deployment | Linux server, Nginx, systemd, GitHub Actions |

## Architecture

```
Browser ──► Nginx :80 ──► static files of the React app
                     └──► /api ──► FastAPI ──► SQLite
                                      └──► Ollama (qwen2.5:3b) through an SSH tunnel
```

The ER diagram of the 12 tables is in [docs/erd/erd.png](docs/erd/erd.png). A test checks that it matches the real database.

## Repository structure

```
backend/     FastAPI application, business rules, database models, unit and API tests
frontend/    React application (see frontend/README.md)
tests/       acceptance tests in a real browser (Gherkin) and performance tests
docs/        project documentation, user stories, ERD, QA results, progress report
deploy/      server setup, Nginx configuration, SSH tunnel to the AI model
.github/     GitHub Actions: tests run on every push
```

## Run locally

Back end (Python 3.10 or newer):

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

API documentation: http://127.0.0.1:8000/docs

Front end (Node.js 18 or newer), in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Requests to `/api` go to the back end automatically.

AI functions (optional): install [Ollama](https://ollama.com), run `ollama pull qwen2.5:3b`. Without Ollama everything except the AI answers works.

### Environment variables (optional)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Database address. SQLite by default. PostgreSQL: `postgresql+psycopg2://user:pass@localhost:5432/studentwallet` |
| `SECRET_KEY` | Key for signing JWT. If it is not set, a random key is created in `backend/.secret_key` (ignored by git) |
| `APP_UTC_OFFSET` | Time zone for "today", `5` (Kazakhstan) by default |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Create an administrator at start |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Address and model of the AI, `http://127.0.0.1:11434` and `qwen2.5:3b` by default |
| `CORS_ORIGINS` | Allowed front end addresses, `http://localhost:5173` by default |

Server deployment (Nginx, systemd, SSH tunnel to Ollama): [deploy/DEPLOY.md](deploy/DEPLOY.md), in Russian.

## Testing

| Tests | Result on 16.12.2026 |
|---|---|
| Back end unit and API tests | 151 passed, coverage 95% |
| Front end unit tests | 5 passed |
| Acceptance tests in Chromium | 36 passed |
| QA test cases (20) | 17 passed, 1 partly passed (8.2), 2 failed (8.1, 10.2) |
| Performance | p95 below 500 ms for all measured requests |
| Usability tests (2 participants) | average SUS score 80 of 100 |

```bash
cd backend && pytest
```

All test types and commands: [tests/README.md](tests/README.md). QA results and the mapping of story numbers: [docs/qa/README.md](docs/qa/README.md).

`backend/tests/test_open_problems.py` describes 4 known open problems (P-1 to P-4). They are shown as `xfailed` until they are fixed.

## Known open problems

The full list (P-1 to P-11) and the maintenance plan are in sections 7.5 and 8 of the documentation. The most important:

- A user cannot delete the account (QA test 10.2)
- The answers of the AI assistant are not always stable (QA tests 8.1 and 8.2)
- A Kaspi statement in Russian is not read, only the English version (found in the usability test)
- Sign-in attempts are not limited, and the site works without HTTPS
