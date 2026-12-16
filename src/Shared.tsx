import { ChevronDown, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { type Tool, type Loan, status } from './model'

export function Art({ tool }: { tool: Tool }) {
  return (
    <div className={'art ' + tool.image}>
      <img
        alt=""
        loading="lazy"
        draggable={false}
        src={tool.image === 'photo' ? '/api/photo/' + tool.id : '/tools/' + tool.image + '.webp'}
      />
    </div>
  )
}

export function Badge({ loan, now }: { loan?: Loan; now: number }) {
  const label = status(loan, now)
  return (
    <span className="badge" data-status={label}>
      {label}
    </span>
  )
}

export function Select({
  value,
  label,
  options,
  onChange,
}: {
  value: string
  label: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <label className="select">
      <select value={value} aria-label={label} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
      <ChevronDown size={17} />
    </label>
  )
}

export function Empty({ heading, children }: { heading: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <img src="/tools/toolbox.webp" width="100" alt="" />
      <h2>{heading}</h2>
      {children}
    </div>
  )
}

export function Modal({ close, children, busy }: { close: () => void; children: ReactNode; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    modal.querySelector<HTMLInputElement>('[data-autofocus]')?.focus()
    return () => modal.close()
  }, [])
  return (
    <dialog
      aria-labelledby="modal-heading"
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="modal-content" aria-busy={busy}>
        <button
          className="icon-btn close"
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={close}
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  )
}
