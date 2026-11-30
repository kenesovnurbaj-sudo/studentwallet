import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'

const HINTS = ['Как у меня с тратами в этом месяце?', 'На чём я могу сэкономить?', 'Хватит ли бюджета до конца месяца?']

// Чат с ИИ-ассистентом WALL·E. Он видит бюджет и последние траты пользователя.
// История диалога хранится только в памяти страницы.
export default function Assistant({ onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy])

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function send(content) {
    const value = content.trim()
    if (!value || busy) return
    const next = [...messages, { role: 'user', content: value }]
    setMessages(next)
    setText('')
    setError('')
    setBusy(true)
    try {
      const { reply } = await api.chat(next)
      setMessages([...next, { role: 'assistant', content: reply }])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="chat" role="dialog" aria-label="WALL·E, помощник по деньгам">
      <header className="chat-head">
        <span className="chat-title">
          <span className="chat-dot" aria-hidden="true" /> WALL·E
        </span>
        <span className="chat-actions">
          {messages.length > 0 && (
            <button type="button" className="link light" onClick={() => setMessages([])}>
              Очистить
            </button>
          )}
          <button type="button" className="chat-close" onClick={onClose} aria-label="Закрыть чат">
            ×
          </button>
        </span>
      </header>

      <div className="chat-body" aria-live="polite">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p>
              Привет! Я WALL·E, помогаю с деньгами. Вижу ваш бюджет и последние траты, поэтому подскажу, где можно
              сэкономить. Спросите что-нибудь:
            </p>
            {HINTS.map((hint) => (
              <button key={hint} type="button" className="chat-hint" onClick={() => send(hint)} disabled={busy}>
                {hint}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <p key={i} className={`bubble ${m.role}`}>
            {m.content}
          </p>
        ))}
        {busy && <p className="bubble assistant typing">WALL·E думает…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <label className="sr-only" htmlFor="chat-input">
          Сообщение
        </label>
        <input
          id="chat-input"
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ваш вопрос…"
          maxLength={2000}
          autoComplete="off"
        />
        <button className="primary" type="submit" disabled={busy || !text.trim()}>
          Отправить
        </button>
      </form>
    </section>
  )
}
