import assert from 'node:assert/strict'
import test from 'node:test'

import {
  analyzeDashboard,
  buildExpectedDeviationSeries,
  comparisonStatus,
  computePaceHrTrend,
  computeParetoFrontier,
  heartRateZoneSummary,
  median,
  paceMinutes,
} from '../src/domain/dashboardAnalysis.js'
import { analyzeCombinedActivities } from '../src/domain/activityAnalysis.js'

function activity(id, day, distance, pace, averageHR, maxHR = averageHR + 15) {
  return {
    activityId: id,
    startTimeLocal: `2026-07-${String(day).padStart(2, '0')}T08:00:00`,
    distance: distance * 1000,
    km: distance,
    duration: distance * pace * 60,
    paceDecimal: pace,
    averageHR,
    maxHR,
  }
}

test('metric helpers handle fallbacks and comparison direction', () => {
  assert.equal(median([9, 1, 5, 3]), 4)
  assert.equal(paceMinutes({ distance: 5000, duration: 1500 }), 5)
  assert.equal(comparisonStatus(145, 150, true).tone, 'positive')
})

test('dashboard analysis builds personal models without mutating input order', () => {
  const activities = [
    activity(1, 10, 5, 5.5, 142),
    activity(2, 12, 6, 5.4, 144),
    activity(3, 14, 7, 5.3, 146),
    activity(4, 16, 8, 5.2, 148),
    activity(5, 18, 9, 5.1, 150),
    activity(6, 20, 10, 5.0, 152),
    activity(7, 22, 11, 4.9, 154),
    activity(8, 24, 10, 4.8, 151),
  ]
  const originalOrder = activities.map((item) => item.activityId)

  const analysis = analyzeDashboard(activities)

  assert.equal(analysis.latest.activityId, 8)
  assert.equal(analysis.historical.length, 7)
  assert.equal(analysis.heartRateModel.count, 7)
  assert.equal(analysis.paceModel.count, 7)
  assert.ok(Number.isFinite(analysis.expectedHeartRate))
  assert.deepEqual(activities.map((item) => item.activityId), originalOrder)
})

test('heart-rate zones are normalized into five percentage buckets', () => {
  const summary = heartRateZoneSummary({
    heartRateZones: [
      { zone: 1, seconds: 100 },
      { zone: 2, seconds: 300 },
    ],
  })

  assert.equal(summary.zones.length, 5)
  assert.equal(summary.zones[1].percentage, 75)
  assert.equal(summary.easyShare, 100)
})

test('combined daily heart-rate zones keep consecutive local dates separate', () => {
  const activities = [
    {
      activityId: 16,
      activityType: 'running',
      startTimeLocal: '2026-10-16T08:00:00',
      duration: 1800,
      distance: 5000,
      heartRateZones: [{ zone: 2, seconds: 600 }],
    },
    {
      activityId: 17,
      activityType: 'cycling',
      startTimeLocal: '2026-10-17T08:00:00',
      duration: 2400,
      distance: 12000,
      heartRateZones: [{ zone: 4, seconds: 900 }],
    },
  ]

  const analysis = analyzeCombinedActivities(
    activities,
    { amount: 1, unit: 'week' },
    new Date('2026-10-17T18:00:00'),
  )

  const day16 = analysis.history.find((bucket) => bucket.date === '2026-10-16')
  const day17 = analysis.history.find((bucket) => bucket.date === '2026-10-17')

  assert.equal(day16.z2, 10)
  assert.equal(day16.z4, 0)
  assert.equal(day17.z2, 0)
  assert.equal(day17.z4, 15)
})

test('computePaceHrTrend calculates slope, intercept and residual std dev', () => {
  const collinear = [
    { heartRate: 140, pace: 6.0 },
    { heartRate: 150, pace: 5.5 },
    { heartRate: 160, pace: 5.0 },
  ]
  const trend = computePaceHrTrend(collinear)
  assert.ok(trend)
  assert.ok(Math.abs(trend.slope - (-0.05)) < 1e-9)
  assert.ok(Math.abs(trend.intercept - 13.0) < 1e-9)
  assert.ok(Math.abs(trend.residualStdDev) < 1e-9)
  assert.equal(computePaceHrTrend([{ heartRate: 150, pace: 5.5 }]), null)
  assert.equal(computePaceHrTrend([
    { heartRate: 150, pace: 5.5 },
    { heartRate: 150, pace: 5.2 },
  ]), null)

  const noisy = [
    { heartRate: 140, pace: 6.2 },
    { heartRate: 150, pace: 5.3 },
    { heartRate: 160, pace: 5.1 },
    { heartRate: 170, pace: 4.9 },
  ]
  const noisyTrend = computePaceHrTrend(noisy)
  assert.ok(noisyTrend.residualStdDev > 0)
})

test('computeParetoFrontier keeps only non-dominated runs ordered by HR', () => {
  const points = [
    { id: 'a', heartRate: 140, pace: 6.0 },
    { id: 'b', heartRate: 140, pace: 6.2 }, // dominated by a
    { id: 'c', heartRate: 145, pace: 6.1 }, // dominated by a
    { id: 'd', heartRate: 150, pace: 5.4 }, // frontier
    { id: 'e', heartRate: 155, pace: 5.5 }, // dominated by d
    { id: 'f', heartRate: 165, pace: 4.9 }, // frontier
  ]
  const frontier = computeParetoFrontier(points)
  assert.deepEqual(frontier.map((p) => p.id), ['a', 'd', 'f'])
})

test('buildExpectedDeviationSeries sorts chronologically and tracks residuals and moving average', () => {
  const points = [
    { id: 'dec', date: '2026-12-01T08:00:00', heartRate: 150, pace: 5.5 },
    { id: 'jan', date: '2026-01-01T08:00:00', heartRate: 150, pace: 6.0 },
    { id: 'jun', date: '2026-06-01T08:00:00', heartRate: 155, pace: 5.6 },
    { id: 'apr', date: '2026-04-01T08:00:00', heartRate: 145, pace: 5.9 },
  ]
  const { trend, series } = buildExpectedDeviationSeries(points, 2)
  assert.ok(trend)
  assert.deepEqual(series.map((item) => item.id), ['jan', 'apr', 'jun', 'dec'])
  assert.ok(series[0].deltaSeconds > 0) // slower than expected (jan)
  assert.ok(series[3].deltaSeconds < 0) // faster than expected (dec)
  assert.ok(Number.isFinite(series[3].movingAvgDelta))
  assert.equal(buildExpectedDeviationSeries([points[0]]).series.length, 0)
})
