const { test } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const c56xDirectory = path.join(root, 'data/c56x');

function loadC56xScripts() {
  const index = fs.readFileSync(path.join(c56xDirectory, 'index.js'), 'utf8');
  const dataFilesBlock = index.match(/const dataFiles = \[([\s\S]*?)\];/);
  assert.ok(dataFilesBlock, 'The C56X loader must declare its runtime data files.');
  const files = [...dataFilesBlock[1].matchAll(/'([^']+\.js)'/g)].map((match) => match[1]);
  const context = vm.createContext({ window: {} });
  for (const file of files) {
    if (file === 'index.js') continue;
    vm.runInContext(fs.readFileSync(path.join(c56xDirectory, file), 'utf8'), context, { filename: file });
  }
  context.loadedDataFiles = files.filter((file) => file !== 'index.js');
  return context;
}

function loadC56xGradientCalculationScripts() {
  const context = vm.createContext({ window: {} });
  for (const file of ['takeoff-gradient-dry.js', 'takeoff-gradient-wet.js', 'calculations.js']) {
    vm.runInContext(fs.readFileSync(path.join(c56xDirectory, file), 'utf8'), context, { filename: file });
  }
  return context;
}

function interpolateLinear(a, b, fraction) {
  return a + (b - a) * fraction;
}

test('every runtime-loaded C56X performance table node and wind midpoint is calculated from its stored data', {
  annotation: [
    { type: 'catalog-input', description: 'Every runtime-loaded C56X takeoff and landing AFM table; all weight, temperature, altitude, gradient and wind nodes, plus adjacent-wind midpoints.' },
    { type: 'catalog-pass', description: 'Production calculations reproduce every stored takeoff/landing node and agree with independent linear interpolation at each adjacent-wind midpoint.' },
    { type: 'catalog-purpose', description: 'Protect C56X takeoff and landing calculations from regressions across the complete runtime-loaded dataset; calculation regression does not certify OCR candidate cells against the PDF.' },
  ],
}, async () => {
  const context = loadC56xScripts();
  const interpolateTable = vm.runInContext('interpolateC56xTakeoffTableDistance', context);
  const calculateLanding = vm.runInContext('getC56xLandingDistance', context);
  const dataFiles = context.loadedDataFiles;
  const constants = dataFiles.flatMap((file) => {
    const source = fs.readFileSync(path.join(c56xDirectory, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return [...source.matchAll(/^const\s+(\w+)\s*=\s*\[/gm)].map((match) => match[1]);
  });
  const tables = constants.map((name) => ({ name, value: vm.runInContext(name, context) }))
    .filter(({ value }) => Array.isArray(value) && value.length > 0 &&
      value.every((weight) => Number.isFinite(weight.weight) && Array.isArray(weight.data)));

  assert.ok(tables.length > 0, 'No C56X takeoff tables were discovered.');
  let nodeCount = 0;
  let midpointCount = 0;
  let landingNodeCount = 0;
  let landingMidpointCount = 0;
  const winds = [
    { knots: -10, key: 'tailwind10' }, { knots: 0, key: 'zeroWind' },
    { knots: 10, key: 'headwind10' }, { knots: 20, key: 'headwind20' },
    { knots: 30, key: 'headwind30' },
  ];
  const cellValue = (row, key) => (row[key] ?? row[`${key}_shaded`])?.dist;

  for (const { name, value: weights } of tables) {
    for (const weightRow of weights) {
      for (const temperatureRow of weightRow.data) {
        assert.ok(Number.isFinite(temperatureRow.temp), `${name}/${weightRow.weight}: invalid temperature.`);
        for (const wind of winds) {
          const expected = cellValue(temperatureRow, wind.key);
          if (expected === undefined) continue;
          assert.ok(Number.isFinite(expected) && expected > 0, `${name}/${weightRow.weight}/${temperatureRow.temp}/${wind.key}: invalid distance.`);
          const tracker = { shaded: false };
          const actual = interpolateTable(weights, weightRow.weight, temperatureRow.temp, wind.knots, tracker);
          assert.equal(actual, expected, `${name}/${weightRow.weight}/${temperatureRow.temp}/${wind.key}`);
          nodeCount += 1;
        }

        for (let index = 0; index < winds.length - 1; index += 1) {
          const lower = cellValue(temperatureRow, winds[index].key);
          const upper = cellValue(temperatureRow, winds[index + 1].key);
          if (lower === undefined || upper === undefined) continue;
          const targetWind = (winds[index].knots + winds[index + 1].knots) / 2;
          const expected = interpolateLinear(lower, upper, 0.5);
          const actual = interpolateTable(weights, weightRow.weight, temperatureRow.temp, targetWind, { shaded: false });
          assert.equal(actual, expected, `${name}/${weightRow.weight}/${temperatureRow.temp}/${targetWind} kt midpoint`);
          midpointCount += 1;
        }
      }
    }
  }

  const landingCharts = constants.map((name) => ({ name, value: vm.runInContext(name, context) }))
    .filter(({ name, value }) => name.startsWith('landingDistanceFlaps35_') &&
      Array.isArray(value) && value.length > 0 && value.every((altitude) =>
        Number.isFinite(altitude.altitudeFt) && Array.isArray(altitude.weights)));
  const chartSlope = (name) => name.endsWith('zeroGradient') ? 0
    : name.endsWith('down1Percent') ? -1
      : name.endsWith('down2Percent') ? -2 : null;
  const landingWindKey = ['tailwind10', 'zeroWind', 'headwind10', 'headwind20', 'headwind30'];
  const chartsBySlope = new Map(landingCharts.map(({ name, value }) => [chartSlope(name), value]));
  let landingSlopeMidpointCount = 0;

  for (const { name, value: altitudes } of landingCharts) {
    const runwaySlopePercent = chartSlope(name);
    assert.notEqual(runwaySlopePercent, null, `${name}: unknown landing chart gradient.`);
    for (const altitude of altitudes) {
      for (const weightRow of altitude.weights) {
        for (const temperatureRow of weightRow.data) {
          for (let index = 0; index < winds.length; index += 1) {
            const wind = winds[index];
            const expected = temperatureRow[landingWindKey[index]];
            assert.ok(Number.isFinite(expected) && expected > 0, `${name}/${altitude.altitudeFt}/${weightRow.weight}/${temperatureRow.temp}/${wind.key}: invalid distance.`);
            const actual = calculateLanding({ pressureAltitudeFt: altitude.altitudeFt,
              weightLb: weightRow.weight, oatC: temperatureRow.temp, headwindKnots: wind.knots,
              runwaySlopePercent });
            assert.equal(actual, expected, `${name}/${altitude.altitudeFt}/${weightRow.weight}/${temperatureRow.temp}/${wind.knots} kt`);
            landingNodeCount += 1;

            if (runwaySlopePercent === 0) {
              const matchingDistance = (slope) => {
                const slopeChart = chartsBySlope.get(slope);
                const slopeAltitude = slopeChart.find((entry) => entry.altitudeFt === altitude.altitudeFt);
                const slopeWeight = slopeAltitude?.weights.find((entry) => entry.weight === weightRow.weight);
                const temperatureRows = slopeWeight?.data;
                if (!temperatureRows?.length) return null;
                const exactRow = temperatureRows.find((entry) => entry.temp === temperatureRow.temp);
                if (exactRow) return exactRow[landingWindKey[index]];
                const sortedRows = temperatureRows.slice().sort((a, b) => a.temp - b.temp);
                const upperIndex = sortedRows.findIndex((entry) => entry.temp > temperatureRow.temp);
                if (upperIndex <= 0) return null;
                const lowerRow = sortedRows[upperIndex - 1];
                const upperRow = sortedRows[upperIndex];
                const lowerValue = lowerRow[landingWindKey[index]];
                const upperValue = upperRow[landingWindKey[index]];
                if (!Number.isFinite(lowerValue) || !Number.isFinite(upperValue)) return null;
                const fraction = (temperatureRow.temp - lowerRow.temp) / (upperRow.temp - lowerRow.temp);
                return interpolateLinear(lowerValue, upperValue, fraction);
              };
              const downOne = matchingDistance(-1);
              const downTwo = matchingDistance(-2);
              assert.ok(Number.isFinite(downOne) && Number.isFinite(downTwo),
                `${altitude.altitudeFt}/${weightRow.weight}/${temperatureRow.temp}: matching gradient chart nodes are required.`);
              const slopeMidpoints = [
                [-0.5, interpolateLinear(expected, downOne, 0.5)],
                [-1.5, interpolateLinear(downOne, downTwo, 0.5)],
              ];
              for (const [slope, expectedMidpoint] of slopeMidpoints) {
                const sloped = calculateLanding({ pressureAltitudeFt: altitude.altitudeFt,
                  weightLb: weightRow.weight, oatC: temperatureRow.temp, headwindKnots: wind.knots,
                  runwaySlopePercent: slope });
                assert.equal(sloped, expectedMidpoint,
                  `${altitude.altitudeFt}/${weightRow.weight}/${temperatureRow.temp}/${wind.knots} kt/${slope}% slope midpoint`);
                landingSlopeMidpointCount += 1;
              }
            }
          }

          for (let index = 0; index < winds.length - 1; index += 1) {
            const lower = temperatureRow[landingWindKey[index]];
            const upper = temperatureRow[landingWindKey[index + 1]];
            const targetWind = (winds[index].knots + winds[index + 1].knots) / 2;
            const actual = calculateLanding({ pressureAltitudeFt: altitude.altitudeFt,
              weightLb: weightRow.weight, oatC: temperatureRow.temp, headwindKnots: targetWind,
              runwaySlopePercent });
            assert.equal(actual, interpolateLinear(lower, upper, 0.5),
              `${name}/${altitude.altitudeFt}/${weightRow.weight}/${temperatureRow.temp}/${targetWind} kt midpoint`);
            landingMidpointCount += 1;
          }
        }
      }
    }
  }

  assert.ok(nodeCount > 1000, `Expected broad AFM node coverage; only checked ${nodeCount}.`);
  assert.ok(midpointCount > 800, `Expected broad interpolation coverage; only checked ${midpointCount}.`);
  assert.ok(landingNodeCount > 10000, `Expected broad AFM landing-node coverage; only checked ${landingNodeCount}.`);
  assert.ok(landingMidpointCount > 8000, `Expected broad landing interpolation coverage; only checked ${landingMidpointCount}.`);
  assert.ok(landingSlopeMidpointCount > 1000, `Expected broad runway-slope interpolation coverage; only checked ${landingSlopeMidpointCount}.`);
});

test('the manually verified C56X Figure 4-44 source fixture is complete and matches the loaded table', {
  annotation: [
    { type: 'catalog-input', description: 'Figure 4-44, 0 ft / 20,000 lb, all listed temperature and wind nodes.' },
    { type: 'catalog-pass', description: 'All 96 manually verified source cells (16 temperatures plus 80 distances) are accounted for; all 80 calculated distance cells match.' },
    { type: 'catalog-purpose', description: 'Retain direct AFM evidence alongside the whole-dataset C56X calculation regression.' },
  ],
}, async () => {
  const verified = require(path.join(root, 'tools/afm-audit/review/landing-distance-level-0ft-20000.verified.json'));
  assert.equal(verified.status, 'MANUALLY_VERIFIED');
  assert.equal(verified.sourcePdf, 'LD f35_zero.pdf');
  assert.equal(verified.figure, '4-44');
  assert.equal(verified.altitudeFt, 0);
  assert.equal(verified.weightLb, 20000);
  const verifiedCellCount = verified.rows.length * (verified.windKnots.length + 1);
  assert.equal(verified.verifiedCellCount, verifiedCellCount);

  const context = loadC56xScripts();
  const calculateDistance = vm.runInContext('getC56xLandingDistance', context);
  const actual = verified.rows.flatMap((row) => verified.windKnots.map((wind) => calculateDistance({
    pressureAltitudeFt: verified.altitudeFt,
    weightLb: verified.weightLb,
    oatC: row.temp,
    headwindKnots: wind,
    runwaySlopePercent: verified.runwayGradientPercent,
  })));
  const expected = verified.rows.flatMap((row) => row.distancesFt);
  assert.equal(expected.length, 80);
  assert.deepEqual(actual, expected);
});

test('four visually verified Figure 4-45 source cells match corrected runtime values and calculations', {
  annotation: [
    { type: 'catalog-input', description: 'Figure 4-45, printed pages 4-528, 4-529 and 4-531; four 2,000/3,000-ft Flaps 35° cells identified in independent source review.' },
    { type: 'catalog-pass', description: 'All four literal AFM distances match the loaded runtime table and the production landing-distance calculation.' },
    { type: 'catalog-purpose', description: 'Prevent regression of four source-confirmed Figure 4-45 values corrected after independent visual AFM review.' },
  ],
}, async () => {
  const context = loadC56xScripts();
  const chart = vm.runInContext('landingDistanceFlaps35_down1Percent', context);
  const calculateDistance = vm.runInContext('getC56xLandingDistance', context);
  const verifiedCells = [
    { pdfPage: 552, printedPage: '4-528', altitudeFt: 2000, weightLb: 17500, tempC: -25, windKnots: 10, windKey: 'headwind10', distanceFt: 3060 },
    { pdfPage: 552, printedPage: '4-528', altitudeFt: 2000, weightLb: 17500, tempC: -15, windKnots: 10, windKey: 'headwind10', distanceFt: 3160 },
    { pdfPage: 553, printedPage: '4-529', altitudeFt: 2000, weightLb: 15000, tempC: -15, windKnots: 0, windKey: 'zeroWind', distanceFt: 2980 },
    { pdfPage: 555, printedPage: '4-531', altitudeFt: 3000, weightLb: 16000, tempC: -30, windKnots: 30, windKey: 'headwind30', distanceFt: 2560 },
  ];

  for (const cell of verifiedCells) {
    const altitude = chart.find((entry) => entry.altitudeFt === cell.altitudeFt);
    const weight = altitude?.weights.find((entry) => entry.weight === cell.weightLb);
    const row = weight?.data.find((entry) => entry.temp === cell.tempC);
    assert.ok(row, `Figure 4-45 p.${cell.pdfPage} / ${cell.printedPage}, ${cell.altitudeFt} ft / ${cell.weightLb} lb / ${cell.tempC}°C: source row exists.`);
    assert.equal(row[cell.windKey], cell.distanceFt,
      `Figure 4-45 p.${cell.pdfPage} / ${cell.printedPage}, ${cell.altitudeFt} ft / ${cell.weightLb} lb / ${cell.tempC}°C / ${cell.windKnots} kt: stored AFM value.`);
    assert.equal(calculateDistance({ pressureAltitudeFt: cell.altitudeFt, weightLb: cell.weightLb,
      oatC: cell.tempC, headwindKnots: cell.windKnots, runwaySlopePercent: -1 }), cell.distanceFt,
    `Figure 4-45 p.${cell.pdfPage} / ${cell.printedPage}, ${cell.altitudeFt} ft / ${cell.weightLb} lb / ${cell.tempC}°C / ${cell.windKnots} kt: calculated AFM value.`);
  }
});

// Small, literal AFM-backed node samples. Each pair is the 4,000/4,200-ft and
// 10,000/10,500-ft row pair from its cited gradient chart (all cells were visually
// reconciled in the local cellwise ledgers); expectations are independent of runtime arrays.
const verifiedRunwayGradientSamples = [
  { figure: '4-42', pdfPage: 46, printedPage: '4-42', wet: false, flaps: 7, antiIce: 'OFF', runtimeConstant: 'takeoffFieldLengthGradient_Dry_Flaps7', v1Constant: 'v1Adjustments', v1Expected: [0, 0, 0, 0, 1, 1, -3, -5], rows: [
    { distanceFt: 4000, up05: 4300, up10: 4550, up15: 4900, up20: 5300, downShaded1: 4000, downShaded2: 3900, down1: 4150, down2: 4200 },
    { distanceFt: 4200, up05: 4550, up10: 4850, up15: 5200, up20: 5650, downShaded1: 4200, downShaded2: 4100, down1: 4400, down2: 4450 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11350, up10: 13150, up15: 16000, up20: null, downShaded1: 9450, downShaded2: 8900, down1: 9050, down2: 8350 },
    { distanceFt: 10500, up05: 12000, up10: 14000, up15: null, up20: null, downShaded1: 9900, downShaded2: 9250, down1: 9450, down2: 8650 },
  ] },
  { figure: '4-142', pdfPage: 154, printedPage: '4-142', wet: false, flaps: 15, antiIce: 'OFF', runtimeConstant: 'takeoffFieldLengthGradient_Dry_Flaps15_AntiIceOff', v1Constant: 'v1Adjustments_Dry_Flaps15_AntiIceOff', v1Expected: [0, 0, 0, 2, 1, 1, -3, -5], rows: [
    { distanceFt: 4000, up05: 4350, up10: 4650, up15: 5100, up20: 5650, downShaded1: 3950, downShaded2: 3800, down1: 4200, down2: 4250 },
    { distanceFt: 4200, up05: 4550, up10: 4950, up15: 5450, up20: 6100, downShaded1: 4150, downShaded2: 4000, down1: 4400, down2: 4450 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11150, up10: 12650, up15: 15000, up20: null, downShaded1: 9300, downShaded2: 8650, down1: 8950, down2: 8650 },
    { distanceFt: 10500, up05: 11700, up10: 13250, up15: null, up20: null, downShaded1: 9700, downShaded2: 9000, down1: 9300, down2: 8800 },
  ] },
  { figure: '4-174', pdfPage: 188, printedPage: '4-174', wet: false, flaps: 15, antiIce: 'ON', runtimeConstant: 'takeoffFieldLengthGradient_Dry_Flaps15_AntiIceOn', v1Constant: 'v1Adjustments_Dry_Flaps15_AntiIceOn', v1Expected: [0, 1, 2, 4, 1, 1, -3, -5], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4500, up15: 4750, up20: 5100, downShaded1: 3950, downShaded2: 3800, down1: 4200, down2: 4250 },
    { distanceFt: 4200, up05: 4500, up10: 4750, up15: 5050, up20: 5400, downShaded1: 4100, downShaded2: 4000, down1: 4400, down2: 4450 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11000, up10: 12400, up15: 14500, up20: null, downShaded1: 9300, downShaded2: 8600, down1: 8850, down2: 8650 },
    { distanceFt: 10500, up05: 11700, up10: 13250, up15: 15800, up20: null, downShaded1: 9700, downShaded2: 8950, down1: 9250, down2: 8750 },
  ] },
  { figure: '4-74', pdfPage: 80, printedPage: '4-74', wet: false, flaps: 7, antiIce: 'ON', runtimeConstant: 'takeoffFieldLengthGradient_Dry_Flaps7_AntiIceOn', v1Constant: 'v1Adjustments_AntiIceOn', v1Expected: [0, 0, 2, 2, 1, 1, -3, -5], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4450, up15: 4700, up20: 4950, downShaded1: 4000, downShaded2: 3900, down1: 4200, down2: 4200 },
    { distanceFt: 4200, up05: 4450, up10: 4700, up15: 4950, up20: 5250, downShaded1: 4200, downShaded2: 4100, down1: 4350, down2: 4400 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11150, up10: 12650, up15: 14850, up20: null, downShaded1: 9450, downShaded2: 8850, down1: 9000, down2: 8250 },
    { distanceFt: 10500, up05: 11700, up10: 13250, up15: 15650, up20: null, downShaded1: 9850, downShaded2: 9250, down1: 9400, down2: 8600 },
  ] },
  { figure: '4-192', pdfPage: 208, printedPage: '4-192', wet: true, flaps: 15, antiIce: 'OFF', runtimeConstant: 'takeoffFieldLengthGradient_Wet_Flaps15_AntiIceOff', v1Constant: 'v1Adjustments_Wet_Flaps15_AntiIceOff', v1Expected: [2, 4, 5, 6, 1, 1, -4, -8], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4450, up15: 4500, up20: 4800, downShaded1: 3950, downShaded2: 3900, down1: 4350, down2: 4550 },
    { distanceFt: 4200, up05: 4450, up10: 4650, up15: 4800, up20: 5150, downShaded1: 4150, downShaded2: 4100, down1: 4550, down2: 4750 },
  ], upperRows: [
    { distanceFt: 10000, up05: 10550, up10: 11250, up15: 12950, up20: null, downShaded1: 9400, downShaded2: 8850, down1: 10450, down2: 10700 },
    { distanceFt: 10500, up05: 11100, up10: 11800, up15: 13500, up20: null, downShaded1: 9900, downShaded2: 9250, down1: 11000, down2: 11250 },
  ] },
  { figure: '4-224', pdfPage: 242, printedPage: '4-224', wet: true, flaps: 15, antiIce: 'ON', runtimeConstant: 'takeoffFieldLengthGradient_Wet_Flaps15_AntiIceOn', v1Constant: 'v1Adjustments_Wet_Flaps15_AntiIceOn', v1Expected: [2, 3, 5, 6, 1, 1, -4, -8], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4300, up15: 4500, up20: 4600, downShaded1: 3950, downShaded2: 3900, down1: 4350, down2: 4500 },
    { distanceFt: 4200, up05: 4450, up10: 4550, up15: 4750, up20: 4850, downShaded1: 4100, downShaded2: 4100, down1: 4550, down2: 4750 },
  ], upperRows: [
    { distanceFt: 10000, up05: 10550, up10: 11550, up15: 13700, up20: null, downShaded1: 9400, downShaded2: 8850, down1: 10450, down2: 10700 },
    { distanceFt: 10500, up05: 11150, up10: 12000, up15: 15700, up20: null, downShaded1: 9950, downShaded2: 9300, down1: 11050, down2: 11300 },
  ] },
  { figure: '4-242', pdfPage: 262, printedPage: '4-242', wet: true, flaps: 15, antiIce: 'OFF', applySupported: false, runtimeConstant: 'takeoffFieldLengthGradient_Wet_WithReversers_Flaps15_AntiIceOff', v1Constant: 'v1Adjustments_Wet_WithReversers_Flaps15_AntiIceOff', v1Expected: [2, 3, 4, 4, 1, 1, -4, -7], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4350, up15: 4600, up20: 5050, downShaded1: 4000, downShaded2: 3900, down1: 4200, down2: 4300 },
    { distanceFt: 4200, up05: 4450, up10: 4600, up15: 4900, up20: 5400, downShaded1: 4150, downShaded2: 4100, down1: 4450, down2: 4550 },
  ], upperRows: [
    { distanceFt: 10000, up05: 10500, up10: 11650, up15: 13700, up20: null, downShaded1: 9450, downShaded2: 8900, down1: 10350, down2: 10450 },
    { distanceFt: 10500, up05: 11050, up10: 12150, up15: 14400, up20: null, downShaded1: 9850, downShaded2: 9200, down1: 10900, down2: 10950 },
  ] },
  { figure: '4-274', pdfPage: 296, printedPage: '4-274', wet: true, flaps: 15, antiIce: 'ON', applySupported: false, runtimeConstant: 'takeoffFieldLengthGradient_WetWithReversers_Flaps15_AntiIceOn', v1Constant: 'v1Adjustments_WetWithReversers_Flaps15_AntiIceOn', v1Expected: [1, 3, 4, 5, 1, 1, -4, -7], rows: [
    { distanceFt: 4000, up05: 4200, up10: 4350, up15: 4450, up20: 4600, downShaded1: 3950, downShaded2: 3900, down1: 4250, down2: 4350 },
    { distanceFt: 4200, up05: 4400, up10: 4550, up15: 4650, up20: 4900, downShaded1: 4150, downShaded2: 4100, down1: 4450, down2: 4550 },
  ], upperRows: [
    { distanceFt: 10000, up05: 10700, up10: 11750, up15: 15000, up20: null, downShaded1: 9500, downShaded2: 8900, down1: 10250, down2: 10450 },
    { distanceFt: 10500, up05: 11200, up10: 12400, up15: null, up20: null, downShaded1: 9850, downShaded2: 9200, down1: 10700, down2: 11000 },
  ] },
  { figure: '4-92', pdfPage: 100, printedPage: '4-92', wet: true, flaps: 7, antiIce: 'OFF', runtimeConstant: 'takeoffGradientAdjustment_wet_reversers_Flaps7_AntiIceOff', v1Constant: 'takeoffGradientAdjustment_wet_reversers_Flaps7_AntiIceOff.v1Adjustments', v1Expected: [0, 1, 3, 4, 1, 1, -4, -7], rows: [
    { distanceFt: 4000, up05: 4300, up10: 4450, up15: 4550, up20: 4850, downShaded1: 4050, downShaded2: 3950, down1: 4200, down2: 4300 },
    { distanceFt: 4200, up05: 4500, up10: 4700, up15: 4850, up20: 5250, downShaded1: 4250, downShaded2: 4150, down1: 4400, down2: 4500 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11250, up10: 12950, up15: 15450, up20: null, downShaded1: 9600, downShaded2: 9100, down1: 10300, down2: 10350 },
    { distanceFt: 10500, up05: 11800, up10: 13700, up15: null, up20: null, downShaded1: 10000, downShaded2: 9500, down1: 10750, down2: 10800 },
  ] },
  { figure: '4-124', pdfPage: 134, printedPage: '4-124', wet: true, flaps: 7, antiIce: 'ON', runtimeConstant: 'takeoffGradientAdjustment_reversers_wet_Flaps7_AntiIceOn', v1Constant: 'takeoffGradientAdjustment_reversers_wet_Flaps7_AntiIceOn.v1Adjustments', v1Expected: [0, 2, 3, 5, 1, 1, -4, -7], rows: [
    { distanceFt: 4000, up05: 4250, up10: 4300, up15: 4400, up20: 4500, downShaded1: 4050, downShaded2: 3950, down1: 4200, down2: 4300 },
    { distanceFt: 4200, up05: 4450, up10: 4500, up15: 4650, up20: 4750, downShaded1: 4200, downShaded2: 4150, down1: 4400, down2: 4500 },
  ], upperRows: [
    { distanceFt: 10000, up05: 11100, up10: 12600, up15: 14850, up20: null, downShaded1: 9600, downShaded2: 9050, down1: 10300, down2: 10350 },
    { distanceFt: 10500, up05: 11700, up10: 13250, up15: 15750, up20: null, downShaded1: 10000, downShaded2: 9500, down1: 10750, down2: 10800 },
  ] },
];

function expectedGradientDistance(row, slopePercent, shaded = false) {
  if (slopePercent === 0) return row.distanceFt;
  if (slopePercent > 0) {
    const steps = [[0.5, row.up05], [1, row.up10], [1.5, row.up15], [2, row.up20]];
    const index = steps.findIndex(([slope]) => slope >= slopePercent);
    if (index < 0) return null;
    const lowerSlope = index === 0 ? 0 : steps[index - 1][0];
    const lowerDistance = index === 0 ? row.distanceFt : steps[index - 1][1];
    const [upperSlope, upperDistance] = steps[index];
    if (!Number.isFinite(lowerDistance) || !Number.isFinite(upperDistance)) return null;
    return lowerDistance + (upperDistance - lowerDistance) *
      ((slopePercent - lowerSlope) / (upperSlope - lowerSlope));
  }
  const one = shaded ? row.downShaded1 : row.down1;
  const two = shaded ? row.downShaded2 : row.down2;
  if (!Number.isFinite(one) || !Number.isFinite(two)) return null;
  const magnitude = Math.abs(slopePercent);
  return magnitude <= 1
    ? row.distanceFt + (one - row.distanceFt) * magnitude
    : one + (two - one) * (magnitude - 1);
}

test('source-verified runway-gradient samples calculate correctly for all ten mapped configurations', {
  annotation: [
    { type: 'catalog-input', description: 'Literal 4,000/4,200-ft and 10,000/10,500-ft AFM nodes from all ten source-mapped runway-gradient configurations; Figures 4-42, 4-74, 4-92, 4-124, 4-142, 4-174, 4-192, 4-224, 4-242 and 4-274.' },
    { type: 'catalog-pass', description: 'Runtime runway-gradient distance interpolation, slope-step interpolation, shaded/non-shaded downhill correction and V1 threshold outputs match independent literal AFM-backed sample expectations.' },
    { type: 'catalog-purpose', description: 'Focused regression coverage for table-based runway-gradient calculations using literal values from cellwise AFM source verification.' },
  ],
}, async () => {
  const context = loadC56xGradientCalculationScripts();
  const applyGradient = vm.runInContext('applyC56xRunwayGradient', context);
  const interpolateGradientTable = vm.runInContext('interpolateC56xGradientTable', context);
  const getV1Adjustment = vm.runInContext('getC56xV1GradientAdjustment', context);
  const columns = [
    ['up05', '0.5%', 'uphill0_5pct'], ['up10', '1.0%', 'uphill1pct'],
    ['up15', '1.5%', 'uphill1_5pct'], ['up20', '2.0%', 'uphill2pct'],
    ['downShaded1', '-1%', 'downhillShaded_1pct'], ['downShaded2', '-2%', 'downhillShaded_2pct'],
    ['down1', '-1%', 'downhillNonShaded_1pct'], ['down2', '-2%', 'downhillNonShaded_2pct'],
  ];
  const exactSlopes = [0, 0.5, 1, 1.5, 2, -1, -2];
  const interpolatedSlopes = [0.25, 0.75, 1.25, 1.75, -0.5, -1.5];

  assert.equal(verifiedRunwayGradientSamples.length, 10);
  for (const sample of verifiedRunwayGradientSamples) {
    const table = vm.runInContext(sample.runtimeConstant, context);
    const runtimeRows = Array.isArray(table) ? table : table.data;
    const distanceKey = sample.flaps === 7 && sample.wet ? 'zeroGradient' : 'baseFieldLength';
    const sampleRanges = [
      { rows: sample.rows, midpoint: 4100, label: 'lower-range' },
      { rows: sample.upperRows, midpoint: 10250, label: 'upper-range' },
    ];
    for (const range of sampleRanges) {
      const [lower, upper] = range.rows;
      for (const [fixtureKey, f15Key, f7WetKey] of columns) {
        const runtimeKey = sample.flaps === 7 && sample.wet ? f7WetKey : f15Key;
        const runtimeColumn = runtimeRows.map((row) => ({
          distance: row[distanceKey],
          value: sample.flaps === 7 && sample.wet
            ? row[runtimeKey]
            : fixtureKey.startsWith('down')
              ? row[fixtureKey.includes('Shaded') ? 'downhillShaded' : 'downhillNonShaded']?.[runtimeKey]
              : row.uphill?.[runtimeKey],
        }));
        for (const sourceRow of range.rows) {
          const runtimeRow = interpolateGradientTable(runtimeColumn, sourceRow.distanceFt, 'distance', 'value');
          assert.equal(runtimeRow, sourceRow[fixtureKey],
            `AFM Fig. ${sample.figure} ${sourceRow.distanceFt} ft ${runtimeKey} literal node`);
        }
        const expectedMidpoint = Number.isFinite(lower[fixtureKey]) && Number.isFinite(upper[fixtureKey])
          ? (lower[fixtureKey] + upper[fixtureKey]) / 2
          : null;
        assert.equal(interpolateGradientTable(runtimeColumn, range.midpoint, 'distance', 'value'), expectedMidpoint,
          `AFM Fig. ${sample.figure} ${range.midpoint}-ft ${runtimeKey} midpoint`);
      }

      if (sample.applySupported === false) continue;
      for (const row of range.rows) {
        for (const slope of exactSlopes) {
          for (const shaded of slope < 0 ? [false, true] : [false]) {
            const expected = expectedGradientDistance(row, slope, shaded);
            const actual = applyGradient(row.distanceFt, slope, sample.wet, sample.antiIce, sample.flaps, shaded);
            assert.equal(actual, expected, `Fig. ${sample.figure}, ${sample.flaps} flaps, A/I ${sample.antiIce}, ${row.distanceFt} ft, ${slope}%${shaded ? ' shaded' : ''}`);
          }
        }
      }

      const interpolatedSourceRow = {
        distanceFt: range.midpoint,
        ...Object.fromEntries(['up05', 'up10', 'up15', 'up20', 'downShaded1', 'downShaded2', 'down1', 'down2']
          .map((key) => [key, Number.isFinite(lower[key]) && Number.isFinite(upper[key])
            ? (lower[key] + upper[key]) / 2
            : null])),
      };
      for (const slope of [...exactSlopes, ...interpolatedSlopes]) {
        for (const shaded of slope < 0 ? [false, true] : [false]) {
          const expected = expectedGradientDistance(interpolatedSourceRow, slope, shaded);
          const actual = applyGradient(range.midpoint, slope, sample.wet, sample.antiIce, sample.flaps, shaded);
          assert.equal(actual, expected, `Fig. ${sample.figure}, ${range.label} ${range.midpoint} ft, ${slope}%${shaded ? ' shaded' : ''}`);
        }
      }
    }

    const adjustments = vm.runInContext(sample.v1Constant, context);
    const actualV1 = [0.5, 1, 1.5, 2].map((slope) => getV1Adjustment(adjustments, slope))
      .concat([false, true].flatMap((shaded) => [-1, -2]
        .map((slope) => getV1Adjustment(adjustments, slope, shaded))));
    assert.deepEqual(actualV1, sample.v1Expected, `Fig. ${sample.figure} V1 footer corrections`);
  }
});

test('C56X maximum takeoff weight reproduces a source-verified Figure 4-12* value', {
  annotation: [
    { type: 'catalog-input', description: 'Figure 4-12*, Flaps 7 / anti-ice OFF, pressure altitude 0 ft, OAT 54°C.' },
    { type: 'catalog-pass', description: 'Maximum takeoff weight equals the AFM chart value of 17,580 lb.' },
    { type: 'catalog-purpose', description: 'Independent AFM-literal expected output for the maximum-takeoff-weight calculation; source PDF p.42 / printed p.4-38.' },
  ],
}, async () => {
  const context = loadC56xScripts();
  const calculateMaximumWeight = vm.runInContext('getC56xMaxTakeoffWeight', context);
  const actual = calculateMaximumWeight({
    qnhHpa: 1013.25,
    fieldElevationFt: 0,
    oatC: 54,
    flaps: 7,
    antiIce: 'OFF',
  });

  assert.equal(actual.pressureAltitudeFt, 0);
  assert.equal(actual.maxTakeoffWeightLb, 17_580);
});

test('AFM Figures 4-42/4-43 select the lesser anti-ice-ON landing weight and obey chart lower bounds', {
  annotation: [
    { type: 'catalog-input', description: 'Figure 4-42, PDF p.511 / printed p.4-487; Figure 4-43, PDF p.512 / printed p.4-488; Section IV lower-chart-bound note, PDF p.5 / printed p.4-5.' },
    { type: 'catalog-pass', description: 'Figure 4-43 wins at 1,000 ft / 10°C / −10 kt / −2% (18,450 lb vs Figure 4-42 18,700 lb); the 0-ft / −25°C case ties at 18,700 lb. Below-chart altitude and temperature use the lowest displayed chart values.' },
    { type: 'catalog-purpose', description: 'Independent AFM-literal expected outputs for source-verified landing-weight tables and the AFM lesser-of-two-limits rule. No strict Figure 4-42 win exists in the shared runtime altitude range: its 0–6,000-ft limit is 18,700 lb, while Figure 4-43 is never above that value.' },
  ],
}, async () => {
  const context = loadC56xScripts();
  const calculateLimits = vm.runInContext('getC56xMaxLandingWeight', context);
  const figure442 = vm.runInContext('getC56xFigure442MaxLandingWeight', context);
  const figure443 = vm.runInContext('getC56xFigure443MaxLandingWeight', context);

  const figure443Wins = calculateLimits({
    pressureAltitudeFt: 1000,
    oatC: 10,
    headwindKnots: -10,
    runwaySlopePercent: -2,
    antiIce: 'ON',
  });
  assert.deepEqual(JSON.parse(JSON.stringify(figure443Wins)), {
    figure443Lb: 18_450,
    figure442Lb: 18_700,
    figure442Missing: false,
    limitingLb: 18_450,
  });

  const tied = calculateLimits({
    pressureAltitudeFt: 0,
    oatC: -25,
    headwindKnots: -10,
    runwaySlopePercent: -2,
    antiIce: 'ON',
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tied)), {
    figure443Lb: 18_700,
    figure442Lb: 18_700,
    figure442Missing: false,
    limitingLb: 18_700,
  });

  assert.equal(figure443({
    pressureAltitudeFt: 1000,
    oatC: -26,
    headwindKnots: -10,
    runwaySlopePercent: -2,
  }), 18_700, 'Figure 4-43 OAT below its −25°C row uses the lowest shown temperature.');
  assert.equal(figure443({
    pressureAltitudeFt: -100,
    oatC: -25,
    headwindKnots: -10,
    runwaySlopePercent: -2,
  }), 18_700, 'Figure 4-43 pressure altitude below zero uses the lowest shown altitude.');
  assert.equal(figure442({ pressureAltitudeFt: -100, oatC: -55 }), 18_700,
    'Figure 4-42 pressure altitude and OAT below chart minima use the lowest shown values.');
});

test('normal Figure 4-44 landing procedure ends at the 18,700-lb design-weight boundary', {
  annotation: [
    { type: 'catalog-input', description: 'Figure 4-44 landing setup at 0 ft / 15°C / zero wind, with landing weights 18,700 lb and 18,701 lb.' },
    { type: 'catalog-pass', description: '18,700 lb is not above the normal landing design limit; 18,701 lb is flagged above it.' },
    { type: 'catalog-purpose', description: 'Boundary regression for the AFM 18,700-lb normal-landing-procedure threshold (PDF p.509 / printed p.4-485); higher weights are identified as emergency-only information.' },
  ],
}, async () => {
  const context = loadC56xScripts();
  const calculateLanding = vm.runInContext('getC56xLandingPerformance', context);
  const input = {
    qnhHpa: 1013.25,
    fieldElevationFt: 0,
    oatC: 15,
    headwindKnots: 0,
    runwaySlopePercent: 0,
    runwayConditionCode: '6',
    antiIce: 'OFF',
    reverserStatus: 'AVAILABLE',
  };
  assert.equal(calculateLanding({ ...input, weightLb: 18_700 }).isAboveMaxDesignLandingWeight, false);
  assert.equal(calculateLanding({ ...input, weightLb: 18_701 }).isAboveMaxDesignLandingWeight, true);
});
