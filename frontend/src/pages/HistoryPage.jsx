import { useState } from 'react'
import { useApp } from '../components/AppContext.jsx'
import ExpenseList from '../components/ExpenseList.jsx'
import MonthSwitcher from '../components/MonthSwitcher.jsx'
import useMonthData from '../components/useMonthData.js'

export default function HistoryPage() {
  const { month, categories, notifyChanged } = useApp()
  const [filter, setFilter] = useState('')
  const { expenses, error } = useMonthData(month, { expenses: true })
  return (
    <>
      <h1 className="page-title">История</h1>
      <MonthSwitcher />
      {error && <p className="error banner" role="alert">{error}</p>}
      <ExpenseList
        key={month}
        expenses={expenses}
        categories={categories}
        month={month}
        filter={filter}
        onFilter={setFilter}
        onChanged={notifyChanged}
      />
    </>
  )
}
