import { useEffect, useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ChartContainer from './ChartContainer.jsx'
import { buildLapRows, summarizeLaps } from '../domain/activitySplits.js'
import { fetchJson } from '../services/api.js'
import {
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
  formatSpeed,
} from '../utils/formatters.js'

// Formatta i secondi/km per l'asse del grafico.
function formatPaceSeconds(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  return formatPaceDecimal(seconds / 60)
}

// Formatta la cadenza media (ppm per corsa, rpm per bici).
function formatCadence(value, isCycling) {
  if (!Number.isFinite(value) || value <= 0) return '—'
  return `${Math.round(value)} ${isCycling ? 'rpm' : 'ppm'}`
}

// Messaggio di stato quando gli split non sono ancora disponibili.
function splitsMessage(status, activityLabel) {
  if (status === 'unavailable') {
    return {
      title: 'Parziali non disponibili',
      detail: 'Garmin non ha registrato lap separati per questa attività.',
    }
  }
  if (status === 'failed') {
    return {
      title: 'Parziali non recuperati',
      detail: 'Riproveremo automaticamente alla prossima sincronizzazione Garmin.',
    }
  }
  return {
    title: 'Parziali non ancora sincronizzati',
    detail: `Premi “Sincronizza Garmin” per importare gli split per lap dell’ultima ${activityLabel}.`,
  }
}

// Tooltip completo stile Garmin Connect mostrato al passaggio su un lap.
function SplitsTooltip({ active, payload, isCycling }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null

  return (
    <div className="splits-tooltip">
      <div className="splits-tooltip-header">
        <strong>{row.label}</strong>
        {row.phaseLabel && <span>{row.phaseLabel}</span>}
      </div>
      <dl className="splits-tooltip-metrics">
        <div>
          <dt>Distanza</dt>
          <dd>{formatDistance(row.km)}</dd>
        </div>
        <div>
          <dt>Tempo</dt>
          <dd>{formatDuration(row.duration)}</dd>
        </div>
        <div>
          <dt>{isCycling ? 'Velocità media' : 'Passo medio'}</dt>
          <dd>{isCycling ? formatSpeed(row.speedKmh) : (row.paceLabel ? `${row.paceLabel} /km` : '—')}</dd>
        </div>
        <div>
          <dt>FC media</dt>
          <dd>{row.averageHR != null ? formatHeartRate(row.averageHR) : '—'}</dd>
        </div>
        <div>
          <dt>Cadenza media</dt>
          <dd>{formatCadence(row.averageCadence, isCycling)}</dd>
        </div>
      </dl>
    </div>
  )
}

// Pannello Raggi X con grafico e tabella degli split per lap dell'ultima attività.
function LatestActivitySplits({ activityId, refreshKey = 0, activityLabel = 'corsa', sport = 'running' }) {
  const [splitsState, setSplitsState] = useState({
    activityId: null,
    refreshKey: null,
    status: 'loading',
    laps: [],
    lapCount: 0,
  })
  const [chartMode, setChartMode] = useState('overview')
  const [excludeLastLap, setExcludeLastLap] = useState(false)
  const isCycling = sport === 'cycling'

  useEffect(() => {
    if (!activityId) return undefined
    const controller = new AbortController()
    fetchJson(`/api/activities/${activityId}/splits`, { signal: controller.signal })
      .then((payload) => setSplitsState({ ...payload, activityId, refreshKey }))
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setSplitsState({
            activityId,
            refreshKey,
            status: 'failed',
            laps: [],
            lapCount: 0,
          })
        }
      })
    return () => controller.abort()
  }, [activityId, refreshKey])

  const state = splitsState.activityId === activityId && splitsState.refreshKey === refreshKey
    ? splitsState
    : { status: 'loading', laps: [], lapCount: 0 }

  const canExcludeLastLap = state.status === 'success' && state.laps.length > 1
  const visibleLaps = useMemo(
    () => (excludeLastLap && canExcludeLastLap ? state.laps.slice(0, -1) : state.laps),
    [canExcludeLastLap, excludeLastLap, state.laps],
  )
  const rows = useMemo(() => buildLapRows(visibleLaps), [visibleLaps])
  const summary = useMemo(() => summarizeLaps(rows), [rows])
  const hasSplits = state.status === 'success' && rows.length > 0
  const message = splitsMessage(state.status, activityLabel)
  const activeMode = chartMode === 'cadence' && summary.hasCadence ? 'cadence' : 'overview'
  const primaryMetricKey = isCycling ? 'speedKmh' : 'paceSeconds'
  const primaryColor = 'var(--splits-pace-color)'
  const hrColor = 'var(--splits-hr-color)'
  const cadenceColor = isCycling ? 'var(--splits-pace-color)' : 'var(--splits-cadence-color)'

  return (
    <section
      className={`panel splits-panel ${sport}-splits-panel`}
      aria-labelledby={`${sport}-splits-title`}
    >
      <div className="panel-heading splits-panel-heading">
        <div>
          <p className="eyebrow">Parziali dell’ultima {activityLabel}</p>
          <h2 id={`${sport}-splits-title`}>Split per lap</h2>
          {canExcludeLastLap && (
            <label className="app-toggle-row splits-exclude-toggle">
              <span>Non considerare ultimo lap</span>
              <input
                type="checkbox"
                className="app-toggle-input"
                checked={excludeLastLap}
                onChange={(event) => setExcludeLastLap(event.target.checked)}
              />
              <span className="app-toggle-track" aria-hidden="true">
                <span className="app-toggle-thumb" />
              </span>
            </label>
          )}
        </div>
        {hasSplits && (
          <div className="splits-heading-meta">
            <span className="splits-count-badge">
              {summary.lapCount} lap
            </span>
          </div>
        )}
      </div>

      {state.status === 'loading' ? (
        <div className="latest-route-state splits-loading-state" role="status">
          <span className="route-loading-indicator" aria-hidden="true" />
          <strong>Caricamento parziali…</strong>
        </div>
      ) : hasSplits ? (
        <>
          <div className="zone-insights splits-summary-strip" aria-label="Dati medi dei lap visualizzati">
            <div>
              <span>{isCycling ? 'Velocità media' : 'Passo medio'}</span>
              <strong>
                {isCycling
                  ? formatSpeed(summary.averageSpeedKmh)
                  : (summary.averagePace ? `${summary.averagePace} /km` : '—')}
              </strong>
            </div>
            <div>
              <span>FC media</span>
              <strong>{summary.averageHR != null ? formatHeartRate(summary.averageHR) : '—'}</strong>
            </div>
            <div>
              <span>Cadenza media</span>
              <strong>{formatCadence(summary.averageCadence, isCycling)}</strong>
            </div>
          </div>

          <div className="splits-chart-toolbar">
            <div className="splits-legend" aria-hidden="true">
              {activeMode === 'overview' ? (
                <>
                  {summary.hasPace && (
                    <span>
                      <i style={{ backgroundColor: primaryColor }} />
                      {isCycling ? 'Velocità media' : 'Passo medio'}
                    </span>
                  )}
                  {summary.hasHeartRate && (
                    <span>
                      <i style={{ backgroundColor: hrColor }} />
                      FC media
                    </span>
                  )}
                </>
              ) : (
                <span>
                  <i style={{ backgroundColor: cadenceColor }} />
                  Cadenza media ({isCycling ? 'rpm' : 'ppm'})
                </span>
              )}
            </div>

            {summary.hasCadence && (
              <div className="splits-mode-switch" role="group" aria-label="Metrica del grafico parziali">
                <button
                  type="button"
                  className={activeMode === 'overview' ? 'active' : ''}
                  aria-pressed={activeMode === 'overview'}
                  onClick={() => setChartMode('overview')}
                >
                  {isCycling ? 'Velocità e FC' : 'Passo e FC'}
                </button>
                <button
                  type="button"
                  className={activeMode === 'cadence' ? 'active' : ''}
                  aria-pressed={activeMode === 'cadence'}
                  onClick={() => setChartMode('cadence')}
                >
                  Cadenza
                </button>
              </div>
            )}
          </div>

          <div
            className="splits-chart"
            aria-label={`Grafico degli split per lap dell’ultima ${activityLabel}`}
          >
            <ChartContainer>
              {activeMode === 'cadence' ? (
                <LineChart data={rows} margin={{ top: 14, right: 20, left: 8, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="shortLabel"
                    tickFormatter={(value) => `L${value}`}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    padding={{ left: 18, right: 18 }}
                  />
                  <YAxis
                    domain={['dataMin - 6', 'dataMax + 6']}
                    tickFormatter={(value) => `${Math.round(value)}`}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    width={46}
                  />
                  <Tooltip content={<SplitsTooltip isCycling={isCycling} />} />
                  {summary.averageCadence != null && (
                    <ReferenceLine
                      y={summary.averageCadence}
                      stroke="var(--chart-muted)"
                      strokeDasharray="5 5"
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="averageCadence"
                    stroke={cadenceColor}
                    strokeWidth={2.6}
                    dot={{ r: 4, fill: cadenceColor, strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  />
                </LineChart>
              ) : (
                <LineChart data={rows} margin={{ top: 14, right: 18, left: 10, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="shortLabel"
                    tickFormatter={(value) => `L${value}`}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    padding={{ left: 18, right: 18 }}
                  />
                  {summary.hasPace && (
                    <YAxis
                      yAxisId="primary"
                      domain={isCycling ? ['auto', 'auto'] : ['dataMin - 15', 'dataMax + 15']}
                      reversed={!isCycling}
                      tickFormatter={(value) => (isCycling
                        ? `${Number(value).toFixed(0)}`
                        : formatPaceSeconds(value))}
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={52}
                    />
                  )}
                  {summary.hasHeartRate && (
                    <YAxis
                      yAxisId="hr"
                      orientation="right"
                      domain={['dataMin - 8', 'dataMax + 6']}
                      tickFormatter={(value) => `${Math.round(value)}`}
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={44}
                    />
                  )}
                  <Tooltip content={<SplitsTooltip isCycling={isCycling} />} />
                  {summary.hasPace && (
                    <Line
                      yAxisId="primary"
                      type="monotone"
                      dataKey={primaryMetricKey}
                      stroke={primaryColor}
                      strokeWidth={2.6}
                      dot={{ r: 4, fill: primaryColor, strokeWidth: 0 }}
                      activeDot={{ r: 6 }}
                      connectNulls
                    />
                  )}
                  {summary.hasHeartRate && (
                    <Line
                      yAxisId="hr"
                      type="monotone"
                      dataKey="averageHR"
                      stroke={hrColor}
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: hrColor, strokeWidth: 0 }}
                      activeDot={{ r: 5.5 }}
                      connectNulls
                    />
                  )}
                </LineChart>
              )}
            </ChartContainer>
          </div>

          <div className="strava-splits" role="region" aria-label={`Intertempi per lap dell’ultima ${activityLabel}`}>
            <div className="strava-splits-header" aria-hidden="true">
              <span>Lap</span>
              <span>Dist.</span>
              <span>{isCycling ? 'Vel.' : 'Passo'}</span>
              <span />
              <span className="strava-splits-right">FC</span>
              <span className="strava-splits-right">Cadenza</span>
            </div>

            <div className="strava-splits-rows">
              {rows.map((row) => (
                <div
                  key={row.lapIndex}
                  className="strava-splits-row"
                  title={`${row.label} · ${formatDistance(row.km)} · Tempo ${formatDuration(row.duration)}`}
                >
                  <div className="strava-splits-lap">
                    <strong>{row.lapIndex}</strong>
                    {row.phaseLabel && <span className="splits-phase-tag">{row.phaseLabel}</span>}
                  </div>
                  <div className="strava-splits-distance">
                    {row.km.toLocaleString('it-IT', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} km
                  </div>
                  <div className="strava-splits-pace">
                    <strong>
                      {isCycling
                        ? formatSpeed(row.speedKmh)
                        : (row.paceLabel || '—')}
                    </strong>
                  </div>
                  <div className="strava-splits-bar-area" aria-hidden="true">
                    {row.speedBarRatio > 0 && (
                      <span
                        className="strava-splits-bar"
                        style={{ width: `${Math.round(row.speedBarRatio * 100)}%` }}
                      />
                    )}
                  </div>
                  <div className="strava-splits-metrics">
                    <div className="strava-splits-metric strava-splits-right">
                      {row.averageHR != null ? `${Math.round(row.averageHR)} bpm` : '—'}
                    </div>
                    <div className="strava-splits-metric strava-splits-right">
                      {formatCadence(row.averageCadence, isCycling)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="strava-splits-footer">
              <div className="strava-splits-lap"><strong>Totale</strong></div>
              <div className="strava-splits-distance"><strong>{formatDistance(summary.totalKm)}</strong></div>
              <div className="strava-splits-pace">
                <strong>
                  {isCycling
                    ? formatSpeed(summary.averageSpeedKmh)
                    : (summary.averagePace ? `${summary.averagePace}` : '—')}
                </strong>
              </div>
              <div className="strava-splits-duration">
                Tempo totale {formatDuration(summary.totalDuration)}
              </div>
              <div className="strava-splits-metrics">
                <div className="strava-splits-metric strava-splits-right">
                  <strong>{summary.averageHR != null ? formatHeartRate(summary.averageHR) : '—'}</strong>
                </div>
                <div className="strava-splits-metric strava-splits-right">
                  <strong>{formatCadence(summary.averageCadence, isCycling)}</strong>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="comparison-empty zone-empty">
          <strong>{message.title}</strong>
          <p>{message.detail}</p>
        </div>
      )}
    </section>
  )
}

export default LatestActivitySplits
