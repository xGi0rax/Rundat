import { useEffect } from 'react'

// Wrapper modale condiviso con chiusura tramite backdrop, pulsante × e tasto Escape.
function InfoModal({
  eyebrow,
  title,
  subtitle,
  titleId,
  className = '',
  onClose,
  children,
}) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="info-modal-backdrop" onMouseDown={onClose}>
      <section
        className={`info-modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="sheet-grabber" aria-hidden="true" />
        <header className="info-modal-header">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

export default InfoModal
