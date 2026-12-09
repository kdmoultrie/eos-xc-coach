# EEF-007R refactor — Phases 1–3 (approved 9 Dec 2026)

Working branch `eef-007r-refactor`. The transfer's `app/`, `baseline/` and `archives/` were not modified.
Every change maps to a backlog ID in the EEF-CTP-001 audit. No deployment, production access or
XC Intelligence V5.33.1 integration. Fictional data only.

## Rollback tags

| Tag | State |
| --- | --- |
| `007R-p0-candidate` | Byte-identical EEF-007R candidate from the transfer |
| `007R-p1` | Tooling + formatting only (0 px screenshot difference) |
| `007R-p2` | Routes, typed domain, shared shell |
| `007R-p3` | Acceptance defect fixes |
| `007R-p3.1` | B-09 light accent and B-15 CTP-006 calculations (rulings 9 Dec 2026) |

Roll back: `git checkout <tag>` then `npm ci`. No data migration; the theme key `eef-theme` is unchanged.

## Run

```
npm ci
npm run typecheck
node tests/source-check.cjs
node --test "tests/unit/*.test.cjs"
npm run build
npm run dev
```

Verification tooling lives in `tooling/` with its own lockfile, so the application lockfile is
unchanged. `cd tooling && npm ci`, then from the repository root `tooling/gates.sh <evidenceDir>` runs
all gates; with the export served (`node tooling/serve.cjs out 4310`),
`node tooling/acceptance.cjs http://localhost:4310/ 3` runs the browser checks and
`node tooling/screens.cjs` / `compare.cjs` capture and diff the 30-view screenshot matrix.
Set `NEXT_TELEMETRY_DISABLED=1` so builds make no outbound calls.

## What changed

- **Structure:** `lib/domain` (types, pure metrics), `lib/data.ts` (frozen fixtures, values identical to
  the candidate — enforced by a unit test), `lib/repository.ts` (read-only interface),
  `lib/navigation.ts` (canonical destinations). Presentation in `components/`.
- **Routes:** `/`, `/practice/`, `/athletes/`, `/athletes/[id]/` (48 static profiles), `/planning/`,
  `/intelligence/`, `/competition/`, `/operations/`, `/reference/design/`, `/reference/charts/`.
  `trailingSlash: true` so any static host serves deep links. Directory search, group and view are
  kept in the URL. Profiles return to where they were opened from.
- **Shell:** one shared layout; `aria-current` on the active destination; theme applied before first
  paint; storage access guarded.
- **Defects fixed:** gauge box (Tailwind build removed, its reset kept as `app/reset.css`);
  missing-is-not-zero in the review queue, meters and percentage text; 44 px touch targets; one mobile
  menu (More sheet, Escape closes) with icons; 320 px hero and meter layouts; narrow-screen radar
  labels; ECharts loaded modularly (largest chunk 1.28 MB → 0.52 MB), one instance per chart, reduced
  motion honoured, screen-reader data table per chart; favicon 404 removed.

## Rulings applied (9 Dec 2026)

- **B-09:** light-mode accent #087E79 → #07746F (one shade darker; dark mode unchanged). axe WCAG 2.2 AA
  reports 0 violations in all 12 scanned views.
- **B-15:** `lib/domain/dosage.ts` implements the CTP-006 fixtures (dosage, no final rest, unknown
  recovery stays unknown, original/effective/actual kept separate) with tests. Domain only; no UI.

## Waiting on rulings

- Phase 4 (fidelity) needs the per-surface reference mapping, Home content and radar rulings.

## Known behaviour changes

- Back link reads "← Coach Home" when the profile was opened from Home.
- The radar's "Show 100% target" resets per profile (it was shared across athletes).
- Dependencies `tailwindcss`, `@tailwindcss/postcss`, `d3`, `clsx`, `tailwind-merge`,
  `@radix-ui/react-slot` are now unused; removal is B-22 (Phase 5) with lockfile review.
