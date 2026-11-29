import { useState } from 'react'
import { api } from '../api.js'
import { downloadCSV, money, shortDate } from '../format.js'
import ExpenseForm from './ExpenseForm.jsx'
import ExpenseRow from './ExpenseRow.jsx'

const PAGE = 12

// История за месяц: фильтр по категории, группы по дням, редактирование, удаление, CSV.
export default function ExpenseList({ expenses, categories, month, loading, onChanged, onCategoryCreated }) {
  const [filter, setFilter] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [shown, setShown] = useState(PAGE)
  const [error, setError] = useState('')
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))

  const visible = filter ? expenses.filter((e) => String(e.category_id) === filter) : expenses

  async function remove(item) {
    const name = item.note || byId[item.category_id]?.name || 'запись'
    if (!window.confirm(`Удалить «${name}» на ${money(item.amount)}?`)) return
    setError('')
    try {
      await api.deleteExpense(item.id)
      onChanged('deleted')
    } catch (err) {
      setError(err.message)
    }
  }

  function exportCSV() {
    const rows = [['Дата', 'Тип', 'Категория', 'Сумма', 'Комментарий']]
    for (const e of visible) {
      rows.push([
        e.spent_at,
        e.type === 'income' ? 'Доход' : 'Расход',
        byId[e.category_id]?.name ?? '',
        String(e.amount).replace('.', ','),
        e.note,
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
    <section>
      <div className="toolbar">
        <label className="filter">
          <span className="sr-only">Фильтр по категории</span>
          <select
            value={filter}
            onChange={(e) => {
              setShown(PAGE)
              setFilter(e.target.value)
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
          Скачать CSV
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="empty" aria-busy="true">
          Загружаем записи…
        </p>
      ) : visible.length === 0 ? (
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
                {g.items.map((item) =>
                  item.id === editingId ? (
                    <li key={item.id} className="row-edit">
                      <ExpenseForm
                        categories={categories}
                        initial={item}
                        onSaved={() => {
                          setEditingId(null)
                          onChanged('updated')
                        }}
                        onCancel={() => setEditingId(null)}
                        onCategoryCreated={onCategoryCreated}
                      />
                    </li>
                  ) : (
                    <ExpenseRow
                      key={item.id}
                      item={item}
                      category={byId[item.category_id]}
                      actions={
                        <>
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
                        </>
                      }
                    />
                  ),
                )}
              </ul>
            </div>
          )
        })
      )}

      {!loading && visible.length > shown && (
        <button className="secondary more" type="button" onClick={() => setShown(shown + PAGE * 2)}>
          Показать ещё ({visible.length - shown})
        </button>
      )}
    </section>
  )
}
