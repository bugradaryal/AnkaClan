import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PeriodKey, Player } from '../../data/types'
import { chartDomain } from './domain'

const axis = { stroke: '#A58E91', fontSize: 12 }
const tooltip = { background: '#2B0A10', border: '1px solid #5A0F1C', color: '#F2E8E6' }
const playerColors = [
  { rating: '#B9384E', kps: '#E88996' },
  { rating: '#C28B18', kps: '#E8C968' },
  { rating: '#43885D', kps: '#89C99A' },
  { rating: '#79529A', kps: '#B397CC' },
]

type ModeOption = { key: string; short: string }

export default function CompareChart({
  players,
  modes,
  period,
}: {
  players: Player[]
  modes: ModeOption[]
  period: PeriodKey
}) {
  const modeData = modes
    .map((mode) => {
      const point: Record<string, string | number | null> = { mode: mode.short }
      players.forEach((player, index) => {
        const stats = player.modes[mode.key]?.[period]
        const hasGames = typeof stats?.games === 'number' && stats.games > 0
        point[`rating_${index}`] =
          typeof stats?.rating === 'number' && stats.rating > 0 ? stats.rating : null
        point[`kps_${index}`] =
          typeof stats?.killsPerSpawn === 'number' && (stats.killsPerSpawn > 0 || hasGames)
            ? stats.killsPerSpawn
            : null
      })
      return point
    })
    .filter((point) =>
      players.some((_, index) =>
        typeof point[`rating_${index}`] === 'number' || typeof point[`kps_${index}`] === 'number',
      ),
    )
  const startPoint: Record<string, string | number | null> = { mode: 'start' }
  const endPoint: Record<string, string | number | null> = { mode: 'end' }
  const lastModeData = modeData[modeData.length - 1]
  players.forEach((_, index) => {
    for (const metric of ['rating', 'kps'] as const) {
      const key = `${metric}_${index}`
      const hasValues = modeData.some((point) => typeof point[key] === 'number')
      startPoint[key] = hasValues ? 0 : null
      endPoint[key] = lastModeData?.[key] === 0 ? 0 : null
    }
  })
  const chartData = [startPoint, ...modeData, endPoint]
  const hasValues = modeData.some((point) =>
    players.some((_, index) =>
      typeof point[`rating_${index}`] === 'number' || typeof point[`kps_${index}`] === 'number',
    ),
  )
  const ratingValues = chartData.flatMap((point) =>
    players.map((_, index) => {
      const value = point[`rating_${index}`]
      return typeof value === 'number' ? value : null
    }),
  )
  const kpsValues = chartData.flatMap((point) =>
    players.map((_, index) => {
      const value = point[`kps_${index}`]
      return typeof value === 'number' ? value : null
    }),
  )

  if (!hasValues) {
    return <p className="flex h-64 items-center justify-center text-sm text-mute">No values to chart for these players and modes.</p>
  }

  return (
    <div className="w-full">
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <LineChart data={chartData} margin={{ top: 8, right: 24, left: 16, bottom: 0 }}>
            <CartesianGrid stroke="#3E0D17" />
            <XAxis
              dataKey="mode"
              tickFormatter={(value) => value === 'start' || value === 'end' ? '0' : value}
              {...axis}
            />
            <YAxis
              yAxisId="rating"
              domain={chartDomain(ratingValues)}
              tickFormatter={formatRating}
              label={{ value: 'Rating - SR1', angle: -90, position: 'insideLeft', fill: axis.stroke, fontSize: 10 }}
              {...axis}
            />
            <YAxis
              yAxisId="kps"
              domain={chartDomain(kpsValues)}
              orientation="right"
              tickFormatter={formatKps}
              label={{ value: 'K/S', angle: 90, position: 'insideRight', fill: axis.stroke, fontSize: 10 }}
              {...axis}
            />
            <Tooltip
              contentStyle={tooltip}
              labelFormatter={(value) => value === 'start' || value === 'end' ? '0' : value}
              formatter={(value, name) =>
                typeof value === 'number'
                  ? String(name).endsWith('Kills/spawn') ? formatKps(value) : formatRating(value)
                  : value
              }
            />
            {players.flatMap((player, index) => {
              const colors = playerColors[index % playerColors.length]
              return [
                <Line
                  key={`${player.id}-rating`}
                  yAxisId="rating"
                  type="monotone"
                  dataKey={`rating_${index}`}
                  name={`${player.name} · SR1`}
                  stroke={colors.rating}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />,
                <Line
                  key={`${player.id}-kps`}
                  yAxisId="kps"
                  type="monotone"
                  dataKey={`kps_${index}`}
                  name={`${player.name} · Kills/spawn`}
                  stroke={colors.kps}
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />,
              ]
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 pt-3 text-xs text-mute">
        {players.map((player, index) => {
          const colors = playerColors[index % playerColors.length]
          return (
            <div key={player.id} className="flex items-center gap-2" title={`${player.name}: SR1 and kills per spawn`}>
              <span className="max-w-40 truncate text-bone">{player.name}</span>
              <span className="inline-flex items-center gap-1" title="SR1">
                <span className="w-4 border-t-2" style={{ borderColor: colors.rating }} />
                SR1
              </span>
              <span className="inline-flex items-center gap-1" title="Kills per spawn">
                <span className="w-4 border-t-2 border-dashed" style={{ borderColor: colors.kps }} />
                K/S
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function formatRating(value: number): string {
  return value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })
}

function formatKps(value: number): string {
  return value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
}
