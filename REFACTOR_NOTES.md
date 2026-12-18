# EEF-007R refactor — change history (Phases 1–5)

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
| `007R-p4` | Phase 4 fidelity: Coach Home to VR-005, Profile to VR-003, single stylesheet |
| `007R-p4-approved` | Same as `007R-p4`; founder approval 10 Dec 2026 |
| `007R-rc1` | Phase 5: unused packages removed, docs, Netlify telemetry off |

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

## Phase 4 (rulings 9 Dec 2026: Home follows VR-005; radar keeps six recorded measures)

- **B-16:** one token-based stylesheet replaces the three stacked layers; chart and gauge colours
  come from theme tokens.
- **B-17 Coach Home (VR-005):** photo hero with title, overlapping KPI strip with race countdown,
  trend with fill and per-team deltas since race 1, execution ring with bars, readiness gauge
  (shown as not established: no check-in data), group overview with chips and mileage targets,
  today's practice, schedule with date chips, alerts and actions (the review queue, with a link to
  all 17 in the directory), quick actions to the seven destinations (later ones marked Planned).
  Not reproduced because the data does not exist: training load, injury status, readiness
  number, deltas against earlier periods, locations, messaging and import actions.
- **B-18 Profile (VR-003):** blended portrait, italic display name, large personal best with the
  improvement, performance overview with four coloured gauges, PR callout on the race chart,
  three-column overview, race results with PR badge. Radar keeps the six recorded measures.
- **B-19:** the 45 generated records' first names now follow their group; all values unchanged
  (unit-tested). Directory "review=1" filter lists the review queue.
- **B-21 (partial):** Home is titled Coach Home. Browser title and favicon unchanged (no approved asset).
- **B-20 deferred:** fonts stay system fonts; no licensed display face was supplied.

## Phase 5 (after Phase 4 approval, 10 Dec 2026)

- **B-22:** removed `@radix-ui/react-slot`, `clsx`, `d3`, `@types/d3`, `tailwind-merge`, `tailwindcss`,
  `@tailwindcss/postcss`, `postcss`, the unused `lib/visualization.ts` and the empty PostCSS config.
  Lockfile: 118 entries removed, none added, no version changes. Screenshots unchanged (0.000%).
- **B-23:** `NEXT_TELEMETRY_DISABLED=1` in `netlify.toml`; README rewritten (C: drive install, routes,
  structure, tooling, Netlify, rollback); ACCEPTANCE rewritten as the release record.
  `next-env.d.ts` is regenerated by `next dev` and `next build` with slightly different paths;
  commit the build form and discard the dev change.
- **B-24:** a runnable copy of the EEF-007 baseline (forward-slash paths) is delivered separately
  as `EEF-007-baseline-runnable.zip`; the original transfer archives are untouched.

## Known behaviour changes

- Back link reads "← Coach Home" when the profile was opened from Home.
- The radar's "Show 100% target" resets per profile (it was shared across athletes).

## Release 008 — slice 008.1 planning engine (plan approved 10 Dec 2026)

Rulings: dark mode keeps dark teal, light mode follows the Package 06 mockups' light look; fictional
records are kept in the browser until release 012 with authorization labeled review-only; 008
starts without the missing Package 06 register and training content (those workspaces stay Planned).

- `lib/planning/workout.ts`: Level 1 workout model for continuous, interval, multi-set, broken,
  progression and mixed workouts; pace arithmetic (any two of distance, duration and pace; no
  training-zone method); deterministic dosage with no final rest and unknown kept unknown;
  validation rules including no 1× single rep and header-only warm-up/cool-down.
- `lib/planning/lifecycle.ts`: immutable prescription versions; draft → validated → in review →
  authorized → scheduled → published, each step recorded; revisions create a new draft version;
  review-only authorization policy (head coach authorizes and publishes, provisional).
- `lib/planning/repository.ts`: repository interface with shared save rules (locked versions never
  change or move back) and an in-memory store. The browser (IndexedDB) store arrives with the first
  screens in 008.2, where it can be tested in a browser.
- `tests/unit/planning.test.cjs`: 24 tests for the CTP-008 gate (L1 dosage, versions, authorization).

## 008.2 — Workout Builder (06.06, VR-082)

- `/planning/` is now the Planning & Programming center (06.01–06.15); only 06.06 is available, the rest are Planned or held (missing Package 06 register).
- `/planning/workout-builder/`: six workout types, live dosage (CTP-006 fixtures), validation rules, full lifecycle with review-only authorization, version history, revise to new version.
- `lib/planning/browser-repository.ts`: IndexedDB store of fictional records (ruling 10 Dec 2026, until release 012), same immutability checks as the memory store.
- Light theme follows the Package 06 mockups: accent #1A7340 (supersedes B-09 teal #07746F). Dark theme unchanged (15/15 dark screenshots identical to rc1).
- Evidence: gates all pass; unit 43/43; 007R acceptance 59/59 (N2 Planning replaced by N3 center check); planning acceptance 35/35; axe 0 violations.

## 008.3 — Practice Builder (06.05, VR-076) and Weekly Planner (06.04, VR-080)

- Lifecycle and store generalized: one `PlanVersion<kind>` for workouts, practices and weeks (`recordId`, `content`, `kind`); same states, locking and review-only policy. IndexedDB moves to version 2 (`records` store); 008.2 workout rows are migrated, and missing samples are added without touching coach records.
- `lib/planning/practice.ts`: chronological components; the primary component keeps a frozen copy of an authorized workout (later workout revisions never change a practice); per-group paces and totals; structure distance; rules.
- `lib/planning/week.ts`: Monday-start week for all 8 groups: day focus, intensity, strength, linked practice, miles per group; summary (total, quality, strength, long run and share, running days); rules, including reconciling day miles with the linked practice.
- Screens: `/planning/practice-builder/`, `/planning/weekly-planner/`, shared record helpers (`components/planning/records.tsx`), workspace tabs. Workout Builder now uses the shared helpers (behavior unchanged; its 35 checks pass).
- Coach Home's Today's practice and the Practice destination read the practice published for the snapshot date. Drafts never show. `TODAYS_PRACTICE` fixture removed. Home differs from 008.2 only in the warm-up wording that now comes from the record (≤0.07% pixels).
- Not built (no approved rule or content): training stimulus distribution (VR-076/VR-080 donuts), phase strip (needs 008.4 season data), practice templates (008.5), athlete view preview.
- Evidence: gates pass; unit 56/56; 007R acceptance 59/59; Workout Builder 35/35; Practice & Week 65/65 (incl. axe AA at 390/1440 light/dark and a locked week).

## 008.4 — Dashboard (06.01, VR-072), Season Planner (06.02, VR-022), Phase & Block Builder (06.03, VR-079)

- Season fixture per founder ruling (10 Dec 2026): the 2026 pattern on whole 2027 weeks — Summer base May 31–Aug 1 (W1–9), Pre-competition Aug 2–29 (W10–13), Competition Aug 30–Oct 24 (W14–21), Championship Oct 25–Nov 7 (W22–23). The snapshot (Jul 13 2027) stays Week 7.
- `lib/planning/season.ts`: season (phases, competitions with A/B/C priority and TBD dates, objectives, per-phase emphasis) and block (phase, dates, adaptations, weekly focus, weekly stimulus emphasis); week numbering; rules (contiguous whole-week phases covering the season, blocks inside their phase without overlap).
- Record kinds `season` and `block` added to the shared lifecycle and store.
- Screens: `/planning/dashboard/` (read only), `/planning/season-planner/`, `/planning/phase-block-builder/`. Block workload reads the Weekly Planner's weeks; unplanned weeks show “—”.
- 06.14 Programming Calendar is held until its test list is supplied. Not built (no approved rule/data): season development emphasis curve (VR-022), block progression criteria and adaptation status (need Intelligence, release 011).
- Evidence: gates pass; unit 63/63; 007R 59/59; Workout 35/35; Practice & Week 65/65; Season 50/50; 007R screens identical to 008.3.

## 008.4.1 — 06.14 Programming Calendar (VR-102, VR-103)

- Built to the 18 acceptance tests the founder approved on 10 Dec 2026 (plan doc), with his rulings: strength, plyometric and recovery work are coach-entered session names with minutes or events (no exercise content; 06.09–06.11 stay held); optional recovery minutes are extra an athlete may add; the sample Week 7 matches the locked design (Girls G3 Tue 6 mi, 34 mi week).
- Data: practice components gain `plyometrics` and `minutes` / `events` / `optionalMinutes`; week days gain `sessions` for days without a practice; the season gains `publicationHorizonWeeks` (default 2, set in the Season Planner).
- `lib/planning/calendar.ts`: day programme per population (running from the week plan; other domains from the linked practice, else the day's sessions), weekly totals, deterministic conflicts, publication queue, horizon, day swap.
- Screen `/planning/programming-calendar/`: season, month, week and day views; population (group or athlete; athletes show their group until 008.5); domain filters; day detail; conflicts; publication queue and publish (head coach, authorized weeks inside the horizon); reschedule with impact review (draft weeks update in place; authorized or published weeks get a new draft version).
- Fixture changes: Thursday's practice is linked in Week 7 and its group totals match the week; earlier suites updated accordingly (practice/week W1–W6, season B3, C1). Home's practice card now reads “Foundational Strength A · 30 min” from the record.
- Evidence: gates pass; unit 74/74; 007R 59/59; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42 (all 18 approved tests).

## 008.5 — Athlete & Group Programming (06.07), Program Templates (06.13), Program Library (06.15)

- Role rule (founder, 10 Dec 2026): adjustments for an athlete or group can be made by the head coach for any group, or by an assistant coach for their own groups. `Actor.groups` holds an assistant's groups (sample: Girls G3 and Girls G4, fictional); `adjustmentPolicy(group)` applies the rule through the shared lifecycle. Templates and pods keep the head-coach review-only policy for authorize.
- `lib/planning/programming.ts`: pace pods (A/B/C per group, coach-entered targets) with athlete assignments; per-athlete weekly adjustments (modify miles / restrict with a note); effective week and group alignment. Overrides never change the week plan.
- `lib/planning/templates.ts`: templates are governed copies of authorized records (week, block, practice, workout, season); immutable once authorized; “Use template” creates a new draft and clears practice links.
- Record kinds `pods`, `adjustment`, `template`; the lifecycle actions bar takes a policy and can hide schedule/publish.
- Screens: `/planning/athlete-group-programming/`, `/planning/program-templates/`, `/planning/program-library/` (explorer, versions, governance, related templates, JSON export). The calendar's athlete population now applies the athlete's approved adjustment.
- Held (unchanged): 06.08 Adaptation, 06.12 Competition Planning (need release 011 data); 06.09–06.11 Strength, Plyometric, Recovery Programming (need approved exercise content). Supplemental and competition template categories are held for the same reasons. Not built: training-focus donut (no approved rule), program archiving (no archived state in the approved lifecycle).
- Evidence: gates pass; unit 81/81; 007R 59/59; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50; 007R screens identical to 008.4.1.

## 009.1 — Live Practice execution engine (UX-006, CTP-006)

- Plan approved 15 Dec 2026 (009/011 audit and plan doc): Live Practice first, then Competition, then the Intelligence shell; sample paces unchanged; UX-008 meets adopted (applied in 011-C.1); accepted roster kept; 008.5 adjustment rule used for live adjustments.
- `lib/execution/efforts.ts`: a workout flattened to planned efforts (reps, set reps, parts, stages, blocks) with the recovery after each; totals keep unknown as unknown.
- `lib/execution/session.ts`: practice sessions open only from a published practice (snapshot kept); attendance with six statuses, bulk “mark unrecorded present” that keeps recorded statuses, history per change; effort results with timing source, RPE 1–10, optional recovery, corrections kept; group entry skips athletes without a time; live adjustments start at the athlete's next effort (completed work never rewritten) and follow `adjustmentPolicy`; original vs effective completion (CTP-006 80% / 100%); supplemental execution for strength, plyometrics and recovery; reconciliation per domain for attending athletes; closeout carries missing records forward and locks the session.
- `lib/execution/timer.ts`: timers as timestamps (rebuilt after reload or phone lock), pause, splits without stopping, finish-order assignment, corrections with the original value, recovery countdowns, gaps over 15 s flagged and splits after a gap marked.
- `lib/execution/repository.ts`: memory and IndexedDB stores (separate database `eos-xc-execution`); a closed session cannot change.
- Evidence: gates pass; unit 93/93 (12 new). No screens yet (009.2).

## 009.2 — Live Practice Command (UX-006.01–.05, .09)

- `/practice/live/`: mobile-first Live Practice Command. Start from today's published practice (session clock starts); live status (scheduled, present, not present, not recorded) and a visible “Saved on this device” status; group switcher with progress from individual records; active group card with the main set and the group's target per effort (from the practice's group pace, kept as founder decided).
- Entry modes: attendance (six statuses, bulk “mark unrecorded present” keeping exceptions, note that modified participation authorizes nothing); athlete entry (efforts preloaded, actual time, RPE quick-select, optional recovery, completed / not completed, save advances, earlier efforts editable as corrections); group entry (one effort at a time, blanks never saved, unsaved entries kept per group while switching); desktop matrix (athletes × efforts, same records); continuous run entry (distance, duration, RPE) for continuous workouts. Athlete self-entry and shared multi-coach entry are labeled for later releases.
- Mobile “Live” opens `/practice/live/` directly (UX-006 section 16: one action). The Practice destination gains an Open Live Practice panel; Live Practice and group entry leave the Planned list (Adjustments, Practice Summary stay Planned until 009.3).
- Evidence: gates pass; unit 93/93; Live Practice 33/33 (incl. axe AA, 44 px controls, no sideways scroll at 390/1440 light/dark); 007R 59/59; Workout 35/35; Practice & Week 66/66 (H3 updated); Season 50/50; Calendar 42/42; Programming 50/50; 007R screens identical.

## 009.3 — Timing, live adjustment, practice components and closeout

- **Timing** (`components/practice/timing.tsx`, UX-006.06–.07): per-group repetition timer and recovery countdown stored in the session as clock readings (heartbeat every 5 s while running, so a locked phone shows up as a flagged gap). Splits are captured without stopping the timer, assigned to athletes in finish order (an athlete can be assigned once), and saved with tenths to each athlete's next repetition with source `finishOrder`. The recovery countdown starts from the effective prescribed recovery; a last repetition or unknown recovery starts none. Labeled manual phone timing, not official.
- **Live adjustment** (`components/practice/adjust.tsx`, UX-006.08): athlete, pace pod (from the newest 008.5 pods record) or whole group; next recovery only, all remaining recoveries, or remaining repetitions and recoveries; 60/90/120/180 s and standing/walking/jogging (`recoveryMethod` kept on the adjustment). `previewAdjustment()` shows completed volume, remaining efforts, revised total and volume change before applying. Reason required; 008.5 role rule (assistant coaches only their own groups). Completed efforts are never rewritten.
- **Strength, plyometrics, recovery** (`components/practice/supplemental.tsx`, UX-006.10): per athlete As prescribed / Partial / Not done with minutes or events. Only marked athletes are saved; nothing is filled in for anyone else.
- **Post-practice summary** (`components/practice/summary.tsx`, UX-006.13): reconciliation per domain for attending athletes, outstanding actions by name, confirm-to-complete; closing carries missing records forward and closes entry.
- Practice page shows today's live status (not started / in progress / completed) and no longer lists Planned workspaces (`PLANNED_WORKSPACES.practice` is empty). 007R N2-Practice and Practice & Week H3 updated accordingly.
- Saved times display with tenths only when they have them (`formatSeconds`). Live Practice reloads the newest record when the page becomes visible, so a second tab on the same device does not save over newer entries.
- Evidence: gates all pass (unit 96/96); live acceptance 67/67; regression 007R 59/59, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.

## 011-C.1 — Competition Command, Calendar, Meet Preparation, Lineup Builder

- **Season calendar** (founder decision 15 Dec 2026, "Yes, use UX-008 meets"): the 2027 season sample now holds Season Opener Aug 28 (C), Developmental Invitational Sep 11 (C), APS Championship Sep 29 (B), Preparatory Invitational Oct 16 (B), Sectional Championship Oct 30 (B), State Championship Nov 7 (A) — weeks 13, 15, 18, 20, 22, 23. `Competition.purpose` is optional (only Season Opener's was supplied) and editable in the Season Planner. `ensureSamples` replaces a stored season only when it is the untouched 008 sample (same history, not locked, old calendar); any coach-changed season is left as it is.
- **Competition Command** (`/competition/`, UX-008.01, UX-008-A §1/§4): next competition from the season record, week, phase, purpose, countdown from the snapshot date, competition switcher, All/Boys/Girls filter, KPIs (proposed and reviewed entries from lineups, race plans placeholder for 011-C.2, open tasks), preparation progress labeled operational only, coaching priorities linking to the work, and the ten connected workspaces (4 available, 6 planned with their release).
- **Competition Calendar** (`/competition/calendar/`, UX-008.02): meets with date, week, phase and priority; A/B/C counts; selected meet with purpose (“Not recorded yet” when absent), priority meaning, preparation and lineup status; priority table and the no-automatic-taper note.
- **Meet Preparation** (`/competition/meet-preparation/`, UX-008.03): new `meetPrep` record kind (draft edits, history kept). Eight tasks record who confirmed or reopened each; checking does not establish eligibility, submit entries or publish communications. Operational tasks name where the work is done (Team Administration, later release) instead of keeping a copy.
- **Lineup Builder** (`/competition/lineup-builder/`, UX-008.04, UX-008-A §3): new `lineup` record kind under the shared lifecycle (save draft, validate, review, head-coach authorize, revise). Nothing entered by default. Rules: over the (illustrative, editable) varsity limit is an error, fewer than five varsity a warning, athletes outside the division an error. Selected-athlete evidence: best and latest 5K with trend, races, sessions, pace adherence, attendance, eligibility “Not verified”; personal best alone is said not to decide. Accepted fictional roster kept (not the mockup names).
- Selected meet and division travel in the URL across the four workspaces. `PLANNED_WORKSPACES.competition` is empty; 007R N2 now checks Competition Command; Season S1 and Calendar T17 updated for the new calendar.
- Evidence: gates all pass (unit 102/102); competition acceptance 49/49; regression 007R 59/59, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50, Live 67/67.

## 011-C.2 — Race Intelligence, Race Strategy, Course, Benchmarks, Team Scoring, Championship

- `lib/competition/race.ts`: race history (best, first, latest, improvement), race-strategy model and arithmetic (pacing profiles even / progressive / controlled start with offsets that sum to zero, so the total stays the target; whole-second splits, last kilometer absorbs rounding; 19:20 progressive = 4:00 3:56 3:52 3:48 3:44 as in UX-008.06), course notes, own-team pack summary, simplified five-runner scoring. New record kinds `raceStrategy` (full lifecycle, head-coach authorization) and `course` (draft edits, history kept).
- **Race Intelligence** (`/competition/race-intelligence/`): recorded race history and training execution per athlete. Projection/equivalency, readiness and projection reviews read “Not loaded” until the Intelligence platform is connected; no projection range is shown anywhere.
- **Race Strategy** (`/competition/race-strategy/`): finishing-time plans start at the athlete’s recorded best (a record, not a prediction), with editable splits and per-km cues, elapsed times, km and mile averages, comparison with best and the training-baseline note; or an execution objective with no time. Lifecycle as other plans.
- **Course Intelligence** (`/competition/course/`): venue, surface, named segments on a 5 km strip, observations. Maps/GPX/elevation and weather “Not loaded”; no difficulty adjustment to performance.
- **Competitive Benchmarks** (`/competition/benchmarks/`): five-runner average, fifth runner and 1–5 spread from the meet’s varsity lineup (or the fastest recorded five when there is none). Opponent data “Not loaded”; no ranking.
- **Team Scoring** (`/competition/team-scoring/`): coach-entered baseline and scenario places, comparison score; simplified arithmetic, duplicate-place warning, not saved.
- **Championship Intelligence** (`/competition/championship/`): the Priority A meet, qualification “Unconfirmed”, W−3…W timeline from the season, links to the connected workspaces; no prediction.
- Competition Command counts race plans; meet preparation links to Race Strategy and Course. Workspaces: 10 available, Live Competition (011-C.3) and Post-Race Review (011-I) planned. Competition tabs scroll sideways on phones.
- Evidence: gates all pass (unit 109/109); competition acceptance 96/96; regression 007R 59/59, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50, Live 67/67.

## 011-C.3 — Live Competition

- `lib/competition/raceday.ts`: race day opened from the meet's lineups (one race per division and level with entries; entries and lineup version snapshotted). Check-in (pending, checked in, withdrawn, absent) with history, kept separate from eligibility and clearance. One race clock per race reusing the 009 timer (timestamps, heartbeats, gaps). One-tap capture per athlete per checkpoint (1–4 km, finish), never overwritten; captures after a gap flagged; manual → reviewed; corrections and voids keep the original, the reason and the coach. Execution rows compare cumulative plan (from the race strategy) with observed, missing never estimated. Observations (tags, note, coach, time). Observed team places → provisional points and 1–5 gap. Staff assignments. Reconciliation checklist; closing needs all six and a stopped clock, then locks the race. Separate IndexedDB `eos-xc-raceday`.
- `/competition/live/`: open race day from Competition Command in one action; race switcher; tabs Check-in, Timing, Briefing, Execution, Observations, Team, Staff, Reconcile. Timing: large clock, two-tap stop, reset only before any capture, checkpoint chips with counts, Capture buttons per athlete (captured athletes drop to the bottom), previous checkpoint shown on each row, tap a name for the race plan, tap a time to correct. Official results stay pending; sync is this device only until release 012.
- Live Competition is now an available workspace; only Post-Race Review (011-I) remains planned.
- Evidence: gates all pass (unit 119/119); live competition acceptance 57/57; regression competition 96/96, Live Practice 67/67, 007R 59/59, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.

## 011-I — Intelligence shell, Decision Center, Outcomes, Post-Race Review

- **Coaching Intelligence** (`/intelligence/`): placeholder findings from stated review rules (`lib/intelligence/findings.ts`: sessions completed < 80% → Investigate; pace adherence < 70% → Monitor; latest 5K is best and ≥ 45 s faster than first → Positive; attending athletes with no running record in a Live Practice session → Evidence gap). Each finding carries rule, evidence values with source, limitations and as-of date; no scores, causes or diagnoses. Priority queue by classification, evidence in one action, “Investigate” in one action. Adaptation Review, Capacity Intelligence and Performance Discrepancies are labeled as connecting to the XC Intelligence platform (not integrated, per the founder).
- **Training Response** (`/intelligence/training-response/`): original / effective / actual from Live Practice sessions on this device, original and effective completion, eight dimensions kept separate; says so when there are no records.
- **Decision Center** (`/intelligence/decisions/`): new `decision` record kind under the shared lifecycle (head-coach authorization). Keeps the finding and its evidence as it stood, disposition (maintain, monitor, investigate, adjust, refer), rationale, review checkpoint; “adjust” requires a deterministic dosage preview (volume, work, recovery, main set, work-to-rest, volume change; CTP-006 fixture 5×1000 @4:15/90 s → 4×1000/60 s = 4,000 m, 17:00, 3:00, 20:00, −20%). Authorizing changes no prescription; adjustments go through Athlete & Group Programming.
- **Decision Outcomes** (`/intelligence/outcomes/`): `outcome` record kind; observation → decision → intervention → outcome, attribution “uncertain” by default (“supported” warns).
- **Post-Race Review** (`/competition/post-race/`): results from race-day finish captures (manual / reviewed / corrected; official pending; verified 0), reported personal bests (faster than recorded best only), did not start / no finish recorded kept distinct, execution against plan, observations, and a `raceReport` draft filled from the records (not sent). Result rows open a new decision. All twelve Competition workspaces are now available.
- `PLANNED_WORKSPACES.intelligence` is empty; 007R N2 now checks Coaching Intelligence; competition CC4 expects 12 available.
- Note: UX-007.11’s illustrative work-to-rest ratios (2.83:1, 4.25:1) do not match its own durations; the app computes them (3.54:1, 5.67:1).
- Evidence: gates all pass (unit 124/124); intelligence acceptance 43/43; regression live competition 57/57, competition 96/96, Live Practice 67/67, 007R 59/59, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.

## 011-O.4 — Operations frame, Equipment & Inventory (TA-005), Travel & Logistics (TA-006) — review build on branch `011-ops`

- **Operations frame** (`/operations/`): the 15 TA areas in 6 groups beside the page on desktop, an “Operations area” menu on phones (global mobile bar kept, founder decision 16 Dec). Equipment and Travel are built; Competition Management links to Competition (TA-007 extends Competition, founder decision); the other 12 show “Planned · TA-0xx” and are not links. `PLANNED_WORKSPACES.operations` is empty; 007R N2 now checks the Operations frame.
- **Equipment & Inventory** (`/operations/equipment/`, `lib/operations/equipment.ts`): 15 fictional items. Availability is derived from recorded states (retired, safety hold, inspection overdue/failed/unknown where required, in service, unserviceable, unknown custody; units = total − unusable − checked out). Check-out and return (a return never lifts a hold; inspection-required items go to “due”; damaged units become unusable), inspections, safety holds (only the head coach releases, with evidence), maintenance, history. Uniform stock, issue and return, order planner (planning estimate). Reservations with setup/breakdown windows and conflict blocking. Physical count (uncounted stays pending; only the head coach applies; each adjustment logged “Expected X, counted Y”). Replacement forecast in whole cents.
- **Travel & Logistics** (`/operations/travel/`, `lib/operations/travel.ts`): trips from the season plan’s competitions, athletes proposed from the meet’s lineup. Lifecycle draft → planning → approval review → authorized → preparation → active → returned → reconciliation → closed (or cancelled, head coach only). Approval review needs a selected athlete; only the head coach authorizes; outstanding approvals become recorded conditions; closing needs packed equipment returned and exceptions resolved. Selection, permission and seat kept separate; vehicles and capacity with athletes-first seat filling; departure planner (manual estimates); lodging minimum rooms (no room assignments kept); budget in whole cents (Team Finance TA-004 planned); equipment packed from Equipment records (unavailable items cannot be packed); travel-day checkpoints (no record = expected, exceptions need a note); exceptions log. Preparation dimensions are not combined into a score.
- New browser-only store `eos-xc-operations` (books, trips). Nothing is booked, paid, tracked or sent.
- Evidence: gates all pass (unit 138/138); operations acceptance 120/120 (incl. axe WCAG 2.2 AA, no sideways scroll, 44 px controls at 390/1440 px light and dark, phone area menu); regression 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Live Practice 67/67, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: the branch is not merged; `main` stays at 7a597ad.

## 011-O.1 — Operations Home (TA-001) — review build on branch `011-ops`

- **Operations Home** (`/operations/`, `lib/operations/home.ts`). Team context (All teams / Girls XC / Boys XC) and season.
- **Organizational readiness:** 13 independent dimensions, each verified ÷ applicable with its own units. "Not applicable" at zero; never averaged. Four come from records:
  - equipment assignments (unreturned uniform issues ÷ rostered athletes in context)
  - equipment inspections (current ÷ inspection-required)
  - competition preparation (authorized lineups ÷ dated upcoming meet × team)
  - travel preparation (authorized-or-later ÷ upcoming trips)
- The other nine show "Not connected · TA-0xx", never zero. Each dimension shows how it is counted. The TA-001 §8.2 completion calculator is included.
- **Operations priorities:** six levels (immediate, due soon, upcoming, recommended, informational, verification needed), each item carrying its stated rule. Sources:
  - holds, overdue returns, inspections, maintenance and open counts
  - trips: exceptions, not authorized, conditions, seats, reconciliation
  - meets within 30 days: lineups not authorized, no trip, undated meets
- **Owners and acknowledgment:** the owner is the area's assigned coach, except head-coach authority items. Acknowledgment is per coach, persists, and changes no record or priority.
- **Staff responsibilities:** areas (Equipment, Travel, Competition preparation) are assigned by the head coach and accepted by the assignee. Assignment grants no access.
- **Briefs and calendar:** daily and weekly briefs are built from the same priorities. The 45-day operations calendar draws on meets, trips, reservations and expected returns.
- **Preseason checklist (TA-001 §12):** ticking records who ticked an item, not verification.
- **Storage:** new `home` book in `eos-xc-operations`.
- **Evidence:**
  - Gates all pass (unit 146/146).
  - Operations acceptance 140/140, including Home checks and the axe/overflow/44 px sweep at 390/1440 light/dark.
  - Regression: 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Live Practice 67/67, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- **Rollback:** not merged; `main` stays at 7a597ad.

## 011-O.2 — Registration & Compliance (TA-002), Physicals & Clearance (TA-003) — review build on branch `011-ops`

### Registration & Compliance

- Page: `/operations/registration/`; logic in `lib/operations/registration.ts`.
- **Requirements:** 8 fictional, configurable requirements. Each records its identity, version, family, source, applicability (new, returning or transfer athlete; guardian-policy and team-trip flags), evidence, verification authority, deadline, validity and consequence.
- **Obligations:** one per athlete per applicable requirement. Each is in one of 11 independent states and is never collapsed into an overall compliance label. Verified evidence past its validity reads Expired.
- **Workspaces:**
  - Team compliance matrix with filters.
  - Athlete profile with progress recording.
  - Six authorization domains, judged separately, with "Not held in EOS" where EOS has no data. EOS never determines eligibility.
  - Review queue: start review, verify, return or mark conflicting. Only the head coach records a disposition (a stand-in for the verification authority); a note is required to return. No bulk verification and no documents.
  - Exceptions: a reason is required. The head coach decides with a recorded basis. Approval waives the obligation and keeps the requirement.
  - Requirement library and applicability explorer.

### Physicals & Clearance

- Page: `/operations/clearance/`; logic in `lib/operations/clearance.ts`.
- **What is held:** published participation status only. No diagnosis, clinical detail or document.
- **Independent domains:** documentation, determination, evidence quality, practice and competition scope, restrictions.
- **Participation:** missing, submitted, expired, stale or pending evidence is Unresolved, never clear. Running-prohibited and competition restrictions read Not authorized.
- **Physicals:**
  - Verified only from submitted documentation, with the authority and its reference.
  - The expiration recorded by the authority cannot be edited, only superseded by a new physical.
  - Renewal windows are 90/60/45/30/14/7 days; the calculator does date arithmetic only.
- **Restrictions:** recorded as published by the authority. They are lifted only with an authority and a reference; a review date never lifts one. Lifted restrictions are kept.
- **Delegated scope:** assistant coaches see clearance only for their groups (Girls G3/G4).

### Changes elsewhere

- **Live Practice:** attendance now shows a pre-practice participation review (TA-003 §12) for coaches in scope. Each flag gives a reason without clinical detail (for example "Unresolved: physical expired" or "Not authorized: No running or competition"). Outside the coach's scope it states that instead. Flag text stays in body ink colour, so excused rows keep their contrast.
- **Operations Home:**
  - Registration and Athletic clearance are now connected readiness dimensions. Administrative compliance now maps to TA-013.
  - Registration priorities: review queue, exceptions, expired, open obligations before the deadline.
  - Clearance priorities: expired, expiring within 30 days, unverified documentation, restriction review dates passed, active restrictions. These are counts only, with no athlete names.
  - Areas Registration and Clearance are added to staff responsibilities; older saved home books are normalized.
- Operations frame: 6 areas built, 9 planned.

### Evidence and rollback

- Gates all pass (unit 156/156).
- Operations acceptance 216/216, including the axe/overflow/44 px sweep on 10 new screens at 390 and 1440 px in light and dark.
- Regression: Live Practice 67/67, 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 7a597ad.

## 011-O.3 — Team Finance & Budget (TA-004) — review build on branch `011-ops`

- **Team Finance** (`/operations/finance/`, `lib/operations/finance.ts`). Money is whole cents throughout, and EOS moves no money.
- **Budget:**
  - Season budget with 8 categories and a contingency percentage.
  - Versions are kept: an amendment is a new draft and needs a justification before review.
  - The head coach records the financial authority's approval with a reference. The earlier approved version is then superseded and kept.
- **Calculations (TA-004 §20.2):**
  - Consumption = actual (incurred, paid, reconciled) + committed (approved, committed), counted once as a commitment is incurred.
  - Uncommitted allocation, and utilization (Not applicable with no approved budget).
  - Requests awaiting approval and estimates are shown but not consumed.
- **Expenses and purchasing:**
  - Requests route by fictional limits: head coach up to $500, director up to $5,000, then finance.
  - Self-approval is refused.
  - Director decisions are recorded with a reference.
  - Expenses move committed → incurred → paid → reconciled; paid and reconciled need a reference.
  - Incurred expenses cannot be cancelled.
  - Trip budgets from Travel & Logistics come in as estimates, replaced per trip.
- **Revenue:** expected, pledged, received, reconciled, refunded and disputed amounts stay separate (a pledge is not received money), and restricted funds are tracked.
- **Fees and accounts:**
  - Season dues and uniform package fees.
  - Athlete accounts show assessed, approved assistance, payments/credits/refunds and outstanding. Collection rate is Not applicable at zero.
  - Individual accounts are for the head coach only. Entries need a source reference and cannot exceed the balance; refunds cannot exceed payments.
  - Assistance shows only as "adjusted". Assistant coaches see team totals only.
- **Forecast laboratory:** conservative, base and optimistic scenarios.
- **Reconciliation explorer:** amounts agreeing alone are not identity.
- **Access table:** payment credentials are never stored.
- **Operations Home:**
  - "Financial obligations" is now a connected readiness dimension (athletes with fees settled ÷ athletes with a net assessment).
  - Finance priorities: category over allocation, requests awaiting approval, director decisions, submitted budget, fees due with balances. Totals only, with no names or balances.
  - Finance area added to staff responsibilities.
- **Operations frame:** 7 areas built, 8 planned.
- **Fix:** checkbox labels now wrap (the reconciliation label overflowed); the acknowledgment labels on the priority board stay unwrapped.
- Evidence: gates all pass (unit 166/166); operations acceptance 268/268 (finance checks plus the axe/overflow/44 px sweep on the 7 finance screens at 390/1440 light/dark); regression Live Practice 67/67, 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 7a597ad. The approved Operations plan (011-O.1 to O.4, TA-001 to TA-006) is complete on this branch.

## 011-TA.1 — Staff & Credential Management (TA-010) — review build on branch `011-ta`

- **Staff & Credentials** (`/operations/staff/`, `lib/operations/staff.ts`). Seven fictional staff: Head Coach, Assistant Coach, a volunteer coach, a strength coach (contractor), an external athletic trainer, a team administrator and a pending district driver.
- **Professional profile:** keeps TA-010's seven dimensions apart (identity, relationship, engagement, qualifications, responsibility, delegated authority, system permissions). There is no suitability or readiness score.
- **Credentials:**
  - Evidence, verification and validity are kept separate. Validity is Current, Approaching (60 days), Expired or Unknown.
  - No expiration means Unknown unless a no-expiry rule is recorded with its reference.
  - Verification needs the source that was checked. Nobody verifies their own credential, and only the head coach records verification here.
  - Renewal steps never extend validity.
- **Role qualification matrix:** fictional, configurable requirements. A requirement is satisfied only by a verified, current credential.
- **Screening:** disposition, authority and review date only, visible to the head coach only. No reports or details are held, and EOS makes no suitability decision.
- **Responsibilities:** groups supervised and backup coverage, assigned by the head coach only. Roles that don't supervise are refused.
- **Practice coverage:**
  - Per-group ratio against a planning target, which is stated as a scenario, not a safety standard.
  - Concurrent load per coach (the head coach supervises 24 athletes at once).
  - A conflict checker with a transition allowance.
- **Delegations:**
  - Head coach only, never to oneself, only to active staff, at most 30 days.
  - Practice supervision needs a current, verified emergency-preparation credential.
  - Reserved authority can't be delegated (trip, lineup, hold release, finance, clinical).
  - A revocation needs a reason and is kept in the history.
- **Onboarding checklist.**
- **Access table.**
- **Operations Home:**
  - Staff credentials is now a connected readiness dimension.
  - Staff priorities: expired or expiring required credentials, credentials awaiting verification, screening not current (a count only, with no names), groups without a backup.
  - Staff area added to responsibilities.
- **Operations frame:** 8 areas built, 7 planned. "Staff Management" is renamed "Staff & Credentials".
- **Fix:** priority rows now wrap on phones.
- Evidence: gates all pass (unit 174/174); operations acceptance 321/321 (staff checks plus the axe/overflow/44 px sweep on 7 staff screens at 390/1440 light/dark); regression Live Practice 67/67, 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.2 — Facilities & Scheduling (TA-011) — review build on branch `011-ta`

- **Scope:** Facilities & Scheduling (`/operations/facilities/`, `lib/operations/facilities.ts`). Team-facing coordination only; it is not a facility operations system.
- **Facilities (fictional):** campus track (full track, lanes 1–4, lanes 5–8), park trail loops (5K course, 1K grass loop), performance center and indoor fieldhouse.
- **Facility records:** each keeps its owner, approving authority, hours, access and accessibility.
- **Spaces:** each lists suitable activities and the facility authority's recorded limit.
- **Independent dimensions:** facility identity, operating status, reservation, suitability, capacity, notices and observed use are kept separate. A confirmed reservation does not make a facility open, safe or suitable.
- **Conflicts** (same day):
  - Temporal and hierarchical (a whole space against its parts; neighbouring parts don't conflict).
  - Transition allowance (15 min).
  - Closure or limited notice, and unknown operating status.
  - Activity suitability, and above the authority limit.
- **Requests:**
  - Drafts can be made for one date or a weekly series (one draft per day, so single dates can be cancelled).
  - The coach records "sent to authority". EOS never submits a request.
  - Only the head coach records a confirmation, decline or waitlist, and only with the authority's reference.
  - Cancellation needs a reason, and history is kept.
  - Observed use is recorded separately from the reservation.
- **Disruptions:**
  - Authority notices (weather, closure, limited, maintenance) with dates.
  - Affected sessions are listed, with a 7-item alternative review checklist (not proof of suitability).
  - Release needs the authority and a reference (head coach). EOS never declares an all-clear.
  - Workout changes are routed to the coach.
- **Planners:** capacity (most restrictive limit, waves) and weekly utilization (confirmed vs observed vs requested).
- **Access table:** keys and codes are never held.
- **Operations Home:**
  - Facility preparation is connected: sessions in the next 14 days confirmed ÷ upcoming.
  - Facility priorities: sessions affected by a notice, scheduling conflicts, requests awaiting the authority, unsent drafts.
  - Facilities area added to responsibilities.
- **Operations frame:** 9 areas built, 6 planned.
- **Fix:** cancelled rows keep their contrast; they now use a neutral side bar instead of fading.
- Evidence: gates all pass (unit 181/181); operations acceptance 366/366 (facility checks plus the axe/overflow/44 px sweep on 6 facility screens at 390/1440 light/dark); regression Live Practice 67/67, 007R 59/59, intelligence 43/43, live competition 57/57, competition 96/96, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.3 — Competition & Meet Operations (TA-007), extending Competition — review build on branch `011-ta`

- **New Competition workspace:** Meet Operations (`/competition/meet-operations/`, `lib/competition/meetops.ts`). Competition now has 13 workspaces (competition CC4 updated). Cross country only, per the founder ruling.
- **Registration and entries:**
  - Meet registration (not started → preparing → submitted with evidence → organizer confirmation recorded by the head coach with a reference) is kept separate from athlete entries.
  - Entries follow the authorized lineups as drafts. A draft is dropped if the athlete leaves the lineup, but a submitted or accepted entry is kept as "revision pending".
  - Drafts are prepared, then recorded as submitted with evidence. A submitted entry is never accepted until the head coach records the organizer's disposition (accepted or waitlisted) with a reference.
- **Participation review (TA-007 §14):** five dependencies per entered athlete, each from its own record:
  - Registration (TA-002)
  - Medical competition status (TA-003)
  - Organizer acceptance
  - Travel (TA-006: selected, permission recorded, trip authorized)
  - Lineup authorization
  
  They are never combined, a fee balance is never a dependency, and the review grants nothing.
- **Scratches and substitutions:**
  - Proposed → head-coach approved → submitted with evidence → organizer acknowledged or declined, with a reference.
  - The original entry is kept as scratched and the substitute is recorded as accepted. A sync never marks an acknowledged substitute for revision.
  - A substitute whose competition status is a published prohibition is refused.
- **Results reconciliation:**
  - Versioned results: provisional timing, organizer published, official correction (only after a published result), disputed. The head coach records them with a source.
  - Results are reconciled against race-day finishes from Live Competition: matched within 1 s, differs, pending, disputed, no coach record.
  - A missing result is never read as DNS.
- **Costs and closeout:**
  - Entry and team fee estimate. If the meet's trip budget already carries entry fees, the screen warns instead of offering an import into Team Finance (source `meet:<id>`), so nothing is double-counted.
  - Closeout checklist: entries, results, travel, equipment and finance are derived from the records; participation, communication (planned) and handoff are ticked.
  - Closeout is recorded with any open items kept listed.
- **Operations Home:** meet priorities (registration within 14 days of the deadline, entries awaiting the organizer, scratches in progress, disputed results).
- **Organizer actions are recorded, never performed.** Storage: `meetops` book in `eos-xc-operations`.
- Evidence: gates all pass (unit 190/190); operations acceptance 393/393 (23 Meet Operations checks plus its axe/overflow/44 px sweep at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.4 — Meet Hosting & Event Operations (TA-008), cross country — review build on branch `011-ta`

- **New screen:** Meet Hosting (`/operations/meet-hosting/`, `lib/operations/hosting.ts`). The team hosts a fictional XC invitational on the park 5K course, with four races and seven fictional schools.
- **Command center:** the 16 TA-008 §5.1 dimensions, each with its own measure. Equipment, staff, scoring and communications point to their own areas. There is no overall score.
- **Configuration:**
  - 12-phase lifecycle. Leaving authorization needs the hosting approval, sanction and permit recorded. Leaving configuration needs the course approved. Leaving the opening review needs the emergency plan, medical and timing references.
  - Approvals are recorded by the head coach with references; EOS never seeks or grants them.
  - Course versions: a change creates a new version needing approval, and approval needs the measured distance and its evidence. Earlier versions are kept.
  - Race schedule check: a start must clear the previous race's planned occupancy plus the course reset.
- **Teams and entries:**
  - Fictional team registrations; the head coach records the disposition. Accepting a team is refused if it would exceed a race's planned entry capacity.
  - Team check-in.
  - The organizer never sees a team's internal records.
- **Officials and volunteers:** officials' qualification, assignment, acceptance and presence are kept separate, and an official without a verified qualification cannot accept. Volunteer slots are slot planning only (TA-009 owns volunteers).
- **Venue and safety:**
  - Setup reviews (local notes, not inspections).
  - Disruption explorer.
  - Suspend, postpone, cancel and resume are recorded from the designated authority with a reference. EOS never issues an all-clear.
- **Event day:** races go scheduled → called → reporting → authorized to start (head coach) → in progress (actual start time required) → completed. A scheduled time never starts a race, and nothing advances while the event is suspended. Race cancellation needs the authority and reference.
- **Results and awards:**
  - Results go provisional (with a source) → official (head coach, with an authorizing reference) → corrections, with all versions kept. Duplicate bibs are refused.
  - Team scoring uses the simplified XC convention: five score, sixth and seventh displace, teams with fewer than five runners are unscored, ties break on the sixth runner.
  - Awards come only from official results.
- **Event finance:** budget scenario in whole cents (revenue, expenses, balance, margin) and break-even attendance. Team Finance governs.
- **Operations Home:** hosting priorities (approvals and references outstanding, team registrations awaiting disposition, schedule conflicts, unverified officials, uncovered volunteer slots). Hosting area added to responsibilities.
- **Operations frame:** 10 areas built, 5 planned.
- Evidence: gates all pass (unit 200/200); operations acceptance 451/451 (26 hosting checks plus the axe/overflow/44 px sweep on 8 hosting screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.5 — Volunteers & Family Support (TA-009), coach and staff side — review build on branch `011-ta`

- **New screen:** Volunteers & Family Support (`/operations/volunteers/`, `lib/operations/volunteers.ts`). Coach and staff side only, per the founder ruling. Family actions (requests, acceptance) are recorded placeholders.
- **People:**
  - Eight fictional volunteers. Each is a person identity, and the authorized family relationship, volunteer status, organization (team or booster) and qualification dispositions are kept separate.
  - A parent is not automatically a volunteer, and an interested family member can't be assigned.
  - Volunteers see no athlete records, and screening appears only as a disposition.
- **Command center:** the 12 TA-009 §5.1 dimensions, each with its own measure. There is no composite score, commitment rating or leaderboard.
- **Opportunities:**
  - 10-step lifecycle plus cancel or postpone. Only the head coach authorizes publication. Orientation is always required.
  - A request reserves no slot.
  - Assigning (head coach only) checks active status, capacity, requirements and same-day shift conflicts (30-minute transition). Any gap becomes an exception for review, never an assignment.
  - Acceptance, check-in, completion (attended minutes minus breaks) and verification (head coach, never one's own) are separate steps.
  - An activity can't be reconciled while reported service is unverified.
  - Hosted-event crew gaps (TA-008) come in as draft opportunities, once per crew.
- **Meals and contributions:**
  - Meal quantity and budget planner, seeded from the pledged servings.
  - Contributions are recorded as pledged, received or declined. Money goes through Team Finance and equipment loans through Equipment & Inventory.
  - Dietary details are for authorized staff only.
  - Season support planner.
- **Planners:** demand forecast, shift conflict checker, service-hours scenario, coverage (people vs assignments).
- **Access table.**
- **Operations Home:**
  - Volunteer coverage is a connected dimension: filled slots ÷ required slots over the next 30 days.
  - Volunteer priorities: open slots within 14 days, requests to review, exceptions, service awaiting verification. These are counts and opportunities only, with no names or rankings.
  - Volunteers area added to responsibilities.
- **Operations frame:** 11 areas built, 4 planned (TA-001 settings, TA-012, TA-013, TA-014).
- Evidence: gates all pass (unit 209/209); operations acceptance 494/494 (19 volunteer checks plus the axe/overflow/44 px sweep on 6 volunteer screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.6 — Documents & Agreements (TA-013), coach and staff side — review build on branch `011-ta`

- **New screen:** Documents & Agreements (`/operations/documents/`, `lib/operations/documents.ts`), nine tabs. Coach and staff side only, per the founder ruling. Family submissions, signatures and consents are recorded placeholders; nothing is uploaded, signed, sent or verified outside the app.
- **Registry:**
  - Nine fictional document identities (EOS-DOC-…) with classification, sensitivity, owning authority and custodian. Renaming keeps the identity.
  - Versions move draft → review → authorized → published; the head coach authorizes and publishes, publishing supersedes the earlier version, and published versions never change. Existing instances keep the version they were requested on.
- **Requirements:** a requirement exists apart from its evidence, with its source authority, contributor, verifier, due date, validity (days, no expiry, or not established) and dependent activity. A draft requests nothing; publishing (head coach) resolves the named people into instances. Notices are left to TA-012.
- **Review & verification:**
  - Submission, completeness, verification and acceptance are separate steps, with prior evidence kept on resubmission.
  - Verification records method, scope and limitations; the person who recorded a submission does not verify it. Clinical and issuer evidence needs the authorized source's reference: a coach never verifies clinical evidence.
  - Acceptance needs verified evidence and the originating authority's reference (head coach as stand-in), and clears no one to participate.
  - Correction, dispute, rejection and exemption (a separate authorized disposition, never acceptance) keep history. Restricted evidence shows count and status only.
- **Agreements:** signing authority is verified apart from role; unverified signers are refused; sequential order is enforced; signatures bind the version. Complete signatures are not effective: every condition plus a recorded disposition is required. Amendments create a new version to re-sign while the original keeps its signatures. EOS does not determine enforceability.
- **Consent and family authority:** consent is purpose-specific (participation never covers media, research, NIL or health sharing) and granting needs verified grantor authority. Withdrawals list dependent activities and need a recorded review. A family relationship grants none of the four capabilities (access, signing, consent, contribution) by itself. Age transitions use the organization's configured review age (sample 18) and are reviewed, never transferred automatically.
- **Forms:** draft form builder (add, reorder, remove; a field others depend on can't be removed), conditional preview where hidden fields keep no answers, required-field check, inspectable draft definition. Signature and consent fields are governed workflows, not checkboxes.
- **Lifecycle & records:** expiry list with renewals that never extend the current validity; renewal, version-impact and review-capacity planners; retention needs a verified policy, a legal hold overrides archive and disposition, and disposition records an authorization without deleting anything.
- **Command center:** portfolio counts and the 14 TA-013 §6.1 dimensions, never combined into a score; activities waiting on documents.
- **Operations Home:** Administrative compliance is now a connected dimension (accepted ÷ applicable athlete requirements in team context). Document priorities: submissions outstanding near due dates, corrections, review queue, expiries within 30 days, agreements awaiting disposition, unreviewed consent withdrawals. Documents area added to responsibilities.
- **Operations frame:** 12 areas built, 3 planned (TA-001 settings, TA-012, TA-014).
- Evidence: gates all pass (unit 221/221); operations acceptance 568/568 (38 document checks plus the axe/overflow/44 px sweep on 9 document screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.7 — Team Communication (TA-012), coach and staff side — review build on branch `011-ta`

- **New screen:** Team Communication (`/operations/communication/`, `lib/operations/communications.ts`), nine tabs. Coach and staff side only, per the founder ruling. Nothing is sent: no email, SMS or push provider is connected, and delivery evidence is entered by hand as simulated provider events. A message never changes the record it communicates.
- **Audiences:** resolved from relationships (team membership by group, verified family relationships, staff, individual selection), not contact lists. A guardian of two athletes is one person. Unverified relationships, inactive members and missing promotional consent are excluded with their reason. Publication resolves the audience again.
- **Messages:**
  - Draft → approval → publish or schedule. Only the head coach approves, publishes and schedules.
  - Approval binds the version, audience criteria and channels, and expires after 7 days from the planning date. Any material change makes a new version and the approval lapses.
  - Financial, registration and staff messages need a restricted review reference; emergency messages need the institutional authority reference (EOS is not an emergency authority).
  - Publication queues one dispatch per eligible recipient and channel (verified destination, consent and preference checked separately) and is not delivery.
  - Scheduled messages keep their time zone and are revalidated at dispatch: an expired approval or superseded source blocks them for review.
- **Delivery and acknowledgment:** provider accepted, delivered, failed, unknown and read are separate and recorded in order; unknown is never success. Retries are bounded (3) on the same dispatch record. Acknowledgments bind a recipient and version, duplicates are refused, and nonresponse is shown as pending, never refusal. Corrections are linked new drafts: queued dispatches are cancelled, delivered ones are not assumed recalled, prior acknowledgments stay.
- **Inbox:** only member conversations appear (the assistant does not see the restricted sports-medicine one); a new member sees no earlier history. Private adult-to-minor messaging is restricted until the head coach records a verified safeguarding policy, and then needs a verified guardian. Replies, assignment and resolution are recorded in EOS.
- **Campaigns:** each step is its own message with its own approval; promotional campaigns need separate consent.
- **Safety & preferences:** safeguarding policy, emergency coordination steps (no alert issued), per-person preferences by category and channel (future dispatches only), promotional and SMS consent kept separate.
- **Planners:** audience, recurring messages, SMS cost (whole cents; TA-004 keeps financial authority), delivery reconciliation (dispatches, not people), acknowledgment coverage.
- **Command center:** portfolio tiles and the 12 TA-012 §6.1 dimensions with their counting units; no composite or engagement score.
- **Operations Home:** Required communications is now connected (required acknowledgments received ÷ required). Communication priorities: messages awaiting approval, blocked or stale scheduled messages, delivery exceptions, conversations needing a response. Communication area added to responsibilities.
- **Operations frame:** 13 areas built, 2 planned (TA-001 settings, TA-014). Readiness has one planned dimension left (season closeout, TA-001).
- **Fixes found in testing:** conversation history and approval expiry first used the real clock, which conflicts with the fictional July 2027 snapshot; membership now records the post position at joining, and the approval window starts from the planning date.
- **Follow-up:** spacing under action rows before explanatory notes (CSS only); gates and the 313 functional Operations checks re-run and pass.
- **Tooling:** `OPS_SWEEP=0` skips the responsive sweep in `operations-acceptance.cjs` while iterating; release evidence runs the full suite.
- Evidence: gates all pass (unit 232/232); operations acceptance 631/631 (27 communication checks plus the axe/overflow/44 px sweep on 9 communication screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA.8 — Administrative & Operational Intelligence (TA-014), rules and placeholders — review build on branch `011-ta`

- **New screen:** Operational Intelligence (`/operations/intelligence/`, `lib/operations/opsintel.ts`), eight tabs. Rules over the TA-001 to TA-013 records only: no XC Intelligence connection, no model, no autonomous action. Nothing here changes an operational record.
- **Command brief:** open findings, time-sensitive findings, deadlines within 14 days, unresolved dependencies for the next competition, pending decisions. Counts, not a readiness score.
- **Readiness:** the 16 TA-014 §9.1 dimensions, each from its originating authority, with status confirmed, partially resolved, unresolved, restricted, unknown or not applicable. Unknown is never confirmed, a dimension with no measure and no finding stays unknown, clearance shows Restricted when an authorized restriction exists, and nothing is combined.
- **Findings & risks:** findings come from each area's priority rules (deduplicated) and keep their observation, rule, source, responsible authority, time dependency and uncertainty, with a link back. Acknowledging resolves nothing. Risk register with evidence required, explainable routing rules (restriction in effect, consequence, days to dependency, evidence basis), no probabilities; closing needs the head coach and history is kept.
- **Dependencies & deadlines:** nine preparation dependencies for the next competition (Season Opener) read from lineups, meet operations, Travel, Documents, Team Finance, Staff, Team Communication and Volunteers, with direction; added dependencies are refused if circular. Deadlines in the next 60 days keep their kind (submission, review, expiration, schedule, dependency) and source.
- **Decisions & war room:** recommendations for critical and time-sensitive findings with action, alternatives, responsible authority and validity. Head coach accepts, defers (reason) or rejects; execution records the originating workflow reference; the outcome is verified only when the originating condition is no longer observed. War-room workstreams per area with owners; review agenda (acknowledgment only).
- **Forecasting & scenarios:** critical path, season expenditure (cents), equipment allocation, workforce, facility overlap, transportation, season growth and travel alternatives, all reproducing the package examples; inputs validated. Saved scenarios stay apart from records; adoption or rejection needs the head coach and a reference.
- **Performance:** indicators from live records (requirement coverage, rework rate, delivery evidence, facility confirmation, volunteer coverage) with population and period; zero denominators are Not applicable; benchmarking notes throughput is not staff performance.
- **Operations frame:** 14 areas built; only Operations Settings (TA-001) remains planned.
- Evidence: gates all pass (unit 241/241); operations acceptance 686/686 (23 intelligence checks plus the axe/overflow/44 px sweep on 8 intelligence screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 994d49a.

## 011-TA15.A — Delegation and role scope (TA15-D091–D094, D020) — review build on branch `011-ta15`

- **Rule:** the head coach has every Operations area. An assistant coach works in an area only when the head coach assigns it on Operations Home (`lib/operations/delegation.ts`); delegation starts at assignment. Operations Home and Operational Intelligence stay open and show only delegated areas. Standard coaching (practice, athletes, lineups, Competition) is never gated; Meet Operations follows the Competition preparation assignment.
- **Shared acting coach:** "Acting as" is now one choice across Operations pages and Meet Operations (kept on this device), so a gate can't be sidestepped by changing page. Equipment and Travel no longer default to the assistant; every page starts as Head Coach.
- **Navigation:** areas not delegated show "Not delegated" and are not links; the phone menu marks them "(not delegated)". Opening one directly shows the Not delegated state with Acting as and a link to Operations Home, never the area's records.
- **Operations Home:** for the assistant, readiness measures, priorities and calendar items are limited to delegated areas, and a note counts what is withheld. Assigning an area updates open pages immediately. The assignment note now says an assistant works only in assigned areas.
- **Operational Intelligence:** findings, readiness, dependencies, deadlines, recommendations, war-room workstreams and indicators are limited to delegated areas, each with a withheld count.
- **Limit:** enforced by the app in this browser build; server-side authorization (TA15-D096) remains not executed.
- **Tests:** the Operations suite delegates the remaining areas to the assistant after the new checks, so existing "only the head coach" checks still test the same rules.
- Evidence: gates all pass (unit 246/246); operations acceptance 696/696 (10 delegation checks including the Not delegated state at 390 px with axe and overflow, plus the full sweep); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 50325d0.

## 011-TA15.B — Labels and states (TA15-D012, D018, D020, D106) — review build on branch `011-ta15`

- **Staff Management:** the TA-010 area is labelled "Staff Management" in navigation, page title, Home, Intelligence and Meet Hosting text; its address `/operations/staff/` is unchanged.
- **One set of states** (`components/operations/states.tsx`): nothing here, not delegated, some items not shown and out of date share one look, and each says why and what to do. The Not delegated screen, the withheld-items notes on Operations Home and Operational Intelligence, and the empty views in the Documents review queue, Communication inbox and Intelligence findings now use it.
- **Out of date** (`lib/operations/sync.ts`): when another tab or window saves an Operations record, open Operations pages show "This view may be out of date" with Refresh. A tab's own saves, and first-time sample seeding, do not trigger it.
- **Assistant note:** acting as the assistant in a delegated area shows that head-coach actions appear but cannot be used, so disabled controls are explained.
- **Return links** (`lib/operations/links.ts`): links from Operations Home priorities and calendar, and "Open in …" from an Intelligence finding, carry the view they came from; the destination shows "Back to Operations Home" or "Back to Operational Intelligence". Only in-app Operations and Competition paths are accepted. Filters now live in the address (Documents review status, requirement and open document; Intelligence classification and finding; Communication inbox view and conversation), so going back, or reloading, restores them.
- **Build fix:** the return link reads the address inside its own Suspense boundary, so pages without one still prerender.
- Evidence: gates all pass (unit 249/249); operations acceptance 709/709 (13 new checks, including the back link, out-of-date and empty states at 390 px with axe and overflow, plus the full sweep); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 50325d0.

## 011-TA15.C — Shared tools (TA15-D014, D016, D031–D064) — review build on branch `011-ta15`

- **Quick access:** every Operations page has a tools bar: Action Center, Calendar, Inbox, Workflows and Search (`/operations/actions|calendar|inbox|workflows|search/`). The tools read the area records through one loader (`components/operations/input.tsx`), keep only their own coordination records (a new `tools` book: action states, read and acknowledged marks, workflows), and change no area record.
- **Action Center** (`lib/operations/tools.ts`): one action per source condition, keyed by area and condition, so nothing is duplicated and nothing is stored until someone acts. States open, in progress, blocked, in review, completed and cancelled; acknowledge, request review, snooze (not immediate items, not past the due date), assign and cancel (head coach), reopen. A block names its area and that area's owner. Completion needs evidence and verifies nothing: a completed action whose condition the area still reports says "Completed, not verified". Actions whose source condition disappears stay until someone closes them.
- **Operational Calendar:** meets, trips, facility reservations, equipment reservations, volunteer shifts, document due dates, scheduled messages and the hosted meet, each with its source, Eastern time and status (proposed, tentative, confirmed, changed, cancelled). List (45 days) and week views with the view and week in the address. Collisions are the same resource at overlapping times; nothing is cancelled. Reminders and export are not connected.
- **Operational Inbox:** conversations you belong to, time-sensitive alerts, review requests and workflow steps, one entry per underlying record. Read, acknowledged and resolved are separate; opening marks read; only the source area resolves. Filters by category, severity, read state and owner, in the address.
- **Workflow Center:** Season rollover v1.0 (head coach; impact preview of what carries forward and what never does; review requests to each area owner; no record changes) and Renewal exception v1.0 (started from accepted evidence expiring within 30 days with no renewal). One workflow per template and source. Prerequisites are checked against the source records; if unmet the step needs manual intervention and can be retried. Step reassignment and due-date changes (head coach) are recorded. Starting a workflow opens it.
- **Search:** names, titles and states only, grouped by source, within delegated areas; no clinical, financial, contact or document content. Results carry a return link.
- **Return links** are labelled for each tool ("Back to Search", "Back to Action Center" and so on).
- **Delegation:** every tool shows only the acting coach's delegated areas with a withheld count; assigning, cancelling, rollover and step changes are the head coach's.
- Evidence: gates all pass (unit 258/258); operations acceptance 755/755 (22 tool checks plus the full sweep, now including six tool screens at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 50325d0.

## 011-TA15.D — Mobile Operations tabs and shared context (TA15-D011, D015, D021–D024) — review build on branch `011-ta15`

- **Tabs:** at 900 px and below, Operations shows five tabs at the top of its content: Home, Teams, Calendar (Operational Calendar), Tasks (Action Center) and More. They replace the Operations area menu, per the founder's 17 Dec 2026 ruling; the app's global bar stays (D011). On desktop the tabs are hidden and the grouped area menu and tools bar remain; on phones the tools bar is hidden because the tabs and More cover it.
- **More** (`/operations/more/`): every shared tool and every Operations area, with the same Not delegated and Planned states as the desktop menu.
- **Teams** (`/operations/teams/`): an explicit team (All teams, Girls XC, Boys XC, with athlete and group counts) and season (2027, current; no earlier seasons exist in this build, and an archived season would open read-only). The choice is shared across Operations (`components/operations/context.tsx`), kept on this device, and shown on every Operations page as a chip linking back to Teams. Operations Home and Operational Intelligence now follow it instead of keeping their own selection; it changes no record.
- **Tests:** the phone menu check (M) now checks the tabs and More; the Not delegated phone check counts areas marked in More; the 44 px sweep includes the tabs; Teams and More join the sweep. IN5 resets the team context afterwards, since it is now shared.
- Evidence: gates all pass (unit 258/258); operations acceptance 772/772 (9 tab and context checks plus the full sweep, now including Teams and More at 390/1440 light/dark); regression Competition 96/96, Live Competition 57/57, Live Practice 67/67, 007R 59/59, intelligence 43/43, Workout 35/35, Practice & Week 66/66, Season 50/50, Calendar 42/42, Programming 50/50.
- Rollback: not merged; `main` stays at 50325d0.
