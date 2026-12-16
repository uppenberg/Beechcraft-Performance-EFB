const { test, expect } = require('./support/coverage-test');
test.use({ serviceWorkers: 'block' });
const dispatchCatalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

const {
  blockExternalRequests,
  chooseAirport,
  fillWeather,
  openApp,
  setServerMode,
} = require('./support/app-helpers');

function makeCurrentMetar(wind) {
  const now = new Date();
  const observationTime = [
    String(now.getUTCDate()).padStart(2, '0'),
    String(now.getUTCHours()).padStart(2, '0'),
    String(now.getUTCMinutes()).padStart(2, '0'),
  ].join('');
  return `METAR ESSA ${observationTime}Z ${wind} 15/10 Q1013`;
}

function makeTafmetarReport(icao, minutesAgo, wind) {
  const observedAt = new Date(Date.now() - minutesAgo * 60_000);
  const observationTime = [
    String(observedAt.getUTCDate()).padStart(2, '0'),
    String(observedAt.getUTCHours()).padStart(2, '0'),
    String(observedAt.getUTCMinutes()).padStart(2, '0'),
  ].join('');
  return `${icao} ${observationTime}Z ${wind} 15/10 Q1013=`;
}

async function stubMetar(page, wind) {
  const report = makeCurrentMetar(wind);
  await page.route('**/api/reports/metar**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/plain',
    body: report,
  }));
}

test('flight pages reject incomplete METAR weather without changing existing fields', dispatchCatalog(
  'Take-off and landing weather inputs followed by METARs missing QNH, temperature or wind.',
  'Both pages retain their existing fields and display an incomplete-weather warning.',
  'Prevent partial METAR data from silently mixing with earlier inputs.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  for (const prefix of ['to', 'ldg']) {
    await fillWeather(page, prefix, { direction: '090', speed: '7', oat: '3', qnh: '1009' });
    const previousDirection = await page.locator(`#${prefix}-wind-dir`).inputValue();
    for (const metar of ['ESSA 021000Z 02008KT 15/10 ', 'ESSA 021000Z 02008KT Q1013', 'ESSA 021000Z 15/10 Q1013', 'ESSA 021000Z /////KT 15/10 Q1013 BECMG 27020KT']) {
      const applied = await page.evaluate(({ phase, report }) => BeechcraftApp.results.populateWeatherFromMetar(report, phase),
        { phase: prefix, report: metar });
      expect(applied).toBe(false);
      await expect(page.locator(`#${prefix}-qnh`)).toHaveValue('1009');
      await expect(page.locator(`#${prefix}-wind-dir`)).toHaveValue(previousDirection);
      await expect(page.locator(`#${prefix}-metar-weather-status`)).toContainText('incomplete');
    }
  }
});

test('flight pages accept observed temperature without dew point', dispatchCatalog(
  'METARs with positive and negative temperature and omitted dew point.',
  'Both flight pages apply the reported temperature with complete observed weather.',
  'Allow valid observation groups without relying on dew point.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  for (const prefix of ['to', 'ldg']) {
    for (const [group, expected] of [['02/', '2'], ['M02/', '-2']]) {
      const applied = await page.evaluate(({ phase, group }) => BeechcraftApp.results.populateWeatherFromMetar(`ESSA 021000Z 02008KT ${group} Q1013`, phase), { phase: prefix, group });
      expect(applied).toBe(true);
      await expect(page.locator(`#${prefix}-oat`)).toHaveValue(expected);
    }
  }
});

test.beforeEach(async ({ context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
});

test('fetching a report by ICAO does not change either live page', dispatchCatalog('A valid ESSA report and independent live-page weather.', 'The report is returned without changing live airport or weather fields.', 'Verify METAR retrieval isolation.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await fillWeather(page, 'to', { direction: '090', speed: '7', oat: '3', qnh: '1009' });
  await page.locator('#landing-tab-button').click();
  await fillWeather(page, 'ldg', { direction: '180', speed: '6', oat: '4', qnh: '1008' });
  await stubMetar(page, '02008KT');
  const result = await page.evaluate(() => BeechcraftApp.results.fetchMetarForIcao('ESSA'));
  expect(result.text).toContain('ESSA');
  expect(result.sourceName).toBe('Netlify Proxy');
  for (const [prefix, values] of [
    ['to', ['90', '7', '3', '1009']],
    ['ldg', ['180', '6', '4', '1008']],
  ]) {
    for (const [field, value] of ['wind-dir', 'wind-spd', 'oat', 'qnh'].map((field, index) => [field, values[index]])) {
      await expect(page.locator(`#${prefix}-${field}`)).toHaveValue(value);
    }
    await expect(page.locator(`#${prefix}-airport-icao`)).toHaveValue('');
  }
});

test('shared METAR lookup uses the same source priority for all pages', dispatchCatalog('Two valid reports with different observation times.', 'The first available source supplies its latest report.', 'Keep Dispatch and flight-page METAR source selection consistent.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.route('https://api.met.no/**', (route) => route.fulfill({ status: 200, body: makeTafmetarReport('ESSA', 25, '02008KT') }));
  await page.route('**/api/reports/metar**', (route) => route.fulfill({ status: 200, body: makeTafmetarReport('ESSA', 5, '04008KT') }));
  const report = await page.evaluate(() => BeechcraftApp.results.fetchMetarForIcao('ESSA'));
  expect(report.sourceName).toBe('MET Norway');
  expect(report.text).toContain('02008KT');
});

test('MPS METAR leaves takeoff and landing weather fields unchanged', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await fillWeather(page, 'to', { direction: '090', speed: '7', oat: '3', qnh: '1009' });
  await page.locator('#landing-tab-button').click();
  await fillWeather(page, 'ldg', { direction: '180', speed: '6', oat: '4', qnh: '1008' });
  await stubMetar(page, '02010MPS');

  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#landing-tab-button').click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');

  await stubMetar(page, '02004G25MPS');
  for (const [prefix, card] of [['to', '#card-wind-check'], ['ldg', '#card-wind-check-ldg']]) {
    await page.evaluate((phase) => BeechcraftApp.results.fetchMetarForAirport(phase), prefix);
    await expect(page.locator(card)).not.toHaveCSS('border-color', 'rgb(248, 81, 73)');
  }

  await expect(page.locator('#to-wind-dir')).toHaveValue('90');
  await expect(page.locator('#to-wind-spd')).toHaveValue('7');
  await expect(page.locator('#to-oat')).toHaveValue('3');
  await expect(page.locator('#to-qnh')).toHaveValue('1009');
  await expect(page.locator('#ldg-wind-dir')).toHaveValue('180');
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('6');
  await expect(page.locator('#ldg-oat')).toHaveValue('4');
  await expect(page.locator('#ldg-qnh')).toHaveValue('1008');
  await expect(page.locator('#to-metar-weather-status')).toContainText('left unchanged');
  await expect(page.locator('#ldg-metar-weather-status')).toContainText('left unchanged');
  await expect(page.locator('#to-runway-suggestion-text'))
    .toContainText(/Wind .* suggests RWY|Runways have similar headwind components/);
  await expect(page.locator('#ldg-runway-suggestion-text'))
    .toContainText(/Wind .* suggests RWY|Runways have similar headwind components/);
});

for (const registration of ['SE-LTL', 'SE-MHU', 'SE-RIJ']) {
test(`${registration} VRB wind cards use one runway-relative direction`, dispatchCatalog(
  'Variable METAR wind with gust on take-off and landing runways.',
  'Cards use the runway-relative direction, warn for gusts, and clear VRB on manual entry.',
  'Verify shared variable wind-limit behavior.'), async ({ page }) => {
  await openApp(page, registration);
  await stubMetar(page, 'VRB08G20KT');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#landing-tab-button').click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  for (const [prefix, card] of [['to', '#card-wind-check'], ['ldg', '#card-wind-check-ldg']]) {
    await page.getByRole('button', { name: prefix === 'to' ? 'Take-off' : 'Landing', exact: true }).click();
    await page.evaluate((phase) => BeechcraftApp.results.fetchMetarForAirport(phase), prefix);
    await expect(page.locator(`#res-${prefix}-hwtw${prefix === 'ldg' ? '-kpi' : ''}`)).toHaveText('-6');
    await expect(page.locator(`#res-${prefix}-xw${prefix === 'ldg' ? '-kpi' : ''}`)).toHaveText('6');
    await expect(page.locator(card)).toHaveCSS('border-color', 'rgb(210, 153, 34)');
    await expect(page.locator(card)).toContainText('Gust exceeds limit');
    await page.locator(`#${prefix}-wind-dir`).fill('20');
    await expect(page.locator(`#${prefix}-wind-spd`)).not.toHaveAttribute('data-variable-wind');
  }
});
test(`${registration} wind cards warn for METAR gust and respect manual wind overrides`, dispatchCatalog(
  'METAR gust above the wind limit followed by a manual wind override.',
  'Take-off and landing cards show a gust warning until the wind is manually changed.',
  'Show gust limits without applying stale METAR wind to manual inputs.'), async ({ page }) => {
  await openApp(page, registration);
  await stubMetar(page, '02008G75KT');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#landing-tab-button').click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  for (const [prefix, card] of [['to', '#card-wind-check'], ['ldg', '#card-wind-check-ldg']]) {
    await page.getByRole('button', { name: prefix === 'to' ? 'Take-off' : 'Landing', exact: true }).click();
    await page.evaluate((phase) => BeechcraftApp.results.fetchMetarForAirport(phase), prefix);
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveValue('8');
    await expect(page.locator(card)).toHaveCSS('border-color', 'rgb(210, 153, 34)');
    await expect(page.locator(card)).toContainText('Gust exceeds limit');
    await page.locator('#settings-toggle').click();
    await page.locator('#custom-airport-checkbox').check();
    await page.locator('#custom-airport-checkbox').uncheck();
    await page.locator('#settings-toggle').click();
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-metar-gust', '75');
    await expect(page.locator(card)).toContainText('Gust exceeds limit');
    await page.locator(`#${prefix}-wind-spd`).focus();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('-');
    await page.keyboard.press('5');
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveValue('8');
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-metar-gust', '75');
    await expect(page.locator(card)).toContainText('Gust exceeds limit');
    await page.locator(`#${prefix}-oat`).fill('16');
    await expect(page.locator(card)).toContainText('Gust exceeds limit');
    await page.locator(`#${prefix}-wind-spd`).focus();
    await page.locator(`#${prefix}-wind-spd`).press('ControlOrMeta+a');
    await page.locator(`#${prefix}-wind-spd`).press('-');
    expect(await page.locator(`#${prefix}-wind-spd`).evaluate((input) => input.validity.badInput)).toBe(true);
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-metar-gust', '75');
    await expect(page.locator(card)).not.toContainText('Gust exceeds limit');
    await page.locator(`#${prefix}-wind-spd`).fill('8');
    await page.locator(`#${prefix}-wind-spd`).fill('50');
    await expect(page.locator(card)).toHaveCSS('border-color', 'rgb(248, 81, 73)');
    await page.locator(`#${prefix}-wind-spd`).fill('8');
    await expect(page.locator(card)).toHaveCSS('border-color', 'rgba(46, 160, 67, 0.5)');
    await page.locator('#settings-toggle').click();
    await page.locator('#custom-airport-checkbox').check();
    await page.locator('#custom-airport-checkbox').uncheck();
    await page.locator('#settings-toggle').click();
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveValue('8');
    await expect(page.locator(`#${prefix}-wind-spd`)).not.toHaveAttribute('data-metar-gust');
    await expect(page.locator(card)).not.toContainText('Gust exceeds limit');
    await expect(page.locator(`#${prefix}-metar-display`)).toContainText('G75KT');
  }
});
}

test('VRB checks follow runway changes and survive a reload', dispatchCatalog(
  'VRB08G20KT on the take-off and landing pages before and after changing runway and reloading.',
  'Both cards retain 6 kt tailwind and crosswind and the gust warning for either runway and after reload.',
  'Verify variable wind is runway-relative and retains its state.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await stubMetar(page, 'VRB08G20KT');
  for (const prefix of ['to', 'ldg']) {
    await chooseAirport(page, prefix, 'ESSA', '01L');
    await page.locator(`#${prefix}-airport-rwy`).selectOption('19R');
    await expect(page.locator(`#res-${prefix}-hwtw${prefix === 'ldg' ? '-kpi' : ''}`)).toHaveText('-6');
    await expect(page.locator(`#res-${prefix}-xw${prefix === 'ldg' ? '-kpi' : ''}`)).toHaveText('6');
  }
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await page.locator('#custom-airport-checkbox').uncheck();
  for (const prefix of ['to', 'ldg']) {
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-variable-wind', 'true');
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-metar-gust', '20');
    await expect(page.locator(prefix === 'to' ? '#card-wind-check' : '#card-wind-check-ldg')).toContainText('Gust exceeds limit');
  }
  await page.locator('#settings-toggle').click();
  await page.route('**/api/reports/metar**', (route) => route.abort());
  for (let reload = 0; reload < 2; reload += 1) {
    await page.reload();
    await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
    for (const prefix of ['to', 'ldg']) {
      await expect(page.locator(`#${prefix}-wind-spd`)).toHaveAttribute('data-variable-wind', 'true');
      await expect(page.locator(`#res-${prefix}-hwtw${prefix === 'ldg' ? '-kpi' : ''}`)).toHaveText('-6');
      await expect(page.locator(prefix === 'to' ? '#card-wind-check' : '#card-wind-check-ldg')).toContainText('Gust exceeds limit');
    }
  }
});

test('a report from the previous airport stays red after an ICAO change', dispatchCatalog(
  'ESSA METAR followed by an ESGG airport change and a failed refresh.',
  'The previous report remains visible in red while manual weather can still be entered.',
  'Make a retained report’s airport mismatch visible.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await stubMetar(page, '02008KT');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  await page.route('**/api/reports/metar**', (route) => route.abort());
  for (const prefix of ['to', 'ldg']) {
    await page.getByRole('button', { name: prefix === 'to' ? 'Take-off' : 'Landing', exact: true }).click();
    const display = page.locator(`#${prefix}-metar-display`);
    await expect(display).toContainText('ESSA');
    await page.locator(`#${prefix}-airport-icao`).fill('ESGG');
    await expect(display).toContainText('ESSA');
    await expect(display).toHaveCSS('color', 'rgb(248, 81, 73)');
    await page.locator(`#${prefix}-oat`).fill('14');
    await expect(display).toHaveCSS('color', 'rgb(248, 81, 73)');
  }
});

test('KT METAR continues to fill available takeoff and landing weather fields', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await fillWeather(page, 'to', { direction: '090', speed: '7', oat: '3', qnh: '1009' });
  await page.locator('#landing-tab-button').click();
  await fillWeather(page, 'ldg', { direction: '180', speed: '6', oat: '4', qnh: '1008' });
  await stubMetar(page, '02008KT');

  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#landing-tab-button').click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');

  for (const prefix of ['to', 'ldg']) {
    await expect(page.locator(`#${prefix}-wind-dir`)).toHaveValue('20');
    await expect(page.locator(`#${prefix}-wind-spd`)).toHaveValue('8');
    await expect(page.locator(`#${prefix}-oat`)).toHaveValue('15');
    await expect(page.locator(`#${prefix}-qnh`)).toHaveValue('1013');
    await expect(page.locator(`#${prefix}-metar-weather-status`)).toBeHidden();
  }
});

test('a METAR direction outside 0–360 cannot populate either wind field', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  for (const prefix of ['to', 'ldg']) {
    const direction = page.locator(`#${prefix}-wind-dir`);
    const previous = await direction.inputValue();
    const applied = await page.evaluate((phase) =>
      BeechcraftApp.results.populateWeatherFromMetar('METAR ESSA 011230Z 36108KT 15/10 Q1013', phase), prefix);
    expect(applied).toBe(false);
    await expect(direction).toHaveValue(previous);
  }
});

test('shared METAR parser normalizes wind once and keeps MPS out of calculator values', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const parsed = await page.evaluate(() => ({
    mps: BeechcraftApp.metar.MetarWeather.parse('METAR ESSA 011230Z 02010G15MPS 15/10 Q1013'),
    knots: BeechcraftApp.metar.MetarWeather.parse('METAR ESSA 011230Z 34008G14KT M01/M03 A2992'),
    variable: BeechcraftApp.metar.MetarWeather.parse('METAR ESSA 011230Z VRB03KT 15/10 Q1013'),
    invalid: BeechcraftApp.metar.MetarWeather.parse(null),
    calm: BeechcraftApp.metar.MetarWeather.parse('METAR ESSA 011230Z 00000KT 15/10 Q1013'),
  }));

  expect(parsed.mps).toEqual({
    windUnit: 'MPS',
    wind: {
      directionDegrees: 20,
      speed: 10,
      gust: 15,
      unit: 'MPS',
      speedKnots: 19.4384,
      gustKnots: 15 * 1.94384,
    },
    values: {},
  });
  expect(parsed.knots).toEqual({
    windUnit: 'KT',
    wind: {
      directionDegrees: 340,
      speed: 8,
      gust: 14,
      unit: 'KT',
      speedKnots: 8,
      gustKnots: 14,
    },
    values: { windDir: 340, windSpeed: 8, oat: -1, qnh: 1013 },
  });
  expect(parsed.variable.wind).toEqual({
    directionDegrees: null,
    speed: 3,
    gust: null,
    unit: 'KT',
    speedKnots: 3,
    gustKnots: null,
  });
  expect(parsed.invalid).toEqual({ windUnit: null, wind: null, values: {} });
  expect(parsed.calm).toMatchObject({
    windUnit: 'KT',
    wind: { directionDegrees: 0, speed: 0, gust: null, unit: 'KT', speedKnots: 0 },
    values: { windDir: 0, windSpeed: 0, oat: 15, qnh: 1013 },
  });
});

test('METAR validation rejects station mismatch, stale observations and invalid timestamps', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'));
  await openApp(page, 'SE-LTL');
  const result = await page.evaluate(() => {
    const validate = BeechcraftApp.results.validateMetar;
    const now = new Date();
    const age = (minutes) => {
      const observed = new Date(now.getTime() - minutes * 60_000);
      const stamp = [
        String(observed.getUTCDate()).padStart(2, '0'),
        String(observed.getUTCHours()).padStart(2, '0'),
        String(observed.getUTCMinutes()).padStart(2, '0'),
      ].join('');
      return `METAR ESSA ${stamp}Z 02008KT 15/10 Q1013`;
    };
    const capture = (operation) => {
      try { operation(); return null; } catch (error) { return error.message; }
    };
    return {
      fresh: validate(age(10), 'ESSA').text,
      atLimit: validate(age(60), 'ESSA').text,
      mismatch: capture(() => validate(age(10).replace('ESSA', 'EFHK'), 'ESSA')),
      justOverLimit: capture(() => validate(age(61), 'ESSA')),
      invalidTime: capture(() => validate('METAR ESSA 012460Z 02008KT 15/10 Q1013', 'ESSA')),
    };
  });
  expect(result.fresh).toContain('02008KT');
  expect(result.atLimit).toContain('02008KT');
  expect(result.mismatch).toContain('does not match ESSA');
  expect(result.justOverLimit).toContain('too old');
  expect(result.invalidTime).toContain('invalid observation time');
});

test('latest MET Norway report selects the freshest valid report for the requested station', {
  annotation: [
    { type: 'catalog-input', description: 'METAR-rapporter för ESSA med olika ålder, en nyare rapport för EFHK och en för gammal ESSA-rapport.' },
    { type: 'catalog-pass', description: 'Den nyaste giltiga ESSA-rapporten väljs och den gamla rapporten avvisas.' },
    { type: 'catalog-purpose', description: 'Verifierar val av aktuell rapport för rätt station.' },
  ],
}, async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const older = makeTafmetarReport('ESSA', 45, '01003KT');
  const latest = makeTafmetarReport('ESSA', 6, '33008KT');
  const otherStation = makeTafmetarReport('EFHK', 2, '09012KT');
  const result = await page.evaluate(({ reports, staleReport }) => {
    const validateLatest = BeechcraftApp.results.validateLatestMetar;
    const capture = (operation) => {
      try { operation(); return null; } catch (error) { return error.message; }
    };
    return {
      latest: validateLatest(reports, 'ESSA'),
      staleError: capture(() => validateLatest(staleReport, 'ESSA')),
    };
  }, {
    reports: `${older}\n${otherStation}\n${latest}`,
    staleReport: makeTafmetarReport('ESSA', 70, '02008KT'),
  });

  expect(result.latest.text).toContain('33008KT');
  expect(result.latest.text).not.toContain('01003KT');
  expect(result.latest.text).not.toContain('09012KT');
  expect(result.latest.ageMinutes).toBeLessThan(10);
  expect(result.staleError).toContain('too old');
});

test('a later corrected MET Norway report replaces the original when timestamps match', {
  annotation: [
    { type: 'catalog-input', description: 'Corrected ESSA METAR has the same observation time as the original report.' },
    { type: 'catalog-pass', description: 'The corrected report wind is selected over the original report wind.' },
    { type: 'catalog-purpose', description: 'Ensures a correction with the same timestamp is not ignored.' },
  ],
}, async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const original = makeTafmetarReport('ESSA', 6, '01003KT');
  const correction = original.replace(' 01003KT', ' COR 33008KT');
  const selected = await page.evaluate((reports) =>
    BeechcraftApp.results.validateLatestMetar(reports, 'ESSA'),
  `${original}\n${correction}`);

  expect(selected.text).toContain('COR 33008KT');
  expect(selected.text).not.toContain('01003KT');
});

test('MET Norway is tried first and its newest report is used without fallback', {
  annotation: [
    { type: 'catalog-input', description: 'MET Norway svarar med två giltiga ESSA-rapporter; reservkällorna är tillgängliga.' },
    { type: 'catalog-pass', description: 'MET Norway anropas först, den nyaste rapporten visas och inga reservkällor anropas.' },
    { type: 'catalog-purpose', description: 'Verifierar källprioritet och val av senaste METAR.' },
  ],
}, async ({ page }) => {
  const requests = [];
  await page.route('https://api.met.no/**', (route) => {
    requests.push('MET Norway');
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: [
        makeTafmetarReport('ESSA', 40, '01003KT'),
        makeTafmetarReport('ESSA', 5, '33008KT'),
      ].join('\n'),
    });
  });
    await page.route('**/api/reports/metar**', (route) => {
    requests.push('Netlify Proxy');
    return route.fulfill({ status: 200, body: makeCurrentMetar('02008KT') });
  });
  await openApp(page, 'SE-LTL');
  requests.length = 0;

  await page.evaluate(async () => {
    BeechcraftApp.state.AppState.airportSelection.to.icao = 'ESSA';
    await BeechcraftApp.results.fetchMetarForAirport('to');
  });

  await expect(page.locator('#to-metar-display')).toContainText('33008KT');
  expect(requests[0]).toBe('MET Norway');
  expect(requests).not.toContain('Netlify Proxy');
});

test('stale MET Norway data falls through to Netlify', {
  annotation: [
    { type: 'catalog-input', description: 'En för gammal MET Norway-rapport och en giltig Netlify-rapport.' },
    { type: 'catalog-pass', description: 'Källorna prövas i ordning och den giltiga Netlify-rapporten visas.' },
    { type: 'catalog-purpose', description: 'Verifierar reservkällor när tidigare METAR-svar är ogiltiga.' },
  ],
}, async ({ page }) => {
  const requests = [];
  await page.route('https://api.met.no/**', (route) => {
    requests.push('MET Norway');
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: makeTafmetarReport('ESSA', 70, '01003KT'),
    });
  });
  await page.route('**/api/reports/metar**', (route) => {
    requests.push('Netlify Proxy');
    return route.fulfill({ status: 200, body: makeCurrentMetar('09008KT') });
  });
  await openApp(page, 'SE-LTL');
  requests.length = 0;

  await page.evaluate(async () => {
    BeechcraftApp.state.AppState.airportSelection.to.icao = 'ESSA';
    await BeechcraftApp.results.fetchMetarForAirport('to');
  });

  await expect(page.locator('#to-metar-display')).toContainText('09008KT');
  expect(requests).toEqual(['MET Norway', 'Netlify Proxy']);
});

test('runway suggestions handle variable, calm, pure crosswind and reciprocal runway wind', async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.locator('#to-airport-icao').fill('EETN');
  const states = await page.evaluate(() => {
    const suggest = BeechcraftApp.airports.suggestRunwayFromMetar;
    suggest('METAR EETN 011230Z VRB03KT 15/10 Q1013', 'to');
    const variable = document.getElementById('to-runway-suggestion-text').textContent;
    suggest('METAR EETN 011230Z 00000KT 15/10 Q1013', 'to');
    const calm = document.getElementById('to-runway-suggestion-text').textContent;
    suggest('METAR EETN 011230Z 17008KT 15/10 Q1013', 'to');
    const crosswind = document.getElementById('to-runway-suggestion-text').textContent;
    suggest('METAR EETN 011230Z 26008KT 15/10 Q1013', 'to');
    const tailwindOpposite = document.getElementById('to-runway-suggestion-text').textContent;
    return { variable, calm, crosswind, tailwindOpposite };
  });
  expect(states.variable).toContain('variable or unavailable');
  expect(states.calm).toContain('calm');
  expect(states.crosswind).toContain('No runway has a headwind');
  expect(states.tailwindOpposite).toMatch(/Wind .* suggests RWY 26/);
});

test('an invalid fetched METAR leaves manually entered weather unchanged', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.route('**/api/reports/metar**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/plain',
    body: 'METAR EGLL 011230Z 02008KT 15/10 Q1013',
  }));
  await page.locator('#to-wind-dir').fill('090');
  await page.locator('#to-wind-spd').fill('7');
  await page.locator('#to-oat').fill('3');
  await page.locator('#to-qnh').fill('1009');
  await page.locator('#to-airport-icao').fill('ESSA');
  await page.locator('#to-airport-rwy').selectOption('01L');
  await expect(page.locator('#to-metar-display')).toContainText('unavailable or invalid from all sources');
  await expect(page.locator('#to-wind-dir')).toHaveValue('90');
  await expect(page.locator('#to-wind-spd')).toHaveValue('7');
  await expect(page.locator('#to-oat')).toHaveValue('3');
  await expect(page.locator('#to-qnh')).toHaveValue('1009');
});
