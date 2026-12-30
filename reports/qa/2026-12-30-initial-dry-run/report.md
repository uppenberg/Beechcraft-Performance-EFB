# Initial independent QA dry run — Beechcraft Performance EFB

**Status: COMPLETED initial dry run; release gates RED/UNKNOWN, no operational approval.** Audit date 30 December 2026 UTC. This is technical verification, not operational approval. No residual risk accepted. No issue filed, PR, merge, deployment, schedule or production-code/test/reference modification. QA workspace: qa/dry-run only.

## Executive disposition and gates — final

Frozen product: 8db4e20b985febc9839407db95eea39b393943d3 (app v0.96.8). QA procedure DOT-QA-SPECIFICATION.md v1.7 and .agents/skills/continuous-qa/SKILL.md, plus scope, hazard, compliance drafts. Baseline is detached frozen product SHA, not two QA-document commits ahead of main. Main observed at frozen SHA on read-only GitHub comparisons before and throughout all authorized QA writes; immediately before final report it is still identical. Post-write check recorded by coordinator. Three independent specialist passes (runtime; code/test; safety/regulatory) and coordinator cross-checks. This is one initial dry run, not activation.

| Gate | Final result | Basis |
|---|---|---|
| Product quality | RED | Reproduced registration/engine mismatch and post-expiry transfer; malformed TAF cases produce older or incomplete usable weather. |
| Test quality | RED | Current same-SHA CI WebKit failure independently reproduced; critical fault coverage gaps incl 2 surviving non-equivalent mutations; tests otherwise extensive and many pass. |
| Safety | RED | Potential plausible wrong-aircraft result/expired weather use; AFM accuracy only scoped; configuration/applicability and qualified residual-risk acceptance absent. |
| Data integrity | RED | Synthetic corruption accepted by runtime and stale/invalid weather paths confirmed; source freshness absent. Actual structural airport check passes. |
| Regulatory compliance | UNKNOWN / AMBER evidence | Applicable operational approval, intended use and operator evidence not established; source-backed accuracy partial. No compliance determination. |
| QA integrity | AMBER | SHA isolation verified, fail-closed per operation; evidence incomplete; catalog CI gate order and current requirement/hazard traceability gaps; future rulesets/independent review recommended, not configured. |
| Documentation | AMBER | Good technical instructions and existing matrix; broken frozen links and conflicting weather-source documentation, portable source attestation missing. |

Recommendation: **block technical release/operational acceptance of this baseline pending disposition and independent retest of P0/P1 findings and evidence gaps**. Do not equate any test pass with aircraft authorization.

## Capability matrix and practical execution

| Capability | State | Evidence/current boundary |
|---|---|---|
| GitHub read access, branch/main comparisons, CI history | EXECUTED | repository connector successful; exact SHA + artifact digest verified; all 34 tracker items deduplicated. |
| Separate working copy/terminal | EXECUTED | Two isolated Windows checkouts, frozen detached SHA; separate Linux cloud checkout, same SHA, no production tracked diffs. Windows Git 2.56.1, Node 26.13.0, npm 11.20.0, Chrome 159.0.8154.113; Linux Git 2.56.1, Node 24.24.0, npm 11.21.3. |
| Dependencies | EXECUTED | 111 dev dependencies installed using lockfile; inspected scripts before execution. No npm test pretest catalog-update side effect on repository; ran commands separately. |
| Browser/app | EXECUTED — full discovered selection accounted | Local isolated HTTP test server and real Chrome/WebKit on Windows; separate server ports and one worker per batch, no remote deployment. Cloud system Chromium wrapper exists but executable missing and Playwright download unavailable in recovered cloud environment; Windows alternative works. |
| Lint/typecheck/catalog/unit, independent probes | EXECUTED | exact results below; strict checks have narrow scope. |
| Browser Chromium/V8 coverage | EXECUTED scoped | Selected 11 independent Chromium tests measured; same-SHA existing CI full Chromium coverage separately. No claimed combined Node/WebKit coverage. |
| Local fault injection/mutation | EXECUTED scoped | 15 temporary isolated replacements, restored original hashes; 13 killed, 2 survived, no invalid/equivalent observed in selected set. |
| Official current requirements | STATIC REVIEW | EASA official sources with current check 30 Dec 2026; EUR-Lex robot challenge prevents full post-March line-by-line check; no policy bypass. |
| Applicable independent AFM/PM | PARTIAL EXECUTED | Actual local C56X source direct visual spot-check + runtime comparisons; BE20/B190 authorized historical workbooks and operator materials located but complete approved aircraft-specific AFMs/native Excel recalculation and effectivity not established. |
| Real target device/cockpit | BLOCKED | Browser iPad-mini WebKit emulation only; physical device, real iPadOS/PWA install/reliability, glare, turbulence, offline storage, user acceptance and operator training not tested. |
| QA evidence writes | EXECUTED / VERIFIED target | QA branch reports/qa/README.md explicitly allows dated sanitized report; authorized QA-only writes completed under explicit branch/path. No raw private evidence published. |

## Baseline and actual static/Node runs

Commands inspected at frozen package.json. Actual independent Linux commands run separately 30 Dec after recovery:
- npm run lint — exit 0. ESLint covers js/, sw.js, tests; not data/c56x or tooling.
- npm run typecheck — exit 0; strict only js/performance-inputs.js, js/performance-limits.js.
- npm run catalog:check — exit 0; 320 discovered cases, 30 other checks, 8 reference values, current workbook.
- npm run airports:check — exit 0; 1,449 rows, 0 formatting/0 other findings; structural only.
- NODE_V8_COVERAGE=... npm run test:unit — exit 0, 58/58 (7.6s); Windows prior same 58/58 (11.5s). No double counting.
- npm audit --json — exit1 four moderate package paths, one minimatch advisory; npm audit --omit=dev --json exit0 zero advisories in prod lockfile, not coverage of vendored scripts. GHSA-p9q2-3w37-w9wr affects installed minimatch 11.0.10; patch 11.0.25, audit no automatic fix available; dev ESLint 10.16.0. No malicious exploit test. Vendored SheetJS 0.20.3 and HyperFormula 3.5.0 provenance/advisory/license review remains separate.
- Independent deterministic seeded property/differential probe (0x5EED2026): 10,000 wind scenarios, 70,000 checks against independent dot/cross vector equations, reciprocal/rotation/norm; 10,000 independent distance-limit comparisons and 22 boundary checks passed. Pure functions; no AFM/flight claim.
- Disposable copy test catalog plus one synthetic declaration: stale check fails and copy unchanged, sync then check passes and file changed, original tracked file unchanged. Establishes CI gate order can mask stale artifact.
- Direct vm load in exact C56X loader order; 12 directly source-verified fixtures match production distance/VREF/VAPP, 36 exact assertions. Independent visual review and second independent runtime pass; see source table below.
- All four XLSX archives ZIP CRC verified and XML workbook parsed; no linked external workbook entries, formula cells 928/1,017/931 (three BE20 workbooks) and 4,854 B190. This validates package readability, not formula conversions/Excel native or source accuracy. Historical workbook source acceptance preserved, independent differential not done.

### Node execution per suite (actual 58/58)

| Suite | Passed | Oracle assessment |
|---|---:|---|
| airport-data-validation | 1 | VALID schema, insufficient runtime semantic/source validation |
| c56x-afm-data-calculations | 7 | VALID sampled source literals and calculation regression; self-table expected values insufficient source independence/exact full inventory |
| coverage-report | 2 | VALID scoped collection/excluded files; denominator limits |
| dispatch-calculations | 11 | VALID injected orchestration and revision; mocks insufficient end-to-end safety |
| dispatch-presets | 3 | VALID persistence and UTC defaults; no operational data oracle |
| dispatch-runway-selection | 3 | VALID selected filtering/variable-wind assumption, independent true/magnetic and conservative policy unresolved |
| dispatch-taf | 8 | VALID wrapped/cancelled/UTC cases; INSUFFICIENT malformed semantic/explicit winds and expired-now case M11 |
| metar-observation | 1 | VALID current observation distinction |
| performance-inputs | 4 | VALID independent cardinal and boundary cases, additional property test passed |
| performance-limits | 15 | VALID precision, missing/threshold; missing runtime source not fully covered |
| source-integrity | 2 | VALID checked-in offline bytes and import inclusion; not pre-calculation integrity of downloaded assets |
| test-catalog | 1 | VALID separate stale fixture gate; CI order MISLEADING |

### Browser existing evidence (not a fresh Dot run)

GitHub Actions exact frozen SHA run https://github.com/uppenberg/Beechcraft-Performance-EFB/actions/runs/52776296709 ; static/catalog/Node 58 passed, browser job 506 passed, 14 skipped, 1 failed, 0 flaky (Chromium 259/259, iPad-mini WebKit 247 passed/14 intentional Chromium-only PWA skipped/1 failed); deploy skipped. Browser report artifact 18252628422 SHA256 a61072e4aec5d368bdfe480337e4cf3c1f3568ec55db0afa8334ae17a602b027 independently downloaded and hash matched. Coverage artifact 18252714537 also independently downloaded; exact SHA256 71d987ed89858960b12ebca758cb4eec823f9ed2c30038fb44e5169f2461db14 and parsed summary/status match. 4,402 script samples, four other source versions discarded, no missing primary pages. Report warns whole-job failure; Chromium tests themselves all passed. Both expire ~2027-01-13 15:35 UTC; preserve authorized metadata, not raw files in public branch.

| Browser spec | Chromium CI pass | WebKit CI pass/skip/fail | Test quality assessment |
|---|---:|---|---|
| afm-landing | 2 | 2/0/0 | VALID independent literal fixture now visually spot-confirmed 12 exact points and UI workflow; narrow scope |
| afm-performance-battery | 5 | 5/0/0 | VALID 255 golden app regression values, not independent AFM oracle |
| browser-flows | 32 | 32/0/0 | VALID functional flow; synthetic inputs/mocks, physical device unknown |
| calculations | 11 | 11/0/0 | VALID scoped calculations, not certified range |
| custom-airport-dispatch | 2 | 2/0/0 | VALID selection and transfer; runtime source constraints partial |
| custom-airport-issues | 24 | 23/0/1 | Failed #37 test navigation; remaining assertions unverified in failing invocation |
| dispatch-schedule | 9 | 9/0/0 | VALID UTC schedule; no actual flight/TAF provenance |
| dispatch | 59 | 59/0/0 | VALID selection, transfer and warning cases covered; expiry test INSUFFICIENT/MISLEADING current pass |
| engine-regression | 5 | 5/0/0 | VALID four workbook + C56X reviewed regression; no fresh native independent recalculation; M13 |
| initialization-and-limits | 36 | 36/0/0 | VALID startup/limits; storage-fault identity path insufficient |
| ipad-mini | — | 3/0/0 | VALID emulator constraints; no physical validation |
| metar | 23 | 23/0/0 | VALID mocked freshness/fallback; live provider availability not established |
| next-leg | 5 | 5/0/0 | VALID state transitions |
| pwa | 14 | 0/14/0 | VALID Chromium-specific lifecycle checks; WebKit intentional skips are not a pass and actual iPad storage/update unverified |
| recent-code-regressions | 8 | 8/0/0 | VALID scoped historical regressions |
| stress | 5 | 5/0/0 | VALID bounded stress, not performance certification or physical workload |
| ui-contract | 3 | 3/0/0 | VALID DOM contracts, accessibility incomplete |
| ui-feature-coverage | 16 | 16/0/0 | VALID user-flow checks; clinical/operational HF not assessed |

All 30 spec files inventoried and sampled against risk-critical assertions. The labels above describe the evidence sampled, not an exhaustive independent per-assertion proof. No claim of redundant/obsolete/flaky status without evidence. Source integrity/semantic faults and surviving mutations are specific inadequacies. #37 repeated failure is a reproducible invalid precondition, not evidence of product recurrence; see QA-DR-07. Historical passing CI on parent (only four agent docs changed at baseline) not immunity.

## Independent browser execution — final reconciliation
Original Windows E2E run selected 521 (exact original environment flags not preserved); interrupted after 60 WebKit passes, no final JSON from that invocation. Resumed in disjoint groups and dedicated local server ports. Independently re-ran exact #37 WebKit test: exit1 75.83s, timeout 60s at line333, same hidden control; result digest 0250878a9777082caa8ff9f55174f4554d73e67f929d289b04ef21fc95d7dd22. A selected Chromium coverage run 11/11 pass in 57.6s. Further batches and baseline cases were reconciled using exact project/file/location/title keys against complete discovered selection. FINAL 16:18:01 UTC: **521 selected, 506 passed, 1 failed, 14 explicit skips, 0 unrun, 0 conflicting, 0 unmatched**. Chromium 259/259 pass (77+44+125+11+2 distinct baseline cases), 0 fail/skip. WebKit/iPad-mini 247 passed, 1 failed (#37), 14 intentional Chromium-only PWA skips (262 selection). Final WebKit remainder 187 pass +14 skip exit0, 14.8 min; no other failure. Two duplicate focused baseline runs collapsed. Final reconciled runtime-checkpoint.json SHA256 7f44c8c96bb50159ffeb89303e016227e0d4f7b19c4609f6697b6253b5f5deb4 includes all 521 exact identities and outcomes, per-file totals and log hashes; Chromium remainder JSON 9f462b5bd9969383a996cfa054eb1e823be8e30cd8bf9e86189df1876bd3e89a; final WebKit log 648aa54eb9cbe102f55e9b3a5c274e86727721750203ba5157824a18e3e0d763 and JSON b2f7ed800796aff8297db1a4b90a42689a3751e2cf249139c2b67c8be5012195. Completed local result matches historical CI on exact SHA but is independent execution. Not one uninterrupted invocation: interrupted original + resumed disjoint batches and selected baseline cases. Tests were not changed. Both baseline/mutation tracked sources checked clean; no child test processes left. The #37 independent Chromium case passed (15.8s), and separate WebKit diagnostic v1 immediate continuation before delayed auto-switch left Dispatch visible; v2 waits for switch and reproduces hidden verify after reload, explicit Dispatch navigation restores verification without page errors. V2 SHA256 954f4743a8ea51c39644eb9e97ab819e915f5ad5090a819b16dfbf4459a5d692. Diagnostic separate from original, not a replacement pass. Per-file final local outcomes equal existing CI table above, each independently reconciled; #37 failed remains, never suppressed.

## Coverage and effectiveness

Independent selected 11 Chromium browser cases: lines/statements 7,164/9,180 (78.03%); branches 2,220/2,476 (89.66%); functions 338/416 (81.25%). 188 script samples, no mismatches/closed pages. Coverage-summary SHA256 9206901314e6b229abd2ffcae6a879702c725a9975d9a57973622f047a48c7c2. Selected lower-coverage modules offline-ui 43.31%, local-service-worker-cleanup 41.17%, dispatch-ui 65.54%, dispatch-core 71.97%, aircraft-ui 73.25%, C56X calculations 82.85%; performance-inputs lines 100%, branches 89.36%. NOT comparable to full suite without same set. Existing exact-SHA CI Chromium coverage: lines/statements 8,660/9,180 (94.33%), branches 3,708/3,730 (99.41%), functions 401/420 (95.47%). Whole CI browser job failed, no claim of whole-green product.

Coverage exclusions: WebKit, Node, workers/service worker, additional pages, inline HTML JS, CSS, data tables/XLSX/vendor libraries; unloaded files lines zero, functions/branches absent from denominator. V8 conversion measures execution not assertion quality. Attempt at separate Node V8 coverage yielded transformed source offset mismatches on four modules; discarded aggregate as invalid comparison rather than presenting it as coverage. Structural inventory independently parsed the actual frozen matrix: 112 unique requirements/scenario headings (79 P0, 32 P1, 1 P2), versus historical matrix 110. 99/112 (88.39%) have direct test-file links or reverse catalog links to extant files; 59 direct, 85 reverse, overlapping. 13 have neither (C56-06, C56-14, C56-16, C56-17, APT-09, APT-10, METAR-12, OFF-09, DSP-10, QA-01, QA-02, QA-05, QA-06); manual/meta or missing mapping, not necessarily untested functionality. See traceability-inventory.json. This is linkage coverage only, not assertion or independent correctness coverage. Systematic requirements/hazard coverage cannot be expressed as a current approved correctness percentage: historical matrix 110 rows (35 verified within sample/60 partial/8 no directed test/4 unresolved/2 manual/1 NA, earlier SHA), no full current disposition or approved hazard ID inventory. Audit-oriented provisional hazard-family matrix below (partial scoped evidence).

## Mutation and fault injection

Separate disposable checkout; one replacement each, restore original bytes in finally, no commits, no mutation expected-value changes. Baseline selected 46 Node tests and four focused browser tests pass. Mutation-results.json SHA256 d833e8b5c72e7f3dce73ac820d625b93ef8a81ad4687d69cb4d3b1d83d3ca99c; survivor-witnesses.json SHA256 438f37a14b9d7e5fa8b93d8261eb1c2ce7fd51f927e2dd79758ff90ad7c7fde3. Killed are assertion failures, not syntax/compiler crashes.

| ID | Fault | Outcome |
|---|---|---|
| M01 | Wind sign | KILLED |
| M02 | Degrees/radians | KILLED |
| M03 | QNH minimum | KILLED |
| M04 | Equal-distance boundary | KILLED |
| M05 | Missing to zero | KILLED |
| M06 | Tailwind threshold | KILLED |
| M07 | Crosswind warning | KILLED |
| M08 | Interpolation bias | KILLED |
| M09 | One landing wind case | KILLED |
| M10 | Stale dispatch publication | KILLED |
| M11 | Permit expired TAF with historical target in validity | SURVIVED (46 Node tests); direct witness non-equivalent, baseline rejects, mutant accepts |
| M12 | Deicing factor | KILLED |
| M13 | Remove high-mass C56X turning climb reduction | SURVIVED (focused real browser test); independent source and direct runtime witness confirm non-equivalence |
| M14 | METAR age | KILLED |
| M15 | Stale response guard | KILLED |

13/15 = 86.67% selected non-equivalent mutation score, NOT whole test suite/mutation coverage. No equivalent/invalid mutant reported in this deliberately selected panel. Risk-prioritized extension: missing data/aircraft configuration/time expiry guards, higher-mass turn, all-axis breakpoints and source integrity, independently approved reference expectations, not merely optimize a number. M11 and M13 proposals link test requirements without changing baseline source.

Independent exploratory browser fault probes: exact registration write failure demonstrates new selected identity plus old calculations; expiry test demonstrates stale alternate transfer after weather-expired warning; custom runway missing surface still yields C56X outputs (scope/approved crew gate investigation). Independent pure Node malformed TAF probes and injected corrupt/duplicate airport payload accepted by loadAirportDatabaseRows establish separate failure paths. See proposals for detailed reproducible evidence, risk distinctions and non-duplication.

## Application scope, source accuracy and data integrity

Implemented static PWA: three aircraft families, six registrations, four unique Excel workbooks (BE20/B190), C56X source table engine; takeoff/landing, dispatch/alternate wind, engine-out and climb checks, calculations, weather METAR/TAF/mixed manual, runway selection/custom data, settings/presets, offline version/update. No M&B module established; no defect inferred from undefined/planned features. Flight-record capture is existing issue #53, regulatory applicability/alternative procedures must be established. Intended iPad mini A17 Pro portrait; browser simulation only. App code has modular ES modules but large UI files (dispatch-ui 1,657 lines, offline-ui 905, airport-ui 881, c56x-ui 795), central state/async orchestration and shared UI-engine coupling deserve targeted refactoring after safety guard tests, not speculative rewrite. lint excludes C56X source and tooling, typecheck narrow; expand standards proportionally once risk-specific tests established.

AFM: direct local full 56XFM-13 Model 560XL U.S. Configuration AA source actual PDF SHA256 f7fbbdf2ca50f13f66180482f7c4c5845824c841d167d025238ad4a0b6d6308b. Private original never copied to GitHub. Source copy identity differs from subset fixture hash; source reviewer saw actual chart pages. Figure 4-44 PDF pp518/519/524/531, printed pp4-494/495/500/507, flaps35, zero slope, actual landing distance before operational factors; 12/12 existing AFM-01..12 fixture cells and speed headings direct visual match, 36/36 exact runtime distance/VREF/VAPP assertions. Direct source p41 printed 4-37 step10 verifies turning-climb threshold distinction, M13 non-equivalence; one source example dry takeoff baseline distance AFM-TO-EX-4-37 (1/1) matches under source configuration, only raw dry distance; no wet factor or speed verification. Actual p5 printed4-5 low-temp/alt chart-min rule: common pressure-altitude wrapper clamps to 0; direct raw helper below min returns null but normal UI routes use wrapper and minimum0, so no established product defect. Need regression for wrapper preconditions, not numerical change. Section IV paved dry/wet constraint, Section VII adverse runway advisory distinct; generic app factors not proof of approved contamination performance. Takeoff route currently dry chart + factors, does not credit reversers. No invented operational requirements or tolerances. Full per-cell inventory/direct visual audit, source effectivity, serial/temporary changes and selected C56X/BE20/B190 performance across mass/temperature/PA/wind/slope/RCC/engine-failure/weight envelopes not completed. Local operator materials point to Part-CAT Class A for BE20/B190; uncontrolled copy, not proof this app is approved; no private text/operator identity disclosed. User previously accepted workbook oracle; native independently recalculated workbook differential and actual aircraft-specific AFM revisions still unverified.

Airport data: 1,449 unique runway identity rows, 317 airports, structural check no findings; 565 missing/empty OEI incl307 full runway, 960 absent path; six zero declared takeoff distances, eight zero LDA full rows, not necessarily errors (closed/not applicable possibilities); no negative distances or TODA/ASDA<TORA in actual dataset. No field-by-field official AIP/AIRAC acceptance or notices control, no source metadata. Runtime synthetic invalid/duplicate records accepted; scope existing #15/#30, no production row accused. Weather official authority/fallback source verification is distinct from synthetic parser tests. METAR-SOURCES.md documents old three-provider chain while actual code skips worker; linked #41/#57. For stale/failure/current data, existing tests strong regression but actual discovered defects and unsupported fields remain. No modification of airport/weather reference data.

Human factors: test iPad mini emulation, portrait, visible controls, dark appearance, direct UI and error-context inspection; exact trace confirms hidden Dispatch test after tab restoration. Potential wrong selected registration and current-looking expired Pass materially mislead; possible missing surface applicability, not established if approved crew procedure mitigates. Physical iPadOS, touch in turbulence, luminance/day/night, cockpit workload, installation/update and screen reader/keyboard are not independently validated; no cockpit trial or operational signoff. PWA 14 Chromium lifecycle tests and declared skips; cannot generalize to iPad WebKit actual installed app. Preserve selected failure screenshots as locally authorized evidence; no raw private material in GitHub.

## Provisional hazard/requirement verification matrix

No approved numerical risk scores/IDs; severity potential consequence, likelihood unquantified, human approval outstanding. This limited matrix tracks ten observed audit hazard families, not a fully enumerated approved denominator. None is operationally closed.
| Proposed ID | Candidate requirement/control | Independent evidence | Status / next |
|---|---|---|---|
| H-QA-REG | correct registration/workbook identity at calculation | fault-injected selector/engine mismatch | RED QA-DR-01 |
| H-QA-WEATHER | current valid weather and transfer provenance | expiry and malformed group probes | RED QA-DR-02/03, #31 |
| H-QA-SOURCE | accurate, current applicable independent source | 12 direct visual landing fixtures + one dry example; effectivity unknown | PARTIAL QA-DR-05 |
| H-QA-OEI | engine-out/turning-climb branch & warning | M13 survived, source-backed branch, current source scope | PARTIAL QA-DR-06 |
| H-QA-DATA | identity, integrity and current airport/declared data | actual structure passes; synthetic invalid accepted, metadata missing | RED #15/#30 |
| H-QA-ENVELOPE | no unsupported runway/weather/configuration calculations | custom runway unknown surface accepted; qualified policy unknown | UNVERIFIED QA-DR-09 |
| H-QA-LIMIT | unit, precision, interpolation/limit behavior | 20k property scenarios, selected mutations killed | PARTIAL outside approved source matrix |
| H-QA-OFFLINE | coherent offline version and recovery | historical CI PWA Chrome real test; physical iPad/emulation caveat | PARTIAL |
| H-QA-HF | distinguish unavailable, stale, aircraft and current controls | observed stale pass and registration error; tab failure | RED QA-DR-01/02/07 |
| H-QA-TRACE | version/source/test integrity and records | catalog gate order mock, absent portable source reports, records issue | AMBER QA-DR-04/05, #53 |

Current approved requirement and hazard coverage rate UNKNOWN; do not convert historical 35/110 to current requirement result. Next work: owner-approved requirements IDs + hazard inventory, each linked to independent source and actual current test outcome, disposition by risk. No autonomous release.

## Regulatory discovery — checked 30 December 2026

- EASA Easy Access Rules Air Operations Rev24, March 2026, published 27 March, https://www.easa.europa.eu/en/document-library/easy-access-rules/easy-access-rules-air-operations. Binding Regulation (EU) 965/2012 vs AMC/GM and nonmandatory SIB distinguished.
- CAT.GEN.MPA.141(b) Type B classification / operational approval candidate, https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-air-operations?erules-id=ERULES-1963177438-12292 ; SPA.EFB.100(a,b) Reg 2024/1111 and AMC5(b)(3), ED Decision 2025/010/R: authority approval/risk assessment/HMI/admin evidence, independent reference accuracy, pre-calculation data integrity, representative conditions, retention of inputs/outputs, version and cross-check procedures. https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-air-operations?erules-id=ERULES-1963177438-13170. Actual intended operational use, type B classification and authority approval not established.
- If NCC applicable NCC.GEN.131/AMC4(b)(2), ED2019/008/R operator assurance (not same as CAT approval process), https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-air-operations?erules-id=ERULES-1963177438-13231. No NCO/NCC applicability assumed.
- Part-CAT Class A takeoff/landing rules e.g. CAT.POL.A.205 clearway check existing #28, A.230/.235 dry/wet and contaminated; source https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-air-operations?erules-id=ERULES-1963177438-12572. CAT.OP.MPA.300/.303 arrival LDTA applicability separate, https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-air-operations?erules-id=ERULES-1963177438-12875. Must determine aircraft/operation applicability and approved method before claiming compliance.
- SIB 2024-14 issued 16 December 2024, no supersedure identified: https://ad.easa.europa.eu/ad/2024-14. Nonmandatory safety guidance emphasizes independent actual AFM or reference-source accuracy tests under representative and corner conditions, not output-generated baseline acceptance. Partial source verification only.
- Post-Rev24 EASA regulations index https://www.easa.europa.eu/en/regulations/air-operations shows 2026/781 FSTD, 2026/1979 air taxi/EMS/single pilot FTL, 2026/2758 OCP/EDTO; no direct EFB amendment indicated by titles. EUR-Lex 25 May 2026 consolidation identified https://eur-lex.europa.eu/eli/reg/2012/965/2026-05-25; robot check blocked complete text of newer individual acts; line-by-line currency NOT established. No bypass, changes to approved baseline or legal compliance claim.
- Swedish authority AOC EFB evaluation/notice information https://www.transportstyrelsen.se/sv/luftfart/flygbolag/ansokningar-och-checklistor/ ; confirm applicable process with qualified operator. No approval sought during dry run.
- Regulation applicability matrix: CAT approval UNKNOWN; independent accuracy PARTIAL; data integrity RED/partial technical evidence; currency UNKNOWN; HF/device/operator procedure UNKNOWN; records/traceability UNKNOWN (#53); no residual-risk acceptance. M&B not established as implemented; no failure inferred. CS-25.1302 not automatically applicable to independent EFB; no assurance framework assumed binding merely by citation in spec.

## Documentation and process

Reuse TESTING.md, TEST-TRACEABILITY.md, CONTRIBUTING.md, METAR-SOURCES.md, data/dispatch-presets.md, AGENTS.md, docs/agents, tools/afm-audit/AGENT-PROTOCOL.md and c56x-reference-review skill, catalog. Broken links: eight occurrences in traceability to absent five unique reports, four in TESTING incl absent AFM report and bad ../TEST-TRACEABILITY.md link; local reports not all tracked and history not portable. Proposed sanitized exact-SHA manifest plus source attestations, not deletion; no archive/removal or source PDF upload. docs/agents domain guidance references GLOSSARY/ADR absent in frozen repo; document known limitation rather than infer missing functionality. Weather doc alignment as linked existing issue. Assess architecture risk around shared state, immutable snapshots, storage exceptions, input provenance, workload before refactoring. CI actions use read-only jobs but deployment job has explicit pages permissions and triggers only main; no Actions run triggered, no production settings changes.

Next work package (proposal): 1 registration identity safety; 2 freshness/TAF and source integrity; 3 WebKit test-navigation and surviving critical test gap, 4 source/oracle/applicability + QR records, 5 catalog gate/security and docs. Proposed isolated branches in issue-proposals.md; no branch created. Re-run independent safety probes, exact browser suites and source tests with agreed evidence before human review. Add protected baselines, least privilege/branch rulesets, mandatory independent review and CODEOWNERS only after explicit approval. Future agent calibration: blinded known bugs and wrong expected values, mutation witnesses, stale sources, duplicates, injected instructions and missing environment, evidence completeness and no target metric compromise. No schedule enabled.

## Evidence provenance and write log — completed
Local-only private evidence: original Windows partial E2E log SHA256 c05dba176f999b9e3d5738a37b9d54e83f8ae0cc870b9be3384d98442180c82b; mutation, coverage and short probe digests above. Linux actual command log hashes: lint 46ce09b947c1930e74b77a7f1d6b53de167438f09c4abc9d982323f32df2fe67; typecheck 1c6b2ddf1d31e7c96a68703e6322dc98f1ae814c7142ba96f079887d4ace41fe; catalog 2604ec111f865abce0ba13268007454b3aa5fcaef0958d8ff8331133e09137f4; airports e5453d8988e2a3f11cd31bae4a4d317e89c857974add8a2a110f7a8e13c996a8; unit fe368330ae01cbeb35ee1bc19ae6a05a2a54abcdb519e75e9f5fe275b82947c4; npm audit 1269ff3a24378590087533d3bf23c0925f25c0dd34e5f4b973e60f5ff3eb880f, prod 29286bfe9d0231467b799f2caa1e2b66ed7e2391bba768e09a34c2083. These hashes identify raw local evidence, not publication or guaranteed permanent storage. CI links to existing artifacts available until stated expiration. The issue proposals were written as English QA documentation only to qa/dry-run, commit 9750e6ec10cea7b4eb42f1db8dab7f08f78a19b5; no GitHub issue mutations. Additional exact evidence for #37 diagnosis added to issue-proposals.md (fa58548f2eac0a343b3af36d7b01d3315268e873). This is the final reconciled report. Only four dated QA files were created/updated on qa/dry-run; prior QA docs unchanged. No writes to main, product code, tests, expected values, data, issues, PRs or settings; no scheduled EFB operation activated. Main read-only comparison immediately before this final update returned identical SHA 8db4e20b985febc9839407db95eea39b393943d3. All local tracked diffs empty. No production deployment by this audit. 
