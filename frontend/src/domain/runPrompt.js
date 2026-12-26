import { buildLapRows, summarizeLaps } from './activitySplits.js'
import { distanceKm, heartRate, heartRateZoneSummary, paceMinutes } from './dashboardAnalysis.js'
import { beginningOfWeek } from '../utils/dateUtils.js'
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

function formatLapTableLines(laps = []) {
  const lapRows = buildLapRows(laps)
  if (!lapRows.length) return []
  const lapSummary = summarizeLaps(lapRows)
  return [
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
  ]
}

function formatZoneLines(zoneSummary) {
  if (!zoneSummary) return []
  return [
    `- Tempo rilevato: ${formatDuration(zoneSummary.totalSeconds)}`,
    `- Facile (Z1–Z2): ${fmtNumber(zoneSummary.easyShare, 1)}% | Media (Z3): ${fmtNumber(zoneSummary.zones[2]?.percentage ?? 0, 1)}% | Alta (Z4–Z5): ${fmtNumber(zoneSummary.hardShare, 1)}%`,
    `- Zona prevalente: Z${zoneSummary.dominant.zone} (${fmtNumber(zoneSummary.dominant.percentage, 1)}%)`,
    ...zoneSummary.zones.map(
      (zone) => `- Z${zone.zone}: ${formatDuration(zone.seconds)} (${fmtNumber(zone.percentage, 1)}%)`,
    ),
  ]
}

// Restituisce l'intervallo lunedì 00:00 -> oggi 23:59:59 e le corse della settimana corrente.
export function currentWeekRunningActivities(activities = [], now = new Date()) {
  const start = beginningOfWeek(now)
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)

  const items = activities
    .filter((activity) => {
      if (activity?.activityType && activity.activityType !== 'running') return false
      const date = new Date(activity?.startTimeLocal)
      return !Number.isNaN(date.getTime()) && date >= start && date <= end
    })
    .sort((first, second) => new Date(first.startTimeLocal) - new Date(second.startTimeLocal))

  return { start, end, activities: items }
}

// Costruisce un prompt strutturato in Markdown con tutti i dati reali dell'ultima corsa.
export function buildRunPromptText(analysis, laps = []) {
  if (!analysis?.latest) return ''
  const { latest } = analysis
  const periodLabel = formatAnalyzedPeriod(analysis)
  const zoneSummary = heartRateZoneSummary(latest)
  const lapLines = formatLapTableLines(laps)

  const lines = [
    "Eccoti i dati dell'ultima corsa:",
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
    lines.push('', '## Zone cardiache', ...formatZoneLines(zoneSummary))
  }

  if (lapLines.length > 0) {
    lines.push('', '## Split per lap', ...lapLines)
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
  )

  return lines.join('\n')
}

// Costruisce un prompt strutturato con tutte le corse della settimana corrente (lunedì -> oggi).
export function buildWeeklyRunsPromptText(activities = [], splitsByActivity = {}, now = new Date()) {
  const { start, end, activities: weekRuns } = currentWeekRunningActivities(activities, now)
  const rangeLabel = `${formatDate(start, 'long')} – ${formatDate(end, 'long')}`

  if (!weekRuns.length) {
    return [
      `Eccoti i dati delle corse della settimana corrente (${rangeLabel}):`,
      '',
      'Nessuna corsa registrata in questo intervallo.',
    ].join('\n')
  }

  let totalDistanceKm = 0
  let totalDuration = 0
  let totalElevation = 0
  let totalCalories = 0
  let hrWeightedSum = 0
  let hrWeight = 0
  let maxHR = 0
  const zoneTotals = [0, 0, 0, 0, 0]

  weekRuns.forEach((run) => {
    const km = distanceKm(run) || 0
    const duration = Math.max(0, Number(run.duration) || 0)
    totalDistanceKm += km
    totalDuration += duration
    const elevation = Number(run.elevationGain)
    if (Number.isFinite(elevation) && elevation > 0) totalElevation += elevation
    const calories = Number(run.calories)
    if (Number.isFinite(calories) && calories > 0) totalCalories += calories
    const avgHr = heartRate(run)
    if (Number.isFinite(avgHr) && duration > 0) {
      hrWeightedSum += avgHr * duration
      hrWeight += duration
    }
    const peakHr = Number(run.maxHR)
    if (Number.isFinite(peakHr) && peakHr > maxHR) maxHR = peakHr

    const zones = Array.isArray(run.heartRateZones) ? run.heartRateZones : []
    zones.forEach((zone) => {
      const index = Number(zone.zone) - 1
      if (index >= 0 && index < 5) zoneTotals[index] += Math.max(0, Number(zone.seconds) || 0)
    })
  })

  const averagePace = totalDistanceKm > 0 && totalDuration > 0
    ? (totalDuration / 60) / totalDistanceKm
    : null
  const averageHR = hrWeight > 0 ? Math.round(hrWeightedSum / hrWeight) : null
  const aggregateZoneSummary = heartRateZoneSummary({
    heartRateZones: zoneTotals.map((seconds, index) => ({ zone: index + 1, seconds })),
  })

  const lines = [
    `Eccoti i dati delle corse della settimana corrente (${rangeLabel}):`,
    '',
    '## Riepilogo settimana',
    `- Corse effettuate: ${weekRuns.length}`,
    `- Distanza totale: ${formatDistance(totalDistanceKm)}`,
    `- Tempo totale: ${formatDuration(totalDuration)}`,
    `- Passo medio ponderato: ${fmtPace(averagePace)}`,
    `- FC media ponderata: ${averageHR != null ? formatHeartRate(averageHR) : '—'}`,
    `- FC massima della settimana: ${maxHR > 0 ? formatHeartRate(maxHR) : '—'}`,
    `- Dislivello positivo totale: ${Math.round(totalElevation)} m`,
    `- Calorie totali: ${Math.round(totalCalories)} kcal`,
  ]

  if (aggregateZoneSummary) {
    lines.push('', '## Zone cardiache settimanali', ...formatZoneLines(aggregateZoneSummary))
  }

  lines.push('', '## Corse della settimana')
  weekRuns.forEach((run, index) => {
    const km = distanceKm(run)
    const pace = paceMinutes(run)
    const avgHr = heartRate(run)
    const runZones = heartRateZoneSummary(run)
    const runLaps = splitsByActivity[run.activityId] || []
    const lapLines = formatLapTableLines(runLaps)

    lines.push(
      '',
      `### ${index + 1}. ${run.activityName || 'Corsa'} (${formatDate(run.startTimeLocal, 'long')})`,
      `- Distanza: ${formatDistance(km)} | Durata: ${formatDuration(run.duration)} | Passo medio: ${fmtPace(pace)}`,
      `- FC media: ${avgHr != null ? formatHeartRate(avgHr) : '—'} | FC max: ${run.maxHR != null ? formatHeartRate(run.maxHR) : '—'} | Dislivello: ${Number.isFinite(Number(run.elevationGain)) ? `${Math.round(Number(run.elevationGain))} m` : '—'} | Calorie: ${Number.isFinite(Number(run.calories)) ? `${Math.round(Number(run.calories))} kcal` : '—'}`,
    )
    if (runZones) {
      lines.push(
        `- Zone: ${runZones.zones.map((zone) => `Z${zone.zone} ${Math.round(zone.percentage)}%`).join(' · ')}`,
      )
    }
    if (lapLines.length > 0) {
      lines.push('', ...lapLines)
    }
  })

  return lines.join('\n')
}
