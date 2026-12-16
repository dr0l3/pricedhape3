import { useState } from 'react'
import { CalendarCheck, CalendarDays, ChevronRight } from 'lucide-react'
import { type Loan, date, fullDate, matchesStatus, timeLeft, reminder, isOpen, awaitingPickup } from './model'
import { Art, Badge, Empty } from './Shared'
import { useLibrary } from './context'

export function Progress({ loan }: { loan: Loan }) {
  const { now } = useLibrary()
  return (
    <div className={'progress' + (now >= loan.due ? ' danger' : loan.due <= now + reminder ? ' soon' : '')}>
      <progress
        aria-label="Loan time elapsed"
        max={loan.due - loan.borrowed}
        value={Math.min(loan.due, now) - loan.borrowed}
      />
      {timeLeft(loan.due, now)}
    </div>
  )
}

function LoanRow({ loan }: { loan: Loan }) {
  const {
    library: { tools, member },
    now,
    open,
  } = useLibrary()
  const tool = tools.find((t) => t.id === loan.tool)!
  const active = isOpen(loan)
  const pending = awaitingPickup(loan)
  const start = loan.pickedUp ?? loan.borrowed
  const end = loan.canceled ?? loan.returned ?? loan.due
  return (
    <article className="loan-row">
      <Art tool={tool} />
      <div className="loan-who">
        <h3>{tool.name}</h3>
        <span>
          {pending ? 'Reserved for ' : active && loan.pickedUp != null ? 'With ' : ''}
          {loan.borrower}
        </span>
      </div>
      <div className="loan-dates">
        <span title={fullDate(start)}>
          <CalendarDays size={15} />
          {loan.pickedUp != null ? 'Picked up' : loan.pickupRequired ? 'Reserved' : 'Borrowed'} {date(start)}
        </span>
        <span title={fullDate(end)} className={active && now >= end ? 'danger' : ''}>
          <CalendarCheck size={15} />
          {loan.canceled != null ? 'Canceled' : loan.returned != null ? 'Returned' : 'Due'} {date(end)}
        </span>
      </div>
      <div className="loan-status">
        <Badge now={now} loan={loan} />
        {active && <Progress loan={loan} />}
      </div>
      <button
        className="icon-btn stretched"
        aria-label={'Loan details for ' + tool.name}
        onClick={() => open({ kind: 'tool', mode: 'view', id: tool.id, loan: loan.id })}
      >
        <ChevronRight size={20} />
      </button>
      {active && member && (
        <button
          className={'btn small ' + (pending ? 'primary' : 'secondary')}
          aria-label={(pending ? 'Pick up ' : 'Return ') + tool.name}
          onClick={() =>
            open({ kind: 'tool', mode: pending ? 'pickup' : 'return', id: tool.id, loan: loan.id })
          }
        >
          {pending ? 'Pick up' : 'Return'}
        </button>
      )}
    </article>
  )
}

export default function Loans({ activeOnly }: { activeOnly: boolean }) {
  const {
    library: { loans },
    now,
    go,
  } = useLibrary()
  const [filter, setFilter] = useState(activeOnly ? 'Active' : 'All loans')
  const rows = activeOnly ? loans.filter(isOpen) : loans
  const options = activeOnly
    ? ['Active', 'Awaiting pickup', 'On loan', 'Overdue']
    : ['All loans', 'Awaiting pickup', 'On loan', 'Overdue', 'Returned']
  if (rows.some((l) => l.canceled != null) || filter === 'Canceled') options.push('Canceled')
  const visible = rows.filter(
    (l) => filter === 'All loans' || (filter === 'Active' ? isOpen(l) : matchesStatus(l, filter, now)),
  )
  const latest = (l: Loan) => l.canceled ?? l.returned ?? l.pickedUp ?? l.borrowed
  if (filter === 'All loans' || filter === 'Returned' || filter === 'Canceled')
    visible.sort((a, b) => latest(b) - latest(a))
  else visible.sort((a, b) => a.due - b.due)
  return (
    <>
      <div className="page-intro">
        <div>
          <h1>{activeOnly ? 'Active loans' : 'History'}</h1>
          <p>
            {activeOnly
              ? 'Manage pickups and returns for all borrowers.'
              : 'See who reserved, picked up or returned each tool.'}
          </p>
        </div>
      </div>
      <div className="tabs">
        {options.map((tab) => (
          <button key={tab} aria-pressed={tab === filter} onClick={() => setFilter(tab)}>
            {tab}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="records">
          {visible.map((loan) => (
            <LoanRow key={loan.id} loan={loan} />
          ))}
        </div>
      ) : (
        <Empty
          heading={
            filter === 'Overdue'
              ? 'No overdue loans'
              : filter === 'Awaiting pickup'
                ? 'No tools awaiting pickup'
                : filter === 'Returned'
                  ? 'No returns yet'
                  : 'No loans here yet'
          }
        >
          <button className="btn secondary" onClick={() => go('library')}>
            Browse the library
          </button>
        </Empty>
      )}
    </>
  )
}
