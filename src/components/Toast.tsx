import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, X } from 'lucide-react'
import { cx } from './ui'

interface ToastOptions {
  title: string
  description?: string
  tone?: 'default' | 'success' | 'error'
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

const ToastContext = createContext<{ push: (options: ToastOptions) => void } | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const push = useCallback((options: ToastOptions) => {
    const id = (counter.current += 1)
    setItems((list) => [...list.slice(-2), { ...options, id }])
    window.setTimeout(
      () => setItems((list) => list.filter((item) => item.id !== id)),
      options.duration ?? 5200,
    )
  }, [])

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end">
        {items.map((item) => (
          <div
            key={item.id}
            className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl bg-slate-900 px-3.5 py-3 text-white shadow-xl shadow-slate-900/20"
          >
            <span
              className={cx(
                'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                item.tone === 'error'
                  ? 'bg-rose-400/20 text-rose-300'
                  : item.tone === 'success'
                    ? 'bg-emerald-400/20 text-emerald-300'
                    : 'bg-white/10 text-white/80',
              )}
            >
              {item.tone === 'error' ? <AlertTriangle size={12} /> : <Check size={12} strokeWidth={3} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium leading-5">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-[11.5px] leading-4 text-white/60">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setItems((list) => list.filter((entry) => entry.id !== item.id))}
              className="shrink-0 rounded-md p-0.5 text-white/40 transition hover:bg-white/10 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
