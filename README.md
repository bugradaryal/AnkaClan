# ANKA Thunder

ANKA War Thunder community site. The frontend is React + TypeScript + Vite and is published as a static GitHub Pages site; there is no backend server or database.

## Player profile data

GitHub Actions checks daily at 03:23 UTC and scheduled runs fetch War Thunder profiles at most once every 72 hours. Manual runs fetch immediately. It:

1. Reads the current roster, member roles/activity/join dates, and clan profile summary from `https://warthunder.com/en/community/claninfo/ANKA`.
2. Requests each member's `userinfo/?nick=...` page with the `CF_CLEARANCE` repository secret, the configured User-Agent, Turkish `Accept-Language`, and the profile URL as Referer.
3. Validates the profile DOM and `historyFightTab` mode list, then parses profile fields and `.user-stat__list-row` statistics (plus supported legacy tables and recent-battle rows).
4. Writes the clan summary, current roster's validated profiles, and a 32-day history of Naval battle/target counters to `frontend/public/data/player-profiles.json`. The history supports rolling monthly Naval deltas; it starts accumulating when this updater first runs with the history feature. An individual unavailable profile is logged and skipped so the rest can update; at least half the current roster must validate.
5. Commits and pushes changed profile data or the successful-fetch timestamp, then builds and deploys the static site.

The updater is intentionally sequential (one request per second by default). It rejects a clan roster that drops below half the previous validated roster, as well as an update where fewer than half of current profiles validate. A generic `Search Players` page title is not used to reject a profile: the parser checks for the profile nickname and real profile/statistics DOM instead. An unavailable or unparseable profile is skipped and reported; the output is replaced with the successfully validated current roster, so old nicknames no longer in the live roster are removed. If fewer than half validate, no data is replaced. A Cloudflare challenge still aborts the run and preserves the previous JSON. It does not attempt to create or renew Cloudflare clearance. No Playwright challenge-solving fallback is enabled: it would be unreliable on GitHub runner IPs and could not safely guarantee valid data.

### GitHub configuration

In **Settings → Secrets and variables → Actions**:

- Add repository secret `CF_CLEARANCE` containing only the current `cf_clearance` value. Refresh it manually when it expires; do not commit it or print it in logs.
- Optionally add repository variable `WT_USER_AGENT` with the exact User-Agent associated with that clearance. If omitted, the updater uses the Chrome User-Agent configured in `scripts/fetch-war-thunder-profiles.mjs`.

The first successful run creates `player-profiles.json`; make sure the secret is configured before the first deployment of the profile-backed stats page. Later failed runs leave the last committed data untouched. `CF_CLEARANCE` is only passed to the workflow step that makes the War Thunder requests. Do not put account-session cookies such as identity or CSRF cookies in the repository, workflow, or logs; GitHub Actions is intentionally not configured to receive the full browser cookie bundle.

## Data files and frontend

- `frontend/public/data/squad.json` remains the source for StatShark ratings, interaction, win rate, score, and Top 5.
- `frontend/public/data/player-profiles.json` supplements matching squad players with War Thunder profile fields and roster details, joined by nickname. It also contains the clan summary shown at the top of the statistics page.
- `frontend/src/data/loadSquad.ts` loads the squad data and overlays validated War Thunder profile/clan details, then caches the combined result in localStorage for 24 hours. Existing StatShark `test_ship` stats are mapped to the matching Naval modes, preserving their standard columns and monthly values; War Thunder Naval battle counts fill in where StatShark has no total. New monthly battle counts use daily profile snapshots. The browser never contacts War Thunder directly.

The HTML parser is deliberately isolated in `frontend/scripts/lib/war-thunder-profiles.mjs`. It handles the current profile selectors (`.user-profile`, `.user-profile__data-*`, and `.user-stat__list-row` with `arcadeFightTab`, `historyFightTab`, and `simulationFightTab`) as well as older fixture selectors (`#historyFightTab`, tables, `.stat-row`, and `.match-history__row`). Squadron tags are read from the profile's clan link. Secondary Aviation/Ground/Fleet metrics use prefixed keys to keep them distinct from mode totals. A separate profile K/D is calculated only when all three target-destruction counts and deaths are numeric; StatShark kills/spawn remains unchanged. Missing values are not invented.

## Develop and validate

```powershell
cd frontend
npm ci
npm run dev
npm test
npm run build
```

Run the updater locally after setting `CF_CLEARANCE` or a complete `WT_COOKIE_HEADER` in the environment:

```powershell
npm run data:fetch-wt-profiles
```

For local testing, start `npm run dev`; Vite opens the local `/cookie` page automatically. If it does not open, append `/cookie` to the printed local URL. The page accepts either a raw `cf_clearance` value or a complete single-line Cookie header and keeps it in this tab's `sessionStorage` while the local updater runs. The localhost-only endpoint passes the full header to curl without printing it. Use a fresh browser cookie; do not paste it into chat or commit it. The updater uses the same User-Agent, `Accept-Language`, profile Referer, cookie, and profile URL shape as the working curl request. A successful update may change `frontend/public/data/player-profiles.json`; it does not update GitHub or its Actions secret. Refresh the stats page after a local profile update to reload the clan card and member details. The `/cookie` route and endpoint are available only in the Vite development server, not in the deployed site. Use **Cookie kaydını sil** to clear the tab's saved value. GitHub Actions continues to use only `CF_CLEARANCE`; it does not use this full local Cookie header.

The updater also accepts `WT_USER_AGENT` and `WT_REQUEST_DELAY_MS` (minimum 500 ms). Test-only endpoint overrides are `WT_PROFILE_BASE_URL` and `WT_CLAN_URL`.

## Publish

Configure GitHub Pages to use **GitHub Actions**, then push to `master` or use **Actions → Update War Thunder profiles and deploy → Run workflow**. Ordinary code pushes reuse the latest validated profiles; the scheduled and manual runs refresh them. The workflow retains the last valid profile file if the secret is absent but a valid file already exists. Before the first profile-backed deployment, configure the secret and run the workflow successfully.

Optional repository variables: `SQUADRON_NAME`, `DISCORD_URL`, `VITE_BASE`, and `WT_USER_AGENT`.
