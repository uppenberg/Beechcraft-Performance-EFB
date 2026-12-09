const { test, expect } = require('./support/coverage-test');
const { openApp } = require('./support/app-helpers');

test.use({ serviceWorkers: 'block' });
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

function reportTime(date, includeMinutes = false) {
  return [date.getUTCDate(), date.getUTCHours(), ...(includeMinutes ? [date.getUTCMinutes()] : [])]
    .map((value) => String(value).padStart(2, '0')).join('');
}

function tafFor(icao) {
  const now = new Date();
  const start = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return `TAF ${icao} ${reportTime(now, true)}Z ${reportTime(start)}/${reportTime(end)} 22012KT 9999 SCT030`;
}

test('European custom airport EDDN appears in Dispatch and imports METAR and TAF weather', catalog(
  'Create EDDN as custom runway data; use ESSA from the bundled database in other Dispatch fields.',
  'Mixed database/custom locations appear together, the custom destination is tagged, and METAR/TAF weather is imported.',
  'Verify airport-source combination, source labels, and weather integration in Dispatch.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');

  // EDDN is a real European airport (Nuremberg) deliberately absent from the bundled database.
  await expect.poll(() => page.evaluate(() =>
    BeechcraftApp.airports.getAirportRows('EDDN').length
  )).toBe(0);
  const sourceRunway = await page.evaluate(() =>
    BeechcraftApp.airports.getAirportRows('ESSA').find((row) => !row.Intersection)
  );
  expect(sourceRunway).toBeTruthy();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.locator('#custom-airport-checkbox').check();
  await page.locator('#edit-custom-airports-button').click();

  const fields = {
    'ca-icao': 'EDDN',
    'ca-rwy': '10',
    'ca-elev': sourceRunway['RWY Elev [ft] (B6)'],
    'ca-tora': sourceRunway['TORA [m] (C6)'],
    'ca-toda': sourceRunway['TODA [m](D6)'],
    'ca-asda': sourceRunway['ASDA [m](E6)'],
    'ca-lda': sourceRunway['LDA [m](F6)'],
    'ca-slope': sourceRunway['Slope [%](G6)'],
    'ca-hdg': '100',
    'ca-grad': sourceRunway['min climb gradient OEI(I6)'],
  };
  for (const [id, value] of Object.entries(fields)) {
    await page.locator(`#${id}`).fill(String(value));
  }
  await page.locator('#custom-airport-form button[type="submit"]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('EDDN RWY 10');
  await page.locator('#custom-airport-close').click();
  await page.getByRole('button', { name: 'Open settings' }).click();

  await expect.poll(() => page.evaluate(() =>
    BeechcraftApp.airports.getAirportRows('EDDN').length
  )).toBe(1);
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();

  const first = page.locator('.dispatch-card').nth(0);
  const second = page.locator('.dispatch-card').nth(1);
  const third = page.locator('.dispatch-card').nth(2);
  for (const [card, icao, runway] of [
    [first, 'ESSA', sourceRunway.RWY],
    [second, 'EDDN', '10'],
    [third, 'ESSA', ''],
  ]) {
    await card.locator('[data-field="icao"]').fill(icao);
    if (runway) {
      await expect(card.locator(`[data-field="runway"] option[value="${runway}"]`)).toHaveCount(1);
      await card.locator('[data-field="runway"]').selectOption(runway);
    }
    await card.locator('[data-field="rwcc"]').selectOption('6');
  }
  await expect(first.locator('[data-airport-source]')).toBeHidden();
  await expect(second.locator('[data-airport-source]')).toHaveText('Custom airport');
  await expect(second.locator('[data-airport-source]')).toBeVisible();
  await expect(third.locator('[data-airport-source]')).toBeHidden();
  await expect(first.locator('[data-field="useMetar"]')).toBeChecked();
  await expect(second.locator('[data-field="useTaf"]')).toBeChecked();
  await expect(third.getByText('TAF only', { exact: true })).toBeVisible();

  const icaoWeatherRequests = [];
  await page.route('https://api.met.no/weatherapi/tafmetar/1.0/**', async (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao');
    icaoWeatherRequests.push(`${url.pathname.split('/').pop()}:${icao}`);
    if (url.pathname.endsWith('/metar.txt')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body:
        `METAR ${icao} ${reportTime(new Date(), true)}Z 10008KT 15/10 Q1013` });
    }
    if (url.pathname.endsWith('/taf.txt')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: tafFor(icao) });
    }
    return route.continue();
  });

  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-status')).toContainText('pass', { timeout: 30_000 });
  await expect(first.locator('.metar-display-line')).toContainText('ESSA');
  await expect(second.locator('.metar-display-line')).toContainText('EDDN');
  await expect(second.locator('.dispatch-taf-display')).toContainText('EDDN');
  await expect(first.locator('[data-field="windDir"]')).toHaveValue('100');
  await expect(first.locator('[data-field="windSpeed"]')).toHaveValue('8');
  await expect(second.locator('[data-field="windDir"]')).toHaveValue('220');
  await expect(second.locator('[data-field="windSpeed"]')).toHaveValue('12');
  expect(icaoWeatherRequests).toContain('metar.txt:ESSA');
  expect(icaoWeatherRequests).toContain('metar.txt:EDDN');
  expect(icaoWeatherRequests).toContain('taf.txt:EDDN');
  await expect(page.locator('.dispatch-result').first()).toHaveClass(/is-passing/);
  await expect(page.locator('.dispatch-result').nth(1)).toHaveClass(/is-passing/);
  await expect(page.locator('.dispatch-result').nth(1)).toContainText('RWY 10');
});

test('Custom airport creation rejects an ICAO already present in the airport database', catalog(
  'Attempt to save custom runway data using ESSA, an ICAO already in airports.json.',
  'An explicit error is shown and no custom airport is saved.',
  'Prevent ambiguous mixed-source ICAO collisions.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.locator('#custom-airport-checkbox').check();
  await page.locator('#edit-custom-airports-button').click();

  const duplicateAirport = {
    'ca-icao': 'ESSA',
    'ca-rwy': '01',
    'ca-elev': '100',
    'ca-tora': '1000',
    'ca-toda': '1100',
    'ca-asda': '1050',
    'ca-lda': '950',
    'ca-slope': '0',
    'ca-hdg': '10',
    'ca-grad': '0',
  };
  for (const [id, value] of Object.entries(duplicateAirport)) {
    await page.locator(`#${id}`).fill(value);
  }
  await page.locator('#custom-airport-form button[type="submit"]').click();

  await expect(page.locator('#custom-airport-error')).toBeVisible();
  await expect(page.locator('#custom-airport-error')).toContainText('ESSA already exists');
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways saved yet.');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('custom_airports') || '[]')
  )).toEqual([]);
});
