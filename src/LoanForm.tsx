import { useState, type FormEvent } from 'react'
import { CalendarDays, ChevronDown, MapPin } from 'lucide-react'
import { useLibrary } from './context'
import { Art } from './Shared'
import { date, day, days, isOpen, type Tool, type Loan } from './model'

// Use local calendar dates, including when a loan spans a daylight saving change.
function localDay(time: number) {
  const d = new Date(time)
  return new Date(time - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
function atDate(value: string, time: number) {
  const d = new Date(value + 'T00:00:00')
  const clock = new Date(time)
  d.setHours(clock.getHours(), clock.getMinutes(), clock.getSeconds(), clock.getMilliseconds())
  return d.getTime()
}
function plus(start: string, length: number) {
  const time = Date.parse(start) + length * day
  return Number.isInteger(length) && Number.isFinite(time) && time <= Date.parse('9999-12-31')
    ? new Date(time).toISOString().slice(0, 10)
    : ''
}
export default function LoanForm({
  tool,
  loan,
  unavailable,
}: {
  tool: Tool
  loan?: Loan
  unavailable?: boolean
}) {
  const {
    library: { duration },
    now,
    open,
    update,
    busy,
    error,
  } = useLibrary()
  const [name, setName] = useState('')
  const [choice, setChoice] = useState('')
  const [expanded, setExpanded] = useState(!!loan)
  const [initial] = useState(loan?.borrowed ?? now)
  const [start, setStart] = useState(localDay(initial))
  const [end, setEnd] = useState(loan ? localDay(loan.due) : plus(start, duration / day))
  const [length, setLength] = useState(String((Date.parse(end) - Date.parse(start)) / day))
  const startAt =
    start > localDay(now) && start !== localDay(initial)
      ? new Date(start + 'T00:00:00').getTime()
      : atDate(start, initial)
  const dueAt = atDate(end, loan?.due ?? initial)
  const collected = choice === 'collected'
  const invalid =
    unavailable || (loan && !isOpen(loan))
      ? 'This tool’s status changed. Reopen it to check the latest details.'
      : !Number.isInteger(Number(length)) || Number(length) < 1 || !start || !end || !(dueAt > startAt)
        ? 'Choose a due date after the start date.'
        : collected && startAt > now
          ? 'Use today or an earlier date for a tool already picked up.'
          : loan?.pickedUp != null && startAt > loan.pickedUp
            ? 'The start date must be on or before pickup.'
            : ''
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (invalid || (!loan && (!choice || name.trim().length < 2))) return
    const path = 'tools/' + tool.id + '/'
    const custom =
      loan ||
      start !== localDay(initial) ||
      Number(length) !== duration / day ||
      localDay(initial + duration) !== end
    if (
      await update(
        path + (loan ? 'schedule' : 'borrow'),
        { loan: loan?.id, borrower: name.trim(), collected, ...(custom ? { startAt, dueAt } : {}) },
        loan
          ? 'Loan dates updated'
          : tool.name + (collected ? ' loaned to ' : ' reserved for ') + name.trim(),
      )
    )
      open(null)
  }
  return (
    <form className="loan-form" onSubmit={submit}>
      <div className="loan-heading">
        <Art tool={tool} />
        <div>
          <small>{loan ? 'Edit loan dates' : 'New loan'}</small>
          <h2 id="modal-heading">{tool.name}</h2>
          <span>
            <MapPin size={14} />
            {tool.location}
          </span>
        </div>
      </div>
      {loan ? (
        <p>
          Borrower <strong>{loan.borrower}</strong>
        </p>
      ) : (
        <>
          <label className="name-field">
            Borrower name
            <input
              autoFocus
              data-autofocus=""
              autoComplete="off"
              placeholder="Type the borrower’s name"
              required
              minLength={2}
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <fieldset>
            <legend>Where is the tool?</legend>
            {[
              ['reserved', 'Awaiting pickup', 'The tool is still here, reserved for the borrower.'],
              ['collected', 'Picked up', 'The borrower has the tool.'],
            ].map(([value, label, hint]) => (
              <label className="loan-choice" key={value}>
                <input
                  type="radio"
                  name="status"
                  required
                  value={value}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                />
                <span>
                  {label}
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
        </>
      )}
      <section className="schedule">
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <CalendarDays size={18} />
          <span>
            {start && end
              ? (start === localDay(now) ? 'Today' : date(startAt)) +
                ' – ' +
                date(dueAt) +
                ' · ' +
                days(Number(length))
              : 'Loan dates'}
          </span>
          <b>{expanded ? 'Hide' : 'Edit dates'}</b>
          <ChevronDown size={16} />
        </button>
        {expanded && (
          <div className="schedule-fields">
            <label>
              Start date
              <input
                type="date"
                required
                value={start}
                onChange={(e) => {
                  setStart(e.target.value)
                  setEnd(plus(e.target.value, Number(length)))
                }}
              />
            </label>
            <label>
              Duration (days)
              <input
                type="number"
                min="1"
                step="1"
                required
                value={length}
                onChange={(e) => {
                  setLength(e.target.value)
                  setEnd(plus(start, Number(e.target.value)))
                }}
              />
            </label>
            <label>
              Due date
              <input
                type="date"
                required
                min={plus(start, 1)}
                value={end}
                onChange={(e) => {
                  const next = e.target.value
                  setEnd(next)
                  setLength(next && start ? String((Date.parse(next) - Date.parse(start)) / day) : '')
                }}
              />
            </label>
          </div>
        )}
      </section>
      {!loan && startAt > now && <small>The tool will be held immediately for this reservation.</small>}
      {(invalid || error) && (
        <p role="alert" className="error">
          {invalid || error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn secondary" onClick={() => open(null)}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={busy || !!invalid || (!loan && (!choice || name.trim().length < 2))}
        >
          {loan ? 'Save dates' : choice === 'reserved' ? 'Reserve tool' : 'Record loan'}
        </button>
      </div>
    </form>
  )
}
