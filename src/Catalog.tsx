import { CircleAlert, CircleCheck, CalendarDays, LayoutGrid, List, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  type Tool,
  type Loan,
  date,
  days,
  day,
  matchesStatus,
  fullDate,
  isOpen,
  awaitingPickup,
} from './model'
import { useLibrary } from './context'
import { Art, Badge, Empty, Select } from './Shared'

function ToolCard({
  tool,
  loan,
  list,
  overdue = false,
}: {
  tool: Tool
  loan?: Loan
  list: boolean
  overdue?: boolean
}) {
  const {
    now,
    open,
    library: { duration },
  } = useLibrary()
  const pending = loan && awaitingPickup(loan)
  const late = loan && loan.due <= now
  const action = !loan ? 'New loan' : pending ? 'Pickup' : 'Mark returned'
  const name = loan?.borrower
  const elapsed = loan ? now - loan.due : 0
  const hours = Math.floor(elapsed / 3600000)
  const age =
    elapsed >= day
      ? days(Math.floor(elapsed / day))
      : hours === 0
        ? 'Under 1 hour'
        : hours === 1
          ? '1 hour'
          : hours + ' hours'
  const details = () => open({ kind: 'tool', id: tool.id, mode: 'view', loan: loan?.id })
  const button = (
    <button
      className={'btn small ' + (overdue ? 'primary' : 'secondary')}
      aria-label={action + ' · ' + tool.name}
      onClick={() =>
        open({
          kind: 'tool',
          id: tool.id,
          mode: !loan ? 'borrow' : pending ? 'pickup' : 'return',
          loan: loan?.id,
        })
      }
    >
      {action}
    </button>
  )
  const borrower = name && loan ? <span className="borrower">{name}</span> : <span className="blank">—</span>
  const due = loan ? (
    <time className={late ? 'danger' : ''} title={fullDate(loan.due)}>
      {overdue && 'Due '}
      {date(loan.due)}, {new Date(loan.due).getFullYear()}
      {overdue && (
        <small>
          {new Date(loan.due).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        </small>
      )}
    </time>
  ) : (
    <span className="blank">—</span>
  )
  if (list)
    return (
      <article className={'line-item' + (overdue ? ' collection' : '')}>
        <button className="item-name stretched" onClick={details}>
          <Art tool={tool} />
          <span>
            {tool.name}
            {overdue && pending && <small>Not picked up</small>}
          </span>
        </button>
        {!overdue && <span className="item-category">{tool.category}</span>}
        {overdue ? borrower : <Badge loan={loan} now={now} />}
        {overdue ? due : borrower}
        {overdue ? <span className="late-label">{age + ' overdue'}</span> : due}
        {button}
      </article>
    )
  return (
    <article className="card">
      <div className="stage">
        <Art tool={tool} />
        <Badge loan={loan} now={now} />
      </div>
      <div className="card-content">
        <div className="tool-name">
          <h2>
            <button className="stretched" onClick={details}>
              {tool.name}
            </button>
          </h2>
          <p>{name || tool.category}</p>
        </div>
        <div className="card-bottom">
          <span className="loan-time">
            <CalendarDays size={16} />
            {loan ? 'Due ' + date(loan.due) : days(duration / day)}
          </span>
          {button}
        </div>
      </div>
    </article>
  )
}
export default function Catalog() {
  const {
    library: { tools, loans, categories },
    now,
    open,
  } = useLibrary()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [availability, setAvailability] = useState('Availability')
  const [list, setList] = useState(true)
  const search = useRef<HTMLInputElement>(null)
  const active = new Map(loans.filter(isOpen).map((l) => [l.tool, l]))
  const overdue = [...active.values()].filter((l) => l.due <= now).sort((a, b) => a.due - b.due)
  const searchTerms = query.toLowerCase().trim().split(/\s+/)
  const filtered = tools.filter(
    (tool) =>
      (category === 'All categories' || tool.category === category) &&
      (availability === 'Availability' || matchesStatus(active.get(tool.id), availability, now)) &&
      searchTerms.every((term) =>
        [tool.name, tool.description, tool.category, active.get(tool.id)?.borrower ?? ''].some((s) =>
          s.toLowerCase().includes(term),
        ),
      ),
  )
  const reset = () => {
    setQuery('')
    setCategory('All categories')
    setAvailability('Availability')
  }
  const resultCount = filtered.length + (filtered.length === 1 ? ' tool' : ' tools')
  const switchView = (value: boolean) => {
    setList(value)
  }
  useEffect(() => {
    function focus(event: KeyboardEvent) {
      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !document.querySelector('dialog[open]') &&
        event.target !== search.current
      ) {
        event.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [])

  return (
    <>
      <div className="page-intro">
        <div>
          <h1>Tool library</h1>
        </div>
        <button className="btn primary add" onClick={() => open({ kind: 'add' })}>
          <Plus size={19} />
          Add tool
        </button>
      </div>
      <section className={'overdue-panel' + (!overdue.length ? ' clear' : '')}>
        <h2>
          {overdue.length ? (
            <>
              <CircleAlert size={20} />
              Overdue tools <span>{overdue.length}</span>
            </>
          ) : (
            <>
              <CircleCheck size={19} />
              No overdue tools
            </>
          )}
        </h2>
        {overdue.map((l) => (
          <ToolCard key={l.id} tool={tools.find((t) => t.id === l.tool)!} loan={l} list overdue />
        ))}
      </section>
      <div className="toolbar">
        <label className="searchbox">
          <Search size={20} />
          <input
            ref={search}
            type="text"
            aria-label="Search tools"
            value={query}
            placeholder="Search tools or borrowers..."
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="mobile-count" aria-live="polite">
            {resultCount}
          </span>
          {query && (
            <button
              className="icon-btn"
              aria-label="Clear search"
              onClick={() => {
                setQuery('')
                search.current?.focus()
              }}
            >
              <X size={16} />
            </button>
          )}
        </label>
        <Select
          label="Category"
          value={category}
          options={['All categories', ...categories]}
          onChange={setCategory}
        />
        <Select
          label="Availability"
          value={availability}
          options={['Availability', 'Available', 'Awaiting pickup', 'On loan', 'Overdue']}
          onChange={setAvailability}
        />
        <div className="view-options">
          <span className="results" aria-live="polite">
            {resultCount}
          </span>
          <div className="view-toggle">
            <button
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={!list}
              onClick={() => switchView(false)}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              title="List view"
              aria-label="List view"
              aria-pressed={list}
              onClick={() => switchView(true)}
            >
              <List size={20} />
            </button>
          </div>
        </div>
      </div>
      {filtered.length ? (
        <div className={list ? 'inventory' : 'catalog'}>
          {list && (
            <div className="line-item headings">
              <span>Tool</span>
              <span className="item-category">Category</span>
              <span>Status</span>
              <span>Borrower</span>
              <span>Due date</span>
              <span>Action</span>
            </div>
          )}
          {filtered.map((tool) => (
            <ToolCard list={list} key={tool.id} tool={tool} loan={active.get(tool.id)} />
          ))}
        </div>
      ) : (
        <Empty heading={tools.length ? 'No matching tools' : 'Your library is empty'}>
          {tools.length ? (
            <button className="btn secondary" onClick={reset}>
              Show all tools
            </button>
          ) : (
            <p>Add your first tool to start lending.</p>
          )}
        </Empty>
      )}
    </>
  )
}
