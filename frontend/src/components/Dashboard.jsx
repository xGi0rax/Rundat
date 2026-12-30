import { useEffect, useId, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  usePlotArea,
  useXAxisDomain,
  useXAxisScale,
  useYAxisScale,
} from 'recharts'
import ActivityDetailModal from './ActivityDetailModal.jsx'
import ChartContainer from './ChartContainer.jsx'
import HeartRateZonePanel from './HeartRateZonePanel.jsx'
import LatestActivitySplits from './LatestActivitySplits.jsx'
import LatestRunPromptPanel from './LatestRunPromptPanel.jsx'
import LatestActivityRoute from './LatestRunRoute.jsx'
import PeriodPicker from './PeriodPicker.jsx'
import RunningVisualAnalysis from './RunningVisualAnalysis.jsx'
import {
  formatAnalyzedPeriod,
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
  formatRelativeDate,
} from '../utils/formatters.js'
import {
  analyzeDashboard,
  buildExpectedDeviationSeries,
  comparisonStatus,
  computePaceHrTrend,
  computeParetoFrontier,
  confidenceFor,
  distanceKm,
  heartRate,
  median,
  paceMinutes,
} from '../domain/dashboardAnalysis.js'
import {
  normalizePeriod,
  periodRange,
} from '../domain/periods.js'

// Gestisce comparison info dialog.
function ComparisonInfoDialog({
  title,
  description,
  meaning,
  calculation,
  interpretation,
  caveat,
  status,
  latestValue,
  referenceValue,
  latestLabel,
  referenceLabel,
  formatter,
  lowerIsBetter,
  onClose,
}) {
  useEffect(() => {
    // Gestisce close on escape.
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const direction = lowerIsBetter
    ? 'La classificazione considera favorevole un valore reale più basso del riferimento.'
    : 'La classificazione considera favorevole un valore reale più alto del riferimento.'

  return (
    <div className="info-modal-backdrop" onMouseDown={onClose}>
      <section
        className="info-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="comparison-info-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">Come leggere il confronto</p>
            <h2 id="comparison-info-title">{title}</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        <div className="info-modal-content">
          <div>
            <h3>Cosa misura</h3>
            <p>{meaning || description}</p>
          </div>
          <div>
            <h3>Quali dati vengono confrontati</h3>
            <p>{calculation}</p>
          </div>
          <div>
            <h3>Come viene ottenuta la percentuale</h3>
            <p>
              La differenza viene divisa per il valore di riferimento e trasformata in
              percentuale. {direction}
            </p>
            <code>
              {lowerIsBetter
                ? `(${referenceLabel} − ${latestLabel}) ÷ |${referenceLabel}| × 100`
                : `(${latestLabel} − ${referenceLabel}) ÷ |${referenceLabel}| × 100`}
            </code>
          </div>
          <div className={`info-result ${status.tone}`}>
            <h3>Il tuo risultato</h3>
            <strong>
              {status.label} {Math.abs(status.improvement).toLocaleString('it-IT', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}%
            </strong>
            <p>
              {latestLabel}: {formatter(latestValue)} · {referenceLabel}:{' '}
              {formatter(referenceValue)}. {interpretation}
            </p>
          </div>
          {caveat && (
            <div className="info-caveat">
              <h3>Da tenere presente</h3>
              <p>{caveat}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// Gestisce insight info dialog.
function InsightInfoDialog({ title, value, description, information, onClose }) {
  useEffect(() => {
    // Gestisce close on escape.
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="info-modal-backdrop" onMouseDown={onClose}>
      <section
        className="info-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="insight-info-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">Guida all’indicatore</p>
            <h2 id="insight-info-title">{title}</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        <div className="info-modal-content">
          <div>
            <h3>Cosa significa</h3>
            <p>{information.meaning}</p>
          </div>
          <div>
            <h3>Come viene calcolato</h3>
            <p>{information.calculation}</p>
          </div>
          <div className="info-result stable">
            <h3>Il tuo risultato</h3>
            <strong>{value}</strong>
            <p>{description} {information.interpretation}</p>
          </div>
          {information.caveat && (
            <div className="info-caveat">
              <h3>Da tenere presente</h3>
              <p>{information.caveat}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// Gestisce comparison chart.
function ComparisonChart({
  eyebrow,
  title,
  description,
  latestValue,
  referenceValue,
  sampleCount,
  formatter,
  axisFormatter,
  lowerIsBetter = true,
  detail,
  rangeLabel,
  periodLabel,
  deltaFormatter,
  latestLabel = 'Ultima corsa',
  referenceLabel = 'Mediana storico',
  calculation = 'Si confronta il valore dell’ultima corsa con il valore di riferimento.',
  meaning,
  interpretation = 'Il risultato mostra lo scostamento relativo dell’ultima corsa dal riferimento.',
  caveat,
}) {
  const [showInfo, setShowInfo] = useState(false)
  const status = comparisonStatus(latestValue, referenceValue, lowerIsBetter)
  const confidence = confidenceFor(sampleCount)
  const hasComparison = Number.isFinite(latestValue)
    && Number.isFinite(referenceValue)
    && sampleCount > 0
  const chartData = hasComparison
    ? [
        { label: referenceLabel, value: referenceValue, fill: '#b8c2b8' },
        {
          label: latestLabel,
          value: latestValue,
          fill: status?.tone === 'positive'
            ? '#315e3b'
            : status?.tone === 'negative'
              ? '#b5533c'
              : '#345f9d',
        },
      ]
    : []

  return (
    <article className="panel comparison-panel">
      <div className="comparison-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <p>{description}</p>
          {rangeLabel && (
            <p className="comparison-range">
              <strong>Range analizzato:</strong> {rangeLabel}
            </p>
          )}
          {periodLabel && (
            <p className={rangeLabel ? 'comparison-range comparison-period' : 'comparison-range'}>
              <strong>Periodo analizzato:</strong> {periodLabel}
            </p>
          )}
        </div>
        {hasComparison && (
          <span className={`comparison-status ${status.tone}`}>
            <span>
              {status.label} {Math.abs(status.improvement).toLocaleString('it-IT', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}%
            </span>
            <button
              type="button"
              className="comparison-info-button"
              onClick={() => setShowInfo(true)}
              aria-label={`Informazioni sul confronto ${title}`}
              title="Come viene calcolato"
            >
              i
            </button>
          </span>
        )}
      </div>

      {hasComparison ? (
        <>
          <div className="comparison-values">
            <div>
              <span>{latestLabel}</span>
              <strong>{formatter(latestValue)}</strong>
            </div>
            <div>
              <span>{referenceLabel}</span>
              <strong>{formatter(referenceValue)}</strong>
            </div>
          </div>
          <div className="comparison-chart" aria-label={`${title}: confronto tra ultima corsa e storico`}>
            <ChartContainer>
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 22, left: 8, bottom: 0 }}
              >
                <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
                <XAxis
                  type="number"
                  domain={[0, 'auto']}
                  tickFormatter={axisFormatter}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={100}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip formatter={(value) => [formatter(value), title]} />
                <Bar dataKey="value" radius={[0, 7, 7, 0]} maxBarSize={30}>
                  {chartData.map((entry) => <Cell key={entry.label} fill={entry.fill} />)}
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>
          <div className="comparison-footer">
            <span className={`confidence-badge ${confidence.className}`}>{confidence.label}</span>
            <span>{sampleCount} {sampleCount === 1 ? 'corsa confrontata' : 'corse confrontate'}</span>
            {deltaFormatter && <span>{deltaFormatter(status.difference)}</span>}
            {detail && <span>{detail}</span>}
          </div>
        </>
      ) : (
        <div className="comparison-empty">
          <strong>Dati insufficienti</strong>
          <p>Servono altre corse con valori comparabili per costruire questo confronto.</p>
        </div>
      )}
      {showInfo && (
        <ComparisonInfoDialog
          title={title}
          description={description}
          meaning={meaning}
          calculation={calculation}
          interpretation={interpretation}
          caveat={caveat}
          status={status}
          latestValue={latestValue}
          referenceValue={referenceValue}
          latestLabel={latestLabel}
          referenceLabel={referenceLabel}
          formatter={formatter}
          lowerIsBetter={lowerIsBetter}
          onClose={() => setShowInfo(false)}
        />
      )}
    </article>
  )
}

// Gestisce insight card.
function InsightCard({
  eyebrow,
  title,
  value,
  description,
  progress,
  progressLabel,
  meta,
  periodLabel,
  centered = false,
  information,
}) {
  const [showInfo, setShowInfo] = useState(false)
  const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0))
  return (
    <article className="panel insight-card">
      <div className="insight-card-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        {information && (
          <button
            type="button"
            className="comparison-info-button insight-info-button"
            onClick={() => setShowInfo(true)}
            aria-label={`Informazioni sull’indicatore ${title}`}
            title="Come viene calcolato"
          >
            i
          </button>
        )}
      </div>
      <strong className="insight-value">{value}</strong>
      <p className="insight-description">{description}</p>
      {periodLabel && (
        <p className="comparison-range insight-period">
          <strong>Periodo analizzato:</strong> {periodLabel}
        </p>
      )}
      <div
        className={`insight-scale${centered ? ' centered' : ''}`}
        role="img"
        aria-label={`${title}: ${value}`}
      >
        {centered && <span className="insight-scale-center" aria-hidden="true" />}
        <span className="insight-scale-fill" style={{ width: `${safeProgress}%` }} />
        <span className="insight-scale-marker" style={{ left: `${safeProgress}%` }} />
      </div>
      <div className="insight-meta">
        <span>{progressLabel}</span>
        {meta && <span>{meta}</span>}
      </div>
      {showInfo && information && (
        <InsightInfoDialog
          title={title}
          value={value}
          description={description}
          information={information}
          onClose={() => setShowInfo(false)}
        />
      )}
    </article>
  )
}

// Gestisce latest run summary.
function LatestRunSummary({ activity }) {
  const pace = paceMinutes(activity)
  return (
    <section
      className="latest-run-summary latest-running-summary"
      aria-label="Dati dell’ultima corsa"
    >
      <div className="latest-run-identity">
        <span>Ultima attività analizzata</span>
        <strong>
          {formatDate(activity.startTimeLocal, 'long')} - {formatRelativeDate(activity.startTimeLocal)}
        </strong>
      </div>
      <div>
        <span>Distanza</span>
        <strong>{formatDistance(distanceKm(activity))}</strong>
      </div>
      <div>
        <span>Tempo</span>
        <strong>{formatDuration(activity.duration)}</strong>
      </div>
      <div>
        <span>Passo medio</span>
        <strong>{pace ? `${formatPaceDecimal(pace)} /km` : '—'}</strong>
      </div>
      <div>
        <span>FC media</span>
        <strong>{formatHeartRate(activity.averageHR)}</strong>
      </div>
    </section>
  )
}

// Gestisce activity scatter point.
function ActivityScatterPoint({ cx, cy, payload, onSelect, latest = false }) {
  // Gestisce open details.
  const openDetails = () => onSelect(payload.activity)
  return (
    <g
      className={`activity-scatter-point${latest ? ' latest' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`Apri i dettagli di ${payload.name} del ${formatDate(payload.date)}`}
      onClick={openDetails}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openDetails()
        }
      }}
    >
      <circle cx={cx} cy={cy} r={12} fill="transparent" />
      {latest ? (
        <rect
          x={cx - 5}
          y={cy - 5}
          width={10}
          height={10}
          rx={1}
          fill="#345f9d"
          transform={`rotate(45 ${cx} ${cy})`}
        />
      ) : (
        <circle cx={cx} cy={cy} r={5} fill="#8fa194" fillOpacity={0.82} />
      )}
    </g>
  )
}

// Slider doppio per selezionare un intervallo di distanza (in km).
function DistanceRangeSlider({
  minBound,
  maxBound,
  value,
  onChange,
  onReset,
  step = 0.5,
  matchCount,
}) {
  const [minValue, maxValue] = value
  const span = Math.max(step, maxBound - minBound)
  const leftPercent = ((minValue - minBound) / span) * 100
  const rightPercent = ((maxValue - minBound) / span) * 100
  const isFiltered = minValue > minBound || maxValue < maxBound
  const minOnTop = minValue > minBound + (span * 0.5)

  return (
    <div className="distance-slider-panel">
      <div className="distance-slider-values">
        <strong>
          {minValue.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km
          {' – '}
          {maxValue.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km
        </strong>
        <span>
          {matchCount} {matchCount === 1 ? 'corsa' : 'corse'}
          {isFiltered && (
            <button type="button" className="distance-slider-reset" onClick={onReset}>
              Ripristina
            </button>
          )}
        </span>
      </div>
      <div className="distance-slider-control">
        <div className="distance-slider-track" aria-hidden="true">
          <div
            className="distance-slider-fill"
            style={{
              left: `${leftPercent}%`,
              width: `${Math.max(0, rightPercent - leftPercent)}%`,
            }}
          />
        </div>
        <input
          type="range"
          min={minBound}
          max={maxBound}
          step={step}
          value={minValue}
          aria-label="Distanza minima in chilometri"
          style={{ zIndex: minOnTop ? 3 : 2 }}
          onChange={(event) => {
            const nextMin = Math.min(Number(event.target.value), maxValue)
            onChange([nextMin, maxValue])
          }}
        />
        <input
          type="range"
          min={minBound}
          max={maxBound}
          step={step}
          value={maxValue}
          aria-label="Distanza massima in chilometri"
          style={{ zIndex: minOnTop ? 2 : 3 }}
          onChange={(event) => {
            const nextMax = Math.max(Number(event.target.value), minValue)
            onChange([minValue, nextMax])
          }}
        />
      </div>
      <div className="distance-slider-bounds" aria-hidden="true">
        <span>{minBound.toLocaleString('it-IT')} km</span>
        <span>{maxBound.toLocaleString('it-IT')} km</span>
      </div>
    </div>
  )
}

// Tooltip per il grafico dello scostamento dalle attese nel tempo.
function DeviationTrendTooltip({ active, payload }) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  const deltaLabel = point.deltaSeconds === 0
    ? 'In linea'
    : point.deltaSeconds > 0
      ? `+${point.deltaSeconds} s/km`
      : `${point.deltaSeconds} s/km`
  const deltaClass = point.deltaSeconds < 0
    ? 'effort-delta-better'
    : point.deltaSeconds > 0
      ? 'effort-delta-slower'
      : ''
  const avgLabel = point.movingAvgDelta === 0
    ? '0 s/km'
    : point.movingAvgDelta > 0
      ? `+${point.movingAvgDelta.toLocaleString('it-IT', { maximumFractionDigits: 1 })} s/km`
      : `${point.movingAvgDelta.toLocaleString('it-IT', { maximumFractionDigits: 1 })} s/km`

  return (
    <div className="splits-tooltip">
      <div className="splits-tooltip-header">
        <strong>{formatDate(point.date)}</strong>
      </div>
      <dl className="splits-tooltip-metrics">
        <div>
          <dt>Scarto</dt>
          <dd className={deltaClass}>{deltaLabel}</dd>
        </div>
        <div>
          <dt>Media mobile</dt>
          <dd>{avgLabel}</dd>
        </div>
        <div>
          <dt>Passo</dt>
          <dd>{formatPaceDecimal(point.pace)} /km</dd>
        </div>
        <div>
          <dt>FC media</dt>
          <dd>{Math.round(point.heartRate)} bpm</dd>
        </div>
      </dl>
    </div>
  )
}

// Punto cliccabile sul grafico dello scostamento dalle attese.
function DeviationDot({ cx, cy, payload, onSelect }) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !payload) return null
  const isLatest = payload.isLatest
  const fill = isLatest
    ? '#345f9d'
    : payload.deltaSeconds <= 0
      ? 'var(--accent)'
      : '#d97706'

  if (isLatest) {
    return (
      <g
        className="activity-scatter-point"
        role="button"
        tabIndex={0}
        aria-label={`Apri dettagli di ${payload.name}`}
        onClick={() => onSelect(payload.activity)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(payload.activity)
          }
        }}
      >
        <rect
          x={cx - 5.5}
          y={cy - 5.5}
          width={11}
          height={11}
          rx={1.5}
          fill={fill}
          stroke="var(--surface)"
          strokeWidth={1.5}
          transform={`rotate(45 ${cx} ${cy})`}
        />
      </g>
    )
  }

  return (
    <circle
      className="activity-scatter-point"
      cx={cx}
      cy={cy}
      r={4}
      fill={fill}
      fillOpacity={0.82}
      stroke="var(--surface)"
      strokeWidth={1}
      role="button"
      tabIndex={0}
      aria-label={`Apri dettagli di ${payload.name}`}
      onClick={() => onSelect(payload.activity)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(payload.activity)
        }
      }}
    />
  )
}

// Modale informativa per il grafico dello scostamento dalle attese.
function DeviationTrendInfoDialog({ onClose }) {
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
        className="info-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deviation-trend-info-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">Guida al grafico</p>
            <h2 id="deviation-trend-info-title">Scostamento dalle attese</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        <div className="info-modal-content">
          <div>
            <h3>Cosa significa “Scarto”</h3>
            <p>
              È la differenza in secondi al chilometro (s/km) tra il passo reale di ogni corsa
              e il passo atteso dalla tua linea passo/FC calcolata su tutte le corse del periodo
              selezionato. Un valore negativo (verde, verso l’alto) indica una corsa più veloce
              dell’atteso a quei battiti; un valore positivo (ambra, verso il basso) indica una
              corsa più lenta dell’atteso; 0 s/km significa perfettamente in linea.
            </p>
          </div>
          <div>
            <h3>Cos’è e come si calcola la “Media mobile”</h3>
            <p>
              È la media aritmetica semplice degli scarti delle ultime 5 corse in ordine
              cronologico (la corsa considerata più le 4 precedenti; sulle prime 4 corse del
              periodo utilizza quelle disponibili fino a quel punto). Serve a smussare le
              oscillazioni giornaliere (vento, stanchezza, percorso) per mostrare meglio se
              l’efficienza sta salendo o scendendo.
            </p>
          </div>
          <div>
            <h3>Relazione con “Eccezionalità · Scostamento dalle attese”</h3>
            <p>
              I due valori descrivono la stessa idea ma con calcoli e scale diverse: questo grafico
              misura lo scarto in <strong>s/km</strong> usando solo <strong>passo e FC</strong> sul
              periodo scelto nel selettore (includendo anche l’ultima corsa nella retta). La card
              <em> Eccezionalità</em> misura invece lo scarto in <strong>deviazioni standard (σ)</strong>
              usando due modelli sulle sole corse precedenti (ultimi 12 mesi se ≥ 5 corse,
              altrimenti tutto lo storico) che includono <strong>anche la distanza</strong>
              (FC da passo + distanza e passo da FC + distanza).
            </p>
          </div>
          <div className="info-caveat">
            <h3>Attenzione ai segni</h3>
            <p>
              Qui un numero negativo (es. <strong>−10 s/km</strong>, in alto) è favorevole perché
              significa meno secondi per chilometro; nella card <em>Eccezionalità</em> è favorevole
              un numero positivo (es. <strong>+1,00 σ</strong>).
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

// Grafico temporale dello scostamento dalle attese (opzione 1: rispetto alla linea unica del periodo).
function ExpectedPaceDeviationChart({ historical, latest }) {
  const referenceDate = new Date(latest.startTimeLocal)
  const pickerActivities = [...historical, latest]
  const [period, setPeriod] = useState({ amount: 6, unit: 'month' })
  const [selectedActivity, setSelectedActivity] = useState(null)
  const [showInfo, setShowInfo] = useState(false)

  const normalizedPeriod = normalizePeriod(period, pickerActivities, referenceDate)
  const selectedRange = periodRange(normalizedPeriod, 0, referenceDate)

  const { series } = useMemo(() => {
    const mapPoint = (activity, isLatest) => ({
      heartRate: heartRate(activity),
      pace: paceMinutes(activity),
      date: activity.startTimeLocal,
      name: activity.activityName || (isLatest ? 'Ultima corsa' : 'Corsa'),
      activity,
      isLatest,
    })

    const inRange = historical
      .filter((activity) => {
        const date = new Date(activity.startTimeLocal)
        return date >= selectedRange.start && date <= selectedRange.end
      })
      .map((activity) => mapPoint(activity, false))

    const latestPoint = mapPoint(latest, true)
    return buildExpectedDeviationSeries([...inRange, latestPoint], 5)
  }, [historical, latest, selectedRange.end, selectedRange.start])

  return (
    <article className="panel effort-map-panel deviation-trend-panel">
      <button
        type="button"
        className="comparison-info-button insight-info-button deviation-trend-info-button"
        onClick={() => setShowInfo(true)}
        aria-label="Spiegazione del grafico Scostamento dalle attese"
        title="Come leggere questo grafico"
      >
        i
      </button>
      <div className="panel-heading effort-map-heading">
        <div className="deviation-trend-intro">
          <p className="eyebrow">Andamento efficienza</p>
          <h2>Scostamento dalle attese</h2>
          <p>Scarto rispetto alla tua linea passo/FC del periodo. Verso l’alto = più veloce dell’atteso.</p>
        </div>
        <PeriodPicker
          value={period}
          onChange={setPeriod}
          activities={pickerActivities}
          idPrefix="deviation-trend-period"
          className="effort-map-period-picker"
          dateRange={selectedRange}
          referenceDate={referenceDate}
        />
      </div>
      {series.length >= 2 ? (
        <>
          <div className="effort-map-legend">
            <span><i className="deviation-better" /> Più veloce dell’atteso</span>
            <span><i className="deviation-slower" /> Più lenta dell’atteso</span>
            <span><i className="latest" /> Ultima corsa</span>
            <span><i className="deviation-avg" /> Media mobile (5 corse)</span>
          </div>
          <div className="effort-map-chart">
            <ChartContainer>
              <LineChart data={series} margin={{ top: 14, right: 24, left: 4, bottom: 10 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  type="number"
                  dataKey="timestamp"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(value) => formatDate(new Date(value), 'short')}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tickFormatter={(value) => (
                    value === 0 ? '0 s' : value > 0 ? `+${Math.round(value)} s` : `${Math.round(value)} s`
                  )}
                  domain={['auto', 'auto']}
                  tickLine={false}
                  axisLine={false}
                  reversed
                  width={54}
                />
                <Tooltip content={<DeviationTrendTooltip />} />
                <ReferenceLine y={0} stroke="var(--chart-muted)" strokeDasharray="5 5" />
                <Line
                  type="monotone"
                  dataKey="movingAvgDelta"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="deltaSeconds"
                  stroke="transparent"
                  isAnimationActive={false}
                  dot={(props) => (
                    <DeviationDot {...props} onSelect={setSelectedActivity} />
                  )}
                  activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2, fill: 'var(--accent)' }}
                />
              </LineChart>
            </ChartContainer>
          </div>
        </>
      ) : (
        <div className="comparison-empty">
          <strong>Grafico non disponibile</strong>
          <p>Servono almeno 2 corse con passo e frequenza cardiaca validi nel periodo selezionato.</p>
        </div>
      )}
      {selectedActivity && (
        <ActivityDetailModal
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
          fallbackTitle="Corsa"
        />
      )}
      {showInfo && (
        <DeviationTrendInfoDialog onClose={() => setShowInfo(false)} />
      )}
    </article>
  )
}

// Overlay SVG dentro ScatterChart: linea di tendenza, fascia ±1 DS, scarto verticale ultima corsa e fronte di Pareto.
function EffortScatterOverlays({
  trend,
  paretoPoints,
  showPareto,
  latestPoint,
  showLatest,
}) {
  const clipId = useId()
  const plotArea = usePlotArea()
  const xScale = useXAxisScale()
  const yScale = useYAxisScale()
  const xDomain = useXAxisDomain()

  if (!plotArea || !xScale || !yScale) return null

  const xStart = Array.isArray(xDomain) && Number.isFinite(xDomain[0])
    ? xDomain[0]
    : trend?.minHr
  const xEnd = Array.isArray(xDomain) && Number.isFinite(xDomain[1])
    ? xDomain[1]
    : trend?.maxHr

  let trendElements = null
  if (trend && Number.isFinite(xStart) && Number.isFinite(xEnd) && xEnd > xStart) {
    const predict = (hr) => trend.intercept + trend.slope * hr
    const x1 = xScale(xStart)
    const x2 = xScale(xEnd)
    const y1 = yScale(predict(xStart))
    const y2 = yScale(predict(xEnd))
    if ([x1, x2, y1, y2].every(Number.isFinite)) {
      let bandPoints = null
      if (Number.isFinite(trend.residualStdDev) && trend.residualStdDev > 0) {
        const y1Top = yScale(predict(xStart) - trend.residualStdDev)
        const y2Top = yScale(predict(xEnd) - trend.residualStdDev)
        const y2Bottom = yScale(predict(xEnd) + trend.residualStdDev)
        const y1Bottom = yScale(predict(xStart) + trend.residualStdDev)
        if ([y1Top, y2Top, y2Bottom, y1Bottom].every(Number.isFinite)) {
          bandPoints = `${x1},${y1Top} ${x2},${y2Top} ${x2},${y2Bottom} ${x1},${y1Bottom}`
        }
      }
      trendElements = (
        <g clipPath={`url(#${clipId})`}>
          {bandPoints && (
            <polygon
              points={bandPoints}
              fill="var(--accent)"
              fillOpacity={0.11}
            />
          )}
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--accent)"
            strokeWidth={2}
            strokeOpacity={0.85}
            strokeDasharray="6 4"
          />
        </g>
      )
    }
  }

  let paretoElements = null
  if (showPareto && paretoPoints.length > 0) {
    const coords = paretoPoints
      .map((point) => ({ x: xScale(point.heartRate), y: yScale(point.pace) }))
      .filter((coord) => Number.isFinite(coord.x) && Number.isFinite(coord.y))
    if (coords.length > 0) {
      paretoElements = (
        <g clipPath={`url(#${clipId})`}>
          {coords.length >= 2 && (
            <polyline
              points={coords.map((coord) => `${coord.x},${coord.y}`).join(' ')}
              fill="none"
              stroke="#ef5b24"
              strokeWidth={2}
              strokeOpacity={0.9}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {coords.map((coord, index) => (
            <circle
              key={`${coord.x}-${coord.y}-${index}`}
              cx={coord.x}
              cy={coord.y}
              r={8.5}
              fill="none"
              stroke="#ef5b24"
              strokeWidth={1.75}
              strokeOpacity={0.9}
            />
          ))}
        </g>
      )
    }
  }

  let latestConnector = null
  if (
    showLatest
    && latestPoint
    && trend
    && Number.isFinite(latestPoint.heartRate)
    && Number.isFinite(latestPoint.pace)
  ) {
    const expectedPace = trend.intercept + trend.slope * latestPoint.heartRate
    const latestX = xScale(latestPoint.heartRate)
    const latestY = yScale(latestPoint.pace)
    const expectedY = yScale(expectedPace)
    if (
      [latestX, latestY, expectedY].every(Number.isFinite)
      && Math.abs(latestY - expectedY) >= 2
    ) {
      const connectorColor = latestPoint.pace <= expectedPace ? 'var(--accent)' : '#d97706'
      latestConnector = (
        <g clipPath={`url(#${clipId})`}>
          <line
            x1={latestX}
            y1={latestY}
            x2={latestX}
            y2={expectedY}
            stroke={connectorColor}
            strokeWidth={1.75}
            strokeDasharray="3 3"
            strokeOpacity={0.95}
          />
          <circle
            cx={latestX}
            cy={expectedY}
            r={3}
            fill={connectorColor}
            fillOpacity={0.9}
          />
        </g>
      )
    }
  }

  return (
    <g pointerEvents="none">
      <defs>
        <clipPath id={clipId}>
          <rect
            x={plotArea.x}
            y={plotArea.y}
            width={plotArea.width}
            height={plotArea.height}
          />
        </clipPath>
      </defs>
      {trendElements}
      {latestConnector}
      {paretoElements}
    </g>
  )
}

// Tooltip personalizzato leggibile in light e dark mode per gli scatter di sforzo.
function EffortScatterTooltip({
  active,
  payload,
  includeDistance = false,
  trend = null,
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  let deltaLabel = null
  let deltaClass = ''
  if (trend && Number.isFinite(point.heartRate) && Number.isFinite(point.pace)) {
    const expectedPace = trend.intercept + trend.slope * point.heartRate
    const deltaSeconds = Math.round((point.pace - expectedPace) * 60)
    if (deltaSeconds === 0) {
      deltaLabel = 'In linea'
    } else if (deltaSeconds < 0) {
      deltaLabel = `${deltaSeconds} s/km`
      deltaClass = 'effort-delta-better'
    } else {
      deltaLabel = `+${deltaSeconds} s/km`
      deltaClass = 'effort-delta-slower'
    }
  }

  return (
    <div className="splits-tooltip">
      <div className="splits-tooltip-header">
        <strong>{formatDate(point.date)}</strong>
      </div>
      <dl className="splits-tooltip-metrics">
        {includeDistance && Number.isFinite(point.distance) && (
          <div>
            <dt>Distanza</dt>
            <dd>{formatDistance(point.distance)}</dd>
          </div>
        )}
        <div>
          <dt>FC media</dt>
          <dd>{Number.isFinite(point.heartRate) ? `${Math.round(point.heartRate)} bpm` : '—'}</dd>
        </div>
        <div>
          <dt>Passo</dt>
          <dd>{Number.isFinite(point.pace) ? `${formatPaceDecimal(point.pace)} /km` : '—'}</dd>
        </div>
        {deltaLabel && (
          <div>
            <dt>Vs linea</dt>
            <dd className={deltaClass}>{deltaLabel}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

// Scatter condiviso per passo e frequenza cardiaca.
function EffortScatterPlot({
  historicalData,
  latestPoint,
  showLatest,
  showPareto = false,
  onSelect,
  includeDistanceInTooltip = false,
}) {
  const medianHeartRate = median(historicalData.map((point) => point.heartRate))
  const medianPace = median(historicalData.map((point) => point.pace))
  const trend = useMemo(() => computePaceHrTrend(historicalData), [historicalData])
  const paretoPoints = useMemo(() => {
    if (!showPareto) return []
    const allPoints = showLatest && latestPoint ? [...historicalData, latestPoint] : historicalData
    return computeParetoFrontier(allPoints)
  }, [historicalData, latestPoint, showLatest, showPareto])

  return (
    <div className="effort-map-chart">
      <ChartContainer>
        <ScatterChart margin={{ top: 14, right: 28, left: 4, bottom: 10 }}>
          <CartesianGrid stroke="var(--chart-grid)" />
          <EffortScatterOverlays
            trend={trend}
            paretoPoints={paretoPoints}
            showPareto={showPareto}
            latestPoint={latestPoint}
            showLatest={showLatest}
          />
          <XAxis
            type="number"
            dataKey="heartRate"
            name="FC media"
            tickFormatter={(value) => `${Math.round(value)} bpm`}
            domain={['auto', 'auto']}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="number"
            dataKey="pace"
            name="Passo"
            domain={['auto', 'auto']}
            tickFormatter={(value) => formatPaceDecimal(value)}
            tickLine={false}
            axisLine={false}
            reversed
            width={54}
          />
          <Tooltip
            cursor={{ strokeDasharray: '4 4' }}
            content={(
              <EffortScatterTooltip
                includeDistance={includeDistanceInTooltip}
                trend={trend}
              />
            )}
          />
          {medianHeartRate != null && (
            <ReferenceLine x={medianHeartRate} stroke="var(--chart-muted)" strokeDasharray="5 5" />
          )}
          {medianPace != null && (
            <ReferenceLine y={medianPace} stroke="var(--chart-muted)" strokeDasharray="5 5" />
          )}
          <Scatter
            data={historicalData}
            shape={(props) => (
              <ActivityScatterPoint {...props} onSelect={onSelect} />
            )}
          />
          {showLatest && latestPoint && (
            <Scatter
              data={[latestPoint]}
              shape={(props) => (
                <ActivityScatterPoint
                  {...props}
                  latest
                  onSelect={onSelect}
                />
              )}
            />
          )}
        </ScatterChart>
      </ChartContainer>
    </div>
  )
}

// Modale informativa per il grafico Passo e frequenza cardiaca.
function EffortScatterInfoDialog({ onClose }) {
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
        className="info-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="effort-scatter-info-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="info-modal-header">
          <div>
            <p className="eyebrow">Guida al grafico</p>
            <h2 id="effort-scatter-info-title">Passo e frequenza cardiaca</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Chiudi">
            ×
          </button>
        </header>
        <div className="info-modal-content">
          <div>
            <h3>Linea di tendenza</h3>
            <p>
              È la retta di <strong>regressione lineare (minimi quadrati)</strong> calcolata sulle
              corse precedenti del periodo selezionato: per ogni valore di FC media stima il passo
              medio atteso (<code>passo atteso = intercetta + pendenza × FC media</code>). I punti
              sopra la linea sono più veloci dell’atteso a quei battiti, quelli sotto sono più
              lenti. Il trattino verticale mostra lo scarto esatto dell’ultima corsa dalla retta.
            </p>
          </div>
          <div>
            <h3>Fascia tipica</h3>
            <p>
              Rappresenta la variabilità normale intorno alla linea di tendenza: si estende da
              <strong> −1 a +1 deviazione standard dei residui</strong>{' '}
              (<code>√[Σ(passo − passo atteso)² ÷ (n − 2)]</code>) e viene mostrata quando ci sono
              almeno 3 corse precedenti. Le corse fuori dalla fascia in alto sono particolarmente
              efficienti per quei battiti; quelle sotto la fascia sono state più faticose del solito.
            </p>
          </div>
          <div>
            <h3>Fronte di Pareto</h3>
            <p>
              Attivando la checkbox vengono collegate e cerchiate solo le corse{' '}
              <strong>non dominate</strong> tra quelle visibili nel grafico (inclusa l’ultima
              corsa): una corsa appartiene al fronte se nessuna altra corsa ha contemporaneamente
              una FC media più bassa o uguale e un passo più veloce. Si calcola ordinando i punti
              per FC crescente (e passo crescente a parità di FC) e mantenendo solo quelli che
              migliorano il miglior passo incontrato fino a quel punto.
            </p>
          </div>
          <div className="info-caveat">
            <h3>Da tenere presente</h3>
            <p>
              Le due linee grigie tratteggiate sono le mediane di passo e FC del periodo. La retta
              e la fascia non considerano distanza, dislivello, clima o fatica accumulata: con
              pochi punti o allenamenti molto eterogenei la linea può risentire dei valori estremi.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

// Gestisce effort scatter.
function EffortScatter({ historical, latest }) {
  const referenceDate = new Date(latest.startTimeLocal)
  const pickerActivities = [...historical, latest]
  const [period, setPeriod] = useState({ amount: 6, unit: 'month' })
  const [showPareto, setShowPareto] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [selectedActivity, setSelectedActivity] = useState(null)
  const normalizedPeriod = normalizePeriod(period, pickerActivities, referenceDate)
  const selectedRange = periodRange(normalizedPeriod, 0, referenceDate)
  const selectedHistory = historical.filter((activity) => {
    const date = new Date(activity.startTimeLocal)
    return date >= selectedRange.start && date <= selectedRange.end
  })
  const historicalData = selectedHistory
    .map((activity) => ({
      heartRate: heartRate(activity),
      pace: paceMinutes(activity),
      distance: distanceKm(activity),
      date: activity.startTimeLocal,
      name: activity.activityName || 'Corsa',
      activity,
    }))
    .filter((point) => Number.isFinite(point.heartRate) && Number.isFinite(point.pace))
  const latestPoint = {
    heartRate: heartRate(latest),
    pace: paceMinutes(latest),
    distance: distanceKm(latest),
    date: latest.startTimeLocal,
    name: latest.activityName || 'Ultima corsa',
    activity: latest,
  }
  const hasLatestPoint = Number.isFinite(latestPoint.heartRate) && Number.isFinite(latestPoint.pace)

  return (
    <article className="panel effort-map-panel deviation-trend-panel">
      <button
        type="button"
        className="comparison-info-button insight-info-button deviation-trend-info-button"
        onClick={() => setShowInfo(true)}
        aria-label="Spiegazione del grafico Passo e frequenza cardiaca"
        title="Come leggere questo grafico"
      >
        i
      </button>
      <div className="panel-heading effort-map-heading">
        <div className="deviation-trend-intro">
          <p className="eyebrow">Quadro generale</p>
          <h2>Passo e frequenza cardiaca</h2>
          <p>Più un punto è in alto e a sinistra, più il passo è veloce con meno battiti.</p>
        </div>
        <PeriodPicker
          value={period}
          onChange={setPeriod}
          activities={pickerActivities}
          idPrefix="effort-map-period"
          className="effort-map-period-picker"
          dateRange={selectedRange}
          referenceDate={referenceDate}
        />
      </div>
      {hasLatestPoint && historicalData.length ? (
        <>
          <div className="effort-map-toolbar">
            <div className="effort-map-legend">
              <span><i className="historical" /> Corse precedenti</span>
              <span><i className="latest" /> Ultima corsa</span>
              <span><i className="trend-line" /> Linea di tendenza</span>
              <span><i className="trend-band" /> Fascia tipica</span>
              {showPareto && <span><i className="pareto" /> Fronte di Pareto</span>}
            </div>
            <label className="effort-pareto-toggle">
              <input
                type="checkbox"
                checked={showPareto}
                onChange={(event) => setShowPareto(event.target.checked)}
              />
              <span>Fronte di Pareto</span>
            </label>
          </div>
          <EffortScatterPlot
            historicalData={historicalData}
            latestPoint={latestPoint}
            showLatest
            showPareto={showPareto}
            onSelect={setSelectedActivity}
          />
        </>
      ) : (
        <div className="comparison-empty">
          <strong>Grafico non disponibile</strong>
          <p>Servono passo e frequenza cardiaca sia nell’ultima corsa sia nello storico.</p>
        </div>
      )}
      {selectedActivity && (
        <ActivityDetailModal
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
          fallbackTitle="Corsa"
        />
      )}
      {showInfo && (
        <EffortScatterInfoDialog onClose={() => setShowInfo(false)} />
      )}
    </article>
  )
}

// Scatter filtrato per intervallo di distanza tramite slider a doppio cursore.
function DistanceEffortScatter({ historical, latest }) {
  const [sliderOpen, setSliderOpen] = useState(false)
  const [showPareto, setShowPareto] = useState(false)
  const [selectedActivity, setSelectedActivity] = useState(null)

  const allPoints = useMemo(() => {
    const mapPoint = (activity, fallbackName) => ({
      heartRate: heartRate(activity),
      pace: paceMinutes(activity),
      distance: distanceKm(activity),
      date: activity.startTimeLocal,
      name: activity.activityName || fallbackName,
      activity,
    })
    return {
      historical: historical
        .map((activity) => mapPoint(activity, 'Corsa'))
        .filter((point) => (
          Number.isFinite(point.heartRate)
          && Number.isFinite(point.pace)
          && Number.isFinite(point.distance)
        )),
      latest: mapPoint(latest, 'Ultima corsa'),
    }
  }, [historical, latest])

  const bounds = useMemo(() => {
    const distances = [
      ...allPoints.historical.map((point) => point.distance),
      ...(Number.isFinite(allPoints.latest.distance) ? [allPoints.latest.distance] : []),
    ]
    if (!distances.length) return [0, 10]
    const min = Math.max(0, Math.floor(Math.min(...distances)))
    const max = Math.ceil(Math.max(...distances))
    return max > min ? [min, max] : [min, min + 1]
  }, [allPoints])

  const defaultRange = useMemo(() => {
    const latestDistance = allPoints.latest.distance
    if (!Number.isFinite(latestDistance) || latestDistance <= 0) return bounds
    const roundToHalf = (value) => Math.round(value * 2) / 2
    const low = Math.max(bounds[0], Math.min(bounds[1], roundToHalf(latestDistance * 0.85)))
    const high = Math.max(low, Math.min(bounds[1], roundToHalf(latestDistance * 1.15)))
    return [low, high]
  }, [allPoints.latest.distance, bounds])

  const [customRange, setCustomRange] = useState(null)
  const range = customRange ?? defaultRange
  const clampedRange = [
    Math.max(bounds[0], Math.min(bounds[1], range[0])),
    Math.max(bounds[0], Math.min(bounds[1], range[1])),
  ]
  const activeRange = clampedRange[0] <= clampedRange[1] ? clampedRange : defaultRange

  const filteredHistorical = allPoints.historical.filter(
    (point) => point.distance >= activeRange[0] && point.distance <= activeRange[1],
  )
  const latestValid = Number.isFinite(allPoints.latest.heartRate)
    && Number.isFinite(allPoints.latest.pace)
    && Number.isFinite(allPoints.latest.distance)
  const latestInRange = latestValid
    && allPoints.latest.distance >= activeRange[0]
    && allPoints.latest.distance <= activeRange[1]
  const totalInRange = filteredHistorical.length + (latestInRange ? 1 : 0)
  const hasChartData = filteredHistorical.length > 0 || latestInRange

  const rangeText = `${activeRange[0].toLocaleString('it-IT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} – ${activeRange[1].toLocaleString('it-IT', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`

  return (
    <article className="panel effort-map-panel">
      <div className="panel-heading effort-map-heading">
        <div>
          <p className="eyebrow">Filtro per distanza</p>
          <h2>Passo e frequenza cardiaca per distanza</h2>
          <p>Confronta le corse entro la fascia chilometrica selezionata.</p>
        </div>
        <button
          type="button"
          className={`distance-filter-trigger${sliderOpen ? ' open' : ''}`}
          aria-expanded={sliderOpen}
          onClick={() => setSliderOpen((open) => !open)}
        >
          <span>Distanza</span>
          <strong>{rangeText}</strong>
          <span className="distance-filter-chevron" aria-hidden="true">
            {sliderOpen ? '▲' : '▼'}
          </span>
        </button>
      </div>

      {sliderOpen && (
        <DistanceRangeSlider
          minBound={bounds[0]}
          maxBound={bounds[1]}
          value={activeRange}
          onChange={setCustomRange}
          onReset={() => setCustomRange(bounds)}
          matchCount={totalInRange}
        />
      )}

      {hasChartData ? (
        <>
          <div className="effort-map-toolbar">
            <div className="effort-map-legend">
              <span><i className="historical" /> Corse precedenti ({filteredHistorical.length})</span>
              <span>
                <i className="latest" />
                {latestInRange ? 'Ultima corsa' : 'Ultima corsa fuori intervallo'}
              </span>
              <span><i className="trend-line" /> Linea di tendenza</span>
              <span><i className="trend-band" /> Fascia tipica</span>
              {showPareto && <span><i className="pareto" /> Fronte di Pareto</span>}
            </div>
            <label className="effort-pareto-toggle">
              <input
                type="checkbox"
                checked={showPareto}
                onChange={(event) => setShowPareto(event.target.checked)}
              />
              <span>Fronte di Pareto</span>
            </label>
          </div>
          <EffortScatterPlot
            historicalData={filteredHistorical}
            latestPoint={allPoints.latest}
            showLatest={latestInRange}
            showPareto={showPareto}
            onSelect={setSelectedActivity}
            includeDistanceInTooltip
          />
        </>
      ) : (
        <div className="comparison-empty">
          <strong>Nessuna corsa in questo intervallo</strong>
          <p>Allarga lo slider della distanza per visualizzare altre attività.</p>
        </div>
      )}
      {selectedActivity && (
        <ActivityDetailModal
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
          fallbackTitle="Corsa"
        />
      )}
    </article>
  )
}

// Gestisce dashboard.
function Dashboard({ activities }) {
  const analysis = useMemo(() => analyzeDashboard(activities), [activities])

  if (!analysis) {
    return (
      <div className="page-stack">
        <section className="page-heading compact-heading">
          <div>
            <p className="eyebrow">Corsa</p>
            <h1>Nessuna corsa disponibile.</h1>
            <p>Sincronizza Garmin dalla dashboard generale per importare le attività.</p>
          </div>
        </section>
      </div>
    )
  }

  // Gestisce pace axis formatter.
  const paceAxisFormatter = (seconds) => formatPaceDecimal(seconds / 60)
  // Gestisce pace formatter.
  const paceFormatter = (seconds) => `${formatPaceDecimal(seconds / 60)} /km`
  const latestPaceSeconds = analysis.latestPace ? analysis.latestPace * 60 : null
  const referencePaceAtHr = analysis.heartRateReferencePace
    ? analysis.heartRateReferencePace * 60
    : null
  const referencePaceAtDistance = analysis.distanceReferencePace
    ? analysis.distanceReferencePace * 60
    : null
  const expectedPaceSeconds = analysis.expectedPace ? analysis.expectedPace * 60 : null
  const percentileValue = analysis.performancePercentile != null
    ? Math.round(analysis.performancePercentile)
    : null
  const exceptionalityValue = analysis.exceptionality
  const exceptionalityProgress = exceptionalityValue == null
    ? 50
    : ((Math.max(-3, Math.min(3, exceptionalityValue)) + 3) / 6) * 100
  const exceptionalityLabel = exceptionalityValue == null
    ? 'Non calcolabile'
    : exceptionalityValue >= 1.5
      ? 'Prestazione eccezionalmente positiva'
      : exceptionalityValue >= 0.5
        ? 'Sopra le attese'
        : exceptionalityValue <= -1.5
          ? 'Prestazione insolitamente debole'
          : exceptionalityValue <= -0.5
            ? 'Sotto le attese'
            : 'Prestazione nella norma'
  const loadRatio = analysis.latestLoad != null && analysis.loadReference
    ? analysis.latestLoad / analysis.loadReference
    : null
  const fatigueLabel = analysis.fatigueRatio == null
    ? 'Contesto non disponibile'
    : analysis.fatigueRatio >= 1.5
      ? 'Carico recente elevato'
      : analysis.fatigueRatio >= 0.8
        ? 'Carico recente abituale'
        : 'Carico recente ridotto'
  const regularityValue = analysis.regularityDifferenceSeconds
  const regularityLabel = regularityValue == null
    ? 'Non calcolabile'
    : Math.abs(regularityValue) < 5
      ? 'Molto vicina al passo abituale'
      : `${Math.abs(Math.round(regularityValue))} s/km ${
          regularityValue < 0 ? 'più veloce' : 'più lenta'
        } della mediana`
  const analyzedPeriod = formatAnalyzedPeriod(analysis)

  return (
    <div className="page-stack">
      <section className="page-heading latest-analysis-heading running-heading">
        <div>
          <p className="eyebrow">Corsa</p>
          <h1>Dentro l'ultima corsa.</h1>
        </div>
      </section>

      <section className="latest-activity-overview" aria-label="Ultima corsa e percorso">
        <LatestRunSummary activity={analysis.latest} />
        <LatestActivityRoute
          activityId={analysis.latest.activityId}
          sport="running"
        />
      </section>

      <LatestActivitySplits
        activityId={analysis.latest.activityId}
        activityLabel="corsa"
        sport="running"
      />

      <HeartRateZonePanel
        latest={analysis.latest}
        historical={analysis.historical}
        activityLabel="corsa"
        titleId="running-heart-rate-zone-title"
      />

      <section className="comparison-grid" aria-label="Confronti dell’ultima corsa">
        <ComparisonChart
          eyebrow="Efficienza cardiaca"
          title="FC a passo simile"
          description="Battiti medi rispetto alle corse effettuate entro il ±5% dello stesso passo."
          meaning="Verifica se, correndo all’incirca alla stessa velocità, il cuore ha lavorato mediamente più o meno rispetto alle tue corse precedenti."
          calculation="Partiamo dal passo dell’ultima corsa, selezioniamo le attività precedenti con un passo entro il ±5% e calcoliamo la mediana della loro FC media. La mediana riduce l’influenza di giornate anomale."
          interpretation="Una FC reale inferiore alla mediana viene indicata come “Meglio” perché hai sostenuto un passo simile con un costo cardiaco medio minore; una FC superiore viene indicata come “Peggio”."
          caveat="Il filtro rende simile il passo, ma non controlla distanza, temperatura, vento, percorso, fatica accumulata o precisione del sensore."
          latestValue={analysis.latestHr}
          referenceValue={analysis.paceReferenceHr}
          sampleCount={analysis.samePace.length}
          formatter={(value) => `${Math.round(value)} bpm`}
          axisFormatter={(value) => Math.round(value)}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stessa FC della mediana'
              : `${Math.abs(Math.round(difference))} bpm ${difference < 0 ? 'in meno' : 'in più'}`
          )}
          detail=""
          rangeLabel={analysis.latestPace
            ? `${formatPaceDecimal(analysis.latestPace * 0.95)} – ${formatPaceDecimal(analysis.latestPace * 1.05)} /km`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Velocità a pari sforzo"
          title="Passo a FC simile"
          description="Passo medio rispetto alle corse effettuate entro ±5 bpm dalla stessa FC."
          meaning="Verifica se, mantenendo un impegno cardiaco medio simile, sei riuscito a correre più velocemente o più lentamente del tuo riferimento personale."
          calculation="Selezioniamo le corse precedenti con FC media entro ±5 bpm da quella dell’ultima attività e usiamo la mediana del loro passo come riferimento."
          interpretation="Un passo reale più basso, quindi più veloce, viene indicato come “Meglio”; un passo più alto viene indicato come “Peggio”."
          caveat="A parità di FC, distanza, pendenza, clima, stanchezza e tipo di allenamento possono cambiare sensibilmente il passo."
          latestValue={latestPaceSeconds}
          referenceValue={referencePaceAtHr}
          sampleCount={analysis.sameHeartRate.length}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stesso passo della mediana'
              : `${Math.abs(Math.round(difference))} s/km ${difference < 0 ? 'più veloce' : 'più lento'}`
          )}
          detail=""
          rangeLabel={analysis.latestHr
            ? `${Math.max(0, Math.round(analysis.latestHr - 5))} – ${Math.round(analysis.latestHr + 5)} bpm`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Prestazione sulla distanza"
          title="Passo a distanza simile"
          description="Passo medio rispetto alle corse entro il ±10% della stessa distanza."
          meaning="Confronta la velocità dell’ultima corsa con quella normalmente ottenuta su distanze paragonabili."
          calculation="Selezioniamo le attività la cui distanza differisce al massimo del 10% da quella attuale e calcoliamo la mediana del loro passo medio."
          interpretation="Un passo inferiore alla mediana significa meno secondi per chilometro e viene indicato come “Meglio”; un passo superiore viene indicato come “Peggio”."
          caveat="Il confronto uniforma la distanza, ma non distingue allenamenti facili, gare, ripetute, percorsi diversi o condizioni ambientali."
          latestValue={latestPaceSeconds}
          referenceValue={referencePaceAtDistance}
          sampleCount={analysis.sameDistance.length}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Stesso passo della mediana'
              : `${Math.abs(Math.round(difference))} s/km ${difference < 0 ? 'più veloce' : 'più lento'}`
          )}
          detail={`Distanza di riferimento: ${formatDistance(analysis.latestDistance)}.`}
          rangeLabel={analysis.latestDistance
            ? `${formatDistance(analysis.latestDistance * 0.9)} – ${formatDistance(analysis.latestDistance * 1.1)}`
            : 'non disponibile'}
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Efficienza aerobica"
          title="Velocità per battito"
          description="Rapporto tra velocità e FC rispetto alle corse con dati cardiaci disponibili."
          meaning="Stima quanta velocità produci per ogni battito medio: a parità di condizioni, più velocità con meno battiti suggerisce una migliore efficienza aerobica."
          calculation="Per ogni corsa dividiamo la velocità media in km/h per la FC media e moltiplichiamo per 100. Il riferimento è la mediana di tutte le corse storiche con entrambi i dati."
          interpretation="Un indice superiore alla mediana viene indicato come “Meglio” perché rappresenta più velocità per battito; un indice inferiore viene indicato come “Peggio”."
          caveat="È un indice semplificato: non corregge per dislivello, vento, caldo, deriva cardiaca o differenze nella durata."
          latestValue={analysis.latestEfficiency}
          referenceValue={analysis.efficiencyReference}
          sampleCount={analysis.efficiencyRuns.length}
          formatter={(value) => value.toLocaleString('it-IT', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
          axisFormatter={(value) => Number(value).toFixed(1)}
          lowerIsBetter={false}
          deltaFormatter={(difference) => (
            Math.abs(difference) < 0.005
              ? 'Stessa efficienza della mediana'
              : `${Math.abs(difference).toLocaleString('it-IT', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })} punti ${difference > 0 ? 'in più' : 'in meno'}`
          )}
          detail=""
          rangeLabel="tutte le corse con passo e frequenza cardiaca validi"
          periodLabel={analyzedPeriod}
        />
      </section>

      <section className="analysis-section-heading">
        <p className="eyebrow">Prestazione attesa</p>
        <h2>Quanto ho fatto meglio o peggio del previsto</h2>
        <p>
          I valori attesi sono stimati dallo storico considerando contemporaneamente
          distanza, passo e frequenza cardiaca.
        </p>
      </section>

      <section className="comparison-grid" aria-label="Prestazione attesa e riferimenti">
        <ComparisonChart
          eyebrow="Modello cardiaco"
          title="Battiti attesi vs reali"
          description="FC prevista a partire dal passo e dalla distanza dell’ultima corsa."
          meaning="Verifica se l’ultima corsa ha richiesto più o meno battiti di quanti il tuo storico personale farebbe prevedere a quel passo e su quella distanza."
          calculation="Usiamo le corse precedenti, preferibilmente degli ultimi 12 mesi, per costruire una regressione che apprende la relazione tra passo, distanza e FC media. Inserendo passo e distanza dell’ultima corsa otteniamo la FC attesa, che viene poi confrontata con la FC realmente registrata."
          interpretation="Se la FC reale è inferiore alla FC attesa, il risultato è “Meglio”: hai sostenuto quella combinazione di passo e distanza con meno battiti del previsto. Se è superiore, il risultato è “Peggio”."
          caveat="È una previsione statistica personale, non un valore medico. Non considera dislivello, temperatura, vento, sonno, stress, recupero o possibili errori del sensore."
          latestValue={analysis.latestHr}
          referenceValue={analysis.expectedHeartRate}
          sampleCount={analysis.heartRateModel?.count ?? 0}
          formatter={(value) => `${Math.round(value)} bpm`}
          axisFormatter={(value) => Math.round(value)}
          referenceLabel="FC attesa"
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'FC esattamente in linea'
              : `${Math.abs(Math.round(difference))} bpm ${
                difference < 0 ? 'sotto le attese' : 'sopra le attese'
              }`
          )}
          detail="Meno battiti del previsto è un segnale positivo."
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Modello prestativo"
          title="Passo atteso vs reale"
          description="Passo previsto a partire dalla FC e dalla distanza dell’ultima corsa."
          meaning="Verifica se, dato lo sforzo cardiaco medio e la distanza percorsa, hai corso più velocemente o più lentamente di quanto previsto dal tuo storico."
          calculation="Una regressione apprende dalle corse precedenti la relazione tra FC media, distanza e passo. Inserendo FC e distanza dell’ultima corsa otteniamo un passo atteso, poi confrontato con il passo reale."
          interpretation="Se il passo reale contiene meno secondi per chilometro del passo atteso, il risultato è “Meglio”; se ne contiene di più, è “Peggio”."
          caveat="La previsione non distingue il tipo di allenamento e non considera dislivello, superficie, clima, vento o stato di recupero."
          latestValue={latestPaceSeconds}
          referenceValue={expectedPaceSeconds}
          sampleCount={analysis.paceModel?.count ?? 0}
          formatter={paceFormatter}
          axisFormatter={paceAxisFormatter}
          referenceLabel="Passo atteso"
          deltaFormatter={(difference) => (
            Math.round(difference) === 0
              ? 'Passo esattamente in linea'
              : `${Math.abs(Math.round(difference))} s/km ${
                difference < 0 ? 'più veloce del previsto' : 'più lento del previsto'
              }`
          )}
          detail="Il modello controlla anche la distanza percorsa."
          periodLabel={analyzedPeriod}
        />
        <ComparisonChart
          eyebrow="Costo cardiaco"
          title="Battiti stimati per chilometro"
          description="Battiti complessivi stimati necessari per percorrere un chilometro."
          meaning="Stima il numero complessivo di battiti impiegati per coprire un chilometro, combinando intensità cardiaca e tempo necessario."
          calculation="Moltiplichiamo la FC media per i minuti di attività e dividiamo per i chilometri percorsi. Il riferimento è la mediana dello stesso indice nelle corse entro il ±10% della distanza."
          interpretation="Un costo inferiore viene indicato come “Meglio” perché hai percorso ogni chilometro con meno battiti stimati; un costo superiore viene indicato come “Peggio”."
          caveat="È una stima basata sulla FC media, non sul tracciato battito per battito, e risente di percorso, clima, fatica e accuratezza del sensore."
          latestValue={analysis.latestCardiacCost}
          referenceValue={analysis.cardiacCostReference}
          sampleCount={analysis.comparableCardiacCosts.length}
          formatter={(value) => `${Math.round(value).toLocaleString('it-IT')} battiti/km`}
          axisFormatter={(value) => Math.round(value).toLocaleString('it-IT')}
          deltaFormatter={(difference) => (
            `${Math.abs(Math.round(difference)).toLocaleString('it-IT')} battiti/km ${
              difference < 0 ? 'in meno' : 'in più'
            }`
          )}
          detail="Il confronto usa corse di distanza simile."
          periodLabel={analyzedPeriod}
        />
      </section>

      <section className="analysis-section-heading">
        <p className="eyebrow">Contesto</p>
        <h2>Qualità, carico e regolarità</h2>
        <p>Indicatori sintetici per leggere la prestazione oltre il semplice passo medio.</p>
      </section>

      <section className="insight-grid" aria-label="Indicatori avanzati dell’ultima corsa">
        <InsightCard
          eyebrow="Percentile"
          title="Posizione tra le corse simili"
          value={percentileValue == null ? '—' : `${percentileValue}° percentile`}
          description={percentileValue == null
            ? 'Non ci sono abbastanza corse comparabili.'
            : `Prestazione migliore del ${percentileValue}% del campione.`}
          progress={percentileValue ?? 0}
          progressLabel={analysis.percentileBasis}
          meta={`${analysis.sameDistance.length} corse simili`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Indica la posizione dell’ultima corsa rispetto alle attività percorse su una distanza simile. Il 90° percentile significa che il risultato supera il 90% del campione.',
            calculation: 'Selezioniamo le corse entro il ±10% della distanza. Con almeno tre valori completi ordiniamo il campione per efficienza aerobica; altrimenti lo ordiniamo per passo. Il percentile è la quota di corse che l’ultima attività ha eguagliato o superato.',
            interpretation: 'Un percentile alto indica una prestazione relativamente forte, ma la solidità aumenta con il numero di corse comparabili.',
            caveat: 'Il percentile descrive soltanto il campione personale disponibile e può cambiare molto quando le corse comparabili sono poche o svolte con obiettivi differenti.',
          }}
        />
        <InsightCard
          eyebrow="Eccezionalità"
          title="Scostamento dalle attese"
          value={exceptionalityValue == null
            ? '—'
            : `${exceptionalityValue >= 0 ? '+' : ''}${exceptionalityValue.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })} σ`}
          description={exceptionalityLabel}
          progress={exceptionalityProgress}
          progressLabel="Da −3σ a +3σ"
          meta="0σ rappresenta una corsa normale"
          periodLabel={analyzedPeriod}
          centered
          information={{
            meaning: 'Misura quanto la prestazione si discosta da ciò che il tuo storico avrebbe fatto prevedere per quella distanza, quel passo e quella frequenza cardiaca.',
            calculation: 'I due modelli stimano FC attesa da passo e distanza, e passo atteso da FC e distanza. Trasformiamo entrambi gli scarti in unità dell’errore tipico del rispettivo modello e ne calcoliamo la media, espressa in deviazioni standard (σ).',
            interpretation: 'Valori positivi indicano una corsa sopra le attese, valori negativi sotto le attese; tra −0,5σ e +0,5σ la prestazione è sostanzialmente normale.',
            caveat: 'Con poco storico o condizioni insolite lo scostamento può aumentare senza rappresentare un vero cambiamento di forma. Il dislivello non entra nel modello.',
          }}
        />
        <InsightCard
          eyebrow="Carico attività"
          title="Impatto della singola corsa"
          value={analysis.latestLoad == null
            ? '—'
            : `${analysis.latestLoad.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })} punti`}
          description={loadRatio == null
            ? 'Servono durata e frequenza cardiaca valide.'
            : `${Math.abs((loadRatio - 1) * 100).toLocaleString('it-IT', {
              maximumFractionDigits: 0,
            })}% ${loadRatio >= 1 ? 'sopra' : 'sotto'} il carico mediano.`}
          progress={loadRatio == null ? 0 : Math.min(100, loadRatio * 50)}
          progressLabel="Carico relativo alla tua mediana"
          meta={analysis.loadReference == null
            ? undefined
            : `Mediana ${analysis.loadReference.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })}`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Stima l’impatto cardiovascolare della singola attività combinando durata e intensità media.',
            calculation: 'Moltiplichiamo i minuti di corsa per il quadrato del rapporto tra FC media e massima FC osservata nel tuo storico. Il risultato viene poi confrontato con la mediana delle tue attività.',
            interpretation: 'Più punti indicano una seduta relativamente più impegnativa, non necessariamente migliore. È una stima interna e non coincide con il Training Effect Garmin.',
            caveat: 'La massima FC osservata può non coincidere con la tua vera FC massima. Il calcolo non include zone individuali, recupero, carico muscolare o percezione dello sforzo.',
          }}
        />
        <InsightCard
          eyebrow="Fatica"
          title="Carico nei 7 giorni precedenti"
          value={formatDistance(analysis.recent7Distance)}
          description={fatigueLabel}
          progress={analysis.fatigueRatio == null
            ? 0
            : Math.min(100, analysis.fatigueRatio * 50)}
          progressLabel="Rispetto alla media settimanale delle 4 settimane"
          meta={`Riferimento ${formatDistance(analysis.weeklyDistanceBaseline)}`}
          periodLabel="Ultimi 7 / 28 giorni"
          information={{
            meaning: 'Descrive il volume di corsa accumulato prima dell’ultima attività, utile per contestualizzare una prestazione svolta con più o meno carico recente.',
            calculation: 'Sommiamo i chilometri dei 7 giorni precedenti e li confrontiamo con la distanza dei 28 giorni precedenti divisa per quattro.',
            interpretation: 'Un valore elevato segnala più volume del solito e una possibile maggiore fatica, ma considera soltanto i chilometri, non recupero, sonno o intensità.',
            caveat: 'Non è una diagnosi di affaticamento: una settimana con pochi chilometri ma lavori molto intensi può comunque essere impegnativa.',
          }}
        />
        <InsightCard
          eyebrow="Regolarità"
          title="Vicinanza al passo abituale"
          value={regularityValue == null ? '—' : regularityLabel}
          description={analysis.paceVariability == null
            ? 'Servono più corse della stessa distanza.'
            : `La variabilità storica del passo è ${analysis.paceVariability.toLocaleString('it-IT', {
              maximumFractionDigits: 1,
            })}%.`}
          progress={analysis.paceVariability == null
            ? 0
            : Math.min(100, (analysis.paceVariability / 15) * 100)}
          progressLabel="Variabilità del passo: più bassa è più regolare"
          meta={`${analysis.regularitySampleCount} corse confrontate`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Mostra quanto il passo dell’ultima corsa è vicino al tuo passo abituale sulle distanze comparabili.',
            calculation: 'Confrontiamo il passo con la mediana delle corse entro il ±10% della distanza e calcoliamo anche la variabilità storica come deviazione standard divisa per passo medio.',
            interpretation: 'Essere vicini alla mediana indica regolarità; essere lontani può rappresentare sia una giornata eccezionale sia una corsa volutamente più facile.',
            caveat: 'La regolarità non è sempre l’obiettivo: allenamenti lenti, progressivi o gare dovrebbero produrre passi differenti anche sulla stessa distanza.',
          }}
        />
        <InsightCard
          eyebrow="Escursione cardiaca"
          title="Rapporto FC massima / media"
          value={analysis.latestHeartRateRatio == null
            ? '—'
            : `${analysis.latestHeartRateRatio.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}×`}
          description={analysis.latestHeartRateRatio == null
            ? 'Servono sia la FC media sia la FC massima.'
            : `Il picco è stato ${((analysis.latestHeartRateRatio - 1) * 100).toLocaleString(
              'it-IT',
              { maximumFractionDigits: 1 },
            )}% sopra la FC media.`}
          progress={analysis.latestHeartRateRatio == null
            ? 0
            : Math.min(100, Math.max(0, ((analysis.latestHeartRateRatio - 1) / 0.3) * 100))}
          progressLabel="Escursione tra intensità media e picco"
          meta={analysis.heartRateRatioReference == null
            ? 'Storico non disponibile'
            : `Mediana ${analysis.heartRateRatioReference.toLocaleString('it-IT', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}× · ${analysis.heartRateRatioSampleCount} corse`}
          periodLabel={analyzedPeriod}
          information={{
            meaning: 'Rappresenta quanto il picco cardiaco della corsa si è allontanato dalla frequenza cardiaca mantenuta mediamente.',
            calculation: 'Dividiamo la FC massima registrata nell’attività per la FC media. Un rapporto di 1,15× equivale a un picco del 15% superiore alla media.',
            interpretation: 'Un rapporto alto indica una maggiore escursione o presenza di picchi, ma non è automaticamente positivo o negativo: dipende dal tipo di allenamento.',
            caveat: 'Un singolo picco errato del sensore può aumentare il rapporto. Per interpretarlo correttamente va considerato insieme al tipo di seduta e al grafico cardiaco completo.',
          }}
        />
      </section>

      <ExpectedPaceDeviationChart historical={analysis.allPrevious} latest={analysis.latest} />

      <EffortScatter historical={analysis.allPrevious} latest={analysis.latest} />

      <DistanceEffortScatter historical={analysis.allPrevious} latest={analysis.latest} />

      <RunningVisualAnalysis activities={activities} latest={analysis.latest} />

      <LatestRunPromptPanel analysis={analysis} activities={activities} />
    </div>
  )
}

export default Dashboard
