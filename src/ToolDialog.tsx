import LoanForm from './LoanForm'
import { CalendarDays, MapPin, UserRound } from 'lucide-react'
import { useLibrary } from './context'
import { Progress } from './Loans'
import { date, fullDate, isOpen, awaitingPickup, type Dialog } from './model'
import { Art, Badge } from './Shared'

export default function ToolDialog({ dialog }: { dialog: Extract<Dialog, { kind: 'tool' }> }) {
  const {
    library: { tools, loans, member },
    now,
    update,
    open,
    busy,
    error,
  } = useLibrary()
  const tool = tools.find((t) => t.id === dialog.id)!
  const loan = loans.find((l) => l.tool === tool.id && (dialog.loan ? l.id === dialog.loan : isOpen(l)))
  if (dialog.mode === 'edit' || !loan || dialog.mode === 'borrow')
    return (
      <LoanForm
        tool={tool}
        loan={dialog.mode === 'edit' ? loan : undefined}
        unavailable={dialog.mode === 'borrow' && !!loan}
      />
    )
  const mine = !!member
  const active = loan && isOpen(loan)
  const pending = loan && awaitingPickup(loan)
  const due = loan.due
  const returning = dialog.mode === 'return'
  const canceling = dialog.mode === 'cancel'
  const recordingPickup = dialog.mode === 'pickup'
  const canRecordPickup = loan && mine && active && loan.pickedUp == null
  const changed =
    (recordingPickup && !canRecordPickup) ||
    (canceling && !(mine && pending)) ||
    (returning && !(mine && active && !pending))
  const canAct = !changed && (!loan || (active && mine))

  function show(mode: typeof dialog.mode) {
    open({ kind: 'tool', mode, id: tool.id, loan: loan?.id })
  }

  function nextAction() {
    if (!member) return 'login'

    if (canceling) return 'cancel'
    if (returning) return 'return'
    if (recordingPickup || pending) return 'pickup'
    return 'reviewReturn'
  }
  const action = nextAction()
  const labels = {
    login: 'Sign in',

    cancel: 'Release tool',
    pickup: 'Confirm pickup',
    reviewReturn: 'Return tool',
    return: 'Confirm return',
  }
  async function confirm() {
    if (!canAct) return
    if (action === 'login') return open({ kind: 'login' })
    if (action === 'reviewReturn') return show('return')
    const messages = {
      pickup: tool.name + ' picked up · Due ' + date(due),
      cancel: 'Reservation canceled · ' + tool.name + ' is available',
      return: tool.name + ' returned to the library',
    }
    if (await update('tools/' + tool.id + '/' + action, { loan: loan?.id }, messages[action])) open(null)
  }

  const title = canceling ? 'Cancel reservation?' : returning ? 'Return ' + tool.name + '?' : tool.name
  function instructions() {
    if (changed) return null
    if (canceling)
      return (
        'Only cancel if the ' +
        tool.name +
        ' is still at the pickup spot. Other members can reserve it immediately.'
      )
    if (returning)
      return 'Confirm that you’ve collected the tool from ' + loan?.borrower + ' and it’s available again.'
    if (recordingPickup || (pending && mine)) return 'Confirm that the borrower has collected the tool.'
    if (pending) return 'This tool is reserved and waiting to be picked up.'
    return tool.description
  }
  const description = instructions()

  return (
    <>
      <div className="dialog-art">
        <Art tool={tool} />
        <Badge loan={loan} now={now} />
      </div>
      <div className="dialog-body">
        <small>{tool.category}</small>
        <h2 id="modal-heading">{title}</h2>
        {description && <p>{description}</p>}
        <div className="facts">
          <div>
            <MapPin size={17} /> {active && !pending ? 'Return to' : 'Pickup spot'}
            <strong>{member ? tool.location : 'Sign in to see'}</strong>
          </div>
          <div>
            <UserRound size={17} />
            {pending ? 'Reserved for' : 'Borrower'}
            <strong>{loan.borrower}</strong>
          </div>
          <div>
            <CalendarDays size={17} />
            Start date
            <strong>{fullDate(loan.borrowed)}</strong>
          </div>
          {loan && (loan.pickedUp != null || !loan.pickupRequired) && (
            <div>
              <CalendarDays size={17} />
              Picked up <strong>{loan.pickedUp == null ? 'Not recorded' : fullDate(loan.pickedUp)}</strong>
            </div>
          )}
          {loan?.canceled != null ? (
            <div>
              <CalendarDays size={17} /> Canceled <strong>{fullDate(loan.canceled)}</strong>
            </div>
          ) : (
            <div>
              <CalendarDays size={17} />
              Due back
              <strong className={active && now >= due ? 'danger' : ''}>{fullDate(due)}</strong>
            </div>
          )}
          {loan?.returned != null && (
            <div>
              <CalendarDays size={17} />
              Returned <strong>{fullDate(loan.returned)}</strong>
            </div>
          )}
          {active && <Progress loan={loan} />}
        </div>
        {active && !returning && !canceling && (
          <button type="button" className="link" onClick={() => show('edit')}>
            Edit loan dates
          </button>
        )}
        {pending && loan.borrowed > now && <p>Pickup starts on {date(loan.borrowed)}.</p>}
        {(error || changed) && (
          <p className="error" role="alert">
            {error || 'The status of this tool has changed.'}
          </p>
        )}
        <div className="dialog-actions">
          {canAct && pending ? (
            <button
              className="btn secondary"
              disabled={busy}
              onClick={() => show(canceling ? 'pickup' : 'cancel')}
            >
              {canceling ? 'Keep reservation' : 'Cancel reservation'}
            </button>
          ) : canRecordPickup && dialog.mode === 'view' ? (
            <button className="btn secondary" disabled={busy} onClick={() => show('pickup')}>
              Record pickup
            </button>
          ) : (
            <button className="btn secondary" disabled={busy} onClick={() => open(null)}>
              {canAct && (!loan || returning || recordingPickup) ? 'Cancel' : 'Close'}
            </button>
          )}
          {canAct && (
            <button
              className="btn primary"
              disabled={busy || (action === 'pickup' && loan.borrowed > now)}
              onClick={confirm}
            >
              {labels[action]}
            </button>
          )}
        </div>
      </div>
    </>
  )
}
