import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeDashboard } from '../src/domain/dashboardAnalysis.js'
import {
  buildRunPromptText,
  buildWeeklyRunsPromptText,
  currentWeekRunningActivities,
} from '../src/domain/runPrompt.js'

const activities = [
  {
    activityId: 10,
    activityName: 'Corsa serale',
    activityType: 'running',
    startTimeLocal: '2026-12-20T18:00:00',
    distance: 7000,
    km: 7,
    duration: 2800,
    averageSpeed: 2.5,
    averageHR: 146,
    maxHR: 162,
    elevationGain: 25,
    calories: 480,
    heartRateZones: [
      { zone: 2, seconds: 2000 },
      { zone: 3, seconds: 800 },
    ],
  },
  {
    activityId: 9,
    activityName: 'Corsa precedente',
    activityType: 'running',
    startTimeLocal: '2026-12-15T18:00:00',
    distance: 7100,
    km: 7.1,
    duration: 2900,
    averageSpeed: 2.45,
    averageHR: 148,
    maxHR: 165,
    elevationGain: 20,
    calories: 470,
  },
]

const laps = [
  {
    lapIndex: 1,
    distance: 1000,
    duration: 400,
    averageSpeed: 2.5,
    pace: '6:40',
    paceDecimal: 6.67,
    averageHR: 142,
    averageCadence: 166,
    intensityType: 'ACTIVE',
  },
]

test('buildRunPromptText genera un prompt Markdown completo con metriche, zone e lap', () => {
  const analysis = analyzeDashboard(activities)
  const text = buildRunPromptText(analysis, laps)

  assert.match(text, /^Eccoti i dati dell'ultima corsa:/)
  assert.match(text, /## Dati generali/)
  assert.match(text, /Corsa serale/)
  assert.match(text, /## Zone cardiache/)
  assert.match(text, /## Split per lap/)
  assert.match(text, /6:40 \/km/)
  assert.match(text, /142 bpm/)
  assert.match(text, /166 ppm/)
  assert.match(text, /## Confronto con lo storico \(Sempre\)/)
  assert.match(text, /## Contesto e carico/)
  assert.doesNotMatch(text, /## Cosa vorrei sapere/)
  assert.doesNotMatch(text, /Agisci come/)
})

test('buildWeeklyRunsPromptText include solo le corse da lunedì al giorno attuale', () => {
  // Giovedì 24 dicembre 2026: la settimana va da lunedì 21 a giovedì 24 dicembre.
  const thursday = new Date('2026-12-24T15:00:00')
  const weeklyActivities = [
    ...activities,
    {
      activityId: 21,
      activityName: 'Lunedì lento',
      activityType: 'running',
      startTimeLocal: '2026-12-21T07:30:00',
      distance: 5000,
      km: 5,
      duration: 2100,
      averageSpeed: 5000 / 2100,
      averageHR: 140,
      maxHR: 152,
      elevationGain: 15,
      calories: 320,
      heartRateZones: [{ zone: 2, seconds: 2100 }],
    },
    {
      activityId: 22,
      activityName: 'Giovedì medio',
      activityType: 'running',
      startTimeLocal: '2026-12-24T08:00:00',
      distance: 8000,
      km: 8,
      duration: 3000,
      averageSpeed: 8000 / 3000,
      averageHR: 155,
      maxHR: 168,
      elevationGain: 30,
      calories: 560,
      heartRateZones: [{ zone: 3, seconds: 3000 }],
    },
    {
      activityId: 23,
      activityName: 'Venerdì futuro',
      activityType: 'running',
      startTimeLocal: '2026-12-25T08:00:00',
      distance: 10000,
      km: 10,
      duration: 3600,
    },
    {
      activityId: 24,
      activityName: 'Bici martedì',
      activityType: 'cycling',
      startTimeLocal: '2026-12-22T10:00:00',
      distance: 30000,
      km: 30,
      duration: 4000,
    },
  ]

  const filtered = currentWeekRunningActivities(weeklyActivities, thursday)
  assert.deepEqual(filtered.activities.map((item) => item.activityId), [21, 22])

  const text = buildWeeklyRunsPromptText(weeklyActivities, { 21: laps }, thursday)
  assert.match(text, /^Eccoti i dati delle corse della settimana corrente/)
  assert.match(text, /Corse effettuate: 2/)
  assert.match(text, /Distanza totale: 13,00 km/)
  assert.match(text, /Lunedì lento/)
  assert.match(text, /Giovedì medio/)
  assert.match(text, /6:40 \/km/)
  assert.doesNotMatch(text, /Corsa serale/)
  assert.doesNotMatch(text, /Venerdì futuro/)
  assert.doesNotMatch(text, /Bici martedì/)
})
