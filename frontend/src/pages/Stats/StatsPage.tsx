import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../../components/layout/Navbar'
import { Footer } from '../../components/layout/Footer'
import { AnimatedGrid } from '../../components/common/AnimatedGrid'
import { MODES, MODE_GROUPS, PERIODS } from '../../data/modes'
import type { PeriodKey } from '../../data/types'
import { useSquad } from '../../data/useSquad'
import { PlayerPanel } from '../../features/squad/PlayerPanel'
import { PlayerTable } from '../../features/squad/PlayerTable'
import { TopPlayers } from '../../features/squad/TopPlayers'
import { toRows } from '../../features/squad/rows'
import { site } from '../../config/site'
import { CACHE_TTL_HOURS } from '../../data/loadSquad'
import { formatAgo, formatDate, formatDateTime, formatNumber } from '../../utils/format'

const CompareChart = lazy(() => import('../../features/charts/CompareChart'))
const MAX_COMPARE = 4
const STALE_AFTER_HOURS = 24 // the data is refreshed by hand, so only warn when it is clearly old
const VISIBLE_MODE_GROUPS = MODE_GROUPS.map((group) => ({
  ...group,
  modes: MODES.filter((mode) => mode.key.startsWith(group.prefix)),
}))

export default function StatsPage() {
  const { data: result, isPending, isError, refetch } = useSquad()
  const [mode, setMode] = useState<string>('tank_realistic')
  const [period, setPeriod] = useState<PeriodKey>('total')
  const [selected, setSelected] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  const data = result?.data
  const rows = data ? toRows(data.players, mode, period) : []
  const openPlayer = data?.players.find((p) => p.id === openId) ?? null
  const comparePlayers = (data?.players ?? []).filter((player) => selected.includes(player.id))
  const activeModeGroup = MODE_GROUPS.find((group) => mode.startsWith(group.prefix)) ?? MODE_GROUPS[0]
  const compareModes = ['arcade', 'realistic', 'simulation'].flatMap((type) =>
    MODES.filter((item) => item.key === `${activeModeGroup.prefix}${type}`).map((item) => ({
      ...item,
      short: item.short.replace(/^(Ground|Air|Naval) /, ''),
    })),
  )

  const ageHours = data?.sourceUpdatedAt ? (Date.now() - Date.parse(data.sourceUpdatedAt)) / 3_600_000 : 0
  const stale = result?.origin === 'stale-cache' || ageHours > STALE_AFTER_HOURS
  const hasNavalModes = data?.players.some((player) =>
    MODES.some((mode) => mode.key.startsWith('naval_') && player.modes[mode.key]?.total),
  ) ?? false

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((n) => n !== id) : cur.length < MAX_COMPARE ? [...cur, id] : cur))

  return (
    <div className="relative isolate min-h-screen bg-gradient-to-b from-wine-900 via-ink via-[40%] to-ink">
      <div className="ambient-backdrop" aria-hidden="true">
        <AnimatedGrid />
      </div>
      <Navbar />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-28">
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
          {data?.squad.name ?? site.squadronName}
          <span className="text-wine-300"> Filo Üyeleri</span>
        </h1>

        {isPending && <p className="mt-10 text-mute">Filo Verisi Yükleniyor..</p>}

        {isError && (
          <div className="mt-10 border border-wine-600 p-6">
            <p className="font-semibold">Filo istatiksikleri şuanda yüklenemiyor.</p>
            <p className="mt-1 text-sm text-mute">
              Veriler yüklenemedi ve bu tarayıcıda henüz kayıtlı bir kopya bulunmuyor. Lütfen daha sonra tekrar deneyin.
            </p>
            <button type="button" onClick={() => void refetch()} className="mt-4 border border-wine-400 px-4 py-2 text-sm hover:bg-wine-700">
              Tekrar dene
            </button>
          </div>
        )}

        {data && (
          <>
            {data.warThunderClan && (
              <section className="mt-8 overflow-hidden rounded-2xl border border-wine-300/20 bg-gradient-to-br from-wine-900/70 via-[#21151c] to-ink p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-5">
                  <div className="max-w-2xl">
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-wine-300">
                      War Thunder klan profili
                    </p>
                    <ClanName name={data.warThunderClan.name || data.squad.name || ''} />
                  </div>
                  <div className="grid min-w-48 grid-cols-2 gap-3">
                    <ClanMetric label="Squadron rating" value={formatNumber(data.warThunderClan.squadronRating)} />
                    <ClanMetric label="Activity" value={formatNumber(data.warThunderClan.activity)} />
                  </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <ClanMetric label="Üye sayısı" value={formatNumber(data.warThunderClan.memberCount)} />
                  <ClanMetric label="Kuruluş tarihi" value={formatDate(data.warThunderClan.createdAt)} />
                  <ClanMetric label="Air targets destroyed" value={formatNumber(
                    typeof data.warThunderClan.stats.airTargetsDestroyed === 'number'
                      ? data.warThunderClan.stats.airTargetsDestroyed
                      : null,
                  )} />
                  <ClanMetric label="Ground targets destroyed" value={formatNumber(
                    typeof data.warThunderClan.stats.groundTargetsDestroyed === 'number'
                      ? data.warThunderClan.stats.groundTargetsDestroyed
                      : null,
                  )} />
                </div>
                <p className="mt-4 text-xs text-mute">
                  Klan istatistikleri{data.warThunderClan.ratingMode ? ` · ${data.warThunderClan.ratingMode}` : ''}
                  {' '}· Deaths: {formatProfileMetric(data.warThunderClan.stats.deaths)}
                  {' '}· Flight time: {formatProfileMetric(data.warThunderClan.stats.flightTime)}
                  {' '}· Kaynak: War Thunder
                </p>
              </section>
            )}

            <p className="mt-1 text-sm text-mute/80">
              War Thunder kadroyu{' '}
              {data.warThunderProfilesFetchedAt
                ? `${formatDateTime(data.warThunderProfilesFetchedAt)} tarihinde (${formatAgo(data.warThunderProfilesFetchedAt)} önce)`
                : 'bilinmeyen bir tarihte'}{' '}
              güncelledi.
              {' '}Bu cihazda son kontrol: {formatAgo(result!.checkedAt)} önce
              {result!.origin === 'cache'
                ? ` (kayıtlı kopya, ${CACHE_TTL_HOURS} saatte bir yenilenir)`
                : ''}.
            </p>


        {stale && (
          <p className="mt-4 border-l-2 border-wine-300 bg-wine-900/60 px-4 py-2 text-sm">
            {result?.origin === 'stale-cache'
              ? 'Veri dosyası şu anda yüklenemedi. Bu nedenle bu cihazda kayıtlı olan son kopya gösteriliyor.'
              : 'War Thunder verileri birkaç gündür güncellenmemiş. Veriler günlük olarak yenilenir.'}
          </p>
        )}

        <div role="tablist" aria-label="Oyun modu" className="mt-10 grid gap-3 md:grid-cols-3">
          {VISIBLE_MODE_GROUPS.filter((group) => group.key !== 'naval' || hasNavalModes).map((group) => (
            <div
              key={group.key}
              role="group"
              aria-label={`${group.label} modes`}
              className="h-[82px] min-w-0 rounded-2xl border border-white/[0.07] bg-white/[0.015] p-1.5"
            >
              <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-mute/70">
                {group.label}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {group.modes.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    role="tab"
                    aria-selected={mode === m.key}
                    onClick={() => setMode(m.key)}
                    title={m.label}
                    className={`min-w-0 rounded-xl px-1 py-2 text-center text-xs font-medium whitespace-nowrap transition-all duration-200 ${
                      mode === m.key
                        ? 'bg-wine-500/15 text-wine-300 ring-1 ring-wine-400/30'
                        : 'bg-white/[0.035] text-mute hover:bg-white/[0.07] hover:text-bone'
                    }`}
                  >
                    {m.short}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div role="tablist" aria-label="İstatistik dönemi" className="mt-3 flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              className={`rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200 ${
                period === p.key
                  ? 'bg-wine-500/15 text-wine-300 ring-1 ring-wine-400/30'
                  : 'bg-white/[0.035] text-mute hover:bg-white/[0.07] hover:text-bone'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-10">
          <TopPlayers rows={rows} period={period} onOpen={setOpenId} />

          {comparePlayers.length > 0 && (
            <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold">
                  Modlara Göre Karşılaştırma
                  <span className="ml-2 text-base font-normal text-mute">
                    ({activeModeGroup.label}, {PERIODS.find((p) => p.key === period)?.label})
                  </span>
                </h2>

                <button
                  type="button"
                  onClick={() => setSelected([])}
                  className="rounded-lg px-3 py-2 text-sm text-mute transition-colors hover:bg-white/[0.06] hover:text-bone"
                >
                  Seçimi temizle
                </button>
              </div>

              <Suspense fallback={<p className="text-sm text-mute">Grafik yükleniyor...</p>}>
                <CompareChart players={comparePlayers} modes={compareModes} period={period} />
              </Suspense>
            </section>
          )}

          <PlayerTable rows={rows} selected={selected} maxSelected={MAX_COMPARE} onToggle={toggle} onOpen={setOpenId} />

        </div>
        </>
        )}

        <p className="mt-16 text-sm text-mute"><Link to="/" className="hover:text-bone">Ana sayfaya dön</Link></p>
        </main>


      {openPlayer && (
        <PlayerPanel key={openPlayer.id} player={openPlayer} initialMode={mode} initialPeriod={period} onClose={() => setOpenId(null)} />
      )}
      <Footer />
    </div>
  )
}

function ClanMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <p className="text-xs text-mute">{label}</p>
      <p className="mt-2 font-display text-xl font-bold text-wine-200">{value}</p>
    </div>
  )
}

function ClanName({ name }: { name: string }) {
  const parts = name.split(/([┺┻])/u)

  return (
    <h2 aria-label={name} className="mt-2 font-sans text-3xl font-bold tracking-tight">
      {parts.map((part, index) =>
        part === '┺' || part === '┻' ? (
          <ClanTagGlyph key={index} side={part === '┺' ? 'left' : 'right'} />
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </h2>
  )
}

function ClanTagGlyph({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 24"
      className="inline-block h-[0.78em] w-[0.95em] align-[-0.08em]"
      focusable="false"
    >
      <path
        fill="currentColor"
        d={side === 'left' ? 'M1 1h8v7h22L22 23H1z' : 'M31 1h-8v7H1l9 15h21z'}
      />
    </svg>
  )
}

function formatProfileMetric(value: string | number | null): string {
  return typeof value === 'number' ? formatNumber(value) : value ?? '-'
}
