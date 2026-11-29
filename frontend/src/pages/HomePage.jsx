import { useApp } from '../components/AppContext.jsx'
import BudgetHero from '../components/BudgetHero.jsx'
import useMonthData from '../components/useMonthData.js'
import { monthISO } from '../format.js'

export default function HomePage() {
  const { notifyChanged } = useApp()
  const month = monthISO()
  const { summary } = useMonthData(month, { summary: true })
  return <BudgetHero summary={summary} month={month} isCurrent onSaved={notifyChanged} />
}
