const { test, expect } = require('@playwright/test');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

const now = new Date('2026-01-31T22:00:00Z');
const taf = 'TAF ESSA 312100Z 3121/0112 18010KT 9999 BKN020 FM010100 27015G25KT 9999 BKN025 TEMPO 0102/0104 32020KT BECMG 0104/0106 25008KT';

test('explicit dispatch dates preserve rollover and reject invalid calendar dates', catalog(
  'Explicit UTC dates with overnight, year-end and leap-day trip times.',
  'Arrival dates roll correctly; invalid dates and durations are rejected.',
  'Prevent clock-only inference of the forecast date.'), async () => {
  const { resolveDispatchForecastTime, addDispatchDateTime } = await import('../../js/dispatch-core.js');
  expect(resolveDispatchForecastTime('00:30', '2026-12-03').toISOString()).toBe('2026-12-03T00:30:00.000Z');
  expect(resolveDispatchForecastTime('08:00', '2026-12-02').toISOString()).toBe('2026-12-02T08:00:00.000Z');
  expect(resolveDispatchForecastTime('08:00', '2026-02-30')).toBeNull();
  expect(resolveDispatchForecastTime('08:00', '')).toBeNull();
  expect(addDispatchDateTime('2026-12-31', '23:30', '01:00')).toEqual({ date: '2027-01-01', time: '00:30' });
  expect(addDispatchDateTime('2028-02-28', '23:30', '01:00')).toEqual({ date: '2028-02-29', time: '00:30' });
  expect(addDispatchDateTime('2026-12-02', '23:30', 'bad')).toBeNull();
});

test('TAF selects prevailing and overlapping change winds across a month boundary', catalog('TAF with FM, TEMPO and BECMG across January and February.', 'The applicable prevailing and temporary winds change at their UTC boundaries.', 'Verify forecast period selection.'), async () => {
  const { parseTafAtTime } = await import('../../js/dispatch-core.js');
  const windsAt = (time) => parseTafAtTime(taf, 'ESSA', new Date(time), now).winds.map((wind) => `${wind.source}:${wind.direction}:${wind.speed}:${wind.gust}`);
  expect(windsAt('2026-02-01T00:30:00Z')).toEqual(['BASE:180:10:10']);
  expect(windsAt('2026-02-01T01:00:00Z')).toEqual(['FM:270:15:25']);
  expect(windsAt('2026-02-01T02:30:00Z')).toEqual(['FM:270:15:25', 'TEMPO:320:20:20']);
  expect(windsAt('2026-02-01T04:30:00Z')).toEqual(['FM:270:15:25', 'BECMG:250:8:8']);
  expect(windsAt('2026-02-01T06:00:00Z')).toEqual(['BECMG:250:8:8']);
});

test('TAF includes probability winds and rejects unavailable or unsupported forecasts', catalog('Probability groups, a variable wind, wrong stations, expired periods and MPS winds.', 'Applicable alternatives are retained and unsupported or invalid forecasts do not produce usable weather.', 'Prevent incomplete TAF data being treated as a valid forecast.'), async () => {
  const { parseTafAtTime } = await import('../../js/dispatch-core.js');
  const raw = 'TAF ESSA 312100Z 3121/0106 VRB03KT 9999 PROB30 TEMPO 0100/0102 22020G30KT';
  const result = parseTafAtTime(raw, 'ESSA', new Date('2026-02-01T01:00:00Z'), now);
  expect(result.winds.map((wind) => wind.source)).toEqual(['BASE', 'PROB']);
  expect(result.winds[0].variable).toBe(true);
  expect(() => parseTafAtTime(raw, 'ESGG', new Date('2026-02-01T01:00:00Z'), now)).toThrow('station');
  expect(() => parseTafAtTime(raw, 'ESSA', new Date('2026-02-01T06:00:00Z'), now)).toThrow('does not cover');
  expect(() => parseTafAtTime(raw.replace('VRB03KT', '18003MPS'), 'ESSA', new Date('2026-02-01T01:00:00Z'), now)).toThrow('not in knots');
  expect(() => parseTafAtTime(raw.replace('PROB30 TEMPO', 'INTER'), 'ESSA', new Date('2026-02-01T01:00:00Z'), now)).toThrow('unsupported');
  expect(() => parseTafAtTime(raw.replace('PROB30 TEMPO', 'PROB50 TEMPO'), 'ESSA', new Date('2026-02-01T01:00:00Z'), now)).toThrow('unsupported');
});

test('TAF directional ranges do not replace the reported wind', catalog(
  'A prevailing 18010KT 090V210 and overlapping 22020G30KT 180V260.',
  'Both applicable winds retain their reported directions, sustained speeds, and gusts.',
  'Disregard directional ranges without discarding forecast winds.'), async () => {
  const { parseTafAtTime } = await import('../../js/dispatch-core.js');
  const raw = 'TAF ESSA 312100Z 3121/0106 18010KT 090V210 9999 TEMPO 0100/0102 22020G30KT 180V260';
  const result = parseTafAtTime(raw, 'ESSA', new Date('2026-02-01T01:00:00Z'), now);
  expect(result.winds.map(({ direction, speed, gust }) => ({ direction, speed, gust }))).toEqual([
    { direction: 180, speed: 10, gust: 10 }, { direction: 220, speed: 20, gust: 30 },
  ]);
});

test('flight times resolve independently on the current UTC day', catalog('ETA times around UTC midnight.', 'Each ETA resolves to today in UTC, including times earlier than the current time.', 'Verify independent forecast-time selection.'), async () => {
  const { resolveDispatchForecastTime } = await import('../../js/dispatch-core.js');
  expect(resolveDispatchForecastTime('00:30', now).toISOString()).toBe('2026-01-31T00:30:00.000Z');
  expect(resolveDispatchForecastTime('23:00', now).toISOString()).toBe('2026-01-31T23:00:00.000Z');
  expect(resolveDispatchForecastTime('bad', now)).toBeNull();
});

test('a same-day ETA uses the actual short TAF validity', catalog('At 08:22 UTC on 2 December, select 10:00 for a TAF valid 08:00–15:00.', '10:00 matches the forecast; a time outside its actual period is rejected with the requested time and validity.', 'Prevent valid same-day forecasts being rejected or short forecasts being extended.'), async () => {
  const { parseTafAtTime, resolveDispatchForecastTime } = await import('../../js/dispatch-core.js');
  const current = new Date('2026-12-02T08:22:00Z');
  const target = resolveDispatchForecastTime('10:00', current);
  expect(target.toISOString()).toBe('2026-12-02T10:00:00.000Z');
  expect(parseTafAtTime('AMD ESPA 020800Z 0208/0215 18012G25KT 1200 BR BKN002', 'ESPA', target, current).winds[0].direction).toBe(180);
  expect(() => parseTafAtTime('AMD ESPA 020800Z 0208/0215 18012G25KT 1200 BR BKN002', 'ESPA', resolveDispatchForecastTime('16:00', current), current)).toThrow('2026-12-02 16:00 UTC. Valid 2026-12-02 08:00 UTC to 2026-12-02 15:00 UTC');
});

test('the most recently issued TAF is used even if an older forecast covers the flight', catalog('Multiple TAF reports for one airport including a later cancellation.', 'The newest issued report is selected and cancellation is rejected.', 'Prevent using a superseded forecast.'), async () => {
  const { latestTafReport, parseTafAtTime } = await import('../../js/dispatch-core.js');
  const current = new Date('2026-02-01T10:00:00Z');
  const reports = 'TAF ESSA 010800Z 0108/0120 02005KT\nTAF ESSA 010900Z 0109/0120 CNL';
  const newest = latestTafReport(reports, 'ESSA', current);
  expect(newest).toContain('010900Z');
  expect(() => parseTafAtTime(newest, 'ESSA', new Date('2026-02-01T12:00:00Z'), current)).toThrow();
  expect(() => latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nTAF ESSA INVALID', 'ESSA', current)).toThrow();
  expect(() => latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESSA INVALID', 'ESSA', current)).toThrow();
  expect(() => latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESSA', 'ESSA', current)).toThrow();
  expect(() => latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nessa', 'ESSA', current)).toThrow();
  expect(latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESGG', 'ESSA', current)).toContain('010800Z');
  expect(latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESGG INVALID', 'ESSA', current)).toContain('010800Z');
  const otherStation = latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESGG INVALID\nFM010900 27020KT', 'ESSA', current);
  expect(parseTafAtTime(otherStation, 'ESSA', new Date('2026-02-01T12:00:00Z'), current).winds[0]).toMatchObject({ direction: 20, speed: 5, source: 'BASE' });
  const cancelled = latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nESSA 010900Z CNL', 'ESSA', current);
  expect(() => parseTafAtTime(cancelled, 'ESSA', new Date('2026-02-01T12:00:00Z'), current)).toThrow();
  expect(latestTafReport('TAF ESSA 010800Z 0108/0120 02005KT\nTAF ESGG INVALID', 'ESSA', current)).toContain('010800Z');
  expect(latestTafReport('TAF ESSA INVALID\nTAF ESSA 010900Z 0109/0120 02005KT', 'ESSA', current)).toContain('010900Z');
});

test('wrapped TAF retains its change group and separates stations', catalog('Wrapped TAF and a second station.', 'The scheduled FM wind is selected without appending the second station.', 'Preserve complete forecast bulletins.'), async () => {
  const { latestTafReport, parseTafAtTime } = await import('../../js/dispatch-core.js');
  const current = new Date('2026-12-14T12:00:00Z');
  const payload = 'TAF ESSA 141100Z 1412/1512 18010KT 9999 SCT030\r\n  FM141500 27020G30KT 9999 BKN020=\r\nTAF ESGG 141100Z 1412/1512 09005KT';
  const selected = latestTafReport(payload, 'ESSA', current);
  expect(parseTafAtTime(selected, 'ESSA', new Date('2026-12-14T16:00:00Z'), current).winds[0]).toMatchObject({ direction: 270, speed: 20, gust: 30, source: 'FM' });
  expect(selected).not.toContain('ESGG');
  const wrapped = 'TAF ESSA 141100Z 1412/1512 18010KT 9999\nVCFG BKN020\nFM141500 27020KT 9999\nBECMG 1417/1418 28015KT\nTEMPO 1418/1420 29020KT';
  const selectedWrapped = latestTafReport(wrapped, 'ESSA', current);
  expect(parseTafAtTime(selectedWrapped, 'ESSA', new Date('2026-12-14T16:00:00Z'), current).winds[0]).toMatchObject({ direction: 270, speed: 20, source: 'FM' });
  for (const visibility of ['9999', '1200', 'VCSH', 'VCTS']) {
    const visibilityWrapped = `TAF ESSA 141100Z 1412/1512 18010KT\n${visibility} SCT030\nFM141500 27020KT 9999`;
    expect(parseTafAtTime(latestTafReport(visibilityWrapped, 'ESSA', current), 'ESSA', new Date('2026-12-14T16:00:00Z'), current).winds[0]).toMatchObject({ direction: 270, speed: 20, source: 'FM' });
  }
  const sameLine = payload.replace(/\r\nTAF ESGG/, ' TAF ESGG');
  expect(latestTafReport(sameLine, 'ESGG', current)).toContain('ESGG');
});
