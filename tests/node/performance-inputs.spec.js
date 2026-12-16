const { test, expect } = require('@playwright/test');

const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('form snapshots preserve zero, whitespace, precision and missing values across both phases', catalog(
  'Raw takeoff and landing control values including zero, whitespace, precision and a missing control.',
  'Each phase retains its own raw strings; missing controls become empty strings.',
  'Prevent missing values from becoming zero or one phase overwriting the other.'
), async () => {
  const { readPerformanceInputs } = await import('../../js/performance-inputs.js');
  const values = {
    'global-registration': 'SE-LTL',
    'to-mass': '12000.25', 'to-wind-dir': '0', 'to-wind-spd': '  ',
    'ldg-mass': '0', 'ldg-wind-dir': '360', 'ldg-wind-spd': '12.75',
  };
  const root = { getElementById: (id) => Object.hasOwn(values, id) ? { value: values[id] } : null };

  const snapshot = readPerformanceInputs(root);

  expect(snapshot.registration).toBe('SE-LTL');
  expect(snapshot.takeoff).toMatchObject({ mass: '12000.25', windDir: '0', windSpeed: '  ', qnh: '' });
  expect(snapshot.landing).toMatchObject({ mass: '0', windDir: '360', windSpeed: '12.75', qnh: '' });
});

test('takeoff required inputs distinguish calm wind and zero temperature from missing or invalid values', catalog(
  'Valid takeoff inputs with zero wind and temperature; missing, blank, non-finite, negative and out-of-range variants.',
  'Valid zero values are accepted; each invalid required input is rejected.',
  'Prevent invalid input from being treated as valid performance data.'
), async () => {
  const { hasRequiredTakeoffInputs } = await import('../../js/performance-inputs.js');
  const valid = { mass: '12000', rwcc: '6', flaps: 'UP', antiIce: 'OFF',
    windDir: '0', windSpeed: '0', oat: '0', qnh: '1013' };
  expect(hasRequiredTakeoffInputs(valid)).toBe(true);
  for (const [field, value] of [
    ['windDir', ''], ['windDir', '361'], ['windDir', '-1'],
    ['windSpeed', ' '], ['windSpeed', '-1'], ['windSpeed', 'Infinity'],
    ['oat', ''], ['oat', 'NaN'], ['qnh', '0'], ['qnh', ''],
    ['mass', '0'], ['mass', ''], ['flaps', ''], ['antiIce', ''], ['rwcc', ''],
  ]) {
    expect(hasRequiredTakeoffInputs({ ...valid, [field]: value }), `${field}=${JSON.stringify(value)}`).toBe(false);
  }
});

test('QNH accepts the inclusive 900–1100 hPa range', catalog(
  'QNH at and immediately outside both bounds, plus blank and non-numeric values.',
  '900 and 1100 are accepted; values outside the range and missing values are rejected.',
  'Apply the agreed QNH input limits.'), async () => {
  const { isValidQnh } = await import('../../js/performance-inputs.js');
  for (const value of ['900', '1013', '1100', 900, 1100]) expect(isValidQnh(value)).toBe(true);
  for (const value of ['', ' ', '899.99', '1100.01', '0', '-1', 'NaN']) expect(isValidQnh(value)).toBe(false);
});

test('runway wind components use direction and reject invalid inputs', catalog(
  'Runway heading 090 with headwind, tailwind, crosswind, calm and invalid wind inputs.',
  'Components match independent cardinal-direction examples; invalid values yield unknown components.',
  'Protect wind direction, sign and invalid-input handling.'
), async () => {
  const { getRunwayWindComponents } = await import('../../js/performance-inputs.js');
  for (const [direction, speed, headwind, crosswind] of [
    ['90', '10', 10, 0], ['270', '10', -10, 0],
    ['180', '10', 0, 10], ['0', '0', 0, 0],
  ]) {
    const result = getRunwayWindComponents({ windDir: direction, windSpeed: speed }, 90);
    expect(result.headwindKnots).toBeCloseTo(headwind, 8);
    expect(result.crosswindKnots).toBeCloseTo(crosswind, 8);
  }
  for (const inputs of [{ windDir: '', windSpeed: '0' }, { windDir: '90', windSpeed: '-1' }]) {
    expect(getRunwayWindComponents(inputs, 90)).toEqual({ headwindKnots: null, crosswindKnots: null });
  }
});
