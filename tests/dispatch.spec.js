const { test, expect } = require('./support/coverage-test');
const { blockExternalRequests, chooseAirport, openApp, setServerMode, stubMetarRequests } = require('./support/app-helpers');
test.use({ serviceWorkers: 'block' });
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });
async function loadPreset(page, name) {
  await page.getByRole('combobox', { name: 'Search presets' }).fill(name);
  await page.getByRole('option', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} · (CENTRAL|LOCAL)$`) }).click();
}

function weatherTime(date, minutes = false) {
  return [date.getUTCDate(), date.getUTCHours(), ...(minutes ? [date.getUTCMinutes()] : [])]
    .map((value) => String(value).padStart(2, '0')).join('');
}

function forecast(icao, windDir = '020', windSpeed = '8') {
  const now = new Date();
  const start = new Date(now.getTime() - 3 * 3600000);
  const end = new Date(now.getTime() + 24 * 3600000);
  return `TAF ${icao} ${weatherTime(now, true)}Z ${weatherTime(start)}/${weatherTime(end)} ${windDir.padStart(3, '0')}${windSpeed.padStart(2, '0')}KT 9999 SCT030`;
}

for (const [registration, takeoffMin, takeoffMax, landingMin, landingMax] of [
  ['SE-LTL', 9200, 12500, 9000, 12500],
  ['SE-MHU', 10000, 16600, 10000, 16600],
  ['SE-RIJ', 13500, 20000, 13000, 20000],
]) {
  test(`${registration} Dispatch accepts mass limits and rejects values just outside them`, catalog(
    `Departure and arrival masses at each inclusive minimum and maximum, plus one pound below or above.`,
    'Both mass fields accept their aircraft-specific limits and reject values immediately outside the range.',
    'Verify Dispatch mass input boundaries for each aircraft.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const departureMass = page.locator('.dispatch-card').nth(0).locator('[data-field="mass"]');
    const arrivalMass = page.locator('.dispatch-card').nth(1).locator('[data-field="mass"]');
    const boundaries = [
      [departureMass, takeoffMin, takeoffMax],
      [arrivalMass, landingMin, landingMax],
    ];

    for (const [input, minimum, maximum] of boundaries) {
      await expect(input).toHaveAttribute('min', String(minimum));
      await expect(input).toHaveAttribute('max', String(maximum));
      await input.fill(String(minimum));
      expect(await input.evaluate((element) => element.validity.valid)).toBe(true);
      await input.fill(String(minimum - 1));
      expect(await input.evaluate((element) => element.validity.valid)).toBe(false);
      await input.fill(String(maximum));
      expect(await input.evaluate((element) => element.validity.valid)).toBe(true);
      await input.fill(String(maximum + 1));
      expect(await input.evaluate((element) => element.validity.valid)).toBe(false);
    }

    await page.locator('.dispatch-card').nth(0).locator('[data-field="icao"]').fill('ESSA');
    await page.locator('#dispatch-update').click();
    const massError = page.locator('.dispatch-card').first().locator('[data-mass-error]');
    await expect(massError).toBeVisible();
    await expect(massError).toHaveAttribute('aria-label', 'Enter a mass within the aircraft range.');
  });
}

// Departure/destination accept manual weather; alternates obtain the same
// scenario inputs through TAF wind and METAR temperature/QNH.
async function setDispatchWeather(page, card, weather) {
  if (Number(await card.getAttribute('data-index')) < 2) {
    await card.locator('[data-field="useManual"]').check();
    for (const [field, value] of Object.entries(weather)) await card.locator(`[data-field="${field}"]`).fill(value);
    return;
  }
  const icao = await card.locator('[data-field="icao"]').inputValue();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if ((url.searchParams.get('icao') || url.searchParams.get('ids')) !== icao) return route.fallback();
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: forecast(icao, weather.windDir, weather.windSpeed) });
    if (/metar/i.test(`${url.hostname}${url.pathname}`)) {
      return route.fulfill({ body: `${icao} ${weatherTime(new Date(), true)}Z 02008KT ${weather.oat.padStart(2, '0')}/01 Q${weather.qnh}` });
    }
    return route.fallback();
  });
  await card.locator('[data-update-taf]').click();
}

async function expectTafOnlyAlternates(page) {
  for (const index of [2, 3]) {
    const card = page.locator('.dispatch-card').nth(index);
    await expect(card.getByRole('radio')).toHaveCount(2);
    await expect(card.locator('[data-field="useTaf"]')).toHaveJSProperty('checked', true);
    await expect(card.locator('[data-field="useMetar"]')).toHaveJSProperty('checked', false);
    await expect(card.locator('[data-field="useManual"]')).toHaveJSProperty('checked', false);
    await expect(card.locator('[data-field="oat"]')).toHaveAttribute('readonly');
  }
}

test('alternate manual weather can be selected and restored', catalog('Select manual weather on alternate 1 and enter a temperature.', 'The manual selection and temperature survive reload.', 'Verify the alternate manual fallback.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const card = page.locator('.dispatch-card').nth(2);
  await card.locator('[data-field="useManual"]').check();
  await expect(card.locator('[data-field="oat"]')).toBeEditable();
  await card.locator('[data-field="oat"]').fill('12');
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(card.locator('[data-field="useManual"]')).toBeChecked();
  await expect(card.locator('[data-field="oat"]')).toHaveValue('12');
});

test('flight times default from departure and destination and allow independent ETA edits', catalog('Change departure, destination and alternate UTC times.', 'Destination defaults to ETD plus one hour and each alternate defaults to destination plus one hour; manual ETA edits remain independent.', 'Verify flight-time defaults and overrides.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  await expectTafOnlyAlternates(page);
  const times = cards.locator('[data-field="time"]');
  await times.nth(0).fill('22:30');
  await expect(times.nth(1)).toHaveValue('23:30');
  await expect(times.nth(2)).toHaveValue('00:30');
  await expect(times.nth(3)).toHaveValue('00:30');
  await times.nth(2).fill('02:45');
  await times.nth(1).fill('00:15');
  await expect(times.nth(1)).toHaveCSS('color', 'rgb(210, 153, 34)');
  await expect(times.nth(1)).toHaveCSS('border-top-color', 'rgb(210, 153, 34)');
  await expect(times.nth(1)).toHaveCSS('background-color', 'rgb(34, 26, 5)');
  await expect(times.nth(2)).toHaveValue('02:45');
  await expect(times.nth(3)).toHaveValue('01:15');
  await times.nth(0).fill('20:00');
  await expect(times.nth(1)).toHaveValue('00:15');
  await expect(times.nth(2)).toHaveValue('02:45');
  await expect(times.nth(3)).toHaveValue('01:15');
  await expect(cards.nth(0).locator('[data-field="useMetar"]')).toBeChecked();
  await expect(cards.nth(1).locator('[data-field="useTaf"]')).toBeChecked();
  await cards.nth(1).locator('[data-field="useMetar"]').check();
  await expect(cards.nth(1).locator('[data-field="useTaf"]')).not.toBeChecked();
  await cards.nth(1).locator('[data-field="useManual"]').check();
  await expect(cards.nth(1).locator('[data-field="useMetar"]')).not.toBeChecked();
  await expect(cards.nth(1).locator('[data-field="oat"]')).toBeEditable();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dispatch_inputs_v1_SE-LTL')));
  for (const alternate of saved.slice(2)) expect(alternate).toMatchObject({ useTaf: true, useMetar: false, useManual: false });
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expectTafOnlyAlternates(page);
  await expect(times.nth(1)).toHaveValue('00:15');
  await expect(times.nth(1)).toHaveCSS('color', 'rgb(210, 153, 34)');
  await expect(times.nth(1)).toHaveCSS('border-top-color', 'rgb(210, 153, 34)');
  await expect(times.nth(1)).toHaveCSS('background-color', 'rgb(34, 26, 5)');
  await expect(cards.nth(1).locator('[data-eta-status]')).toBeHidden();
  await expect(cards.nth(3).locator('[data-eta-status]')).toBeVisible();
  await expect(times.nth(2)).toHaveValue('02:45');
});

test('older Dispatch drafts keep entered weather and default empty arrivals to TAF', catalog('A saved pre-TAF Dispatch draft with METAR selected on every card and one entered departure.', 'The departure remains intact and empty arrival cards select TAF after the upgrade.', 'Verify migration from older Dispatch versions.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    const old = [{ icao: 'ESNU', useMetar: true, mass: '12000' },
      { icao: '', useMetar: true }, { icao: 'ESPA', useMetar: true }, { icao: '', useMetar: true }];
    localStorage.setItem('dispatch_inputs_v1_SE-LTL', JSON.stringify(old));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  await expect(cards.nth(0).locator('[data-field="icao"]')).toHaveValue('ESNU');
  await expect(cards.nth(0).locator('[data-field="mass"]')).toHaveValue('12000');
  await expect(cards.nth(0).locator('[data-field="useMetar"]')).toBeChecked();
  await expect(cards.nth(1).locator('[data-field="useTaf"]')).toBeChecked();
  await expect(cards.nth(2).locator('[data-field="icao"]')).toHaveValue('ESPA');
  await expect(cards.nth(2).locator('[data-field="useTaf"]')).toHaveJSProperty('checked', true);
  await expect(cards.nth(3).locator('[data-field="useTaf"]')).toHaveJSProperty('checked', true);
});

test('TAF uses the location ETA today and displays short validity failures', catalog('A past ETD, independently edited ETA, and a TAF valid 08:00–15:00 with an FM wind change.', 'Wind follows the selected ETA, departure changes do not move it, and out-of-range errors show the report and actual validity.', 'Verify ETA independence and short TAF periods.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T08:22:00Z'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ status: 200, body: 'AMD ESPA 020800Z 0208/0215 18008KT 9999 FM020900 27015KT 9999' });
    if ((url.searchParams.get('icao') || url.searchParams.get('ids')) && /metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ status: 200, body: 'ESPA 020820Z 01005KT 9999 05/04 Q1006' });
    return route.fallback();
  });
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  await cards.nth(0).locator('[data-field="time"]').fill('04:30');
  const destination = cards.nth(1);
  await destination.locator('[data-field="time"]').fill('08:30');
  await destination.locator('[data-field="rwcc"]').selectOption('6');
  await destination.locator('[data-field="icao"]').fill('ESPA');
  await expect(destination.locator('[data-field="windDir"]')).toHaveValue('180');
  await destination.locator('[data-field="time"]').fill('10:00');
  await expect(destination.locator('[data-field="windDir"]')).toHaveValue('270');
  await expect(destination.locator('.dispatch-taf-source')).toContainText('2026-12-02 10:00 UTC');
  await cards.nth(0).locator('[data-field="time"]').fill('03:00');
  await expect(destination.locator('[data-field="time"]')).toHaveValue('10:00');
  await expect(destination.locator('[data-field="windDir"]')).toHaveValue('270');
  await destination.locator('[data-field="time"]').fill('16:00');
  await destination.locator('[data-field="mass"]').fill('11000');
  await expect(destination.locator('.dispatch-taf-error')).toContainText('2026-12-02 16:00 UTC. Valid 2026-12-02 08:00 UTC to 2026-12-02 15:00 UTC');
  await expect(destination.locator('.dispatch-taf-display')).toContainText('AMD ESPA 020800Z');
  await expect(destination.locator('.metar-display-line')).toContainText('ESPA 020820Z');
});

test('TAF wind and METAR temperature are used for independent Dispatch forecasts', catalog('Current METAR and TAF with prevailing and temporary winds for three locations.', 'Arrival cards use TAF at their selected ETA, show sources and preserve live flight inputs.', 'Verify TAF fetching, forecast scenarios and isolation.'), async ({ page, context }) => {
  await stubMetarRequests(context);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      return route.fulfill({ status: 200, body: `${icao} ${weatherTime(new Date(), true)}Z 02008KT 9999 15/ Q1013` });
    }
    return route.fallback();
  });
  let tafUnavailable = false;
  await page.route('**/taf.txt?*', (route) => {
    if (tafUnavailable) return route.fulfill({ status: 503, body: 'Unavailable' });
    const now = new Date();
    const end = new Date(now.getTime() + 12 * 3600000);
    const fmt = (date, minutes = false) => `${String(date.getUTCDate()).padStart(2, '0')}${String(date.getUTCHours()).padStart(2, '0')}${minutes ? String(date.getUTCMinutes()).padStart(2, '0') : ''}`;
    const icao = new URL(route.request().url()).searchParams.get('icao');
    return route.fulfill({ status: 200, body: `TAF ${icao} ${fmt(now, true)}Z ${fmt(now)}/${fmt(end)} 09005KT 9999 SCT030\n  FM${fmt(now, true)} 02008KT 9999 SCT030 TEMPO ${fmt(now)}/${fmt(end)} 03010G15KT` });
  });
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
  await expect(cards.nth(1).locator('.dispatch-taf-display')).toContainText('TEMPO');
  await expect(cards.nth(1).locator('.dispatch-taf-source')).toContainText('temperature and QNH from METAR');
  await expect(cards.nth(1).locator('[data-field="oat"]')).toHaveValue('15');
  await expect(cards.nth(1).locator('[data-field="windDir"]')).toHaveValue('20');
  await expect(cards.nth(1).locator('[data-field="windSpeed"]')).toHaveValue('8');
  await expect(page.locator('.dispatch-result').nth(1).locator('.dispatch-wind-used')).toHaveText('Wind used: 02008KT');
  await expect(page.locator('.dispatch-result').nth(1)).not.toContainText('TEMPO Wind');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
  const summaries = page.locator('.dispatch-result-summary');
  await expect(summaries).toHaveCount(4);
  await expect(page.locator('.dispatch-result').nth(1)).toBeHidden();
  await summaries.nth(1).click();
  await expect(page.locator('.dispatch-result').nth(1)).toBeVisible();
  await summaries.nth(1).click();
  await expect(page.locator('.dispatch-result').nth(1)).toBeHidden();
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#to-wind-dir').fill('250');
  await page.locator('#to-wind-spd').fill('7');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await cards.nth(0).locator('[data-field="useTaf"]').check();
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-verify')).toBeEnabled();
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#to-wind-dir')).toHaveValue('250');
  await expect(page.locator('#to-wind-spd')).toHaveValue('7');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESSA');
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('8');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toHaveText('TAF');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await page.locator('#ldg-oat').fill('16');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  const incompleteApplied = await page.evaluate(() => BeechcraftApp.results.populateWeatherFromMetar('ESSA 021000Z 02008KT Q1013', 'ldg'));
  expect(incompleteApplied).toBe(false);
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  await page.locator('#ldg-wind-spd').fill('-2');
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('8');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.locator('#dispatch-verify').click();
  await cards.nth(1).locator('[data-field="mass"]').fill('11000');
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('8');
  tafUnavailable = true;
  await cards.nth(1).locator('[data-update-taf]').click();
  await expect(cards.nth(1).locator('.dispatch-taf-error')).toContainText('TAF unavailable');
  await cards.nth(1).locator('[data-field="mass"]').fill('11500');
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('TAF unavailable');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('8');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('performance_form_state_v2_BE20') || '{}').__landingTafIcao)).toBe('ESSA');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return /metar/i.test(`${url.hostname}${url.pathname}`) && !url.pathname.endsWith('.js') ? route.abort() : route.fallback();
  });
  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESSA');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  await page.locator('#ldg-wind-spd').fill('8');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toHaveCount(0);
});

test('TAF departure clears wind from a different airport', catalog(
  'Verified ESSA TAF departure after wind at another airport.',
  'Old wind and metadata are cleared, and manually entered wind restores calculation.',
  'Prevent forecast and unrelated observed wind from being transferred to take-off.'), async ({ page, context }) => {
  await stubMetarRequests(context);
  await page.route('**/taf.txt?*', (route) => route.fulfill({ body: forecast(new URL(route.request().url()).searchParams.get('icao')) }));
  await openApp(page, 'SE-LTL');
  await chooseAirport(page, 'to', 'EFHK', '22R');
  await page.evaluate(() => BeechcraftApp.results.populateWeatherFromMetar(`EFHK ${new Date().toISOString().slice(8, 10)}${new Date().toISOString().slice(11, 13)}${new Date().toISOString().slice(14, 16)}Z 09010G20KT 10/05 Q1013`, 'to'));
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  await cards.nth(0).locator('[data-field="useTaf"]').check();
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-verify')).toBeEnabled();
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
  await expect(page.locator('#to-wind-dir')).toHaveValue('');
  await expect(page.locator('#to-wind-spd')).toHaveValue('');
  await expect(page.locator('#to-wind-spd')).not.toHaveAttribute('data-metar-gust');
  await expect(page.locator('#to-wind-spd')).not.toHaveAttribute('data-variable-wind');
  await expect(page.locator('#max-to-mass-card')).toHaveClass(/is-missing-data/);
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.locator('#to-wind-dir').fill('090');
  await page.locator('#to-wind-spd').fill('10');
  await expect(page.locator('#max-to-mass-card')).not.toHaveClass(/is-missing-data/);
});

test('fresh METAR and airport changes clear the Landing TAF wind source', catalog(
  'A tagged Landing forecast followed by a complete METAR and then a destination ICAO change.',
  'Successful observed weather and changing airports both remove the TAF source badge.',
  'Keep the displayed Landing wind source aligned with its provenance.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  await page.evaluate(async () => (await import('/js/metar-weather.js')).setLandingTafSource('ESSA'));
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  const applied = await page.evaluate(() =>
    BeechcraftApp.results.populateWeatherFromMetar('ESSA 021000Z 02008KT 15/10 Q1013', 'ldg'));
  expect(applied).toBe(true);
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toHaveCount(0);

  await page.evaluate(async () => (await import('/js/metar-weather.js')).setLandingTafSource('ESSA'));
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toBeVisible();
  await page.locator('#ldg-airport-icao').fill('ESGG');
  await expect(page.locator('label[for="ldg-wind-spd"] [data-taf-source]')).toHaveCount(0);
});

test('bundled presets load airport codes and individually saved times', catalog('A bundled central preset with UTC flight times.', 'The read-only preset loads all four locations and times without transferring them.', 'Verify central preset loading.'), async ({ page }) => {
  await page.route('**/data/dispatch-presets.json', (route) => route.fulfill({ json: { version: 1, presets: [{ name: 'CENTRAL', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESPA', alternate2: '', etd: '10:00', etaDestination: '11:20', etaAlternate1: '12:30', etaAlternate2: '12:45', destinationTriptime: '00:20', alternate1Triptime: '00:25', alternate2Triptime: '01:30' }] } }));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await loadPreset(page, 'CENTRAL');
  await expectTafOnlyAlternates(page);
  const cards = page.locator('.dispatch-card');
  for (const [index, time] of ['10:00', '11:20', '12:30', '12:45'].entries()) await expect(cards.nth(index).locator('[data-field="time"]')).toHaveValue(time);
  await cards.nth(0).locator('[data-field="time"]').fill('09:00');
  for (const [index, time] of ['10:20', '11:30', '11:45'].entries()) await expect(cards.nth(index + 1).locator('[data-field="time"]')).toHaveValue(time);
  await cards.nth(1).locator('[data-field="time"]').fill('12:00');
  await cards.nth(0).locator('[data-field="time"]').fill('08:00');
  for (const [index, time] of ['12:00', '13:10', '13:25'].entries()) await expect(cards.nth(index + 1).locator('[data-field="time"]')).toHaveValue(time);
  await expect(cards.nth(1).locator('[data-field="icao"]')).toHaveValue('ESGG');
  await expect(page.getByRole('button', { name: 'Edit CENTRAL' })).toHaveCount(0);
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
});

test('preset search finds central and local names and loads the selection', catalog('Central JON11/13 and JON12/14 presets plus a locally saved LOCAL13 preset.', 'Substring search finds both sources and selection immediately loads the chosen preset.', 'Verify searchable preset selection without transferring flight inputs.'), async ({ page }) => {
  await page.route('**/data/dispatch-presets.json', (route) => route.fulfill({ json: { version: 1, presets: [
    { name: 'JON11/13', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESPA' },
    { name: 'JON12/14', departure: 'ESGG', destination: 'ESPA', alternate1: 'ESSA' },
  ] } }));
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => localStorage.setItem('dispatch_presets_v1', JSON.stringify([
    { name: 'LOCAL13', departure: 'ESPA', destination: 'ESSA', alternate1: 'ESGG' },
  ])));
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const search = page.getByRole('combobox', { name: 'Search presets' });
  await search.fill('13');
  await expect(page.getByRole('option', { name: 'JON11/13 · CENTRAL' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'LOCAL13 · LOCAL' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'JON12/14 · CENTRAL' })).toHaveCount(0);
  await page.getByRole('option', { name: 'JON11/13 · CENTRAL' }).click();
  await expect(page.getByRole('button', { name: 'Overwrite with current airports' })).toHaveCount(0);
  const cards = page.locator('.dispatch-card');
  await expect(cards.nth(0).locator('[data-field="icao"]')).toHaveValue('ESSA');
  await expect(cards.nth(1).locator('[data-field="icao"]')).toHaveValue('ESGG');
  await search.fill('local13');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(cards.nth(0).locator('[data-field="icao"]')).toHaveValue('ESPA');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
  await search.fill('no-such-preset');
  await expect(page.getByText('No matching presets')).toBeVisible();
  await search.press('Escape');
  await expect(page.locator('#dispatch-preset-search-results')).toBeHidden();
});

test('a local preset can be edited through search without loading it', catalog('A stored local preset and different current Dispatch airports.', 'Editing the searched preset does not replace Dispatch inputs; the updated preset persists.', 'Verify local preset management through search.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => localStorage.setItem('dispatch_presets_v1', JSON.stringify([
    { name: 'LOCAL', departure: 'ESPA', destination: 'ESSA', alternate1: 'ESGG' },
  ])));
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  const search = page.getByRole('combobox', { name: 'Search presets' });
  await search.fill('local');
  await page.getByRole('button', { name: 'Edit LOCAL' }).click();
  const editor = page.locator('#dispatch-preset-editor');
  await editor.getByLabel('Departure ICAO').fill('ESSA');
  await editor.getByLabel('Alternate 1 ICAO').fill('ESSA');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  await expect(cards.nth(0).locator('[data-field="icao"]')).toHaveValue('ESSA');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dispatch_presets_v1')));
  expect(saved[0]).toMatchObject({ name: 'LOCAL', departure: 'ESSA', destination: 'ESSA', alternate1: 'ESSA' });
});

test('local presets allow trip time or ETA independently for each arrival', catalog('A local preset with departure at 09:00, trip times for Destination and Alternate 1, and an explicit Alternate 2 ETA.', 'Saving, editing and reloading preserve the chosen modes; changing ETD updates the resulting arrivals.', 'Verify editable preset trip times and ETA precedence.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 4; index += 1) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  await cards.nth(0).locator('[data-field="time"]').fill('09:00');
  await page.getByRole('button', { name: 'Save Preset' }).click();
  const editor = page.locator('#dispatch-preset-editor');
  await editor.getByLabel('Preset name').fill('trip');
  await editor.getByRole('group', { name: 'Destination time' }).getByLabel('Trip time', { exact: true }).check();
  await editor.getByLabel('Destination trip time').fill('00:35');
  await editor.getByRole('group', { name: 'Alternate 1 time' }).getByLabel('Trip time', { exact: true }).check();
  await editor.getByLabel('Alternate 1 trip time').fill('00:25');
  await editor.getByLabel('Alternate 2 ETA').fill('11:15');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dispatch_presets_v1'))[0]);
  expect(saved).toMatchObject({ destinationTriptime: '00:35', alternate1Triptime: '00:25', etaDestination: '', etaAlternate1: '', etaAlternate2: '11:15' });
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search presets' }).fill('TRIP');
  await page.getByRole('button', { name: 'Edit TRIP' }).click();
  await expect(editor.getByRole('group', { name: 'Destination time' }).getByLabel('Trip time', { exact: true })).toBeChecked();
  await expect(editor.getByLabel('Destination trip time')).toHaveValue('00:35');
  await expect(editor.getByRole('group', { name: 'Alternate 2 time' }).getByLabel('ETA', { exact: true })).toBeChecked();
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await loadPreset(page, 'TRIP');
  const times = page.locator('.dispatch-card [data-field="time"]');
  for (const [index, time] of ['09:00', '09:35', '10:00', '11:15'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await times.nth(0).fill('10:00');
  for (const [index, time] of ['10:00', '10:35', '11:00', '12:15'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await page.getByRole('combobox', { name: 'Search presets' }).fill('TRIP');
  await page.getByRole('button', { name: 'Edit TRIP' }).click();
  await editor.getByRole('group', { name: 'Destination time' }).getByLabel('ETA', { exact: true }).check();
  await editor.getByLabel('Destination ETA').fill('11:10');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  const updated = await page.evaluate(() => JSON.parse(localStorage.getItem('dispatch_presets_v1'))[0]);
  expect(updated).toMatchObject({ destinationTriptime: '00:35', etaDestination: '11:10' });
  await loadPreset(page, 'TRIP');
  await expect(times.nth(1)).toHaveValue('11:10');
});

test('bundled trip times follow ETD and destination until an ETA is edited', catalog('A bundled preset with distinct trip times and no explicit arrival times.', 'Arrival defaults use the configured durations, survive reload, and stop updating individually when edited.', 'Verify reusable trip-time presets.'), async ({ page }) => {
  await page.route('**/data/dispatch-presets.json', (route) => route.fulfill({ json: { version: 1, presets: [{
    name: 'TRIP', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESPA', alternate2: 'ESSA', etd: '09:00',
    destinationTriptime: '00:35', alternate1Triptime: '00:25', alternate2Triptime: '01:30',
  }] } }));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await loadPreset(page, 'TRIP');
  const times = page.locator('.dispatch-card [data-field="time"]');
  for (const [index, time] of ['09:00', '09:35', '10:00', '11:05'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await times.nth(0).fill('10:00');
  for (const [index, time] of ['10:00', '10:35', '11:00', '12:05'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await times.nth(0).fill('23:50');
  for (const [index, time] of ['23:50', '00:25', '00:50', '01:55'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await times.nth(0).fill('11:00');
  for (const [index, time] of ['11:00', '11:35', '12:00', '13:05'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await times.nth(1).fill('11:10');
  await expect(times.nth(2)).toHaveValue('11:35');
  await expect(times.nth(3)).toHaveValue('12:40');
  await times.nth(2).fill('13:15');
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await times.nth(1).fill('12:00');
  await expect(times.nth(2)).toHaveValue('13:15');
  await expect(times.nth(3)).toHaveValue('13:30');
});

test('a preset with explicit ETAs shifts them when departure changes', catalog('A preset with 04:30 ETD and explicit 05:00 and 05:30 ETAs.', 'Changing ETD shifts the loaded schedule by the same amount, while a manually edited ETA stays fixed.', 'Verify ETD updates for existing timed presets.'), async ({ page }) => {
  await page.route('**/data/dispatch-presets.json', (route) => route.fulfill({ json: { version: 1, presets: [{
    name: 'SCHEDULE', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESPA', alternate2: 'ESSA',
    etd: '04:30', etaDestination: '05:00', etaAlternate1: '05:30', etaAlternate2: '05:30',
  }] } }));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await loadPreset(page, 'SCHEDULE');
  const times = page.locator('.dispatch-card [data-field="time"]');
  await times.nth(0).fill('06:00');
  for (const [index, time] of ['06:00', '06:30', '07:00', '07:00'].entries()) await expect(times.nth(index)).toHaveValue(time);
  await times.nth(1).fill('08:15');
  await times.nth(0).fill('07:00');
  for (const [index, time] of ['07:00', '08:15', '08:45', '08:45'].entries()) await expect(times.nth(index)).toHaveValue(time);
});

for (const icao of ['ESNU', 'ESPA']) for (const registration of ['SE-LTL', 'SE-MHU', 'SE-RIJ']) {
  test(`${icao} ${registration} works in Dispatch with valid manual weather`, catalog('ESNU or ESPA with 140Â°/8 kt, 15Â°C and QNH 1013.', 'Departure and both landing cases calculate for the airport.', 'Check Dispatch airport handling against the flight pages.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const cards = page.locator('.dispatch-card');
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
      await card.locator('[data-field="icao"]').fill(icao);
      await card.locator('[data-field="mass"]').fill(registration === 'SE-RIJ' ? (index ? '16000' : '17000') : registration === 'SE-MHU' ? '15000' : '12000');
      await card.locator('[data-field="rwcc"]').selectOption('6');
      await setDispatchWeather(page, card, { windDir: '140', windSpeed: '8', oat: '15', qnh: '1013' });
    }
    await page.locator('#dispatch-update').click();
    await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
    await expect(page.locator('.dispatch-result').nth(1)).toContainText('No wind: RWY');
  });
}

test.beforeEach(async ({ context, request, page }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
  await page.route('**/taf.txt?*', (route) => route.fulfill({
    body: forecast(new URL(route.request().url()).searchParams.get('icao')),
  }));
});

test('variable METAR wind uses the same weather as the flight pages', catalog('ESNU and ESPA reports with VRB02KT and otherwise complete weather.', 'Flight-page performance input retains zero degrees; wind checks use runway-relative VRB and Dispatch can transfer it.', 'Verify variable wind behavior and transfer.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const now = new Date();
  const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({
      body: forecast(icao, '000', '2'),
    });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      return route.fulfill({ status: 200, body: `${icao} ${time}Z VRB02KT 9999 BKN009 01/01 Q1011` });
    }
    return route.fallback();
  });
  await chooseAirport(page, 'to', 'ESNU', '14');
  await expect(page.locator('#to-wind-dir')).toHaveValue('0');
  await expect(page.locator('#to-wind-spd')).toHaveValue('2');
  await expect(page.locator('#to-oat')).toHaveValue('1');
  await expect(page.locator('#to-qnh')).toHaveValue('1011');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await chooseAirport(page, 'ldg', 'ESNU', '14');
  for (const [field, value] of Object.entries({ 'wind-dir': '0', 'wind-spd': '2', oat: '1', qnh: '1011' })) {
    await expect(page.locator(`#ldg-${field}`)).toHaveValue(value);
  }
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (const [index, icao] of ['ESNU', 'ESPA', 'ESNU'].entries()) {
    if (index < 2) await cards.nth(index).locator('[data-field="useMetar"]').check();
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill(icao);
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-result').nth(0)).toContainText(/Weather source: METAR.*ESNU/);
  await expect(page.locator('.dispatch-result').nth(1)).toContainText(/Weather source: METAR.*ESPA/);
  await expect(page.locator('.dispatch-result').nth(0)).not.toContainText('enter weather manually');
  await expect(page.locator('.dispatch-result').nth(1)).not.toContainText('enter weather manually');
  for (const [field, value] of Object.entries({ windDir: '0', windSpeed: '2', oat: '1', qnh: '1011' })) {
    await expect(cards.nth(0).locator(`[data-field="${field}"]`)).toHaveValue(value);
  }
  await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#to-metar-display')).toContainText('ESNU');
  await expect(page.locator('#ldg-metar-display')).toContainText('ESPA');
  const expectedVariableDirection = await page.evaluate(() =>
    (BeechcraftApp.airports.getRunwayHeading(BeechcraftApp.airports.getSelectedAirportRecord('ldg')) + 135) % 360);
  await expect(page.locator('#ldg-wind-dir')).toHaveValue(String(expectedVariableDirection));
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('2');
  await expect(page.locator('#ldg-wind-spd')).toHaveAttribute('data-variable-wind', 'true');
  await expect(page.locator('#res-ldg-hwtw-kpi')).toHaveText('-1');
  await expect(page.locator('#res-ldg-xw-kpi')).toHaveText('1');
});

test('Dispatch rejects a METAR missing any required weather field', catalog(
  'A complete METAR followed by reports missing temperature, QNH or wind.',
  'Each incomplete report is rejected instead of inheriting the missing value from earlier weather.',
  'Prevent stale weather from making an incomplete METAR usable.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const now = new Date();
  const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
  let conditions = '02008KT 9999 01/01 Q1011';
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      return route.fulfill({ status: 200, body: `${icao} ${time}Z ${conditions}` });
    }
    return route.fallback();
  });
  await chooseAirport(page, 'to', 'ESNU', '14');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESNU');
  }
  await page.locator('#dispatch-update').click();
  await expect(cards.nth(0).locator('[data-field="oat"]')).toHaveValue('1');
  for (const incomplete of ['18006KT 9999 ///// Q1008', '18006KT 9999 02/01 /////', '///// 9999 02/01 Q1008', '/////KT 9999 02/01 Q1008 BECMG 27020KT']) {
    conditions = incomplete;
    await page.locator('#dispatch-update').click();
    await expect(cards.nth(0).locator('.metar-display-line')).toContainText('METAR weather incomplete');
    await expect(page.locator('.dispatch-result').first()).toContainText('METAR weather incomplete');
    await expect(page.locator('#dispatch-verify')).toBeDisabled();
  }
});

test('Dispatch keeps the prior airport METAR red in manual mode', catalog(
  'ESSA METAR followed by an ESGG ICAO change and manual weather selection.',
  'The retained ESSA report is red while manual weather remains editable.',
  'Make a report from another airport visibly distinct.'), async ({ page, context }) => {
  await stubMetarRequests(context);
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const card = page.locator('.dispatch-card').first();
  await card.locator('[data-field="rwcc"]').selectOption('6');
  await card.locator('[data-field="icao"]').fill('ESSA');
  await card.locator('[data-update-metar]').click();
  await expect(card.locator('.metar-display-line')).toContainText('ESSA');
  await card.locator('[data-field="icao"]').fill('ESGG');
  await card.locator('[data-field="useManual"]').check();
  await expect(card.locator('[data-field="oat"]')).toBeEditable();
  await expect(card.locator('.metar-display-line')).toContainText('ESSA');
  await expect(card.locator('.metar-display-line')).toHaveCSS('color', 'rgb(248, 81, 73)');
});

test('Dispatch calculates manual weather independently and invalidates on edits', catalog('Three ESSA locations, manual weather and BE20 setup.', 'Both landing cases are shown, live pages remain unchanged and edits invalidate results.', 'Verify Dispatch isolation and recalculation.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    const card = cards.nth(index);
    await card.locator('[data-field="rwcc"]').selectOption('6');
    await card.locator('[data-field="icao"]').fill('ESSA');
    await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' });
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
  await expect(page.locator('.dispatch-result').nth(0)).toContainText('EM Return');
  await expect(page.locator('.dispatch-result').nth(0)).not.toContainText('Full runway LDA or data unavailable');
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('Probable wind:');
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('No wind:');
  const before = await page.locator('.dispatch-result').nth(1).textContent();
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await page.locator('#to-oat').fill('12');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(page.locator('.dispatch-result').nth(1)).toHaveText(before);
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-result').nth(1)).toHaveText(before);
  await cards.nth(0).locator('[data-field="mass"]').fill('12000');
  await expect(page.locator('.dispatch-result').nth(1)).toHaveText('Destination: Not calculated');
});

for (const registration of ['SE-LTL', 'SE-RIJ']) {
  test(`${registration} rejects manual destination QNH outside 900–1100`, catalog('Three ESSA locations with missing, nonpositive and out-of-range destination QNH, then 1013.', 'Invalid QNH is reported without a landing distance and correction restores the result.', 'Prevent invalid pressure reaching landing calculations.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const cards = page.locator('.dispatch-card');
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
      await card.locator('[data-field="rwcc"]').selectOption('6');
      await card.locator('[data-field="icao"]').fill('ESSA');
      await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' });
    }
    if (registration === 'SE-RIJ') await cards.nth(0).locator('[data-field="mass"]').fill('17000');
    const qnh = cards.nth(1).locator('[data-field="qnh"]');
    for (const invalid of ['0', '-1', '', '899', '1101']) {
      await qnh.fill(invalid);
      await page.locator('#dispatch-update').click();
      await expect(page.locator('.dispatch-result').nth(1)).toContainText(/QNH/);
      await expect(page.locator('.dispatch-result').nth(1)).not.toContainText('Landing distance / LDA');
      await expect(page.locator('#dispatch-verify')).toBeDisabled();
      if (invalid === '-1') {
        await page.reload();
        await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
        await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
        await expect(qnh).toHaveValue('-1');
        await page.locator('#dispatch-update').click();
        await expect(page.locator('.dispatch-result').nth(1)).toContainText(/QNH/);
        await expect(page.locator('#dispatch-verify')).toBeDisabled();
      }
    }
    await qnh.fill('1013');
    await page.locator('#dispatch-update').click();
    await expect(page.locator('.dispatch-result').nth(1)).toContainText('Landing distance / LDA');
  });
}

test('Dispatch evaluators reject invalid programmatic QNH before calculation', catalog(
  'Direct workbook and C56X landing evaluations with zero, negative and missing QNH.',
  'Each evaluation returns unavailable QNH input without accessing workbook data.',
  'Keep validation independent of browser input constraints.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const outcomes = await page.evaluate(async () => {
    const { evaluateDispatchWorkbook, evaluateDispatchC56x } = await import('/js/dispatch-ui.js');
    const airport = { RWY: '01L' };
    const workbook = { setValues() { throw new Error('Workbook must not be used'); } };
    return ['', '0', '-1', '899', '1101'].flatMap((qnh) => {
      const location = { kind: 'arrival', setup: { rwcc: '6', flaps: 'DOWN', mass: '12000' },
        weather: { qnh, oat: '15', windDir: '20', windSpeed: '8' } };
      return [evaluateDispatchWorkbook(workbook, location, airport), evaluateDispatchC56x(location, airport)];
    });
  });
  for (const result of outcomes) {
    expect(result.checks).toHaveLength(1);
    expect(result.checks[0].detail).toMatch(/QNH/);
    expect(result.distance).toBeUndefined();
  }
});

test('flight pages remain accessible before Dispatch is used', catalog('Fresh BE20 session without Dispatch calculations.', 'Landing and Take-off remain accessible and editable.', 'Preserve independent flight-page access.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await expect(page.locator('#page-landing')).toBeVisible();
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#page-takeoff')).toBeVisible();
  await expect(page.locator('#to-airport-icao')).toBeEditable();
});

test('Dispatch automatically calculates entered airports and recalculates edits without transferring', catalog('Enter one airport, then complete required locations and change weather.', 'Each completed airport calculates automatically, edits trigger a fresh weather request and disable verification until recalculated, and flight inputs remain unchanged.', 'Verify automatic calculation and the verification boundary.'), async ({ page, context }) => {
  const requests = [];
  await stubMetarRequests(context, (icao) => requests.push(icao));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
  await cards.nth(0).locator('[data-field="icao"]').fill('ESSA');
  await expect(page.locator('.dispatch-result').nth(0)).toContainText('Departure passes', { timeout: 30000 });
  await expect(cards.nth(0).locator('.metar-display-line')).toContainText('ESSA');
  await expect(cards.nth(0).locator('.metar-display-line')).toHaveCSS('color', 'rgb(63, 185, 80)');
  await expect(cards.nth(0).locator('[data-field="windSpeed"]')).toHaveValue('8');
  await expect(cards.nth(0).locator('[data-field="windSpeed"]')).toHaveAttribute('readonly');
  const beforeRefresh = requests.length;
  await cards.nth(0).getByRole('button', { name: 'Update', exact: true }).click();
  await expect.poll(() => requests.length).toBeGreaterThan(beforeRefresh);
  await expect(page.locator('.dispatch-result').nth(0)).toContainText('Departure passes', { timeout: 30000 });
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('Not entered');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await cards.nth(1).locator('[data-field="useMetar"]').check();
  await cards.nth(1).locator('[data-field="icao"]').fill('ESSA');
  await cards.nth(2).locator('[data-field="icao"]').fill('ESSA');
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  const beforeEdit = requests.length;
  await cards.nth(0).locator('[data-field="mass"]').fill('12000');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  expect(requests.length).toBeGreaterThan(beforeEdit);
  await cards.nth(1).locator('[data-field="useManual"]').check();
  await cards.nth(1).locator('[data-field="oat"]').fill('10');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('Destination passes');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
});

test('Dispatch shows missing inputs without opening an incomplete result', catalog(
  'Enter ESSA as the departure, clear its default mass and select RCC 6.',
  'The departure summary identifies the missing mass, the result shows a Missing input card, and clicking the summary does not expand it.',
  'Make incomplete performance results visibly unavailable and prevent users from opening them as calculated assessments.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const departure = page.locator('.dispatch-card').first();
  await departure.locator('[data-field="icao"]').fill('ESSA');
  await departure.locator('[data-field="rwcc"]').selectOption('6');
  await departure.locator('[data-field="mass"]').fill('');

  await page.locator('#dispatch-update').click();

  const summary = page.locator('.dispatch-result-summary').first();
  const result = page.locator('.dispatch-result').first();
  const missingInput = result.locator('.dispatch-kpi-missing');
  await expect(summary).toHaveAttribute('data-missing-input', '');
  await expect(summary).toContainText('mass');
  await expect(summary).not.toContainText('Missing —');
  await expect(missingInput).toContainText('Missing input');
  await expect(missingInput).toContainText('mass');
  await expect(missingInput).toHaveAttribute('data-status', 'unavailable');
  await expect(result).toBeHidden();

  await summary.click();

  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(result).toBeHidden();
});

test('a failed METAR refresh stays unavailable on automatic recalculation', catalog('A valid METAR is followed by a failed refresh and a setup edit.', 'Dispatch shows the manual-weather prompt and does not reuse the previous cached report.', 'Prevent a failed refresh being masked by automatic calculations.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  let unavailable = false;
  let requests = 0;
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      requests += 1;
      if (unavailable) return route.fulfill({ status: 503, body: 'Unavailable' });
      const now = new Date();
      const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
      return route.fulfill({ status: 200, body: `${icao} ${time}Z 02008KT 15/10 Q1013` });
    }
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const card = page.locator('.dispatch-card').first();
  await card.locator('[data-field="rwcc"]').selectOption('6');
  await card.locator('[data-field="icao"]').fill('ESSA');
  await expect(page.locator('.dispatch-result').first()).toContainText('Departure passes');
  unavailable = true;
  await card.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(card.locator('.metar-display-line')).toContainText('enter weather manually');
  await expect(card.locator('.metar-display-line')).toHaveCSS('color', 'rgb(248, 81, 73)');
  const afterFailure = requests;
  await card.locator('[data-field="mass"]').fill('12000');
  await expect.poll(() => requests).toBeGreaterThan(afterFailure);
  await expect(page.locator('.dispatch-result').first()).toContainText('enter weather manually');
});

for (const registration of ['SE-LTL', 'SE-MHU', 'SE-RIJ']) {
  test(`${registration} transfers only verified Dispatch values and reloads the verified landing choices`, catalog('Four passing manual-weather Dispatch locations with distinct weather and mass.', 'Verification transfers the selected runways and setup; later Dispatch edits do not change landing selections.', 'Verify the transfer boundary and independent landing snapshots.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const cards = page.locator('.dispatch-card');
    const verify = page.locator('#dispatch-verify');
    await expect(verify).toBeDisabled();
    const masses = registration === 'SE-RIJ' ? ['17000', '16000', '15500', '15000']
      : registration === 'SE-MHU' ? ['15000', '14500', '14000', '13500'] : ['12024', '11524', '11024', '10524'];
    const flightMasses = masses.map((mass) => String(Math.ceil(Number(mass) / 50) * 50));
    for (let index = 0; index < 4; index += 1) {
      const card = cards.nth(index);
      await card.locator('[data-field="icao"]').fill(index === 2 ? 'ESPA' : index === 3 ? 'ESGG' : 'ESSA');
      await card.locator('[data-field="mass"]').fill(masses[index]);
      await card.locator('[data-field="rwcc"]').selectOption('5');
      const weather = { windDir: '020', windSpeed: '8', oat: String(10 + index), qnh: String(1010 + index) };
      if (index === 2) {
        await card.locator('[data-field="useManual"]').check();
        for (const [field, value] of Object.entries(weather)) await card.locator(`[data-field="${field}"]`).fill(value);
      } else await setDispatchWeather(page, card, weather);
    }
    await page.route('**/taf.txt?*', (route) => new URL(route.request().url()).searchParams.get('icao') === 'ESPA'
      ? route.abort() : route.fallback());
    if (registration === 'SE-LTL') await cards.nth(0).locator('[data-field="flaps"]').selectOption('APP');
    if (registration === 'SE-MHU') await cards.nth(0).locator('[data-field="technique"]').selectOption('Rolling take off');
    if (registration === 'SE-RIJ') {
      await cards.nth(0).locator('[data-field="reversers"]').selectOption('INOP');
      await cards.nth(0).locator('[data-field="deice"]').selectOption('YES');
      await cards.nth(1).locator('[data-field="reversers"]').selectOption('INOP');
    }
    await page.locator('#dispatch-update').click();
    await expect(verify).toBeEnabled();
    const speedRow = page.locator('.dispatch-result').first().locator('.runway-exceedance-card').filter({ hasText: 'V1 / VR / V2' }).first();
    await expect(speedRow.locator('strong')).toHaveText(/^\d+ \/ \d+ \/ \d+(?: kt)?$/);
    await expect(page.locator('#to-airport-icao')).toHaveValue('');
    await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
    const departureRunway = (await page.locator('.dispatch-result').nth(0).locator('strong').first().textContent()).match(/RWY (\S+)/)[1];
    const destinationRunway = (await page.locator('.dispatch-result').nth(1).locator('strong').first().textContent()).match(/RWY (\S+)/)[1];
    await verify.click();
    await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
    await expect(page.locator('#to-airport-rwy')).toHaveValue(departureRunway);
    await expect(page.locator('#to-mass')).toHaveValue(flightMasses[0]);
    await expect(page.locator('#to-rwcc')).toHaveValue('5');
    if (registration === 'SE-LTL') await expect(page.locator('#to-flaps')).toHaveValue('APP');
    if (registration === 'SE-MHU') await expect(page.locator('#to-technique')).toHaveValue('Rolling take off');
    if (registration === 'SE-RIJ') {
      await expect(page.locator('#to-reversers')).toHaveValue('INOP');
      await expect(page.locator('#to-deice')).toHaveValue('YES');
    }
    await expect(page.locator('#to-oat')).toHaveValue('10');
    await page.getByRole('button', { name: 'Landing', exact: true }).click();
    await expect(page.locator('#ldg-airport-rwy')).toHaveValue(destinationRunway);
    await expect(page.getByRole('radio', { name: 'Destination (ESSA)' })).toBeChecked();
    await expect(page.locator('#ldg-mass')).toHaveValue(flightMasses[1]);
    await expect(page.locator('#ldg-rwcc')).toHaveValue('5');
    if (registration === 'SE-RIJ') await expect(page.locator('#ldg-reversers')).toHaveValue('INOP');
    await expect(page.locator('#ldg-oat')).toHaveValue('11');
    await page.getByRole('radio', { name: 'Alternate 1 (ESPA)' }).check();
    await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESPA');
    await expect(page.locator('#ldg-mass')).toHaveValue(flightMasses[2]);
    await expect(page.locator('#ldg-oat')).toHaveValue('12');
    await expect(page.locator('#ldg-oat')).toHaveCSS('color', 'rgb(210, 153, 34)');
    await page.locator('#ldg-oat').fill('22');
    await page.getByRole('radio', { name: 'Alternate 2 (ESGG)' }).check();
    await expect(page.locator('#ldg-mass')).toHaveValue(flightMasses[3]);
    await expect(page.locator('#ldg-oat')).toHaveValue('13');
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    await expect(verify).toHaveAttribute('aria-pressed', 'true');
    await expect(cards.nth(1).locator('[data-field="oat"]')).toBeDisabled();
    await verify.click();
    await cards.nth(1).locator('[data-field="oat"]').fill('25');
    await expect(verify).toBeDisabled();
    await page.getByRole('button', { name: 'Landing', exact: true }).click();
    await page.getByRole('radio', { name: 'Destination (ESSA)' }).check();
    await expect(page.locator('#ldg-oat')).toHaveValue('11');
    await page.getByRole('radio', { name: 'Alternate 1 (ESPA)' }).check();
    await expect(page.locator('#ldg-oat')).toHaveValue('12');
    if (registration === 'SE-LTL') {
      await page.reload();
      await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
      await page.getByRole('button', { name: 'Landing', exact: true }).click();
      await expect(page.getByRole('radio', { name: 'Alternate 1 (ESPA)' })).toBeChecked();
      await page.getByRole('radio', { name: 'Destination (ESSA)' }).check();
      await expect(page.locator('#ldg-oat')).toHaveValue('11');
    }
  });
}

test('verification locks Dispatch and opens Take-off after one second', catalog('Three passing manual-weather Dispatch locations.', 'Verification transfers immediately, locks Dispatch across reloads, and opens Take-off after one second; unlocking or navigating cancels a pending switch.', 'Verify the Dispatch lock and delayed navigation.'), async ({ page }) => {
  const clockStart = Date.now() + 60_000;
  await page.clock.install({ time: new Date(clockStart) });
  await page.clock.pauseAt(new Date(clockStart));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    const card = cards.nth(index);
    await card.locator('[data-field="rwcc"]').selectOption('6');
    await card.locator('[data-field="icao"]').fill('ESSA');
    await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' });
  }
  await page.locator('#dispatch-update').click();
  const verify = page.locator('#dispatch-verify');
  await expect(verify).toBeEnabled();
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await expect(verify).toHaveCSS('background-color', 'rgb(35, 134, 54)');
  await expect(page.locator('#dispatch-lock-message')).toContainText('locked');
  await expect(cards.first().locator('[data-field="icao"]')).toBeDisabled();
  await expect(page.locator('#dispatch-preset-search')).toBeDisabled();
  await expect(page.locator('#dispatch-update')).toBeDisabled();
  await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
  await page.clock.fastForward(300);
  await verify.click();
  await page.clock.fastForward(800);
  await expect(page.locator('#page-dispatch')).toBeVisible();
  await verify.click();
  await page.clock.fastForward(999);
  await expect(page.locator('#page-dispatch')).toBeVisible();
  await page.clock.fastForward(1);
  await expect(page.locator('#page-takeoff')).toBeVisible();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await verify.click();
  await expect(cards.first().locator('[data-field="icao"]')).toBeEnabled();
  await verify.click();
  await page.getByRole('button', { name: 'Landing', exact: true }).click();
  await page.clock.fastForward(1100);
  await expect(page.locator('#page-landing')).toBeVisible();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await expect(cards.first().locator('[data-field="icao"]')).toBeDisabled();
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'false');
  await expect(cards.first().locator('[data-field="icao"]')).toBeEnabled();
  await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
});

test('expired weather stays visible and leaves verified Dispatch unlockable', catalog('Verified locations using METAR and TAF that later expire.', 'Expired METAR and TAF are red, results remain visible, and the verified button can still unlock Dispatch.', 'Keep existing calculations visible while identifying expired weather.'), async ({ page, context }) => {
  await stubMetarRequests(context);
  await openApp(page, 'SE-LTL');
  // Pin the browser clock slightly ahead of the live METAR timestamp. The test
  // can then advance deterministically beyond weather expiry without trying to
  // pause at a host time that may already be behind the page clock.
  await page.clock.install({ time: new Date(Date.now() + 60_000) });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    if (index < 2) await cards.nth(index).locator('[data-field="useMetar"]').check();
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  await page.locator('#dispatch-update').click();
  const verify = page.locator('#dispatch-verify');
  await expect(verify).toBeEnabled();
  await verify.click();
  await page.clock.fastForward(25 * 60 * 60 * 1000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await expect(verify).toBeEnabled();
  await expect(page.locator('#dispatch-status')).toContainText('Weather has expired');
  await expect(cards.first().locator('.metar-display-line')).toHaveCSS('color', 'rgb(248, 81, 73)');
  await expect(cards.nth(2).locator('.dispatch-taf-display')).toHaveCSS('color', 'rgb(248, 81, 73)');
  await expect(page.locator('.dispatch-result-summary').first()).toContainText('Pass');
  await verify.click();
  await expect(cards.first().locator('[data-field="icao"]')).toBeEnabled();
  await expect(verify).toBeDisabled();
});

test('a pending flight-page METAR cannot overwrite a verified transfer', catalog('An in-flight airport METAR request is delayed while manual Dispatch calculations are verified.', 'The late response does not replace the transferred weather or METAR display.', 'Protect verified transfers from older asynchronous weather responses.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  let release;
  let started;
  const pending = new Promise((resolve) => { release = resolve; });
  const requestStarted = new Promise((resolve) => { started = resolve; });
  let requestCount = 0;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (/metar/i.test(`${url.hostname}${url.pathname}`) && (url.searchParams.get('icao') || url.searchParams.get('ids'))) {
      requestCount += 1;
      started();
      await pending;
      const now = new Date();
      const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
      return route.fulfill({ status: 200, body: `ESSA ${time}Z 02008KT 02/01 Q1011` });
    }
    return route.fallback();
  });
  await page.locator('#to-airport-icao').fill('ESSA');
  await requestStarted;
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    const card = cards.nth(index);
    await card.locator('[data-field="rwcc"]').selectOption('6');
    await card.locator('[data-field="icao"]').fill('ESSA');
    await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' });
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-verify')).toBeEnabled();
  await page.locator('#dispatch-verify').click();
  release();
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').filter((entry) => entry.name.includes('tafmetar')).length)).toBeGreaterThan(0);
  await expect(page.locator('#to-oat')).toHaveValue('15');
  await expect(page.locator('#to-metar-display')).toHaveText('-');
  expect(requestCount).toBe(1);
});

test('focusing Dispatch text and numeric inputs selects their values', catalog('Populated ICAO and mass inputs.', 'Focus selects existing text and typing replaces the numeric value.', 'Verify select-all focus behavior.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const card = page.locator('.dispatch-card').first();
  const icao = card.locator('[data-field="icao"]');
  const mass = card.locator('[data-field="mass"]');
  await icao.fill('ESSA');
  await page.locator('#dispatch-update').focus();
  await icao.focus();
  expect(await icao.evaluate((element) => [element.selectionStart, element.selectionEnd])).toEqual([0, 4]);
  await mass.focus();
  await page.keyboard.type('12000');
  await expect(mass).toHaveValue('12000');
});

test('update fetches METAR for each entered location and leaves live weather alone', catalog('Three ESSA locations and stubbed METAR sources.', 'Each location is fetched and live airport and weather fields remain unchanged.', 'Verify METAR refresh isolation.'), async ({ page, context }) => {
  const requests = [];
  await stubMetarRequests(context, (icao) => requests.push(icao));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) {
    if (index < 2) await cards.nth(index).locator('[data-field="useMetar"]').check();
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  const weatherBefore = await page.locator('#to-oat').inputValue();
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
  expect(requests).toHaveLength(3);
  expect(requests.every((icao) => icao === 'ESSA')).toBe(true);
  await expect(page.locator('.dispatch-result').nth(1)).toContainText(/Weather source: METAR.*ESSA/);
  expect(await page.locator('#to-oat').inputValue()).toBe(weatherBefore);
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
});

test('presets save before calculation, edit independently and load with reset', catalog('Three valid airport codes and edited saved preset.', 'Saving and editing are independent; confirmed loading restores defaults.', 'Verify preset editing and loading.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:20:00Z'));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  await page.getByRole('button', { name: 'Save Preset' }).click();
  const editor = page.locator('#dispatch-preset-editor');
  await editor.getByLabel('Preset name').fill('home');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  await expect(page.getByRole('combobox', { name: 'Search presets' })).toHaveValue('HOME');
  const originalDestinationTime = await cards.nth(1).locator('[data-field="time"]').inputValue();
  await page.getByRole('combobox', { name: 'Search presets' }).fill('HOME');
  await page.getByRole('button', { name: 'Edit HOME' }).click();
  await editor.getByLabel('Destination ICAO').fill('ESGG');
  await editor.getByLabel('Destination ETA').fill('14:20');
  await editor.getByLabel('Alternate 1 ETA').fill('16:40');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  await expect(cards.nth(1).locator('[data-field="icao"]')).toHaveValue('ESSA');
  await expect(cards.nth(1).locator('[data-field="time"]')).toHaveValue(originalDestinationTime);
  await cards.nth(1).locator('[data-field="useManual"]').check();
  await cards.nth(1).locator('[data-field="oat"]').fill('5');
  await cards.nth(1).locator('[data-field="mass"]').fill('10000');
  await loadPreset(page, 'HOME');
  await expect(cards.nth(1).locator('[data-field="icao"]')).toHaveValue('ESGG');
  await expect(cards.nth(1).locator('[data-field="time"]')).toHaveValue('14:20');
  await expect(cards.nth(2).locator('[data-field="time"]')).toHaveValue('16:40');
  await expect(cards.nth(1).locator('[data-field="useTaf"]')).toBeChecked();
  await expect(cards.nth(1).locator('[data-field="oat"]')).toHaveValue('');
  await expect(cards.nth(1).locator('[data-field="mass"]')).toHaveValue('11410');
  await expect(cards.nth(3).locator('[data-field="icao"]')).toHaveValue('');
  await expect(page.locator('.dispatch-result').nth(1)).toHaveText('Destination: Not calculated');
  await page.getByRole('button', { name: 'Delete Preset' }).click();
  const deleteDialog = page.locator('#dispatch-preset-delete-dialog');
  await expect(deleteDialog).toBeVisible();
  await expect(deleteDialog).toHaveClass(/next-leg-dialog/);
  await expect(deleteDialog).toContainText('HOME');
  await expect(deleteDialog.getByRole('button', { name: 'No' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(deleteDialog).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Search presets' })).toHaveValue('HOME');
  await page.getByRole('button', { name: 'Delete Preset' }).click();
  await deleteDialog.getByRole('button', { name: 'Yes, delete' }).click();
  await page.getByRole('combobox', { name: 'Search presets' }).fill('HOME');
  await expect(page.getByRole('option', { name: 'HOME · LOCAL' })).toHaveCount(0);
});

test('preset storage failure keeps the editor contents', catalog('Valid preset with a simulated local-storage write failure.', 'The error is shown and entered editor values remain available.', 'Verify recovery from failed preset writes.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (let index = 0; index < 3; index += 1) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'dispatch_presets_v1') throw new Error('Storage unavailable');
      return setItem.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Save Preset' }).click();
  const editor = page.locator('#dispatch-preset-editor');
  await editor.getByLabel('Preset name').fill('test');
  await editor.getByRole('group', { name: 'Destination time' }).getByLabel('Trip time', { exact: true }).check();
  await editor.getByLabel('Destination trip time').fill('00:35');
  await editor.getByRole('button', { name: 'Save preset' }).click();
  await expect(editor).toBeVisible();
  await expect(editor.locator('[role="alert"]')).toContainText('Storage unavailable');
  await expect(editor.getByLabel('Preset name')).toHaveValue('TEST');
  await expect(editor.getByLabel('Destination trip time')).toHaveValue('00:35');
  await expect(editor.getByLabel('Departure ICAO')).toHaveValue('ESSA');
});

test('presets persist on reload and load over restored inputs without confirmation', catalog('A locally saved preset and unfinished Dispatch inputs followed by a reload.', 'The preset and inputs remain available and loading does not prompt.', 'Verify preset and Dispatch persistence.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  for (let index = 0; index < 3; index += 1) await page.locator('.dispatch-card').nth(index).locator('[data-field="icao"]').fill('ESSA');
  await page.getByRole('button', { name: 'Save Preset' }).click();
  await page.locator('#dispatch-preset-editor').getByLabel('Preset name').fill('flight');
  await page.locator('#dispatch-preset-editor').getByRole('button', { name: 'Save preset' }).click();
  await page.reload();
  let prompted = false;
  page.once('dialog', (dialog) => { prompted = true; dialog.accept(); });
  await loadPreset(page, 'FLIGHT');
  await expect(page.locator('.dispatch-card').first().locator('[data-field="icao"]')).toHaveValue('ESSA');
  expect(prompted).toBe(false);
});

test('Dispatch inputs survive navigation and reload without transferring to flight pages', catalog('Manual weather, setup inputs and incomplete airports on Dispatch.', 'Inputs are retained across page changes and reload, with manual weather available for editing.', 'Keep unfinished Dispatch work available independently of verified transfers.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const first = page.locator('.dispatch-card').first();
  const panel = first.locator('.dispatch-weather-panel');
  await expect(panel).not.toHaveAttribute('open');
  await first.locator('[data-field="icao"]').fill('ESNU');
  await first.locator('[data-field="useManual"]').check();
  await expect(panel).toHaveAttribute('open');
  for (const [field, value] of Object.entries({ windDir: '140', windSpeed: '8', oat: '12', qnh: '1013', mass: '12000' })) {
    await first.locator(`[data-field="${field}"]`).fill(value);
  }
  await first.locator('[data-field="rwcc"]').selectOption('5');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(first.locator('[data-field="icao"]')).toHaveValue('ESNU');
  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(first.locator('[data-field="icao"]')).toHaveValue('ESNU');
  await expect(first.locator('[data-field="useMetar"]')).not.toBeChecked();
  await expect(panel).toHaveAttribute('open');
  for (const [field, value] of Object.entries({ windDir: '140', windSpeed: '8', oat: '12', qnh: '1013', mass: '12000', rwcc: '5' })) {
    await expect(first.locator(`[data-field="${field}"]`)).toHaveValue(value);
  }
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
  await panel.locator('summary').click();
  await expect(panel).not.toHaveAttribute('open');
  await panel.locator('summary').click();
  await expect(first.locator('[data-field="oat"]')).toHaveValue('12');
});

test('fresh Dispatch can load a saved preset without confirmation', catalog('A saved preset and no Dispatch draft.', 'Loading the preset does not ask for confirmation.', 'Preserve the fresh-state preset workflow.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => localStorage.setItem('dispatch_presets_v1', JSON.stringify([{
    name: 'FRESH', departure: 'ESNU', destination: 'ESPA', alternate1: 'ESSA', alternate2: '',
  }])));
  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  let prompted = false;
  page.once('dialog', (dialog) => { prompted = true; dialog.dismiss(); });
  await loadPreset(page, 'FRESH');
  await expect(page.locator('.dispatch-card').first().locator('[data-field="icao"]')).toHaveValue('ESNU');
  expect(prompted).toBe(false);
});

test('Dispatch keeps the current inputs visible when local storage is unavailable', catalog('Dispatch input storage fails temporarily.', 'The form remains populated and reports that it could not be saved.', 'Keep unsaved Dispatch work recoverable.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('dispatch_inputs_v1_')) throw new Error('Storage unavailable');
      return setItem.call(this, key, value);
    };
  });
  const icao = page.locator('.dispatch-card').first().locator('[data-field="icao"]');
  await icao.fill('ESNU');
  await expect(icao).toHaveValue('ESNU');
  await expect(page.locator('#dispatch-storage-status')).toContainText('could not be saved');
});

test('a pending aircraft change cannot save Dispatch inputs under another aircraft', catalog('Dispatch recalculation runs while an aircraft change awaits confirmation.', 'The current aircraft retains its draft and the new aircraft draft is not overwritten.', 'Keep Dispatch persistence isolated across aircraft.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const first = page.locator('.dispatch-card').first();
  await first.locator('[data-field="icao"]').fill('ESSA');
  await first.locator('[data-field="useManual"]').check();
  for (const [field, value] of Object.entries({ windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' })) {
    await first.locator(`[data-field="${field}"]`).fill(value);
  }
  await page.locator('#global-registration').selectOption('SE-MHU');
  await expect(page.locator('#aircraft-change-dialog')).toBeVisible();
  await expect(page.locator('#dispatch-status')).toHaveText('Enter Departure, Destination and Alternate 1.', { timeout: 30000 });
  const saved = await page.evaluate(() => ({
    original: localStorage.getItem('dispatch_inputs_v1_SE-LTL'),
    other: localStorage.getItem('dispatch_inputs_v1_SE-MHU'),
  }));
  expect(JSON.parse(saved.original)[0].icao).toBe('ESSA');
  expect(saved.other).toBeNull();
  await page.locator('.aircraft-change-cancel').click();
  await expect(first.locator('[data-field="icao"]')).toHaveValue('ESSA');
});

test('failed METAR retrieval requests manual weather', catalog('Three locations with all METAR sources unavailable.', 'The location fails and prompts for manual weather.', 'Verify METAR failure recovery.'), async ({ page, context }) => {
  await context.route('**/api/reports/metar**', (route) => route.abort());
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  for (let index = 0; index < 3; index += 1) {
    const card = page.locator('.dispatch-card').nth(index);
    await card.locator('[data-field="rwcc"]').selectOption('6');
    await card.locator('[data-field="icao"]').fill('ESSA');
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-result').first()).toContainText('enter weather manually');
  await expect(page.locator('.dispatch-result').first()).toHaveClass(/is-failing/);
});

test('Dispatch ICAO autocomplete selects custom airport data without changing flight pages', catalog('Custom ZZZZ airport and partial ICAO entry.', 'Autocomplete selects the custom airport, permits a preset and leaves Take-off untouched.', 'Verify custom-airport integration.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    const airport = { ...BeechcraftApp.airports.getAirportRows('ESSA')[0], ICAO: 'ZZZZ' };
    localStorage.setItem('custom_airports', JSON.stringify([airport]));
    localStorage.setItem('custom_airport_enabled', 'true');
  });
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const first = page.locator('.dispatch-card').first();
  await first.locator('[data-field="icao"]').fill('ZZZ');
  await page.getByRole('option', { name: 'ZZZZ' }).click();
  await expect(first.locator('[data-field="icao"]')).toHaveValue('ZZZZ');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  for (let index = 1; index < 3; index += 1) await page.locator('.dispatch-card').nth(index).locator('[data-field="icao"]').fill('ZZZZ');
  await page.getByRole('button', { name: 'Save Preset' }).click();
  await page.locator('#dispatch-preset-editor').getByLabel('Preset name').fill('custom');
  await page.locator('#dispatch-preset-editor').getByRole('button', { name: 'Save preset' }).click();
  await expect(page.getByRole('combobox', { name: 'Search presets' })).toHaveValue('CUSTOM');
  for (let index = 0; index < 3; index += 1) {
    const card = page.locator('.dispatch-card').nth(index);
    await card.locator('[data-field="rwcc"]').selectOption('6');
    await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' });
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-verify')).toBeEnabled();
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#to-airport-icao')).toHaveValue('ZZZZ');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('ZZZZ');
  await expect(page.locator('#to-airport-rwy')).not.toHaveValue('');
  await expect(page.locator('#ldg-airport-rwy')).not.toHaveValue('');
});

test('a high METAR gust fails probable wind while the zero-wind case remains separate', catalog('METAR with an eight-knot wind and a 50-knot gust.', 'Probable wind fails while the zero-wind case can select a runway.', 'Verify gust gating and independent landing cases.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const now = new Date();
  const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (/metar/i.test(`${url.hostname}${url.pathname}`)) {
      return route.fulfill({ status: 200, body: `ESSA ${time}Z 02008G50KT 15/10 Q1013` });
    }
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  for (let index = 0; index < 3; index += 1) {
    if (index < 2) await page.locator('.dispatch-card').nth(index).locator('[data-field="useMetar"]').check();
    await page.locator('.dispatch-card').nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await page.locator('.dispatch-card').nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-card').nth(1).locator('[data-field="windSpeed"]')).toHaveValue('8');
  const result = page.locator('.dispatch-result').nth(1);
  await page.locator('.dispatch-result-summary').nth(1).click();
  await expect(result).toContainText('Probable wind: No passing runway');
  await expect(result.locator('.dispatch-kpi-grid [data-status="amber"]').first()).toContainText('Gust exceeds limit');
  await expect(result).toContainText('exceeds 45 kt');
  await expect(result).toContainText('No wind: RWY');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
});

for (const [gust, exceedsLimit] of [[45, false], [46, true]]) {
  test(`a ${gust}-kt METAR gust is evaluated at the Dispatch wind limit`, catalog(
    `A valid METAR with an eight-knot wind and a ${gust}-kt gust.`,
    exceedsLimit ? 'The gust exceeds the 45-kt limit.' : 'A gust equal to the 45-kt limit is not reported as exceeding it.',
    'Verify the exact Dispatch gust threshold and its first value above the limit.'), async ({ page }) => {
    await openApp(page, 'SE-LTL');
    const now = new Date();
    const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()]
      .map((value) => String(value).padStart(2, '0')).join('');
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (/metar/i.test(`${url.hostname}${url.pathname}`)) {
        return route.fulfill({ status: 200, body: `ESSA ${time}Z 02008G${String(gust).padStart(2, '0')}KT 15/10 Q1013` });
      }
      return route.fallback();
    });
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    for (let index = 0; index < 3; index += 1) {
      if (index < 2) await page.locator('.dispatch-card').nth(index).locator('[data-field="useMetar"]').check();
      await page.locator('.dispatch-card').nth(index).locator('[data-field="rwcc"]').selectOption('6');
      await page.locator('.dispatch-card').nth(index).locator('[data-field="icao"]').fill('ESSA');
    }
    await page.locator('#dispatch-update').click();
    const result = page.locator('.dispatch-result').nth(1);
    if (exceedsLimit) await expect(result).toContainText('exceeds 45 kt');
    else await expect(result).not.toContainText('exceeds 45 kt');
  });
}

test('a METAR gust below 45 kt is used for Dispatch crosswind', catalog('A single east-west runway and METAR with an eight-knot crosswind gusting to 30 kt.', 'The wind field uses 8 kt, the gust crosswind check uses 30 kt, and the live flight page is unchanged.', 'Verify gust components below the maximum wind limit.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    const airport = { ...BeechcraftApp.airports.getAirportRows('ESSA')[0], ICAO: 'ZZZZ' };
    airport[Object.keys(airport).find((key) => key.startsWith('RWYHDG'))] = 90;
    localStorage.setItem('custom_airports', JSON.stringify([airport]));
    localStorage.setItem('custom_airport_enabled', 'true');
  });
  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled({ timeout: 30000 });
  const now = new Date();
  const time = [now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()].map((value) => String(value).padStart(2, '0')).join('');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (/metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ status: 200, body: `ZZZZ ${time}Z 18008G30KT 15/10 Q1013` });
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const destination = page.locator('.dispatch-card').nth(1);
  await destination.locator('[data-field="useMetar"]').check();
  await destination.locator('[data-field="rwcc"]').selectOption('6');
  await destination.locator('[data-field="icao"]').fill('ZZZZ');
  await page.locator('#dispatch-update').click();
  await expect(destination.locator('[data-field="windSpeed"]')).toHaveValue('8');
  await page.locator('.dispatch-result-summary').nth(1).click();
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('XW 30');
  await expect(page.locator('.dispatch-result').nth(1).locator('[data-status="amber"]').first()).toContainText('Gust exceeds limit');
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('');
});

for (const registration of ['SE-MHU', 'SE-RIJ']) {
  test(`${registration} calculates Dispatch with both landing cases`, catalog('Three ESSA locations with manual weather for the selected aircraft.', 'All locations pass and both landing cases are displayed.', 'Verify aircraft-specific Dispatch calculations.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const cards = page.locator('.dispatch-card');
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
      await card.locator('[data-field="rwcc"]').selectOption('6');
      await card.locator('[data-field="icao"]').fill('ESSA');
      await card.locator('[data-field="mass"]').fill(registration === 'SE-RIJ' ? (index ? '16000' : '17000') : '15000');
      await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '10', qnh: '1013' });
    }
    await page.locator('#dispatch-update').click();
    await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
    await expect(page.locator('.dispatch-result').nth(1)).toContainText('Probable wind:');
    await expect(page.locator('.dispatch-result').nth(1)).toContainText('No wind:');
    await expect(page.locator('.dispatch-result').nth(1)).not.toContainText('Calculation unavailable');
    if (registration === 'SE-RIJ') {
      const climb = page.locator('.dispatch-result').nth(1).locator('.runway-exceedance-card').filter({ hasText: 'Approach / landing climb' });
      await expect(climb).toHaveCount(2);
      for (const card of await climb.all()) await expect(card.locator('strong')).toHaveText(/^\d+\.\d \/ \d+\.\d %$/);
    }
  });
}

for (const registration of ['SE-LTL', 'SE-MHU', 'SE-RIJ']) {
  test(`${registration} Dispatch landing distance agrees with the Landing page`, catalog('Matching ESSA runway, mass and weather on Dispatch and Landing.', 'The displayed landing distances agree within rounding.', 'Verify reuse of the aircraft landing engine.'), async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
    const cards = page.locator('.dispatch-card');
    const mass = registration === 'SE-RIJ' ? '16000' : registration === 'SE-MHU' ? '15000' : '12000';
    for (let index = 0; index < 3; index += 1) {
      const card = cards.nth(index);
      await card.locator('[data-field="rwcc"]').selectOption('6');
      await card.locator('[data-field="icao"]').fill('ESSA');
      await card.locator('[data-field="mass"]').fill(registration === 'SE-RIJ' && index === 0 ? '17000' : mass);
      await setDispatchWeather(page, card, { windDir: '020', windSpeed: '8', oat: '10', qnh: '1013' });
    }
    await page.locator('#dispatch-update').click();
    await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
    const result = page.locator('.dispatch-result').nth(1);
    const runwayText = await result.locator('.dispatch-case > strong').first().textContent();
    const runway = runwayText.match(/RWY (\w+)/)[1];
    const distanceText = await result.locator('.dispatch-kpi-grid').first().locator('.runway-exceedance-card')
      .filter({ hasText: 'Landing distance / LDA' }).locator('strong').textContent();
    const dispatchDistance = Number(distanceText.split(' / ')[0]);
    await page.locator('#dispatch-verify').click();
    await page.getByRole('button', { name: 'Landing', exact: true }).click();
    await expect(page.locator('#ldg-airport-rwy')).toHaveValue(runway);
    const liveDistance = registration === 'SE-RIJ'
      ? Number((await page.locator('#res-ldg-required-distance').textContent()).match(/\(([\d,]+) m\)/)[1].replaceAll(',', ''))
      : await page.evaluate(() => BeechcraftApp.workbookEngine.getOutputVal('Landing', 'G27', false));
    expect(Math.abs(dispatchDistance - liveDistance)).toBeLessThan(1.1);
  });
}
