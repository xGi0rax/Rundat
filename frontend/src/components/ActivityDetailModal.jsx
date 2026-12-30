import { useEffect } from 'react'
import { distanceKm, paceMinutes } from '../domain/dashboardAnalysis.js'
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
} from '../utils/formatters.js'

// Finestra modale condivisa per mostrare il riepilogo dettagliato di un'attività.
function ActivityDetailModal({
  activity,
  onClose,
  eyebrow = 'Dettagli attività',
  titleId = 'activity-detail-title',
  fallbackTitle = 'Attività',
}) {
  const pace = paceMinutes(activity)
  const distance = distanceKm(activity)
  const isRunning = !activity?.activityType || activity.activityType === 'running'

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const details = [
    ['Distanza', distance > 0 ? formatDistance(distance) : '—'],
    ['Durata', formatDuration(activity.duration)],
    ['Passo medio', isRunning && pace ? `${formatPaceDecimal(pace)} /km` : '—'],
    ['FC media', activity.averageHR != null ? formatHeartRate(activity.averageHR) : '—'],
    ['FC massima', activity.maxHR != null ? formatHeartRate(activity.maxHR) : '—'],
    ['Dislivello', Number.isFinite(Number(activity.elevationGain))
      ? `${Math.round(Number(activity.elevationGain)).toLocaleString('it-IT')} m`
      : '—'],
    ['Calorie', Number.isFinite(Number(activity.calories))
      ? `${Math.round(Number(activity.calories)).toLocaleString('it-IT')} kcal`
      : '—'],
  ]

  return (
    <div className="info-modal-backdrop" onMouseDown={onClose}>
      <section
        className="info-modal activity-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2 id={titleId}>{activity.activityName || fallbackTitle}</h2>
            <p>{formatDate(activity.startTimeLocal, 'long')}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        <div className="activity-detail-grid">
          {details.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default ActivityDetailModal
