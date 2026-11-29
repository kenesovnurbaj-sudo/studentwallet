import { useApp } from '../components/AppContext.jsx'
import ExpenseList from '../components/ExpenseList.jsx'
import MonthSwitcher from '../components/MonthSwitcher.jsx'
import useMonthData from '../components/useMonthData.js'

const TOASTS = { updated: 'Запись изменена', deleted: 'Запись удалена' }

export default function HistoryPage() {
  const { month, categories, notifyChanged, toast, reloadCategories } = useApp()
  const { expenses, loading, error } = useMonthData(month, { expenses: true })

  function changed(kind) {
    notifyChanged()
    if (TOASTS[kind]) toast(TOASTS[kind])
  }

  return (
    <>
      <h1 className="page-title">История</h1>
      <MonthSwitcher />
      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}
      <ExpenseList
        key={month}
        expenses={expenses}
        categories={categories}
        month={month}
        loading={loading}
        onChanged={changed}
        onCategoryCreated={reloadCategories}
      />
    </>
  )
}
