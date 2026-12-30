import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLapRows, lapPhaseLabel, summarizeLaps } from '../src/domain/activitySplits.js'

const sampleLaps = [
  {
    lapIndex: 1,
    distance: 1000,
    duration: 400,
    averageSpeed: 2.5,
    pace: '6:40',
    paceDecimal: 6.67,
    averageHR: 145,
    averageCadence: 162.6,
    elevationGain: 3,
    elevationLoss: 1,
    intensityType: 'ACTIVE',
  },
  {
    lapIndex: 2,
    distance: 1000,
    duration: 380,
    averageSpeed: 2.6316,
    pace: '6:20',
    paceDecimal: 6.33,
    averageHR: 155,
    averageCadence: 168.0,
    elevationGain: 1,
    elevationLoss: 3,
    intensityType: 'INTERVAL',
  },
  {
    lapIndex: 3,
    distance: 20,
    duration: 10,
    averageSpeed: 2.0,
    pace: '8:20',
    paceDecimal: 8.33,
    averageHR: 150,
    averageCadence: 158.0,
    intensityType: 'ACTIVE',
  },
]

test('buildLapRows normalizza i valori e scala la barra di velocità', () => {
  const rows = buildLapRows(sampleLaps)

  assert.equal(rows.length, 3)
  assert.equal(rows[0].label, 'Lap 1')
  assert.equal(rows[0].phaseLabel, null)
  assert.equal(rows[1].phaseLabel, 'Ripetuta')
  assert.equal(rows[1].speedBarRatio, 1)
  assert.ok(rows[0].speedBarRatio > rows[2].speedBarRatio)
  assert.equal(rows[0].elevationDiff, 2)
  assert.equal(rows[1].elevationDiff, -2)
  assert.equal(lapPhaseLabel('RECOVERY'), 'Recupero')
})

test('summarizeLaps calcola medie ponderate e identifica il miglior lap significativo', () => {
  const rows = buildLapRows(sampleLaps)
  const summary = summarizeLaps(rows)

  assert.equal(summary.lapCount, 3)
  assert.equal(summary.totalDistance, 2020)
  assert.equal(summary.totalDuration, 790)
  assert.equal(summary.fastestLap.lapIndex, 2)
  assert.equal(summary.hasPace, true)
  assert.equal(summary.hasHeartRate, true)
  assert.equal(summary.hasCadence, true)
  assert.ok(Math.abs(summary.averageHR - 149.87) < 0.05)
  assert.ok(Math.abs(summary.averageCadence - 165.14) < 0.05)
})
