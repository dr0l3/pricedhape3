import { createContext, useContext } from 'react'
import type { Library, Page, Dialog } from './model'

type AppState = {
  library: Library
  now: number
  busy: boolean
  error: string

  open: (dialog: Dialog | null) => void
  go: (page: Page) => void
  update: (path: string, changes: object, success?: string) => Promise<boolean>
}

export const LibraryContext = createContext<AppState | null>(null)
export function useLibrary() {
  const value = useContext(LibraryContext)
  if (!value) throw new Error('Missing library')
  return value
}
