import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../../components/layout/Navbar'
import { Footer } from '../../components/layout/Footer'
import { MODES } from '../../data/modes'
import { useSquad } from '../../data/useSquad'
import { PlayerPanel } from '../../features/squad/PlayerPanel'
import { PlayerTable } from '../../features/squad/PlayerTable'
import { TopPlayers } from '../../features/squad/TopPlayers'
import { toRows } from '../../features/squad/rows'
import { site } from '../../config/site'
import { CACHE_TTL_HOURS } from '../../data/loadSquad'
import { formatAgo, formatDateTime, formatNumber } from '../../utils/format'
import { numericMetric, numericValue } from '../../features/squad/rows'

const CompareChart = lazy(() => import('../../features/charts/CompareChart'))
const MAX_COMPARE = 4

export default function StatsPage() {
  const { data: result, isPending, isError, refetch } = useSquad()
  const [mode, setMode] = useState<string>('historical')
  const [selected, setSelected] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  const data = result?.data
  const rows = data ? toRows(data.players, mode) : []
  const openPlayer = data?.players.find((p) => p.id === openId) ?? null
  const compareRows = rows.filter((r) => selected.includes(r.id) && r.stats)

  const profilesFetchedAt = data?.warThunderProfilesFetchedAt
  const stale = result?.origin === 'stale-cache'
  const averageLevel =
    data?.players.reduce((sum, player) => sum + (numericValue(player.warThunderProfile?.fields.level) ?? 0), 0) ??
    0
  const levelCount = data?.players.filter((player) => numericValue(player.warThunderProfile?.fields.level) !== null).length ?? 0
  const totalBattles =
    data?.players.reduce(
      (sum, player) =>
        sum +
        (player.warThunderProfile?.modes.reduce((modeSum, modeStats) => modeSum + (numericMetric(modeStats, 'battles') ?? 0), 0) ?? 0),
      0,
    ) ?? 0

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((n) => n !== id) : cur.length < MAX_COMPARE ? [...cur, id] : cur))

  return (
    <div className="min-h-screen bg-gradient-to-b from-wine-900 via-ink via-[40%] to-ink">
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
            <p className="mt-1 text-sm text-mute/80">
              War Thunder oyuncu profilleri{' '}
              {profilesFetchedAt
                ? `${formatDateTime(profilesFetchedAt)} tarihinde (${formatAgo(profilesFetchedAt)} önce)`
                : 'bilinmeyen bir tarihte'}{' '}
              güncellendi.
              {' '}Bu cihazda son kontrol: {formatAgo(result!.checkedAt)} önce
              {result!.origin === 'cache'
                ? ` (kayıtlı kopya, ${CACHE_TTL_HOURS} saatte bir yenilenir)`
                : ''}.
            </p>


        {stale && (
          <p className="mt-4 border-l-2 border-wine-300 bg-wine-900/60 px-4 py-2 text-sm">
            {result?.origin === 'stale-cache'
              ? 'Veri dosyası şu anda yüklenemedi. Bu nedenle bu cihazda kayıtlı olan son kopya gösteriliyor.'
              : 'War Thunder profil verileri yenilenemedi; kayıtlı kopya gösteriliyor.'}
          </p>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Üyeler', value: formatNumber(data.players.length), note: 'War Thunder filo kadrosu' },
            { label: 'Ortalama seviye', value: levelCount ? (averageLevel / levelCount).toFixed(1) : '-', note: 'Oyuncu profillerinden' },
            { label: 'Toplam savaş', value: formatNumber(totalBattles), note: 'Modlar genelinde' },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-6 transition-colors hover:bg-white/[0.055]"
            >
              <p className="text-sm text-mute">{c.label}</p>

              <p className="mt-3 font-display text-3xl font-bold tracking-tight text-wine-300">{c.value}</p>

              <p className="mt-1 text-xs text-mute/70">{c.note}</p>
            </div>
          ))}
        </div>

        <div role="tablist" aria-label="Oyun modu" className="mt-10 flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={mode === m.key}
              onClick={() => setMode(m.key)}
              className={`rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200 ${
                mode === m.key
                  ? 'bg-wine-500/15 text-wine-300 ring-1 ring-wine-400/30'
                  : 'bg-white/[0.035] text-mute hover:bg-white/[0.07] hover:text-bone'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <span className="rounded-xl bg-wine-500/15 px-5 py-2.5 text-sm font-medium text-wine-300 ring-1 ring-wine-400/30">
            Total
          </span>
        </div>

        <div className="mt-8 space-y-10">
          <TopPlayers rows={rows} onOpen={setOpenId} />

          {compareRows.length >= 2 && (
            <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold">
                  Karşılaştırma
                  <span className="ml-2 text-base font-normal text-mute">
                    ({MODES.find((m) => m.key === mode)?.label})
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
                <CompareChart rows={compareRows} />
              </Suspense>
            </section>
          )}

          <PlayerTable rows={rows} selected={selected} maxSelected={MAX_COMPARE} onToggle={toggle} onOpen={setOpenId} />

          <p className="text-xs text-mute">
            Savaş, zafer, hedef imhası, ölüm ve K/D değerleri War Thunder oyuncu profillerinden alınır. Profilde bulunmayan alanlar boş gösterilir. Oyuncu adına tıklayarak profil bilgilerini ve kaynak yanıtta sunuluyorsa son savaş kayıtlarını görüntüleyebilirsiniz.
          </p>
        </div>
        </>
        )}

        <p className="mt-16 text-sm text-mute"><Link to="/" className="hover:text-bone">Ana sayfaya dön</Link></p>
        </main>


      {openPlayer && (
        <PlayerPanel key={openPlayer.id} player={openPlayer} initialMode={mode} onClose={() => setOpenId(null)} />
      )}
      <Footer />
    </div>
  )
}
