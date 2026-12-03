import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PeriodKey, Player, SquadData } from '../../data/types'
import type { loadSnapshotHistory } from '../../data/history'

type SnapshotHistory = Awaited<ReturnType<typeof loadSnapshotHistory>>

const axis = { stroke: '#A58E91', fontSize: 12 }
const tooltip = { background: '#2B0A10', border: '1px solid #5A0F1C', color: '#F2E8E6' }
const colors = ['#E3B341', '#73D477', '#E88996', '#89C99A']

export default function HistoryChart({
  snapshots,
  currentData,
  players,
  mode,
  period,
}: {
  snapshots: SnapshotHistory
  currentData: SquadData
  players: Player[]
  mode: string
  period: PeriodKey
}) {
  const currentAt = currentData.sourceUpdatedAt ?? currentData.importedAt
  const timeline = new Map(snapshots.map((snapshot) => [snapshot.at, snapshot]))
  timeline.set(currentAt, { id: 'current', at: currentAt, data: currentData })
  const datedSnapshots = Array.from(timeline.values()).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const data = datedSnapshots.map((snapshot) => {
    const point: Record<string, number | null> = { timestamp: Date.parse(snapshot.at) }
    players.forEach((player, index) => {
      const historicalPlayer =
        snapshot.data.players.find((item) => item.id === player.id) ??
        snapshot.data.players.find((item) => item.name === player.name)
      point[`rating_${index}`] =
        historicalPlayer?.modes[mode]?.[period]?.rating ?? null
    })
    return point
  })
  const values = data.flatMap((point) =>
    players.flatMap((_, index) => {
      const value = point[`rating_${index}`]
      return typeof value === 'number' ? [value] : []
    }),
  )

  if (values.length === 0) {
    return <p className="flex h-64 items-center justify-center text-sm text-mute">Seçili oyuncular için bu mod ve dönemde SR1 puanı yok.</p>
  }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const padding = Math.max((max - min) * 0.1, 10)
  const yDomain: [number, number] = [Math.max(0, min - padding), max + padding]

  return (
    <div className="w-full">
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 24, left: 16, bottom: 0 }}>
            <CartesianGrid stroke="#3E0D17" />
            <XAxis
              dataKey="timestamp"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={formatDate}
              label={{ value: 'Tarih', position: 'insideBottom', offset: -2, fill: axis.stroke, fontSize: 11 }}
              {...axis}
            />
            <YAxis
              domain={yDomain}
              tickFormatter={formatRating}
              label={{ value: 'SR1 Puanı', angle: -90, position: 'insideLeft', fill: axis.stroke, fontSize: 10 }}
              {...axis}
            />
            <Tooltip
              contentStyle={tooltip}
              labelFormatter={(value) => formatDate(Number(value))}
              formatter={(value, name) => [formatRating(Number(value)), name]}
            />
            {players.map((player, index) => (
              <Line
                key={player.id}
                type="monotone"
                dataKey={`rating_${index}`}
                name={player.name}
                stroke={colors[index % colors.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {datedSnapshots.length < 2 && (
        <p className="pt-2 text-center text-xs text-mute">
          Yükseliş çizgisi için en az iki farklı tarihli kayıt gerekir. Şu an {datedSnapshots.length} kayıt var.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 pt-3 text-xs text-mute">
        {players.map((player, index) => (
          <div key={player.id} className="flex items-center gap-2">
            <span className="w-4 border-t-2" style={{ borderColor: colors[index % colors.length] }} />
            <span className="max-w-40 truncate text-bone">{player.name}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatRating(value: number): string {
  return value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })
}
