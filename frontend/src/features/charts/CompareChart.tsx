import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Row } from '../squad/rows'

const axis = { stroke: '#A58E91', fontSize: 12 }
const tooltip = { background: '#2B0A10', border: '1px solid #5A0F1C', color: '#F2E8E6' }

/** Compare official War Thunder battle counts and K/D for the selected mode. */
export default function CompareChart({ rows }: { rows: Row[] }) {
  const data = rows.map((r) => ({
    name: r.name,
    battles: r.stats?.metrics.battles ?? null,
    kd: r.stats?.metrics.kd ?? null,
  }))
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 0, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#3E0D17" vertical={false} />
          <XAxis dataKey="name" {...axis} />
          <YAxis yAxisId="battles" {...axis} />
          <YAxis yAxisId="kd" orientation="right" {...axis} />
          <Tooltip
            contentStyle={tooltip}
            cursor={{ fill: '#3E0D17' }}
            formatter={(v, name) =>
              typeof v === 'number' ? (name === 'K/D' ? v.toFixed(2) : Math.round(v).toLocaleString('en-US')) : v
            }
          />
          <Legend />
          <Bar yAxisId="battles" dataKey="battles" name="Battles" fill="#D3283F" />
          <Bar yAxisId="kd" dataKey="kd" name="K/D" fill="#A58E91" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
