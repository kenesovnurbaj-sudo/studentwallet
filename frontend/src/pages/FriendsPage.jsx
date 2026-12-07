import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../components/AppContext.jsx'
import Modal from '../components/Modal.jsx'
import SharedExpenseForm from '../components/SharedExpenseForm.jsx'
import { handle, money, shortDate } from '../format.js'

const displayName = (u) => u.full_name || handle(u)
// Вторая строка: @юзернейм, если сверху уже стоит имя (иначе юзернейм и так в заголовке)
const handleLine = (u) => (u.full_name ? `${handle(u)} · ` : '')
const initial = (u) => displayName(u).trim().charAt(0).toUpperCase()

// Друзья: заявки, общие траты, баланс с каждым и «Рассчитались».
export default function FriendsPage() {
  const { user, categories, version, notifyChanged, toast } = useApp()
  const [data, setData] = useState(null) // null = грузится
  const [error, setError] = useState('')
  const [sharedOpen, setSharedOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      const [friendships, balances, shared] = await Promise.all([
        api.friends(),
        api.balances(),
        api.sharedExpenses(),
      ])
      setData({ friendships, balances, shared })
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load, version])

  // Действие с обработкой ошибки и сообщением об успехе
  async function act(fn, success) {
    setError('')
    try {
      await fn()
      if (success) toast(success)
      notifyChanged()
    } catch (err) {
      setError(err.message)
    }
  }

  if (data === null) {
    return (
      <>
        <h1 className="page-title">Друзья</h1>
        {error ? (
          <p className="error banner" role="alert">
            {error}
          </p>
        ) : (
          <p className="empty" aria-busy="true">
            Загружаем…
          </p>
        )}
      </>
    )
  }

  const incoming = data.friendships.filter((f) => f.direction === 'incoming')
  const outgoing = data.friendships.filter((f) => f.direction === 'outgoing')
  const friends = data.balances.map((b) => b.friend)
  const owedToMe = data.balances.filter((b) => b.balance > 0).reduce((s, b) => s + b.balance, 0)
  const iOwe = data.balances.filter((b) => b.balance < 0).reduce((s, b) => s - b.balance, 0)

  const names = { [user.id]: 'вы' }
  for (const f of friends) names[f.id] = displayName(f)

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Друзья</h1>
        {friends.length > 0 && (
          <button className="primary" type="button" onClick={() => setSharedOpen(true)}>
            + Общая трата
          </button>
        )}
      </div>

      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}

      {incoming.length > 0 && (
        <section className="card attention">
          <h2>Заявки в друзья</h2>
          <ul className="rows">
            {incoming.map((f) => (
              <li key={f.id} className="row-item">
                <span className="row-icon avatar-sm" aria-hidden="true">
                  {initial(f.friend)}
                </span>
                <span className="row-main">
                  <span className="row-title">{displayName(f.friend)}</span>
                  <span className="row-sub">{handle(f.friend)}</span>
                </span>
                <span className="row-buttons">
                  <button
                    className="primary small"
                    type="button"
                    onClick={() => act(() => api.answerFriend(f.id, 'accepted'), 'Заявка принята')}
                  >
                    Принять
                  </button>
                  <button
                    className="secondary small"
                    type="button"
                    onClick={() => act(() => api.answerFriend(f.id, 'declined'), 'Заявка отклонена')}
                  >
                    Отклонить
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {friends.length > 0 && (
        <div className="stats two">
          <div className="stat">
            <span className="stat-label">Вам должны</span>
            <span className="stat-value plus">{money(owedToMe)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Вы должны</span>
            <span className={`stat-value ${iOwe ? 'minus' : ''}`}>{money(iOwe)}</span>
          </div>
        </div>
      )}

      <section className="card">
        <h2>Мои друзья</h2>
        {friends.length === 0 ? (
          <p className="empty">
            Добавьте друга по @юзернейму или email: он должен быть зарегистрирован в StudentWallet. После того как он примет
            заявку, можно делить траты.
          </p>
        ) : (
          <ul className="rows">
            {data.balances.map((b) => (
              <BalanceRow
                key={b.friendship_id}
                item={b}
                onSettle={() => {
                  if (window.confirm(`Отметить, что вы рассчитались с ${displayName(b.friend)}?`))
                    act(() => api.settle(b.friendship_id), 'Долги закрыты')
                }}
                onRemove={() => {
                  if (window.confirm(`Удалить ${displayName(b.friend)} из друзей?`))
                    act(() => api.removeFriend(b.friendship_id), 'Друг удалён')
                }}
              />
            ))}
          </ul>
        )}

        <AddFriend
          onAdded={(f) => {
            toast(f.status === 'accepted' ? 'Вы теперь друзья' : 'Заявка отправлена')
            notifyChanged()
          }}
        />

        {outgoing.length > 0 && (
          <>
            <h3 className="sub-title">Ждут ответа</h3>
            <ul className="rows">
              {outgoing.map((f) => (
                <li key={f.id} className="row-item">
                  <span className="row-icon avatar-sm muted" aria-hidden="true">
                    {initial(f.friend)}
                  </span>
                  <span className="row-main">
                    <span className="row-title">{displayName(f.friend)}</span>
                    <span className="row-sub">{handleLine(f.friend)}Заявка отправлена</span>
                  </span>
                  <button
                    className="link"
                    type="button"
                    onClick={() => act(() => api.removeFriend(f.id), 'Заявка отменена')}
                  >
                    Отменить
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <h2>Общие траты</h2>
        {data.shared.length === 0 ? (
          <p className="empty">
            {friends.length
              ? 'Пока нет. Нажмите «+ Общая трата», когда заплатите за кого-то или кто-то за вас.'
              : 'Появятся, когда добавите друзей.'}
          </p>
        ) : (
          <ul className="rows">
            {data.shared.slice(0, 20).map((s) => (
              <SharedRow key={s.id} item={s} meId={user.id} names={names} />
            ))}
          </ul>
        )}
      </section>

      {sharedOpen && (
        <Modal title="Общая трата" onClose={() => setSharedOpen(false)}>
          <SharedExpenseForm
            me={user}
            friends={friends}
            categories={categories}
            onSaved={() => {
              setSharedOpen(false)
              notifyChanged()
              toast('Общая трата добавлена')
            }}
          />
        </Modal>
      )}
    </>
  )
}

function BalanceRow({ item, onSettle, onRemove }) {
  const { friend, balance } = item
  const text =
    balance > 0
      ? `Вам должны ${money(balance)}`
      : balance < 0
        ? `Вы должны ${money(-balance)}`
        : 'Вы в расчёте'
  return (
    <li className="row-item">
      <span className="row-icon avatar-sm" aria-hidden="true">
        {initial(friend)}
      </span>
      <span className="row-main">
        <span className="row-title">{displayName(friend)}</span>
        <span className="row-sub">
          {handleLine(friend)}
          <span className={balance > 0 ? 'plus' : balance < 0 ? 'minus' : ''}>{text}</span>
        </span>
      </span>
      {balance !== 0 ? (
        <button className="secondary small" type="button" onClick={onSettle}>
          Рассчитались
        </button>
      ) : (
        <button
          className="icon-btn"
          type="button"
          onClick={onRemove}
          aria-label={`Удалить ${displayName(friend)} из друзей`}
          title="Удалить из друзей"
        >
          ×
        </button>
      )}
    </li>
  )
}

function SharedRow({ item, meId, names }) {
  const mine = item.parts.find((p) => p.user_id === meId)
  const iPaid = item.payer_id === meId
  const others = item.parts.filter((p) => p.user_id !== item.payer_id)
  const allSettled = others.every((p) => p.settled)
  const who = item.parts.map((p) => names[p.user_id] || 'участник').join(', ')
  return (
    <li className="row-item">
      <span className="row-icon" aria-hidden="true">
        🤝
      </span>
      <span className="row-main">
        <span className="row-title">{item.note || 'Общая трата'}</span>
        <span className="row-sub">
          {shortDate(item.spent_at)} · платёж: {iPaid ? 'вы' : names[item.payer_id] || 'друг'} · делили: {who}
          {allSettled && others.length > 0 ? ' · рассчитались' : ''}
        </span>
      </span>
      <span className="row-amount-col">
        <span className="row-amount">{money(item.amount)}</span>
        {mine && <span className="row-sub">ваша доля {money(mine.share_amount)}</span>}
      </span>
    </li>
  )
}

function AddFriend({ onAdded }) {
  const [who, setWho] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const f = await api.addFriend(who.trim())
      setWho('')
      onAdded(f)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="add-friend" onSubmit={submit}>
      <label className="grow">
        <span className="sr-only">Юзернейм или email друга</span>
        <input
          required
          value={who}
          onChange={(e) => setWho(e.target.value)}
          placeholder="@юзернейм или email друга"
          autoComplete="off"
          autoCapitalize="none"
        />
      </label>
      <button className="secondary" type="submit" disabled={busy}>
        {busy ? '…' : 'Добавить'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
