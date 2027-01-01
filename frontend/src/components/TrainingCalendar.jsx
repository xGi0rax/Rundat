import { useMemo, useState } from 'react'
import ActivityDetailModal from './ActivityDetailModal.jsx'
import PeriodPicker from './PeriodPicker.jsx'
import { formatDate, formatDistance } from '../utils/formatters.js'
import { localDateKey } from '../utils/dateUtils.js'
import { buildRunningVisualData } from '../domain/runningVisualAnalysis.js'
import { normalizePeriod, periodRange } from '../domain/periods.js'

const weekdayLabels = ['L', 'M', 'M', 'G', 'V', 'S', 'D']

// Costruisce le celle giornaliere del calendario degli allenamenti.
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

// Calendario degli allenamenti di corsa con scala giornaliera del carico.
function TrainingCalendar({ activities, latest }) {
  const [period, setPeriod] = useState({ amount: 1, unit: 'year' })
  const [selectedActivity, setSelectedActivity] = useState(null)
  const referenceTime = latest?.startTimeLocal
  const referenceDate = useMemo(
    () => (referenceTime ? new Date(referenceTime) : new Date()),
    [referenceTime],
  )
  const normalizedPeriod = useMemo(
    () => normalizePeriod(period, activities, referenceDate),
    [activities, period, referenceDate],
  )
  const selectedRange = useMemo(
    () => periodRange(normalizedPeriod, 0, referenceDate),
    [normalizedPeriod, referenceDate],
  )
  const allData = useMemo(() => buildRunningVisualData(activities), [activities])
  const selectedData = useMemo(
    () => allData.filter((item) => item.date >= selectedRange.start && item.date <= selectedRange.end),
    [allData, selectedRange],
  )
  const calendarData = useMemo(
    () => calendarCells(selectedData, selectedRange),
    [selectedData, selectedRange],
  )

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
        <ActivityDetailModal
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
          titleId="visual-activity-detail-title"
          fallbackTitle="Corsa"
        />
      )}
    </>
  )
}

export default TrainingCalendar
