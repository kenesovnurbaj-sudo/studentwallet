import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../components/AppContext.jsx'
import { daysWord, money, shortDate, todayISO } from '../format.js'

// Цели накопления (US-13): создать цель, пополнять, видеть прогресс, изменить и удалить.
export default function GoalsPage() {
  const { toast, notifyChanged } = useApp()
  const [goals, setGoals] = useState(null)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null) // цель, которую правим
  const [depositId, setDepositId] = useState(null)

  const load = useCallback(async () => {
    try {
      setGoals(await api.goals())
      setError('')
    } catch (err) {
      setError(err.message)
      setGoals((g) => g ?? [])
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function remove(goal) {
    if (!window.confirm(`Удалить цель «${goal.title}»?`)) return
    try {
      await api.deleteGoal(goal.id)
      toast('Цель удалена')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const done = (goals || []).filter((g) => g.achieved).length

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Цели</h1>
        {!formOpen && !editing && (
          <button className="secondary small" type="button" onClick={() => setFormOpen(true)}>
            + Новая цель
          </button>
        )}
      </div>

      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}

      {(formOpen || editing) && (
        <section className="card">
          <h2>{editing ? 'Изменить цель' : 'Новая цель'}</h2>
          <GoalForm
            key={editing?.id ?? 'new'}
            initial={editing}
            onCancel={() => {
              setFormOpen(false)
              setEditing(null)
            }}
            onSaved={() => {
              toast(editing ? 'Цель сохранена' : 'Цель создана')
              setFormOpen(false)
              setEditing(null)
              load()
            }}
          />
        </section>
      )}

      <section className="card">
        {goals === null ? (
          <p className="empty" aria-busy="true">
            Загружаем…
          </p>
        ) : goals.length === 0 ? (
          <p className="empty">Целей пока нет. Добавьте первую, например «Ноутбук» или «Поездка».</p>
        ) : (
          <>
            <p className="row-sub">
              Достигнуто: {done} из {goals.length}
            </p>
            <ul className="goal-list">
              {goals.map((g) => (
                <GoalItem
                  key={g.id}
                  goal={g}
                  depositing={depositId === g.id}
                  onToggleDeposit={() => setDepositId(depositId === g.id ? null : g.id)}
                  onEdit={() => {
                    setFormOpen(false)
                    setEditing(g)
                  }}
                  onRemove={() => remove(g)}
                  onDeposited={(updated) => {
                    setDepositId(null)
                    toast(updated.achieved ? 'Цель достигнута! 🎉' : 'Цель пополнена, запись добавлена в историю')
                    notifyChanged() // история и бюджет учитывают пополнение
                    load()
                  }}
                  onError={setError}
                />
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}

function deadlineText(goal) {
  if (!goal.deadline) return null
  const days = Math.round((new Date(`${goal.deadline}T00:00:00`) - new Date(`${todayISO()}T00:00:00`)) / 86400000)
  if (goal.achieved) return `Срок: ${shortDate(goal.deadline)}`
  if (days < 0) return `Срок прошёл ${shortDate(goal.deadline)}`
  if (days === 0) return 'Срок сегодня'
  return `До ${shortDate(goal.deadline)}, ${days} ${daysWord(days)}`
}

function GoalItem({ goal, depositing, onToggleDeposit, onEdit, onRemove, onDeposited, onError }) {
  const left = Math.max(goal.target_amount - goal.saved_amount, 0)
  return (
    <li>
      <div className="goal-head">
        <span className="goal-title">{goal.title}</span>
        <span className="goal-sum">
          {money(goal.saved_amount)} <span className="row-sub">из {money(goal.target_amount)}</span>
        </span>
      </div>
      <div
        className="goal-track"
        role="progressbar"
        aria-valuenow={goal.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Прогресс цели «${goal.title}»`}
      >
        <div className={`goal-fill ${goal.achieved ? 'done' : ''}`} style={{ width: `${goal.percent}%` }} />
      </div>
      <div className="goal-meta">
        <span className="row-sub">
          {goal.achieved ? 'Цель достигнута 🎉' : `${goal.percent}%, осталось ${money(left)}`}
          {deadlineText(goal) && ` · ${deadlineText(goal)}`}
        </span>
        <span className="goal-actions">
          <button className="secondary small" type="button" onClick={onToggleDeposit}>
            Пополнить
          </button>
          <button className="icon-btn" type="button" onClick={onEdit} aria-label={`Изменить цель «${goal.title}»`} title="Изменить">
            ✎
          </button>
          <button className="icon-btn" type="button" onClick={onRemove} aria-label={`Удалить цель «${goal.title}»`} title="Удалить">
            ×
          </button>
        </span>
      </div>
      {depositing && <DepositForm goal={goal} onDone={onDeposited} onError={onError} />}
    </li>
  )
}

function DepositForm({ goal, onDone, onError }) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      onDone(await api.depositGoal(goal.id, Number(amount)))
    } catch (err) {
      onError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="goal-deposit" onSubmit={submit}>
      <input
        autoFocus
        required
        type="number"
        min="0.01"
        step="0.01"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder="Сумма, ₸"
        aria-label={`Сумма пополнения цели «${goal.title}»`}
      />
      <button className="primary small" type="submit" disabled={busy || !amount}>
        {busy ? '…' : 'Добавить'}
      </button>
    </form>
  )
}

function GoalForm({ initial, onSaved, onCancel }) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [target, setTarget] = useState(initial ? String(initial.target_amount) : '')
  const [deadline, setDeadline] = useState(initial?.deadline ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const body = { title: title.trim(), target_amount: Number(target), deadline: deadline || null }
    try {
      if (initial) await api.updateGoal(initial.id, body)
      else await api.addGoal(body)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Название
        <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например, ноутбук" />
      </label>
      <div className="grid-2">
        <label>
          Сколько нужно накопить, ₸
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
        <label>
          Срок (необязательно)
          <input type="date" min={todayISO()} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="primary" type="submit" disabled={busy || !title.trim() || !target}>
          {busy ? 'Сохраняем…' : initial ? 'Сохранить' : 'Создать'}
        </button>
        <button className="link" type="button" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </form>
  )
}
