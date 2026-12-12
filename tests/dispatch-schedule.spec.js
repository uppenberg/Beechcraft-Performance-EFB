const { test, expect } = require('./support/coverage-test');
const { openApp } = require('./support/app-helpers');
test.use({ serviceWorkers: 'block' });
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('manual arrival mass survives departure changes and reload', catalog(
  'An edited destination mass and an automatically calculated alternate mass.',
  'Manual mass remains unchanged while calculated mass updates, including after reload.',
  'Keep manually entered landing masses independent of departure edits.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  await openApp(page, 'SE-LTL');
  const cards = page.locator('.dispatch-card');
  const mass = (index) => cards.nth(index).locator('[data-field="mass"]');
  await mass(1).fill('11800');
  await mass(0).fill('12000');
  await expect(mass(1)).toHaveValue('11800');
  await expect(cards.nth(1).locator('[data-mass-status]')).toBeHidden();
  await expect(mass(2)).toHaveValue('10910');
  await expect(cards.nth(2).locator('[data-mass-status]')).toBeVisible();
  await page.reload();
  await expect(mass(1)).toHaveValue('11800');
  await expect(cards.nth(1).locator('[data-mass-status]')).toBeHidden();
  await expect(mass(2)).toHaveValue('10910');
});

test('Now updates the departure UTC date and time and recalculates arrivals', catalog(
  'A saved departure date differs from the current UTC date near midnight.',
  'Now sets the current UTC date and time, and automatic arrivals roll over to the next date.',
  'Keep the flight schedule aligned with the current instant.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T23:30:00Z'));
  await openApp(page, 'SE-LTL');
  const cards = page.locator('.dispatch-card');
  await cards.nth(0).locator('[data-field="date"]').fill('2026-11-01');
  await cards.nth(0).locator('[data-field="time"]').fill('10:15');
  await cards.nth(0).getByRole('button', { name: 'Now' }).click();
  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-02');
  await expect(cards.nth(0).locator('[data-field="time"]')).toHaveValue('23:30');
  await expect(cards.nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await expect(cards.nth(1).locator('[data-field="time"]')).toHaveValue('00:30');
  await page.reload();
  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-02');
});

test('Clear starts a new Dispatch plan at the current UTC time and retains presets', catalog(
  'A saved verified landing, local preset and edited Dispatch inputs at 23:30 UTC.',
  'Clear restores default inputs and current date/time, rolls arrival dates over midnight, removes the verified choice and retains the preset across reload.',
  'Prevent stale inputs and verified landing choices from carrying into a new plan.'
), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T23:30:00Z'));
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    localStorage.setItem('dispatch_verified_landing_SE-LTL', JSON.stringify({
      locations: [{ icao: 'ESSA', runway: '01L', weather: {}, setup: {} }, null, null], selection: 0,
    }));
    localStorage.setItem('dispatch_presets_v1', JSON.stringify([{ name: 'SAVED', departure: 'ESSA' }]));
  });
  await page.reload();
  await expect(page.locator('#landing-dispatch-selection')).toBeAttached();
  const cards = page.locator('.dispatch-card');
  await cards.nth(0).locator('[data-field="date"]').fill('2026-11-01');
  await cards.nth(0).locator('[data-field="time"]').fill('10:15');
  await cards.nth(0).locator('[data-field="mass"]').fill('10000');
  await cards.nth(0).locator('[data-field="rwcc"]').selectOption('3');
  await cards.nth(0).locator('[data-field="useManual"]').check();
  await cards.nth(0).locator('[data-field="windSpeed"]').fill('15');
  await cards.nth(0).locator('[data-field="icao"]').fill('ESSA');

  await page.locator('#dispatch-preset-clear').click();

  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-02');
  await expect(cards.nth(0).locator('[data-field="time"]')).toHaveValue('23:30');
  await expect(cards.nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await expect(cards.nth(1).locator('[data-field="time"]')).toHaveValue('00:30');
  await expect(cards.nth(0).locator('[data-field="icao"]')).toHaveValue('');
  await expect(cards.nth(0).locator('[data-field="mass"]')).toHaveValue('12500');
  await expect(cards.nth(0).locator('[data-field="rwcc"]')).toHaveValue('');
  await expect(cards.nth(0).locator('[data-field="windSpeed"]')).toHaveValue('');
  await expect(cards.nth(0).locator('[data-field="useMetar"]')).toBeChecked();
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dispatch_presets_v1'))[0].name)).toBe('SAVED');
  await page.reload();
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await expect(page.locator('.dispatch-card').first().locator('[data-field="icao"]')).toHaveValue('');
});

test('overnight Dispatch uses one explicit date for forecast and alternate performance', catalog(
  'Fresh Dispatch at 23:00 UTC, departure 23:30 and a TAF changing at midnight.',
  'Arrivals roll to tomorrow; both weather paths use that date and reload retains it.',
  'Cover overnight dates and alternate forecast performance together.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T23:00:00Z'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: `TAF ${icao} 022200Z 0222/0312 18005KT 0800 FG BKN002 FM030000 02005KT 9999 SCT030` });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ body: `${icao} 022300Z 02005KT 15/10 Q1013` });
    return route.fallback();
  });
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  await cards.nth(0).locator('[data-field="time"]').fill('23:30');
  await expect(cards.nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await expect(cards.nth(1).locator('[data-field="time"]')).toHaveValue('00:30');
  await expect(cards.nth(2).locator('[data-field="time"]')).toHaveValue('01:30');
  for (const index of [0, 1, 2]) {
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  }
  await expect(cards.nth(2).locator('.dispatch-taf-source')).toContainText('2026-12-03 01:30 UTC');
  await expect(cards.nth(2).locator('[data-field="windDir"]')).toHaveValue('20');
  await expect(page.locator('.dispatch-alternate-assessment')).toHaveCount(0);
  await expect(page.locator('#dispatch-status')).toHaveText('All required locations pass.');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
  await cards.nth(1).locator('[data-field="date"]').fill('2026-12-04');
  await cards.nth(0).locator('[data-field="date"]').fill('2026-12-03');
  await expect(cards.nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-04');
  await expect(cards.nth(2).locator('[data-field="date"]')).toHaveValue('2026-12-04');
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await expect(cards.nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-04');
});

test('Dispatch exposes auto and manual runway controls for each location', catalog(
  'Enter an airport in the departure, destination and alternate cards.',
  'Departure offers runway and intersection choices; landing cards offer runway choices and all retain Auto-select.',
  'Verify Dispatch runway selection controls.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  for (const index of [0, 1, 2]) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  await expect(cards.nth(0).locator('[data-field="runway"] option')).not.toHaveCount(1);
  await expect(cards.nth(0).locator('[data-field="runway"] option').first()).toHaveText('Auto-select');
  await expect(cards.nth(0).locator('[data-field="intersection"]')).toBeVisible();
  await expect(cards.nth(1).locator('[data-field="intersection"]')).toHaveCount(0);
  await expect(cards.nth(1).locator('[data-field="runway"] option')).not.toHaveCount(1);
  await expect(cards.nth(1).locator('[data-field="runway"] option').first()).toHaveText('Auto-select');
  await cards.nth(0).locator('[data-field="runway"]').selectOption({ index: 1 });
  await expect(cards.nth(0).locator('[data-field="runway"]')).not.toHaveValue('');
  await expect(cards.nth(0).locator('[data-field="intersection"] option').first()).toHaveText('Full runway');
});

test('unverified Dispatch restores a selected runway and intersection after reload', catalog(
  'Select ESSA runway 01L and intersection Y2 without verifying Dispatch, then reload the app.',
  'The departure runway and intersection remain selected after the airport database loads.',
  'Keep saved Dispatch runway choices available when resuming an unverified plan.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const departure = page.locator('.dispatch-card').first();
  await departure.locator('[data-field="icao"]').fill('ESSA');
  const runway = departure.locator('[data-field="runway"]');
  await expect(runway.locator('option[value="01L"]')).toHaveCount(1);
  await runway.selectOption('01L');
  const intersection = departure.locator('[data-field="intersection"]');
  await expect(intersection.locator('option[value="Y2"]')).toHaveCount(1);
  await intersection.selectOption('Y2');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');

  await page.reload();
  await expect(page.locator('#global-registration')).toBeEnabled();
  await expect(page.locator('#page-dispatch')).toBeVisible();
  const restoredDeparture = page.locator('.dispatch-card').first();
  await expect(restoredDeparture.locator('[data-field="icao"]')).toHaveValue('ESSA');
  await expect(restoredDeparture.locator('[data-field="runway"]')).toHaveValue('01L');
  await expect(restoredDeparture.locator('[data-field="intersection"]')).toHaveValue('Y2');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
});

test('Dispatch defaults takeoff mass and reports missing mass and RCC inputs', catalog(
  'Start a BE20 Dispatch, clear the default takeoff mass and leave RCC blank, then restore mass.',
  'Takeoff mass initially defaults to 12500 lb; clearing it identifies the missing mass, then the missing RCC.',
  'Verify the default and required Dispatch input feedback.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const card = page.locator('.dispatch-card').first();
  await expect(card.locator('[data-field="mass"]')).toHaveValue('12500');
  await expect(card.locator('[data-field="rwcc"]')).toHaveValue('');
  await card.locator('[data-field="mass"]').fill('');
  await card.locator('[data-field="icao"]').fill('ESSA');
  await page.locator('#dispatch-update').click();
  await expect(card.locator('[data-mass-error]')).toHaveAttribute('aria-label', 'Enter a mass within the aircraft range.');
  await expect(card.locator('[data-mass-error]')).toBeVisible();
  await card.locator('[data-field="mass"]').fill('12000');
  await page.locator('#dispatch-update').click();
  await expect(card.locator('[data-rcc-error]')).toHaveAttribute('aria-label', 'Select an RCC runway condition code.');
  await expect(card.locator('[data-rcc-error]')).toBeVisible();
});

test('legacy Dispatch dates are restored without a confirmation step', catalog(
  'Restore date-less inputs across midnight.', 'Suggested dates are visible and Dispatch remains usable without an extra confirmation.',
  'Keep legacy drafts compatible with the date-aware schedule.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T23:00:00Z'));
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => localStorage.setItem('dispatch_inputs_v1_SE-LTL', JSON.stringify([
    { icao: 'ESSA', time: '23:30' }, { icao: 'ESSA', time: '00:30' },
    { icao: 'ESSA', time: '01:30' }, { icao: '', time: '01:30' },
  ])));
  let weatherRequests = 0;
  await page.route('**/*', (route) => {
    if (/tafmetar|aviationweather/.test(route.request().url())) { weatherRequests += 1; return route.abort(); }
    return route.fallback();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Confirm flight dates' })).toHaveCount(0);
  await expect(page.locator('.dispatch-card').nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await page.locator('.dispatch-card').first().locator('[data-field="rwcc"]').selectOption('6');
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-result').first()).toHaveClass(/is-failing/);
  await expect(page.locator('.dispatch-result').first()).not.toContainText('Review and confirm the saved flight dates.');
  expect(weatherRequests).toBeGreaterThan(0);
  await page.locator('.dispatch-card').nth(1).locator('[data-field="date"]').fill('2026-12-05');
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(page.locator('.dispatch-card').nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-05');
});

test('Dispatch presets retain the selected departure date and roll both alternates independently', catalog(
  'Load a central preset at year-end with different alternate trip times.',
  'Both alternates derive from destination; changing the date preserves the schedule.',
  'Verify date-aware preset loading and automatic arrivals.'), async ({ page }) => {
  await page.route('**/data/dispatch-presets.json', (route) => route.fulfill({ json: { presets: [{
    name: 'NIGHT', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESPA', alternate2: 'ESSA',
    etd: '23:30', destinationTriptime: '01:00', alternate1Triptime: '00:30', alternate2Triptime: '02:00',
  }] } }));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const cards = page.locator('.dispatch-card');
  await cards.nth(0).locator('[data-field="date"]').fill('2026-12-31');
  await page.getByRole('combobox', { name: 'Search presets' }).fill('NIGHT');
  await page.getByRole('option', { name: /NIGHT/ }).click();
  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-31');
  for (const index of [1, 2, 3]) await expect(cards.nth(index).locator('[data-field="date"]')).toHaveValue('2027-01-01');
  await expect(cards.nth(2).locator('[data-field="time"]')).toHaveValue('01:00');
  await expect(cards.nth(3).locator('[data-field="time"]')).toHaveValue('02:30');
  await cards.nth(0).locator('[data-field="date"]').fill('2027-01-03');
  for (const index of [1, 2, 3]) await expect(cards.nth(index).locator('[data-field="date"]')).toHaveValue('2027-01-04');
});
