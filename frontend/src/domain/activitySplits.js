import { formatPaceDecimal } from '../utils/formatters.js'

const PHASE_LABELS = {
  WARMUP: 'Riscaldamento',
  RECOVERY: 'Recupero',
  REST: 'Pausa',
  COOLDOWN: 'Defaticamento',
  INTERVAL: 'Ripetuta',
}

// Restituisce il numero finito se positivo, altrimenti null.
function positiveNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

// Converte i metri/secondo in secondi per chilometro.
function paceSecondsFromSpeed(speedMs) {
  const speed = positiveNumber(speedMs)
  return speed != null ? 1000 / speed : null
}

// Converte i metri/secondo in chilometri/ora.
function speedKmhFromSpeed(speedMs) {
  const speed = positiveNumber(speedMs)
  return speed != null ? speed * 3.6 : null
}

// Traduce l'eventuale tipo di fase Garmin quando diverso da ACTIVE.
export function lapPhaseLabel(intensityType) {
  if (!intensityType) return null
  return PHASE_LABELS[String(intensityType).trim().toUpperCase()] || null
}

// Prepara le righe lap con metriche pronte per grafico e tabella.
export function buildLapRows(laps = []) {
  if (!Array.isArray(laps) || !laps.length) return []

  const speeds = laps
    .map((lap) => positiveNumber(lap.averageSpeed))
    .filter((value) => value != null)
  const minSpeed = speeds.length ? Math.min(...speeds) : null
  const maxSpeed = speeds.length ? Math.max(...speeds) : null

  return laps.map((lap) => {
    const lapIndex = Number(lap.lapIndex)
    const distance = Math.max(0, Number(lap.distance) || 0)
    const duration = Math.max(0, Number(lap.duration) || 0)
    const speedMs = positiveNumber(lap.averageSpeed)
    const paceDecimal = positiveNumber(lap.paceDecimal)
      ?? (speedMs != null ? Number((1000 / speedMs / 60).toFixed(2)) : null)
    const paceSeconds = paceSecondsFromSpeed(speedMs)
      ?? (paceDecimal != null ? paceDecimal * 60 : null)
    const paceLabel = lap.pace
      || (paceDecimal != null ? formatPaceDecimal(paceDecimal) : null)
    const speedKmh = speedKmhFromSpeed(speedMs)

    let speedBarRatio = 0
    if (speedMs != null && maxSpeed != null && minSpeed != null) {
      speedBarRatio = maxSpeed > minSpeed
        ? 0.34 + (0.66 * ((speedMs - minSpeed) / (maxSpeed - minSpeed)))
        : 0.72
    }

    const gain = Number(lap.elevationGain)
    const loss = Number(lap.elevationLoss)
    const hasElevation = Number.isFinite(gain) || Number.isFinite(loss)
    const rawElevationDiff = hasElevation
      ? Math.round((Number.isFinite(gain) ? gain : 0) - (Number.isFinite(loss) ? loss : 0))
      : null
    const elevationDiff = rawElevationDiff === 0 ? 0 : rawElevationDiff

    return {
      lapIndex,
      label: `Lap ${lapIndex}`,
      shortLabel: String(lapIndex),
      distance,
      km: distance / 1000,
      duration,
      averageSpeed: speedMs,
      speedKmh,
      paceDecimal,
      paceSeconds,
      paceLabel,
      averageHR: positiveNumber(lap.averageHR),
      maxHR: positiveNumber(lap.maxHR),
      averageCadence: positiveNumber(lap.averageCadence),
      elevationGain: Number.isFinite(gain) ? gain : null,
      elevationLoss: Number.isFinite(loss) ? loss : null,
      elevationDiff,
      intensityType: lap.intensityType || null,
      phaseLabel: lapPhaseLabel(lap.intensityType),
      speedBarRatio,
    }
  })
}

// Calcola totali, medie ponderate e miglior lap dell'attività.
export function summarizeLaps(rows = []) {
  if (!rows.length) {
    return {
      lapCount: 0,
      totalDistance: 0,
      totalKm: 0,
      totalDuration: 0,
      averageSpeedKmh: null,
      averagePaceDecimal: null,
      averagePace: null,
      averageHR: null,
      averageCadence: null,
      fastestLap: null,
      hasPace: false,
      hasHeartRate: false,
      hasCadence: false,
    }
  }

  const totalDistance = rows.reduce((sum, row) => sum + row.distance, 0)
  const totalDuration = rows.reduce((sum, row) => sum + row.duration, 0)
  const averageSpeedMs = totalDistance > 0 && totalDuration > 0
    ? totalDistance / totalDuration
    : null
  const averagePaceDecimal = averageSpeedMs != null
    ? Number((1000 / averageSpeedMs / 60).toFixed(2))
    : null
  const averagePace = averagePaceDecimal != null ? formatPaceDecimal(averagePaceDecimal) : null
  const averageSpeedKmh = speedKmhFromSpeed(averageSpeedMs)

  const hrRows = rows.filter((row) => row.averageHR != null && row.duration > 0)
  const hrWeight = hrRows.reduce((sum, row) => sum + row.duration, 0)
  const averageHR = hrWeight > 0
    ? hrRows.reduce((sum, row) => sum + (row.averageHR * row.duration), 0) / hrWeight
    : null

  const cadenceRows = rows.filter((row) => row.averageCadence != null && row.duration > 0)
  const cadenceWeight = cadenceRows.reduce((sum, row) => sum + row.duration, 0)
  const averageCadence = cadenceWeight > 0
    ? cadenceRows.reduce((sum, row) => sum + (row.averageCadence * row.duration), 0) / cadenceWeight
    : null

  const elevationRows = rows.filter((row) => row.elevationDiff != null)
  const totalElevationDiff = elevationRows.length
    ? elevationRows.reduce((sum, row) => sum + row.elevationDiff, 0)
    : null

  const substantiveLaps = rows.filter((row) => row.distance >= 100 && row.averageSpeed != null)
  const speedPool = substantiveLaps.length
    ? substantiveLaps
    : rows.filter((row) => row.averageSpeed != null)
  const fastestLap = speedPool.reduce(
    (best, row) => (!best || row.averageSpeed > best.averageSpeed ? row : best),
    null,
  )

  return {
    lapCount: rows.length,
    totalDistance,
    totalKm: totalDistance / 1000,
    totalDuration,
    averageSpeedKmh,
    averagePaceDecimal,
    averagePace,
    averageHR,
    averageCadence,
    totalElevationDiff,
    fastestLap,
    hasPace: rows.some((row) => row.paceSeconds != null),
    hasHeartRate: rows.some((row) => row.averageHR != null),
    hasCadence: rows.some((row) => row.averageCadence != null),
  }
}
