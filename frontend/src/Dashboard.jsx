import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { capitalize, monthBounds, monthISO, monthTitle, shiftMonth } from './format.js'
import Hero from './Hero.jsx'
import ExpenseForm from './ExpenseForm.jsx'
import Analytics from './Analytics.jsx'
import ExpenseList from './ExpenseList.jsx'

export default function Dashboard({ user, onLogout }) {
  const currentMonth = monthISO()
  const [month, setMonth] = useState(currentMonth)
  const [categories, setCategories] = useState([])
  const [expenses, setExpenses] = useState([])
  const [budgets, setBudgets] = useState([])
  const [summary, setSummary] = useState(undefined) // undefined = грузится, null = бюджет не задан
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')

  const isCurrent = month === currentMonth

  const loadCategories = useCallback(
    () => api.categories().then(setCategories).catch((err) => setError(err.message)),
    [],
  )

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.summary(month))
    } catch (err) {
      if (err.status === 404) setSummary(null)
      else setError(err.message)
    }
  }, [month])

  const loadBudgets = useCallback(async () => {
    try {
      setBudgets(await api.budgets(month))
    } catch (err) {
      setError(err.message)
    }
  }, [month])

  // Берём все записи месяца одним запросом: фильтр по категории и аналитика считаются на клиенте
  const loadExpenses = useCallback(async () => {
    const [from, to] = monthBounds(month)
    try {
      setExpenses(await api.expenses({ date_from: from, date_to: to }))
    } catch (err) {
      setError(err.message)
    }
  }, [month])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  useEffect(() => {
    setSummary(undefined)
    loadSummary()
    loadBudgets()
    loadExpenses()
  }, [loadSummary, loadBudgets, loadExpenses])

  const refresh = () => {
    setError('')
    loadSummary()
    loadExpenses()
  }

  const refreshBudgets = () => {
    loadSummary()
    loadBudgets()
  }

  return (
    <div className="page">
      <header className="topbar">
        <span className="wordmark small">StudentWallet</span>
        <span className="who">
          <span className="who-name">{user.full_name || user.email}</span>
          <button className="link" type="button" onClick={onLogout}>
            Выйти
          </button>
        </span>
      </header>

      <nav className="month-nav" aria-label="Выбор месяца">
        <button
          className="icon-btn"
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          aria-label="Предыдущий месяц"
        >
          ‹
        </button>
        <span className="month-name" aria-live="polite">
          {capitalize(monthTitle(month))}
        </span>
        <button
          className="icon-btn"
          type="button"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={isCurrent}
          aria-label="Следующий месяц"
        >
          ›
        </button>
        {!isCurrent && (
          <button className="link" type="button" onClick={() => setMonth(currentMonth)}>
            Сегодня
          </button>
        )}
      </nav>

      <main className="layout">
        {error && (
          <p className="error banner" role="alert">
            {error}
          </p>
        )}

        <div className="col-main">
          <Hero key={month} summary={summary} month={month} isCurrent={isCurrent} onSaved={refreshBudgets} />

          <section className="block card">
            <h2>Новая запись</h2>
            <ExpenseForm
              key={month}
              categories={categories}
              defaultDate={isCurrent ? undefined : monthBounds(month)[1]}
              onSaved={refresh}
              onCategoryCreated={loadCategories}
            />
          </section>

          <ExpenseList
            key={month}
            expenses={expenses}
            categories={categories}
            month={month}
            filter={filter}
            onFilter={setFilter}
            onChanged={refresh}
          />
        </div>

        <aside className="col-side">
          <Analytics
            expenses={expenses}
            categories={categories}
            budgets={budgets}
            month={month}
            onBudgetSaved={refreshBudgets}
          />
        </aside>
      </main>
    </div>
  )
}
