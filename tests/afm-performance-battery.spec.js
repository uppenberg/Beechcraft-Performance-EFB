const { test, expect } = require('./support/coverage-test');
const {
  blockExternalRequests,
  openApp,
} = require('./support/app-helpers');
const engineBaseline = require('./references/afm-performance-engine-baseline.json');

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context }) => blockExternalRequests(context));

const workbookRegistrations = [
  { registration: 'SE-LTL', phaseFlaps: ['UP', 'APP'], minTakeoffMass: 9200, maxTakeoffMass: 12500, minLandingMass: 9000, maxLandingMass: 12500 },
  { registration: 'SE-KVL', phaseFlaps: ['UP', 'APP'], minTakeoffMass: 9200, maxTakeoffMass: 12500, minLandingMass: 9000, maxLandingMass: 12500 },
  { registration: 'SE-MJU', phaseFlaps: ['UP', 'APP'], minTakeoffMass: 9200, maxTakeoffMass: 12500, minLandingMass: 9000, maxLandingMass: 12500 },
  { registration: 'SE-MHU', phaseFlaps: ['UP', 'TAKE', 'APP'], minTakeoffMass: 10000, maxTakeoffMass: 16600, minLandingMass: 10000, maxLandingMass: 16600, b190: true },
];

const fieldScenarios = [
  ...[0, 500, 1000, 1500].map((fieldElevationFt) => ({ label: `elevation ${fieldElevationFt} ft`, fieldElevationFt })),
  ...[0, 500, 1000, 1500].flatMap((fieldElevationFt) => [
    ...[-30, 30].map((oatC) => ({ label: `elevation ${fieldElevationFt} ft / OAT ${oatC} C`, fieldElevationFt, oatC })),
    ...[980, 1040].map((qnhHpa) => ({ label: `elevation ${fieldElevationFt} ft / QNH ${qnhHpa} hPa`, fieldElevationFt, qnhHpa })),
  ]),
  ...[-30, 0, 30].map((oatC) => ({ label: `OAT ${oatC} C`, oatC })),
  ...['1', '2', '3', '4', '5', '6'].map((runwayConditionCode) => ({ label: `RCC ${runwayConditionCode}`, runwayConditionCode })),
  ...[-2, -1, 0, 1, 2].map((runwaySlopePercent) => ({ label: `slope ${runwaySlopePercent}%`, runwaySlopePercent })),
  ...[
    { label: 'zero wind', windDirectionDeg: 90, windSpeedKnots: 0 },
    { label: '20 kt headwind', windDirectionDeg: 90, windSpeedKnots: 20 },
    { label: '10 kt tailwind', windDirectionDeg: 270, windSpeedKnots: 10 },
  ],
  ...[980, 1013, 1040].map((qnhHpa) => ({ label: `QNH ${qnhHpa} hPa`, qnhHpa })),
  ...['OFF', 'ON'].map((antiIce) => ({ label: `anti-ice ${antiIce}`, antiIce })),
];

const workbookOutputUnits = {
  takeoff: { tor: 'm', tod: 'm', asd: 'm', v1: 'kt', vr: 'kt', v2: 'kt', climbGrad: '%' },
  landing: { vrefUp: 'kt', ldgDistUp: 'm', vrefDown: 'kt', ldgDistDown: 'm', missedClimb: '%' },
};
const c56xOutputUnits = {
  takeoff: {
    rawDryDistanceFt: 'ft', selectedDistanceFt: 'ft', factor: '×', v1: 'kt', vr: 'kt', v2: 'kt',
    secondSegmentClimbGradient: '%',
  },
  landing: {
    rawDistanceFt: 'ft', factoredDistanceFt: 'ft', factor: '×', vref: 'kt', vapp: 'kt',
    missedApproachClimbGradient: '%', landingClimbGradient: '%',
  },
};

function finitePositive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function assertMassIsolation(results, referenceLabel) {
  const reference = results.find((result) => result.label === referenceLabel);
  expect(reference, 'mass reference scenario').toBeDefined();
  const outputs = (result) => result.outputs || { takeoff: result.takeoff, landing: result.landing };
  for (const phase of ['takeoff', 'landing']) {
    const otherPhase = phase === 'takeoff' ? 'landing' : 'takeoff';
    for (const bound of ['minimum', 'maximum']) {
      const label = `${bound} ${phase} mass`;
      const scenario = results.find((result) => result.label === label);
      expect(scenario, label).toBeDefined();
      const massFields = 'takeoffMassLb' in reference.conditions
        ? { takeoff: 'takeoffMassLb', landing: 'landingMassLb' }
        : { takeoff: 'takeoffWeightLb', landing: 'landingWeightLb' };
      expect(scenario.conditions[massFields[otherPhase]], `${label}: other mass`).toBe(reference.conditions[massFields[otherPhase]]);
      expect(scenario.conditions[massFields[phase]], `${label}: varied mass`).not.toBe(reference.conditions[massFields[phase]]);
      expect(outputs(scenario)[otherPhase], `${label}: other phase`).toEqual(outputs(reference)[otherPhase]);
      expect(outputs(scenario)[phase], `${label}: mass-dependent outputs`).not.toEqual(outputs(reference)[phase]);
    }
  }
}

function assertMatchesEngineBaseline(registration, results, expectedResults) {
  expect(results, `${registration} scenario count`).toHaveLength(expectedResults.length);
  for (const [index, actual] of results.entries()) {
    const expected = expectedResults[index];
    expect(actual.label, `${registration} scenario ${index + 1}`).toBe(expected.label);
    expect(actual.inputs, `${registration} inputs: ${actual.label}`).toEqual(expected.inputs);
    const actualOutputs = actual.outputs || { takeoff: actual.takeoff, landing: actual.landing };
    const expectedOutputs = expected.outputs || { takeoff: expected.takeoff, landing: expected.landing };
    expect(Object.keys(actualOutputs)).toEqual(Object.keys(expectedOutputs));
    for (const phase of Object.keys(expectedOutputs)) {
      expect(Object.keys(actualOutputs[phase]), `${registration} ${actual.label} ${phase} outputs`)
        .toEqual(Object.keys(expectedOutputs[phase]));
      for (const [name, expectedValue] of Object.entries(expectedOutputs[phase])) {
        expect(actualOutputs[phase][name], `${registration} ${actual.label} ${phase}.${name}`)
          .toBeCloseTo(expectedValue, 6);
      }
    }
  }
}

function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(6) : String(value);
}

function scenarioComparisonRows(results, expectedResults, outputUnits) {
  return results.map((result, index) => {
    const expected = expectedResults[index];
    const actualOutputs = result.outputs || { takeoff: result.takeoff, landing: result.landing };
    const expectedOutputs = expected.outputs || { takeoff: expected.takeoff, landing: expected.landing };
    const rows = Object.entries(expectedOutputs).flatMap(([phase, values]) =>
      Object.entries(values).map(([name, expectedValue]) => {
        const actualValue = actualOutputs[phase]?.[name];
        return {
          phase,
          output: name,
          unit: outputUnits[phase]?.[name] || '',
          expected: expectedValue,
          actual: actualValue,
          delta: typeof actualValue === 'number' ? actualValue - expectedValue : null,
        };
      })
    );
    return {
      label: result.label,
      conditions: result.conditions || result.inputs,
      outputs: rows,
    };
  });
}

async function attachScenarioReport(testInfo, registration, results, expectedResults, outputUnits) {
  const scenarios = scenarioComparisonRows(results, expectedResults, outputUnits);
  const json = {
    registration,
    baselineAppVersion: engineBaseline.baselineAppVersion,
    baselineCapturedOn: engineBaseline.capturedOn,
    baselineExtendedOn: engineBaseline.extendedOn,
    note: 'Expected values are frozen engine regression outputs, not independently verified AFM values.',
    scenarios,
  };
  const details = scenarios.map((scenario) => {
    const conditions = Object.entries(scenario.conditions)
      .filter(([key]) => key !== 'label')
      .map(([key, value]) => `${key}: ${value}`)
      .join(' · ');
    const rows = scenario.outputs.map((output) => `
      <tr><td>${htmlEscape(output.phase)}</td><td>${htmlEscape(output.output)}</td>
      <td>${htmlEscape(output.unit)}</td><td>${htmlEscape(formatValue(output.expected))}</td>
      <td>${htmlEscape(formatValue(output.actual))}</td>
      <td>${htmlEscape(output.delta === null ? '—' : formatValue(output.delta))}</td></tr>`).join('');
    return `<details><summary>${htmlEscape(scenario.label)} <span>${htmlEscape(conditions)}</span></summary>
      <table><thead><tr><th>Phase</th><th>Output</th><th>Unit</th><th>Baseline</th><th>Actual</th><th>Δ</th></tr></thead>
      <tbody>${rows}</tbody></table></details>`;
  }).join('\n');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${htmlEscape(registration)} AFM scenario results</title>
  <style>body{font:14px system-ui,sans-serif;margin:24px;color:#17202a}h1{font-size:22px}p{color:#4a5560}details{border:1px solid #ccd2d8;border-radius:6px;margin:8px 0;padding:10px}summary{cursor:pointer;font-weight:600}summary span{font-weight:400;color:#536273;margin-left:10px}table{border-collapse:collapse;margin:12px 0 2px;width:100%}th,td{border:1px solid #d5dbe1;padding:6px 9px;text-align:left}th{background:#edf1f5}td:nth-last-child(-n+3){text-align:right;font-variant-numeric:tabular-nums}</style>
  <h1>${htmlEscape(registration)} — AFM scenario engine results</h1>
  <p>Baseline app v${htmlEscape(engineBaseline.baselineAppVersion)} · captured ${htmlEscape(engineBaseline.capturedOn)}, extended ${htmlEscape(engineBaseline.extendedOn)}. Expand a scenario to see its full conditions and baseline/actual takeoff and landing distances, speeds and gradients. Δ = actual − baseline. These are regression values, not independent AFM verification.</p>
  ${details}</html>`;
  await testInfo.attach('AFM scenario results (HTML)', { body: Buffer.from(html), contentType: 'text/html' });
  await testInfo.attach('AFM scenario results (JSON)', {
    body: Buffer.from(JSON.stringify(json, null, 2)),
    contentType: 'application/json',
  });
}

for (const aircraft of workbookRegistrations) {
  test(`${aircraft.registration}: AFM scenario matrix matches the hard-coded engine baseline`, {
    annotation: [
      { type: 'catalog-input', description: 'Workbook scenarios: elevations 0/500/1000/1500 ft with OAT -30/30 C and separately QNH 980/1040 hPa at each elevation; separate and paired min/max takeoff and landing mass; RCC 1-6; slope -2 to +2%; wind; anti-ice; supported flaps and B190 technique.' },
      { type: 'catalog-pass', description: 'Takeoff and landing engine outputs for every scenario match the fixed registration-specific baseline to 6 decimal places.' },
      { type: 'catalog-purpose', description: 'Freeze current workbook-engine behavior across the requested input values. This golden baseline is regression coverage, not an independent AFM transcription audit.' },
    ],
  }, async ({ page }, testInfo) => {
    await openApp(page, aircraft.registration);
    const expectedResults = engineBaseline.registrations[aircraft.registration];
    const flaps = await page.locator('#to-flaps option').evaluateAll((options) => options.map((option) => option.value));
    expect(flaps).toEqual(aircraft.phaseFlaps);

    const cases = [
      ...fieldScenarios,
      { label: `minimum mass TO ${aircraft.minTakeoffMass} / LDG ${aircraft.minLandingMass} lb`, takeoffMassLb: aircraft.minTakeoffMass, landingMassLb: aircraft.minLandingMass },
      { label: `maximum mass TO ${aircraft.maxTakeoffMass} / LDG ${aircraft.maxLandingMass} lb`, takeoffMassLb: aircraft.maxTakeoffMass, landingMassLb: aircraft.maxLandingMass },
      { label: 'minimum takeoff mass', takeoffMassLb: aircraft.minTakeoffMass },
      { label: 'maximum takeoff mass', takeoffMassLb: aircraft.maxTakeoffMass },
      { label: 'minimum landing mass', landingMassLb: aircraft.minLandingMass },
      { label: 'maximum landing mass', landingMassLb: aircraft.maxLandingMass },
      ...flaps.map((takeoffFlaps) => ({ label: `flaps ${takeoffFlaps}`, takeoffFlaps })),
      ...(aircraft.b190
        ? ['Static T/O power', 'Rolling take off'].map((takeoffTechnique) => ({ label: takeoffTechnique, takeoffTechnique }))
        : []),
    ];

    const results = await page.evaluate((scenarios) => {
      const { workbookEngine, state } = BeechcraftApp;
      const registration = document.getElementById('global-registration').value;
      const model = state.AIRCRAFT_MODELS[state.AIRCRAFT_TYPE_BY_REGISTRATION[registration]];
      const takeoffBaseMass = (model.massRanges.takeoff.min + model.massRanges.takeoff.max) / 2;
      const landingBaseMass = (model.massRanges.landing.min + model.massRanges.landing.max) / 2;
      const map = state.CELL_MAPPING;
      const airportLookupCells = state.AIRPORT_LOOKUP_CELLS_BY_PAGE;
      const airportValueForField = (field, fieldElevationFt, runwaySlopePercent) => {
        if (field.startsWith('RWY Elev')) return fieldElevationFt;
        if (field.startsWith('Slope')) return runwaySlopePercent;
        if (field.startsWith('RWYHDG')) return 90;
        if (field.startsWith('min climb gradient')) return 2.5;
        if (field.startsWith('Routing')) return 'AFM scenario test';
        return 6000;
      };
      const writePhaseAirportCells = (prefix, fieldElevationFt, runwaySlopePercent) => {
        const sheetType = prefix === 'to' ? 'takeoff' : 'landing';
        const hfInstance = state.AppState.hfInstance;
        const sheetId = hfInstance.getSheetId(map[sheetType].sheetName);
        hfInstance.batch(() => {
          Object.entries(airportLookupCells[prefix]).forEach(([field, cellRef]) => {
            const position = workbookEngine.parseCellRef(cellRef);
            if (!position) throw new Error(`Invalid ${prefix} airport cell reference: ${cellRef}`);
            hfInstance.setCellContents(
              { sheet: sheetId, col: position.col, row: position.row },
              [[airportValueForField(field, fieldElevationFt, runwaySlopePercent)]]
            );
          });
        });
      };
      const readPhaseAirportCells = (prefix) => {
        const sheetType = prefix === 'to' ? 'takeoff' : 'landing';
        return Object.fromEntries(Object.entries(airportLookupCells[prefix]).map(([field, cellRef]) => [
          field,
          workbookEngine.getOutputVal(map[sheetType].sheetName, cellRef, false),
        ]));
      };
      const readOutputs = () => ({
        takeoff: Object.fromEntries(['tor', 'tod', 'asd', 'v1', 'vr', 'v2', 'climbGrad']
          .map((key) => [key, workbookEngine.getTakeoffOutput(key, false)])),
        landing: Object.fromEntries(['vrefUp', 'ldgDistUp', 'vrefDown', 'ldgDistDown', 'missedClimb']
          .map((key) => [key, workbookEngine.getOutputVal(map.landing.sheetName, map.landing.outputs[key], false)])),
      });

      return scenarios.map((scenario) => {
        const fieldElevationFt = scenario.fieldElevationFt ?? 1000;
        const runwaySlopePercent = scenario.runwaySlopePercent ?? 0;
        const oatC = scenario.oatC ?? 0;
        const qnhHpa = scenario.qnhHpa ?? 1013;
        const runwayConditionCode = scenario.runwayConditionCode ?? '6';
        const windDirectionDeg = scenario.windDirectionDeg ?? 90;
        const windSpeedKnots = scenario.windSpeedKnots ?? 0;
        const antiIce = scenario.antiIce ?? 'OFF';
        const takeoffMassLb = scenario.takeoffMassLb ?? takeoffBaseMass;
        const landingMassLb = scenario.landingMassLb ?? landingBaseMass;
        const takeoffFlaps = scenario.takeoffFlaps ?? model.takeoffFlaps[0].value;
        const takeoffTechnique = scenario.takeoffTechnique ?? 'Rolling take off';
        // Airport-selection initialization replaces lookup formulas with fixed values,
        // so populate the phase-specific cells exactly as updateCustomAirportData does.
        writePhaseAirportCells('to', fieldElevationFt, runwaySlopePercent);
        writePhaseAirportCells('ldg', fieldElevationFt, runwaySlopePercent);
        workbookEngine.updateEngineCellValues('takeoff', {
          airportAndRwy: 'AFM TEST 09', rwcc: runwayConditionCode, contaminant: '', antiIce,
          mass: takeoffMassLb, flaps: takeoffFlaps, windDir: windDirectionDeg,
          windSpeed: windSpeedKnots, oat: oatC, qnh: qnhHpa, technique: takeoffTechnique,
        });
        workbookEngine.updateEngineCellValues('landing', {
          airportAndRwy: 'AFM TEST 09', rwcc: runwayConditionCode, mass: landingMassLb,
          windDir: windDirectionDeg, windSpeed: windSpeedKnots, oat: oatC, qnh: qnhHpa,
        });
        document.getElementById('to-flaps').value = takeoffFlaps;
        return {
          label: scenario.label,
          inputs: scenario,
          conditions: {
            airport: 'AFM TEST', runway: '09', fieldElevationFt, runwaySlopePercent,
            runwayHeadingDeg: 90, oatC, qnhHpa, runwayConditionCode,
            windDirectionDeg, windSpeedKnots, takeoffMassLb, landingMassLb,
            takeoffFlaps, landingFlaps: 'UP and DOWN outputs', antiIce,
            takeoffTechnique: state.AIRCRAFT_TYPE_BY_REGISTRATION[registration] === 'B190' ? takeoffTechnique : 'not applicable',
            effectiveTakeoffAirport: readPhaseAirportCells('to'),
            effectiveLandingAirport: readPhaseAirportCells('ldg'),
          },
          outputs: readOutputs(),
        };
      });
    }, cases);

    await attachScenarioReport(
      testInfo,
      aircraft.registration,
      results,
      expectedResults,
      workbookOutputUnits,
    );

    expect(results).toHaveLength(cases.length);
    assertMassIsolation(results, 'elevation 1000 ft');
    for (const result of results) {
      for (const phase of ['effectiveTakeoffAirport', 'effectiveLandingAirport']) {
        const effectiveFields = result.conditions[phase];
        const valueForField = (prefix) => Object.entries(effectiveFields)
          .find(([field]) => field.startsWith(prefix))?.[1];
        expect(valueForField('RWY Elev'), `${result.label}: ${phase} elevation`)
          .toBe(result.conditions.fieldElevationFt);
        expect(valueForField('Slope'), `${result.label}: ${phase} slope`)
          .toBe(result.conditions.runwaySlopePercent);
        expect(valueForField('RWYHDG'), `${result.label}: ${phase} heading`)
          .toBe(result.conditions.runwayHeadingDeg);
      }
    }
    assertMatchesEngineBaseline(
      aircraft.registration,
      results,
      expectedResults,
    );
    for (const result of results) {
      for (const [phase, outputs] of Object.entries(result.outputs)) {
        for (const [name, value] of Object.entries(outputs)) {
          expect(finitePositive(value), `${result.label}: ${phase}.${name}=${value}`).toBeTruthy();
        }
      }
    }
  });
}

test('SE-RIJ (C56X): AFM scenario matrix matches the hard-coded engine baseline', {
  annotation: [
    { type: 'catalog-input', description: 'C56X at 0/500/1000/1500 ft with OAT -30/30 C and separately QNH 980/1040 hPa at each elevation; separate and paired min/max takeoff and landing mass; RCC 1-6; slope -2 to +2%; wind; anti-ice OFF/ON; reversers AVAILABLE/INOP; Flaps 7/15.' },
    { type: 'catalog-pass', description: 'Every SE-RIJ scenario matches the fixed raw and factored engine-output baseline to 6 decimal places; factored distances also match the raw-distance/factor identity.' },
    { type: 'catalog-purpose', description: 'Freeze current C56X engine behavior, retain raw/factored separation, and detect future output changes. Golden outputs are regression evidence, not an independent AFM transcription.' },
  ],
}, async ({ page }, testInfo) => {
  await openApp(page, 'SE-RIJ');
  await page.waitForFunction(() => window.C56XPerformanceDataReady);
  await expect(page.locator('#global-registration')).toHaveValue('SE-RIJ');
  const result = await page.evaluate(() => {
    const fieldCases = [
      ...[0, 500, 1000, 1500].map((fieldElevationFt) => ({ label: `elevation ${fieldElevationFt}`, fieldElevationFt })),
      ...[0, 500, 1000, 1500].flatMap((fieldElevationFt) => [
        ...[-30, 30].map((oatC) => ({ label: `elevation ${fieldElevationFt} ft / OAT ${oatC} C`, fieldElevationFt, oatC })),
        ...[980, 1040].map((qnhHpa) => ({ label: `elevation ${fieldElevationFt} ft / QNH ${qnhHpa} hPa`, fieldElevationFt, qnhHpa })),
      ]),
      ...[-30, 0, 30].map((oatC) => ({ label: `OAT ${oatC}`, oatC })),
      ...[980, 1013, 1040].map((qnhHpa) => ({ label: `QNH ${qnhHpa}`, qnhHpa, fieldElevationFt: 1500 })),
      ...[-2, -1, 0, 1, 2].map((runwaySlopePercent) => ({ label: `slope ${runwaySlopePercent}`, runwaySlopePercent })),
      ...[
        { label: 'minimum takeoff / landing mass', takeoffWeightLb: 13500, landingWeightLb: 13000 },
        { label: 'MTOW takeoff / landing mass', takeoffWeightLb: 20000, landingWeightLb: 20000 },
        { label: 'minimum takeoff mass', takeoffWeightLb: 13500 },
        { label: 'maximum takeoff mass', takeoffWeightLb: 20000 },
        { label: 'minimum landing mass', landingWeightLb: 13000 },
        { label: 'maximum landing mass', landingWeightLb: 20000 },
      ],
      ...['1', '2', '3', '4', '5', '6'].map((runwayConditionCode) => ({ label: `RCC ${runwayConditionCode}`, runwayConditionCode })),
      ...[
        { label: 'zero wind', headwindKnots: 0 },
        { label: '20 kt headwind', headwindKnots: 20 },
        { label: '10 kt tailwind', headwindKnots: -10 },
      ],
      ...['OFF', 'ON'].map((antiIce) => ({ label: `anti-ice ${antiIce}`, antiIce })),
      ...['AVAILABLE', 'INOP'].map((reverserStatus) => ({ label: `reversers ${reverserStatus}`, reverserStatus })),
      ...[7, 15].map((flaps) => ({ label: `flaps ${flaps}`, flaps })),
    ];
    const outputs = fieldCases.map((scenario) => {
      const fieldElevationFt = scenario.fieldElevationFt ?? 0;
      const qnhHpa = scenario.qnhHpa ?? 1013.25;
      const oatC = scenario.oatC ?? 0;
      const runwaySlopePercent = scenario.runwaySlopePercent ?? 0;
      const takeoffWeightLb = scenario.takeoffWeightLb ?? 17500;
      const landingWeightLb = scenario.landingWeightLb ?? 17000;
      const runwayConditionCode = scenario.runwayConditionCode ?? '6';
      const antiIce = scenario.antiIce ?? 'OFF';
      const reverserStatus = scenario.reverserStatus ?? 'AVAILABLE';
      const flaps = scenario.flaps ?? 7;
      const headwindKnots = scenario.headwindKnots ?? 0;
      const takeoffInput = {
        qnhHpa, fieldElevationFt, oatC, weightLb: takeoffWeightLb, windDirectionDeg: 90,
        windSpeedKnots: Math.abs(headwindKnots), runwayHeadingDeg: headwindKnots < 0 ? 270 : 90,
        runwaySlopePercent, runwayConditionCode, reverserStatus, antiIce, flaps,
        deiceFluidApplied: false,
      };
      const takeoff = getC56xTakeoffFieldLengths(takeoffInput);
      if (!takeoff) return { label: scenario.label, unavailable: true };
      const conditions = {
        pressureAltitudeFt: takeoff.pressureAltitudeFt, weightLb: takeoffWeightLb, oatC, headwindKnots,
        runwaySlopePercent, runwayConditionCode, antiIce, reverserStatus, flaps,
      };
      const speeds = getC56xTakeoffSpeeds(conditions);
      const secondSegment = getC56xSecondSegmentClimbGradient({
        ...conditions, turningClimb: false,
      });
      const landing = getC56xLandingPerformance({
        ...conditions, qnhHpa, fieldElevationFt, weightLb: landingWeightLb,
      });
      return {
        label: scenario.label,
        inputs: scenario,
        conditions: {
          fieldElevationFt, oatC, qnhHpa, runwaySlopePercent, runwayConditionCode,
          takeoffWeightLb, landingWeightLb, headwindKnots, antiIce, reverserStatus,
          takeoffFlaps: flaps, deiceFluidApplied: false, turningClimb: false,
        },
        takeoff: {
          rawDryDistanceFt: takeoff.dryDistanceFt,
          selectedDistanceFt: takeoff.selectedDistanceFt,
          factor: takeoff.takeoffFactor,
          v1: speeds?.v1, vr: speeds?.vr, v2: speeds?.v2,
          secondSegmentClimbGradient: secondSegment,
        },
        landing: {
          rawDistanceFt: landing.distanceFt,
          factoredDistanceFt: landing.requiredDistanceFt,
          factor: landing.factor,
          vref: landing.vref, vapp: landing.vapp,
          missedApproachClimbGradient: landing.approachClimbGradient,
          landingClimbGradient: landing.landingClimbGradient,
        },
      };
    });
    return outputs;
  });

  await attachScenarioReport(
    testInfo,
    'SE-RIJ',
    result,
    engineBaseline.registrations['SE-RIJ'],
    c56xOutputUnits,
  );

  for (const scenario of result) {
    expect(scenario.unavailable, scenario.label).not.toBe(true);
    for (const [key, value] of Object.entries(scenario.takeoff)) {
      expect(finitePositive(value), `${scenario.label}: takeoff.${key}=${value}`).toBeTruthy();
    }
    for (const [key, value] of Object.entries(scenario.landing)) {
      expect(finitePositive(value), `${scenario.label}: landing.${key}=${value}`).toBeTruthy();
    }
    expect(scenario.takeoff.selectedDistanceFt).toBeCloseTo(
      scenario.takeoff.rawDryDistanceFt * scenario.takeoff.factor, 5,
    );
    expect(scenario.landing.factoredDistanceFt).toBeCloseTo(
      scenario.landing.rawDistanceFt * scenario.landing.factor, 5,
    );
  }
  assertMassIsolation(result, 'elevation 0');
  assertMatchesEngineBaseline('SE-RIJ', result, engineBaseline.registrations['SE-RIJ']);
});
