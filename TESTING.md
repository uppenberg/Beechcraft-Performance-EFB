# Testing and Production Verification

For risk-based reviews of the existing suite and new features, follow the [test review workflow](#workflow). For an all-inclusive review of the production product and its evidence, follow [Full-Suite Review](#full-suite-review).

The app starts through the native ES module entry point `js/app.js`; feature modules import their shared functions and state explicitly. UI actions are declared as `data-action-*` attributes and delegated through an explicit action map. The tests exercise the static app in a local HTTP server with real browser engines. They cover each registration's untouched startup, saved inputs for all three aircraft types, C56X table calculations and limits, BE20/B190 workbook-backed calculations, common takeoff and landing flows, aircraft changes, custom airports, invalid inputs, METAR parsing and MPS field preservation, latest-report selection and source fallback, HyperFormula runway-check restoration, externalized UI actions, and the service-worker download/retry/offline/update lifecycle. PWA tests include failed releases, multiple tabs and attempts to repair an old release with a newer file.

## Run locally

The suite has two execution layers. `tests/node/` contains direct module tests and
data/source contract checks, run once in Node through Playwright's test runner.
It starts no browser or HTTP server. The remaining specs are browser integration
and end-to-end tests, including the existing AFM, workbook and PWA scenarios.

```sh
npm run test:unit
npm run test:e2e
```

`npm test` syncs the Excel test catalog and runs lint, type checking, the Node suite, then the browser suite.
To filter browser tests, use `npm run test:e2e -- --project=chromium`.
Node reports are saved to `test-results-node/`; browser reports retain their
existing paths. GitHub Actions runs static checks, Node tests and browser tests
in independent jobs, so browser installation cannot block the fast checks.
Browser tests remain serial because the PWA test server has shared mutable state.

```sh
npm ci
npx playwright install chromium webkit
npm test
```

The test runner starts its own local server on port 4173. Set `TEST_PORT` if that port is occupied. Tests run serially. PWA lifecycle cases use Chromium; the calculation and app interaction checks also run in WebKit in CI. On Windows, local runs default to installed Google Chrome. To request WebKit locally, set `EFB_RUN_WEBKIT=1`. If Windows reports `libGLESv2.dll` missing despite the file being present in the Playwright WebKit folder, temporarily add that folder to the current shell's PATH:

GitHub Actions runs the test suite on Node.js 24 LTS. The workflow uses action releases that run on Node.js 24, so the runner does not need to force older Node.js 20 actions onto its newer runtime.

```powershell
$env:EFB_RUN_WEBKIT = '1'
$webkitFolder = Split-Path (node -p "require('playwright').webkit.executablePath()")
$env:PATH = "$webkitFolder;$env:PATH"
npm.cmd test -- --project=ipad-mini
```

`npm test` first lints the app modules, service worker and test code, then type-checks the shared input and limit modules.

## Airport database review

After updating `data/airports.json`, review it without changing the file:

```sh
npm run airports:review
```

The review reports malformed rows, missing required values, duplicate runway keys, invalid numeric fields, and runway identifiers that may have lost a leading zero in an Excel export. To normalize only runway identifiers such as `8` to `08`, run:

```sh
npm run airports:fix-format
```

This command does not add or remove rows, copy from `airports.generated.json`, or change performance values. Check the file before committing with:

```sh
npm run airports:check
```

`airports:check` exits with an error if it finds issues that need review. The formatter preserves the existing file's row data and UTF-8 BOM.

## JavaScript code coverage

Node test execution is not included in the Chromium coverage report. Moving
direct logic checks to Node can reduce that report's percentage without reducing
tested behavior. These reports must not be described as combined coverage.

CI gathers JavaScript coverage from the normal Chromium project and uploads a separate **code-coverage** artifact, alongside the Playwright report. Download and extract it into an empty folder, then open `index.html`. The GitHub job summary also contains the overall line, statement, function and branch figures. The HTML report shows individual files and highlights covered and uncovered lines. Newly added JavaScript modules under `js/` are included even if no test loads them, in which case their lines count as uncovered. The C56X loader and calculation code are included as well.

[Playwright's coverage API](https://playwright.dev/docs/api/class-coverage) runs only in Chromium; the prioritized iPad/WebKit tests still run normally, but do not contribute to these figures. Coverage is collected from each test's primary page. It does not include service workers, secondary pages, inline HTML scripts, CSS, workbook files, third-party libraries or the C56X tabular data scripts. V8 function and branch ranges are converted to Istanbul format; completely unloaded files do not contribute to the function and branch denominators because V8 provides no such metadata for them. A covered line means it executed, not that its result was asserted or independently verified. A filtered, failed or interrupted run can produce a partial report; check the associated Playwright report and test selection before comparing percentages. No percentage threshold blocks CI until a meaningful baseline has been reviewed.

To collect coverage locally in PowerShell:

```powershell
$env:EFB_COVERAGE = '1'
npm.cmd test
npm.cmd run coverage:report
Remove-Item Env:EFB_COVERAGE
```

Open `coverage-report/index.html`. Generate the report before starting another Playwright run, which would replace the test-result status used by the coverage summary. To measure only selected tests, pass their filenames or `--project=chromium` to Playwright; that report represents only those tests. When Playwright starts a new coverage-enabled run, it removes the preceding local coverage data and report.

Reports are written to `playwright-report/` (HTML), `test-results/results.json` (JSON), and `test-results/junit.xml` (JUnit). Open the HTML report with:

```sh
npm run test:report
```

## Supported device and focused UI checks

The product's full-support target is **iPad mini (A17 Pro), in portrait orientation only**. The `ipad-mini` project runs first in CI and uses an emulated 744 x 1133 CSS pixel viewport, scale factor 2, mobile behavior and touch input. It replaces the previous desktop WebKit profile; it does not add another full browser project. The generic recent iPad Safari user agent comes from Playwright, with the A17 Pro mini screen dimensions overridden explicitly. The physical screen is 1488 x 2266 pixels ([Apple specifications](https://support.apple.com/en-us/121456)). This profile does not pin or reproduce the user's installed iPadOS version, Safari chrome, keyboard or PWA standalone environment ([Playwright emulation](https://playwright.dev/docs/emulation)).

`tests/ipad-mini.spec.js` runs only in the `ipad-mini` project and checks all three aircraft families in 744 x 1133 portrait orientation. It tests touch navigation and focus, reads the selected ICAO back, checks horizontal overflow and controls outside the viewport, and attaches takeoff/landing screenshots even on success. On iPad mini screenshots only, a test stylesheet gives closed select controls the dark colors and chevron seen on the supplied iPad image; it does not change app files. The shim makes screenshots easier to compare, but cannot verify how the native iPadOS picker opens or behaves. These are geometric layout checks with screenshots for human review, not pixel-difference tests or complete accessibility certification. The remaining iPad-mini WebKit tests exercise existing app flows using the portrait profile. Chromium remains an engineering check and covers the service-worker lifecycle; it does not define another supported product device.

Before claiming a release is verified on the supported device, use the actual iPad mini and record its iPadOS version. Installation from Safari, offline relaunch of the installed PWA, updating that installation, rotation, the onscreen keyboard and VoiceOver require device checks. They are not verified by the GitHub VM.

## Functional coverage map

The suite is organized around application code and user-visible behavior; the user guide is a secondary cross-check. `tests/ui-feature-coverage.spec.js` covers the explicit UI-action registry, workbook formula import/conversion, settings and help navigation, update notices, ForeFlight URI, ICAO keyboard autocomplete, runway intersections and suggestions, invalid custom-airport values, result cards and chart markers, engine-out path display, runway availability, landing-mass warnings, registration errors and representative saved inputs for every aircraft family. `tests/metar.spec.js` covers parser, station/time validation, stale reports, latest MET Norway report selection, MET Norway → Netlify fallback, weather preservation and runway suggestions for variable, calm, crosswind and reciprocal-runway wind. The Netlify proxy depends on deployment hosting its configured redirect. Existing calculation, initialization, stress and PWA specs cover the calculation engines, limits, recovery, offline cache and update lifecycle.

This matrix is functional regression coverage, not an exhaustive Cartesian product of every field value. New controls and branches should get a corresponding test when added. Playwright cannot verify that ForeFlight opens on a device, nor can the GitHub VM certify iPadOS installation, standalone relaunch, native keyboard behavior or VoiceOver; use the physical-device check above for those. AFM correctness and reference-value approval remain separate from this battery.

## AFM comparison report

`tests/afm-landing.spec.js` adds 12 exact Figure 4-44 table points from the supplied `LD f35_zero.pdf`, across PDF pages 1, 2, 7 and 14. Altitudes are 0, 3000 and 6000 ft, weights are within 13000-18700 lb, and the samples include tailwind, zero wind and headwind. Distances, VREF and VAPP are transcribed from the PDF in `tests/references/c56x-afm-figure-4-44.json`, with source SHA-256, conditions and page references. The user confirms the complete C56X runtime dataset is source-verified in the repository AFM review report; the developer is responsible for keeping the source current and applicable. Expected values must not be regenerated from the app to make a failure pass.

The 12 calculations share one page load. Two additional scenarios enter values through the landing form, read back its fields, observe the actual arguments passed to the unmodified calculation and compare the displayed distance and speeds. A synthetic custom runway is created through the app for each altitude, with QNH 1013.25 hPa so the pressure altitude is exactly on the table node. No between-node interpolation is required for these Figure 4-44 distance/speed comparisons. Other results calculated by the app, such as maximum landing mass or climb limits, are outside this PDF comparison.

Each AFM test attaches `afm-comparison.html` and `afm-comparison.json` on success or failure. In the Playwright HTML report, select either test starting with **AFM Figure 4-44** and open its **AFM comparison (html)** attachment. The table shows input values, PDF/AFM page, expected value, actual value and difference. Expand each row's details to see complete inputs; the UI test includes requested form values, actual form values, engine inputs and displayed results. It also attaches screenshots of both successful form scenarios. The reports are self-contained and can be opened directly from the downloaded artifact's `test-results/` subfolders. An interrupted setup may produce a partial report; completed and expected case counts are shown explicitly.

The quantity compared is **AFM actual landing distance in feet**, before operational/runway factors, and the speed headings in KIAS. It is not the app's factored required distance or an approval of allowable landing weight. Positive wind is headwind and negative wind is tailwind. This small, inspectable set complements the pre-existing 80-cell reference and regression/matrix tests. It does not verify all AFM pages, slope charts or interpolation between nodes.

Run only the AFM cases with `npx playwright test tests/afm-landing.spec.js`. Enable `EFB_RUN_WEBKIT=1` locally to include the iPad mini profile, or use `--project=ipad-mini` with that variable to target it. CI runs the iPad mini profile first, then Chromium. The test count stays small by checking multiple reference points per browser session.

The test server has controlled modes for failed workbook requests, simulated offline responses, and a changed service-worker script. They apply only to the test server and do not modify production source files.

## App-update regression references

`tests/engine-regression.spec.js` compares unrounded takeoff and landing results with
`tests/references/engine-regression.json`, captured from commit `c8b7a34` before the UI changes in `4033feb`,
except for the SE-KVL landing distances updated on 2026-11-23 following its LDF change.
The four workbook cases enter fixed conditions at EFHK 22R through the app and read speeds,
distances and climb gradients from the selected workbook. Both B190 registrations use the same
workbook. A separate C56X case calls the calculators with fixed conditions and compares eight
numeric outputs. Run these five cases with `npx playwright test tests/engine-regression.spec.js --project=chromium`.
The comparison allows floating-point differences below 0.0000005 in each output's native unit.

`tests/references/app-update-regression.json` is the historical v0.544 baseline used by pre-existing general UI/calculation regression checks. The new AFM scenario battery does not use or compare against it; its expected outputs are frozen in a separate current-engine fixture.

`tests/afm-performance-battery.spec.js` runs the three distinct BE20 workbooks for SE-LTL, SE-KVL and SE-MJU, the shared B190 workbook once using SE-MHU, and the C56X engine using SE-RIJ. SE-MHU and SE-MJV both use the same B190 workbook; their individual initialization is checked separately. It varies elevation, temperature, RCC, slope, mass limits, wind, QNH, anti-ice, flap settings, and B190 static/rolling technique; C56X also covers reverser status and reports raw distance alongside factored distance. Every scenario compares engine outputs against [the AFM engine baseline](./tests/references/afm-performance-engine-baseline.json). These are frozen app-regression expectations, not independent AFM truth; intentional changes require explicit review and a deliberate fixture update.

The 255-scenario battery also varies takeoff and landing mass separately at their minimum and maximum, checks the other phase remains unchanged, and checks the varied phase responds. At each specified elevation (0, 500, 1000 and 1500 ft), it separately exercises both temperature extremes (-30 and +30 °C) and both QNH extremes (980 and 1040 hPa), with the other atmospheric input held at its baseline. These are not the full temperature × QNH combinations. The additional 100 engine-output expectations were captured on 2026-12-14; the original 155 are unchanged.

Each registration test attaches **AFM scenario results (HTML)** and **AFM scenario results (JSON)**. In the Playwright report, open the test's attachments and expand a scenario to see its complete conditions plus baseline, actual and delta columns for distances, speeds, factors and gradients.

The v0.544 historical comparison was a one-time investigation to understand the current engine. The AFM battery does not repeat it in future CI. The normal `npm run test:e2e` Playwright job discovers this spec, so no workflow filter or separate CI job is required.

### Externally verified Excel workbooks

The BE20 and B190 performance workbooks are designated by the user as externally
verified. The application developer is responsible for maintaining the workbook files
in the repository against the current externally verified source. Treat each distinct workbook/configuration as an approved source oracle for
testing app results; the two B190 registrations use the same workbook. Regression tests
must continue to exercise the app's final calculated outputs against fixed expected
values, including safety-relevant landing-distance/factor paths. This designation does
not itself verify the app's workbook import/conversion code, prove every app result, or
constitute operational approval. Preserve the fixed regression cases and investigate
any changed result rather than regenerating expectations to make a test pass.

Every `npm test` run compares the current app with this baseline and the separately documented, intentional startup synchronization changes in `tests/references/startup-sync-changes.json`. The original approved baseline is preserved. A different output fails the regression test and appears in the HTML, JSON and JUnit reports. The baseline records observed app behavior; approval here means approval for regression comparison only. It is not independent AFM verification or operational approval.

### C56X AFM source verification

The C56X runtime performance dataset is **fully source-verified** within its declared
runtime scope. The repository's [C56X AFM verification report](reports/AFM-C56X-VERIFICATION-2026-12-03.md)
records visual reconciliation of every in-scope runtime AFM table and numeric
source-backed value against the supplied FAA-approved Model 560XL Section IV, 56XFM-13,
U.S. Configuration AA copy. This includes the take-off/climb tables, Figures 4-42 through
4-50 and all ten runway-gradient configurations, through the ranges stated in that report.
Source-backed corrections were applied and calculation regression tests are present. The
report is the authoritative scope/count/correction record; this summary does not extend
its scope.

The application developer is responsible for keeping the C56X AFM source/data current
and applicable for the intended aircraft configuration, including revision, serial-number
effectivity and temporary changes. For this project's full-suite decision, inability of
the reviewer to independently establish those details is not by itself a verification
gap or merge blocker; record this developer responsibility and report any known source
currency/applicability conflict. The source-to-runtime verification establishes
correspondence to the supplied PDF copy. Some detailed cell ledgers and rendered crops
are in ignored local `.tmp/afm-review/` and are not preserved in Git; the committed report
documents their summarized reconciliation. Non-runtime audit artifacts are explicitly
excluded from runtime coverage. The report also identifies Figures 4-44/45/46 as having a
complete visual second read; other tables were divided across reviewers rather than
independently reread cell by cell.

The 12-point [Figure 4-44 regression fixture](tests/references/c56x-afm-figure-4-44.json)
is a selected calculation fixture marked `SOURCE_VERIFIED_PER_AFM_VERIFICATION_REPORT`.
Its provenance refers to the dataset-level visual reconciliation documented in the AFM
report. Keep the fixture's selected calculation coverage distinct from the broader
dataset audit and from aircraft-specific applicability.

The [C56X landing data test](tests/afm-landing.spec.js) exercises 80 cells against the
manually verified Figure 4-44 record in
`tools/afm-audit/review/landing-distance-level-0ft-20000.verified.json`. This is a
focused regression check, not a substitute for the broader source reconciliation above.

When changing the app or performance data, run the tests against that version and generate a fresh candidate:

```sh
npm test
npm run test:references:generate
```

The generator opens the app for each aircraft family and records the fixed ESSA runway scenarios and selected C56X function outputs. It creates a timestamped JSON candidate under `reference-drafts/`; it never replaces the approved baseline or changes app data. Candidates are ignored by Git until deliberately promoted.

Compare a candidate's `references[].outputs` and `algorithmicOutputs` with the approved file. Review any differences against the intended app/data change and the applicable controlled source. If the new values are the desired app behavior, update the approved JSON deliberately, including its app version, approval date and inputs. Do not promote a draft just because the test output changed.

### Corrected startup behavior

Reference cases set their target mass through the slider's `input` event before recording results. Additional tests now check the initial untouched controls against each workbook for every registration and verify that the C56X uses its own engine. The performance interface remains hidden until initialization completes. Workbook-backed mass, RWCC, flap and anti-ice controls are synchronized before results are shown; valid workbook weather values are displayed, and saved form inputs are subsequently restored.

The original baseline recorded BE20 takeoff TOR 558 m and B190 landing distance 1,371 m with the displayed RWCC 6 not yet synchronized. The corrected values for the same reference cases are 522 m and 1,258 m respectively. These differences are recorded explicitly without changing the approved historical baseline.

## Offline release snapshots

The service worker uses the version in `version.js` as the release identifier and cache name. Each version is downloaded into its own offline snapshot. Installation failures retain the previous snapshot, and activating a new snapshot reloads open app tabs so they switch together. The version file is checked online whenever the app opens, with the cached copy used while offline.

For each release, increment `self.APP_VERSION` in `version.js`. Add any new runtime files to the `ASSETS` list in `sw.js`. Then run:

```sh
npm test
```

No generated release manifest or commit hook is used. The service worker installs files under a fresh cache based on the version, but it no longer verifies file contents against SHA-256; publish the complete release together and increment the version for every code or data change. The separate lint/type checks can be run with `npm run lint` and `npm run typecheck`. ESLint uses a pinned minimatch override for a patched development dependency; review it when upgrading ESLint.

Before and after downloading missing assets, the worker checks the published version directly over the network. A mismatch or failed version check prevents those assets from being cached; existing cached files remain available. This includes individual cache misses and repair of an existing snapshot. These checks do not verify individual file contents or prevent every deployment race: publishing the complete release together remains required.

Repair writes may partially succeed if storage fails. The app reports that offline files remain missing; for a quota error it asks the user to free storage and retry. A complete new release can also be installed after storage is restored. The previous snapshot remains in place until the new worker has installed and is activated. The Chromium PWA suite exercises this recovery with an injected cache-write failure; it does not simulate physical-device storage eviction or prove behavior on iPadOS.

## Code boundaries and precision

`js/performance-inputs.js` captures a common form snapshot with raw strings so an empty value is not confused with zero. The workbook adapter isolates workbook cell access; C56X continues to call its own calculation functions. `js/performance-limits.js` contains shared numeric comparisons without DOM dependencies. Distances and wind components are compared at full precision and then rounded for presentation; editable input fields retain the entered precision. Existing published calculation factors and gradient displays retain their specified decimal precision.

## Limits

These are software regression and browser compatibility tests, not approved aircraft performance data, flight-planning approval, or operational validation. WebKit testing is useful for browser-engine compatibility but does not reproduce an iPad, iOS PWA installation, storage eviction, or every iOS release. METAR is intentionally online-only; automated tests block or mock METAR services and do not depend on live provider responses.

## Maintaining the editable test catalog

The versioned [Excel catalog](outputs/testkatalog-20261118/Testkatalog-EFB.xlsx) is updated in place.
Run `npm run catalog:update` after adding, moving or removing tests. This also runs before
`npm test`. Local discovery needs the npm dependencies and does not launch a browser.
Commit the updated workbook with the test change. CI publishes the synced workbook as
the **Testkatalog-EFB** artifact and fails if the committed catalog is stale or incomplete.
Use `npm run catalog:check` for a read-only check.

New Playwright cases, including parameterized cases and Node specs, are discovered from
both Playwright configs. To populate a new row, add static Playwright annotations to the test:

```js
test('my test', { annotation: [
  { type: 'catalog-input', description: 'De konkreta testvärdena och förutsättningarna.' },
  { type: 'catalog-pass', description: 'Det observerbara utfallet som måste uppfyllas.' },
  { type: 'catalog-purpose', description: 'Felet som testet ska upptäcka.' },
] }, async ({ page }) => { /* test */ });
```

Alternatively, sync once and fill in columns C–E in Excel. The synchronizer maintains
ID, name, execution environment and source. It keeps existing descriptions and change
proposals, including rows with your own `NY-` IDs. Removed cases and reference rows move
to **Utgångna**. To retain an existing ID across a file or title rename, add a
`catalog-id` annotation with the old ID before syncing. Each expanded test needs a unique ID.
The `catalog-engine` annotation links a case to its numeric outputs in `engine-regression.json`.

For checks outside Playwright (CLI, import audits, physical device checks), add or remove
the record in [controls.json](tools/test-catalog/controls.json) in the same change.
Use a stable ID, a real source path, and input, pass condition and purpose. Those three
descriptions seed new Excel rows. Make subsequent editorial changes in the workbook.
Close the workbook in Excel before syncing locally.

## Test Review Standard

Use this checklist when reviewing the test suite or planning or changing tests for a new feature or bug fix. A test review includes improving the tests in scope, unless the user explicitly requests a read-only review. Scale the scope to the risk of the change; each item is a question to consider, not a requirement to test every combination.

For an all-inclusive review of the production product and its evidence—not only its automated test suite—use [Full-Suite Review](#full-suite-review). A scoped feature review does not imply a full-suite review.

### Workflow

1. **Define the scope:** Describe the behavior, affected user flows, and consequences of failure. Read relevant code, existing tests, and requirements or sources before assessing gaps. For a new feature, also identify dependencies and impacts on existing flows.
2. **Map coverage:** Link relevant scenarios to existing tests in the [traceability matrix](TEST-TRACEABILITY.md) and test catalog as described in [Maintaining the editable test catalog](#maintaining-the-editable-test-catalog). Assess what tests actually assert, not just their names or code coverage. Mark each scenario as covered, partially covered, missing, or requiring a manual check, with rationale and risk.
3. **Select tests:** Prioritize risks and test behavior at the lowest level that can provide reliable evidence: direct logic and data contracts in Node, integration and user flows in a browser, and a physical device where emulation is insufficient. Reuse or extend existing tests when that provides a clearer signal than duplication.
4. **Improve and verify:** Review existing tests in scope against the quality principles. Correct tests that do not meet the standard and add meaningful tests for prioritized coverage gaps. Preserve valid coverage and derive expected results from the contract or documented sources. Diagnose failures before changing a test; do not weaken assertions, change reference values, or alter application code merely to make it pass. Run focused tests first, followed by the checks required by the change in this guide. If a test exposes an application defect or the expected behavior cannot be established, leave the failure visible and report the evidence and proposed follow-up. For explicitly read-only reviews, report proposed test improvements without modifying files.
5. **Document:** Update the test catalog and traceability when test cases or requirement links change, following their existing procedures. Report commands run and results, remaining gaps, and checks that could not be run.

### Full-Suite Review

Use this all-inclusive review after material UI or feature changes, periodically during active development, and before merging a production-ready change into CI/CD. It covers the whole current product and its verification evidence—not just the automated test suite. Its conclusion is bounded by the evidence; it is not certification or proof that every possible input was tested. Review the latest commit on the checked-out branch and report a direct **Ready for production merge to CI/CD: Yes/No** verdict, branch, commit hash, app version, uncommitted changes, environment, requirements and controlled references. A named post-merge release candidate or deployed artifact is not a prerequisite for this pre-merge decision; the CI/CD pipeline owns building and verifying that artifact. Do not claim that local review proves a later artifact is identical.

**Complete the requested work before closing the review.** Continue with outstanding
inventory, traceability, human-factors and verification tasks that can be performed;
do not end a review with a No verdict merely because those tasks remain unfinished.
Investigate failures and complete independent work even when a potential blocker is
found. If a task genuinely cannot be completed without an external change or user
input, record the exact blocker, evidence, work completed and remaining, and report a
bounded No rather than claiming completion. Never change a verdict, weaken evidence,
or conceal an unresolved failure merely to finish the review.

**Do not present review findings or results before the full-suite review is complete.**
Continue the review and collect evidence first; present the findings, readiness verdict
and issue candidates together when all review tasks have been completed or explicitly
dispositioned as blocked or not applicable. Progress updates may describe work underway
without reporting preliminary findings or results. If an external blocker or necessary
user input prevents completion, explain the blocker and what remains without presenting
an incomplete review as a completed one.

Concrete merge blockers include confirmed performance-engine calculation errors,
application crashes, and nonfunctioning METAR or TAF integrations. This list is not
exhaustive: evaluate other demonstrated safety-relevant defects and failed required
checks against their actual impact. Distinguish such findings from unconfirmed risks,
coverage gaps, test-environment artifacts and issues the user has explicitly accepted
as nonblocking; record those limitations without presenting them as confirmed defects.

1. **Inventory product and suite.** Discover every current screen, mode, setting, workflow, aircraft/configuration, input, output, warning, persistence path, integration, recovery path, offline/update behavior and externally sourced dataset. Discover configured Node/browser projects, test declarations and parameterized cases, skips, fixtures, catalog entries, reports, and relevant manual/device checks. Compare with requirements, user documentation and the previous review/release; identify added, changed, renamed, deprecated and removed features. Account for each product and test inventory item or explicitly report the unreviewed remainder. Test names, catalog counts and code coverage do not establish completeness.
2. **Establish baseline, requirements and release integrity.** Record intended aircraft/configuration and supported platforms. The baseline is the checked-out branch HEAD, not a named release or post-merge artifact. The application developer is responsible for maintaining the externally verified BE20/B190 workbooks and applicable C56X AFM source/data; inability of the reviewer to independently establish AFM revision currency or serial-number effectivity is not by itself a merge blocker. Record any known source conflict or stale data as a finding. For every performance-critical output and decision, identify the governing requirement and independent AFM/source evidence, revision/page/table, units, tolerances, tested domain and approval status. A workbook explicitly designated by the user as externally verified may be treated as the independent source; still test app **final calculated outputs** for each distinct workbook/configuration against fixed reviewed regression values, including landing-distance/factor (LDF) paths and other safety-relevant outputs. A source-file hash or unchanged workbook bytes do not establish that imported formulas or app results remain correct. For C56X, use the scope and source reconciliation in the [AFM verification report](reports/AFM-C56X-VERIFICATION-2026-12-03.md) and identify any table/value outside its declared runtime scope. Test changed calculations at relevant table nodes and representative/intermediate points. Review transformations, limits, rounding, configuration selection and failure behavior. Review runtime/development dependencies and lockfile, CI workflows/actions, configuration, offline asset/version manifests, and applicable security/privacy controls at the source-commit level. Review how CI/CD builds and verifies the post-merge artifact, but do not require or compare a named artifact for this pre-merge verdict. Verify tests ran against branch HEAD; record vulnerabilities, unsupported components, unexplained configuration differences and checks not performed. Artifact contents are assessed by CI/CD after merge.
3. **Review human factors end to end.** Manually inspect every relevant view and representative pilot workflow from task start through result interpretation and recovery. Assess label/unit/input clarity, workload, ordering/navigation, critical-value visibility, warning hierarchy, color-independent cues, error prevention/recovery, stale or retained values, aircraft changes, reset/clear behavior, supported viewport/orientation, touch/focus, native controls, keyboard overlap, readability and accessibility where applicable. Include a virtual iPad/tablet viewport and touch/browser-emulation review where the product supports it; a completed virtual review satisfies this review's UI-environment check, so a physical-device run is not a blocker solely because it is unavailable. State what the emulation covers and any material limitation. List the **top five UI risks**, ranked by plausible user impact and likelihood; for each give the view/workflow, risk, evidence/method, priority (`high`/`medium`/`low`), mitigation and status. If fewer than five credible risks remain, list fewer and say so; do not invent findings to fill the list. Clearly distinguish directly observed defects from unverified risks. Do not frame recommendations as regulatory deviations without a verified applicable requirement.
4. **Review and maintain the complete suite and traceability.** For every product inventory item, identify automated test(s), manual/device check, source/data review, or justified no-test disposition. Reassess every traceability row against current requirements and actual test assertions; assign a review date/revision and status such as verified, partial, missing, not applicable (with rationale), or unresolved. Reopen historical entries unless their evidence is checked for this release. Update tests for intentional UI/feature changes only when assertions still verify the intended contract and relevant safety conditions. Add coverage for new/changed features and impacted workflows. Retire a test only if its feature/contract was intentionally removed, its assertion is redundant without losing risk coverage, or it has no valid purpose; first preserve any still-needed boundary, failure, aircraft or regression coverage. Record removal reason and replacement/coverage impact; retain catalog history through synchronization. Never delete, skip or quarantine a failure merely to make the suite green. Inspect flaky/skipped tests, mocks/stubs, fixtures/source versions, isolation, duplicate/unowned checks, CI, reports, catalog and traceability.
5. **Execute and reconcile evidence.** Run focused changed tests, then all applicable static checks and the configured Node/browser projects used by CI against the reviewed branch head. The default verdict is about that source commit; do not require a separately named post-merge release artifact, which CI/CD builds and verifies. Run the virtual iPad/tablet project when configured and record its browser, viewport, touch settings and pass/fail/skip counts. A physical-device check is useful follow-up but is not a pre-merge blocker when virtual UI review is complete. Check offline cold start, update/recovery, integrations and accessibility with the available evidence; explicitly report limits that emulation cannot establish. Mark every planned check passed, failed, blocked or not run with evidence. Sync/check the Excel catalog and update traceability with exact links, scope and gaps. Do not mark untouched historical assessments verified.
6. **Close with a bounded readiness assessment.** Report the latest branch commit and a direct Yes/No answer on readiness for production merge to CI/CD, inventory dispositions, automated/virtual-UI/source evidence, the top five UI risks, tests updated/added/retired, failures, exact open AFM/source checks, residual risks and owners/approvals, unverified assumptions, and checks not performed. A missing named CI/CD artifact or unavailable physical device alone is not a No. A missing high-consequence source verification, failing required CI-equivalent check, unresolved safety-relevant defect or other concrete merge blocker is a No; name exactly what remains. “Ready” is a pre-merge assessment, not approval of a future deployment or operational use.
7. **Prepare issue candidates.** Search the repository issue tracker for each actionable finding before drafting it. If an equivalent issue already exists, report only that it already exists and its issue number; do not repeat its description or prepare a duplicate. If an equivalent existing issue has the `wontfix` label, omit that finding from the report. For findings with no existing issue, prepare proposed title, priority, and concise body with evidence/reproduction and recommended outcome. Present the drafts and ask the user whether to create them; do not create issues until the user confirms which ones.
8. **Review findings together.** After the full-suite review is complete, present its findings in a numbered list and go through them with the user before deciding which are as designed and what action, if any, to take for each. Keep observed behavior, interpretation and proposed action distinct. Record the user's decisions; do not treat a proposed disposition as an agreed decision.
9. **Verify agreed changes and update the decision.** Carry out authorized actions, run the applicable checks against the resulting working tree, and update the review report and readiness verdict using the user-agreed dispositions and new evidence. Distinguish the reviewed commit from subsequent uncommitted changes and disclose any checks that failed or could not be completed. Continue through this step without waiting for a separate request to rerun tests or reassess readiness.
10. **Disposition potential blockers with the user.** Work toward an explicit disposition for every potential merge blocker: fix and verify it, record the user's as-designed decision, track the finding in an issue, or record the user's reprioritization. Ask which issues to create as required above. Record outstanding risk and ownership and reflect the agreed priority in the readiness decision. An issue tracks an outstanding defect; creating one does not mean the defect itself was fixed or verified.

A scoped feature review remains shorter and does not imply this all-inclusive review. Repeat before releases and after material changes to calculations, safety-related UI, supported aircraft/platforms, data sources, dependencies, build/release configuration or offline/update behavior; use risk judgment to schedule other periodic reviews.

#### Full-Suite Review Report Template

Save dated review reports under the gitignored `reports/` directory. They must be readable
directly in VS Code's Markdown source editor, not only in Markdown preview.

- Use descriptive headings and short paragraphs or bullet blocks.
- Insert source line breaks so prose is normally no longer than about 100 characters per line
  and never requires horizontal scrolling to understand.
- Leave a blank line between headings, paragraphs and lists.
- Avoid wide Markdown tables, aligned columns, long unbroken lines and dense paragraphs.
  Prefer one compact heading-and-bullets block per inventoried item or required check.
- Use a table only when it is genuinely narrow and remains readable in the source editor.
- Link evidence directly. Do not rely on preview-only layout or a single “all tests passed”
  status to cover untested manual or source-review obligations.

Example:

### Dispatch ETA persistence — Medium risk

- **Method / IDs:** Browser regression; manual virtual-iPad check.
- **Evidence / result:** Link to run/report and state the observed outcome.
- **Status:** Verified / Partial / Missing / N/A / Unresolved.
- **Gap / owner:** State the remaining condition, rationale, or owner.

The review summary records: latest branch/commit baseline and Yes/No merge-readiness verdict; inventory and traceability disposition; automated and virtual iPad/tablet commands/projects with pass/fail/skip counts; exact AFM/source checks verified and missing; the ranked top five UI risks; build/dependency/security/release-integrity findings relevant to the source commit; open issue drafts awaiting user decision; accepted residual risks with owner/approval; and checks not performed. A named CI/CD artifact and physical-device run are not prerequisites when the pipeline will build the artifact and virtual UI review is complete. “Complete” means every inventory row has evidence or a justified, explicitly unresolved/not-applicable disposition—not that every row passed.
### Scenario Matrix

For performance calculations, state the source, version/page, units, and any tolerance when available. A reviewed output baseline detects changes in app behavior; it is not itself independent AFM verification or operational approval. For user-designated externally verified workbooks, use their fixed final-result expectations as the source oracle and cover each distinct workbook/configuration, especially landing-distance/factor outputs. For C56X, the source-to-copy visual reconciliation and its exact scope are documented in the [AFM verification report](reports/AFM-C56X-VERIFICATION-2026-12-03.md); node/interpolation tests protect calculation behavior but are not themselves transcription evidence. Do not change reference values solely to make a test pass; follow the source and review procedures in this guide.

### Human Factors Review

As part of a test review, inspect existing views and workflows from the pilot's perspective. Use manual review where clarity, workload, or the risk of user error cannot be meaningfully assessed by an automated test. Add automated checks only where they can reliably verify a specific observable behavior; a manual finding does not automatically require a new test.

Consider:

- Clarity and consistency of labels, units, and input formats.
- Whether critical inputs, results, limitations, and warnings are easy to find and distinguish from less important information.
- Whether colors, symbols, and placement help users recognize invalid values, exceeded limits, and uncertain results.
- Whether form order and navigation support the pilot's workflow.
- Whether aircraft changes, resets, or saved values could cause confusion or unintended use of stale data.
- Clarity in the supported device and orientation described in this guide; distinguish emulation from checks performed on a physical device.

For each concrete finding, record the view or workflow, what the pilot sees or does, the potential user risk, a specific recommendation, and a priority of high, medium, or low. State the evidence and review method, such as code inspection, an automated test, emulation, or physical-device use. Report meaningful user risks rather than general design preferences. Recommendations are not established EASA deviations unless verified against an explicitly applicable requirement.

The human factors review itself does not change application code, layout, or calculation logic. Record findings in the review results; create or update issues only when requested as part of the task.

### Production Readiness

Assess production readiness for the exact version under review. This assessment assumes that performance calculations have not changed and that the applicable AFM verification is already included and verified in the performance tests. Confirm that these assumptions hold for the change and identify the relevant test evidence; do not extend the claim beyond the cases and sources actually verified.

- Run the applicable checks described in this guide, including the performance and regression tests, and record their results.
- Review failures, remaining coverage gaps, and applicable manual or physical-device checks before reporting a readiness conclusion. State any checks not performed and their impact.
- Do not change application code to make a test pass. Report failures with evidence and a proposed investigation or fix for separate review. Do not change tests or reference values merely to hide a failure.
- If calculations have changed, AFM evidence is missing or does not cover the affected behavior, or required checks cannot be completed, report that production readiness has not been established under these assumptions.

### Quality Principles

- Test observable contracts: inputs, outputs, state, and visible side effects. Avoid coupling tests to private helpers or internal call sequences that are not part of the contract.
- Derive expected results from requirements, independent examples, or documented references, rather than reimplementing production logic in assertions.
- Keep domain logic real. Isolate external boundaries where needed for determinism; also simulate dependency failures where relevant. Document important limitations of stubs and the test environment.
- Keep tests independent and reset mutable state. Document explicit exceptions for shared infrastructure and ensure they do not make results order-dependent.
- Give tests descriptive names and a clear arrangement, action, and assertion. Use parameterization for meaningful variations without obscuring which case failed.
- Use coverage reports to identify questions, not as proof of correctness or as a goal in themselves. Distinguish executed code, verified behavior, and independent source verification.

### Reporting

Summarize:

1. **Scope and assumptions:** reviewed flows, sources, and boundaries.
2. **Findings and risks:** existing coverage, gaps, and concrete prioritized actions with test or source references.
3. **Changes and verification:** tests created or changed, checks run and their results, and checks not run or requiring manual execution, with reasons.

If the user explicitly requests code in the response, include runnable test code adapted to the project. Otherwise, changed test files and a brief summary are sufficient.

### Accepted issues/ risks

The following can be disregarded when making a go/no go decision regarding merge into main:

- The technical row-by-row review in the [traceability matrix](../TEST-TRACEABILITY.md)
  is complete. The user confirms that the requirements in the uploaded source are approved;
  historical review noted four open clarification or verification entries; current status is maintained in the matrix. Q-08 is now closed. No
  separate requirements-owner approval is pending.
- A fresh UI inspection showed unresolved error/FAIL presentation with no usable runway
  data and unnamed weather controls in the accessibility tree. Findings that are not
  already tracked are drafted below, not filed.
- Any issue with label: wontfix or priority:low

Rätta och verifiera resultat när indata saknas
- Åtgärda det observerade Landing-beteendet. Visa neutralt “ej beräknat/indata saknas” för alla beroende värden och checklistor tills
  obligatoriska indata är giltiga. Visa aldrig `#ERROR!`, stale/default-liknande värden
  eller ett missvisande FAIL/PASS i detta tillstånd.
- Kontrollera tomt, delvis ifyllt, ogiltigt och giltigt scenario samt återhämtning efter
  ändring/rensning av indata för alla tre motorer och Take-off/Landing.
- **Klart när:** riktade regressioner bevisar neutralt tillstånd före beräkning, korrekt
  beräkning efter giltig indata och korrekt uppdatering efter ändring/rensning; inga råa
  beräkningsfel visas i gränssnittet.
  
**Q-08: stängd.** Åtgärd, testbevis och kvarvarande publiceringsförutsättning redovisas under [stängda punkter](TEST-TRACEABILITY.md#stängda-punkter) i spårbarhetsmatrisen (OFF-07).
