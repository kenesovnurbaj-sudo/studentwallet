// Unit tests for src/format.js. Run: node --test tests/
import test from 'node:test'
import assert from 'node:assert/strict'
import { daysInMonth, daysWord, downloadCSV, handle, money, monthBounds, shiftMonth } from '../src/format.js'

test('US-11: month bounds and switching between months', () => {
  assert.deepEqual(monthBounds('2026-02'), ['2026-02-01', '2026-02-28'])
  assert.equal(daysInMonth('2028-02'), 29)
  assert.equal(shiftMonth('2026-01', -1), '2025-12')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
})

test('US-6: the word "day" agrees with the number', () => {
  assert.deepEqual([1, 2, 5, 11, 21, 22].map(daysWord), ['день', 'дня', 'дней', 'дней', 'день', 'дня'])
})

test('US-14: money is shown with separators and the tenge sign', () => {
  assert.equal(money(120000).replace(/\s/g, ' '), '120 000 ₸')
  assert.equal(money(1606.88).replace(/\s/g, ' '), '1 606,88 ₸')
})

test('US-16: CSV has a BOM, semicolons and escaped quotes', async () => {
  let blob, link
  URL.createObjectURL = (b) => ((blob = b), 'blob:test')
  URL.revokeObjectURL = () => {}
  globalThis.document = {
    createElement: () => (link = { click() {}, remove() {} }),
    body: { appendChild() {} },
  }
  downloadCSV('studentwallet-2026-12.csv', [
    ['Дата', 'Сумма', 'Комментарий'],
    ['2026-12-01', '1500,5', 'кофе; "Латте"'],
  ])
  const bytes = new Uint8Array(await blob.arrayBuffer())
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf])
  assert.equal(link.download, 'studentwallet-2026-12.csv')
  assert.equal(
    new TextDecoder().decode(bytes),
    'Дата;Сумма;Комментарий\r\n2026-12-01;1500,5;"кофе; ""Латте"""',
  )
})

test('US-17: a friend is shown by username, or by email when there is none', () => {
  assert.equal(handle({ username: 'aliya', email: 'a@b.kz' }), '@aliya')
  assert.equal(handle({ username: null, email: 'a@b.kz' }), 'a@b.kz')
})
