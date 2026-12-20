import { beginningOfWeek, localDateKey } from '../utils/dateUtils.js'
import { activityType } from './activityAnalysis.js'
import { distanceKm, heartRate, paceMinutes } from './dashboardAnalysis.js'

const MONTH_LABELS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
const SPORT_META = [
  { key: 'running', label: 'Corsa', color: '#ef5b24', hasDistance: true },
  { key: 'cycling', label: 'Ciclismo', color: '#345f9d', hasDistance: true },
  { key: 'generic', label: 'Palestra', color: '#70549b', hasDistance: false },
  { key: 'padel', label: 'Padel', color: '#2f9d50', hasDistance: false },
  { key: 'other', label: 'Altri sport', color: '#87672d', hasDistance: true },
]
const LOCATION_SUFFIX_RE = /\s+(corsa|ciclismo|bici|bicicletta|palestra|camminata|escursione|trekking|padel|altro|running|cycling|walking|hiking|trail\s*run(?:ning)?|indoor\s*cycling|forza|allenamento|cardio|nuoto|swimming|yoga|mtb)\s*$/i
const GENERIC_NAMES = new Set([
  'corsa',
  'ciclismo',
  'bici',
  'palestra',
  'padel',
  'altro',
  'camminata',
  'escursione',
  'allenamento',
  'running',
  'cycling',
  'cardio',
  'forza',
  'nuoto',
  'morning run',
  'evening run',
  'corsa del mattino',
  'corsa pomeridiana',
  'corsa serale',
])

function validDate(activity) {
  const date = new Date(activity?.startTimeLocal)
  return Number.isNaN(date.getTime()) ? null : date
}

function mondayWeekKey(date) {
  return localDateKey(beginningOfWeek(date))
}

function percentChange(current, previous) {
  if (!Number.isFinite(previous) || previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

function daysInYear(year) {
  return ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365
}

function longestStreak(keys, stepDays) {
  if (!keys.size) return 0
  const sorted = [...keys].sort()
  let best = 1
  let current = 1
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = new Date(`${sorted[index - 1]}T12:00:00`)
    const next = new Date(`${sorted[index]}T12:00:00`)
    const diffDays = Math.round((next - prev) / 86400000)
    if (diffDays === stepDays) {
      current += 1
      if (current > best) best = current
    } else if (diffDays > stepDays) {
      current = 1
    }
  }
  return best
}

function summarizeBase(items) {
  const dayKeys = new Set()
  const weekKeys = new Set()
  let totalDuration = 0
  let totalDistanceKm = 0
  let totalElevationGain = 0
  let totalCalories = 0

  items.forEach((activity) => {
    const date = validDate(activity)
    if (!date) return
    dayKeys.add(localDateKey(date))
    weekKeys.add(mondayWeekKey(date))
    totalDuration += Math.max(0, Number(activity.duration) || 0)
    const km = distanceKm(activity)
    if (Number.isFinite(km) && km > 0) totalDistanceKm += km
    const elevation = Number(activity.elevationGain)
    if (Number.isFinite(elevation) && elevation > 0) totalElevationGain += elevation
    const calories = Number(activity.calories)
    if (Number.isFinite(calories) && calories > 0) totalCalories += calories
  })

  return {
    activityCount: items.length,
    activeDays: dayKeys.size,
    totalDuration,
    totalHours: Number((totalDuration / 3600).toFixed(1)),
    totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
    totalElevationGain: Math.round(totalElevationGain),
    totalCalories: Math.round(totalCalories),
    longestWeekStreak: longestStreak(weekKeys, 7),
    longestDayStreak: longestStreak(dayKeys, 1),
  }
}

function extractLocation(activityName) {
  if (!activityName || typeof activityName !== 'string') return null
  const trimmed = activityName.trim()
  if (!trimmed) return null
  if (GENERIC_NAMES.has(trimmed.toLowerCase())) return null
  const stripped = trimmed.replace(LOCATION_SUFFIX_RE, '').trim()
  if (!stripped || stripped === trimmed || stripped.length < 3) return null
  if (GENERIC_NAMES.has(stripped.toLowerCase())) return null
  return stripped
}

function pickPersona({ topSports, zones, favoriteTimeOfDay, base }) {
  const topSport = topSports[0]?.key
  const running = topSports.find((sport) => sport.key === 'running')
  const gym = topSports.find((sport) => sport.key === 'generic')
  const padel = topSports.find((sport) => sport.key === 'padel')

  if (base.longestWeekStreak >= 20) {
    return {
      title: 'Inarrestabile',
      subtitle: `${base.longestWeekStreak} settimane consecutive in movimento.`,
      badge: 'Costanza',
    }
  }
  if (
    running && (gym?.count > 0 || padel?.count > 0)
    && ((gym?.duration || 0) + (padel?.duration || 0)) >= running.duration * 0.45
  ) {
    return {
      title: 'Atleta ibrido',
      subtitle: 'Alterni con equilibrio resistenza, forza e sport di squadra.',
      badge: 'Multisport',
    }
  }
  if (topSport === 'cycling') {
    return {
      title: 'Passista su due ruote',
      subtitle: 'Il ciclismo ha guidato il tuo calendario di allenamenti.',
      badge: 'Ciclismo',
    }
  }
  if (zones.trackedSeconds > 0 && zones.easyShare >= 65) {
    return {
      title: 'Motore aerobico',
      subtitle: `${Math.round(zones.easyShare)}% del tuo tempo cardio è in Z1–Z2.`,
      badge: 'Base aerobica',
    }
  }
  if (zones.trackedSeconds > 0 && zones.hardShare >= 30) {
    return {
      title: 'Cacciatore di ritmi',
      subtitle: `${Math.round(zones.hardShare)}% del tempo cardio speso in Z4–Z5.`,
      badge: 'Intensità',
    }
  }
  if (favoriteTimeOfDay?.key === 'morning') {
    return {
      title: 'Costante del mattino',
      subtitle: `${favoriteTimeOfDay.count} attività iniziate nelle prime ore della giornata.`,
      badge: 'Abitudine',
    }
  }
  if (favoriteTimeOfDay?.key === 'evening') {
    return {
      title: 'Runner del tramonto',
      subtitle: `La sera è il tuo momento preferito per allenarti (${favoriteTimeOfDay.count} sessioni).`,
      badge: 'Abitudine',
    }
  }
  return {
    title: 'Esploratore sportivo',
    subtitle: 'Hai costruito il tuo anno un allenamento alla volta.',
    badge: 'Equilibrio',
  }
}

export function availableWrappedYears(activities = []) {
  const years = new Set()
  activities.forEach((activity) => {
    const date = validDate(activity)
    if (date) years.add(date.getFullYear())
  })
  return [...years].sort((first, second) => second - first)
}

export function analyzeWrapped(activities = [], selectedYear) {
  const years = availableWrappedYears(activities)
  const year = years.includes(selectedYear) ? selectedYear : (years[0] ?? new Date().getFullYear())
  const yearActivities = []
  const prevActivities = []
  const byYear = new Map()

  activities.forEach((activity) => {
    const date = validDate(activity)
    if (!date) return
    const itemYear = date.getFullYear()
    if (!byYear.has(itemYear)) byYear.set(itemYear, [])
    byYear.get(itemYear).push(activity)
    if (itemYear === year) yearActivities.push(activity)
    if (itemYear === year - 1) prevActivities.push(activity)
  })

  const base = summarizeBase(yearActivities)
  const prevBase = summarizeBase(prevActivities)
  const totalYearDays = daysInYear(year)

  const comparison = {
    hasPreviousYear: prevActivities.length > 0,
    activityCountChange: percentChange(base.activityCount, prevBase.activityCount),
    durationChange: percentChange(base.totalDuration, prevBase.totalDuration),
    distanceChange: percentChange(base.totalDistanceKm, prevBase.totalDistanceKm),
    elevationChange: percentChange(base.totalElevationGain, prevBase.totalElevationGain),
    caloriesChange: percentChange(base.totalCalories, prevBase.totalCalories),
    activeDaysChange: percentChange(base.activeDays, prevBase.activeDays),
  }

  // Top sport (ordinati per giorni attivi, poi durata)
  const topSports = SPORT_META.map((meta) => {
    const items = yearActivities.filter((activity) => activityType(activity) === meta.key)
    const prevItems = prevActivities.filter((activity) => activityType(activity) === meta.key)
    const summary = summarizeBase(items)
    const prevSummary = summarizeBase(prevItems)
    return {
      ...meta,
      count: summary.activityCount,
      activeDays: summary.activeDays,
      duration: summary.totalDuration,
      hours: summary.totalHours,
      distanceKm: summary.totalDistanceKm,
      elevationGain: summary.totalElevationGain,
      prevCount: prevSummary.activityCount,
      prevDuration: prevSummary.totalDuration,
      prevDistanceKm: prevSummary.totalDistanceKm,
      durationChange: percentChange(summary.totalDuration, prevSummary.totalDuration),
      sharePercent: base.totalDuration > 0
        ? Math.round((summary.totalDuration / base.totalDuration) * 100)
        : 0,
    }
  })
    .filter((sport) => sport.count > 0)
    .sort((first, second) => second.activeDays - first.activeDays || second.duration - first.duration)

  // Statistiche mensili
  const monthly = MONTH_LABELS.map((label, index) => ({
    index,
    label,
    activities: 0,
    duration: 0,
    hours: 0,
    distanceKm: 0,
    dayKeys: new Set(),
  }))
  // Giorni della settimana (Lun=0 .. Dom=6)
  const weekdayStats = WEEKDAY_LABELS.map((label, index) => ({
    index,
    label,
    count: 0,
    duration: 0,
  }))
  // Fasce orarie
  const timeBuckets = [
    { key: 'morning', label: 'Mattino', range: '05–11', count: 0 },
    { key: 'lunch', label: 'Pranzo', range: '12–14', count: 0 },
    { key: 'afternoon', label: 'Pomeriggio', range: '15–18', count: 0 },
    { key: 'evening', label: 'Sera / Notte', range: '19–04', count: 0 },
  ]
  // Zone cardiache e FC media ponderata
  const zoneTotals = [0, 0, 0, 0, 0]
  let trackedActivities = 0
  let hrWeightedSum = 0
  let hrWeight = 0
  const locationsMap = new Map()

  yearActivities.forEach((activity) => {
    const date = validDate(activity)
    if (!date) return
    const duration = Math.max(0, Number(activity.duration) || 0)
    const km = distanceKm(activity)

    const month = monthly[date.getMonth()]
    month.activities += 1
    month.duration += duration
    if (Number.isFinite(km) && km > 0) month.distanceKm += km
    month.dayKeys.add(localDateKey(date))

    const weekdayIndex = (date.getDay() + 6) % 7
    weekdayStats[weekdayIndex].count += 1
    weekdayStats[weekdayIndex].duration += duration

    const hour = date.getHours()
    if (hour >= 5 && hour <= 11) timeBuckets[0].count += 1
    else if (hour >= 12 && hour <= 14) timeBuckets[1].count += 1
    else if (hour >= 15 && hour <= 18) timeBuckets[2].count += 1
    else timeBuckets[3].count += 1

    const activityZones = Array.isArray(activity.heartRateZones) ? activity.heartRateZones : []
    const zoneSeconds = activityZones.reduce((sum, zone) => sum + (Number(zone.seconds) || 0), 0)
    if (zoneSeconds > 0) {
      trackedActivities += 1
      activityZones.forEach((zone) => {
        const index = Number(zone.zone) - 1
        if (index >= 0 && index < 5) zoneTotals[index] += Math.max(0, Number(zone.seconds) || 0)
      })
    }

    const avgHr = heartRate(activity)
    if (Number.isFinite(avgHr) && duration > 0) {
      hrWeightedSum += avgHr * duration
      hrWeight += duration
    }

    const location = extractLocation(activity.activityName)
    if (location) {
      locationsMap.set(location, (locationsMap.get(location) || 0) + 1)
    }
  })

  const monthlySummary = monthly.map((month) => ({
    index: month.index,
    label: month.label,
    activities: month.activities,
    duration: month.duration,
    hours: Number((month.duration / 3600).toFixed(1)),
    distanceKm: Number(month.distanceKm.toFixed(1)),
    activeDays: month.dayKeys.size,
  }))
  const mostActiveMonth = monthlySummary.reduce(
    (best, month) => (
      !best || month.duration > best.duration
      || (month.duration === best.duration && month.activities > best.activities)
        ? month
        : best
    ),
    null,
  )
  const favoriteWeekday = weekdayStats.reduce(
    (best, day) => (!best || day.count > best.count ? day : best),
    null,
  )
  const favoriteTimeOfDay = timeBuckets.reduce(
    (best, slot) => (!best || slot.count > best.count ? slot : best),
    null,
  )

  const trackedSeconds = zoneTotals.reduce((sum, value) => sum + value, 0)
  const zoneList = zoneTotals.map((seconds, index) => ({
    zone: index + 1,
    seconds,
    percentage: trackedSeconds > 0 ? Number(((seconds / trackedSeconds) * 100).toFixed(1)) : 0,
  }))
  const dominantZone = trackedSeconds > 0
    ? zoneList.reduce((best, zone) => (zone.seconds > best.seconds ? zone : best), zoneList[0])
    : null
  const easyShare = trackedSeconds > 0 ? ((zoneTotals[0] + zoneTotals[1]) / trackedSeconds) * 100 : 0
  const mediumShare = trackedSeconds > 0 ? (zoneTotals[2] / trackedSeconds) * 100 : 0
  const hardShare = trackedSeconds > 0 ? ((zoneTotals[3] + zoneTotals[4]) / trackedSeconds) * 100 : 0
  const zones = {
    list: zoneList,
    trackedSeconds,
    trackedActivities,
    dominantZone,
    easyShare: Number(easyShare.toFixed(1)),
    mediumShare: Number(mediumShare.toFixed(1)),
    hardShare: Number(hardShare.toFixed(1)),
    averageHR: hrWeight > 0 ? Math.round(hrWeightedSum / hrWeight) : null,
  }

  // Record e momenti migliori dell'anno
  const runningYear = yearActivities.filter((activity) => activityType(activity) === 'running')
  const cyclingYear = yearActivities.filter((activity) => activityType(activity) === 'cycling')
  const pickMax = (items, getter) => items.reduce((best, item) => {
    const value = Number(getter(item))
    if (!Number.isFinite(value) || value <= 0) return best
    const bestValue = best ? Number(getter(best)) : -Infinity
    return value > bestValue ? item : best
  }, null)
  const pickMin = (items, getter) => items.reduce((best, item) => {
    const value = Number(getter(item))
    if (!Number.isFinite(value) || value <= 0) return best
    const bestValue = best ? Number(getter(best)) : Infinity
    return value < bestValue ? item : best
  }, null)

  const records = {
    longestRun: pickMax(runningYear, distanceKm),
    longestRide: pickMax(cyclingYear, distanceKm),
    longestDuration: pickMax(yearActivities, (activity) => activity.duration),
    fastestRun: pickMin(
      runningYear.filter((activity) => distanceKm(activity) >= 1),
      paceMinutes,
    ),
    highestElevation: pickMax(yearActivities, (activity) => activity.elevationGain),
    mostCalories: pickMax(yearActivities, (activity) => activity.calories),
    highestMaxHR: pickMax(yearActivities, (activity) => activity.maxHR),
  }

  const topLocations = [...locationsMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((first, second) => second.count - first.count || first.name.localeCompare(second.name))
    .slice(0, 5)

  // Totali di sempre e badge "Anno record"
  const lifetimeBase = summarizeBase(activities)
  const lifetime = {
    ...lifetimeBase,
    firstYear: years.length ? years.at(-1) : year,
    totalYears: years.length,
  }

  const yearRecords = []
  if (years.length > 1) {
    const yearlySummaries = years.map((itemYear) => ({
      year: itemYear,
      ...summarizeBase(byYear.get(itemYear) || []),
    }))
    const checks = [
      { key: 'totalDistanceKm', label: 'Record km in un anno' },
      { key: 'totalDuration', label: 'Record ore attive' },
      { key: 'activityCount', label: 'Record numero attività' },
      { key: 'activeDays', label: 'Record giorni attivi' },
      { key: 'totalElevationGain', label: 'Record dislivello' },
      { key: 'longestWeekStreak', label: 'Record streak settimane' },
    ]
    checks.forEach(({ key, label }) => {
      const value = base[key]
      if (value <= 0) return
      const best = Math.max(...yearlySummaries.map((item) => item[key]))
      if (value === best) yearRecords.push({ key, label })
    })
  }

  const persona = pickPersona({ topSports, zones, favoriteTimeOfDay, base })

  return {
    year,
    availableYears: years,
    summary: {
      ...base,
      totalYearDays,
      activeDaysPercent: Math.round((base.activeDays / totalYearDays) * 100),
      marathonsEquivalent: Number((base.totalDistanceKm / 42.195).toFixed(1)),
      everestsEquivalent: Number((base.totalElevationGain / 8848).toFixed(2)),
    },
    comparison,
    topSports,
    monthly: monthlySummary,
    mostActiveMonth: mostActiveMonth?.activities > 0 ? mostActiveMonth : null,
    weekdayStats,
    favoriteWeekday: favoriteWeekday?.count > 0 ? favoriteWeekday : null,
    timeBuckets,
    favoriteTimeOfDay: favoriteTimeOfDay?.count > 0 ? favoriteTimeOfDay : null,
    zones,
    records,
    topLocations,
    persona,
    lifetime,
    yearRecords,
  }
}
