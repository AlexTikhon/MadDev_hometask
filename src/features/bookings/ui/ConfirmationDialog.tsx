import { useEffect, useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

interface ConfirmationDialogProps {
  title: string
  children: ReactNode
  confirmLabel: string
  pending?: boolean
  confirmDisabled?: boolean
  fallbackFocus: RefObject<HTMLHeadingElement | null>
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmationDialog({
  title,
  children,
  confirmLabel,
  pending = false,
  confirmDisabled = false,
  fallbackFocus,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    cancel.current?.focus()
    return () => {
      element?.close()
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        opener !== document.body
      ) {
        opener.focus({ preventScroll: true })
      } else {
        fallbackFocus.current?.focus({ preventScroll: true })
      }
    }
  }, [fallbackFocus])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-content`}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-white p-6 text-ink shadow-xl backdrop:bg-slate-950/45"
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) onCancel()
      }}
    >
      <h2 id={`${id}-title`} className="text-xl font-bold tracking-tight">
        {title}
      </h2>
      <div
        id={`${id}-content`}
        className="mt-3 space-y-3 text-sm leading-6 text-muted"
      >
        {children}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button
          ref={cancel}
          type="button"
          className="button-neutral"
          disabled={pending}
          onClick={onCancel}
        >
          {confirmDisabled ? 'Close' : 'Cancel'}
        </button>
        <button
          type="button"
          className="button-danger"
          disabled={pending || confirmDisabled}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
