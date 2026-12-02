import { load } from 'cheerio'

const PROFILE_URL = 'https://warthunder.com/en/community/userinfo/'
const CLAN_URL = 'https://warthunder.com/en/community/claninfo/ANKA'
const CHALLENGE_MARKERS = [/_cf_chl_opt/i, /enable javascript and cookies to continue/i]

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
const modeKey = (value) => {
  const normalized = text(value).toLowerCase()
  if (normalized.includes('realistic') || normalized === 'historical') return 'historical'
  if (normalized.includes('simulat')) return 'simulation'
  if (normalized.includes('arcade')) return 'arcade'
  return keyOf(value)
}

const keyOf = (value) => {
  const label = text(value).toLowerCase()
  const known = {
    'air targets destroyed': 'airTargetsDestroyed',
    'ground targets destroyed': 'groundTargetsDestroyed',
    battles: 'battles',
    victories: 'victories',
    deaths: 'deaths',
    'k/d': 'kd',
    kd: 'kd',
    score: 'score',
    kills: 'kills',
  }
  return known[label] ?? label.replace(/[^a-z0-9]+(.)/g, (_match, next) => next.toUpperCase()).replace(/[^a-zA-Z0-9]/g, '')
}

const valueOf = (value) => {
  const normalized = text(value)
  if (!normalized) return null
  const numeric = normalized.replace(/,/g, '')
  return /^-?\d+(?:\.\d+)?$/.test(numeric) ? Number(numeric) : normalized
}

function splitLabelValue(value) {
  const match = text(value).match(/^(.+?)\s*:\s*(.+)$/)
  if (!match) return null
  return [text(match[1]), valueOf(match[2])]
}

function parseProfileFields($) {
  const fields = {}
  $('.user-profile__data-item').each((_index, element) => {
    const raw = text($(element).text())
    const pair = splitLabelValue(raw)
    if (pair) {
      fields[keyOf(pair[0])] = pair[1]
      return
    }

    const level = raw.match(/^Level\s+(.+)$/i)
    if (level) fields.level = valueOf(level[1])
  })
  return fields
}

function parseModeTable($) {
  const modes = []
  $('#historyFightTab table').each((_tableIndex, table) => {
    const tableElement = $(table)
    const headerRow = tableElement.find('tr').filter((_i, row) => $(row).find('th').length > 0).first()
    const headers = headerRow.find('th').map((_i, cell) => text($(cell).text())).get()
    const modeIndex = headers.findIndex((label) => keyOf(label).includes('mode'))
    if (modeIndex < 0) return

    tableElement.find('tr').each((_rowIndex, row) => {
      if (row === headerRow[0] || $(row).find('th').length > 0) return
      const cells = $(row).find('td').map((_i, cell) => text($(cell).text())).get()
      if (cells.length < 2) return

      const modeLabel = cells[modeIndex] || $(row).attr('data-mode')
      if (!modeLabel) return

      const metrics = {}
      cells.forEach((cell, index) => {
        if (index === modeIndex || !headers[index]) return
        metrics[keyOf(headers[index])] = valueOf(cell)
      })
      if (Object.keys(metrics).length) {
        modes.push({
          key: modeKey($(row).attr('data-mode') || modeLabel),
          label: modeLabel,
          metrics,
        })
      }
    })
  })
  return modes
}

function parseStatRows($) {
  const metrics = {}
  const modes = []
  $('#historyFightTab .stat-row').each((_index, element) => {
    const pair = splitLabelValue($(element).text())
    if (!pair) return
    const battleMode = pair[0].match(/^(.+?)\s+battles?$/i)
    if (battleMode) {
      const label = text(battleMode[1])
      const key = modeKey(label)
      modes.push({ key, label, metrics: { battles: pair[1] } })
    } else {
      metrics[keyOf(pair[0])] = pair[1]
    }
  })
  return { metrics, modes }
}

function parseMatches($) {
  const matches = []
  $('.match-history__row').each((_index, element) => {
    const row = $(element)
    const part = (selector) => text(row.find(selector).first().text()) || null
    matches.push({
      mode: row.attr('data-mode') || null,
      result: row.attr('data-result') || null,
      date: part('.match-history__date'),
      mission: part('.match-history__mission'),
      vehicle: part('.match-history__vehicle'),
      kills: valueOf(part('.match-history__kills')),
      deaths: valueOf(part('.match-history__deaths')),
      score: valueOf(part('.match-history__score')),
    })
  })
  return matches
}

export function parseWarThunderProfile(html, expectedNick) {
  if (typeof html !== 'string' || html.length === 0) throw new Error('Empty War Thunder profile response.')
  if (CHALLENGE_MARKERS.some((marker) => marker.test(html))) {
    throw new Error(`Cloudflare challenge detected for ${expectedNick}; CF_CLEARANCE may be expired or invalid.`)
  }

  const $ = load(html)
  const pageText = text($('body').text())
  const nick = text($('.user-profile__data-nick').first().text())
  const hasProfileMarker = /player profile/i.test(text($('title').text()) + ' ' + pageText)
  if (!hasProfileMarker || !nick || !$('#historyFightTab').length) {
    throw new Error(`Incomplete War Thunder profile for ${expectedNick}: missing profile or historyFightTab marker.`)
  }
  if (nick.toLowerCase() !== expectedNick.toLowerCase()) {
    throw new Error(`War Thunder returned profile "${nick}" for requested player "${expectedNick}".`)
  }

  const modes = parseModeTable($)
  const statRows = parseStatRows($)
  for (const mode of statRows.modes) {
    const existing = modes.find((entry) => entry.key === mode.key)
    if (existing) Object.assign(existing.metrics, mode.metrics)
    else modes.push(mode)
  }
  const metrics = statRows.metrics
  if (modes.length === 0 && Object.keys(metrics).length === 0) {
    throw new Error(`No profile statistics could be parsed for ${expectedNick}.`)
  }

  return {
    nick,
    fields: parseProfileFields($),
    modes,
    metrics,
    matches: parseMatches($),
  }
}

export function parseWarThunderClanMembers(html) {
  if (typeof html !== 'string' || html.length === 0) throw new Error('Empty War Thunder clan response.')
  if (CHALLENGE_MARKERS.some((marker) => marker.test(html))) {
    throw new Error('Cloudflare challenge detected for clan ANKA; CF_CLEARANCE may be expired or invalid.')
  }

  const $ = load(html)
  const members = new Map()
  $('a[href*="userinfo"]').each((_index, element) => {
    const href = $(element).attr('href')
    if (!href) return
    let nick
    try {
      nick = new URL(href, CLAN_URL).searchParams.get('nick')
    } catch {
      return
    }
    if (nick && !members.has(nick.toLowerCase())) members.set(nick.toLowerCase(), nick)
  })

  if (members.size === 0) throw new Error('No member profile links found in the War Thunder clan page.')
  return [...members.values()]
}

export function profileUrl(nick, baseUrl = PROFILE_URL) {
  const url = new URL(baseUrl)
  url.searchParams.set('nick', nick)
  return url
}

export function profileReferer(nick, profileBaseUrl = PROFILE_URL) {
  const base = new URL(profileBaseUrl)
  const url = new URL('/en/community/searchplayers', base.origin)
  url.searchParams.set('name', nick)
  return url.toString()
}
