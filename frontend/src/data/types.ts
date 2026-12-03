export type PeriodKey = 'total' | 'monthly'

export type ProfileMetric = number | string | null

export interface WarThunderModeStats {
  key: string
  label: string
  metrics: Record<string, ProfileMetric>
}

export interface WarThunderMatch {
  mode: string | null
  result: string | null
  date: string | null
  mission: string | null
  vehicle: string | null
  kills: ProfileMetric
  deaths: ProfileMetric
  score: ProfileMetric
}

export interface WarThunderProfile {
  nick: string
  fields: Record<string, ProfileMetric>
  modes: WarThunderModeStats[]
  metrics: Record<string, ProfileMetric>
  matches: WarThunderMatch[]
  navalHistory?: Record<string, NavalHistorySample[]>
}

export interface NavalHistorySample {
  date: string
  battles: number
  targetsDestroyed: number | null
}

export interface WarThunderClanStats {
  airTargetsDestroyed: ProfileMetric
  groundTargetsDestroyed: ProfileMetric
  deaths: ProfileMetric
  flightTime: ProfileMetric
}

export interface WarThunderClanSummary {
  name: string
  description: string
  createdAt: string | null
  memberCount: number
  ratingMode: string | null
  squadronRating: number | null
  activity: number | null
  stats: WarThunderClanStats
}

/** One mode in one period. Values absent from the War Thunder source remain null. */
export interface ModeStats {
  rating: number | null
  interaction: number | null
  games: number | null
  killsPerSpawn: number | null
  avgTeamPosition: number | null
  winRate: number | null
  avgScore: number | null
  kd: number | null
}

/** Keys are the display modes: air_arcade, air_realistic, tank_realistic, ... */
export type PlayerModes = Record<string, Partial<Record<PeriodKey, ModeStats>>>

export interface Player {
  id: string
  name: string
  joinedAt: string | null
  role: string | number | null
  activity: { current: number | null; total: number | null; periods: Record<string, number> }
  personalRating: number | null
  modes: PlayerModes
  warThunderProfile?: WarThunderProfile
}

export interface SquadData {
  schemaVersion: number
  source: 'statshark' | 'warthunder'
  importedAt: string
  sourceUpdatedAt: string | null
  warThunderProfilesFetchedAt?: string
<<<<<<< HEAD
  warThunderClan?: WarThunderClanSummary
=======
>>>>>>> 863299380f78f38508dfbfe43554efa44cb12441
  squad: {
    sourceId: string | null
    name: string | null
    tag: string | null
    region: string | null
    memberCount: number | null
    memberLimit: number | null
    createdAt: string | null
    creatorId: string | null
    activityPoints: number | null
    squadronRating: number | null
  }
  players: Player[]
}

/** network = just downloaded; cache = this browser's copy, still fresh; stale-cache = old copy, the download failed. */
export type DataOrigin = 'network' | 'cache' | 'stale-cache'

export interface LoadResult {
  data: SquadData
  origin: DataOrigin
  /** When this browser last got the data from the site (not when StatShark updated it). */
  checkedAt: string
}

export interface SnapshotIndexEntry {
  id: string
  file: string
  sourceUpdatedAt: string | null
  importedAt: string
  players: number
}
