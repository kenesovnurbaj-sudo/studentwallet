import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { monthBounds } from '../format.js'
import { useApp } from './AppContext.jsx'

// Загружает данные выбранного месяца. Что грузить, задаётся флагами,
// чтобы каждая страница не делала лишних запросов.
// summary: undefined = грузится, null = бюджет не задан.
export default function useMonthData(month, { expenses = false, budgets = false, summary = false } = {}) {
  const { version } = useApp()
  const [data, setData] = useState({ expenses: [], budgets: [], summary: undefined })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    const [from, to] = monthBounds(month)
    const jobs = [
      expenses ? api.expenses({ date_from: from, date_to: to }) : Promise.resolve([]),
      budgets ? api.budgets(month) : Promise.resolve([]),
      summary
        ? api.summary(month).catch((err) => {
            if (err.status === 404) return null
            throw err
          })
        : Promise.resolve(undefined),
    ]
    try {
      const [e, b, s] = await Promise.all(jobs)
      setData({ expenses: e, budgets: b, summary: s })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [month, expenses, budgets, summary])

  // При смене месяца показываем загрузку, при обновлении данных — нет (без мигания)
  useEffect(() => {
    setLoading(true)
  }, [month])

  useEffect(() => {
    load()
  }, [load, version])

  return { ...data, loading, error, reload: load }
}
