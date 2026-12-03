import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ModeStats } from '../../data/types'
import { chartDomain } from './domain'

const axis = { stroke: '#A58E91', fontSize: 12 }
const tooltip = { background: '#2B0A10', border: '1px solid #5A0F1C', color: '#F2E8E6' }

/** One mode of one player: SR1 rating and kills per spawn, Total next to Monthly. */
export default function ModeChart({ total, monthly }: { total?: ModeStats; monthly?: ModeStats }) {
  const data = [
    { period: 'Total', stats: total },
    { period: 'Monthly', stats: monthly },
  ].map(({ period, stats }) => {
    const hasGames = typeof stats?.games === 'number' && stats.games > 0
    return {
      period,
      rating: typeof stats?.rating === 'number' && stats.rating > 0 ? stats.rating : null,
      kps:
        typeof stats?.killsPerSpawn === 'number' && (stats.killsPerSpawn > 0 || hasGames)
          ? stats.killsPerSpawn
          : null,
    }
  }).filter((d) => d.rating !== null || d.kps !== null)

  if (data.length === 0) return <p className="mt-2 text-sm text-mute">No values to chart for this mode.</p>
  const lastPeriod = data[data.length - 1]
  const chartData = [
    { period: 'start', rating: data.some((point) => point.rating !== null) ? 0 : null, kps: data.some((point) => point.kps !== null) ? 0 : null },
    ...data,
    { period: 'end', rating: lastPeriod.rating === 0 ? 0 : null, kps: lastPeriod.kps === 0 ? 0 : null },
  ]
  const ratingDomain = chartDomain(data.map((point) => point.rating))
  const kpsDomain = chartDomain(data.map((point) => point.kps))

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <LineChart data={chartData} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#3E0D17" />
          <XAxis
            dataKey="period"
            tickFormatter={(value) => value === 'start' || value === 'end' ? '0' : value}
            {...axis}
          />
          <YAxis yAxisId="rating" domain={ratingDomain} {...axis} />
          <YAxis yAxisId="kps" domain={kpsDomain} orientation="right" {...axis} />
          <Tooltip
            contentStyle={tooltip}
            labelFormatter={(value) => value === 'start' || value === 'end' ? '0' : value}
            formatter={(v, name) => (typeof v === 'number' ? (name === 'Kills/spawn' ? v.toFixed(2) : Math.round(v)) : v)}
          />
          <Legend />
          <Line yAxisId="rating" type="monotone" dataKey="rating" name="SR1 rating" stroke="#E3B341" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
          <Line yAxisId="kps" type="monotone" dataKey="kps" name="Kills/spawn" stroke="#73D477" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
