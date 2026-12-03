import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'

const STORAGE_KEY = 'anka.local.cookie-header'
const OLD_STORAGE_KEY = 'anka.local.cf-clearance'

type UpdateResponse = {
  ok: boolean
  output?: string
}

type UpdateEvent =
  | { type: 'output'; text: string }
  | { type: 'complete'; ok: boolean; exitCode: number | null; error?: string }

function getCookieHeader(input: string) {
  if (/[\r\n]/.test(input)) return null
  const raw = input.trim().replace(/^cookie:\s*/i, '')
  if (!raw) return null

  const cookies = raw.split(';').map((part) => part.trim()).filter(Boolean)
  if (cookies.length === 1 && !/^cf_clearance=/i.test(cookies[0])) {
    return `cf_clearance=${cookies[0]}`
  }
  if (
    cookies.some((cookie) => !/^[^=\s;]+=[^;]*$/.test(cookie)) ||
    !cookies.some((cookie) => /^cf_clearance=.+/i.test(cookie))
  ) {
    return null
  }
  return cookies.join('; ')
}

export default function CookiePage() {
  const [cookieInput, setCookieInput] = useState(() => sessionStorage.getItem(STORAGE_KEY) ?? '')
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')
  const [output, setOutput] = useState('')

  useEffect(() => {
    localStorage.removeItem(OLD_STORAGE_KEY)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cookieHeader = getCookieHeader(cookieInput)
    if (!cookieHeader) {
      setMessage('Geçerli cf_clearance içeren tek satırlık cookie bilgisini gir.')
      return
    }

    setRunning(true)
    setCookieInput(cookieHeader)
    setMessage('Cookie bu sekmenin oturum belleğine kaydedildi. Yerel profil güncellemesi çalışıyor.')
    setOutput('')

    try {
      sessionStorage.setItem(STORAGE_KEY, cookieHeader)
      const response = await fetch('/__local/fetch-wt-profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookieHeader }),
      })
      if (!response.ok) {
        const result = (await response.json()) as UpdateResponse
        throw new Error(result.output || 'Yerel profil güncellemesi başarısız oldu.')
      }

      if (!response.body) throw new Error('Yerel güncelleme çıktısı okunamadı.')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let pending = ''
      let completion: Extract<UpdateEvent, { type: 'complete' }> | undefined
      while (true) {
        const { value, done } = await reader.read()
        pending += decoder.decode(value, { stream: !done })
        const lines = pending.split('\n')
        pending = lines.pop() ?? ''
        for (const line of lines) {
          if (!line) continue
          const event = JSON.parse(line) as UpdateEvent
          if (event.type === 'output') {
            setOutput((current) => `${current}${event.text}`.slice(-20_000))
          } else {
            completion = event
          }
        }
        if (done) break
      }
      if (pending) {
        const event = JSON.parse(pending) as UpdateEvent
        if (event.type === 'output') setOutput((current) => `${current}${event.text}`.slice(-20_000))
        else completion = event
      }
      if (!completion?.ok) {
        throw new Error(completion?.error || `Yerel güncelleme başarısız oldu (çıkış kodu: ${completion?.exitCode ?? 'bilinmiyor'}).`)
      }
      localStorage.removeItem('anka:squad:v5')
      setMessage('Yerel profil güncellemesi tamamlandı. İstatistikleri yenilemek için sayfayı yenile. GitHub üzerinde değişiklik yapılmadı.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Yerel profil güncellemesi başarısız oldu.')
    } finally {
      setRunning(false)
    }
  }

  function clearToken() {
    sessionStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(OLD_STORAGE_KEY)
    setCookieInput('')
    setOutput('')
    setMessage('Bu sekmedeki cookie kaydı silindi.')
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-wine-900 via-ink via-[40%] to-ink">
      <Navbar />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-28">
        <p className="text-sm font-bold tracking-[0.2em] text-amber-300">YEREL GELİŞTİRME</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Cookie testi</h1>
        <p className="mt-4 text-sm leading-6 text-mute">
          Tarayıcıdan aldığın tek satırlık cookie bilgisini gir. Değer sadece localhost üzerinden kullanılır,
          GitHub’a gönderilmez ve bu sekme kapandığında tarayıcı belleğinden silinir.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <label htmlFor="cookie-header" className="block text-sm font-medium text-bone">
            Cookie satırı veya cf_clearance değeri
          </label>
          <input
            id="cookie-header"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={cookieInput}
            onChange={(event) => setCookieInput(event.target.value)}
            className="w-full rounded-lg border border-white/15 bg-ink px-4 py-3 font-mono text-sm text-bone outline-none focus:border-wine-300"
            placeholder="Cookie: cf_clearance=...; identity_sid=...; ..."
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={running}
              className="border border-wine-400 px-5 py-3 text-sm font-bold text-bone transition-colors hover:bg-wine-700 disabled:cursor-wait disabled:opacity-50"
            >
              {running ? 'Çalışıyor...' : 'Kaydet ve yerelde test et'}
            </button>
            <button
              type="button"
              onClick={clearToken}
              disabled={running}
              className="border border-white/15 px-5 py-3 text-sm text-mute transition-colors hover:bg-white/[0.06] disabled:opacity-50"
            >
              Cookie kaydını sil
            </button>
          </div>
        </form>

        {message && (
          <p role="status" className="mt-6 whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-ink p-4 text-sm text-bone">
            {message}
          </p>
        )}
        {output && (
          <pre aria-live="polite" className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-ink p-4 text-xs text-mute">
            {output}
          </pre>
        )}

        <p className="mt-6 text-xs leading-5 text-mute/80">
          Güncelleme başarılı olursa yerel <code>public/data/player-profiles.json</code> dosyası değişebilir. Bu sayfa
          yalnızca geliştirme sunucusunda bulunur. Oturum cookie’lerini sohbette, kaynak kodunda veya GitHub’a ekleme.
        </p>
        <p className="mt-10 text-sm text-mute">
          <Link to="/" className="hover:text-bone">Ana sayfaya dön</Link>
        </p>
      </main>
      <Footer />
    </div>
  )
}
