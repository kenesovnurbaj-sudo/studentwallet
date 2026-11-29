import { useState } from 'react'
import { useApp } from '../components/AppContext.jsx'
import { BudgetForm } from '../components/BudgetHero.jsx'
import { CategoryCreator } from '../components/ExpenseForm.jsx'
import useMonthData from '../components/useMonthData.js'
import { money, monthISO, monthTitle } from '../format.js'

export default function ProfilePage() {
  const { user, logout, categories, reloadCategories, notifyChanged, toast } = useApp()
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
          <span className="row-sub">{user.email}</span>
        </span>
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
          <div className="chips">
            {ownCats.map((c) => (
              <span key={c.id} className="chip static">
                <span aria-hidden="true">{c.icon || '•'}</span> {c.name}
              </span>
            ))}
          </div>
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
