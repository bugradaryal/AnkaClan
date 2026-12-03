import { test } from 'node:test'
import assert from 'node:assert/strict'
import { updateNavalHistory } from './naval-history.mjs'

test('stores one naval counter sample per day and retains prior dates', () => {
  const first = updateNavalHistory({}, [
    { key: 'arcade', metrics: { fleetNavalBattles: 10, fleetTargetsDestroyed: 25 } },
    { key: 'historical', metrics: { fleetNavalBattles: 4, fleetTargetsDestroyed: 9 } },
  ], '2025-01-01T04:00:00.000Z')

  const next = updateNavalHistory(first, [
    { key: 'arcade', metrics: { fleetNavalBattles: 12, fleetTargetsDestroyed: 30 } },
  ], '2025-01-02T04:00:00.000Z')

  assert.deepEqual(next.arcade, [
    { date: '2025-01-01', battles: 10, targetsDestroyed: 25 },
    { date: '2025-01-02', battles: 12, targetsDestroyed: 30 },
  ])
  assert.deepEqual(next.historical, [
    { date: '2025-01-01', battles: 4, targetsDestroyed: 9 },
  ])
})

test('replaces same-day samples and ignores invalid naval counters', () => {
  const first = updateNavalHistory({}, [
    { key: 'arcade', metrics: { fleetNavalBattles: 10, fleetTargetsDestroyed: 25 } },
  ], '2025-01-01T04:00:00.000Z')

  const updated = updateNavalHistory(first, [
    { key: 'arcade', metrics: { fleetNavalBattles: 11, fleetTargetsDestroyed: 'N/A' } },
    { key: 'simulation', metrics: { fleetNavalBattles: -1, fleetTargetsDestroyed: 7 } },
  ], '2025-01-01T18:00:00.000Z')

  assert.deepEqual(updated.arcade, [
    { date: '2025-01-01', battles: 11, targetsDestroyed: null },
  ])
  assert.equal(updated.simulation, undefined)
})

test('keeps only the latest 32 daily samples', () => {
  const history = Array.from({ length: 40 }, (_, index) => {
    const date = new Date(Date.UTC(2025, 0, index + 1)).toISOString().slice(0, 10)
    return { date, battles: index, targetsDestroyed: index * 2 }
  })

  const updated = updateNavalHistory({ arcade: history }, [], '2025-02-10T04:00:00.000Z')

  assert.equal(updated.arcade.length, 32)
  assert.equal(updated.arcade[0].battles, 8)
  assert.equal(updated.arcade.at(-1).battles, 39)
})

test('seeds the first history from the previous profile snapshot', () => {
  const updated = updateNavalHistory(
    undefined,
    [{ key: 'historical', metrics: { fleetNavalBattles: 15, fleetTargetsDestroyed: 33 } }],
    '2025-01-02T04:00:00.000Z',
    [{ key: 'historical', metrics: { fleetNavalBattles: 12, fleetTargetsDestroyed: 27 } }],
    '2025-01-01T04:00:00.000Z',
  )

  assert.deepEqual(updated.historical, [
    { date: '2025-01-01', battles: 12, targetsDestroyed: 27 },
    { date: '2025-01-02', battles: 15, targetsDestroyed: 33 },
  ])
})
