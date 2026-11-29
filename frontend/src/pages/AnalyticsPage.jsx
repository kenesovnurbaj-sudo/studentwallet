import { useState } from 'react'
import { api } from '../api.js'
import { daysInMonth, money, todayISO } from '../format.js'
import { useApp } from '../components/AppContext.jsx'
import MonthSwitcher from '../components/MonthSwitcher.jsx'
import useMonthData from '../components/useMonthData.js'

export default function AnalyticsPage() {
  const { month, categories, notifyChanged } = useApp()
  const { expenses, budgets, error } = useMonthData(month, { expenses: true, budgets: true })
  return (
    <>
      <h1 className="page-title">Аналитика</h1>
      <MonthSwitcher />
      {error && <p className="error banner" role="alert">{error}</p>}
      <Analytics
        expenses={expenses}
        categories={categories}
        budgets={budgets}
        month={month}
        onBudgetSaved={notifyChanged}
      />
    </>
  )
}

// Аналитика за месяц (US-11): итоги, траты по категориям с лимитами, траты по дням.
// Всё считается на клиенте из списка записей месяца.
function Analytics({ expenses, categories, budgets, month, onBudgetSaved }) {
  const spentOnly = expenses.filter((e) => e.type === 'expense')
  const totalSpent = spentOnly.reduce((s, e) => s + e.amount, 0)
  const totalIncome = expenses.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0)

  const limits = Object.fromEntries(
    budgets.filter((b) => b.category_id !== null).map((b) => [b.category_id, b.limit_amount]),
  )

  const sums = {}
  for (const e of spentOnly) sums[e.category_id] = (sums[e.category_id] || 0) + e.amount
  // Показываем категории с тратами и категории с заданным лимитом
  const rows = categories
    .filter((c) => sums[c.id] || limits[c.id])
    .map((c) => ({ ...c, spent: sums[c.id] || 0, limit: limits[c.id] }))
    .sort((a, b) => b.spent - a.spent)
  const max = Math.max(1, ...rows.map((r) => Math.max(r.spent, r.limit || 0)))

  const days = daysInMonth(month)
  const byDay = Array(days).fill(0)
  for (const e of spentOnly) byDay[Number(e.spent_at.slice(8, 10)) - 1] += e.amount

  return (
    <section className="block">
      <h2>Аналитика</h2>

      <div className="stats">
        <Stat label="Расходы" value={money(totalSpent)} />
        <Stat label="Доходы" value={money(totalIncome)} tone="plus" />
        <Stat
          label="Баланс"
          value={`${totalIncome - totalSpent >= 0 ? '+' : '−'}${money(Math.abs(totalIncome - totalSpent))}`}
          tone={totalIncome - totalSpent >= 0 ? 'plus' : 'minus'}
        />
      </div>

      {rows.length === 0 ? (
        <p className="empty">Когда появятся траты, здесь будет видно, на что уходят деньги.</p>
      ) : (
        <>
          <h3 className="sub-title">По категориям</h3>
          <ul className="cat-bars">
            {rows.map((r) => (
              <CategoryRow
                key={r.id}
                row={r}
                share={totalSpent ? Math.round((r.spent / totalSpent) * 100) : 0}
                max={max}
                month={month}
                onSaved={onBudgetSaved}
              />
            ))}
          </ul>

          <h3 className="sub-title">По дням</h3>
          <DailyChart byDay={byDay} month={month} />
        </>
      )}
    </section>
  )
}

function Stat({ label, value, tone }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone || ''}`}>{value}</span>
    </div>
  )
}

function CategoryRow({ row, share, max, month, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(row.limit ? String(row.limit) : '')
  const [error, setError] = useState('')

  const percent = row.limit ? (row.spent / row.limit) * 100 : null
  const state = percent === null ? '' : percent >= 100 ? 'bad' : percent >= 80 ? 'warn' : 'ok'

  async function save(e) {
    e.preventDefault()
    const amount = Number(value.replace(',', '.'))
    if (!amount || amount <= 0) {
      setError('Сумма больше нуля')
      return
    }
    try {
      await api.setBudget({ month, limit_amount: amount, category_id: row.id })
      setEditing(false)
      setError('')
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <li className="cat-row">
      <div className="cat-line">
        <span className="cat-name">
          <span aria-hidden="true">{row.icon}</span> {row.name}
          <span className="cat-share">{share}%</span>
        </span>
        <span className="cat-sum">
          {money(row.spent)}
          {row.limit ? <span className="cat-limit"> из {money(row.limit)}</span> : null}
        </span>
      </div>
      <div className="cat-track">
        <div className={`cat-fill ${state}`} style={{ width: `${(row.spent / max) * 100}%` }} />
        {row.limit ? (
          <span className="cat-mark" style={{ left: `${(row.limit / max) * 100}%` }} title="Лимит" />
        ) : null}
      </div>
      {editing ? (
        <form className="limit-form" onSubmit={save}>
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ''))}
            placeholder="Лимит, ₸"
            aria-label={`Лимит на категорию ${row.name}`}
          />
          <button className="secondary small" type="submit">
            Сохранить
          </button>
          <button className="link" type="button" onClick={() => setEditing(false)}>
            Отмена
          </button>
          {error && <span className="error">{error}</span>}
        </form>
      ) : (
        <button className="link tiny" type="button" onClick={() => setEditing(true)}>
          {row.limit ? 'Изменить лимит' : 'Задать лимит'}
        </button>
      )}
      {state === 'warn' && <p className="cat-alert warn">Потрачено больше 80% лимита</p>}
      {state === 'bad' && <p className="cat-alert bad">Лимит категории превышен</p>}
    </li>
  )
}

function DailyChart({ byDay, month }) {
  const max = Math.max(...byDay)
  const today = todayISO()
  const todayIndex = today.startsWith(month) ? Number(today.slice(8, 10)) - 1 : -1
  const W = 100 / byDay.length
  const H = 120
  const peakDay = byDay.indexOf(max) + 1

  return (
    <figure className="daily">
      <svg
        viewBox={`0 0 100 ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Траты по дням. Больше всего ${peakDay}-го числа: ${money(max)}`}
      >
        {byDay.map((v, i) => {
          const h = max ? (v / max) * (H - 4) : 0
          return (
            <rect
              key={i}
              x={i * W + W * 0.15}
              y={H - Math.max(h, v ? 2 : 0.8)}
              width={W * 0.7}
              height={Math.max(h, v ? 2 : 0.8)}
              rx={0.6}
              className={i === todayIndex ? 'today' : v ? '' : 'zero'}
            >
              <title>{`${i + 1}-е: ${money(v)}`}</title>
            </rect>
          )
        })}
      </svg>
      <figcaption className="daily-axis">
        <span>1</span>
        <span>{Math.ceil(byDay.length / 2)}</span>
        <span>{byDay.length}</span>
      </figcaption>
    </figure>
  )
}
