import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useApp } from '../components/AppContext.jsx'
import BudgetHero from '../components/BudgetHero.jsx'
import ExpenseRow from '../components/ExpenseRow.jsx'
import useMonthData from '../components/useMonthData.js'
import { monthISO } from '../format.js'

// Главная: сколько можно потратить сегодня и последние 5 записей.
export default function HomePage() {
  const { categories, version, notifyChanged, openAdd } = useApp()
  const month = monthISO()
  const { summary, error: summaryError } = useMonthData(month, { summary: true })
  const [recent, setRecent] = useState(null) // null = грузится
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .expenses({ limit: 5 })
      .then((items) => {
        setRecent(items)
        setError('')
      })
      .catch((err) => setError(err.message))
  }, [version])

  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))

  return (
    <>
      <h1 className="sr-only">Главная</h1>
      {summaryError && (
        <p className="error banner" role="alert">
          {summaryError}
        </p>
      )}
      <BudgetHero summary={summary} month={month} isCurrent onSaved={notifyChanged} />

      <section className="card">
        <div className="block-head">
          <h2>Последние записи</h2>
          <Link className="link" to="/history">
            Вся история
          </Link>
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : recent === null ? (
          <p className="empty" aria-busy="true">
            Загружаем…
          </p>
        ) : recent.length === 0 ? (
          <div className="empty">
            <p>Записей пока нет.</p>
            <button className="link" type="button" onClick={openAdd}>
              Добавить первую трату
            </button>
          </div>
        ) : (
          <ul className="rows">
            {recent.map((item) => (
              <ExpenseRow key={item.id} item={item} category={byId[item.category_id]} showDate />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
