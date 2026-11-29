import { useApp } from '../components/AppContext.jsx'

export default function ProfilePage() {
  const { user, logout } = useApp()
  return (
    <>
      <h1 className="page-title">Профиль</h1>
      <p>{user.full_name || 'Без имени'}</p>
      <p className="row-sub">{user.email}</p>
      <button className="link" type="button" onClick={logout}>
        Выйти
      </button>
    </>
  )
}
