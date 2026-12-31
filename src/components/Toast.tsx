import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

interface ToastData {
  message: string
  undo?: () => void
}
const ToastContext = createContext<(toast: ToastData) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null)
  const show = useCallback((next: ToastData) => setToast(next), [])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), toast.undo ? 7000 : 4000)
    return () => clearTimeout(id)
  }, [toast])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status">
        {toast && (
          <div className="toast">
            {toast.message}
            {toast.undo && (
              <button onClick={() => { toast.undo?.(); setToast(null) }}>Undo</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
