import { motion } from 'framer-motion'
import { AnimatedGrid } from '../../components/common/AnimatedGrid'
import { Emblem } from '../../components/common/Emblem'
import { Button } from '../../components/ui/Button'
import { Navbar } from '../../components/layout/Navbar'
import { Footer } from '../../components/layout/Footer'
import { achievements } from '../../features/achievements/achievements'
import { site } from '../../config/site'
import { achievementIcons } from '../../features/achievements/achievementIcons'
import { communities } from '../../features/communities/communities'
import { activities } from '../../features/achievements/activities'
import IntroFog from '../../components/animation/IntroFog'
import MouseParticles from '../../components/animation/MouseParticles'

const reveal = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay: 0.15 * i, ease: 'easeOut' as const },
})

function ChainDecoration() {
  const linkPositions = [12, 31, 50, 69, 88]

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 mx-auto hidden max-w-[1550px] 2xl:block">
      {(['left', 'right'] as const).map((side) => (
        <div
          key={side}
          className={`absolute inset-y-8 w-8 ${side === 'left' ? 'left-4' : 'right-4'}`}
        >
          <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-transparent via-[#b83246]/25 to-transparent" />
          {linkPositions.map((position) => (
            <span
              key={position}
              className="absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#b83246]/40 bg-transparent"
              style={{ top: `${position}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="relative isolate min-h-screen bg-ink">
      <div className="ambient-backdrop home-ambient-backdrop" aria-hidden="true">
        <AnimatedGrid />
      </div>
      <section className="hero-bg relative flex min-h-screen items-center justify-center overflow-hidden px-5">
        <AnimatedGrid />
        <MouseParticles />
        <IntroFog />
        <Navbar />
        <div className="relative z-10 flex flex-col items-center text-center">
          <motion.div {...reveal(0)}><Emblem className="h-20 w-20" /></motion.div>
          <motion.h1 {...reveal(1)} className="mt-6 font-display text-6xl font-extrabold leading-none tracking-tight sm:text-8xl">
            {site.communityName} Ailesine Hoşgeldin
          </motion.h1>
          <motion.p
  {...reveal(2)}
  className="mx-auto mt-4 w-full max-w-4xl text-center text-lg text-bone/80 sm:text-xl"
>
  {site.slogan}
</motion.p>
          <motion.div {...reveal(3)} className="mt-10 flex flex-wrap justify-center gap-4">
            <Button to="/stats">İstatistikler</Button>
            <Button variant="outline" href={site.discordUrl}>DISCORD</Button>
          </motion.div>
          <motion.p {...reveal(4)} className="mt-4 text-sm text-bone/70 sm:text-base">
            Başvurular Discord üzerinden yapılmaktadır.
          </motion.p>
        </div>
      </section>

      <div className="relative isolate">
        <ChainDecoration />
      <section className="relative z-10 mx-auto max-w-6xl px-5 py-24">
        <h2 className="font-display text-4xl font-bold">Hakkımızda</h2>
        <p className="mt-5 leading-relaxed text-mute">
        Anka klanı, War Thunder çatısı altında bir araya gelen, rekabeti, takım ruhunu ve topluluk kültürünü ön planda tutan çok oyunlu bir topluluktur.
        Amacımız yalnızca birlikte oyun oynamak değil; koordineli hareket ederek başarılar elde etmek, sıralamalarda üst sıralara tırmanmak ve Anka filosu adını uluslararası arenada temsil etmektir.
        Topluluğumuzun işleyişi, Discord sunucumuz üzerinden titizlikle yürütülür. Organizasyonlar, filo savaşları, duyurular ve ekip içi iletişim belirli bir düzen içerisinde sağlanır. Her üyemizin katkısını önemsiyor, başarının bireysel performanstan çok takım çalışmasıyla geldiğine inanıyoruz.
        Bizim için Anka klanı yalnızca bir oyun etiketi değil; ortak hedefleri olan, birlikte gelişen ve başarılarını birlikte kutlayan bir topluluktur.
        Sen de ANKA'nın bir parçası olmak ister misin?
        Discord sunucumuza katıl, topluluğumuzu tanı ve savaş alanında yerini al. Birlikte daha güçlüyüz. Birlikte ANKA'yız!
        </p>
      </section>

  <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
    <h2 className="font-display text-4xl font-bold">Neler Yapıyoruz</h2>

    <div className="mt-8 grid gap-4 sm:grid-cols-3">
      {activities.map((activity, i) => {
        const Icon = achievementIcons[activity.icon as keyof typeof achievementIcons]

        return (
          <div
            key={i}
            className="group relative isolate min-h-[280px] overflow-hidden rounded-xl border border-white/[0.08] bg-ink"
          >
            <img
              src={activity.image}
              alt=""
              className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />

            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#100d12] via-[#100d12]/75 to-[#100d12]/20" />

            <div className="flex h-full min-h-[280px] flex-col justify-center p-6 pt-10">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-amber-400/40 bg-black/60 text-amber-300 shadow-lg shadow-black/30">
                <Icon size={22} strokeWidth={1.8} />
              </div>

              <h3 className="font-display text-2xl font-bold text-white">
                {activity.title}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-white/70">
                {activity.description}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  </section>

      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-16">
        <h2 className="font-display text-4xl font-bold">Diğer Oyun Topluluklarımız</h2>

        <div className="mt-8 grid gap-5">
          {communities.map((community) => (
            <motion.a
              key={community.name}
              href={community.discordUrl || site.discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ y: -3 }}
              className="group relative isolate flex min-h-[220px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-ink sm:min-h-[180px]"
            >
              <img
                src={community.image}
                alt=""
                className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#100d12] via-[#100d12]/85 to-[#100d12]/25" />

              <div className="flex h-full min-h-[220px] w-full flex-col justify-end p-6 sm:min-h-[180px] sm:max-w-2xl sm:justify-center sm:p-8">
                <span className="mb-3 font-display text-xs font-bold tracking-[0.28em] text-amber-300">
                  {community.shortName}
                </span>
                <h3 className="font-display text-3xl font-bold text-white sm:text-4xl">
                  {community.name}
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                  {community.description}
                </p>
              </div>
            </motion.a>
          ))}
        </div>
      </section>
      </div>

      <div className="relative isolate">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-0 z-0 overflow-hidden">
          <img
            src="/arkaplaniki.jpg"
            alt=""
            className="home-lower-background-image h-full w-full object-cover object-center"
          />
        </div>
        <div className="relative z-10 pt-16">
          {achievements.length > 0 && (
            <section className="mx-auto max-w-6xl px-5 pb-24">
              <h2 className="font-display text-4xl font-bold">Başarılarımız</h2>

              <div className="mt-8 grid gap-4">
                {achievements.map((achievement, index) => {
                  return (
                    <div
                      key={index}
                      className="group relative flex min-h-[150px] items-center overflow-hidden rounded-xl border border-[#a5682b]/35 bg-gradient-to-r from-[#11151b] via-[#15171f] to-[#18131b] px-6 py-7 shadow-[inset_0_0_0_1px_rgba(213,152,72,.05),inset_0_-18px_40px_rgba(94,48,24,.08)] sm:px-10"
                    >
                      <img
                        src="/basari.jpg"
                        alt=""
                        loading="lazy"
                        className="pointer-events-none absolute inset-y-0 right-0 z-0 h-full w-[42%] object-cover object-right opacity-50"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-[42%] bg-gradient-to-r from-[#11151b] via-[#11151b]/30 to-transparent"
                      />
                      <span className="absolute left-0 top-4 z-10 h-[calc(100%-32px)] w-[3px] bg-gradient-to-b from-transparent via-[#bd7b3d] to-transparent opacity-70" />
                      <span className="absolute right-0 top-4 z-10 h-[calc(100%-32px)] w-[3px] bg-gradient-to-b from-transparent via-[#bd7b3d] to-transparent opacity-70" />
                      <span className="absolute left-3 top-3 z-10 h-3 w-3 rounded-full border border-[#b47739]/70 bg-[#6b4024] shadow-[0_0_8px_rgba(189,123,61,.22)]" />
                      <span className="absolute bottom-3 left-3 z-10 h-3 w-3 rounded-full border border-[#b47739]/70 bg-[#6b4024] shadow-[0_0_8px_rgba(189,123,61,.22)]" />
                      <span className="absolute right-3 top-3 z-10 h-3 w-3 rounded-full border border-[#b47739]/70 bg-[#6b4024] shadow-[0_0_8px_rgba(189,123,61,.22)]" />
                      <span className="absolute bottom-3 right-3 z-10 h-3 w-3 rounded-full border border-[#b47739]/70 bg-[#6b4024] shadow-[0_0_8px_rgba(189,123,61,.22)]" />

                      <div className="relative z-10 mr-5 flex h-[98px] w-[98px] shrink-0 flex-col items-center justify-center rounded-full border-[4px] border-[#c99a55] bg-[#11151b] shadow-[0_0_0_4px_#4a2a20,0_0_0_7px_rgba(176,106,51,.55),0_8px_24px_rgba(0,0,0,.45),inset_0_0_18px_rgba(201,154,85,.16)] transition-transform duration-500 group-hover:scale-[1.03] sm:mr-8 sm:h-[112px] sm:w-[112px]">
                        <span className="font-display text-2xl font-bold leading-none text-[#efb35d] sm:text-3xl">
                          {achievement.rank}
                        </span>
                        <span className="mt-2 text-[10px] font-bold tracking-[0.16em] text-white/80 sm:text-xs">
                          {achievement.season}
                        </span>
                      </div>

                      <div className="relative z-10">
                        <h3 className="font-display text-2xl font-bold text-white sm:text-3xl">
                          {achievement.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-white/70">
                          {achievement.description}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="mx-auto max-w-6xl px-5 pb-24">
            <div className="relative isolate overflow-hidden rounded-2xl border border-wine-300/20 bg-gradient-to-br from-wine-900/80 via-[#21151c]/95 to-ink px-6 py-10 sm:px-10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-36 -top-40 h-[28rem] w-[28rem] rounded-full border border-wine-300/10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full border border-wine-300/[0.07]"
              />
              <div className="relative flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-wine-300">
                    ANKA FİLOSU
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
                    Bir sonraki görevde sen de bizimle ol.
                  </h2>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-mute sm:text-base">
                    Filo savaşları, etkinlikler ve ekip iletişimi Discord üzerinden yürüyor. Bize katılmak için Discord&apos;a uğra.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-3">
                  <Button href={site.discordUrl}>Discord&apos;a Katıl</Button>
                  <Button to="/stats" variant="outline">İstatistikler</Button>
                </div>
              </div>
            </div>
          </section>
          <Footer />
        </div>
      </div>

    </div>
  )
}
