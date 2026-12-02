import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { parseWarThunderClanMembers, parseWarThunderProfile, profileReferer, profileUrl } from './lib/war-thunder-profiles.mjs'

const run = promisify(execFile)
const script = fileURLToPath(new URL('./fetch-war-thunder-profiles.mjs', import.meta.url))
const validHtml = readFileSync(new URL('./fixtures/wt-profile-valid.html', import.meta.url), 'utf8')
const challengeHtml = readFileSync(new URL('./fixtures/wt-profile-challenge.html', import.meta.url), 'utf8')
const clanHtml = '<html><body><a href="/en/community/userinfo/?nick=SamplePilot">SamplePilot</a><a href="/en/community/userinfo/?nick=Alpha%E3%83%84%231">Alpha</a></body></html>'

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

test('rejects challenge, missing markers, and a mismatched nick', () => {
  assert.throws(() => parseWarThunderProfile(challengeHtml, 'SamplePilot'), /Cloudflare challenge/)
  assert.throws(() => parseWarThunderProfile('<html><title>Player profile</title></html>', 'SamplePilot'), /missing profile or historyFightTab/)
  assert.throws(() => parseWarThunderProfile(validHtml, 'OtherPilot'), /returned profile/)
})

test('extracts distinct roster names from official profile links', () => {
  assert.deepEqual(parseWarThunderClanMembers(clanHtml), ['SamplePilot', 'Alphaツ#1'])
  assert.throws(() => parseWarThunderClanMembers(challengeHtml), /Cloudflare challenge/)
  assert.throws(() => parseWarThunderClanMembers('<html></html>'), /No member profile links/)
})

test('encodes nicknames in the profile URL and search referer', () => {
  assert.equal(profileUrl('Alphaツ#1').searchParams.get('nick'), 'Alphaツ#1')
  assert.equal(new URL(profileReferer('Alphaツ#1')).searchParams.get('name'), 'Alphaツ#1')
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

const executeUpdater = (dir, url) =>
  run(process.execPath, [script], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      CF_CLEARANCE: 'test-clearance',
      WT_USER_AGENT: 'fixture-agent',
      WT_PROFILE_BASE_URL: url,
      WT_CLAN_URL: new URL('/en/community/claninfo/ANKA', url).toString(),
      WT_REQUEST_DELAY_MS: '500',
    },
  })

test('fetches every roster profile with the configured headers and writes one complete JSON file', async () => {
  const dir = prepareDataDir()
  writeFileSync(join(dir, 'player-profiles.json'), '{"old":"data"}\n')
  await withServer((req, res) => {
    assert.equal(req.headers.cookie, 'cf_clearance=test-clearance')
    assert.equal(req.headers['user-agent'], 'fixture-agent')
    if (req.url.startsWith('/en/community/claninfo')) {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(clanHtml)
      return
    }
    assert.ok(req.headers.referer.includes('/en/community/searchplayers?name='))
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
      env: { ...process.env, DATA_DIR: dir, CF_CLEARANCE: '' },
    }),
    (error) => {
      assert.match(error.stderr, /CF_CLEARANCE is not set/)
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
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<a href="/en/community/userinfo/?nick=SamplePilot">SamplePilot</a>')
  }, async (url) => {
    await assert.rejects(executeUpdater(dir, url), (error) => {
      assert.match(error.stderr, /returned 1 members/)
      return true
    })
    assert.equal(existsSync(output), false)
  })
})
