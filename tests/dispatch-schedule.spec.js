const { test, expect } = require('./support/coverage-test');
const { openApp } = require('./support/app-helpers');
test.use({ serviceWorkers: 'block' });
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('overnight Dispatch uses one explicit date for forecast and alternate advice', catalog(
  'Fresh Dispatch at 23:00 UTC, departure 23:30 and a TAF changing at midnight.',
  'Arrivals roll to tomorrow; both weather paths use that date and reload retains it.',
  'Cover P2 dates and P3 fresh alternate weather together.'), async ({ page }) => {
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
  for (const index of [0, 1, 2]) await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
  await expect(cards.nth(2).locator('.dispatch-taf-source')).toContainText('2026-12-03 01:30 UTC');
  await expect(cards.nth(2).locator('[data-field="windDir"]')).toHaveValue('20');
  await expect(page.locator('.dispatch-alternate-assessment')).toHaveText('Possible alternate');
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

test('legacy Dispatch dates require review before weather retrieval', catalog(
  'Restore date-less inputs across midnight.', 'Suggested dates are visible and calculation waits for confirmation.',
  'Prevent silent migration of unknown flight dates.'), async ({ page }) => {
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
  await expect(page.getByRole('button', { name: 'Confirm flight dates' })).toBeVisible();
  await expect(page.locator('.dispatch-card').nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-03');
  await page.locator('#dispatch-update').click();
  await expect(page.locator('.dispatch-result').first()).toHaveClass(/is-failing/);
  await expect(page.locator('.dispatch-result').first()).toContainText('Review and confirm the saved flight dates.');
  expect(weatherRequests).toBe(0);
  await page.locator('.dispatch-card').nth(1).locator('[data-field="date"]').fill('2026-12-05');
  await page.reload();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(page.locator('.dispatch-card').nth(1).locator('[data-field="date"]')).toHaveValue('2026-12-05');
  await page.getByRole('button', { name: 'Confirm flight dates' }).click();
  await expect(page.getByRole('button', { name: 'Confirm flight dates' })).toBeHidden();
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
  await page.getByRole('combobox', { name: 'Find a preset' }).fill('NIGHT');
  await page.getByRole('option', { name: /NIGHT/ }).click();
  await expect(cards.nth(0).locator('[data-field="date"]')).toHaveValue('2026-12-31');
  for (const index of [1, 2, 3]) await expect(cards.nth(index).locator('[data-field="date"]')).toHaveValue('2027-01-01');
  await expect(cards.nth(2).locator('[data-field="time"]')).toHaveValue('01:00');
  await expect(cards.nth(3).locator('[data-field="time"]')).toHaveValue('02:30');
  await cards.nth(0).locator('[data-field="date"]').fill('2027-01-03');
  for (const index of [1, 2, 3]) await expect(cards.nth(index).locator('[data-field="date"]')).toHaveValue('2027-01-04');
});
