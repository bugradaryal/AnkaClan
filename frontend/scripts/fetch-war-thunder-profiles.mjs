import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseWarThunderClanMembers, parseWarThunderProfile, profileReferer, profileUrl } from './lib/war-thunder-profiles.mjs'

const dataDir = process.env.DATA_DIR
  ? resolve(process.env.DATA_DIR)
  : fileURLToPath(new URL('../public/data', import.meta.url))
const squadPath = resolve(dataDir, 'squad.json')
const outputPath = resolve(dataDir, 'player-profiles.json')
const temporaryPath = `${outputPath}.tmp`
const clearance = process.env.CF_CLEARANCE?.trim()
const userAgent =
  process.env.WT_USER_AGENT?.trim() ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
const profileBaseUrl = process.env.WT_PROFILE_BASE_URL || 'https://warthunder.com/en/community/userinfo/'
const clanUrl = process.env.WT_CLAN_URL || 'https://warthunder.com/en/community/claninfo/ANKA'
const requestDelayMs = Number(process.env.WT_REQUEST_DELAY_MS ?? 1000)
const isChallengeHtml = (html) => /_cf_chl_opt|enable javascript and cookies to continue/i.test(html)

function validateConfig() {
  if (!clearance) throw new Error('CF_CLEARANCE is not set; no profile data was changed.')
  if (/[\r\n;]/.test(clearance)) throw new Error('CF_CLEARANCE must contain only the cookie value.')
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
      current.clan === nextData.clan &&
      JSON.stringify(current.players) === JSON.stringify(nextData.players)
    )
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return false
    throw error
  }
}

async function getRosterBaselineCount() {
  for (const path of [outputPath, squadPath]) {
    try {
      const current = JSON.parse(await readFile(path, 'utf8'))
      const isProfileFile = path === outputPath
      const validVersion = isProfileFile
        ? current.schemaVersion === 1 && current.source === 'warthunder'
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

async function fetchProfile(player) {
  const response = await fetch(profileUrl(player.name, profileBaseUrl), {
    headers: {
      Accept: 'text/html',
      Cookie: `cf_clearance=${clearance}`,
      Referer: profileReferer(player.name, profileBaseUrl),
      'User-Agent': userAgent,
    },
    signal: AbortSignal.timeout(30_000),
  })
  const html = await response.text()
  if (isChallengeHtml(html)) {
    throw new Error(`Cloudflare challenge detected for ${player.name}; CF_CLEARANCE may be expired or invalid.`)
  }
  if (!response.ok) {
    throw new Error(`War Thunder returned HTTP ${response.status} for ${player.name}; no profile data was changed.`)
  }
  return parseWarThunderProfile(html, player.name)
}

async function fetchClanMembers() {
  const response = await fetch(clanUrl, {
    headers: {
      Accept: 'text/html',
      Cookie: `cf_clearance=${clearance}`,
      Referer: clanUrl,
      'User-Agent': userAgent,
    },
    signal: AbortSignal.timeout(30_000),
  })
  const html = await response.text()
  if (isChallengeHtml(html)) {
    throw new Error('Cloudflare challenge detected for clan ANKA; CF_CLEARANCE may be expired or invalid.')
  }
  if (!response.ok) {
    throw new Error(`War Thunder clan page returned HTTP ${response.status}; no profile data was changed.`)
  }
  return parseWarThunderClanMembers(html)
}

async function main() {
  validateConfig()
  const baselineCount = await getRosterBaselineCount()
  const members = (await fetchClanMembers()).sort((a, b) =>
    a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0,
  )
  const minimumMembers = Math.max(1, Math.ceil(baselineCount * 0.5))
  if (members.length < minimumMembers) {
    throw new Error(
      `War Thunder clan page returned ${members.length} members; expected at least ${minimumMembers} from the previous roster. No profile data was changed.`,
    )
  }
  const players = members.map((name) => ({
    id: `wt:${name.toLowerCase()}`,
    name,
  }))
  if (new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error('War Thunder clan roster contains duplicate member identities; no profile data was changed.')
  }
  const fetchedAt = new Date().toISOString()
  const profiles = []

  for (const [index, player] of players.entries()) {
    const profile = await fetchProfile(player)
    profiles.push({ id: player.id, ...profile })
    console.log(`Fetched ${index + 1}/${players.length}: ${player.name}`)
    if (index < players.length - 1) {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, requestDelayMs))
    }
  }

  if (profiles.length !== players.length || profiles.some((profile) => !profile.modes.length && !Object.keys(profile.metrics).length)) {
    throw new Error('Profile batch validation failed; no profile data was changed.')
  }

  const data = {
    schemaVersion: 1,
    source: 'warthunder',
    fetchedAt,
    clan: 'ANKA',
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
