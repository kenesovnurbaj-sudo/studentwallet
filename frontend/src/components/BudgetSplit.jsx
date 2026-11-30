import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { capitalize, money, monthTitle } from '../format.js'
import Modal from './Modal.jsx'

// Предложение ИИ: как разделить месячный бюджет по категориям. Суммы можно поправить перед применением.
export default function BudgetSplit({ month, onSaved, onClose }) {
  const [data, setData] = useState(null)
  const [amounts, setAmounts] = useState({}) // category_id -> строка из поля ввода
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .budgetSplit(month)
      .then((d) => {
        setData(d)
        setAmounts(Object.fromEntries(d.items.map((i) => [i.category_id, String(i.amount)])))
      })
      .catch((err) => setError(err.message))
  }, [month])

  const allocated = data ? data.items.reduce((sum, i) => sum + (Number(amounts[i.category_id]) || 0), 0) : 0
  const diff = data ? data.total - allocated : 0

  async function apply() {
    const items = data.items
      .map((i) => ({ category_id: i.category_id, limit_amount: Number(amounts[i.category_id]) || 0 }))
      .filter((i) => i.limit_amount > 0)
    if (items.length === 0) {
      setError('Введите хотя бы одну сумму больше нуля')
      return
    }
    setError('')
    setBusy(true)
    try {
      const { saved } = await api.saveBudgetSplit(month, items)
      onSaved(`Лимиты сохранены для категорий: ${saved}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Распределить бюджет с ИИ" onClose={() => !busy && onClose()}>
      {!data && !error && <p className="hint">WALL·E думает… Это может занять до минуты.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {data && (
        <>
          <p className="hint">
            {capitalize(monthTitle(month))}: {money(data.total)}. {data.tip}
            {data.source === 'rules' && ' ИИ сейчас недоступен, поэтому показано типичное распределение.'}
          </p>
          <div className="split-list">
            {data.items.map((i) => {
              const value = Number(amounts[i.category_id]) || 0
              return (
                <label key={i.category_id} className="split-row">
                  <span className="split-name">
                    <span aria-hidden="true">{i.icon}</span> {i.category}
                  </span>
                  <span className="split-share">{data.total ? Math.round((value / data.total) * 100) : 0}%</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amounts[i.category_id]}
                    onChange={(e) =>
                      setAmounts({ ...amounts, [i.category_id]: e.target.value.replace(/[^\d]/g, '') })
                    }
                    aria-label={`Сумма для категории ${i.category}`}
                  />
                </label>
              )
            })}
          </div>
          <p className={diff === 0 ? 'ok-note' : 'hint'}>
            Распределено {money(allocated)} из {money(data.total)}
            {diff > 0 && ` (не распределено ${money(diff)})`}
            {diff < 0 && ` (больше бюджета на ${money(-diff)})`}
          </p>
          <div className="row mt">
            <button className="primary" type="button" disabled={busy} onClick={apply}>
              {busy ? 'Сохраняю…' : 'Применить'}
            </button>
            <button className="link" type="button" disabled={busy} onClick={onClose}>
              Отмена
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
