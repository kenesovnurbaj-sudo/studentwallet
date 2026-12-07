import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { api, getToken, clearToken, setUnauthorizedHandler } from './api.js'
import { AppProvider } from './components/AppContext.jsx'
import Layout from './components/Layout.jsx'
import AuthPage from './pages/AuthPage.jsx'
import HomePage from './pages/HomePage.jsx'
import HistoryPage from './pages/HistoryPage.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import GoalsPage from './pages/GoalsPage.jsx'
import FriendsPage from './pages/FriendsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(Boolean(getToken()))

  useEffect(() => {
    // Если сервер ответил 401 (токен устарел), возвращаем пользователя на экран входа
    setUnauthorizedHandler(() => {
      clearToken()
      setUser(null)
    })

    if (!getToken()) return
    api
      .me()
      .then(setUser)
      .catch(() => clearToken())
      .finally(() => setChecking(false))
  }, [])

  const logout = () => {
    clearToken()
    setUser(null)
  }

  if (checking) return <div className="boot">Загружаем…</div>
  if (!user) return <AuthPage onAuth={setUser} />

  return (
    // key: при входе другим пользователем всё состояние создаётся заново
    <AppProvider key={user.id} user={user} onUserUpdate={setUser} onLogout={logout}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="goals" element={<GoalsPage />} />
          <Route path="friends" element={<FriendsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppProvider>
  )
}
