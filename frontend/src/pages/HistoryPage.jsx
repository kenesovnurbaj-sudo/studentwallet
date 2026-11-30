import { useState } from 'react'
import { useApp } from '../components/AppContext.jsx'
import ExpenseList from '../components/ExpenseList.jsx'
import ImportStatement from '../components/ImportStatement.jsx'
import { UploadIcon } from '../components/Icons.jsx'
import MonthSwitcher from '../components/MonthSwitcher.jsx'
import useMonthData from '../components/useMonthData.js'

const TOASTS = { updated: 'Запись изменена', deleted: 'Запись удалена' }

export default function HistoryPage() {
  const { month, categories, notifyChanged, toast, reloadCategories } = useApp()
  const { expenses, loading, error } = useMonthData(month, { expenses: true })
  const [importOpen, setImportOpen] = useState(false)

  function changed(kind, text) {
    notifyChanged()
    if (text || TOASTS[kind]) toast(text || TOASTS[kind])
  }

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">История</h1>
        <button className="secondary small icon-text" type="button" onClick={() => setImportOpen(true)}>
          <UploadIcon /> Импорт выписки
        </button>
      </div>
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

      {importOpen && (
        <ImportStatement
          categories={categories}
          onClose={() => setImportOpen(false)}
          onImported={(text) => {
            setImportOpen(false)
            changed('imported', text)
          }}
        />
      )}
    </>
  )
}
