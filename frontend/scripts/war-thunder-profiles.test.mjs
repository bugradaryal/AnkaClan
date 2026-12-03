import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import {
  parseWarThunderClanMembers,
  parseWarThunderClanPage,
  parseWarThunderProfile,
  profileReferer,
  profileUrl,
} from './lib/war-thunder-profiles.mjs'

const run = promisify(execFile)
const script = fileURLToPath(new URL('./fetch-war-thunder-profiles.mjs', import.meta.url))
const validHtml = readFileSync(new URL('./fixtures/wt-profile-valid.html', import.meta.url), 'utf8')
const currentLayoutHtml = readFileSync(new URL('./fixtures/wt-profile-current-layout.html', import.meta.url), 'utf8')
const challengeHtml = readFileSync(new URL('./fixtures/wt-profile-challenge.html', import.meta.url), 'utf8')
const clanHtml = readFileSync(new URL('./fixtures/wt-clan-current-layout.html', import.meta.url), 'utf8')

function clanHtmlFor(nicks) {
  const headers = ['#', 'Player', 'Personal clan rating', 'Activity', 'Role', 'Date of entry']
    .map((label) => `<div class="squadrons-members__grid-item">${label}</div>`)
    .join('')
  const rows = nicks
    .map((nick, index) =>
      [
        index + 1,
        `<a href="/en/community/userinfo/?nick=${encodeURIComponent(nick)}">${nick}</a>`,
        1234,
        35,
        'Member',
        '01.02.2020',
      ]
        .map((value) => `<div class="squadrons-members__grid-item">${value}</div>`)
        .join(''),
    )
    .join('')
  return clanHtml
    .replace('Number of players: 2', `Number of players: ${nicks.length}`)
    .replace(
      /<div class="squadrons-members__table">[\s\S]*?<\/div>\s*<\/body>/,
      `<div class="squadrons-members__table">${headers}${rows}</div>\n  </body>`,
    )
}

test('parses profile fields, mode metrics, and match history', () => {
  const profile = parseWarThunderProfile(validHtml, 'SamplePilot')
  assert.equal(profile.nick, 'SamplePilot')
  assert.equal(profile.fields.level, 83)
  assert.equal(profile.fields.squadron, '[ANKA] ANKA')
  assert.equal(profile.modes[0].key, 'arcade')
  assert.equal(profile.modes[0].metrics.battles, 1420)
  assert.equal(profile.modes[0].metrics.kd, 3.56)
  assert.equal(profile.matches[0].mission, '[Operation] Sinai')
  assert.equal(profile.matches[0].score, 2140)
})

test('parses the minimal profile-stats rows when a mode table is absent', () => {
  const minimal = `
    <html><title>Player profile - SamplePilot</title>
      <div class="user-profile"><div class="user-profile__data-nick">SamplePilot</div></div>
      <div id="historyFightTab">
        <div class="stat-row">Arcade battles: 1,240</div>
        <div class="stat-row">Realistic battles: 3,890</div>
      </div>
    </html>`
  const profile = parseWarThunderProfile(minimal, 'SamplePilot')
  assert.equal(profile.modes[0].key, 'arcade')
  assert.equal(profile.modes[0].metrics.battles, 1240)
  assert.equal(profile.modes[1].key, 'historical')
  assert.equal(profile.modes[1].metrics.battles, 3890)
})

test('parses current user-stat lists even when the title says Search Players', () => {
  const profile = parseWarThunderProfile(currentLayoutHtml, 'ProfilePilot')
  assert.equal(profile.nick, 'ProfilePilot')
  assert.equal(profile.fields.level, 100)
  assert.equal(profile.fields.squadron, '[ANKA]')
  assert.equal(profile.fields.registrationDate, '23.06.2023')
  assert.deepEqual(profile.modes.map((mode) => mode.key), ['arcade', 'historical', 'simulation'])
  assert.equal(profile.modes[0].metrics.battles, 20)
  assert.equal(profile.modes[0].metrics.victories, 12)
  assert.equal(profile.modes[0].metrics.victoriesBattlesRatio, '60%')
  assert.equal(profile.modes[0].metrics.deaths, 9)
  assert.equal(profile.modes[0].metrics.airTargetsDestroyed, 15)
  assert.equal(profile.modes[0].metrics.kd, 20 / 9)
  assert.equal(profile.modes[0].metrics.aviationAirBattlesInFighters, 6)
  assert.equal(profile.modes[1].metrics.aviationAirTargetsDestroyed, 18)
  assert.equal(profile.modes[1].metrics.kd, 23 / 21)
  assert.equal(profile.modes[2].metrics.battles, 'N/A')
  assert.equal(profile.modes[2].metrics.kd, undefined)
})

test('rejects challenge, missing markers, and a mismatched nick', () => {
  assert.throws(() => parseWarThunderProfile(challengeHtml, 'SamplePilot'), /Cloudflare challenge/)
  assert.throws(
    () => parseWarThunderProfile('<html><title>Just a moment...</title></html>', 'SamplePilot'),
    /Cloudflare challenge/,
  )
  assert.throws(() => parseWarThunderProfile('<html><title>Player profile</title></html>', 'SamplePilot'), /missing profile or historyFightTab/)
  assert.throws(() => parseWarThunderProfile(validHtml, 'OtherPilot'), /returned profile/)
  assert.throws(() => parseWarThunderProfile(validHtml, 'samplepilot'), /returned profile/)
})

test('extracts distinct roster names from official profile links', () => {
  assert.deepEqual(parseWarThunderClanMembers(clanHtml), ['SamplePilot', 'Alphaツ#1'])
  assert.throws(() => parseWarThunderClanMembers(challengeHtml), /Cloudflare challenge/)
  assert.throws(() => parseWarThunderClanMembers('<html></html>'), /No member rows/)
})

test('preserves clan members whose nicknames differ only by case', () => {
  const caseVariants = clanHtmlFor(['TurkishAirborne', 'turkishairborne'])
  assert.deepEqual(parseWarThunderClanMembers(caseVariants), ['TurkishAirborne', 'turkishairborne'])
  assert.throws(() => parseWarThunderClanMembers(clanHtmlFor(['SameNick', 'SameNick'])), /duplicate member/)
})

test('parses clan profile summary and roster metadata from War Thunder clan HTML', () => {
  const clan = parseWarThunderClanPage(clanHtml)
  assert.equal(clan.name, '[ANKA] Anka Clan')
  assert.equal(clan.description, 'Test squadron Public description.')
  assert.equal(clan.createdAt, '2025-12-09T00:00:00.000Z')
  assert.equal(clan.memberCount, 2)
  assert.equal(clan.ratingMode, 'Realistic battles')
  assert.equal(clan.squadronRating, 21969)
  assert.equal(clan.activity, 229094)
  assert.deepEqual(clan.stats, {
    airTargetsDestroyed: 590,
    groundTargetsDestroyed: 1173,
    deaths: 1766,
    flightTime: '4.7 d',
  })
  const validCreationDate = parseWarThunderClanPage(
    clanHtml.replace('01.01.1970', '09.12.2025'),
  )
  assert.equal(validCreationDate.createdAt, '2025-12-09T00:00:00.000Z')
  assert.deepEqual(clan.members, [
    {
      nick: 'SamplePilot',
      personalRating: 1234,
      activity: 35,
      role: 'Commander',
      joinedAt: '2020-02-01T00:00:00.000Z',
    },
    {
      nick: 'Alphaツ#1',
      personalRating: null,
      activity: 0,
      role: 'Member',
      joinedAt: '2025-12-09T00:00:00.000Z',
    },
  ])
})

test('encodes nicknames in the profile URL and uses the profile URL as its referer', () => {
  assert.equal(profileUrl('Alphaツ#1').searchParams.get('nick'), 'Alphaツ#1')
  assert.equal(new URL(profileReferer('Alphaツ#1')).searchParams.get('nick'), 'Alphaツ#1')
  assert.match(profileReferer('Alphaツ#1'), /\/userinfo\/\?nick=/)
})

async function withServer(handler, fn) {
  const requests = []
  const server = createServer((req, res) => {
    requests.push(req)
    handler(req, res, requests.length)
  })
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  try {
    return await fn(`http://127.0.0.1:${server.address().port}/en/community/userinfo/`, requests)
  } finally {
    server.close()
  }
}

function prepareDataDir() {
  const dir = mkdtempSync(join(tmpdir(), 'anka-wt-'))
  const players = [
    { id: 'legacy-1', name: 'SamplePilot' },
    { id: 'legacy-2', name: 'Alphaツ#1' },
  ]
  writeFileSync(join(dir, 'squad.json'), JSON.stringify({ schemaVersion: 2, players }))
  return dir
}

const executeUpdater = (dir, url, clearance = 'test-clearance', cookieHeader = '') =>
  run(process.execPath, [script], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      CF_CLEARANCE: clearance,
      WT_COOKIE_HEADER: cookieHeader,
      WT_USER_AGENT: 'fixture-agent',
      WT_PROFILE_BASE_URL: url,
      WT_CLAN_URL: new URL('/en/community/claninfo/ANKA', url).toString(),
      WT_REQUEST_DELAY_MS: '500',
    },
  })

test('preserves all cookies in a pasted Cookie header', async () => {
  const dir = prepareDataDir()
  await withServer((req, res) => {
    assert.equal(req.headers.cookie, 'cf_clearance=test-clearance; _csrf=test-csrf')
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtml)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(validHtml.replaceAll('SamplePilot', nick))
  }, async (url) => {
    const result = await executeUpdater(dir, url, '', 'Cookie: cf_clearance=test-clearance; _csrf=test-csrf')
    assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /test-clearance|test-csrf/)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.equal(data.players.length, 2)
  })
})

test('fetches every roster profile with the configured headers and writes one complete JSON file', async () => {
  const dir = prepareDataDir()
  writeFileSync(join(dir, 'player-profiles.json'), '{"old":"data"}\n')
  await withServer((req, res) => {
    assert.equal(req.headers.cookie, 'cf_clearance=test-clearance')
    assert.equal(req.headers['user-agent'], 'fixture-agent')
    assert.equal(req.headers.accept, '*/*')
    assert.equal(req.headers['accept-language'], 'tr-TR,tr;q=0.6')
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtml)
      return
    }
    assert.ok(req.headers.referer.includes('/en/community/userinfo/?nick='))
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(validHtml.replaceAll('SamplePilot', nick))
  }, async (url, requests) => {
    await executeUpdater(dir, url)
    assert.equal(requests.length, 3)
    const output = join(dir, 'player-profiles.json')
    const firstJson = readFileSync(output, 'utf8')
    const data = JSON.parse(firstJson)
    assert.equal(data.source, 'warthunder')
    assert.equal(data.players.length, 2)
    assert.ok(data.players.some((player) => player.nick === 'Alphaツ#1'))

    const second = await executeUpdater(dir, url)
    assert.match(second.stdout, /no profile data changed/)
    assert.equal(requests.length, 6)
    assert.equal(readFileSync(output, 'utf8'), firstJson)
  })
})

test('fetches and stores clan members with case-distinct nicknames separately', async () => {
  const dir = prepareDataDir()
  const roster = clanHtmlFor(['TurkishAirborne', 'turkishairborne'])
  await withServer((req, res) => {
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(roster)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(validHtml.replaceAll('SamplePilot', nick))
  }, async (url) => {
    await executeUpdater(dir, url)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.deepEqual(data.players.map((player) => player.nick).sort(), ['TurkishAirborne', 'turkishairborne'])
    assert.equal(new Set(data.players.map((player) => player.id)).size, 2)
  })
})

test('skips an unavailable old nickname and replaces the previous roster with the valid current profiles', async () => {
  const dir = prepareDataDir()
  writeFileSync(
    join(dir, 'player-profiles.json'),
    JSON.stringify({
      schemaVersion: 1,
      source: 'warthunder',
      clan: 'ANKA',
      players: [{ id: 'wt:old-nickname', nick: 'OldNickname' }],
    }),
  )
  const roster = clanHtmlFor(['SamplePilot', 'Alphaツ#1', '-Burak-'])

  await withServer((req, res) => {
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(roster)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    if (nick === '-Burak-') {
      res.writeHead(404, { 'Content-Type': 'text/html' }).end('<html><body>Profile not found</body></html>')
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(validHtml.replaceAll('SamplePilot', nick))
  }, async (url, requests) => {
    const result = await executeUpdater(dir, url)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.equal(requests.length, 4)
    assert.equal(data.players.length, 3)
    assert.ok(data.players.some((player) => player.nick === 'Alphaツ#1'))
    assert.ok(data.players.some((player) => player.nick === '-Burak-'))
    assert.ok(!data.players.some((player) => player.nick === 'OldNickname'))
    assert.match(result.stderr, /Skipped .* -Burak-/)
    assert.match(result.stderr, /Updating 2 of 3 current clan profiles/)
  })
})

test('skips one Search Players response and continues fetching the remaining profiles', async () => {
  const dir = prepareDataDir()
  await withServer((req, res) => {
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtml)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    const html =
      nick === 'Alphaツ#1'
        ? '<html><title>War Thunder Search Players</title></html>'
        : validHtml.replaceAll('SamplePilot', nick)
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(html)
  }, async (url, requests) => {
    const result = await executeUpdater(dir, url)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.equal(requests.length, 3)
    assert.equal(data.players.length, 2)
    assert.ok(data.players.some((player) => player.nick === 'SamplePilot'))
    assert.ok(data.players.some((player) => player.nick === 'Alphaツ#1' && player.modes.length === 0))
    assert.match(result.stderr, /Skipped 1\/2: Alphaツ#1/)
    assert.match(result.stdout, /Fetched 2\/2: SamplePilot/)
  })
})

test('fetches a structurally valid profile whose title says Search Players', async () => {
  const dir = prepareDataDir()
  const roster = clanHtmlFor(['ProfilePilot'])
  await withServer((req, res) => {
    const html = req.url.startsWith('/en/community/claninfo') ? roster : currentLayoutHtml
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(html)
  }, async (url, requests) => {
    const result = await executeUpdater(dir, url)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.equal(requests.length, 2)
    assert.equal(data.players.length, 1)
    assert.equal(data.players[0].nick, 'ProfilePilot')
    assert.match(result.stdout, /Fetched 1\/1: ProfilePilot/)
  })
})

test('continues after repeated Search Players pages and writes the valid current profiles', async () => {
  const dir = prepareDataDir()
  const searchNames = ['A1', 'A2', 'A3']
  const validNames = ['Z1', 'Z2', 'Z3']
  const roster = clanHtmlFor([...searchNames, ...validNames])
  await withServer((req, res) => {
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(roster)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    const html = searchNames.includes(nick)
      ? '<html><title>War Thunder Search Players</title></html>'
      : validHtml.replaceAll('SamplePilot', nick)
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(html)
  }, async (url, requests) => {
    const result = await executeUpdater(dir, url)
    const data = JSON.parse(readFileSync(join(dir, 'player-profiles.json'), 'utf8'))
    assert.equal(requests.length, 7)
    assert.equal(data.players.length, 6)
    assert.deepEqual(data.players.filter((player) => player.modes.length > 0).map((player) => player.nick), validNames)
    assert.deepEqual(data.players.filter((player) => player.modes.length === 0).map((player) => player.nick), searchNames)
    assert.match(result.stderr, /Updating 3 of 6 current clan profiles; skipped 3/)
    assert.match(result.stdout, /Fetched 6\/6: Z3/)
  })
})

test('preserves previous data when all profiles return the Search Players page', async () => {
  const dir = prepareDataDir()
  const output = join(dir, 'player-profiles.json')
  const previous = '{"schemaVersion":1,"source":"warthunder","players":[{"id":"previous","nick":"Previous"}]}\n'
  writeFileSync(output, previous)
  await withServer((req, res) => {
    const body = req.url.startsWith('/en/community/claninfo')
      ? clanHtml
      : '<html><title>War Thunder Search Players</title></html>'
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(body)
  }, async (url, requests) => {
    await assert.rejects(executeUpdater(dir, url), (error) => {
      assert.match(error.stderr, /Only 0 of 2 profiles were valid/)
      return true
    })
    assert.equal(requests.length, 3)
    assert.equal(readFileSync(output, 'utf8'), previous)
  })
})

test('a later challenge leaves the existing profile JSON untouched and does not leave a temp file', async () => {
  const dir = prepareDataDir()
  const output = join(dir, 'player-profiles.json')
  const previous = '{"schemaVersion":1,"players":[{"id":"previous"}]}\n'
  writeFileSync(output, previous)
  await withServer((req, res, requestNumber) => {
    if (requestNumber === 1) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtml)
      return
    }
    const nick = new URL(req.url, 'http://localhost').searchParams.get('nick')
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(requestNumber === 2 ? validHtml.replaceAll('SamplePilot', nick) : challengeHtml)
  }, async (url) => {
    await assert.rejects(executeUpdater(dir, url), (error) => {
      assert.match(error.stderr, /Cloudflare challenge detected/)
      return true
    })
    assert.equal(readFileSync(output, 'utf8'), previous)
    assert.equal(existsSync(`${output}.tmp`), false)
  })
})

test('a missing clearance fails before touching the existing profile JSON', async () => {
  const dir = prepareDataDir()
  const output = join(dir, 'player-profiles.json')
  const previous = '{"schemaVersion":1,"players":[{"id":"previous"}]}\n'
  writeFileSync(output, previous)
  await assert.rejects(
    run(process.execPath, [script], {
      env: { ...process.env, DATA_DIR: dir, CF_CLEARANCE: '', WT_COOKIE_HEADER: '' },
    }),
    (error) => {
      assert.match(error.stderr, /CF_CLEARANCE or WT_COOKIE_HEADER is not set/)
      return true
    },
  )
  assert.equal(readFileSync(output, 'utf8'), previous)
})

test('a short clan roster is rejected before profile fetch or output replacement', async () => {
  const dir = prepareDataDir()
  const output = join(dir, 'player-profiles.json')
  writeFileSync(
    join(dir, 'squad.json'),
    JSON.stringify({
      schemaVersion: 2,
      players: Array.from({ length: 4 }, (_value, index) => ({ id: String(index), name: `Member${index}` })),
    }),
  )
  await withServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtmlFor(['SamplePilot']))
  }, async (url) => {
    await assert.rejects(executeUpdater(dir, url), (error) => {
      assert.match(error.stderr, /returned 1 members/)
      return true
    })
    assert.equal(existsSync(output), false)
  })
})
