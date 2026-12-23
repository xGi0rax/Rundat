import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeWrapped, availableWrappedYears } from '../src/domain/wrappedAnalysis.js'

const sampleActivities = [
  {
    activityId: 1,
    activityName: 'Padova Corsa',
    activityType: 'running',
    startTimeLocal: '2026-01-05T07:30:00',
    distance: 10000,
    km: 10,
    duration: 3000,
    averageSpeed: 3.333,
    averageHR: 145,
    maxHR: 165,
    elevationGain: 50,
    calories: 650,
    heartRateZones: [
      { zone: 2, seconds: 2400 },
      { zone: 4, seconds: 600 },
    ],
  },
  {
    activityId: 2,
    activityName: 'Padova Corsa',
    activityType: 'running',
    startTimeLocal: '2026-01-12T08:00:00',
    distance: 15000,
    km: 15,
    duration: 4800,
    averageSpeed: 3.125,
    averageHR: 148,
    maxHR: 170,
    elevationGain: 120,
    calories: 980,
    heartRateZones: [
      { zone: 2, seconds: 3600 },
      { zone: 3, seconds: 1200 },
    ],
  },
  {
    activityId: 3,
    activityName: 'Palestra',
    activityType: 'generic',
    startTimeLocal: '2026-02-02T19:00:00',
    distance: 0,
    km: 0,
    duration: 3600,
    calories: 400,
  },
  {
    activityId: 4,
    activityName: 'Venezia Ciclismo',
    activityType: 'cycling',
    startTimeLocal: '2025-06-10T09:00:00',
    distance: 40000,
    km: 40,
    duration: 5400,
    averageHR: 138,
    maxHR: 160,
    elevationGain: 200,
    calories: 1100,
  },
]

test('availableWrappedYears restituisce gli anni ordinati dal più recente', () => {
  assert.deepEqual(availableWrappedYears(sampleActivities), [2026, 2025])
})

test('analyzeWrapped calcola totali, streak, record per disciplina, zone e lifetime', () => {
  const result = analyzeWrapped(sampleActivities, 2026)

  assert.equal(result.year, 2026)
  assert.equal(result.summary.activityCount, 3)
  assert.equal(result.summary.activeDays, 3)
  assert.equal(result.summary.totalDistanceKm, 25)
  assert.equal(result.summary.totalElevationGain, 170)
  assert.equal(result.summary.longestWeekStreak, 2)
  assert.equal(result.comparison.hasPreviousYear, true)
  assert.equal(result.topSports[0].key, 'running')
  assert.equal(result.records.longestRun.activityId, 2)
  assert.equal(result.records.fastestRun.activityId, 1)
  assert.equal(result.recordsByDiscipline.running.longestRun.activityId, 2)
  assert.equal(result.recordsByDiscipline.generic.longestDuration.activityId, 3)
  assert.equal(result.recordsByDiscipline.cycling.longestRide, null)
  assert.equal(result.mostActiveMonth.label, 'Gen')
  assert.equal(result.favoriteTimeOfDay.key, 'morning')
  assert.equal(result.zones.dominantZone.zone, 2)
  assert.equal(result.lifetime.activityCount, 4)
  assert.equal(result.lifetime.firstYear, 2025)
  assert.ok(result.yearRecords.some((record) => record.key === 'activityCount'))
})
