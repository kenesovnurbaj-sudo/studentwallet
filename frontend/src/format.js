const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })

export const money = (value) => `${number.format(value)} ₸`

// Сегодняшняя дата в формате ГГГГ-ММ-ДД по местному времени
export const todayISO = () => new Date().toLocaleDateString('en-CA')

// Текущий месяц в формате ГГГГ-ММ (как ждёт backend)
export const monthISO = () => todayISO().slice(0, 7)

export const shortDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })

export const monthTitle = (iso) =>
  new Date(`${iso}-01T00:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })

// 1 день, 2 дня, 5 дней
export function daysWord(n) {
  const last = n % 10
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 14) return 'дней'
  if (last === 1) return 'день'
  if (last >= 2 && last <= 4) return 'дня'
  return 'дней'
}

// Сдвиг месяца: shiftMonth('2026-01', -1) → '2025-12'
export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

// Первый и последний день месяца в формате ГГГГ-ММ-ДД
export function monthBounds(month) {
  return [`${month}-01`, `${month}-${String(daysInMonth(month)).padStart(2, '0')}`]
}

// «ноябрь 2026» → «Ноябрь 2026»
export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// Скачивание CSV, который корректно открывается в Excel (BOM + точка с запятой)
export function downloadCSV(filename, rows) {
  const escape = (v) => {
    const s = String(v ?? '')
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const text = '﻿' + rows.map((r) => r.map(escape).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// Как показать человека под именем: «@tututu», а если юзернейма нет, то email
export const handle = (u) => (u.username ? `@${u.username}` : u.email)
