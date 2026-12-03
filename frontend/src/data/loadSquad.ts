import { SCHEMA_VERSION } from './normalizeStatShark.js'
import type { LoadResult, SquadData, WarThunderClanSummary, WarThunderProfile } from './types'

export const CACHE_TTL_HOURS = 24
const CACHE_KEY = 'anka:squad:v9'

interface CacheRecord {
  checkedAt: string
  data: SquadData
}

interface ProfileRecord extends WarThunderProfile {
  id: string
  role?: string | number | null
  joinedAt?: string | null
  activity?: number | null
  personalRating?: number | null
}

interface ProfileFile {
  schemaVersion: number
  source: string
  fetchedAt: string
  clan: WarThunderClanSummary
  players: ProfileRecord[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isMetric = (value: unknown) =>
  value === null || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))

function isNavalHistory(value: unknown): boolean {
  return (
    value === undefined ||
    (isRecord(value) &&
      Object.values(value).every(
        (samples) =>
          Array.isArray(samples) &&
          samples.every(
            (sample) =>
              isRecord(sample) &&
              typeof sample.date === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(sample.date) &&
              typeof sample.battles === 'number' &&
              Number.isFinite(sample.battles) &&
              sample.battles >= 0 &&
              (sample.targetsDestroyed === null ||
                (typeof sample.targetsDestroyed === 'number' &&
                  Number.isFinite(sample.targetsDestroyed) &&
                  sample.targetsDestroyed >= 0)),
          ),
      ))
  )
}

function isProfileRecord(value: unknown): value is ProfileRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.nick === 'string' &&
    !!value.nick.trim() &&
    isNavalHistory(value.navalHistory) &&
    isRecord(value.fields) &&
    Object.values(value.fields).every(isMetric) &&
    Array.isArray(value.modes) &&
    value.modes.every(
      (mode) =>
        isRecord(mode) &&
        typeof mode.key === 'string' &&
        typeof mode.label === 'string' &&
        isRecord(mode.metrics) &&
        Object.values(mode.metrics).every(isMetric),
    ) &&
    isRecord(value.metrics) &&
    Object.values(value.metrics).every(isMetric) &&
    Array.isArray(value.matches) &&
    value.matches.every(
      (match) =>
        isRecord(match) &&
        (match.mode === null || typeof match.mode === 'string') &&
        (match.result === null || typeof match.result === 'string') &&
        (match.date === null || typeof match.date === 'string') &&
        (match.mission === null || typeof match.mission === 'string') &&
        (match.vehicle === null || typeof match.vehicle === 'string') &&
        isMetric(match.kills) &&
        isMetric(match.deaths) &&
        isMetric(match.score),
    )
  )
}

function isClanSummary(value: unknown): value is WarThunderClanSummary {
  if (
    !isRecord(value) ||
    typeof value.name !== 'string' ||
    typeof value.description !== 'string' ||
    (value.createdAt !== null && typeof value.createdAt !== 'string') ||
    typeof value.memberCount !== 'number' ||
    (value.ratingMode !== null && typeof value.ratingMode !== 'string') ||
    (value.squadronRating !== null && typeof value.squadronRating !== 'number') ||
    (value.activity !== null && typeof value.activity !== 'number') ||
    !isRecord(value.stats)
  ) {
    return false
  }
  const stats = value.stats
  return ['airTargetsDestroyed', 'groundTargetsDestroyed', 'deaths', 'flightTime'].every((key) => isMetric(stats[key]))
}

function isProfileFile(value: unknown): value is ProfileFile {
  return (
    isRecord(value) &&
    value.schemaVersion === 2 &&
    value.source === 'warthunder' &&
    typeof value.fetchedAt === 'string' &&
    Number.isFinite(Date.parse(value.fetchedAt)) &&
    isClanSummary(value.clan) &&
    Array.isArray(value.players) &&
    value.players.every(isProfileRecord)
  )
}

async function addWarThunderProfiles(data: SquadData): Promise<SquadData> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/player-profiles.json`, { cache: 'no-cache' })
    if (!response.ok) throw new Error(`profile data: HTTP ${response.status}`)
    const raw: unknown = await response.json()
    if (!isProfileFile(raw)) throw new Error('profile data: unexpected content')
    const profileFile = raw
    const clan = profileFile.clan.createdAt?.startsWith('1970-')
      ? { ...profileFile.clan, createdAt: '2025-12-09T00:00:00.000Z' }
      : profileFile.clan
    const players = profileFile.players.map((profile) => {
      const squadPlayer = data.players.find((player) => player.name === profile.nick)
      const modes = structuredClone(squadPlayer?.modes ?? {})
      for (const periodKey of ['arcade', 'realistic']) {
        const statsharkMode = squadPlayer?.modes[`test_ship_${periodKey}`]
        if (statsharkMode) modes[`naval_${periodKey}`] = structuredClone(statsharkMode)
      }
      for (const profileMode of profile.modes) {
        const periodKey =
          profileMode.key === 'arcade' ? 'arcade' :
          profileMode.key === 'historical' ? 'realistic' :
          profileMode.key === 'simulation' ? 'simulation' : null
        if (!periodKey) continue
        const fleetBattles = profileMode.metrics.fleetNavalBattles
        if (typeof fleetBattles !== 'number' || fleetBattles <= 0) continue
        const key = `naval_${periodKey}`
        if (!modes[key]?.total) {
          modes[key] = {
            ...modes[key],
            total: {
              rating: null,
              interaction: null,
              games: fleetBattles,
              killsPerSpawn: null,
              avgTeamPosition: null,
              winRate: null,
              avgScore: null,
              kd: null,
            },
          }
        }
        const history = profile.navalHistory?.[profileMode.key] ?? []
        if (history.length > 0 && !modes[key]?.monthly) {
          const cutoff = Date.parse(profileFile.fetchedAt) - 30 * 24 * 60 * 60 * 1000
          const baseline =
            history.find((sample) => Date.parse(`${sample.date}T00:00:00.000Z`) <= cutoff) ??
            history[0]
          const monthlyGames = Math.max(0, fleetBattles - baseline.battles)
          modes[key].monthly = {
            rating: null,
            interaction: null,
            games: monthlyGames,
            killsPerSpawn: null,
            avgTeamPosition: null,
            winRate: null,
            avgScore: null,
            kd: null,
          }
        }
      }
      return {
        id: profile.id,
        name: profile.nick,
        modes,
        warThunderProfile: profile,
        role: profile.role ?? squadPlayer?.role ?? null,
        joinedAt: profile.joinedAt ?? squadPlayer?.joinedAt ?? null,
        personalRating: profile.personalRating ?? squadPlayer?.personalRating ?? null,
        activity: profile.activity === null || profile.activity === undefined
          ? squadPlayer?.activity ?? { current: null, total: null, periods: {} }
          : { current: profile.activity, total: profile.activity, periods: squadPlayer?.activity.periods ?? {} },
      }
    })
    return {
      ...data,
      source: 'warthunder',
      importedAt: profileFile.fetchedAt,
      sourceUpdatedAt: profileFile.fetchedAt,
      players,
      squad: {
        ...data.squad,
        name: 'ANKA',
        memberCount: profileFile.clan.memberCount,
        activityPoints: profileFile.clan.activity,
        squadronRating: profileFile.clan.squadronRating,
      },
      warThunderProfilesFetchedAt: profileFile.fetchedAt,
      warThunderClan: clan,
    }
  } catch (error) {
    console.warn(
      `War Thunder profile details could not be loaded; retaining the saved squad data. ${
        error instanceof Error ? error.message : 'Unknown profile data error.'
      }`,
    )
    return data
  }
}

async function fromSite(): Promise<SquadData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/squad.json`, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`data file: HTTP ${res.status}`)
  const data = (await res.json()) as SquadData
  if (data.schemaVersion !== SCHEMA_VERSION || !Array.isArray(data.players) || data.players.length === 0) {
    throw new Error('data file: unexpected content')
  }
  return addWarThunderProfiles(data)
}

function readCache(): CacheRecord | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const record = JSON.parse(raw) as CacheRecord
    const valid =
      typeof record.checkedAt === 'string' &&
      !Number.isNaN(Date.parse(record.checkedAt)) &&
      record.data?.schemaVersion === SCHEMA_VERSION &&
      record.data.players?.length > 0 &&
      Boolean(record.data.warThunderProfilesFetchedAt) &&
      record.data.players.every((player) => Boolean(player.warThunderProfile))
    return valid ? record : null
  } catch {
    return null
  }
}

function writeCache(record: CacheRecord) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(record))
  } catch {
    // The local copy is a convenience; the site data remains available.
  }
}

export function isFresh(checkedAt: string, now = Date.now()): boolean {
  const age = now - Date.parse(checkedAt)
  return age >= 0 && age < CACHE_TTL_HOURS * 3_600_000
}

export async function loadSquad(): Promise<LoadResult> {
  const cached = readCache()
  if (cached && isFresh(cached.checkedAt)) {
    return { data: cached.data, origin: 'cache', checkedAt: cached.checkedAt }
  }

  try {
    const data = await fromSite()
    const checkedAt = new Date().toISOString()
    writeCache({ checkedAt, data })
    return { data, origin: 'network', checkedAt }
  } catch {
    if (cached) return { data: cached.data, origin: 'stale-cache', checkedAt: cached.checkedAt }
    throw new Error('No squad data available.')
  }
}
