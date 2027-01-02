import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ChartContainer from './ChartContainer.jsx'
import InfoModal from './InfoModal.jsx'
import { comparisonStatus, confidenceFor } from '../domain/dashboardAnalysis.js'

// Modale informativa per le card di confronto storico.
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
  const direction = lowerIsBetter
    ? 'La classificazione considera favorevole un valore reale più basso del riferimento.'
    : 'La classificazione considera favorevole un valore reale più alto del riferimento.'

  return (
    <InfoModal
      eyebrow="Come leggere il confronto"
      title={title}
      titleId="comparison-info-title"
      onClose={onClose}
    >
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
    </InfoModal>
  )
}

// Modale informativa per le card di indicatore singolo.
function InsightInfoDialog({ title, value, description, information, onClose }) {
  return (
    <InfoModal
      eyebrow="Guida all’indicatore"
      title={title}
      titleId="insight-info-title"
      onClose={onClose}
    >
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
    </InfoModal>
  )
}

// Card con grafico a barre orizzontali per il confronto tra ultima corsa e storico.
export function ComparisonChart({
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
        <div className="comparison-heading-top">
          <p className="eyebrow">{eyebrow}</p>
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
        <h2>{title}</h2>
        <p className="comparison-description">{description}</p>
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

// Card sintetica con barra graduata e guida informativa opzionale.
export function InsightCard({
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
