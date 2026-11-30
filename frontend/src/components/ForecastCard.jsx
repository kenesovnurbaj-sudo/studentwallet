import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money } from '../format.js'
import { useApp } from './AppContext.jsx'

// Прогноз расходов до конца месяца и предупреждения о слишком быстрых тратах.
// Если бюджет на месяц не задан, карточку не показываем.
export default function ForecastCard({ month }) {
  const { version } = useApp()
  const [data, setData] = useState(null)

  useEffect(() => {
    let cancelled = false
    api
      .forecast(month)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null))
    return () => {
      cancelled = true
    }
  }, [month, version])

  if (!data) return null

  const pace = data.projected_total !== null
  const share = pace ? Math.min((data.projected_total / data.limit) * 100, 100) : 0

  return (
    <section className={`card forecast forecast-${data.level}`} aria-label="Прогноз расходов">
      <h2>Прогноз до конца месяца</h2>
      {data.alerts.map((a) => (
        <p
          key={a.code}
          className={`forecast-msg ${a.level}`}
          role={a.level === 'danger' || a.level === 'exceeded' ? 'alert' : undefined}
        >
          {a.message}
        </p>
      ))}
      {pace && (
        <>
          <div className="cat-track forecast-track" role="img" aria-label={`Прогноз: ${Math.round(share)}% бюджета`}>
            <div className="cat-fill" style={{ width: `${share}%` }} />
          </div>
          <p className="small-note">
            В среднем {money(data.daily_average)} в день · прогноз {money(data.projected_total)} из {money(data.limit)}
            {data.safe_daily_limit !== null && ` · безопасно тратить до ${money(data.safe_daily_limit)} в день`}
          </p>
        </>
      )}
    </section>
  )
}
