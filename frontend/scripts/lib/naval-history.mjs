const MODE_KEYS = new Set(['arcade', 'historical', 'simulation'])
const HISTORY_DAYS = 32

function isCounter(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validSample(sample) {
  return (
    sample &&
    typeof sample.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(sample.date) &&
    isCounter(sample.battles) &&
    (sample.targetsDestroyed === null || isCounter(sample.targetsDestroyed))
  )
}

export function updateNavalHistory(previous, modes, fetchedAt, previousModes = [], previousFetchedAt = null) {
  const date = new Date(fetchedAt).toISOString().slice(0, 10)
  const history = {}

  for (const [key, samples] of Object.entries(previous ?? {})) {
    if (!MODE_KEYS.has(key) || !Array.isArray(samples)) continue
    const valid = [...new Map(samples.filter(validSample).map((sample) => [sample.date, sample])).values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-HISTORY_DAYS)
    if (valid.length) history[key] = valid
  }

  if (previousFetchedAt && Number.isFinite(Date.parse(previousFetchedAt))) {
    const previousDate = new Date(previousFetchedAt).toISOString().slice(0, 10)
    for (const mode of Array.isArray(previousModes) ? previousModes : []) {
      if (!MODE_KEYS.has(mode?.key) || history[mode.key]?.length || !mode.metrics) continue
      const battles = mode.metrics.fleetNavalBattles
      if (!isCounter(battles)) continue
      const targetsDestroyed = mode.metrics.fleetTargetsDestroyed
      history[mode.key] = [{
        date: previousDate,
        battles,
        targetsDestroyed: isCounter(targetsDestroyed) ? targetsDestroyed : null,
      }]
    }
  }

  for (const mode of modes) {
    if (!MODE_KEYS.has(mode?.key) || !mode.metrics) continue
    const battles = mode.metrics.fleetNavalBattles
    if (!isCounter(battles)) continue
    const targetsDestroyed = mode.metrics.fleetTargetsDestroyed
    const sample = {
      date,
      battles,
      targetsDestroyed: isCounter(targetsDestroyed) ? targetsDestroyed : null,
    }
    const samples = (history[mode.key] ?? []).filter((item) => item.date !== date)
    samples.push(sample)
    samples.sort((a, b) => a.date.localeCompare(b.date))
    history[mode.key] = samples.slice(-HISTORY_DAYS)
  }

  return history
}
