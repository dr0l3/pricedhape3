export type Page = 'library' | 'loans' | 'activity'
export type Person = { id: number; name: string; avatar: number | null }
export type Member = Person & { seen: number }
export type Tool = {
  id: number
  name: string
  category: string
  description: string
  location: string
  image: string
  saved: number
}
export type Loan = {
  id: number
  tool: number
  member: number | null
  avatar: number | null
  borrower: string
  borrowed: number
  due: number
  pickupRequired: number
  pickedUp: number | null
  canceled: number | null
  returned: number | null
}
export type Library = {
  tools: Tool[]
  loans: Loan[]
  member: Member | null
  now: number
  duration: number
  demo: boolean
  needsSetup: boolean
  categories: string[]
  images: Pick<Tool, 'image' | 'name' | 'category'>[]
}
export type Dialog =
  | {
      kind: 'tool'
      id: number
      mode: 'view' | 'borrow' | 'edit' | 'pickup' | 'cancel' | 'return'
      loan?: number
    }
  | { kind: 'add' | 'register' | 'login' }

export const day = 86_400_000
export const reminder = 2 * day
export const date = (time: number) =>
  new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const fullDate = (time: number) =>
  new Date(time).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const days = (count: number) => (count === 1 ? '1 day' : count + ' days')
export function timeLeft(due: number, now: number) {
  const left = due - now
  if (left <= 0) return left > -day ? 'Overdue' : days(Math.floor(-left / day)) + ' overdue'
  if (left <= 3600000) return 'Due within an hour'
  if (left < day) return 'Due in ' + Math.ceil(left / 3600000) + ' hours'
  return days(Math.ceil(left / day)) + ' left'
}
export function isOpen(loan: Loan) {
  return loan.returned == null && loan.canceled == null
}
export function awaitingPickup(loan: Loan) {
  return isOpen(loan) && !!loan.pickupRequired && loan.pickedUp == null
}
export function status(loan: Loan | undefined, now: number) {
  if (!loan) return 'Available'
  if (loan.canceled != null) return 'Canceled'
  if (loan.returned != null) return 'Returned'
  if (awaitingPickup(loan)) return 'Awaiting pickup'
  return now >= loan.due ? 'Overdue' : 'On loan'
}
export function matchesStatus(loan: Loan | undefined, filter: string, now: number) {
  // An uncollected tool can be past its deadline and still be at the pickup spot.
  if (filter === 'Overdue') return !!loan && isOpen(loan) && now >= loan.due
  return status(loan, now) === filter
}

export async function request(path: string, changes?: object): Promise<Library> {
  const response = await fetch(
    '/api/' + path,
    changes && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    },
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Unable to update the library.')
  return data
}
