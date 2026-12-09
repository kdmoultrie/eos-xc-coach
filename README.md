# EEF-007R — Commercial Experience Refinement candidate
Independent fictional-data Next.js application. No production integration. Based on the uploaded Empower_EEF007_Baseline.zip; original package.json and lockfile retained unchanged.

## Install (Windows PowerShell)
Extract ZIP into a NEW folder, e.g. D:\EMPOWER SQL FILES\EEF-007R. Open that folder in VS Code (package.json must be at its root). Stop the old server with Ctrl+C. Use Node 22 or newer.

```powershell
npm.cmd ci
npm.cmd run typecheck
node tests/source-check.cjs
npm.cmd run build
npm.cmd run dev
```
Open http://localhost:3000 (or the URL printed by Next). If any command fails, stop and retain the error. Do not change dependency versions without review. Static export is retained; this is not authenticated private-review hosting. Do not deploy publicly or enter real athlete data.

## Rollback
Stop the candidate server. Open the unchanged previous EEF-007 folder and run npm.cmd run dev. If needed restore the original baseline ZIP into a separate folder and npm.cmd ci. No overwrite or database migration required. Appearance preference uses the existing localStorage key.

## Acceptance checklist
1. Home: practice preview, roster link, review queue, group toggle, 5K/mileage chart toggle.
2. Athletes: 48 records, search, group filter, Cards/Roster, open profile and return with filters preserved.
3. Profile: Avery 19:24, 42s improvement, four gauges 96/91/94/96; radar target toggle; race chart; Evidence; Performance and Training tabs.
4. Theme: light/dark/system, reload persistence. Desktop and 320/390/768px layouts; keyboard focus and chart labels.
5. Seven navigation destinations; later-release workspaces explicitly marked planned. Development reference views remain available in footer.
6. Confirm no network integration or real athlete records. Compare against original approved mockups before founder acceptance.

## Limitations
Candidate only. 47 portraits remain initials; no new photographic inventory was available. Practice is a read-only illustrative preview. Development, Programming, Decisions and later-release navigation are explicitly unimplemented. Aggregate fictional records remain, not versioned EIP records. Review threshold remains explicitly a demo filter, not governed intelligence. Full dependency installation, typecheck, build, runtime, accessibility and visual regression not verified in authoring environment. No release or private review authorization.
