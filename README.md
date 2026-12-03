# ANKA Thunder

ANKA War Thunder community site. The frontend is React + TypeScript + Vite and is published as a static GitHub Pages site; there is no backend server or database.

## Player profile data

GitHub Actions runs the War Thunder updater once a day and can also be started manually. It:

1. Reads the current roster, member roles/activity/join dates, and clan profile summary from `https://warthunder.com/en/community/claninfo/ANKA`.
2. Requests each member's `userinfo/?nick=...` page with the `CF_CLEARANCE` repository secret, the configured User-Agent, Turkish `Accept-Language`, and the profile URL as Referer.
3. Validates the profile DOM and `historyFightTab` mode list, then parses profile fields and `.user-stat__list-row` statistics (plus supported legacy tables and recent-battle rows).
4. Writes the clan summary, current roster's validated profiles, and a 32-day history of Naval battle/target counters to `frontend/public/data/player-profiles.json`. The history supports rolling monthly Naval deltas; it starts accumulating when this updater first runs with the history feature. An individual unavailable profile is logged and skipped so the rest can update; at least half the current roster must validate.
5. Commits and pushes the file only when the parsed profile data changed, then builds and deploys the static site.

The updater is intentionally sequential (one request per second by default). It rejects a clan roster that drops below half the previous validated roster, as well as an update where fewer than half of current profiles validate. A generic `Search Players` page title is not used to reject a profile: the parser checks for the profile nickname and real profile/statistics DOM instead. An unavailable or unparseable profile is skipped and reported; the output is replaced with the successfully validated current roster, so old nicknames no longer in the live roster are removed. If fewer than half validate, no data is replaced. A Cloudflare challenge still aborts the run and preserves the previous JSON. It does not attempt to create or renew Cloudflare clearance. No Playwright challenge-solving fallback is enabled: it would be unreliable on GitHub runner IPs and could not safely guarantee valid data.

### GitHub configuration

In **Settings → Secrets and variables → Actions**:

- Add repository secret `CF_CLEARANCE` containing only the current `cf_clearance` value. Refresh it manually when it expires; do not commit it or print it in logs.
- Optionally add repository variable `WT_USER_AGENT` with the exact User-Agent associated with that clearance. If omitted, the updater uses the Chrome User-Agent configured in `scripts/fetch-war-thunder-profiles.mjs`.

The first successful run creates `player-profiles.json`; make sure the secret is configured before the first deployment of the profile-backed stats page. Later failed runs leave the last committed data untouched. `CF_CLEARANCE` is only passed to the workflow step that makes the War Thunder requests. Do not put account-session cookies such as identity or CSRF cookies in the repository, workflow, or logs; GitHub Actions is intentionally not configured to receive the full browser cookie bundle.

## Data and history
Each import writes (never deleting older ones):
- `frontend/public/data/squad.json` - the latest data the site reads
- `frontend/public/data/snapshots/<time>.json` - one snapshot per import (about 125 KB each)
- `frontend/public/data/snapshots/index.json` - the list of snapshots

Players are identified by their StatShark `id` in every snapshot. `src/data/snapshotTools.js` (`diffSnapshots`) compares
any two snapshots, and `src/data/history.ts` loads them: the base for future "change over time" charts (no page uses it yet).

## What is shown (field names checked against a real response)
| Site | Source field |
|---|---|
| Player, ID, joined, role | `name`, `id`, `joinDate`, `role` |
| Activity | `activity.total` (also `activity.current`, and `periodActivity`, kept in the data) |
| Personal squadron rating | `rating` (0 for everyone in the ANKA data) |
| SR1 rating | `sr1rating.<mode>.<period>.wt8` (checked: a StatShark profile shows SR1 1356.75 for the player whose `wt8` is 1356.77) |
| Interaction, Games | `interaction`, `total_games` |
| Kills/spawn | `general_stats.kills` (StatShark "Kills per Spawn", **not** K/D: the source has no deaths) |
| Avg. team position, Win rate | `general_stats.position`, `general_stats.win` (fractions, shown as %) |
| Avg. score | `general_stats.score` |

Modes shown: Air Realistic, Air Arcade, Ground Realistic, Ground Arcade (`tank_*` = ground), each as Total or Monthly.
The data also has simulation, ship and helicopter modes; they are stored in the snapshots but not shown yet.

Rules the importer follows: `-1` inside `general_stats` means "no data" and `wt8 = 0` means "rating not calculated";
both become empty ("-"). Nothing is calculated or guessed. StatShark's own "suspicious" flags are not carried over.

Not available: **Avg. SR1** (no such field in the response, and we do not estimate it), K/D, deaths, kills, assists, and
StatShark's **Comparative rating** (a percentage that places a player among other players, shown next to SR1 on a
StatShark profile; it is not in the squad response). SR1 is the absolute rating; the comparative figure is only a ranking of it.
The squad's `squadronRating` (20,455,000) is not shown: its meaning could not be checked and it is far above the
squadron ratings Gaijin's own pages show, so it stays out until it can be confirmed.
Role names: role 0 is the commander (matches the creator id); the other codes follow War Thunder's rank order
(Deputy, Officer, Sergeant, Er = Private, the lowest rank, 110 of 128 members) and fit the member counts, but StatShark does not document them. Fix them in `src/data/roles.ts`.

## Develop and validate

```powershell
cd frontend
npm install
npm run dev      # http://localhost:5173  (the current data is already in public/data)
npm test         # tests for the conversion, the history tools and the import script
```

## Publish (GitHub Pages)
1. Public GitHub repository (GitHub Pages is free only for public repositories), this folder as the repository root.
2. Settings -> Pages -> Source: **GitHub Actions**. Optional variables (Settings -> Secrets and variables -> Actions -> Variables):
   `SQUADRON_NAME`, `DISCORD_URL`, and `VITE_BASE` (only if the site is at `user.github.io/repo-name/`: set `/repo-name/`; empty for a custom domain).
3. Push to `main` (or Actions -> "Import data and deploy" -> Run workflow).
4. Custom domain: Settings -> Pages -> Custom domain, then the DNS records GitHub shows.

## Where to change things
| What | Where |
|---|---|
| Squadron name / Discord link | repository variables or `frontend/.env` |
| Achievements on the home page | `frontend/src/features/achievements/achievements.ts` |
| Role names | `frontend/src/data/roles.ts` |
| Default table sort / column order | `frontend/src/features/squad/PlayerTable.tsx` (`useState('rating')` and the `columns` list) |
| Modes shown | `frontend/src/data/modes.ts` |
| Data conversion | `frontend/src/data/normalizeStatShark.js` |

`archive/thunderskill/` holds the earlier ThunderSkill version of the data code (not used).
