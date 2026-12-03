import { load } from 'cheerio'

const PROFILE_URL = 'https://warthunder.com/en/community/userinfo/'
const CLAN_URL = 'https://warthunder.com/en/community/claninfo/ANKA'
const CHALLENGE_MARKERS = [
  /_cf_chl_opt/i,
  /cf-chl-/i,
  /enable javascript and cookies to continue/i,
  /just a moment\.\.\./i,
  /checking your browser/i,
  /attention required.*cloudflare/i,
  /cloudflare ray id/i,
]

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
    'total targets destroyed': 'targetsDestroyed',
    battles: 'battles',
    victories: 'victories',
    'completed missions': 'battles',
    'victories/battles ratio': 'victoriesBattlesRatio',
    deaths: 'deaths',
    'lions earned': 'lionsEarned',
    'play time': 'playTime',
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

function dateValue(value) {
  const match = text(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  return match ? `${match[3]}-${match[2]}-${match[1]}T00:00:00.000Z` : null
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
  const squadron = text($('.user-profile__data-clan .user-profile__data-link').first().text())
  if (squadron) fields.squadron = squadron
  const registrationDate = text($('.user-profile__data-regdate').first().text()).match(
    /^Registration date\s+(.+)$/i,
  )
  if (registrationDate) fields.registrationDate = registrationDate[1]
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

function parseUserStatRows($) {
  const modes = []
  const tabModes = [
    ['arcadeFightTab', 'arcade', 'Arcade battles'],
    ['historyFightTab', 'historical', 'Realistic battles'],
    ['simulationFightTab', 'simulation', 'Simulation battles'],
  ]

  $('.user-stat__list-row').each((_rowIndex, rowElement) => {
    const row = $(rowElement)
    const headers = row
      .find('.user-stat__list--titles .user-stat__list-item')
      .map((_index, item) => text($(item).text()))
      .get()
    if (headers.length === 0) return

    const isSummaryRow = headers[0].toLowerCase() === 'statistics'
    const categoryGroup = row.closest('.user-rate__fightType')
    let categoryPrefix = ''
    if (categoryGroup.length) {
      const rowIndex = categoryGroup.find('.user-stat__list-row').toArray().indexOf(rowElement)
      const category = text(categoryGroup.find('.user-rate__fightType-item').eq(rowIndex).text())
      categoryPrefix = keyOf(category)
    }

    row.find('.user-stat__list')
      .not('.user-stat__list--titles')
      .each((_listIndex, listElement) => {
        const tabMode = tabModes.find(([className]) => $(listElement).hasClass(className))
        if (!tabMode) return

        const values = $(listElement)
          .find('.user-stat__list-item')
          .map((_index, item) => text($(item).text()))
          .get()
        const offset = isSummaryRow ? 1 : 0
        const metricHeaders = headers.slice(offset)
        const metricValues = values.slice(offset)
        const metrics = {}

        metricHeaders.forEach((header, index) => {
          if (!header || index >= metricValues.length) return
          const metricKey = keyOf(header)
          const scopedKey = categoryPrefix
            ? `${categoryPrefix}${metricKey[0].toUpperCase()}${metricKey.slice(1)}`
            : metricKey
          metrics[scopedKey] = valueOf(metricValues[index])
        })

        const existing = modes.find((mode) => mode.key === tabMode[1])
        if (existing) Object.assign(existing.metrics, metrics)
        else {
          modes.push({
            key: tabMode[1],
            label: isSummaryRow ? values[0] || tabMode[2] : tabMode[2],
            metrics,
          })
        }
      })
  })
  return modes
}

function addCalculatedKd(modes) {
  for (const mode of modes) {
    if (typeof mode.metrics.kd === 'number') continue
    const deaths = mode.metrics.deaths
    const targetCounts = [
      mode.metrics.airTargetsDestroyed,
      mode.metrics.groundTargetsDestroyed,
      mode.metrics.navalTargetsDestroyed,
    ]
    if (
      typeof deaths === 'number' &&
      deaths > 0 &&
      targetCounts.every((count) => typeof count === 'number')
    ) {
      mode.metrics.kd = targetCounts.reduce((total, count) => total + count, 0) / deaths
    }
  }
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
    throw new Error(
      `Cloudflare challenge detected for ${expectedNick}; the clearance or session cookies may be expired or invalid.`,
    )
  }

  const $ = load(html)
  const nick = text($('.user-profile__data-nick').first().text())
  const hasProfileMarker = $('.user-profile').length > 0
  const hasHistoryTab =
    $('#historyFightTab').length > 0 || $('.user-stat__list.historyFightTab').length > 0
  if (!hasProfileMarker || !nick || !hasHistoryTab) {
    throw new Error(`Incomplete War Thunder profile for ${expectedNick}: missing profile or historyFightTab marker.`)
  }
  if (nick !== expectedNick) {
    throw new Error(`War Thunder returned profile "${nick}" for requested player "${expectedNick}".`)
  }

  const modes = parseModeTable($)
  for (const mode of parseUserStatRows($)) {
    const existing = modes.find((entry) => entry.key === mode.key)
    if (existing) Object.assign(existing.metrics, mode.metrics)
    else modes.push(mode)
  }
  const statRows = parseStatRows($)
  for (const mode of statRows.modes) {
    const existing = modes.find((entry) => entry.key === mode.key)
    if (existing) Object.assign(existing.metrics, mode.metrics)
    else modes.push(mode)
  }
  addCalculatedKd(modes)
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

export function parseWarThunderClanPage(html) {
  if (typeof html !== 'string' || html.length === 0) throw new Error('Empty War Thunder clan response.')
  if (CHALLENGE_MARKERS.some((marker) => marker.test(html))) {
    throw new Error(
      'Cloudflare challenge detected for clan ANKA; the clearance or session cookies may be expired or invalid.',
    )
  }

  const $ = load(html)
  const gridItems = $('.squadrons-members__table .squadrons-members__grid-item').toArray()
  const columns = 6
  const members = []
  const seen = new Set()
  if (gridItems.length > columns) {
    for (let offset = columns; offset + columns <= gridItems.length; offset += columns) {
      const row = gridItems.slice(offset, offset + columns).map((element) => $(element))
      const profileLink = row[1].find('a[href*="userinfo"]').first()
      const nick = text(profileLink.text())
      if (!nick) throw new Error(`War Thunder clan member row ${members.length + 1} has no profile link.`)
      if (seen.has(nick)) {
        throw new Error(`War Thunder clan page contains duplicate member "${nick}".`)
      }
      seen.add(nick)
      members.push({
        nick,
        personalRating: valueOf(row[2].text()),
        activity: valueOf(row[3].text()),
        role: text(row[4].text()) || null,
        joinedAt: dateValue(text(row[5].text())),
      })
    }
  }

  if (members.length === 0) throw new Error('No member rows found in the War Thunder clan page.')

  const playerCount = text($('.squadrons-info__meta-item').first().text()).match(/(\d+)/)
  const createdAtText = text($('.squadrons-info__meta-item--date').first().text())
  const parsedCreatedAt = dateValue(createdAtText.replace(/^date of creation:\s*/i, ''))
  const createdAt = parsedCreatedAt?.startsWith('1970-')
    ? '2025-12-09T00:00:00.000Z'
    : parsedCreatedAt
  const description = text($('.squadrons-info__description--full').first().text())
    .replace(/<color=[^>]*>/gi, '')
    .replace(/<\/?color>|<\/?b>/gi, '')
  const clanStats = {
    airTargetsDestroyed: null,
    groundTargetsDestroyed: null,
    deaths: null,
    flightTime: null,
  }
  const statRows = $('.squadrons-profile__header-stat .squadrons-stat__item')
  const statHeaders = statRows.eq(0).children('.squadrons-stat__item-value').slice(1)
  const statValues = statRows.eq(1).children('.squadrons-stat__item-value').slice(1)
  statHeaders.each((index, element) => {
    const icon = $(element).find('.squadrons-stat__icon').first()
    const className = icon.attr('class') ?? ''
    const label = icon.attr('data-tooltip-text') ?? ''
    const key = /air-targets|air targets/i.test(`${className} ${label}`)
      ? 'airTargetsDestroyed'
      : /ground-targets|ground targets/i.test(`${className} ${label}`)
        ? 'groundTargetsDestroyed'
        : /deaths/i.test(`${className} ${label}`)
          ? 'deaths'
          : /air-time|flight time/i.test(`${className} ${label}`)
            ? 'flightTime'
            : null
    if (key) clanStats[key] = valueOf(statValues.eq(index).text())
  })

  let squadronRating = null
  let activity = null
  $('.squadrons-profile__header-aside .squadrons-counter__item').each((_index, element) => {
    const item = $(element)
    const label = text(item.find('.squadrons-counter__count-icon').attr('data-tooltip-text'))
    const value = valueOf(item.find('.squadrons-counter__value').first().text())
    if (/squadron rating/i.test(label)) squadronRating = value
    if (/activity/i.test(label)) activity = value
  })

  return {
    name: text($('.squadrons-info__title').first().text()),
    description,
    createdAt,
    memberCount: playerCount ? Number(playerCount[1]) : members.length,
    ratingMode: text($('.squadrons-counter__title .squadrons-stat__value-name').attr('data-tooltip-text')) || null,
    squadronRating,
    activity,
    stats: clanStats,
    members,
  }
}

export function parseWarThunderClanMembers(html) {
  return parseWarThunderClanPage(html).members.map((member) => member.nick)
}

export function profileUrl(nick, baseUrl = PROFILE_URL) {
  const url = new URL(baseUrl)
  url.searchParams.set('nick', nick)
  return url
}

export function profileReferer(nick, profileBaseUrl = PROFILE_URL) {
  return profileUrl(nick, profileBaseUrl).toString()
}
