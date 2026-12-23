import { buildLapRows, summarizeLaps } from './activitySplits.js'
import { heartRateZoneSummary } from './dashboardAnalysis.js'
import {
  formatAnalyzedPeriod,
  formatDate,
  formatDistance,
  formatDuration,
  formatHeartRate,
  formatPaceDecimal,
} from '../utils/formatters.js'

function fmtNumber(value, decimals = 1) {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function fmtPace(minutes) {
  return Number.isFinite(minutes) && minutes > 0 ? `${formatPaceDecimal(minutes)} /km` : '—'
}

// Costruisce un prompt strutturato in Markdown con tutti i dati reali dell'ultima corsa.
export function buildRunPromptText(analysis, laps = []) {
  if (!analysis?.latest) return ''
  const { latest } = analysis
  const periodLabel = formatAnalyzedPeriod(analysis)
  const zoneSummary = heartRateZoneSummary(latest)
  const lapRows = buildLapRows(laps)
  const lapSummary = summarizeLaps(lapRows)

  const lines = [
    'Agisci come un allenatore di corsa esperto. Analizza in modo concreto e oggettivo la mia ultima corsa usando i dati qui sotto.',
    '',
    '## Dati generali',
    `- Attività: ${latest.activityName || 'Corsa'}`,
    `- Data: ${formatDate(latest.startTimeLocal, 'long')}`,
    `- Distanza: ${formatDistance(analysis.latestDistance)}`,
    `- Durata: ${formatDuration(latest.duration)}`,
    `- Passo medio: ${fmtPace(analysis.latestPace)}`,
    `- FC media: ${analysis.latestHr != null ? formatHeartRate(analysis.latestHr) : '—'}`,
    `- FC massima: ${latest.maxHR != null ? formatHeartRate(latest.maxHR) : '—'}`,
    `- Dislivello positivo: ${Number.isFinite(Number(latest.elevationGain)) ? `${Math.round(Number(latest.elevationGain))} m` : '—'}`,
    `- Calorie: ${Number.isFinite(Number(latest.calories)) ? `${Math.round(Number(latest.calories))} kcal` : '—'}`,
  ]

  if (zoneSummary) {
    lines.push(
      '',
      '## Zone cardiache',
      `- Tempo rilevato: ${formatDuration(zoneSummary.totalSeconds)}`,
      `- Facile (Z1–Z2): ${fmtNumber(zoneSummary.easyShare, 1)}% | Media (Z3): ${fmtNumber(zoneSummary.zones[2]?.percentage ?? 0, 1)}% | Alta (Z4–Z5): ${fmtNumber(zoneSummary.hardShare, 1)}%`,
      `- Zona prevalente: Z${zoneSummary.dominant.zone} (${fmtNumber(zoneSummary.dominant.percentage, 1)}%)`,
      ...zoneSummary.zones.map(
        (zone) => `- Z${zone.zone}: ${formatDuration(zone.seconds)} (${fmtNumber(zone.percentage, 1)}%)`,
      ),
    )
  }

  if (lapRows.length > 0) {
    lines.push(
      '',
      '## Split per lap',
      '| Lap | Distanza | Tempo | Passo medio | FC media | Cadenza media |',
      '| --- | --- | --- | --- | --- | --- |',
      ...lapRows.map((row) => [
        `| ${row.lapIndex}${row.phaseLabel ? ` (${row.phaseLabel})` : ''}`,
        formatDistance(row.km),
        formatDuration(row.duration),
        row.paceLabel ? `${row.paceLabel} /km` : '—',
        row.averageHR != null ? `${Math.round(row.averageHR)} bpm` : '—',
        row.averageCadence != null ? `${Math.round(row.averageCadence)} ppm |` : '— |',
      ].join(' | ')),
      `- Riepilogo lap: ${lapSummary.lapCount} lap, ${formatDistance(lapSummary.totalKm)}, tempo ${formatDuration(lapSummary.totalDuration)}, passo medio ${lapSummary.averagePace ? `${lapSummary.averagePace} /km` : '—'}, FC media ${lapSummary.averageHR != null ? formatHeartRate(lapSummary.averageHR) : '—'}, cadenza media ${lapSummary.averageCadence != null ? `${Math.round(lapSummary.averageCadence)} ppm` : '—'}`,
    )
  }

  lines.push(
    '',
    `## Confronto con lo storico (${periodLabel})`,
    `- FC a passo simile (±5%): attuale ${analysis.latestHr != null ? `${Math.round(analysis.latestHr)} bpm` : '—'} vs mediana ${analysis.paceReferenceHr != null ? `${Math.round(analysis.paceReferenceHr)} bpm` : '—'} (${analysis.samePace.length} corse)`,
    `- Passo a FC simile (±5 bpm): attuale ${fmtPace(analysis.latestPace)} vs mediana ${fmtPace(analysis.heartRateReferencePace)} (${analysis.sameHeartRate.length} corse)`,
    `- Passo a distanza simile (±10%): attuale ${fmtPace(analysis.latestPace)} vs mediana ${fmtPace(analysis.distanceReferencePace)} (${analysis.sameDistance.length} corse)`,
    `- Efficienza aerobica (velocità/FC ×100): attuale ${fmtNumber(analysis.latestEfficiency, 2)} vs mediana ${fmtNumber(analysis.efficiencyReference, 2)} (${analysis.efficiencyRuns.length} corse)`,
    `- Modello FC attesa vs reale: reale ${analysis.latestHr != null ? `${Math.round(analysis.latestHr)} bpm` : '—'} vs attesa ${analysis.expectedHeartRate != null ? `${Math.round(analysis.expectedHeartRate)} bpm` : '—'} (${analysis.heartRateModel?.count ?? 0} corse)`,
    `- Modello passo atteso vs reale: reale ${fmtPace(analysis.latestPace)} vs atteso ${fmtPace(analysis.expectedPace)} (${analysis.paceModel?.count ?? 0} corse)`,
    `- Miglior passo su distanza simile: ${fmtPace(analysis.bestComparablePace)}${analysis.bestComparable ? ` (del ${formatDate(analysis.bestComparable.startTimeLocal, 'long')})` : ''}`,
    `- Costo cardiaco stimato: ${analysis.latestCardiacCost != null ? `${Math.round(analysis.latestCardiacCost)} battiti/km` : '—'} vs mediana ${analysis.cardiacCostReference != null ? `${Math.round(analysis.cardiacCostReference)} battiti/km` : '—'} (${analysis.comparableCardiacCosts.length} corse)`,
    '',
    '## Contesto e carico',
    `- Percentile tra corse simili: ${analysis.performancePercentile != null ? `${Math.round(analysis.performancePercentile)}°` : '—'} (${analysis.percentileBasis})`,
    `- Scostamento dalle attese: ${analysis.exceptionality != null ? `${analysis.exceptionality >= 0 ? '+' : ''}${fmtNumber(analysis.exceptionality, 2)} σ` : '—'}`,
    `- Carico attività: ${analysis.latestLoad != null ? `${fmtNumber(analysis.latestLoad, 1)} punti` : '—'} vs mediana ${analysis.loadReference != null ? `${fmtNumber(analysis.loadReference, 1)} punti` : '—'}`,
    `- Volume 7 giorni precedenti: ${formatDistance(analysis.recent7Distance)} vs media settimanale 4 settimane ${formatDistance(analysis.weeklyDistanceBaseline)}`,
    `- Variabilità storica del passo su distanza simile: ${analysis.paceVariability != null ? `${fmtNumber(analysis.paceVariability, 1)}%` : '—'} (${analysis.regularitySampleCount} corse)`,
    `- Rapporto FC max / FC media: ${analysis.latestHeartRateRatio != null ? `${fmtNumber(analysis.latestHeartRateRatio, 2)}×` : '—'} vs mediana ${analysis.heartRateRatioReference != null ? `${fmtNumber(analysis.heartRateRatioReference, 2)}×` : '—'} (${analysis.heartRateRatioSampleCount} corse)`,
    '',
    '## Cosa vorrei sapere',
    '1. Che tipo di allenamento emerge dai dati e com’è stato gestito lo sforzo (ritmo, zone, eventuali cali o deriva cardiaca tra i lap)?',
    '2. Rispetto al mio storico recente, quali sono i segnali positivi e quelli da migliorare?',
    '3. Considerando il carico degli ultimi 7 giorni rispetto alle 4 settimane precedenti, cosa mi consigli per il prossimo allenamento?',
  )

  return lines.join('\n')
}
