# AFM performance review: historical comparison

**Review date:** 2026-12-13  
**Historical app snapshot:** v0.64, commit `1fb8f47416fde42a4d53e3298de7ed3f7582b174` (2026-11-13)  
**Current app snapshot:** v0.96.5, commit `108112e4407cb5aebeba4005cdf0cd997487e678`

## Executive summary

The previously reported BE20 and B190 deltas are explained by a known app-startup synchronization correction, not a change to their AFM performance data. The old v0.544 comparison captured the displayed RCC 6 without synchronizing it to the workbook. Startup synchronization was fixed on 2026-11-10, before the requested v0.64 historical snapshot. Its recorded before/after values exactly match the differences below.

**KVL is the exception:** its workbook was corrected on 2026-11-23. The RCC landing-distance factors changed, including RCC 6 from **1.43 to 1.67** (+16.8% to the factor). The battery now asserts the corrected factor series in the SE-KVL-specific test.

| Registration | Aircraft | Historical finding | Data/app conclusion |
| --- | --- | --- | --- |
| SE-LTL | BE20 | v0.544 takeoff TOR/TOD/ASD: 558/1484/1021 → synchronized: 522/1387/954 | Matches the documented startup correction. Workbook unchanged. |
| SE-KVL | BE20 | Workbook changed 2026-11-23; RCC landing factors corrected | Real input-data change; corrected factors are now directly asserted. |
| SE-MJU | BE20 | No dedicated historical output fixture | Workbook unchanged; separately exercises the full scenario battery. |
| SE-MHU | B190 | v0.544 landing up/down: 2112/1371 → synchronized: 1938/1258 | Matches the documented startup correction. Workbook unchanged. |
| SE-RIJ | C56X | Historical sample raw takeoff/landing distances and VREF/VAPP show no delta | Sample matches; this does not negate other table/calculation changes listed below. |

## What the tests cover

The scenario battery creates an independent Playwright test for each registration above. Each workbook registration is opened and calculated in its own test. C56X is explicitly tested as SE-RIJ. Input axes are varied independently (not as a full Cartesian product) across elevation, temperature, RCC, slope, weight limits, wind, QNH, anti-ice, flap choices and the applicable takeoff technique/reverser controls.

The BE20/B190 workbook cases check that outputs remain calculable; they are not independent AFM transcriptions. C56X cases compare raw distances before operational factors separately from factored distances. Exact C56X Figure 4-44 source checks remain in the dedicated AFM fixture. The historical app outputs are regression evidence only—not AFM truth.

## Why the earlier reported outputs differ

### BE20 SE-LTL

The v0.544 baseline records displayed RCC 6 but did not dispatch the control-change event that copies RCC into the workbook. On 2026-11-10, `initializeWorkbookInputs` was added to synchronize visible mass, RCC, flap, anti-ice and technique inputs before rendering results. The separate approved startup-sync record gives:

| Output | v0.544 unsynchronized | After synchronization | Difference |
| --- | ---: | ---: | ---: |
| Takeoff TOR | 558 | 522 | −36 (−6.5%) |
| Takeoff TOD | 1484 | 1387 | −97 (−6.5%) |
| Takeoff ASD | 1021 | 954 | −67 (−6.6%) |

`data/se-ltl.xlsx` has the same Git blob at the historical and current snapshots. The changed displayed results therefore come from applying the already-visible workbook input consistently, not changed source performance data. These are workbook outputs, not raw AFM chart readings.

### BE20 SE-KVL

Commit `de225d5` (2026-11-23) replaces `data/se-kvl.xlsx`. Comparing the workbook's `Dropdown lists` sheet shows the landing RCC factor series changed:

| RCC | Before correction | Corrected | Factor increase |
| ---: | ---: | ---: | ---: |
| 1 | 2.66 | 2.90 | +9.0% |
| 2 | 2.46 | 2.70 | +9.8% |
| 3 | 2.16 | 2.40 | +11.1% |
| 4 | 1.96 | 2.20 | +12.2% |
| 5 | 1.76 | 2.00 | +13.6% |
| 6 | 1.43 | 1.67 | +16.8% |

The takeoff factor column was unchanged. These are the workbook's landing RCC factors, not app-added runway factors layered on top of AFM distance. Since the old factor series is wrong, do not use it as an AFM performance baseline. The SE-KVL scenario test asserts the corrected six-value series and exercises landing outputs for RCC 1–6 individually.

### BE20 SE-MJU

`data/se-mju.xlsx` is unchanged between the historical and current snapshots. There is no separate approved v0.544 output fixture for this registration, so the report does not invent a numeric historical delta. Its independent registration-specific battery test covers the requested scenario inputs.

### B190 SE-MHU

As with SE-LTL, the approved v0.544 baseline showed RCC 6 but did not synchronize it to the workbook before capturing results. The startup-sync record documents the resulting landing-output correction:

| Output | v0.544 unsynchronized | After synchronization | Difference |
| --- | ---: | ---: | ---: |
| Landing distance, flaps up | 2112 | 1938 | −174 (−8.2%) |
| Landing distance, flaps down | 1371 | 1258 | −113 (−8.2%) |

`data/B190.xlsx` is unchanged between the historical and current snapshots. This difference is the synchronization correction, not an AFM data revision. It is still an app-output change and remains documented as such.

### C56X SE-RIJ

For the fixed historical sample, raw/unfactored takeoff distance is **2754.636 ft** in both versions, raw landing distance is **2856.693 ft** in both, and VREF/VAPP remain **112/118 kt**. Those sampled values match, but the runtime source tables did change on 2026-12-04 (`11f9500`), including Flaps 7 takeoff, climb-gradient, gross-climb-gradient and landing-distance data. Calculation changes also include step-based slope correction/capping V1 at VR (`a1ba814`, 2026-11-17) and clamping below-minimum chart temperature (`0803f4b`, 2026-11-18). The sample is not a full table-by-table equivalence claim.

## Comparison limits and provenance

- The quantitative historical fixture is app v0.544 generated 2026-11-09. It is older than, but not the same build as, the requested v0.64 commit from 2026-11-13.
- The SE-LTL/SE-MHU “after synchronization” values are documented in `tests/references/startup-sync-changes.json`; they explain the v0.544 deltas. They are not independent AFM values.
- No dedicated historical output fixtures exist for SE-KVL or SE-MJU. KVL's old factor cells are compared directly with the corrected workbook cells; no historical app output is inferred from them.
- Workbook distances are rounded app outputs, not independently isolated AFM chart values. C56X comparison uses raw distances before RCC/performance factors where available.
- RCC, anti-ice/deice, reverser, slope and wind adjustments remain operational/application behavior and must not be conflated with raw AFM source data.
- BE20/B190 inputs are externally verified workbooks per the repository's test documentation, but this report does not independently audit their source AFM revisions or applicability.

## CI evidence

The v0.544 comparison above was a one-time investigation to understand the then-current engine. The AFM scenario tests do not repeat that historical comparison. Future CI runs compare all 155 registration/scenario cases with the hard-coded engine outputs in `tests/references/afm-performance-engine-baseline.json`, captured from app v0.96.5 on 2026-12-13. Those goldens are frozen app-regression expectations, not independent AFM truth; changing one requires an explicit review of why the engine output is intended to change.
