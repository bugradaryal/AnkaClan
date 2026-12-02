import { lazy, Suspense, useEffect, useState } from 'react'
import { MODES } from '../../data/modes'
import type { Player, ProfileMetric } from '../../data/types'
import { formatDate, formatNumber, formatRate, formatTwoDecimals, formatWhole } from '../../utils/format'
import { numericMetric, numericValue, winRate } from './rows'

const ModeChart = lazy(() => import('../charts/ModeChart'))

const pill = (active: boolean, disabled = false) =>
  `rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 ${
    active
      ? 'bg-wine-500/15 text-wine-300 ring-1 ring-wine-400/30'
      : disabled
        ? 'cursor-not-allowed bg-white/[0.02] text-mute/40'
        : 'bg-white/[0.035] text-mute hover:bg-white/[0.07] hover:text-bone'
  }`

interface Props {
  player: Player
  initialMode: string
  onClose: () => void
}

export function PlayerPanel({ player, initialMode, onClose }: Props) {
  const profile = player.warThunderProfile
  const firstWithData = MODES.find((m) => profile?.modes.some((stat) => stat.key === m.key))?.key
  const [mode, setMode] = useState(
    firstWithData && profile?.modes.some((stat) => stat.key === initialMode) ? initialMode : (firstWithData ?? initialMode),
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const modeInfo = MODES.find((m) => m.key === mode)
  const stats = profile?.modes.find((stat) => stat.key === mode)
  const metrics = stats?.metrics ?? {}
  const knownLabels: Record<string, string> = {
    airTargetsDestroyed: 'Air targets destroyed',
    battles: 'Battles',
    deaths: 'Deaths',
    groundTargetsDestroyed: 'Ground targets destroyed',
    kd: 'K/D',
    victories: 'Victories',
  }
  const labelFor = (key: string) =>
    knownLabels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
  const displayMetric = (key: string, value: ProfileMetric) =>
    key === 'kd'
      ? formatTwoDecimals(numericValue(value))
      : typeof value === 'number'
        ? formatNumber(value)
        : String(value ?? '-')
  const extraFields = Object.entries(profile?.fields ?? {}).filter(([key]) => key !== 'level')

  return (
    <div className="fixed inset-0 z-30 flex justify-end">
      <button type="button" aria-label="Close details" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <aside
        role="dialog"
        aria-label={`${player.name} details`}
        className="relative h-full w-full max-w-xl overflow-y-auto border-l border-white/[0.08] bg-ink/95 p-6 backdrop-blur"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="break-words font-display text-4xl font-extrabold">{player.name}</h2>
            <p className="mt-1 text-sm text-mute">War Thunder profile · Level {String(profile?.fields.level ?? '-')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl border border-white/[0.1] px-3 py-1.5 text-sm hover:bg-white/[0.06]"
          >
            Kapat
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-x-6 text-sm">
          <Stat label="Level" value={numericValue(profile?.fields.level) == null ? '-' : formatWhole(numericValue(profile?.fields.level))} />
          <Stat label="Registration date" value={String(profile?.fields.registrationDate ?? '-')} />
          <Stat label="Squadron" value={String(profile?.fields.squadron ?? '-')} />
        </dl>

        <div role="tablist" aria-label="Game mode" className="mt-6 flex flex-wrap gap-2">
          {MODES.map((m) => {
            const has = Boolean(profile?.modes.some((stat) => stat.key === m.key))
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={mode === m.key}
                disabled={!has}
                title={has ? undefined : 'No data for this mode'}
                onClick={() => setMode(m.key)}
                className={pill(mode === m.key, !has)}
              >
                {m.label}
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <span className="rounded-xl bg-wine-500/15 px-4 py-2 text-sm font-medium text-wine-300 ring-1 ring-wine-400/30">
            Total
          </span>
        </div>

        <section className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.035] p-6">
          <h3 className="text-center font-display text-2xl font-bold">{modeInfo?.label ?? mode}</h3>
          {!stats ? (
            <p className="mt-4 text-center text-sm text-mute">No data for this mode.</p>
          ) : (
            <dl className="mt-5 divide-y divide-white/[0.06] text-sm">
              {Object.entries(metrics).map(([key, value]) => (
                <Line key={key} label={labelFor(key)} value={displayMetric(key, value)} />
              ))}
              {numericMetric(stats, 'battles') !== null && numericMetric(stats, 'victories') !== null && (
                <Line label="Win rate" value={formatRate(winRate(stats))} />
              )}
            </dl>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
          <h3 className="font-display text-xl font-bold">
            Battles and victories
            <span className="ml-2 text-sm font-normal text-mute">({modeInfo?.label ?? mode})</span>
          </h3>
          <Suspense fallback={<p className="mt-2 text-sm text-mute">Loading chart...</p>}>
            <ModeChart stats={stats} />
          </Suspense>
        </section>

        {extraFields.length > 0 && (
          <section className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
            <h3 className="font-display text-xl font-bold">Profile</h3>
            <dl className="mt-3 divide-y divide-white/[0.06] text-sm">
              {extraFields.map(([key, value]) => (
                <Line key={key} label={labelFor(key)} value={String(value ?? '-')} />
              ))}
            </dl>
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
          <h3 className="font-display text-xl font-bold">Recent battles</h3>
          {profile?.matches.length ? (
            <div className="mt-4 space-y-3">
              {profile.matches.map((match, index) => (
                <div key={`${match.date}-${index}`} className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{match.mission ?? '-'}</span>
                    <span className="text-mute">{match.date ?? '-'}</span>
                  </div>
                  <p className="mt-1 text-mute">{[match.vehicle, match.result, match.mode].filter(Boolean).join(' · ') || '-'}</p>
                  <p className="mt-1 text-xs text-mute">
                    Kills {String(match.kills ?? '-')} · Deaths {String(match.deaths ?? '-')} · Score {String(match.score ?? '-')}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-mute">No recent battle history in this profile response.</p>
          )}
        </section>
      </aside>
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="font-medium text-bone/90">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-mute">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}
