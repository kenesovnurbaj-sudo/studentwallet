import { useState } from 'react'
import { api } from './api.js'
import { downloadCSV, money, shortDate } from './format.js'
import ExpenseForm from './ExpenseForm.jsx'

const PAGE = 12

export default function ExpenseList({ expenses, categories, month, filter, onFilter, onChanged }) {
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(PAGE)
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))

  const visible = filter ? expenses.filter((e) => String(e.category_id) === filter) : expenses

  async function remove(item) {
    const name = item.note || (byId[item.category_id] && byId[item.category_id].name) || 'запись'
    if (!window.confirm(`Удалить «${name}» на ${money(item.amount)}?`)) return
    setError('')
    try {
      await api.deleteExpense(item.id)
      onChanged()
    } catch (err) {
      setError(err.message)
    }
  }

  function exportCSV() {
    const rows = [['Дата', 'Тип', 'Категория', 'Сумма', 'Комментарий', 'Источник']]
    for (const e of visible) {
      rows.push([
        e.spent_at,
        e.type === 'income' ? 'Доход' : 'Расход',
        byId[e.category_id]?.name ?? '',
        String(e.amount).replace('.', ','),
        e.note,
        e.source === 'siri' ? 'Siri' : 'Веб',
      ])
    }
    downloadCSV(`studentwallet-${month}.csv`, rows)
  }

  // Группировка по дням: так историю легче читать
  const groups = []
  for (const item of visible.slice(0, shown)) {
    const last = groups[groups.length - 1]
    if (last && last.date === item.spent_at) last.items.push(item)
    else groups.push({ date: item.spent_at, items: [item] })
  }

  return (
    <section className="block">
      <div className="block-head">
        <h2>История</h2>
        <div className="block-tools">
          <label className="filter">
            <span className="sr-only">Фильтр по категории</span>
            <select
              value={filter}
              onChange={(e) => {
                setShown(PAGE)
                onFilter(e.target.value)
              }}
            >
              <option value="">Все категории</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary small" type="button" onClick={exportCSV} disabled={!visible.length}>
            CSV
          </button>
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="empty">
          {filter ? 'В этой категории за месяц записей нет.' : 'За этот месяц записей нет.'}
        </p>
      ) : (
        groups.map((g) => {
          const dayTotal = g.items.reduce((s, i) => s + (i.type === 'expense' ? i.amount : 0), 0)
          return (
            <div key={g.date} className="day-group">
              <div className="day-head">
                <span>{shortDate(g.date)}</span>
                {dayTotal > 0 && <span>−{money(dayTotal)}</span>}
              </div>
              <ul className="rows">
                {g.items.map((item) => {
                  const cat = byId[item.category_id]
                  const income = item.type === 'income'
                  if (item.id === editingId) {
                    return (
                      <li key={item.id} className="row-edit">
                        <ExpenseForm
                          categories={categories}
                          initial={item}
                          onSaved={() => {
                            setEditingId(null)
                            onChanged()
                          }}
                          onCancel={() => setEditingId(null)}
                        />
                      </li>
                    )
                  }
                  return (
                    <li key={item.id} className="row-item">
                      <span className="row-icon" aria-hidden="true">
                        {cat ? cat.icon : '🧾'}
                      </span>
                      <span className="row-main">
                        <span className="row-title">{item.note || (cat ? cat.name : 'Без названия')}</span>
                        <span className="row-sub">
                          {cat ? cat.name : 'Без категории'}
                          {item.source === 'siri' && <span className="badge">Siri</span>}
                        </span>
                      </span>
                      <span className={`row-amount ${income ? 'plus' : ''}`}>
                        {income ? '+' : '−'}
                        {money(item.amount)}
                      </span>
                      <span className="row-actions">
                        <button
                          className="icon-btn"
                          type="button"
                          onClick={() => setEditingId(item.id)}
                          aria-label={`Изменить запись на ${money(item.amount)}`}
                          title="Изменить"
                        >
                          ✎
                        </button>
                        <button
                          className="icon-btn"
                          type="button"
                          onClick={() => remove(item)}
                          aria-label={`Удалить запись на ${money(item.amount)}`}
                          title="Удалить"
                        >
                          ×
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })
      )}

      {visible.length > shown && (
        <button className="secondary more" type="button" onClick={() => setShown(shown + PAGE * 2)}>
          Показать ещё ({visible.length - shown})
        </button>
      )}
    </section>
  )
}
