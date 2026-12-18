# EEF-007R acceptance record — release candidate 007R-rc1

Audit and plan: EEF-CTP-001 (approved 9 Dec 2026). Phase 4 visual fidelity approved 10 Dec 2026.
Disposition: **accepted by the founder on 10 Dec 2026.** Deployed by the founder to Netlify from GitHub
(`kdmoultrie/eos-xc-coach`, branch `main`); Claude performed no deployment.

## Founder rulings applied

| Date | Ruling |
| --- | --- |
| 9 Dec 2026 | Phases 1–3 approved |
| 9 Dec 2026 | Visual target: dark teal family VR-001–005, in both dark and light modes |
| 9 Dec 2026 | Remove Tailwind (B-07) |
| 9 Dec 2026 | B-09 light accent fixed to pass WCAG AA; B-15 CTP-006 calculations included in 007R |
| 9 Dec 2026 | Coach Home follows VR-005; profile radar keeps the six recorded measures |
| 10 Dec 2026 | Phase 4 approved: Coach Home, Profile, Directory styling, listed omissions and deferrals |
| 10 Dec 2026 | Founder checked the Netlify build on desktop and phone; 007R-rc1 accepted |

## Work packages

| Package | Result |
| --- | --- |
| 007R.01 Tokens and typography | Single token stylesheet; light accent #07746F. System fonts (licensed face deferred). |
| 007R.02 Assets | Existing synthetic assets only; 47 portraits pending. |
| 007R.03 Navigation | Seven destinations with routes, `aria-current`, mobile Home/Athletes/Live/Plan/More with one More sheet. |
| 007R.04 Coach Home | Rebuilt to VR-005 with honest data only; readiness shown as not established. |
| 007R.05 Directory | Cards and roster, URL-held search/group/view, review-queue filter, group-consistent names. |
| 007R.06 Profile | Rebuilt to VR-003; six recorded radar measures; PR callout; race results. |
| 007R.07 Data and tests | Typed domain, frozen fixtures, repository interface, CTP-006 module, 19 unit tests, browser acceptance. |

## Evidence at 007R-rc1

| Gate | Result |
| --- | --- |
| `npm ci`, typecheck, `tests/source-check.cjs`, build, `npm audit --omit=dev` | All exit 0; 0 vulnerabilities |
| Unit tests (`node --test`) | 19 pass, 0 fail |
| ESLint, Prettier | Clean |
| Browser acceptance (59 checks) | 59 pass |
| axe-core WCAG 2.2 AA, 12 views (Home, Directory, Profile × 390/1440 × light/dark) | 0 violations |
| Horizontal overflow and 44 px touch targets at 320 px | Pass |
| Network | No runtime requests leave the site; build telemetry disabled on Netlify |

Founder check: the Netlify build on a phone. Not yet verified: Safari and Edge on desktop, screen readers,
field performance (LCP/INP/CLS). Evidence logs and screenshots are in the evidence package delivered with this release.

## Release 008 — Planning & Programming (accepted)

Accepted by the founder on 10 Dec 2026 after review of the live Netlify site (main 9086d8a).

- Slices: 008.1 engine, 008.2 Workout Builder, 008.3 Practice Builder and Weekly Planner, 008.4 Dashboard, Season Planner, Phase & Block Builder, 008.4.1 Programming Calendar (18 approved tests), 008.5 Athlete & Group Programming, Program Templates, Program Library.
- Founder rulings recorded in the 008 plan doc: dark teal / light green themes; browser-only fictional records until release 012 with review-only authorization; 2027 season fixture (summer base May 31–Aug 1, season Aug 2–Nov 7); 06.14 tests approved; coach-entered strength/plyometric/recovery amounts; adjustments by the head coach or assistants for their own groups.
- Evidence at acceptance: gates pass; unit 81/81; 007R 59/59; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50.
- Held: 06.08, 06.12 (release 011 data); 06.09–06.11 (approved exercise content).

## Releases 009 and 011 — Live Coaching, Competition, Intelligence shell (accepted)

Accepted by the founder on 15 Dec 2026 after review of the live Netlify site (main f9b9958).

- Slices: 009.1 execution engine, 009.2 Live Practice Command, 009.3 timing, live adjustment, practice components and closeout; 011-C.1 Competition Command, UX-008 calendar, Meet Preparation, Lineup Builder; 011-C.2 Race Intelligence, Race Strategy, Course, Benchmarks, Team Scoring, Championship; 011-C.3 Live Competition; 011-I Coaching Intelligence placeholders, Training Response, Decision Center, Decision Outcomes, Post-Race Review.
- Founder rulings recorded in the 009/011 plan doc: build order 009 → 011-C → 011-I (release 010 later); keep current sample paces (Girls G3 5:45/mi); use the UX-008 meets (weeks 13, 15, 18, 20, 22, 23); merge only after all additions were built. Training Intelligence uses placeholders; the live XC Intelligence platform (Supabase/Netlify) is not integrated.
- Evidence at acceptance: gates pass; unit 124/124; Intelligence 43/43; Live Competition 57/57; Competition 96/96; Live Practice 67/67; 007R 59/59; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50.
- Open: Purposes for five meets not recorded; qualification status fixed at Unconfirmed; multi-device sync and official results await release 012; no field test of race-day timing yet.

## Release 011-O — Operations O.1 to O.4 (TA-001 to TA-006), merged

Merged to main (a09940a) on 16 Dec 2026 on the founder's decision "Merge O.1 to O.4 now".

- Slices: 011-O.4 Operations frame, Equipment & Inventory (TA-005), Travel & Logistics (TA-006); 011-O.1 Operations Home (TA-001); 011-O.2 Registration & Compliance (TA-002), Physicals & Clearance (TA-003) with the Live Practice participation review; 011-O.3 Team Finance (TA-004).
- Founder rulings (Operations plan doc): review build with fictional, browser-only records; TA-007 extends Competition; global mobile bar kept with an Operations area menu; proceed through O.1 to O.3.
- Evidence at merge: gates pass; unit 166/166; Operations 268/268; Live Practice 67/67; 007R 59/59; Intelligence 43/43; Live Competition 57/57; Competition 96/96; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50.
- Not yet recorded: a separate founder acceptance after reviewing the live site.

### Rulings for TA-007 to TA-014 (16 Dec 2026)

- Approved for a review build on the same terms, in this order: TA-010, TA-011, TA-007, TA-008, TA-009, TA-013, TA-012, TA-014.
- Coach and staff side only; family actions are placeholders; nothing is sent, signed or verified outside the app.
- Cross country only for TA-007 and TA-008.
- Built on a fresh branch; merged after acceptance.

## Release 011-TA — Operations TA.1 to TA.8 (TA-007 to TA-014), merged

Merged to main (fast-forward to 977f595) on 17 Dec 2026 on the founder's instruction "merge", after review of the `011-ta` branch reports.

- Slices: 011-TA.1 Staff & Credentials (TA-010); 011-TA.2 Facilities & Scheduling (TA-011); 011-TA.3 Meet Operations in Competition (TA-007); 011-TA.4 Meet Hosting (TA-008); 011-TA.5 Volunteers & Family Support (TA-009); 011-TA.6 Documents & Agreements (TA-013); 011-TA.7 Team Communication (TA-012, nothing sent); 011-TA.8 Administrative & Operational Intelligence (TA-014, rules and placeholders, no XC Intelligence connection).
- Terms (16 Dec rulings): fictional, browser-only records; coach and staff side only; cross country only for TA-007 and TA-008. TA-015 and the Team Administration consolidation were not received and are not built.
- Evidence at merge (011-TA.8, identical tree): gates pass; unit 241/241; Operations 686/686 (full sweep at 390/1440, light/dark); Competition 96/96; Live Competition 57/57; Live Practice 67/67; 007R 59/59; Intelligence 43/43; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50.
- Rollback: reset main to 994d49a (the merge was a fast-forward; tags 011-TA.1 to 011-TA.8 mark each slice).
- Open: Operations Settings (TA-001) is the only planned Operations area; the 011-TA.7 spacing follow-up was re-verified by gates and functional checks, not the visual sweep; a separate founder acceptance after reviewing the live site is not yet recorded.

## Release 011-TA15 — TA-015 alignment (slices A to D), merged

Merged to main (fast-forward to 9d5d81e) on 18 Dec 2026 on the founder's instruction "MERGE", after review of the `011-ta15` branch reports. The alignment plan was approved on 17 Dec 2026 with three rulings: plan before building; limit the Assistant Coach to assigned Operations areas (TA15-D092); follow the TA-015 mobile Operations tabs (TA15-D015), replacing the earlier area-menu ruling.

- Slices: 011-TA15.A delegation and role scope; 011-TA15.B labels and states ("Staff Management", shared empty, not delegated, not shown and out-of-date states, return links with filters in the address); 011-TA15.C shared tools (Action Center, Operational Calendar, Operational Inbox, Workflow Center, search); 011-TA15.D mobile Operations tabs and a shared team and season context.
- Terms: fictional, browser-only records; delegation is enforced by the app, not a server.
- Evidence at merge (011-TA15.D, identical tree): gates pass; unit 258/258; Operations 772/772 (full sweep at 390/1440, light/dark); Competition 96/96; Live Competition 57/57; Live Practice 67/67; 007R 59/59; Intelligence 43/43; Workout 35/35; Practice & Week 66/66; Season 50/50; Calendar 42/42; Programming 50/50.
- Not executed (cannot be in a browser-only build): server-side authorization (TA15-D096), real shared services and audit (D065–D070, D100), reminders and calendar export (D045, D050).
- Rollback: reset main to 50325d0 (fast-forward merge; tags 011-TA15.A to 011-TA15.D, local only, mark each slice).
- Open: Operations Settings (TA-001) remains planned; the consolidation package disposition and PE-005 remain the founder's; the 1,380 TA-001–014 decision texts are still missing; a founder acceptance after reviewing the live site is not yet recorded.

### 011-TA15 accepted

Accepted by the founder on 18 Dec 2026 at 17:35 (America/New_York), instruction "ACCEPT THIS RELEASE", for release 011-TA15 as merged at 9d5d81e (record 789c646). Evidence as listed above. The items listed there as not executed and open are unchanged by this acceptance. Local tag `011-TA15-accepted`.
