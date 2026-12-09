# Agent protocol: C56X AFM source audit

Use this protocol when several reviewers are verifying C56X performance data against the supplied AFM. The goal is a complete, auditable disposition of every in-scope runtime data cell—not an OCR pass, plausibility report, or test run.

## Audit rules

- Treat `referencefiles/Citation 560 Excel.pdf` as read-only source material. First record its document identity, revision/configuration statement, relevant temporary changes, printed page, figure/table, and chart notes. Do not claim that this manual copy applies to a particular aircraft until serial-number/configuration applicability and revision currency are established.
- Use OCR, parsers, audit scripts, and runtime output only to find and enumerate candidate values. A cell becomes source-verified only after a reviewer reads it directly from the rendered AFM and compares it with the runtime value.
- Keep source agreement, calculation behavior, and application usability as separate evidence. A calculation regression against stored data does not validate the data's transcription.
- Do not alter AFM values, source PDFs, or production performance data while auditing. Record discrepancies and stop for qualified disposition where the source is unclear.
- Every claim must carry an exact locator: PDF page index **and** printed page, figure/sheet/panel, conditions, units, and the data-file coordinate. “Looks right” and unlocated screenshots are not evidence.

## Coordinator: prepare and partition

1. Read this protocol, `README.md`, and `.agents/skills/c56x-reference-review/SKILL.md`. Identify the runtime loader at `data/c56x/index.js`, the calculation consumers, and the applicable source map. Record the branch commit and source-file revision before assigning work.
2. Inventory runtime-loaded datasets and their dimensions from the source code. For each dataset record the constant/file, configuration, figure(s), altitude blocks, weight panels, temperature rows, wind/gradient dimensions, scalar-cell total, and whether headings/speeds/corrections are also performance data. Reconcile counts with a script or structural parser; never use OCR output as the denominator.
3. Make 10–20 non-overlapping assignments. Assign a whole chart or a contiguous, source-locatable shard (for example, specific printed pages, altitude blocks, or weight panels). Avoid splitting a row across agents. Give every assignment a unique ID and exact inclusive coordinates. Keep non-runtime audit artifacts in a separate inventory so they cannot silently count as production data.
4. Give each agent the same report template below and direct file access to `referencefiles/Citation 560 Excel.pdf`. Require a headless-render preflight before assignment work: render one assigned page to a high-resolution PNG with the repository utility `render-pdf-page.mjs`, then inspect that PNG with an image-viewing capability. This runs locally through Node/PDF.js and does not use or control the user's desktop, browser, or screen. If the temporary renderer dependencies are missing, install them only under ignored `.tmp/afm-render/` (do not change project dependencies): `npm.cmd install --prefix .tmp/afm-render --no-save --no-audit --no-fund pdfjs-dist@6.5.438 @napi-rs/canvas@1.2.1`. Verify the page number and chart text are legible at the rendered resolution. If the PDF is unavailable, rendering fails, or a cell is unreadable, mark the task `BLOCKED_SOURCE_ACCESS`; never convert OCR or another agent's values into a pass.
5. Maintain one coordinator-owned ledger. Agents submit separate result files/messages; only the coordinator merges them, preventing concurrent edits and preserving attribution.

**Partition completion criterion:** every in-scope runtime cell belongs to exactly one assignment; no coordinate is omitted or duplicated, and each agent can open its assigned source pages.

## Reviewer: execute one assignment

1. Confirm the assignment ID, runtime file/constant, exact coordinate range, source identity, and source-page access. Report a mismatch in scope before comparing data.
2. Render your own assigned source page(s) locally. The Node/PDF.js renderer writes a page-level PNG without opening a desktop window. From the repository root run:

   ```powershell
   node tools/afm-audit/render-pdf-page.mjs `
     'referencefiles/Citation 560 Excel.pdf' `
     511 `
     '.tmp/afm-review/A03-page-511.png' `
     300
   ```

   Replace `511` with the assigned 1-based PDF page and `A03` with your assignment ID. The last argument is DPI; use 300 for whole sheets and rerender/crop at higher resolution if digits are not clear. Inspect the saved PNG with your image-viewing tool; keep generated images under `.tmp/` or another ignored work directory. The renderer starts a temporary local server for PDF.js assets, writes the image, and closes the server. Do not use the user's desktop or shared GUI.
3. Independently enumerate the assigned runtime cells and calculate the denominator. Record the enumeration method and dimensions. Include non-table numeric inputs (for example V-speeds, correction factors, limits) if the assignment includes them; state explicitly when they are out of scope.
4. Visually inspect every corresponding AFM chart cell. Match configuration, units, altitude, weight, temperature, wind, runway gradient, anti-ice/reverser state, and chart notes. Do not extrapolate between cells. Record source and runtime values for each checked coordinate or an exact, mechanically reviewable diff with a complete key for every cell.
5. Mark each cell exactly one of: `MATCH`, `MISMATCH`, `UNREADABLE`, `AMBIGUOUS`, or `NOT_IN_SCOPE`. A value is `MATCH` only after direct visual comparison. For a mismatch, preserve both values and exact source locator; do not fix production data.
6. Run relevant audit tools only as screening/cross-checks. Explain what they can detect and what they cannot. Check the AFM's notes and applicability separately from numeric table transcription.
7. Submit the filled template. Do not report `COMPLETE` unless every assigned cell has a direct visual disposition and the independently enumerated count reconciles exactly.

**Assignment completion criterion:** `MATCH + MISMATCH + UNREADABLE + AMBIGUOUS = enumerated total`; each count has coordinate-level evidence, and no cell is silently omitted. `COMPLETE` requires zero unresolved cells and no unreviewed mismatches; otherwise use `PARTIAL` or `BLOCKED_SOURCE_ACCESS`.

## Required reviewer result template

```text
Assignment ID / reviewer:
Branch commit:
Runtime file, constant, and loader path:
Assigned coordinate range (inclusive):
AFM document identity/revision/configuration:
PDF page(s) / printed page(s) / figure / sheet / panel:
Chart configuration, units, notes, and conditions:
Enumeration method and dimensions:
Enumerated total:
MATCH / MISMATCH / UNREADABLE / AMBIGUOUS / NOT_IN_SCOPE counts:
Direct visual comparison method (viewer, zoom/readability):
Cell evidence: coordinate | AFM value | runtime value | disposition | exact source locator
Audit scripts/OCR used and their limited role:
Discrepancies or ambiguity requiring qualified review:
Applicability/revision caveat:
Status: COMPLETE | PARTIAL | BLOCKED_SOURCE_ACCESS
```

For large tables, attach one machine-readable row per coordinate (CSV/JSON) plus a short Markdown summary. The sidecar must stay with the audit evidence and include its schema/units; do not paste entire AFM tables into general documentation or issues. Screenshots may support a result but do not replace the coordinates and written comparison.

## Coordinator: reconcile, calculate coverage, close

1. Reconcile every agent's coordinate range against the independent inventory. Reject duplicate ownership, gaps, count-only reports, OCR-only checks, and any `MATCH` lacking direct source evidence. Resolve disagreements by re-opening the original AFM page; retain both reviewer accounts.
2. Report verified coverage as `directly visually matched cells / total runtime cells`, separately by dataset and overall. Also report mismatches, unreadable/ambiguous cells, blocked assignments, non-runtime artifacts, and out-of-scope numeric inputs. Do not average percentages in a way that hides an uncovered dataset.
3. Keep calculation validation separate: list test, calculation path, expected-value source, independent/manual calculation method, boundaries/interpolation checked, and result. Tests generated from the same runtime table are regression evidence only.
4. For each mismatch, capture the full coordinate and source/runtime values, reproduce the read independently, and request qualified disposition. Change source data only after explicit human approval and then rerun the source comparison and calculation regressions against the approved correction.
5. Record source applicability as a separate gate: manual revision, configuration, aircraft serial-number effectivity, and temporary-change incorporation/supersession. If unknown, state that the data may match the supplied copy but aircraft applicability is unresolved.
6. Close the audit only when all runtime-loaded C56X performance cells and numeric factors/limits have source-backed dispositions; dataset and global counts reconcile; no mismatch is unresolved; independent calculation/boundary evidence is recorded; and source applicability is resolved for the target configuration. Otherwise keep status `IN_PROGRESS` and list the exact remaining coordinates/tasks.

## How to handle access or capacity failures

- Use a local headless PDF-to-image render for source inspection; do not rely on a shared interactive browser or the user's desktop. Verify the rendered image shows the requested PDF page and can be enlarged/read. If Node/image viewing is unavailable, rendering fails, or the chart remains unreadable, return `BLOCKED_SOURCE_ACCESS` with exact pages and attempted method; preserve the assignment for reassignment or provision the missing local capability. OCR/text extraction is not a fallback for visual verification.
- If a task is too large, split it at chart/sheet/altitude/weight boundaries, re-inventory the new non-overlapping shards, and keep the original assignment open until all shards reconcile.
- If the agent limit prevents 10–20 concurrent reviewers, run the same 10–20 assignments in batches; retain distinct reviewer identities and do not claim independent parallel review where one agent completed multiple assignments.
- If the PDF itself is absent or applicability cannot be determined, continue only with work that can be evidenced and label the overall audit incomplete. Ask the maintainer/qualified reviewer for the missing source or applicability evidence; do not infer it.

## Reusable agent task prompt

```text
Perform only AFM audit assignment <ID> using tools/afm-audit/AGENT-PROTOCOL.md.
Your exact, non-overlapping scope is: <runtime file/constant and inclusive coordinates>.
Use the supplied C56X AFM PDF as read-only source. Verify every assigned cell by direct visual comparison and return the required reviewer result template, including exact counts and source locators. OCR, tests, plausibility, and another reviewer's result are not direct source evidence. Do not change runtime data. If the source cannot be opened/read, stop numeric verification and return BLOCKED_SOURCE_ACCESS with exact pages and attempted access method.
```
