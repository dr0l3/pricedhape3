import { List, CalendarDays, History, LogOut } from 'lucide-react'
import { isOpen, type Page } from './model'
import { useLibrary } from './context'

export default function Header({ page }: { page: Page }) {
  const {
    library: { loans, member, demo },
    go,
    update,
  } = useLibrary()
  const active = loans.filter(isOpen).length
  const links = [
    ['library', 'Tool library', List],
    ['loans', 'Active loans', CalendarDays],
    ['activity', 'History', History],
  ] as const
  return (
    <header className="top">
      <div className="container top-inner">
        <a
          className="brand"
          href="#library"
          onClick={(e) => {
            e.preventDefault()
            go('library')
          }}
        >
          <img width={42} src="/brand.svg" alt="" />
          Toolshare
        </a>
        <nav aria-label="Main">
          {links.map(([key, label, Icon]) => (
            <a
              key={key}
              href={'#' + key}
              aria-current={page === key ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault()
                go(key)
              }}
            >
              <Icon size={18} />
              {label}
              {key === 'loans' && <span className="counter">{active}</span>}
            </a>
          ))}
        </nav>
        {member && (
          <div className="actions">
            <span className="person-name">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            {!demo && (
              <button
                className="icon-btn"
                aria-label="Sign out"
                onClick={() => update('session', { action: 'logout' })}
              >
                <LogOut size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
