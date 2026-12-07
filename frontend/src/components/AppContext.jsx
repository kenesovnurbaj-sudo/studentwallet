import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { monthISO } from '../format.js'

// Общее состояние приложения после входа: пользователь, категории, выбранный месяц,
// модальное окно «Добавить», всплывающие сообщения и счётчик изменений данных.
const AppContext = createContext(null)

export const useApp = () => useContext(AppContext)

export function AppProvider({ user, onUserUpdate, onLogout, children }) {
  const [categories, setCategories] = useState([])
  const [categoriesError, setCategoriesError] = useState('')
  const [month, setMonth] = useState(monthISO())
  // Увеличивается после любого изменения данных: страницы перезагружают свои данные
  const [version, setVersion] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const [toastText, setToastText] = useState('')
  const toastTimer = useRef(null)

  const reloadCategories = useCallback(async () => {
    try {
      setCategories(await api.categories())
      setCategoriesError('')
    } catch (err) {
      setCategoriesError(err.message)
    }
  }, [])

  useEffect(() => {
    reloadCategories()
  }, [reloadCategories])

  const notifyChanged = useCallback(() => setVersion((v) => v + 1), [])

  const toast = useCallback((text) => {
    clearTimeout(toastTimer.current)
    setToastText(text)
    toastTimer.current = setTimeout(() => setToastText(''), 2600)
  }, [])

  const value = {
    user,
    updateUser: onUserUpdate,
    logout: onLogout,
    categories,
    categoriesError,
    reloadCategories,
    month,
    setMonth,
    version,
    notifyChanged,
    toast,
    toastText,
    addOpen,
    openAdd: () => setAddOpen(true),
    closeAdd: () => setAddOpen(false),
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
