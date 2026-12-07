import { money, shortDate } from '../format.js'

// Одна строка записи. actions — кнопки справа (редактировать, удалить), если нужны.
export default function ExpenseRow({ item, category, showDate = false, actions = null, leading = null }) {
  const income = item.type === 'income'
  const catName = category ? category.name : 'Без категории'
  return (
    <li className="row-item">
      {leading}
      <span className="row-icon" aria-hidden="true">
        {category ? category.icon || '•' : '🧾'}
      </span>
      <span className="row-main">
        <span className="row-title">{item.note || catName}</span>
        <span className="row-sub">
          {catName}
          {item.shared_expense_id && ' · разделено с друзьями'}
          {showDate && `, ${shortDate(item.spent_at)}`}
        </span>
      </span>
      <span className={`row-amount ${income ? 'plus' : ''}`}>
        {income ? '+' : '−'}
        {money(item.amount)}
      </span>
      {actions && <span className="row-actions">{actions}</span>}
    </li>
  )
}
