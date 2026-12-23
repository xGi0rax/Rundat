import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeDashboard } from '../src/domain/dashboardAnalysis.js'
import { buildRunPromptText } from '../src/domain/runPrompt.js'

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

  assert.match(text, /## Dati generali/)
  assert.match(text, /Corsa serale/)
  assert.match(text, /## Zone cardiache/)
  assert.match(text, /## Split per lap/)
  assert.match(text, /6:40 \/km/)
  assert.match(text, /142 bpm/)
  assert.match(text, /166 ppm/)
  assert.match(text, /## Confronto con lo storico \(Sempre\)/)
  assert.match(text, /## Contesto e carico/)
  assert.match(text, /## Cosa vorrei sapere/)
})
