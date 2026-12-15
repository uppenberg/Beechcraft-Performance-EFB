const { test, expect } = require('./support/coverage-test');
const { openApp, blockExternalRequests, setServerMode, chooseAirport } = require('./support/app-helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
});

async function openEditor(page) {
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await page.locator('#edit-custom-airports-button').click();
}

async function fillRunway(page, runway = '09') {
  const fields = { 'ca-icao': 'ZZZZ', 'ca-rwy': runway, 'ca-elev': '0', 'ca-tora': '3000',
    'ca-toda': '3000', 'ca-asda': '3000', 'ca-lda': '3000', 'ca-slope': '0', 'ca-hdg': '90', 'ca-grad': '2.5' };
  for (const [id, value] of Object.entries(fields)) await page.locator(`#${id}`).fill(value);
}

const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('#35 deletes the intended runway from a stale editor', catalog(
  'Three saved custom runways and two browser tabs sharing storage.',
  'Deleting 01 in one tab and 02 in the other leaves only runway 03.',
  'Prevent deletion of the wrong runway from an outdated list.'), async ({ page, context }) => {
  await openApp(page);
  await openEditor(page);
  for (const runway of ['01', '02', '03']) {
    await fillRunway(page, runway);
    await page.locator('#custom-airport-form button[type=submit]').click();
    await expect(page.locator('#custom-airport-list')).toContainText(`RWY ${runway}`);
  }
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#global-registration')).toBeEnabled();
  await other.locator('#settings-toggle').click();
  await other.locator('#edit-custom-airports-button').click();
  await other.locator('.custom-airport-item').filter({ hasText: 'RWY 01' }).getByText('Delete').click();
  await page.locator('.custom-airport-item').filter({ hasText: 'RWY 02' }).getByText('Delete').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).map(row => row.RWY))).toEqual(['03']);
});

test('#46 rejects malformed runway identifiers', catalog(
  'A custom runway identifier containing a quote and a space.',
  'The editor reports an identifier error and does not save the runway.',
  'Prevent invalid new runway identifiers from entering the custom airport list.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page, 'A" B');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-error')).toContainText('valid runway identifier');
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways');
});

test('#37 warns before removing a runway selected on Take-off and Landing', catalog(
  'A custom runway selected on both Take-off and Landing.',
  'Disabling or deleting warns about both pages; cancellation retains the runway and confirming deletion clears both selections.',
  'Make affected flight-page selections visible before a runway becomes unavailable.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.locator('#custom-airport-close').click();
  await chooseAirport(page, 'to', 'ZZZZ', '09');
  await chooseAirport(page, 'ldg', 'ZZZZ', '09');
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  const confirmation = page.locator('#custom-airport-confirm-dialog');
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toHaveClass(/next-leg-dialog/);
  await expect(confirmation.getByRole('button', { name: 'No' })).toBeFocused();
  await expect(confirmation).toContainText('Take-off and Landing');
  await expect(confirmation).toContainText('Saved custom airports will be kept');
  await page.keyboard.press('Escape');
  await expect(confirmation).toBeHidden();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await expect(confirmation).toContainText('Take-off and Landing');
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await expect(page.locator('#to-airport-icao')).toHaveValue('ZZZZ');
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await confirmation.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
});

test('#37 invalidates Dispatch when a selected custom source is disabled', catalog(
  'A verified Dispatch plan using a custom airport and a separate unused custom airport.',
  'Unrelated changes preserve verification; cancellation preserves state; disabling or deleting the used airport removes verification.',
  'Prevent verification based on unavailable custom runway data.'), async ({ page }) => {
  const weatherRequests = { metar: 0, taf: 0 };
  let weatherUnavailable = false;
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) {
      weatherRequests.taf += 1;
      if (weatherUnavailable) return route.fulfill({ status: 503, body: 'Unavailable' });
      return route.fulfill({ body: `TAF ${icao} 020900Z 0209/0318 09005KT 9999 SCT030` });
    }
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      weatherRequests.metar += 1;
      if (weatherUnavailable) return route.fulfill({ status: 503, body: 'Unavailable' });
      return route.fulfill({ body: `${icao} 021000Z 09005KT 15/10 Q1013` });
    }
    return route.fallback();
  });
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.locator('#custom-airport-close').click();
  const cards = page.locator('.dispatch-card');
  for (const index of [0, 1, 2]) {
    const card = cards.nth(index);
    await card.locator('[data-field="icao"]').fill(index ? 'ESSA' : 'ZZZZ');
    await card.locator('[data-field="rwcc"]').selectOption('6');
  }
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  const requestsBeforeInputChange = { ...weatherRequests };
  await cards.nth(0).locator('[data-field="rwcc"]').selectOption('5');
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  expect(weatherRequests.metar).toBeGreaterThan(requestsBeforeInputChange.metar);
  expect(weatherRequests.taf).toBeGreaterThan(requestsBeforeInputChange.taf);
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  const requestsBeforeSourceChange = { ...weatherRequests };
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await fillRunway(page);
  await page.locator('#ca-icao').fill('ZZZY');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZY RWY 09');
  await page.locator('#custom-airport-close').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  const confirmation = page.locator('#custom-airport-confirm-dialog');
  await expect(confirmation).toContainText('Saved custom airports will be kept');
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#custom-airport-checkbox').click();
  await confirmation.getByRole('button', { name: 'Yes, disable' }).click();
  await expect(page.locator('#custom-airport-checkbox')).not.toBeChecked();
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await expect(page.locator('#dispatch-status')).not.toHaveText('All required locations pass.');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).length)).toBe(2);
  await page.reload();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  expect(weatherRequests.metar).toBeGreaterThan(requestsBeforeSourceChange.metar);
  expect(weatherRequests.taf).toBeGreaterThan(requestsBeforeSourceChange.taf);
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Edit').click();
  const requestsBeforeEdit = { ...weatherRequests };
  weatherUnavailable = true;
  await page.locator('#ca-tora').fill('2900');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await page.locator('#custom-airport-close').click();
  await expect(page.locator('.dispatch-result-summary').first()).toContainText('METAR unavailable', { timeout: 30000 });
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  weatherUnavailable = false;
  await page.locator('#dispatch-update').click();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  expect(weatherRequests.metar).toBeGreaterThan(requestsBeforeEdit.metar);
  expect(weatherRequests.taf).toBeGreaterThan(requestsBeforeEdit.taf);
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  // Simulate a saved plan being reopened after its custom runway was changed
  // while another registration was active.
  await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('custom_airports'));
    rows.find((row) => row.ICAO === 'ZZZZ')['TORA [m] (C6)'] = '2800';
    localStorage.setItem('custom_airports', JSON.stringify(rows));
  });
  await page.reload();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Delete').click();
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Delete').click();
  await expect(confirmation).toContainText('Dispatch uses this airport');
  await confirmation.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.locator('#custom-airport-list')).not.toContainText('ZZZZ RWY 09');
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZY RWY 09');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
});

test('#48 retains form data after storage rejects a save and permits retry', catalog(
  'A valid custom runway while the custom-airports storage write throws a quota error.',
  'An error is displayed, form values remain, and the runway saves after storage is restored.',
  'Allow recovery from storage failures without losing entered runway data.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.evaluate(() => {
    window.originalAirportSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'custom_airports') throw new DOMException('Full', 'QuotaExceededError');
      return window.originalAirportSetItem.call(this, key, value);
    };
  });
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-error')).toContainText('Could not save');
  await expect(page.locator('#ca-rwy')).toHaveValue('09');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalAirportSetItem; });
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
});

test('#48 does not overwrite stored runways when reading storage fails', catalog(
  'A saved custom runway and a new runway while reading custom-airports storage is denied.',
  'An error is displayed, the form remains filled, and the existing saved runway is unchanged.',
  'Prevent a failed storage read from overwriting the saved runway list.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await fillRunway(page, '10');
  await page.evaluate(() => {
    window.originalAirportGetItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === 'custom_airports') throw new DOMException('Denied', 'SecurityError');
      return window.originalAirportGetItem.call(this, key);
    };
  });
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-error')).toContainText('Could not read');
  await expect(page.locator('#ca-rwy')).toHaveValue('10');
  await page.evaluate(() => { Storage.prototype.getItem = window.originalAirportGetItem; });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).map(row => row.RWY))).toEqual(['09']);
});

test('#37 recovers Dispatch controls when enabling an invalid airport source fails', catalog(
  'An invalid saved custom-airport list while custom airports are disabled.',
  'Enabling reports the failure, restores the setting and permits Dispatch updates against the unchanged source.',
  'Avoid leaving Dispatch disabled after an airport source change is rolled back.'), async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => localStorage.setItem('custom_airports', '{invalid'));
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).not.toBeChecked();
  await expect(page.locator('#airport-selection-error')).toContainText('Could not switch airport source');
  await expect(page.locator('#dispatch-update')).toBeEnabled();
});

test('#48 blocks disabling when custom-airport storage cannot be read', catalog(
  'Custom airports enabled while reading their saved data fails.',
  'The setting remains enabled and an actionable storage error is shown.',
  'Do not bypass the impact warning when the saved airport list cannot be read.'), async ({ page }) => {
  await openApp(page);
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await page.evaluate(() => {
    window.originalAirportGetItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === 'custom_airports') throw new DOMException('Denied', 'SecurityError');
      return window.originalAirportGetItem.call(this, key);
    };
  });
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await expect(page.locator('#airport-selection-error')).toContainText('Could not read saved custom airports');
  await page.evaluate(() => { Storage.prototype.getItem = window.originalAirportGetItem; });
});
