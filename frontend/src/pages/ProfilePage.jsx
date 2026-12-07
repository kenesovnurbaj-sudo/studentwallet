import { useState } from 'react'
import { useApp } from '../components/AppContext.jsx'
import { BudgetForm } from '../components/BudgetHero.jsx'
import { api } from '../api.js'
import { CategoryCreator, ICONS } from '../components/ExpenseForm.jsx'
import useMonthData from '../components/useMonthData.js'
import { money, monthISO, monthTitle } from '../format.js'

export default function ProfilePage() {
  const { user, updateUser, logout, categories, reloadCategories, notifyChanged, toast } = useApp()
  const month = monthISO()
  const { budgets, loading, error } = useMonthData(month, { budgets: true })
  const [editingBudget, setEditingBudget] = useState(false)
  const [creating, setCreating] = useState(false)

  const overall = budgets.find((b) => b.category_id === null)
  const globalCats = categories.filter((c) => c.user_id === null)
  const ownCats = categories.filter((c) => c.user_id !== null)
  const name = user.full_name || user.email
  const monthName = monthTitle(month).replace(/\s*\d{4}.*$/, '')

  return (
    <>
      <h1 className="page-title">Профиль</h1>

      <section className="card profile-head">
        <span className="avatar" aria-hidden="true">
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="profile-who">
          <span className="profile-name">{user.full_name || 'Имя не указано'}</span>
          <span className="row-sub">{user.username ? `@${user.username}` : 'Юзернейм не задан'} · {user.email}</span>
        </span>
      </section>

      <section className="card">
        <h2>Юзернейм</h2>
        <UsernameForm
          current={user.username}
          onSaved={(updated) => {
            updateUser(updated)
            toast('Юзернейм сохранён')
          }}
        />
      </section>

      <section className="card">
        <h2>Бюджет на {monthName}</h2>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p className="empty" aria-busy="true">
            Загружаем…
          </p>
        ) : editingBudget || !overall ? (
          <BudgetForm
            light
            month={month}
            initial={overall ? overall.limit_amount : ''}
            onSaved={() => {
              setEditingBudget(false)
              notifyChanged()
              toast('Бюджет сохранён')
            }}
            onCancel={overall ? () => setEditingBudget(false) : null}
          />
        ) : (
          <div className="profile-budget">
            <span className="profile-limit">{money(overall.limit_amount)}</span>
            <button className="secondary small" type="button" onClick={() => setEditingBudget(true)}>
              Изменить
            </button>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Категории</h2>
        <h3 className="sub-title">Мои</h3>
        {ownCats.length === 0 ? (
          <p className="row-sub">Своих категорий пока нет.</p>
        ) : (
          <ul className="cat-manage">
            {ownCats.map((c) => (
              <OwnCategory
                key={c.id}
                category={c}
                onChanged={async (text) => {
                  await reloadCategories()
                  notifyChanged()
                  toast(text)
                }}
              />
            ))}
          </ul>
        )}
        {creating ? (
          <CategoryCreator
            onCreated={async (cat) => {
              setCreating(false)
              await reloadCategories()
              toast(`Категория «${cat.name}» создана`)
            }}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <button className="secondary small mt" type="button" onClick={() => setCreating(true)}>
            + Новая категория
          </button>
        )}

        <h3 className="sub-title">Стандартные</h3>
        <div className="chips">
          {globalCats.map((c) => (
            <span key={c.id} className="chip static">
              <span aria-hidden="true">{c.icon}</span> {c.name}
            </span>
          ))}
        </div>
      </section>

      <button className="secondary logout" type="button" onClick={logout}>
        Выйти из аккаунта
      </button>
    </>
  )
}

// Строка своей категории: переименовать, сменить значок или удалить (траты уйдут в «Другое»)
function OwnCategory({ category, onChanged }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(category.name)
  const [icon, setIcon] = useState(category.icon || ICONS[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    if (!name.trim()) {
      setError('Введите название категории')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.updateCategory(category.id, { name: name.trim(), icon })
      setEditing(false)
      await onChanged('Категория сохранена')
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function remove() {
    const ok = window.confirm(
      `Удалить категорию «${category.name}»? Её траты перейдут в «Другое», лимиты по ней будут удалены.`,
    )
    if (!ok) return
    try {
      await api.deleteCategory(category.id)
      await onChanged('Категория удалена')
    } catch (err) {
      setError(err.message)
    }
  }

  if (editing) {
    return (
      <li className="editing">
        <div className="creator">
          <div className="icon-pick" role="group" aria-label="Значок категории">
            {[...new Set([icon, ...ICONS])].map((i) => (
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
              aria-label="Название категории"
              onChange={(e) => setName(e.target.value)}
            />
            <button className="primary small" type="button" disabled={busy} onClick={save}>
              {busy ? '…' : 'Сохранить'}
            </button>
            <button className="link" type="button" onClick={() => setEditing(false)}>
              Отмена
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      </li>
    )
  }

  return (
    <li>
      <span>
        <span aria-hidden="true">{category.icon || '•'}</span> {category.name}
        {error && (
          <span className="error" role="alert">
            {' '}
            {error}
          </span>
        )}
      </span>
      <span className="goal-actions">
        <button className="icon-btn" type="button" onClick={() => setEditing(true)} aria-label={`Изменить категорию «${category.name}»`} title="Изменить">
          ✎
        </button>
        <button className="icon-btn" type="button" onClick={remove} aria-label={`Удалить категорию «${category.name}»`} title="Удалить">
          ×
        </button>
      </span>
    </li>
  )
}

// Юзернейм вида @tututu: по нему друзья находят вас и можно входить в аккаунт
function UsernameForm({ current, onSaved }) {
  const [value, setValue] = useState(current ? `@${current}` : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unchanged = value.trim().replace(/^@/, '').toLowerCase() === (current || '')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSaved(await api.updateUsername(value.trim()))
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <form className="add-friend" onSubmit={submit}>
      <label className="grow">
        <span className="sr-only">Юзернейм</span>
        <input
          required
          value={value}
          minLength={3}
          maxLength={21}
          pattern="@?[A-Za-z][A-Za-z0-9_]{2,19}"
          title="3–20 символов: латиница, цифры и _, начинается с буквы"
          onChange={(e) => setValue(e.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          placeholder="@tututu"
        />
      </label>
      <button className="secondary" type="submit" disabled={busy || unchanged}>
        {busy ? '…' : 'Сохранить'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
