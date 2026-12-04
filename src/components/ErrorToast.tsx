import { useEffect, useState } from 'react'
import { onAppError, type AppError } from '../logic/errors'

/** Liten ruta längst upp om något gick fel i bakgrunden – går att stänga */
export function ErrorToast() {
  const [err, setErr] = useState<AppError | null>(null)
  useEffect(() => onAppError(setErr), [])
  if (!err) return null
  return (
    <div className="toast toast--error" role="alert">
      <span>
        <strong>Något gick fel ({err.where}).</strong>
        <span className="toast-detail">{err.message}</span>
      </span>
      <button type="button" className="link-btn" onClick={() => setErr(null)}>
        Stäng
      </button>
    </div>
  )
}
