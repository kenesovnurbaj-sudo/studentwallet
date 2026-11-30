import { useEffect, useState } from 'react'
import { api } from './api.js'
import { money, monthTitle } from './format.js'

function comparison(value, hasPrevious) {
  if (!hasPrevious) return 'No data for the previous month'
  if (value === null) return 'No percentage comparison: previous spending was zero'
  if (value === 0) return 'No change from the previous month'
  return `${value > 0 ? '+' : ''}${value}% vs previous month`
}

export default function MonthlyHistory({ refreshKey }) {
  const [reports, setReports] = useState([])
  const [selected, setSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.monthlyReports().then((data) => {
      if (!active) return
      setReports(data)
      setSelected((old) => data.some((r) => r.month === old) ? old : data[0]?.month || '')
    }).catch((err) => {
      if (active) setError(err.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [refreshKey, retry])
  const report = reports.find((r) => r.month === selected)
  return (
    <section className="monthly-history" aria-labelledby="monthly-history-title">
      <h2 id="monthly-history-title">Monthly history and report</h2>
      <p className="muted">Completed months, read-only. Saved means monthly budget minus expenses; income entries are not added to the budget.</p>
      {loading ? <p role="status">Loading monthly reports…</p> : error ? (
        <div role="alert"><p className="error">{error}</p><button type="button" className="secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></div>
      ) : !report ? <p className="empty">No history yet</p> : <>
        <label className="report-selector">Month
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            {reports.map((r) => <option key={r.month} value={r.month}>{monthTitle(r.month)}</option>)}
          </select>
        </label>
        <dl className="report-totals">
          <div><dt>Budget</dt><dd>{report.budget === null ? 'Not set' : money(report.budget)}</dd></div>
          <div><dt>Spent</dt><dd>{money(report.spent)}</dd></div>
          <div><dt>{report.saved < 0 ? 'Over budget' : 'Saved'}</dt><dd>{report.saved === null ? 'Not available' : money(Math.abs(report.saved))}</dd></div>
        </dl>
        <p>Compared with {monthTitle(report.previous_month)}: <strong>{comparison(report.change_percent, report.has_previous)}</strong></p>
        <h3>Top 3 spending categories</h3>
        {report.top_categories.length === 0 ? <p>No expenses in this month.</p> : (
          <ol className="report-categories">{report.top_categories.map((cat) => (
            <li key={cat.category_id}><div><strong>{cat.name}</strong><span>{money(cat.spent)}</span></div><p className="muted">{comparison(cat.change_percent, report.has_previous)}</p></li>
          ))}</ol>
        )}
      </>}
    </section>
  )
}
