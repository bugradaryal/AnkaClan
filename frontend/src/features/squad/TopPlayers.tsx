
import { formatNumber, formatRate, formatTwoDecimals } from '../../utils/format'
import { MIN_GAMES_FOR_TOP, numericMetric, type Row, winRate } from './rows'

export function TopPlayers({
  rows,
  onOpen,
}: {
  rows: Row[]
  onOpen: (id: string) => void
}) {
  const top = rows
    .filter((r) => numericMetric(r.stats, 'kd') != null && (numericMetric(r.stats, 'battles') ?? 0) >= MIN_GAMES_FOR_TOP)
    .sort((a, b) => (numericMetric(b.stats, 'kd') ?? 0) - (numericMetric(a.stats, 'kd') ?? 0))
    .slice(0, 5)

  if (top.length === 0) return null

  const [first, ...rest] = top
  const leaderStats = first.stats!

  return (
    <section aria-label="En iyi oyuncular">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-wine-300">
            Performans sıralaması
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            En iyi oyuncular
          </h2>
        </div>
        <span className="text-xs text-mute">Top 5 · K/D</span>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <button
          type="button"
          onClick={() => onOpen(first.id)}
          className="group relative flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl border border-wine-400/25 bg-gradient-to-br from-wine-900/80 via-[#21151c] to-ink p-5 text-left transition-all duration-300 hover:border-wine-300/50 hover:shadow-[0_0_30px_rgba(184,50,70,0.12)] sm:p-6"
        >
          <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-wine-500/10 blur-3xl transition-opacity group-hover:bg-wine-500/20" />

          <div className="relative flex items-center justify-between">
            <span className="rounded-full border border-wine-300/25 bg-wine-300/10 px-3 py-1 text-xs font-semibold tracking-wide text-wine-200">
              #01 · LİDER
            </span>
            <span className="text-xs text-mute">TOP K/D</span>
          </div>

          <div className="relative mt-5">
            <p className="text-xs text-mute">En yüksek K/D</p>
            <h3 className="mt-2 break-words font-display text-2xl font-extrabold tracking-tight sm:text-5xl">
              {first.name}
            </h3>
          </div>

          <div className="relative mt-5 border-t border-white/[0.08] pt-4">
            <div className="flex items-end justify-between p-1">
              <div>
                <p className="font-display text-3xl font-bold tracking-tight text-wine-300">
                  {formatTwoDecimals(numericMetric(leaderStats, 'kd'))}
                </p>
                <p className="mt-1 text-xs text-mute">K/D oranı</p>
              </div>

              <div className="text-right">
                <p className="text-lg font-semibold">
                  {formatNumber(numericMetric(leaderStats, 'battles'))}
                </p>
                <p className="mt-1 text-xs text-mute">Savaş</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                <p className="text-xs text-mute">Zafer</p>
                <p className="mt-1 font-display text-xl font-bold text-bone">
                  {formatNumber(numericMetric(leaderStats, 'victories'))}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                <p className="text-xs text-mute">Win rate</p>
                <p className="mt-1 font-display text-xl font-bold text-bone">
                  {formatRate(winRate(leaderStats))}
                </p>
              </div>
            </div>
          </div>
        </button>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          {rest.map((r, i) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onOpen(r.id)}
              className="group flex min-w-0 items-center gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-left transition-all duration-200 hover:border-wine-400/30 hover:bg-white/[0.045] sm:p-5"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.04] font-display text-lg font-bold text-wine-300 transition-colors group-hover:border-wine-400/30 group-hover:bg-wine-500/10">
                {String(i + 2).padStart(2, '0')}
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-bone transition-colors group-hover:text-wine-200">
                  {r.name}
                </span>
                <span className="mt-1 block text-xs text-mute">
                  {formatNumber(numericMetric(r.stats, 'battles'))} savaş
                </span>
              </span>

              <span className="shrink-0 text-right">
                <span className="block font-display text-xl font-bold">
                  {formatTwoDecimals(numericMetric(r.stats, 'kd'))}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-mute">
                  K/D
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mt-3 text-xs text-mute">
        Bu oyun modunda en az {MIN_GAMES_FOR_TOP} savaş oynayan oyuncular.
      </p>
    </section>
  )
}
