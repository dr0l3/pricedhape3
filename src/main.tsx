import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CheckCircle, X } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import { type Page, type Dialog, type Library, request } from './model'
import { LibraryContext } from './context'
import Header from './Header'
import Catalog from './Catalog'
import Loans from './Loans'
import ToolDialog from './ToolDialog'
import { Accounts, AddTool } from './Forms'
import { Modal } from './Shared'
import './styles.css'

function currentPage(): Page {
  const name = location.hash.slice(1)
  return name === 'loans' || name === 'activity' ? name : 'library'
}

function App() {
  const [library, setLibrary] = useState<Library | null>(null)
  const [now, setNow] = useState(Date.now)
  const [page, setPage] = useState<Page>(currentPage)
  const [view, resetView] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [offline, setOffline] = useState(false)
  const pending = useRef(false)
  const revision = useRef(0)
  const offset = useRef(0)
  const memberId = useRef<number | null | undefined>(undefined)

  function open(next: Dialog | null) {
    if (pending.current) return
    setDialog(next)
    setError('')
  }

  function go(destination: Page) {
    resetView((v) => v + 1)
    if (destination !== page) history.pushState(null, '', '#' + destination)
    setPage(destination)
    window.scrollTo(0, 0)
  }

  function apply(data: Library) {
    const nextMember = data.member?.id ?? null
    // A session can change in another tab while a confirmation is open.
    if (memberId.current !== undefined && memberId.current !== nextMember) {
      setDialog(null)
    }
    memberId.current = nextMember
    offset.current = data.now - Date.now()
    setNow(data.now)
    setLibrary(data)
    setOffline(false)
  }

  const refresh = useCallback(async () => {
    if (pending.current) return
    const id = ++revision.current
    try {
      const data = await request('library')
      if (revision.current === id) apply(data)
    } catch {
      if (revision.current === id) setOffline(true)
    }
  }, [])

  async function update(path: string, changes: object, success?: string) {
    if (pending.current) return false
    pending.current = true
    ++revision.current
    setBusy(true)
    setError('')
    try {
      const data = await request(path, { member: library?.member?.id, ...changes })
      apply(data)
      if (success) setNotice(success)
      return true
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message
          : 'Unable to reach the library. Try again.',
      )
      pending.current = false
      void refresh()
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    void refresh()
    const poll = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 20000)
    const tick = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now() + offset.current)
    }, 1000)
    function route() {
      setPage(currentPage())
      setDialog(null)
      setError('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', route)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
      window.removeEventListener('popstate', route)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refresh])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    document.title =
      { library: 'Tool library', loans: 'Active loans', activity: 'History' }[page] + ' · Toolshare'
  }, [page])

  if (!library)
    return (
      <div className="loading">
        <img alt="" width="50" src="/brand.svg" />
        {offline ? (
          <>
            <p>Couldn’t load the library.</p>
            <button className="btn primary" onClick={refresh}>
              Try again
            </button>
          </>
        ) : (
          'Loading library…'
        )}
      </div>
    )

  return (
    <LibraryContext.Provider value={{ library, now, busy, error, open, go, update }}>
      {!library.member ? (
        <div className="signin">
          <Accounts mode={library.needsSetup ? 'register' : 'login'} />
        </div>
      ) : (
        <>
          {' '}
          <Header page={page} />
          <main className="container">
            {offline && (
              <div className="offline" role="alert">
                Updates paused. Reconnecting to the library…
              </div>
            )}
            {page === 'library' ? (
              <Catalog key={view} />
            ) : (
              <Loans key={page + view} activeOnly={page === 'loans'} />
            )}
          </main>
          {dialog && (
            <Modal busy={busy} close={() => open(null)} key={dialog.kind}>
              {dialog.kind === 'tool' ? (
                <ToolDialog dialog={dialog} />
              ) : dialog.kind === 'add' ? (
                <AddTool />
              ) : (
                <Accounts mode={dialog.kind} />
              )}
            </Modal>
          )}
          {(notice || (error && !dialog)) && (
            <div className="toast" role="status">
              {notice && <CheckCircle size={19} />} {notice || error}
              <button
                className="icon-btn"
                aria-label="Dismiss"
                onClick={() => {
                  setError('')
                  setNotice('')
                }}
              >
                <X size={17} />
              </button>
            </div>
          )}
        </>
      )}{' '}
    </LibraryContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
