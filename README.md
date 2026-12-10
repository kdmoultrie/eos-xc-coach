# EOS XC Coach Experience — EEF-007R

Independent Next.js application using fictional data only. No production integration, no
authentication, no connection to XC Intelligence V5.33.1. Release 007R, accepted 10 Dec 2026.

## Install and run (Windows PowerShell)

Extract the ZIP into a **new** folder on the C: drive (for example `C:\EMPOWER\EEF-007R`) and open
that folder in VS Code — `package.json` must be at its root. Stop any older server with Ctrl+C first.
Use Node 22 or newer.

```powershell
npm.cmd ci
npm.cmd run typecheck
node tests/source-check.cjs
node --test "tests/unit/*.test.cjs"
npm.cmd run build
npm.cmd run dev
```

Open http://localhost:3000. On macOS or Linux use `npm` in place of `npm.cmd`.
If any command fails, stop and keep the error output. Do not change dependency versions without review.
To stop local builds sending Next.js telemetry, run `npx next telemetry disable` once.

## Routes

| Path | Screen |
| --- | --- |
| `/` | Coach Home |
| `/athletes/` | Athlete Directory (search, group, view and review filter kept in the URL) |
| `/athletes/<id>/` | Athlete Performance Profile (48 static pages) |
| `/practice/`, `/planning/`, `/intelligence/`, `/competition/`, `/operations/` | Later-release destinations, workspaces marked Planned |
| `/reference/design/`, `/reference/charts/` | Development reference views (footer links) |

## Structure

| Folder | Contents |
| --- | --- |
| `app/` | Routes, layout, `globals.css` (single token stylesheet), `reset.css` (base reset) |
| `components/` | Shell, Coach Home, Directory, Profile, charts, shared design components, theme |
| `lib/domain/` | Types and pure rules: metrics (percent, totals) and CTP-006 dosage and completion |
| `lib/data.ts`, `lib/repository.ts` | Frozen fictional fixtures behind a read-only repository interface |
| `lib/navigation.ts`, `lib/snapshot.ts` | Canonical destinations; the fictional review date and schedule |
| `tests/` | `source-check.cjs` (CTP-009 gate) and unit tests (`node --test`) |
| `tooling/` | Verification tools with their own lockfile: gates, browser acceptance, screenshots, lint, format |

## Verification tooling (optional)

```
cd tooling && npm ci && cd ..
tooling/gates.sh evidence/run1                # all CTP-009 gates, lint and format, with logs
node tooling/serve.cjs out 4310               # serve the static export (separate terminal)
node tooling/acceptance.cjs http://localhost:4310/ 3 evidence/run1/acceptance.json
node tooling/screens.cjs http://localhost:4310/ evidence/run1/screens
```

`gates.sh` is a Bash script (Git Bash or WSL on Windows). The browser tools need Chrome; set
`CHROME_PATH` if it is not at `/usr/bin/google-chrome`.

## Netlify

`netlify.toml` builds with `npm run build` on Node 22, publishes `out/`, and disables Next.js
telemetry. The site is a static export with no functions or secrets; every route, including each
athlete profile, has its own folder, so deep links and refreshes work without redirect rules.
Connecting a repository to Netlify publishes a public URL: fictional data only, and use Netlify
password protection if the link should not be open.

## Rollback

Each phase is a git tag: `007R-p0-candidate` (unchanged transfer candidate), `007R-p1`, `007R-p2`,
`007R-p3`, `007R-p3.1`, `007R-p4`, `007R-p4-approved`, `007R-rc1`. Run `git checkout <tag>` then
`npm ci`. No data migration; the appearance preference keeps its localStorage key `eef-theme`.

## Known limitations

- Fictional aggregate records, not versioned EIP records. Review queue is a demo filter
  (completion below 85%), not governed intelligence.
- Readiness, training load, injury status, heart rate and venues are not shown: no data exists.
- 47 of 48 athletes show initials; the team photograph is 762 px wide.
- System fonts; no licensed display face. Browser title and favicon await an approved asset.
- The Athlete Directory has no visual reference; it follows the dark teal family.
- Tested in headless Chrome on Linux at 320–1440 px; not yet on iOS Safari, Android Chrome, Edge,
  macOS Safari or with screen readers.

See `REFACTOR_NOTES.md` for the change history and `ACCEPTANCE.md` for the acceptance record.
