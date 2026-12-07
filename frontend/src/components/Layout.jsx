import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useApp } from './AppContext.jsx'
import Assistant from './Assistant.jsx'
import ExpenseForm from './ExpenseForm.jsx'
import Modal from './Modal.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { ChartIcon, ChatIcon, FriendsIcon, GoalIcon, HistoryIcon, HomeIcon, PlusIcon, ProfileIcon } from './Icons.jsx'

const NAV = [
  { to: '/', label: 'Главная', Icon: HomeIcon, end: true },
  { to: '/history', label: 'История', Icon: HistoryIcon },
  { to: '/analytics', label: 'Аналитика', Icon: ChartIcon },
  { to: '/goals', label: 'Цели', Icon: GoalIcon },
  { to: '/friends', label: 'Друзья', Icon: FriendsIcon },
  { to: '/profile', label: 'Профиль', Icon: ProfileIcon },
]

// Каркас: боковое меню на компьютере, нижняя панель на телефоне,
// кнопка «Добавить» и модальное окно с формой траты на любой странице.
export default function Layout() {
  const app = useApp()
  const [chatOpen, setChatOpen] = useState(false)

  function handleSaved(type) {
    app.closeAdd()
    app.notifyChanged()
    app.toast(type === 'income' ? 'Доход добавлен' : type === 'split' ? 'Трата добавлена и разделена с друзьями' : 'Трата добавлена')
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="side-top">
          <span className="wordmark small">StudentWallet</span>
          <ThemeToggle />
        </div>
        <button className="primary add-side" type="button" onClick={app.openAdd}>
          <PlusIcon /> Добавить
        </button>
        <nav aria-label="Разделы">
          <ul className="side-nav">
            {NAV.map(({ to, label, Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end} className="side-link">
                  <Icon />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <button className="ask-side" type="button" onClick={() => setChatOpen(true)}>
          <ChatIcon />
          <span>
            Спросить WALL·E
            <span className="ask-sub">ИИ-помощник по бюджету</span>
          </span>
        </button>
      </aside>

      <div className="content">
        <header className="mobile-top">
          <span className="wordmark small">StudentWallet</span>
          <span className="top-actions">
            <ThemeToggle />
            <button className="ask-top" type="button" onClick={() => setChatOpen(true)}>
              <ChatIcon /> WALL·E
            </button>
          </span>
        </header>
        <main className="page">
          {app.categoriesError && (
            <p className="error banner" role="alert">
              {app.categoriesError}
            </p>
          )}
          <Outlet />
        </main>
      </div>

      <button className="fab" type="button" onClick={app.openAdd} aria-label="Добавить запись">
        <PlusIcon />
      </button>

      <nav className="bottom-nav" aria-label="Разделы">
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="bottom-link">
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {app.addOpen && (
        <Modal title="Новая запись" onClose={app.closeAdd}>
          <ExpenseForm
            categories={app.categories}
            autoFocusAmount
            onSaved={handleSaved}
            onCategoryCreated={app.reloadCategories}
          />
        </Modal>
      )}

      {chatOpen && <Assistant onClose={() => setChatOpen(false)} />}

      <div className={`toast ${app.toastText ? 'show' : ''}`} role="status" aria-live="polite">
        {app.toastText}
      </div>
    </div>
  )
}
