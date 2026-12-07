import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { handle, money, todayISO } from '../format.js'
import { useApp } from './AppContext.jsx'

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
  const { user: me } = useApp()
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
  // «Разделить с другом»: друзья (null = ещё грузим) и выбранные для раздела
  const [friendList, setFriendList] = useState(null)
  const [splitWith, setSplitWith] = useState(() => new Set())
  const alreadySplit = Boolean(initial && initial.shared_expense_id)

  useEffect(() => {
    api
      .friends()
      .then((rows) => setFriendList(rows.filter((f) => f.status === 'accepted').map((f) => f.friend)))
      .catch(() => setFriendList([]))
  }, [])

  const toggleFriend = (id) =>
    setSplitWith((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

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
      const splitIds = type === 'expense' && !alreadySplit ? [...splitWith] : []
      if (editing) {
        await api.updateExpense(initial.id, data)
        if (splitIds.length) {
          await api.splitExpense(initial.id, splitIds)
          onSaved('split')
          return
        }
      } else if (splitIds.length) {
        // Общая трата: платили вы, сумма делится поровну, ваша доля попадёт в расходы
        await api.addSharedExpense({
          amount: value,
          note: data.note,
          spent_at: date,
          participant_ids: [me.id, ...splitIds],
          category_id: data.category_id,
        })
        setAmount('')
        setNote('')
        setSplitWith(new Set())
        amountRef.current?.focus()
        onSaved('split')
        return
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

      {type === 'expense' && (
        <fieldset className="chips-field split-field">
          <legend>Разделить с другом</legend>
          {alreadySplit ? (
            <p className="row-sub">Эта трата уже разделена с друзьями. В сумме показана ваша доля.</p>
          ) : friendList === null ? (
            <p className="row-sub">Загружаем друзей…</p>
          ) : friendList.length === 0 ? (
            <p className="row-sub">Друзей пока нет. Добавьте их на странице «Друзья».</p>
          ) : (
            <>
              <div className="chips">
                {friendList.map((f) => {
                  const on = splitWith.has(f.id)
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`chip ${on ? 'on' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleFriend(f.id)}
                    >
                      {f.full_name || handle(f)}
                    </button>
                  )
                })}
              </div>
              {splitWith.size > 0 && (
                <p className="split-hint">
                  {Number(String(amount).replace(',', '.')) > 0
                    ? `Поровну на ${splitWith.size + 1} чел.: с каждого около ${money(
                        Number(String(amount).replace(',', '.')) / (splitWith.size + 1),
                      )}. Друзьям запишется долг, в ваших расходах останется ваша доля.`
                    : 'Введите сумму: поделим поровну, друзьям запишется долг.'}
                </p>
              )}
            </>
          )}
        </fieldset>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="row">
        <button className="primary" type="submit" disabled={busy || !categoryId}>
          {busy ? 'Сохраняем…' : splitWith.size > 0 && type === 'expense' && !alreadySplit ? 'Разделить и сохранить' : editing ? 'Сохранить' : 'Добавить'}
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
