import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, todayISO } from '../format.js'

// Форма общей траты: кто платил, между кем делим поровну.
// Своя доля автоматически попадает в обычные расходы (в выбранную категорию).
export default function SharedExpenseForm({ me, friends, categories, onSaved }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [payerId, setPayerId] = useState(me.id)
  const [participants, setParticipants] = useState(() => new Set([me.id, ...friends.slice(0, 1).map((f) => f.id)]))
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const friendPaid = payerId !== me.id

  useEffect(() => {
    if (!categoryId && categories.length) setCategoryId(String(categories[0].id))
  }, [categories, categoryId])

  // Если платил друг, делить можно только между собой и им
  useEffect(() => {
    if (friendPaid) setParticipants(new Set([me.id, payerId]))
  }, [friendPaid, payerId, me.id])

  const people = [{ id: me.id, name: 'Я' }, ...friends.map((f) => ({ id: f.id, name: f.full_name || (f.username ? `@${f.username}` : f.email) }))]
  const value = Number(String(amount).replace(',', '.'))
  const perPerson = value > 0 && participants.size ? value / participants.size : 0
  const iTakePart = participants.has(me.id)

  function toggle(id) {
    if (friendPaid) return
    const next = new Set(participants)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setParticipants(next)
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!value || value <= 0) {
      setError('Введите сумму больше нуля')
      return
    }
    if (participants.size === 0) {
      setError('Выберите, между кем делить')
      return
    }
    if ([...participants, payerId].every((id) => id === me.id)) {
      setError('Выберите хотя бы одного друга')
      return
    }
    setBusy(true)
    try {
      await api.addSharedExpense({
        amount: value,
        note: note.trim(),
        spent_at: date,
        payer_id: payerId,
        // Порядок: сначала плательщик, ему достаются лишние копейки при делении
        participant_ids: [...participants].sort((a, b) => (a === payerId ? -1 : b === payerId ? 1 : 0)),
        category_id: Number(categoryId),
      })
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="expense-form compact" onSubmit={submit}>
      <label>
        Сумма, ₸
        <input
          className="amount-input"
          type="text"
          inputMode="decimal"
          autoFocus
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
          placeholder="6000"
        />
      </label>

      <label>
        Описание
        <input value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="Например, пицца" />
      </label>

      <fieldset className="chips-field">
        <legend>Кто платил</legend>
        <div className="chips">
          {people.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip ${payerId === p.id ? 'on' : ''}`}
              aria-pressed={payerId === p.id}
              onClick={() => setPayerId(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="chips-field">
        <legend>Делим поровну между</legend>
        <div className="chips">
          {people
            .filter((p) => !friendPaid || p.id === me.id || p.id === payerId)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${participants.has(p.id) ? 'on' : ''}`}
                aria-pressed={participants.has(p.id)}
                disabled={friendPaid}
                onClick={() => toggle(p.id)}
              >
                {participants.has(p.id) ? '✓ ' : ''}
                {p.name}
              </button>
            ))}
        </div>
        {perPerson > 0 && (
          <p className="hint">
            По {money(Math.round(perPerson * 100) / 100)} на человека
            {friendPaid ? '. Если платил друг, делим только между вами двумя' : ''}
          </p>
        )}
      </fieldset>

      {iTakePart && (
        <fieldset className="chips-field">
          <legend>Категория для вашей доли</legend>
          <div className="chips">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chip ${String(c.id) === categoryId ? 'on' : ''}`}
                aria-pressed={String(c.id) === categoryId}
                onClick={() => setCategoryId(String(c.id))}
              >
                <span aria-hidden="true">{c.icon || '•'}</span> {c.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <label>
        Дата
        <input type="date" required max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button className="primary" type="submit" disabled={busy}>
        {busy ? 'Сохраняем…' : 'Добавить общую трату'}
      </button>
    </form>
  )
}
