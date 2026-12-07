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
  const [query, setQuery] = useState('')
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState(() => new Set())
  const [target, setTarget] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))

  const q = query.trim().toLowerCase()
  const visible = expenses.filter(
    (e) => (!filter || String(e.category_id) === filter) && (!q || (e.note || '').toLowerCase().includes(q)),
  )
  const pickedVisible = visible.filter((e) => picked.has(e.id))
  const allPicked = visible.length > 0 && pickedVisible.length === visible.length

  function toggle(id) {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }

  function toggleAll() {
    const next = new Set(picked)
    visible.forEach((e) => (allPicked ? next.delete(e.id) : next.add(e.id)))
    setPicked(next)
  }

  function stopSelecting() {
    setSelecting(false)
    setPicked(new Set())
    setTarget('')
  }

  // Смена категории сразу у нескольких записей; выбор запоминается для будущих импортов выписки
  async function applyBulk() {
    if (!target || pickedVisible.length === 0) return
    setError('')
    setBulkBusy(true)
    try {
      const { updated } = await api.bulkCategory(
        pickedVisible.map((e) => e.id),
        Number(target),
      )
      stopSelecting()
      onChanged('bulk', `Категория изменена у записей: ${updated}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBulkBusy(false)
    }
  }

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

      <div className="toolbar">
        <input
          className="search"
          type="search"
          value={query}
          onChange={(e) => {
            setShown(PAGE)
            setQuery(e.target.value)
          }}
          placeholder="Поиск по комментарию, например «Magnum»"
          aria-label="Поиск по комментарию"
        />
        <button
          className="link nowrap"
          type="button"
          onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
        >
          {selecting ? 'Готово' : 'Выбрать несколько'}
        </button>
      </div>

      {selecting && (
        <div className="bulk-bar">
          <button className="secondary small" type="button" onClick={toggleAll} disabled={visible.length === 0}>
            {allPicked ? 'Снять выбор' : `Выбрать все (${visible.length})`}
          </button>
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Новая категория">
            <option value="">Новая категория…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
          <button
            className="primary small"
            type="button"
            disabled={bulkBusy || !target || pickedVisible.length === 0}
            onClick={applyBulk}
          >
            {bulkBusy ? 'Меняю…' : `Применить (${pickedVisible.length})`}
          </button>
        </div>
      )}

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
          {q ? 'Ничего не нашлось.' : filter ? 'В этой категории за месяц записей нет.' : 'За этот месяц записей нет.'}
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
                        onSaved={(savedType) => {
                          setEditingId(null)
                          onChanged('updated', savedType === 'split' ? 'Запись изменена и разделена с друзьями' : undefined)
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
                      leading={
                        selecting && (
                          <input
                            className="row-check"
                            type="checkbox"
                            checked={picked.has(item.id)}
                            onChange={() => toggle(item.id)}
                            aria-label={`Выбрать: ${item.note || 'запись'} ${money(item.amount)}`}
                          />
                        )
                      }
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
