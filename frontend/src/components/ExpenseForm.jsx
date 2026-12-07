import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { todayISO } from '../format.js'

// Форма новой записи или редактирования существующей.
// initial: запись для редактирования (если нет — создаём новую).
export default function ExpenseForm({
  categories,
  initial,
  defaultDate,
  autoFocusAmount,
  onSaved,
  onCancel,
  onCategoryCreated,
}) {
  const editing = Boolean(initial)
  const [type, setType] = useState(initial ? initial.type : 'expense')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [categoryId, setCategoryId] = useState(initial ? String(initial.category_id) : '')
  const [note, setNote] = useState(initial ? initial.note : '')
  const [date, setDate] = useState(initial ? initial.spent_at : defaultDate || todayISO())
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [quick, setQuick] = useState('')
  const [quickBusy, setQuickBusy] = useState(false)
  const [quickHint, setQuickHint] = useState('')
  const amountRef = useRef(null)

  // «обед в столовой 2500» → сервер находит сумму, дату, тип и категорию и подставляет их в форму.
  // Сохраняет пользователь сам, кнопкой «Добавить».
  async function quickFill(e) {
    e.preventDefault()
    if (!quick.trim()) return
    setError('')
    setQuickHint('')
    setQuickBusy(true)
    try {
      const r = await api.parseExpense(quick.trim())
      setType(r.type)
      setAmount(String(r.amount))
      setCategoryId(String(r.category_id))
      setNote(r.note)
      setDate(r.spent_at)
      setQuickHint(`Заполнено: ${r.category}${r.source === 'ai' ? ' (категорию выбрал ИИ)' : ''}. Проверьте и нажмите «Добавить».`)
      setQuick('')
    } catch (err) {
      setError(err.message)
    } finally {
      setQuickBusy(false)
    }
  }

  // Когда категории загрузились, выбираем первую по умолчанию
  useEffect(() => {
    if (!categoryId && categories.length) setCategoryId(String(categories[0].id))
  }, [categories, categoryId])

  async function submit(e) {
    e.preventDefault()
    setError('')
    const value = Number(String(amount).replace(',', '.'))
    if (!value || value <= 0) {
      setError('Введите сумму больше нуля')
      return
    }
    const data = {
      amount: value,
      category_id: Number(categoryId),
      type,
      note: note.trim(),
      spent_at: date,
    }
    setBusy(true)
    try {
      if (editing) {
        await api.updateExpense(initial.id, data)
      } else {
        await api.addExpense(data)
        setAmount('')
        setNote('')
        amountRef.current?.focus()
      }
      onSaved(type)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleCreated(category) {
    setCreating(false)
    await onCategoryCreated(category)
    setCategoryId(String(category.id))
  }

  return (
    <>
    {!editing && (
      <form className="quick" onSubmit={quickFill}>
        <label className="sr-only" htmlFor="quick-add">
          Опишите запись своими словами
        </label>
        <input
          id="quick-add"
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          maxLength={300}
          placeholder="Быстро: «обед в столовой 2500»"
          autoComplete="off"
        />
        <button className="secondary" type="submit" disabled={quickBusy || !quick.trim()}>
          {quickBusy ? 'Читаю…' : 'Заполнить'}
        </button>
      </form>
    )}
    {quickHint && <p className="ok-note">{quickHint}</p>}
    <form className={`expense-form ${editing ? 'compact' : ''}`} onSubmit={submit}>
      <div className="segmented" role="group" aria-label="Тип записи">
        <button
          type="button"
          className={type === 'expense' ? 'on' : ''}
          aria-pressed={type === 'expense'}
          onClick={() => setType('expense')}
        >
          Расход
        </button>
        <button
          type="button"
          className={type === 'income' ? 'on' : ''}
          aria-pressed={type === 'income'}
          onClick={() => setType('income')}
        >
          Доход
        </button>
      </div>

      <label>
        Сумма, ₸
        <input
          ref={amountRef}
          className="amount-input"
          type="text"
          inputMode="decimal"
          required
          autoFocus={editing || autoFocusAmount}
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
          placeholder="1500"
        />
      </label>

      <fieldset className="chips-field">
        <legend>Категория</legend>
        <div className="chips">
          {categories.map((c) => {
            const on = String(c.id) === categoryId
            return (
              <button
                key={c.id}
                type="button"
                className={`chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={() => setCategoryId(String(c.id))}
              >
                <span aria-hidden="true">{c.icon || '•'}</span> {c.name}
              </button>
            )
          })}
          {!editing && !creating && (
            <button type="button" className="chip add" onClick={() => setCreating(true)}>
              + Своя
            </button>
          )}
        </div>
        {creating && <CategoryCreator onCreated={handleCreated} onCancel={() => setCreating(false)} />}
      </fieldset>

      <div className="grid-2">
        <label>
          Комментарий
          <input
            value={note}
            maxLength={255}
            onChange={(e) => setNote(e.target.value)}
            placeholder={type === 'income' ? 'Например, стипендия' : 'Например, обед'}
          />
        </label>
        <label>
          Дата
          <input type="date" required max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="row">
        <button className="primary" type="submit" disabled={busy || !categoryId}>
          {busy ? 'Сохраняем…' : editing ? 'Сохранить' : 'Добавить'}
        </button>
        {onCancel && (
          <button className="link" type="button" onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>
    </form>
    </>
  )
}

export const ICONS = ['🛒', '☕', '🏠', '💊', '🎁', '👕', '✂️', '🏋️', '🐾', '💡']

// Мини-форма «своя категория». Не <form>, потому что вложенные формы в HTML запрещены.
export function CategoryCreator({ onCreated, onCancel }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState(ICONS[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Введите название категории')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onCreated(await api.addCategory({ name: trimmed, icon }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="creator">
      <div className="icon-pick" role="group" aria-label="Значок категории">
        {ICONS.map((i) => (
          <button
            key={i}
            type="button"
            className={i === icon ? 'on' : ''}
            aria-pressed={i === icon}
            aria-label={`Значок ${i}`}
            onClick={() => setIcon(i)}
          >
            {i}
          </button>
        ))}
      </div>
      <div className="row">
        <input
          className="creator-name"
          autoFocus
          value={name}
          maxLength={60}
          placeholder="Название, например «Кофе»"
          aria-label="Название новой категории"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
            if (e.key === 'Escape') onCancel()
          }}
        />
        <button className="secondary" type="button" onClick={save} disabled={busy}>
          {busy ? '…' : 'Создать'}
        </button>
        <button className="link" type="button" onClick={onCancel}>
          Отмена
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
