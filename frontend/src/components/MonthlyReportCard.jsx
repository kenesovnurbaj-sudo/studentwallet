import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { capitalize, money, monthTitle } from '../format.js'
import { useApp } from './AppContext.jsx'

// Итог завершённого месяца: бюджет, траты, экономия, сравнение с прошлым месяцем и топ-3 категории.
// Данные считает сервер (GET /api/reports/monthly). Идея и первая версия — ветка Мадины.
function changeText(value, hasPrevious) {
  if (!hasPrevious) return 'за прошлый месяц данных нет'
  if (value === null) return 'в прошлом месяце трат не было'
  if (value === 0) return 'как в прошлом месяце'
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}% к прошлому месяцу`
}

// Коротко для строки итога: «+94.8%», «без изменений» и т. п.
function shortChange(value, hasPrevious) {
  if (!hasPrevious) return 'нет данных за прошлый месяц'
  if (value === null) return 'в прошлом месяце трат не было'
  if (value === 0) return 'без изменений'
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}%`
}

const tone = (value) => (value > 0 ? 'minus' : value < 0 ? 'plus' : '')

export default function MonthlyReportCard({ month }) {
  const { version } = useApp()
  const [reports, setReports] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api
      .monthlyReports()
      .then((data) => active && setReports(data))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [version])

  if (error) {
    return (
      <p className="error banner" role="alert">
        {error}
      </p>
    )
  }
  const report = reports?.find((r) => r.month === month)
  if (!report) return null


  return (
    <section className="card report" aria-label="Итог месяца">
      <h2>Итог месяца</h2>
      <div className="report-totals">
        <div>
          <span className="stat-label">Бюджет</span>
          <span className="report-value">{report.budget === null ? 'не задан' : money(report.budget)}</span>
        </div>
        <div>
          <span className="stat-label">Потрачено</span>
          <span className="report-value">{money(report.spent)}</span>
        </div>
        <div>
          <span className="stat-label">{report.saved !== null && report.saved < 0 ? 'Перерасход' : 'Сэкономлено'}</span>
          <span className={`report-value ${report.saved === null ? '' : report.saved < 0 ? 'minus' : 'plus'}`}>
            {report.saved === null ? '—' : money(Math.abs(report.saved))}
          </span>
        </div>
      </div>
      <p className="report-change">
        Траты к прошлому месяцу ({capitalize(monthTitle(report.previous_month))}):{' '}
        <b className={tone(report.change_percent)}>{shortChange(report.change_percent, report.has_previous)}</b>
      </p>

      <h3 className="sub-title">Топ-3 категории</h3>
      {report.top_categories.length === 0 ? (
        <p className="empty">В этом месяце расходов не было.</p>
      ) : (
        <ol className="report-top">
          {report.top_categories.map((c) => (
            <li key={c.category_id}>
              <span className="cat-name">
                <span aria-hidden="true">{c.icon}</span> {c.name}
              </span>
              <span className="report-right">
                <span className="cat-sum">{money(c.spent)}</span>
                <span className={`report-delta ${tone(c.change_percent)}`}>
                  {changeText(c.change_percent, report.has_previous)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="small-note">Сэкономлено = бюджет месяца минус расходы. Доходы в расчёт не входят.</p>
    </section>
  )
}
