# Mutation and independent execution evidence

Frozen SHA 8db4e20b985febc9839407db95eea39b393943d3. Windows isolated disposable mutation checkout, separate from baseline and user's working repository. Exact command: node node_modules/@playwright/test/cli.js test <group args> --reporter=list; TEST_PORT=42720, EFB_COVERAGE=0, CI and EFB_RUN_WEBKIT removed. Baseline unit selection: --config=playwright.node.config.js tests/node/performance-inputs.spec.js tests/node/performance-limits.spec.js tests/node/dispatch-calculations.spec.js tests/node/dispatch-taf.spec.js tests/node/c56x-afm-data-calculations.spec.js tests/node/metar-observation.spec.js (46/46). Four focused Chromium groups one case each, all baseline 1/1 green:
- --project=chromium tests/calculations.spec.js -g 'C56X takeoff matrix covers wind, weight, flaps, anti-ice, RCC, slope and fluid'
- --project=chromium tests/engine-regression.spec.js -g 'C56X matches pre-update engine results'
- --project=chromium tests/metar.spec.js -g 'METAR validation rejects station mismatch, stale observations and invalid timestamps'
- --project=chromium tests/stress.spec.js -g 'a late METAR response for the previous airport is ignored'

Each local single replacement independently executed and original SHA256 restored in finally. No altered expectations, commits, patches to remote or deployment. Table lists the exact changed expression or guard and assertion result; these are synthetic faults only, not proposed production corrections.

| ID | File | Replacement | Result |
|---|---|---|---|
| M01 | js/performance-inputs.js | headwindKnots: speed * Math.cos(angle) → negative sign | KILLED expected positive, actual negative |
| M02 | js/performance-inputs.js | remove * Math.PI / 180 | KILLED independent cardinal wind assertion |
| M03 | js/performance-inputs.js | lower QNH threshold 900 → 850 | KILLED rejection assertion false/true |
| M04 | js/performance-limits.js | actual > available → actual >= available | KILLED exact equality boundary |
| M05 | js/performance-limits.js | workbook error '#' returns null → 0 | KILLED expected null got 0 |
| M06 | js/performance-limits.js | hw < -10 → hw < -15 | KILLED red vs amber warning |
| M07 | js/performance-limits.js | crosswind exceedance return 'red' → 'normal' | KILLED red vs normal warning |
| M08 | data/c56x/calculations.js | multiply computed interpolation by 0.9 | KILLED independent midpoint assertions |
| M09 | js/dispatch-core.js | Boolean(selectedProbable && selectedNoWind) → OR | KILLED both cases required |
| M10 | js/dispatch-core.js | if (token !== revision) return false → if(false) return false | KILLED stale publication assertion |
| M11 | js/dispatch-core.js | remove validity.end <= now from rejection | SURVIVED selected unit 46; direct synthetic witness baseline rejects expired report whose target is within its historical interval, mutant accepts |
| M12 | data/c56x/calculations.js | conditional deiceFluidFactor → constant 1 | KILLED focused deice factor assertion |
| M13 | data/c56x/calculations.js | return gradient minus high-weight turn correction → uncorrected gradient | SURVIVED focused OEI browser; source clause direct visual verified in 56XFM-13 AA PDF41/printed4-37 step10 and separate synthetic witness establishes non-equivalence. Source applicability unresolved; no numerical change proposed. |
| M14 | js/results-ui.js | if (ageMinutes > 60) → 120 | KILLED METAR age/warning assertion |
| M15 | js/results-ui.js | remove revision/ICAO stale response guard before console.info | KILLED late-response assertion |

13 KILLED, 2 SURVIVED, 0 equivalent/invalid detected in this selected panel (86.67%); killed by real assertion, not syntax error or timeout. Not exhaustive mutation coverage; do not lower or weaken tests. Mutation-results.json SHA256 d833e8b5c72e7f3dce73ac820d625b93ef8a81ad4687d69cb4d3b1d83d3ca99c; survivor-witnesses.json SHA256 438f37a14b9d7e5fa8b93d8261eb1c2ce7fd51f927e2dd79758ff90ad7c7fde3. Raw local data not published; these identifiers support authorized owner inspection. Follow-on proposals QA-DR-03 and QA-DR-06.

Exact line locators: M01 27, M02 25, M03 11 (performance-inputs.js); M04 15, M05 6, M06 31, M07 23 (performance-limits.js); M08 24 (C56X calculations.js); M09 107, M10 37, M11 353 (dispatch-core.js); M12 276, M13 553 (C56X calculations.js); M14 291, M15 396 (results-ui.js).

## Browser command batches (without modifying baseline)

Original npm run test:e2e selected 521 including both projects. Exact original env not preserved; could be EFB_RUN_WEBKIT=1 or CI flag, do not claim. Interrupted log SHA256 c05dba176f999b9e3d5738a37b9d54e83f8ae0cc870b9be3384d98442180c82b. 60 WebKit passes before interruption. Coverage 11 selected Chromium passes reported separately; focused mutation baseline means a duplicate test key may pass multiple times, not an additional distinct case.

Resumed: node node_modules/@playwright/test/cli.js test --project=chromium tests/dispatch-schedule.spec.js tests/initialization-and-limits.spec.js tests/next-leg.spec.js tests/recent-code-regressions.spec.js tests/ui-contract.spec.js tests/ui-feature-coverage.spec.js --reporter=list,json --output=qa-local-evidence/chromium-resumed-artifacts ; TEST_PORT=42723, EFB_COVERAGE=0, PLAYWRIGHT_JSON_OUTPUT_FILE=separate chromium-resumed-results.json. 77/77 passed. JSON SHA256 769ed295ef8e9eefc485b148c0a74906c750b7d3032c7ffda7c7401bd2143937.
Complement: same CLI/project/reporters, TEST_PORT=42722, EFB_COVERAGE=0, files engine-regression, metar, pwa, stress, afm-landing; grep-invert '12 exact table points|C56X matches pre-update engine results|METAR validation rejects station mismatch|offline asset installation downloads|a late METAR response'; separate complement artifacts/results. 44/44 passed. JSON SHA256 6c747c8489b73465dac8c4dd5b07eb8c9ae215c4922d416f36fba217bcf98dd2.
Remainder: TEST_PORT=42723, EFB_COVERAGE=0, files afm-performance-battery, browser-flows, calculations, custom-airport-dispatch, custom-airport-issues, dispatch; grep-invert 'independent workbook calculations leave the live workbook unchanged|Dispatch displays takeoff runway-distance checks from entered inputs|C56X runway evaluation accepts separate inputs without changing the live page|startup, takeoff/landing calculation and runway limits|C56X takeoff matrix covers wind, weight, flaps, anti-ice, RCC, slope and fluid|expired weather stays visible and leaves verified Dispatch unlockable'; separate remainder artifacts/results, 125 selected.
WebKit #37 targeted same CLI --project=ipad-mini tests/custom-airport-issues.spec.js:256 --reporter=list,json --output=qa-local-evidence/webkit-37-artifacts; TEST_PORT=42722, EFB_RUN_WEBKIT=1, EFB_COVERAGE=0; separate JSON result; 1 failed. WebKit remainder env same, files custom-airport-issues, dispatch, dispatch-schedule, engine-regression, initialization-and-limits, ipad-mini, metar, next-leg, pwa, recent-code-regressions, stress, ui-contract, ui-feature-coverage; grep-invert 'deletes the intended runway from a stale editor|rejects malformed runway identifiers|rejects single-digit runway numbers with directional suffixes|deleting an already removed runway preserves other runways|failed source activation preserves saved Landing choices|manual departure weather permits verification after invalidation|warns before removing a runway selected on Take-off and Landing|confirms changes to a runway used on both flight pages|invalidates Dispatch when a selected custom source is disabled'; separate remainder output, 201 selected. Two isolated ports, one worker per independent process. No test source changed.
Final counts see report.md; in-progress subsets not counted as complete. Exact project/file/location/title keys reconciled against 521 discovery.
