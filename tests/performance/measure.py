"""Response time of the main API operations.

Start the backend on a separate database, then run: python tests/performance/measure.py [base_url]
The script creates one user with 200 expenses and prints the average, the 95th percentile and the maximum.
"""
import statistics
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
LIMIT_MS = 500  # requirement 3.3

http = httpx.Client(base_url=BASE + "/api", trust_env=False, timeout=30)
name = "perf" + uuid.uuid4().hex[:8]
login = {"email": f"{name}@example.com", "password": "Student2026"}
today = datetime.now(timezone(timedelta(hours=5))).date()


def call(method, path, body=None) -> float:
    start = time.perf_counter()
    r = http.request(method, path, json=body)
    r.raise_for_status()
    return (time.perf_counter() - start) * 1000


def report(title, times) -> bool:
    times = sorted(times)
    p95 = times[int(len(times) * 0.95) - 1]
    print(f"{title:<48}{len(times):>6}{statistics.mean(times):>9.1f}{p95:>9.1f}{times[-1]:>9.1f}")
    return p95 <= LIMIT_MS


call("POST", "/auth/register", {**login, "username": name})
http.headers["Authorization"] = "Bearer " + http.post("/auth/login", json=login).json()["access_token"]
category = http.get("/categories").json()[0]["id"]
for i in range(200):
    call("POST", "/expenses", {"amount": 100 + i, "category_id": category})
call("PUT", "/budgets", {"month": today.strftime("%Y-%m"), "limit_amount": 60000})

print(f"{'operation':<48}{'n':>6}{'avg ms':>9}{'p95 ms':>9}{'max ms':>9}")
ok = [
    report("GET /api/expenses (200 records)", [call("GET", "/expenses") for _ in range(100)]),
    report("POST /api/expenses", [call("POST", "/expenses", {"amount": 5, "category_id": category}) for _ in range(100)]),
    report("GET /api/budget/summary", [call("GET", "/budget/summary") for _ in range(100)]),
    report("GET /api/budget/categories", [call("GET", "/budget/categories") for _ in range(100)]),
    report("POST /api/auth/login", [call("POST", "/auth/login", login) for _ in range(30)]),
]
with ThreadPoolExecutor(20) as pool:
    ok.append(report("GET /api/budget/summary, 20 parallel clients", list(pool.map(lambda _: call("GET", "/budget/summary"), range(400)))))
sys.exit(0 if all(ok) else 1)
