import { useEffect, useMemo, useState } from 'react'
import PeriodPicker from './PeriodPicker.jsx'
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
} from '../utils/formatters.js'
import { paceMinutes } from '../domain/dashboardAnalysis.js'
import { buildRunningVisualData } from '../domain/runningVisualAnalysis.js'
import { normalizePeriod, periodRange } from '../domain/periods.js'

const weekdayLabels = ['L', 'M', 'M', 'G', 'V', 'S', 'D']

// Gestisce local date key.
function localDateKey(value) {
  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Gestisce activity detail dialog.
function ActivityDetailDialog({ activity, onClose }) {
  const pace = paceMinutes(activity)

  useEffect(() => {
    // Gestisce close on escape.
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const details = [
    ['Distanza', formatDistance(activity.km)],
    ['Durata', formatDuration(activity.duration)],
    ['Passo medio', pace ? `${formatPaceDecimal(pace)} /km` : '—'],
    ['FC media', formatHeartRate(activity.averageHR)],
    ['FC massima', formatHeartRate(activity.maxHR)],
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
        aria-labelledby="visual-activity-detail-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">Dettagli attività</p>
            <h2 id="visual-activity-detail-title">{activity.activityName || 'Corsa'}</h2>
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

// Gestisce calendar cells.
function calendarCells(data, range) {
  const activityDays = new Map()
  data.forEach((item) => {
    const key = localDateKey(item.date)
    const day = activityDays.get(key) ?? {
      activities: [],
      distance: 0,
      duration: 0,
      load: 0,
      hasLoad: false,
    }
    day.activities.push(item.activity)
    day.distance += Number(item.distance) || 0
    day.duration += Number(item.durationMinutes) || 0
    if (Number.isFinite(item.load)) {
      day.load += item.load
      day.hasLoad = true
    }
    activityDays.set(key, day)
  })

  const start = new Date(range.start)
  start.setHours(0, 0, 0, 0)
  const mondayOffset = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - mondayOffset)
  const end = new Date(range.end)
  end.setHours(0, 0, 0, 0)
  const sundayOffset = 6 - ((end.getDay() + 6) % 7)
  end.setDate(end.getDate() + sundayOffset)

  const scores = [...activityDays.values()].map((day) => (
    day.hasLoad ? day.load : day.duration
  ))
  const maximumScore = Math.max(0, ...scores)
  const cells = []
  for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const date = new Date(cursor)
    const key = localDateKey(date)
    const day = activityDays.get(key)
    const score = day ? (day.hasLoad ? day.load : day.duration) : 0
    const ratio = maximumScore > 0 ? score / maximumScore : 0
    const level = !day ? 0 : Math.max(1, Math.min(4, Math.ceil(ratio * 4)))
    cells.push({ date, key, day, level })
  }
  return cells
}

// Gestisce il calendario degli allenamenti di corsa.
function RunningVisualAnalysis({ activities, latest }) {
  const [period, setPeriod] = useState({ amount: 1, unit: 'year' })
  const [selectedActivity, setSelectedActivity] = useState(null)
  const referenceDate = new Date(latest.startTimeLocal)
  const normalizedPeriod = normalizePeriod(period, activities, referenceDate)
  const selectedRange = periodRange(normalizedPeriod, 0, referenceDate)
  const allData = useMemo(() => buildRunningVisualData(activities), [activities])
  const selectedData = allData.filter(
    (item) => item.date >= selectedRange.start && item.date <= selectedRange.end,
  )
  const calendarData = calendarCells(selectedData, selectedRange)

  return (
    <>
      <article className="panel running-visual-panel training-calendar-panel">
        <div className="panel-heading training-calendar-heading">
          <div>
            <p className="eyebrow">Calendario degli allenamenti</p>
            <h2>Continuità e carico giorno per giorno</h2>
            <p>
              Il colore diventa più intenso nei giorni con maggiore carico complessivo.
              Premi un giorno attivo per aprire i dettagli ({selectedData.length} corse).
            </p>
          </div>
          <PeriodPicker
            value={normalizedPeriod}
            onChange={setPeriod}
            activities={activities}
            idPrefix="running-visual-period"
            className="effort-map-period-picker"
            dateRange={selectedRange}
            referenceDate={referenceDate}
          />
        </div>
        <div className="training-calendar-scroll">
          <div className="training-calendar-layout">
            <div className="training-calendar-weekdays" aria-hidden="true">
              {weekdayLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
            </div>
            <div className="training-calendar-grid" role="grid" aria-label="Calendario delle corse">
              {calendarData.map((cell) => {
                const count = cell.day?.activities.length ?? 0
                const label = count
                  ? `${formatDate(cell.date)}: ${count} ${count === 1 ? 'corsa' : 'corse'}, ${formatDistance(cell.day.distance)}, ${Math.round(cell.day.duration)} minuti`
                  : `${formatDate(cell.date)}: nessuna corsa`
                return count ? (
                  <button
                    key={cell.key}
                    type="button"
                    className={`calendar-day level-${cell.level}`}
                    aria-label={`${label}. Apri i dettagli.`}
                    title={label}
                    onClick={() => setSelectedActivity(cell.day.activities[0])}
                  />
                ) : (
                  <span
                    key={cell.key}
                    className="calendar-day level-0"
                    role="gridcell"
                    aria-label={label}
                    title={label}
                  />
                )
              })}
            </div>
          </div>
        </div>
        <div className="calendar-legend" aria-label="Scala del carico">
          <span>Meno carico</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <i key={level} className={`calendar-day level-${level}`} aria-hidden="true" />
          ))}
          <span>Più carico</span>
        </div>
      </article>

      {selectedActivity && (
        <ActivityDetailDialog
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
        />
      )}
    </>
  )
}

export default RunningVisualAnalysis
