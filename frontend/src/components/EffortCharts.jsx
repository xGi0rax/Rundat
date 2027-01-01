import { useId, useMemo, useState } from 'react'
import {
  CartesianGrid,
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
import InfoModal from './InfoModal.jsx'
import PeriodPicker from './PeriodPicker.jsx'
import {
  formatDate,
  formatDistance,
  formatPaceDecimal,
} from '../utils/formatters.js'
import {
  buildExpectedDeviationSeries,
  computePaceHrTrend,
  computeParetoFrontier,
  distanceKm,
  heartRate,
  median,
  paceMinutes,
} from '../domain/dashboardAnalysis.js'
import {
  normalizePeriod,
  periodRange,
} from '../domain/periods.js'

// Punto interattivo sugli scatter di sforzo.
function ActivityScatterPoint({ cx, cy, payload, onSelect, latest = false }) {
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
          fill="var(--series-latest)"
          transform={`rotate(45 ${cx} ${cy})`}
        />
      ) : (
        <circle cx={cx} cy={cy} r={5} fill="var(--series-dot)" fillOpacity={0.85} />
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
    ? 'var(--series-latest)'
    : payload.deltaSeconds <= 0
      ? 'var(--accent)'
      : 'var(--series-caution)'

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
  return (
    <InfoModal
      eyebrow="Guida al grafico"
      title="Scostamento dalle attese"
      titleId="deviation-trend-info-title"
      onClose={onClose}
    >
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
    </InfoModal>
  )
}

// Grafico temporale dello scostamento dalle attese (opzione 1: rispetto alla linea unica del periodo).
export function ExpectedPaceDeviationChart({ historical, latest }) {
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
                  type="linear"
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
              stroke="var(--series-orange)"
              strokeWidth={2}
              strokeOpacity={0.92}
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
              stroke="var(--series-orange)"
              strokeWidth={1.75}
              strokeOpacity={0.92}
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
      const connectorColor = latestPoint.pace <= expectedPace ? 'var(--accent)' : 'var(--series-caution)'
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
  return (
    <InfoModal
      eyebrow="Guida al grafico"
      title="Passo e frequenza cardiaca"
      titleId="effort-scatter-info-title"
      onClose={onClose}
    >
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
    </InfoModal>
  )
}

// Scatter temporale Passo e frequenza cardiaca.
export function EffortScatter({ historical, latest }) {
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
            <label className={`filter-chip filter-chip-orange${showPareto ? ' active' : ''}`}>
              <input
                type="checkbox"
                checked={showPareto}
                onChange={(event) => setShowPareto(event.target.checked)}
              />
              <span className="filter-chip-dot" aria-hidden="true" />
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
export function DistanceEffortScatter({ historical, latest }) {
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
            <label className={`filter-chip filter-chip-orange${showPareto ? ' active' : ''}`}>
              <input
                type="checkbox"
                checked={showPareto}
                onChange={(event) => setShowPareto(event.target.checked)}
              />
              <span className="filter-chip-dot" aria-hidden="true" />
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
