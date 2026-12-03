import { spawn } from 'node:child_process'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseWarThunderClanPage, parseWarThunderProfile, profileReferer, profileUrl } from './lib/war-thunder-profiles.mjs'
import { updateNavalHistory } from './lib/naval-history.mjs'

const dataDir = process.env.DATA_DIR
  ? resolve(process.env.DATA_DIR)
  : fileURLToPath(new URL('../public/data', import.meta.url))
const squadPath = resolve(dataDir, 'squad.json')
const outputPath = resolve(dataDir, 'player-profiles.json')
const temporaryPath = `${outputPath}.tmp`
const clearanceInput = process.env.CF_CLEARANCE?.trim()
const cookieHeaderInput = process.env.WT_COOKIE_HEADER
let cookieHeader = ''
const userAgent =
  process.env.WT_USER_AGENT?.trim() ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const profileBaseUrl = process.env.WT_PROFILE_BASE_URL || 'https://warthunder.com/en/community/userinfo/'
const clanUrl = process.env.WT_CLAN_URL || 'https://warthunder.com/en/community/claninfo/ANKA'
const requestDelayMs = Number(process.env.WT_REQUEST_DELAY_MS ?? 1000)
const curlExecutable = process.platform === 'win32' ? 'curl.exe' : 'curl'
const isChallengeHtml = (html) =>
  /_cf_chl_opt|cf-chl-|enable javascript and cookies to continue|just a moment\.\.\.|checking your browser|attention required.*cloudflare|cloudflare ray id/i.test(
    html,
  )

class CloudflareChallengeError extends Error {}
class CurlUnavailableError extends Error {}

function normalizeCookieHeader(input) {
  if (/[\r\n]/.test(input)) {
    throw new Error('WT_COOKIE_HEADER must be a single-line Cookie header.')
  }
  const raw = input.trim().replace(/^cookie:\s*/i, '')
  if (!raw) {
    throw new Error('WT_COOKIE_HEADER must be a single-line Cookie header.')
  }
  const cookies = raw.split(';').map((part) => part.trim()).filter(Boolean)
  if (
    cookies.some((cookie) => !/^[^=\s;]+=[^;]*$/.test(cookie)) ||
    !cookies.some((cookie) => /^cf_clearance=.+/i.test(cookie))
  ) {
    throw new Error('WT_COOKIE_HEADER must contain valid cookies and a cf_clearance value.')
  }
  return cookies.join('; ')
}

function configuredCookieHeader() {
  if (cookieHeaderInput) return normalizeCookieHeader(cookieHeaderInput)
  if (!clearanceInput) return ''

  const value = clearanceInput.replace(/^cookie:\s*/i, '')
  if (value.includes(';') || /^cf_clearance=/i.test(value)) return normalizeCookieHeader(value)
  if (/[\r\n]/.test(value)) throw new Error('CF_CLEARANCE must contain only the cookie value.')
  return `cf_clearance=${value}`
}

function validateConfig() {
  cookieHeader = configuredCookieHeader()
  if (!cookieHeader) throw new Error('CF_CLEARANCE or WT_COOKIE_HEADER is not set; no profile data was changed.')
  if (!userAgent) throw new Error('WT_USER_AGENT must not be empty.')
  if (!Number.isFinite(requestDelayMs) || requestDelayMs < 500) {
    throw new Error('WT_REQUEST_DELAY_MS must be at least 500 milliseconds.')
  }
}

async function hasSameProfileData(nextData) {
  try {
    const current = JSON.parse(await readFile(outputPath, 'utf8'))
    return (
      current.schemaVersion === nextData.schemaVersion &&
      current.source === nextData.source &&
      JSON.stringify(current.clan) === JSON.stringify(nextData.clan) &&
      JSON.stringify(current.players) === JSON.stringify(nextData.players)
    )
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return false
    throw error
  }
}

function curlConfigValue(value) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n')}"`
}

function curlEnvironment() {
  const environment = { ...process.env }
  delete environment.CF_CLEARANCE
  delete environment.WT_COOKIE_HEADER
  return environment
}

function curlRequest(url, referer) {
  const config = [
    `url = ${curlConfigValue(url)}`,
    `cookie = ${curlConfigValue(cookieHeader)}`,
    `user-agent = ${curlConfigValue(userAgent)}`,
    `header = ${curlConfigValue('Accept: */*')}`,
    `header = ${curlConfigValue('Accept-Language: tr-TR,tr;q=0.6')}`,
    `referer = ${curlConfigValue(referer)}`,
    '',
  ].join('\n')
  const environment = curlEnvironment()

  return new Promise((resolveRequest, rejectRequest) => {
    const child = spawn(
      curlExecutable,
      [
        '--silent',
        '--show-error',
        '--max-time',
        '30',
        '--write-out',
        '\n__ANKA_CURL_META__\n%{http_code}\n%{content_type}\n%{url_effective}\n%{redirect_url}',
        '--config',
        '-',
      ],
      { env: environment, stdio: ['pipe', 'pipe', 'pipe'] },
    )
    const stdout = []
    const stderr = []
    let settled = false
    const rejectOnce = (error) => {
      if (settled) return
      settled = true
      rejectRequest(error)
    }

    child.stdout.on('data', (chunk) => stdout.push(chunk))
    child.stderr.on('data', (chunk) => stderr.push(chunk))
    child.stdin.on('error', rejectOnce)
    child.once('error', (error) => {
      rejectOnce(new CurlUnavailableError(`Could not start curl: ${error.message}`))
    })
    child.once('close', (code) => {
      if (settled) return
      const errorOutput = Buffer.concat(stderr).toString('utf8').trim()
      if (code !== 0) {
        rejectOnce(new Error(`curl request failed${errorOutput ? `: ${errorOutput}` : ` with exit code ${code}`}.`))
        return
      }

      const output = Buffer.concat(stdout).toString('utf8')
      const marker = '\n__ANKA_CURL_META__\n'
      const markerIndex = output.lastIndexOf(marker)
      if (markerIndex < 0) {
        rejectOnce(new Error('curl response metadata was missing.'))
        return
      }
      const [status, contentType, finalUrl, redirectUrl] = output
        .slice(markerIndex + marker.length)
        .split('\n')
        .map((value) => value.replace(/\r$/, ''))
      settled = true
      resolveRequest({
        html: output.slice(0, markerIndex),
        status: Number(status),
        contentType: contentType || 'unknown',
        url: finalUrl || url,
        redirectUrl: redirectUrl || '',
      })
    })
    child.stdin.end(config)
  })
}

async function requestHtml(url, referer) {
  const originalOrigin = new URL(url).origin
  let currentUrl = url
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const response = await curlRequest(currentUrl, referer)
    if (!response.redirectUrl) return response
    const nextUrl = new URL(response.redirectUrl, currentUrl)
    if (nextUrl.protocol !== 'https:' || nextUrl.origin !== originalOrigin) {
      throw new Error('War Thunder redirected to an unexpected origin; the cookie was not forwarded.')
    }
    if (redirects === 5) throw new Error('War Thunder exceeded the same-origin redirect limit.')
    currentUrl = nextUrl.toString()
  }
  throw new Error('War Thunder redirect limit was exceeded.')
}

async function getRosterBaselineCount() {
  for (const path of [outputPath, squadPath]) {
    try {
      const current = JSON.parse(await readFile(path, 'utf8'))
      const isProfileFile = path === outputPath
      const validVersion = isProfileFile
        ? [1, 2].includes(current.schemaVersion) && current.source === 'warthunder'
        : current.schemaVersion === 2
      const validPlayers =
        Array.isArray(current.players) &&
        current.players.length > 0 &&
        current.players.every((player) =>
          isProfileFile
            ? typeof player?.id === 'string' && typeof player?.nick === 'string'
            : typeof player?.id === 'string' && typeof player?.name === 'string',
        )
      if (validVersion && validPlayers) return current.players.length
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
  }
  throw new Error('No existing roster baseline is available; no profile data was changed.')
}

async function getPreviousProfiles() {
  try {
    const current = JSON.parse(await readFile(outputPath, 'utf8'))
    if (
      ![1, 2].includes(current.schemaVersion) ||
      current.source !== 'warthunder' ||
      !Array.isArray(current.players)
    ) return { fetchedAt: null, byNick: new Map() }
    return {
      fetchedAt: typeof current.fetchedAt === 'string' ? current.fetchedAt : null,
      byNick: new Map(
        current.players
          .filter((profile) => typeof profile?.nick === 'string')
          .map((profile) => [profile.nick, profile]),
      ),
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) {
      return { fetchedAt: null, byNick: new Map() }
    }
    throw error
  }
}

async function fetchProfile(player) {
  const response = await requestHtml(profileUrl(player.name, profileBaseUrl).toString(), profileReferer(player.name, profileBaseUrl))
  const html = response.html
  if (isChallengeHtml(html)) {
    throw new CloudflareChallengeError(
      `Cloudflare challenge detected for ${player.name}; the clearance or session cookies may be expired or invalid.`,
    )
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`War Thunder returned HTTP ${response.status} for ${player.name}.`)
  }
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]
    ?.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  try {
    return parseWarThunderProfile(html, player.name)
  } catch (error) {
    const detail = `HTTP ${response.status}; content-type ${response.contentType}; title "${title || 'missing'}"; URL ${response.url}`
    throw new Error(`${error instanceof Error ? error.message : 'Profile parsing failed.'} (${detail})`)
  }
}

async function fetchClanMembers() {
  const response = await requestHtml(clanUrl, clanUrl)
  const html = response.html
  if (isChallengeHtml(html)) {
    throw new CloudflareChallengeError(
      'Cloudflare challenge detected for clan ANKA; the clearance or session cookies may be expired or invalid.',
    )
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`War Thunder clan page returned HTTP ${response.status}; no profile data was changed.`)
  }
  return parseWarThunderClanPage(html)
}

async function main() {
  validateConfig()
  const baselineCount = await getRosterBaselineCount()
  const previousProfiles = await getPreviousProfiles()
  const clanPage = await fetchClanMembers()
  const members = clanPage.members.sort((a, b) =>
    a.nick.localeCompare(b.nick, undefined, { sensitivity: 'base' }) || a.nick.localeCompare(b.nick),
  )
  const minimumMembers = Math.max(1, Math.ceil(baselineCount * 0.5))
  if (members.length < minimumMembers) {
    throw new Error(
      `War Thunder clan page returned ${members.length} members; expected at least ${minimumMembers} from the previous roster. No profile data was changed.`,
    )
  }
  const players = members.map((member) => ({
    id: `wt:${member.nick}`,
    name: member.nick,
    role: member.role,
    joinedAt: member.joinedAt,
    activity: member.activity,
    personalRating: member.personalRating,
  }))
  if (new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error('War Thunder clan roster contains duplicate member identities; no profile data was changed.')
  }
  const fetchedAt = new Date().toISOString()
  const profiles = []
  const failures = []

  for (const [index, player] of players.entries()) {
    try {
      const profile = await fetchProfile(player)
      profiles.push({
        id: player.id,
        ...profile,
        navalHistory: updateNavalHistory(
          previousProfiles.byNick.get(player.name)?.navalHistory,
          profile.modes,
          fetchedAt,
          previousProfiles.byNick.get(player.name)?.modes,
          previousProfiles.fetchedAt,
        ),
        role: player.role,
        joinedAt: player.joinedAt,
        activity: player.activity,
        personalRating: player.personalRating,
      })
      console.log(`Fetched ${index + 1}/${players.length}: ${player.name}`)
    } catch (error) {
      if (
        error instanceof CloudflareChallengeError ||
        error instanceof CurlUnavailableError
      ) {
        throw error
      }
      const message = error instanceof Error ? error.message : 'Unknown profile error.'
      failures.push({ name: player.name, message })
      console.warn(`Skipped ${index + 1}/${players.length}: ${player.name}: ${message}`)
    }
    if (index < players.length - 1) {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, requestDelayMs))
    }
  }

  const minimumProfiles = Math.max(1, Math.ceil(players.length * 0.5))
  if (profiles.length < minimumProfiles) {
    throw new Error(
      `Only ${profiles.length} of ${players.length} profiles were valid; expected at least ${minimumProfiles}. No profile data was changed.`,
    )
  }
  if (profiles.some((profile) => !profile.modes.length && !Object.keys(profile.metrics).length)) {
    throw new Error('Profile batch validation failed; no profile data was changed.')
  }
  if (failures.length > 0) {
    console.warn(
      `Updating ${profiles.length} of ${players.length} current clan profiles; skipped ${failures.length}: ${failures.map((failure) => failure.name).join(', ')}.`,
    )
  }

  for (const failure of failures) {
    const member = players.find((player) => player.name === failure.name)
    if (!member) continue
    profiles.push({
      id: member.id,
      nick: member.name,
      fields: {},
      modes: [],
      metrics: {},
      matches: [],
      navalHistory: previousProfiles.byNick.get(member.name)?.navalHistory ?? {},
      role: member.role,
      joinedAt: member.joinedAt,
      activity: member.activity,
      personalRating: member.personalRating,
    })
  }

  profiles.sort((a, b) => a.nick.localeCompare(b.nick, undefined, { sensitivity: 'base' }) || a.nick.localeCompare(b.nick))

  const data = {
    schemaVersion: 2,
    source: 'warthunder',
    fetchedAt,
    clan: {
      name: clanPage.name,
      description: clanPage.description,
      createdAt: clanPage.createdAt,
      memberCount: clanPage.memberCount,
      ratingMode: clanPage.ratingMode,
      squadronRating: clanPage.squadronRating,
      activity: clanPage.activity,
      stats: clanPage.stats,
    },
    players: profiles,
  }
  if (await hasSameProfileData(data)) {
    console.log(`Fetched and validated ${profiles.length} profiles; no profile data changed, so the JSON was not rewritten.`)
    return
  }
  const json = `${JSON.stringify(data)}\n`
  await writeFile(temporaryPath, json, { flag: 'w' })
  await rename(temporaryPath, outputPath)
  console.log(`Saved ${profiles.length} validated War Thunder profiles to ${outputPath}.`)
}

try {
  await main()
} catch (error) {
  await rm(temporaryPath, { force: true })
  console.error(`War Thunder profile update failed: ${error.message}`)
  process.exitCode = 1
}
