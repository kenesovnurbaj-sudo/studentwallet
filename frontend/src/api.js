// Все обращения к backend собраны здесь. Адреса совпадают с Swagger (/docs).

const TOKEN_KEY = 'studentwallet_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

let onUnauthorized = null
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const KNOWN_ERRORS = {
  'Invalid email or password': 'Неверный email или пароль',
  'Email domain does not exist': 'Такой почты не существует. Проверьте адрес и домен (например, gmail.com)',
  'Expense already split': 'Эта трата уже разделена с друзьями',
  'Only expenses can be split': 'Делить можно только расходы, не доходы',
  'Username already taken': 'Этот юзернейм уже занят. Попробуйте другой',
  'Email already registered': 'Этот email уже зарегистрирован. Попробуйте войти',
  'User is blocked': 'Аккаунт заблокирован администратором',
  'Unknown category': 'Выбрана неизвестная категория',
  'Not authenticated': 'Войдите в аккаунт',
  'Invalid or expired token': 'Сессия закончилась. Войдите снова',
  'No budget set for this month': 'Бюджет на этот месяц не задан',
  'User not found': 'Пользователь с таким email не зарегистрирован',
  'Cannot add yourself': 'Нельзя добавить в друзья самого себя',
  'Already friends': 'Вы уже друзья',
  'Friend request already sent': 'Заявка уже отправлена, ждём ответа',
  'Only incoming requests can be answered': 'Ответить можно только на входящую заявку',
  'Friendship not found': 'Друг не найден. Обновите страницу',
  'Not friends yet': 'Заявка ещё не принята',
  'Settle debts first': 'Сначала рассчитайтесь: между вами есть долг',
  'Payer must be you or your friend': 'Платить может только вы или ваш друг',
  'Participants must be your friends': 'Делить можно только с друзьями',
  'If a friend paid, split only between you and them':
    'Если платил друг, делите только между собой и им',
  'Add at least one friend': 'Выберите хотя бы одного друга',
  'AI unavailable': 'WALL·E сейчас недоступен. Попробуйте позже',
  'Could not find an amount': 'Не нашёл сумму. Напишите число, например «обед 2500»',
  'Could not read statement': 'Не удалось прочитать выписку. Нужен PDF-файл выписки Kaspi Gold на английском',
  'File too large': 'Файл слишком большой (максимум 5 МБ)',
  'Too many rows': 'В выписке слишком много операций (максимум 1000)',
  'Duplicate category': 'Категория указана дважды',
  'No categories to split between': 'Нет категорий для распределения',
  'Expense not found': 'Запись не найдена. Обновите страницу',
  'Not your expense': 'Это чужая запись',
  'Category already exists': 'Такая категория уже есть',
  'Category not found': 'Категория не найдена. Обновите страницу',
  'Not your category': 'Стандартные и чужие категории менять нельзя',
  'Goal not found': 'Цель не найдена. Обновите страницу',
  'Not your goal': 'Это чужая цель',
}

// Понятный текст для ошибки проверки полей (422) по имени поля
const FIELD_ERRORS = {
  password: 'Пароль: не короче 8 символов, хотя бы одна буква и одна цифра',
  email: 'Введите корректный email',
  amount: 'Сумма: больше нуля, не больше 100 млн и не больше 2 знаков после запятой',
  limit_amount: 'Лимит: больше нуля и не больше 2 знаков после запятой',
  participant_ids: 'Выберите участников',
  name: 'Введите название',
  username: 'Юзернейм: 3–20 символов, латиница, цифры и _, начинается с буквы',
  title: 'Введите название цели',
  target_amount: 'Сумма цели: больше нуля, не больше 100 млн и не больше 2 знаков после запятой',
  deadline: 'Срок не может быть в прошлом',
  spent_at: 'Дата не может быть в будущем',
}

function errorText(data, status) {
  const detail = data && data.detail
  if (status === 422 && typeof detail === 'string' && KNOWN_ERRORS[detail]) return KNOWN_ERRORS[detail]
  if (status === 422) {
    const field = Array.isArray(detail) && detail[0]?.loc?.[detail[0].loc.length - 1]
    return FIELD_ERRORS[field] || 'Проверьте правильность заполнения полей'
  }
  if (typeof detail === 'string') return KNOWN_ERRORS[detail] || detail
  if (status >= 500) return 'Ошибка сервера. Попробуйте ещё раз'
  return 'Не удалось выполнить запрос'
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {}
  const token = getToken()
  const isForm = body instanceof FormData // браузер сам выставит Content-Type с boundary
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (auth && token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте, что backend запущен')
  }

  if (res.status === 204) return null

  let data = null
  try {
    data = await res.json()
  } catch {
    // пустой или не-JSON ответ
  }

  if (!res.ok) {
    if (res.status === 401 && auth && token && onUnauthorized) onUnauthorized()
    throw new ApiError(res.status, errorText(data, res.status))
  }
  return data
}

function query(params) {
  const pairs = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  if (!pairs.length) return ''
  return '?' + pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
}

export const api = {
  register: (data) => request('/auth/register', { method: 'POST', body: data, auth: false }),
  login: (data) => request('/auth/login', { method: 'POST', body: data, auth: false }),
  me: () => request('/auth/me'),
  updateUsername: (username) => request('/auth/username', { method: 'PATCH', body: { username } }),
  categories: () => request('/categories'),
  addCategory: (data) => request('/categories', { method: 'POST', body: data }),
  updateCategory: (id, data) => request(`/categories/${id}`, { method: 'PUT', body: data }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: 'DELETE' }),
  // Цели накопления
  goals: () => request('/goals'),
  addGoal: (data) => request('/goals', { method: 'POST', body: data }),
  updateGoal: (id, data) => request(`/goals/${id}`, { method: 'PUT', body: data }),
  depositGoal: (id, amount) => request(`/goals/${id}/deposit`, { method: 'POST', body: { amount } }),
  deleteGoal: (id) => request(`/goals/${id}`, { method: 'DELETE' }),
  // params: { date_from, date_to, category_id } — пустые значения не отправляются
  expenses: (params = {}) => request(`/expenses${query(params)}`),
  addExpense: (data) => request('/expenses', { method: 'POST', body: data }),
  updateExpense: (id, data) => request(`/expenses/${id}`, { method: 'PUT', body: data }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  budgets: (month) => request(`/budgets?month=${encodeURIComponent(month)}`),
  setBudget: (data) => request('/budgets', { method: 'PUT', body: data }),
  // Друзья и общие траты
  friends: () => request('/friends'),
  // «@tututu» или просто «tututu» — юзернейм, всё с «@» внутри — email
  addFriend: (who) =>
    request('/friends', {
      method: 'POST',
      body: who.startsWith('@') || !who.includes('@') ? { username: who } : { email: who },
    }),
  answerFriend: (id, status) => request(`/friends/${id}`, { method: 'PATCH', body: { status } }),
  removeFriend: (id) => request(`/friends/${id}`, { method: 'DELETE' }),
  balances: () => request('/friends/balances'),
  settle: (id) => request(`/friends/${id}/settle`, { method: 'POST' }),
  sharedExpenses: () => request('/shared-expenses'),
  addSharedExpense: (data) => request('/shared-expenses', { method: 'POST', body: data }),
  // Массовая смена категории, импорт выписки, прогноз, ИИ
  splitExpense: (id, participantIds) =>
    request(`/expenses/${id}/split`, { method: 'POST', body: { participant_ids: participantIds } }),
  bulkCategory: (ids, categoryId) =>
    request('/expenses/bulk-category', { method: 'POST', body: { ids, category_id: categoryId } }),
  importKaspi: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/import/kaspi', { method: 'POST', body: form })
  },
  importCommit: (rows) => request('/import/commit', { method: 'POST', body: { rows } }),
  monthlyReports: () => request('/reports/monthly'),
  forecast: (month) => request(`/budget/forecast?month=${encodeURIComponent(month)}`),
  budgetSplit: (month) => request(`/ai/budget-split?month=${encodeURIComponent(month)}`),
  saveBudgetSplit: (month, items) => request('/budgets/split', { method: 'PUT', body: { month, items } }),
  parseExpense: (text) => request('/ai/parse-expense', { method: 'POST', body: { text } }),
  chat: (messages) => request('/assistant/chat', { method: 'POST', body: { messages } }),
  summary: (month) => request(`/budget/summary?month=${encodeURIComponent(month)}`),
}
