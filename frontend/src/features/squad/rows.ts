import type { Player, ProfileMetric, WarThunderModeStats, WarThunderProfile } from '../../data/types'

export interface Row {
  id: string
  name: string
  role: number | string | null
  joinedAt: string | null
  profile: WarThunderProfile | null
  stats: WarThunderModeStats | null
}

export function toRows(players: Player[], mode: string): Row[] {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    joinedAt: p.joinedAt,
    profile: p.warThunderProfile ?? null,
    stats: p.warThunderProfile?.modes.find((stat) => stat.key === mode) ?? null,
  }))
}

export const MIN_GAMES_FOR_TOP = 100

export function numericValue(value: ProfileMetric | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function numericMetric(stats: WarThunderModeStats | null, key: string): number | null {
  return numericValue(stats?.metrics[key])
}

export function winRate(stats: WarThunderModeStats | null): number | null {
  const battles = numericMetric(stats, 'battles')
  const victories = numericMetric(stats, 'victories')
  return battles && victories !== null ? victories / battles : null
}
