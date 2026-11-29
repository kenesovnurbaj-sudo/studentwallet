import { capitalize, monthISO, monthTitle, shiftMonth } from '../format.js'
import { useApp } from './AppContext.jsx'

// Переключатель месяца. Месяц общий для Истории и Аналитики.
export default function MonthSwitcher() {
  const { month, setMonth } = useApp()
  const current = monthISO()
  const isCurrent = month === current

  return (
    <nav className="month-nav" aria-label="Выбор месяца">
      <button
        className="icon-btn"
        type="button"
        onClick={() => setMonth(shiftMonth(month, -1))}
        aria-label="Предыдущий месяц"
      >
        ‹
      </button>
      <span className="month-name" aria-live="polite">
        {capitalize(monthTitle(month))}
      </span>
      <button
        className="icon-btn"
        type="button"
        onClick={() => setMonth(shiftMonth(month, 1))}
        disabled={isCurrent}
        aria-label="Следующий месяц"
      >
        ›
      </button>
      {!isCurrent && (
        <button className="link" type="button" onClick={() => setMonth(current)}>
          Текущий месяц
        </button>
      )}
    </nav>
  )
}
