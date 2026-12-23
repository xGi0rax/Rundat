import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ActivityDetailModal from './ActivityDetailModal.jsx'
import ChartContainer from './ChartContainer.jsx'
import { cyclingSpeedKmh } from '../domain/cyclingAnalysis.js'
import { HEART_RATE_ZONE_COLORS, distanceKm, heartRate, paceMinutes } from '../domain/dashboardAnalysis.js'
import { analyzeWrapped, availableWrappedYears } from '../domain/wrappedAnalysis.js'
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
  formatSpeed,
} from '../utils/formatters.js'

const RECORD_DISCIPLINES = [
  { key: 'all', label: 'Tutto' },
  { key: 'running', label: 'Corsa' },
  { key: 'cycling', label: 'Bici' },
  { key: 'generic', label: 'Palestra' },
]

function formatDelta(value) {
  if (value == null || !Number.isFinite(value)) return null
  return `${value > 0 ? '+' : ''}${value}%`
}

function DeltaBadge({ value, previousYear }) {
  const formatted = formatDelta(value)
  if (!formatted) return null
  const tone = value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'
  return (
    <span className={`wrapped-delta ${tone}`}>
      {formatted} vs {previousYear}
    </span>
  )
}

function WrappedSummaryCard({ wrapped }) {
  const { year, summary, comparison } = wrapped
  const prevYear = year - 1

  return (
    <article className="wrapped-card wrapped-card-hero">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Il tuo {year}</span>
        <span className="wrapped-chip">{summary.activeDaysPercent}% dei giorni attivi</span>
      </div>
      <div className="wrapped-hero-stat">
        <strong>{summary.activeDays}</strong>
        <span>giorni attivi su {summary.totalYearDays}</span>
      </div>
      <div className="wrapped-kpi-grid">
        <div>
          <span>Attività</span>
          <strong>{summary.activityCount.toLocaleString('it-IT')}</strong>
          {comparison.hasPreviousYear && <DeltaBadge value={comparison.activityCountChange} previousYear={prevYear} />}
        </div>
        <div>
          <span>Ore attive</span>
          <strong>{summary.totalHours.toLocaleString('it-IT')} h</strong>
          {comparison.hasPreviousYear && <DeltaBadge value={comparison.durationChange} previousYear={prevYear} />}
        </div>
        <div>
          <span>Chilometri</span>
          <strong>{summary.totalDistanceKm.toLocaleString('it-IT')} km</strong>
          {comparison.hasPreviousYear && <DeltaBadge value={comparison.distanceChange} previousYear={prevYear} />}
        </div>
        <div>
          <span>Dislivello</span>
          <strong>{summary.totalElevationGain.toLocaleString('it-IT')} m</strong>
          {comparison.hasPreviousYear && <DeltaBadge value={comparison.elevationChange} previousYear={prevYear} />}
        </div>
        <div>
          <span>Calorie</span>
          <strong>{summary.totalCalories.toLocaleString('it-IT')} kcal</strong>
          {comparison.hasPreviousYear && <DeltaBadge value={comparison.caloriesChange} previousYear={prevYear} />}
        </div>
        <div>
          <span>Equivalenze</span>
          <small className="wrapped-eq-line">
            <strong>{summary.marathonsEquivalent.toLocaleString('it-IT')} maratone</strong> di distanza
          </small>
          <small className="wrapped-eq-line">
            <strong>{summary.everestsEquivalent.toLocaleString('it-IT')}× l’Everest</strong> di dislivello
          </small>
        </div>
      </div>
    </article>
  )
}

function WrappedPersonaCard({ wrapped }) {
  const { persona, yearRecords } = wrapped
  return (
    <article className="wrapped-card wrapped-card-persona">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Profilo atleta</span>
        <span className="wrapped-chip">{persona.badge}</span>
      </div>
      <div className="wrapped-persona-body">
        <h3>{persona.title}</h3>
        <p>{persona.subtitle}</p>
      </div>
      {yearRecords.length > 0 && (
        <div className="wrapped-record-badges" aria-label="Record annuali raggiunti">
          {yearRecords.map((record) => (
            <span key={record.key} className="wrapped-record-badge">
              ★ {record.label}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}

function WrappedTopSportsCard({ wrapped }) {
  const { topSports, year } = wrapped
  const maxDuration = Math.max(1, ...topSports.map((sport) => sport.duration))

  return (
    <article className="wrapped-card wrapped-card-sports">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Top sport</span>
        <span className="wrapped-chip">{topSports.length} discipline</span>
      </div>
      <h3>Le tue discipline principali</h3>
      <div className="wrapped-sports-list">
        {topSports.map((sport, index) => (
          <div key={sport.key} className="wrapped-sport-row">
            <div className="wrapped-sport-meta">
              <span className="wrapped-sport-rank">{index + 1}</span>
              <div>
                <strong>{sport.label}</strong>
                <small>
                  {sport.activeDays} giorni · {sport.count} sessioni
                  {sport.hasDistance && sport.distanceKm > 0
                    ? ` · ${sport.distanceKm.toLocaleString('it-IT')} km`
                    : ''}
                </small>
              </div>
              <div className="wrapped-sport-right">
                <strong>{sport.hours.toLocaleString('it-IT')} h</strong>
                {wrapped.comparison.hasPreviousYear && sport.durationChange != null && (
                  <DeltaBadge value={sport.durationChange} previousYear={year - 1} />
                )}
              </div>
            </div>
            <div className="wrapped-sport-bar-track" aria-hidden="true">
              <span
                className="wrapped-sport-bar-fill"
                style={{
                  width: `${Math.max(8, Math.round((sport.duration / maxDuration) * 100))}%`,
                  backgroundColor: sport.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </article>
  )
}

function WrappedConsistencyCard({ wrapped }) {
  const { summary, monthly, mostActiveMonth } = wrapped
  return (
    <article className="wrapped-card wrapped-card-wide">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Costanza e ritmo</span>
        {mostActiveMonth && (
          <span className="wrapped-chip">Mese top: {mostActiveMonth.label} ({mostActiveMonth.hours} h)</span>
        )}
      </div>
      <div className="wrapped-streak-row">
        <div>
          <strong>{summary.longestWeekStreak}</strong>
          <span>settimane consecutive</span>
        </div>
        <div>
          <strong>{summary.longestDayStreak}</strong>
          <span>giorni consecutivi</span>
        </div>
        {mostActiveMonth && (
          <div>
            <strong>{mostActiveMonth.activities}</strong>
            <span>attività a {mostActiveMonth.label}</span>
          </div>
        )}
      </div>
      <div className="wrapped-chart">
        <ChartContainer>
          <BarChart data={monthly} margin={{ top: 12, right: 12, left: 0, bottom: 2 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis tickFormatter={(value) => `${value}h`} tickLine={false} axisLine={false} width={38} />
            <Tooltip formatter={(value) => [`${value} h`, 'Ore attive']} />
            <Bar dataKey="hours" radius={[6, 6, 0, 0]} maxBarSize={38}>
              {monthly.map((month) => (
                <Cell
                  key={month.label}
                  fill={mostActiveMonth?.index === month.index ? '#ef5b24' : '#345f9d'}
                  fillOpacity={month.hours > 0 ? 0.92 : 0.25}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
    </article>
  )
}

function WrappedHabitsCard({ wrapped }) {
  const { weekdayStats, favoriteWeekday, timeBuckets, favoriteTimeOfDay } = wrapped
  const maxSlot = Math.max(1, ...timeBuckets.map((slot) => slot.count))

  return (
    <article className="wrapped-card">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Quando ti alleni</span>
        {favoriteWeekday && <span className="wrapped-chip">Giorno top: {favoriteWeekday.label}</span>}
      </div>
      <h3>{favoriteTimeOfDay ? `Preferisci il ${favoriteTimeOfDay.label.toLowerCase()}` : 'Le tue abitudini'}</h3>
      <div className="wrapped-habits-chart">
        <ChartContainer>
          <BarChart data={weekdayStats} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis hide allowDecimals={false} />
            <Tooltip formatter={(value) => [`${value}`, 'Attività']} />
            <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={32}>
              {weekdayStats.map((day) => (
                <Cell
                  key={day.label}
                  fill={favoriteWeekday?.index === day.index ? '#ef5b24' : '#315e3b'}
                  fillOpacity={day.count > 0 ? 0.9 : 0.25}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <div className="wrapped-time-slots">
        {timeBuckets.map((slot) => (
          <div key={slot.key} className="wrapped-time-slot">
            <div>
              <strong>{slot.label}</strong>
              <small>{slot.range}</small>
            </div>
            <div className="wrapped-sport-bar-track" aria-hidden="true">
              <span
                className="wrapped-sport-bar-fill"
                style={{
                  width: `${slot.count > 0 ? Math.max(8, Math.round((slot.count / maxSlot) * 100)) : 0}%`,
                  backgroundColor: favoriteTimeOfDay?.key === slot.key ? '#ef5b24' : '#70549b',
                }}
              />
            </div>
            <span>{slot.count}</span>
          </div>
        ))}
      </div>
    </article>
  )
}

function WrappedRecordsCard({ wrapped, onSelectActivity }) {
  const [discipline, setDiscipline] = useState('all')
  const records = wrapped.recordsByDiscipline?.[discipline] ?? wrapped.records
  const items = [
    records.longestRun && {
      key: 'longestRun',
      label: 'Corsa più lunga',
      value: formatDistance(distanceKm(records.longestRun)),
      activity: records.longestRun,
    },
    records.longestRide && {
      key: 'longestRide',
      label: 'Uscita in bici più lunga',
      value: formatDistance(distanceKm(records.longestRide)),
      activity: records.longestRide,
    },
    records.fastestRun && {
      key: 'fastestRun',
      label: 'Passo medio più veloce',
      value: `${formatPaceDecimal(paceMinutes(records.fastestRun))} /km`,
      activity: records.fastestRun,
    },
    records.fastestRide && {
      key: 'fastestRide',
      label: 'Velocità media più alta',
      value: formatSpeed(cyclingSpeedKmh(records.fastestRide)),
      activity: records.fastestRide,
    },
    records.longestDuration && {
      key: 'longestDuration',
      label: 'Sessione più lunga',
      value: formatDuration(records.longestDuration.duration),
      activity: records.longestDuration,
    },
    records.highestElevation && {
      key: 'highestElevation',
      label: 'Maggior dislivello',
      value: `${Math.round(Number(records.highestElevation.elevationGain)).toLocaleString('it-IT')} m`,
      activity: records.highestElevation,
    },
    records.mostCalories && {
      key: 'mostCalories',
      label: 'Più calorie',
      value: `${Math.round(Number(records.mostCalories.calories)).toLocaleString('it-IT')} kcal`,
      activity: records.mostCalories,
    },
    records.highestAvgHR && {
      key: 'highestAvgHR',
      label: 'FC media più alta',
      value: formatHeartRate(heartRate(records.highestAvgHR)),
      activity: records.highestAvgHR,
    },
    records.highestMaxHR && {
      key: 'highestMaxHR',
      label: 'FC massima',
      value: formatHeartRate(records.highestMaxHR.maxHR),
      activity: records.highestMaxHR,
    },
  ].filter(Boolean)

  return (
    <article className="wrapped-card wrapped-card-wide">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Best moments</span>
        <span className="wrapped-chip">Premi per i dettagli</span>
      </div>
      <div className="wrapped-records-header">
        <h3>I record dell’anno</h3>
        <div className="splits-mode-switch wrapped-discipline-switch" role="group" aria-label="Disciplina per i record">
          {RECORD_DISCIPLINES.map((option) => (
            <button
              key={option.key}
              type="button"
              className={discipline === option.key ? 'active' : ''}
              aria-pressed={discipline === option.key}
              onClick={() => setDiscipline(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {items.length > 0 ? (
        <div className="wrapped-records-grid">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              className="wrapped-record-tile"
              onClick={() => onSelectActivity(item.activity)}
            >
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{formatDate(item.activity.startTimeLocal, 'short')} · {item.activity.activityName || 'Attività'}</small>
            </button>
          ))}
        </div>
      ) : (
        <p className="wrapped-empty-note">Nessuna attività registrata per questa disciplina nell’anno selezionato.</p>
      )}
    </article>
  )
}

function WrappedZonesCard({ wrapped }) {
  const { zones } = wrapped
  return (
    <article className="wrapped-card">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Il tuo motore</span>
        {zones.dominantZone && (
          <span className="wrapped-chip">Prevalenza Z{zones.dominantZone.zone}</span>
        )}
      </div>
      <h3>Intensità e zone cardiache</h3>
      {zones.trackedSeconds > 0 ? (
        <>
          <div className="wrapped-zone-stats">
            <div>
              <span>FC media</span>
              <strong>{zones.averageHR != null ? `${zones.averageHR} bpm` : '—'}</strong>
            </div>
            <div>
              <span>Facile · Z1–Z2</span>
              <strong>{Math.round(zones.easyShare)}%</strong>
            </div>
            <div>
              <span>Intensa · Z4–Z5</span>
              <strong>{Math.round(zones.hardShare)}%</strong>
            </div>
          </div>
          <div className="zone-distribution wrapped-zone-bar" role="img" aria-label="Distribuzione zone cardiache annuali">
            {zones.list.map((zone, index) => (
              <span
                key={zone.zone}
                style={{
                  width: `${zone.percentage}%`,
                  backgroundColor: HEART_RATE_ZONE_COLORS[index],
                }}
                title={`Z${zone.zone}: ${formatDuration(zone.seconds)} (${zone.percentage}%)`}
              />
            ))}
          </div>
          <div className="wrapped-zone-legend">
            {zones.list.map((zone, index) => (
              <div key={zone.zone}>
                <i style={{ backgroundColor: HEART_RATE_ZONE_COLORS[index] }} />
                <span>Z{zone.zone}</span>
                <strong>{Math.round(zone.percentage)}%</strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="wrapped-empty-note">Nessuna zona cardiaca rilevata in quest’anno.</p>
      )}
    </article>
  )
}

function WrappedLifetimeCard({ wrapped }) {
  const { lifetime } = wrapped
  return (
    <article className="wrapped-card wrapped-card-wide wrapped-card-lifetime">
      <div className="wrapped-card-top">
        <span className="wrapped-eyebrow">Totali di sempre</span>
        <span className="wrapped-chip">
          Dal {lifetime.firstYear} · {lifetime.totalYears} {lifetime.totalYears === 1 ? 'anno' : 'anni'}
        </span>
      </div>
      <h3>Tutto il tuo percorso su Rundat</h3>
      <div className="wrapped-kpi-grid">
        <div>
          <span>Attività totali</span>
          <strong>{lifetime.activityCount.toLocaleString('it-IT')}</strong>
        </div>
        <div>
          <span>Ore totali</span>
          <strong>{lifetime.totalHours.toLocaleString('it-IT')} h</strong>
        </div>
        <div>
          <span>Chilometri totali</span>
          <strong>{lifetime.totalDistanceKm.toLocaleString('it-IT')} km</strong>
        </div>
        <div>
          <span>Dislivello totale</span>
          <strong>{lifetime.totalElevationGain.toLocaleString('it-IT')} m</strong>
        </div>
        <div>
          <span>Calorie totali</span>
          <strong>{lifetime.totalCalories.toLocaleString('it-IT')} kcal</strong>
        </div>
        <div>
          <span>Giorni attivi</span>
          <strong>{lifetime.activeDays.toLocaleString('it-IT')}</strong>
        </div>
      </div>
    </article>
  )
}

function Wrapped({ activities }) {
  const years = useMemo(() => availableWrappedYears(activities), [activities])
  const [selectedYear, setSelectedYear] = useState(() => years[0] ?? new Date().getFullYear())
  const [mode, setMode] = useState('grid')
  const [slideIndex, setSlideIndex] = useState(0)
  const [selectedActivity, setSelectedActivity] = useState(null)

  const wrapped = useMemo(
    () => analyzeWrapped(activities, selectedYear),
    [activities, selectedYear],
  )

  const slides = useMemo(() => [
    { key: 'summary', label: 'Riepilogo', render: () => <WrappedSummaryCard wrapped={wrapped} /> },
    { key: 'persona', label: 'Profilo', render: () => <WrappedPersonaCard wrapped={wrapped} /> },
    { key: 'sports', label: 'Top sport', render: () => <WrappedTopSportsCard wrapped={wrapped} /> },
    { key: 'consistency', label: 'Costanza', render: () => <WrappedConsistencyCard wrapped={wrapped} /> },
    { key: 'habits', label: 'Abitudini', render: () => <WrappedHabitsCard wrapped={wrapped} /> },
    {
      key: 'records',
      label: 'Record',
      render: () => <WrappedRecordsCard wrapped={wrapped} onSelectActivity={setSelectedActivity} />,
    },
    { key: 'zones', label: 'Motore', render: () => <WrappedZonesCard wrapped={wrapped} /> },
    { key: 'lifetime', label: 'Sempre', render: () => <WrappedLifetimeCard wrapped={wrapped} /> },
  ], [wrapped])

  const safeSlideIndex = Math.min(slideIndex, slides.length - 1)

  useEffect(() => {
    if (mode !== 'stories') return undefined
    const onKeyDown = (event) => {
      if (selectedActivity) return
      if (event.key === 'ArrowRight') {
        setSlideIndex((index) => Math.min(slides.length - 1, index + 1))
      } else if (event.key === 'ArrowLeft') {
        setSlideIndex((index) => Math.max(0, index - 1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, selectedActivity, slides.length])

  const handleYearChange = (nextYear) => {
    setSelectedYear(nextYear)
    setSlideIndex(0)
  }

  return (
    <div className="page-stack wrapped-page">
      <section className="page-heading wrapped-heading">
        <div>
          <p className="eyebrow">Wrapped</p>
          <h1>Il tuo {wrapped.year} in movimento.</h1>
        </div>
        <div className="wrapped-controls">
          <label className="wrapped-year-picker">
            <span>Anno</span>
            <select
              value={wrapped.year}
              onChange={(event) => handleYearChange(Number(event.target.value))}
            >
              {years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </label>
          <div className="splits-mode-switch wrapped-mode-switch" role="group" aria-label="Formato Wrapped">
            <button
              type="button"
              className={mode === 'grid' ? 'active' : ''}
              aria-pressed={mode === 'grid'}
              onClick={() => setMode('grid')}
            >
              Griglia
            </button>
            <button
              type="button"
              className={mode === 'stories' ? 'active' : ''}
              aria-pressed={mode === 'stories'}
              onClick={() => setMode('stories')}
            >
              Storie
            </button>
          </div>
        </div>
      </section>

      {mode === 'stories' ? (
        <section className="wrapped-stories" aria-label="Presentazione a storie del Wrapped">
          <div className="wrapped-story-progress" role="tablist" aria-label="Sezioni del Wrapped">
            {slides.map((slide, index) => (
              <button
                key={slide.key}
                type="button"
                role="tab"
                aria-selected={index === safeSlideIndex}
                aria-label={`${index + 1} di ${slides.length}: ${slide.label}`}
                className={`wrapped-story-segment${index < safeSlideIndex ? ' done' : ''}${index === safeSlideIndex ? ' active' : ''}`}
                onClick={() => setSlideIndex(index)}
              />
            ))}
          </div>

          <div className="wrapped-story-stage">
            {slides[safeSlideIndex].render()}
          </div>

          <div className="wrapped-story-nav">
            <button
              type="button"
              disabled={safeSlideIndex === 0}
              onClick={() => setSlideIndex((index) => Math.max(0, index - 1))}
            >
              ← Precedente
            </button>
            <span>
              {safeSlideIndex + 1} / {slides.length} · {slides[safeSlideIndex].label}
            </span>
            <button
              type="button"
              disabled={safeSlideIndex === slides.length - 1}
              onClick={() => setSlideIndex((index) => Math.min(slides.length - 1, index + 1))}
            >
              Successiva →
            </button>
          </div>
        </section>
      ) : (
        <section className="wrapped-grid" aria-label="Riepilogo annuale Wrapped">
          <WrappedSummaryCard wrapped={wrapped} />
          <WrappedPersonaCard wrapped={wrapped} />
          <WrappedTopSportsCard wrapped={wrapped} />
          <WrappedZonesCard wrapped={wrapped} />
          <WrappedConsistencyCard wrapped={wrapped} />
          <WrappedHabitsCard wrapped={wrapped} />
          <WrappedRecordsCard wrapped={wrapped} onSelectActivity={setSelectedActivity} />
          <WrappedLifetimeCard wrapped={wrapped} />
        </section>
      )}

      {selectedActivity && (
        <ActivityDetailModal
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
          eyebrow="Dettaglio record"
          titleId="wrapped-activity-detail-title"
        />
      )}
    </div>
  )
}

export default Wrapped
