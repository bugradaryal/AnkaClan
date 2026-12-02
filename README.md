# ANKA Thunder

ANKA War Thunder community site. The frontend is React + TypeScript + Vite and is published as a static GitHub Pages site; there is no backend server or database.

## Player profile data

GitHub Actions runs the War Thunder updater once a day and can also be started manually. It:

1. Reads the current member nicknames from `https://warthunder.com/en/community/claninfo/ANKA`.
2. Requests each member's `userinfo/?nick=...` page with the `CF_CLEARANCE` repository secret, a matching User-Agent, and a search-page Referer.
3. Validates the profile and `historyFightTab` markers, parses profile fields, mode rows, and any supported recent-battle rows.
4. Writes the complete batch to `frontend/public/data/player-profiles.json` only after every member has succeeded.
5. Commits and pushes the file only when the parsed profile data changed, then builds and deploys the static site.

The updater is intentionally sequential (one request per second by default). It rejects a clan roster that drops below half the previous validated roster, as well as incomplete profiles. It does not attempt to create or renew Cloudflare clearance. If a response is a challenge or parsing fails, the action stops before the data commit; the previous JSON and the already-deployed site remain available. No Playwright challenge-solving fallback is enabled: it would be unreliable on GitHub runner IPs and could not safely guarantee a valid complete batch.

### GitHub configuration

In **Settings → Secrets and variables → Actions**:

- Add repository secret `CF_CLEARANCE` containing only the current `cf_clearance` value. Refresh it manually when it expires; do not commit it or print it in logs.
- Optionally add repository variable `WT_USER_AGENT` with the exact User-Agent associated with that clearance. If omitted, the updater uses the Chrome User-Agent configured in `scripts/fetch-war-thunder-profiles.mjs`.

The first successful run creates `player-profiles.json`; make sure the secret is configured before the first deployment of the profile-backed stats page. Later failed runs leave the last committed data untouched. `CF_CLEARANCE` is only passed to the workflow step that makes the War Thunder requests.

## Data files and frontend

- `frontend/public/data/player-profiles.json` is generated from the official clan roster and profiles. It is the only data file used for the current stats table, rankings, charts, and player detail panel; members use stable nickname-based IDs.
- `frontend/public/data/squad.json` and the old StatShark importer/snapshots remain legacy files. The updater uses the old member count only as a first-run guard against a partial clan page; after the first successful scrape it checks against the last validated profile roster. The current stats page does not load `squad.json`.
- `frontend/src/data/loadSquad.ts` validates the generated JSON and caches it in localStorage for 24 hours. The browser never contacts War Thunder directly.

The HTML parser is deliberately isolated in `frontend/scripts/lib/war-thunder-profiles.mjs`. It supports the supplied representative selectors (`.user-profile__data-*`, `#historyFightTab`, table headers/rows, `.stat-row`, and `.match-history__row`). A real saved profile page was not available during implementation, so Gaijin markup changes or different live selectors may require an adjustment there. Unrecognized table labels are normalized and retained in the JSON; missing values are not invented. Win rate is derived only as victories divided by battles; the leaderboard ranks direct K/D values rather than presenting them as the old SR1 rating.

## Develop and validate

```powershell
cd frontend
npm ci
npm run dev
npm test
npm run build
```

Run the updater locally only after setting `CF_CLEARANCE` in the environment:

```powershell
npm run data:fetch-wt-profiles
```

The updater also accepts `WT_USER_AGENT` and `WT_REQUEST_DELAY_MS` (minimum 500 ms). Test-only endpoint overrides are `WT_PROFILE_BASE_URL` and `WT_CLAN_URL`.

## Publish

Configure GitHub Pages to use **GitHub Actions**, then push to `master` or use **Actions → Update War Thunder profiles and deploy → Run workflow**. Ordinary code pushes reuse the latest validated profiles; the scheduled and manual runs refresh them. The workflow retains the last valid profile file if the secret is absent but a valid file already exists. Before the first profile-backed deployment, configure the secret and run the workflow successfully.

Optional repository variables: `SQUADRON_NAME`, `DISCORD_URL`, `VITE_BASE`, and `WT_USER_AGENT`.
