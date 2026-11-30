import { useState } from 'react'
import { api } from '../api.js'
import { daysInMonth, money, monthISO, todayISO } from '../format.js'
import { useApp } from '../components/AppContext.jsx'
import BudgetSplit from '../components/BudgetSplit.jsx'
import ForecastCard from '../components/ForecastCard.jsx'
import MonthlyReportCard from '../components/MonthlyReportCard.jsx'
import MonthSwitcher from '../components/MonthSwitcher.jsx'
import useMonthData from '../components/useMonthData.js'

// Аналитика за месяц (US-11): итоги, расходы по категориям, график по дням,
// лимиты по категориям с предупреждениями на 80% и 100% (US-8, US-10).
// Всё считается на клиенте из списка записей месяца.
export default function AnalyticsPage() {
  const { month, categories, notifyChanged, toast } = useApp()
  const { expenses, budgets, loading, error } = useMonthData(month, { expenses: true, budgets: true })
  const [splitOpen, setSplitOpen] = useState(false)
  const hasOverall = budgets.some((b) => b.category_id === null)

  const spentOnly = expenses.filter((e) => e.type === 'expense')
  const totalSpent = spentOnly.reduce((s, e) => s + e.amount, 0)
  const totalIncome = expenses.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0)
  const balance = totalIncome - totalSpent

  const sums = {}
  for (const e of spentOnly) sums[e.category_id] = (sums[e.category_id] || 0) + e.amount

  const shares = categories
    .filter((c) => sums[c.id])
    .map((c) => ({ ...c, spent: sums[c.id] }))
    .sort((a, b) => b.spent - a.spent)

  const byDay = Array(daysInMonth(month)).fill(0)
  for (const e of spentOnly) byDay[Number(e.spent_at.slice(8, 10)) - 1] += e.amount

  const limits = budgets
    .filter((b) => b.category_id !== null)
    .map((b) => {
      const cat = categories.find((c) => c.id === b.category_id)
      return cat ? { ...cat, limit: b.limit_amount, spent: sums[cat.id] || 0 } : null
    })
    .filter(Boolean)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)

  function limitSaved() {
    notifyChanged()
    toast('Лимит сохранён')
  }

  return (
    <>
      <h1 className="page-title">Аналитика</h1>
      <MonthSwitcher />
      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="empty" aria-busy="true">
          Считаем…
        </p>
      ) : (
        <div className="analytics">
          <div className="stats">
            <Stat label="Расходы" value={money(totalSpent)} />
            <Stat label="Доходы" value={money(totalIncome)} tone="plus" />
            <Stat
              label="Баланс"
              value={`${balance > 0 ? '+' : balance < 0 ? '−' : ''}${money(Math.abs(balance))}`}
              tone={balance > 0 ? 'plus' : balance < 0 ? 'minus' : ''}
            />
          </div>

          {month === monthISO() ? <ForecastCard month={month} /> : <MonthlyReportCard month={month} />}

          <section className="card">
            <h2>Расходы по категориям</h2>
            {shares.length === 0 ? (
              <p className="empty">В этом месяце расходов нет.</p>
            ) : (
              <ul className="cat-bars">
                {shares.map((r) => {
                  const share = Math.round((r.spent / totalSpent) * 100)
                  return (
                    <li key={r.id} className="cat-row">
                      <div className="cat-line">
                        <span className="cat-name">
                          <span aria-hidden="true">{r.icon}</span> {r.name}
                          <span className="cat-share">{share}%</span>
                        </span>
                        <span className="cat-sum">{money(r.spent)}</span>
                      </div>
                      <div className="cat-track">
                        <div className="cat-fill" style={{ width: `${(r.spent / shares[0].spent) * 100}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>По дням</h2>
            {spentOnly.length === 0 ? (
              <p className="empty">Нет данных для графика.</p>
            ) : (
              <DailyChart byDay={byDay} month={month} />
            )}
          </section>

          <section className="card">
            <div className="block-head">
              <h2>Лимиты по категориям</h2>
              {hasOverall && (
                <button className="secondary small" type="button" onClick={() => setSplitOpen(true)}>
                  ✨ Распределить с ИИ
                </button>
              )}
            </div>
            {limits.length === 0 && (
              <p className="empty">
                Задайте лимит на категорию, и здесь появится предупреждение, когда потрачено 80% и 100%.
              </p>
            )}
            <ul className="cat-bars">
              {limits.map((r) => (
                <LimitRow key={r.id} row={r} month={month} onSaved={limitSaved} />
              ))}
            </ul>
            <LimitAdder
              month={month}
              categories={categories.filter((c) => !limits.some((l) => l.id === c.id))}
              onSaved={limitSaved}
            />
          </section>
        </div>
      )}

      {splitOpen && (
        <BudgetSplit
          month={month}
          onClose={() => setSplitOpen(false)}
          onSaved={(text) => {
            setSplitOpen(false)
            notifyChanged()
            toast(text)
          }}
        />
      )}
    </>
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

const parseAmount = (v) => Number(String(v).replace(',', '.'))

function LimitRow({ row, month, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(row.limit))
  const [error, setError] = useState('')

  const percent = (row.spent / row.limit) * 100
  const state = percent >= 100 ? 'bad' : percent >= 80 ? 'warn' : 'ok'

  async function save(e) {
    e.preventDefault()
    const amount = parseAmount(value)
    if (!amount || amount <= 0) {
      setError('Введите сумму больше нуля')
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
          <span className="cat-share">{Math.round(percent)}%</span>
        </span>
        <span className="cat-sum">
          {money(row.spent)}
          <span className="cat-limit"> из {money(row.limit)}</span>
        </span>
      </div>
      <div
        className="cat-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(percent))}
        aria-label={`Лимит «${row.name}»`}
      >
        <div className={`cat-fill ${state}`} style={{ width: `${Math.min(percent, 100)}%` }} />
        <span className="cat-mark" style={{ left: '80%' }} aria-hidden="true" />
      </div>
      {state === 'warn' && <p className="cat-alert warn">Потрачено больше 80% лимита</p>}
      {state === 'bad' && (
        <p className="cat-alert bad">
          Лимит превышен{row.spent > row.limit ? ` на ${money(row.spent - row.limit)}` : ''}
        </p>
      )}
      {editing ? (
        <form className="limit-form" onSubmit={save}>
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ''))}
            aria-label={`Новый лимит на категорию ${row.name}`}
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
          Изменить лимит
        </button>
      )}
    </li>
  )
}

function LimitAdder({ month, categories, onSaved }) {
  const [categoryId, setCategoryId] = useState('')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!categories.length) return null

  async function save(e) {
    e.preventDefault()
    const amount = parseAmount(value)
    if (!categoryId) {
      setError('Выберите категорию')
      return
    }
    if (!amount || amount <= 0) {
      setError('Введите сумму больше нуля')
      return
    }
    setBusy(true)
    try {
      await api.setBudget({ month, limit_amount: amount, category_id: Number(categoryId) })
      setCategoryId('')
      setValue('')
      setError('')
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="limit-adder" onSubmit={save}>
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Категория">
        <option value="">Категория…</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.icon} {c.name}
          </option>
        ))}
      </select>
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ''))}
        placeholder="Лимит, ₸"
        aria-label="Лимит, ₸"
      />
      <button className="secondary" type="submit" disabled={busy}>
        Задать лимит
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

function DailyChart({ byDay, month }) {
  const max = Math.max(...byDay)
  const today = todayISO()
  const todayIndex = today.startsWith(month) ? Number(today.slice(8, 10)) - 1 : -1
  const W = 100 / byDay.length
  const H = 120
  const peakDay = byDay.indexOf(max) + 1
  const activeDays = byDay.filter(Boolean).length
  const avg = activeDays ? byDay.reduce((a, b) => a + b, 0) / activeDays : 0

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
          const height = Math.max(h, v ? 2 : 0.8)
          return (
            <rect
              key={i}
              x={i * W + W * 0.15}
              y={H - height}
              width={W * 0.7}
              height={height}
              rx={0.6}
              className={i === todayIndex ? 'today' : v ? '' : 'zero'}
            >
              <title>{`${i + 1}-е: ${money(v)}`}</title>
            </rect>
          )
        })}
      </svg>
      <div className="daily-axis" aria-hidden="true">
        <span>1</span>
        <span>{Math.ceil(byDay.length / 2)}</span>
        <span>{byDay.length}</span>
      </div>
      <figcaption className="daily-note">
        Больше всего {peakDay}-го: {money(max)}. В среднем {money(Math.round(avg))} в день с тратами.
      </figcaption>
    </figure>
  )
}
