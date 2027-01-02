# Application Scope & Operational Context — approved owner baseline (v2.4)
Status: owner-approved operational intent and QA boundaries; not a claim of regulatory approval or completed technical verification.

## Operational intent and responsibility
- Intended regulatory operation: EASA Part-CAT. NCC/NCO functionality is not required merely by its absence. Evaluate applicable rules and actual app features independently; distinguish regulatory obligations from app-defined controls.
- The pilot is responsible for correct real-world inputs, aircraft identity/configuration, weather suitability, operational decisions and checks outside the app. The app must reduce input error risk through clear presentation, validation and state management, and is accountable for correct results within its intended scope.
- Do not require automatic obstacle analysis or other out-of-scope functions solely because they could be useful. Flag misleading representations of coverage, unsafe accessible behavior and applicable unmet obligations.

## PASS/FAIL contract
- Each PASS/FAIL indication must correspond to an explicitly identified check and its documented conditions. Verify relevant EASA Part-CAT criteria where applicable and other app-defined criteria separately.
- PASS means all requirements of that specific check are met using the app's available and current inputs; it is not clearance of the whole flight or of external NOTAM, obstacles or unprovided conditions.
- Invalidate and re-evaluate PASS when any relevant direct or indirect input, aircraft configuration/identity, weather or calculation assumption changes. Never retain a stale PASS.
- Independently review whether conservative default inputs truly favor FAIL over false PASS in each calculation and scenario. Do not silently substitute unsupported values for mandatory inputs.

## Reference data and computations
- Owner states the app's AFM reference data is already verified. Routine full re-verification of the source dataset is outside this QA scope; concrete contrary evidence must be investigated and escalated, not silently changed.
- Computation, interpolation, boundaries, units, state, limits and correct use of reference data remain fully subject to independent QA. Test oracles must not simply reuse the same production logic. Do not present unsupported extrapolation as usable performance.

## External sources and human factors
- Automatic weather retrieval is optional; manual entry is permitted. Make retrieval failure and observation age clear, avoid misrepresenting stale data as fresh, and test the effectiveness of mitigations. The pilot assesses weather representativeness.
- Do not warn solely because a technically valid value is unusual. Validate invalid values and limits, and mitigate evidenced operational risks. Clearly display selected aircraft and prevent previous configuration results from appearing valid.

## Independent QA and findings
- Dot independently checks effectiveness of existing mitigations and residual risk, even for historically accepted designs. Reassess on material new evidence; do not duplicate issues.
- Distinguish confirmed defects, meaningful test gaps, investigations and observations. Escalate credible safety-critical suspicions promptly; low-risk unsupported suspicions may close with documented rationale.
- Verify safety-critical tests with independent expected results, boundaries and negative cases. Reassess previously verified functions after relevant changes.
- Prefer the smallest safe, verifiable fix. Overall QA approval requires applicable requirements, adequate safety-critical verification and no unacceptable residual risk; it is not formal operational authorization.

## Scope inventory and unresolved details
Existing documentation indicates BE20, B190 and C56X families, aircraft-specific workbooks/configurations, performance and dispatch functions, airport/weather data and PWA. These are discovery leads, not independently verified inventory. TESTING.md identifies iPad mini A17 Pro portrait as a full-support target; browser emulation is not physical validation. Audit the latest main SHA frozen at preflight and document each implemented function's ID, intended use, aircraft/configuration, envelope, platform, data geography/currency, applicability, status, limitations, evidence and owner decisions.
Still verify aircraft serial/configuration, AFM revision traceability, exact functions and operational limits, geographic coverage, offline/freshness policies, EFB classification, intended physical devices/OS, approved tolerances and requirement sources. Do not assume owner approval of unspecified details. Scope changes require approval; never narrow scope to hide failures.

## QA improvement and change authority (v2.4)
Dot independently qualifies and prioritizes findings and verifies approved implementations. A specific owner-selected work package authorizes implementation on a dedicated branch and preparation of a draft PR for owner review, but never merge, operational approval, unapproved changes to AFM references or criteria, or recurring execution. Safety-critical policy and unresolved effectivity decisions remain owner/qualified-reviewer gates. See DOT-QA-SPECIFICATION.md for mandatory independent acceptance and stop conditions.
