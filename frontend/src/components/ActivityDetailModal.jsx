import InfoModal from './InfoModal.jsx'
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
    <InfoModal
      eyebrow={eyebrow}
      title={activity.activityName || fallbackTitle}
      subtitle={formatDate(activity.startTimeLocal, 'long')}
      titleId={titleId}
      className="activity-detail-modal"
      onClose={onClose}
    >
      <div className="activity-detail-grid">
        {details.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </InfoModal>
  )
}

export default ActivityDetailModal
