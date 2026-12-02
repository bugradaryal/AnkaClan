import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { WarThunderModeStats } from '../../data/types'

const axis = { stroke: '#A58E91', fontSize: 12 }
const tooltip = { background: '#2B0A10', border: '1px solid #5A0F1C', color: '#F2E8E6' }

export default function ModeChart({ stats }: { stats?: WarThunderModeStats }) {
  const battles = stats?.metrics.battles
  const victories = stats?.metrics.victories
  const data = [
    { metric: 'Battles', count: typeof battles === 'number' ? battles : null },
    { metric: 'Victories', count: typeof victories === 'number' ? victories : null },
  ].filter((d) => d.count !== null)

  if (data.length === 0) return <p className="mt-2 text-sm text-mute">No values to chart for this mode.</p>

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#3E0D17" vertical={false} />
          <XAxis dataKey="metric" {...axis} />
          <YAxis {...axis} />
          <Tooltip
            contentStyle={tooltip}
            cursor={{ fill: '#3E0D17' }}
            formatter={(v) => (typeof v === 'number' ? Math.round(v).toLocaleString('en-US') : v)}
          />
          <Legend />
          <Bar dataKey="count" name="War Thunder total" fill="#D3283F" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
