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

test('#46 rejects single-digit runway numbers with directional suffixes', catalog(
  'Runways 9L, 1R and 5C without a leading zero.',
  'Each is rejected and an equivalent 09L runway is accepted.',
  'Keep custom runway identifiers consistent with airport database formatting.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  for (const runway of ['9L', '1R', '5C']) {
    await fillRunway(page, runway);
    await page.locator('#custom-airport-form button[type=submit]').click();
    await expect(page.locator('#custom-airport-error')).toContainText('valid runway identifier');
  }
  await fillRunway(page, '09L');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09L');
});

test('#35 deleting an already removed runway preserves other runways', catalog(
  'Two open editors where one deletes a runway still shown by the other.',
  'The second deletion refreshes its stale list without deleting another runway.',
  'Guard stale same-runway deletion across tabs.'), async ({ page, context }) => {
  await page.addInitScript(() => window.addEventListener('storage', (event) => event.stopImmediatePropagation()));
  await openApp(page);
  await openEditor(page);
  for (const runway of ['01', '02']) {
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
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).map(row => row.RWY))).toEqual(['02']);
  await page.locator('.custom-airport-item').filter({ hasText: 'RWY 01' }).getByText('Delete').click();
  await expect(page.locator('#custom-airport-list')).not.toContainText('RWY 01');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).map(row => row.RWY))).toEqual(['02']);
});

test('#37 failed source activation preserves saved Landing choices', catalog(
  'A verified database-only plan and malformed saved custom airport data.',
  'Failed activation leaves saved Landing choices unchanged and restores their display.',
  'Avoid erasing historical verified choices when an airport source change fails.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: `TAF ${icao} 020900Z 0209/0318 09005KT 9999 SCT030` });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ body: `${icao} 021000Z 09005KT 15/10 Q1013` });
    return route.fallback();
  });
  await openApp(page);
  const cards = page.locator('.dispatch-card');
  for (const index of [0, 1, 2]) {
    await cards.nth(index).locator('[data-field="icao"]').fill('ESSA');
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
  }
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await page.locator('#dispatch-verify').click();
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('dispatch_verified_landing_'));
    localStorage.setItem('custom_airports', '{invalid');
    return { key, value: localStorage.getItem(key) };
  });
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).not.toBeChecked();
  await expect(page.locator('#airport-selection-error')).toContainText('Could not switch airport source');
  expect(await page.evaluate((key) => localStorage.getItem(key), saved.key)).toBe(saved.value);
  await expect(page.locator('#landing-dispatch-selection')).not.toHaveAttribute('hidden', '');
});

test('#37 manual departure weather permits verification after invalidation', catalog(
  'A verified custom departure is edited; its METAR becomes unavailable while alternate weather remains available.',
  'Dispatch invalidates the plan and permits a new calculation and verification using manual departure weather.',
  'Verify manual-weather recovery after an airport source invalidates Dispatch.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  let customWeatherUnavailable = false;
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: `TAF ${icao} 020900Z 0209/0318 09005KT 9999 SCT030` });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      if (icao === 'ZZZZ' && customWeatherUnavailable) return route.fulfill({ status: 503, body: 'Unavailable' });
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
    await cards.nth(index).locator('[data-field="icao"]').fill(index ? 'ESSA' : 'ZZZZ');
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
  }
  const verify = page.locator('#dispatch-verify');
  await expect(verify).toBeEnabled({ timeout: 30000 });
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').getByText('Edit').click();
  await page.locator('#ca-tora').fill('2900');
  customWeatherUnavailable = true;
  await page.locator('#custom-airport-form button[type=submit]').click();
  await page.locator('#custom-airport-confirm-dialog').getByRole('button', { name: 'Yes, save' }).click();
  await expect(verify).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#custom-airport-close').click();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await expect(page.locator('.dispatch-result-summary').first()).toContainText('METAR unavailable', { timeout: 30000 });
  await expect(verify).toBeDisabled();
  const departure = cards.first();
  await departure.locator('[data-field="useManual"]').check();
  for (const [field, value] of Object.entries({ windDir: '090', windSpeed: '5', oat: '15', qnh: '1013' })) {
    await departure.locator(`[data-field="${field}"]`).fill(value);
  }
  await expect(verify).toBeEnabled({ timeout: 30000 });
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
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

test('#37 confirms changes to a runway used on both flight pages', catalog(
  'An unchanged and then edited custom runway selected on Take-off and Landing.',
  'Unchanged data needs no confirmation; cancellation preserves values and confirmation saves the edit.',
  'Warn before changing runway performance data used on flight pages.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.locator('#custom-airport-close').click();
  await chooseAirport(page, 'to', 'ZZZZ', '09');
  await chooseAirport(page, 'ldg', 'ZZZZ', '09');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').getByText('Edit').click();
  await page.locator('#custom-airport-form button[type=submit]').click();
  const confirmation = page.locator('#custom-airport-confirm-dialog');
  await expect(confirmation).toBeHidden();
  await page.locator('.custom-airport-item').getByText('Edit').click();
  await page.locator('#ca-tora').fill('2900');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(confirmation).toHaveClass(/next-leg-dialog/);
  await expect(confirmation).toContainText('Take-off and Landing');
  await expect(confirmation).toContainText('performance data will change');
  await expect(confirmation.getByRole('button', { name: 'No' })).toBeFocused();
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#ca-tora')).toHaveValue('2900');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports'))[0]['TORA [m] (C6)'])).toBe('3000');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await confirmation.getByRole('button', { name: 'Yes, save' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports'))[0]['TORA [m] (C6)'])).toBe('2900');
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
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.locator('#dispatch-verify').click();
  await page.locator('#dispatch-verify').click();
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
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  expect(weatherRequests.metar).toBeGreaterThan(requestsBeforeSourceChange.metar);
  expect(weatherRequests.taf).toBeGreaterThan(requestsBeforeSourceChange.taf);
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#page-takeoff')).toBeVisible();
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Edit').click();
  const requestsBeforeEdit = { ...weatherRequests };
  weatherUnavailable = true;
  await page.locator('#ca-tora').fill('2900');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(confirmation).toContainText('Dispatch uses this airport');
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#ca-tora')).toHaveValue('2900');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await confirmation.getByRole('button', { name: 'Yes, save' }).click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#landing-dispatch-selection')).toBeHidden();
  await page.locator('#custom-airport-close').click();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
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

for (const operation of ['save', 'delete']) {
  test(`#48 reports a source refresh failure after a successful ${operation}`, catalog(
    `A custom runway ${operation} succeeds but subsequent reads of saved airports are denied.`,
    'The saved change is retained, Dispatch is blocked, the editor explains recovery, and no unhandled error occurs.',
    'Keep source changes safe and recoverable when storage fails after a successful write.'), async ({ page }) => {
    await openApp(page);
    await openEditor(page);
    if (operation === 'delete') {
      await fillRunway(page);
      await page.locator('#custom-airport-form button[type=submit]').click();
      await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
    } else await fillRunway(page);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.evaluate(() => {
      window.originalAirportSetItem = Storage.prototype.setItem;
      window.originalAirportGetItem = Storage.prototype.getItem;
      let blocked = false;
      Storage.prototype.setItem = function(key, value) {
        const result = window.originalAirportSetItem.call(this, key, value);
        if (key === 'custom_airports') blocked = true;
        return result;
      };
      Storage.prototype.getItem = function(key) {
        if (blocked && key === 'custom_airports') throw new DOMException('Denied', 'SecurityError');
        return window.originalAirportGetItem.call(this, key);
      };
    });
    if (operation === 'save') await page.locator('#custom-airport-form button[type=submit]').click();
    else await page.locator('.custom-airport-item').getByText('Delete').click();
    await expect(page.locator('#custom-airport-error')).toContainText('change was saved');
    await expect(page.locator('#dispatch-update')).toBeDisabled();
    if (operation === 'save') await expect(page.locator('#ca-rwy')).toHaveValue('09');
    expect(await page.evaluate(() => JSON.parse(window.originalAirportGetItem.call(localStorage, 'custom_airports')).length)).toBe(operation === 'save' ? 1 : 0);
    expect(errors).toEqual([]);
    await page.evaluate(() => {
      Storage.prototype.setItem = window.originalAirportSetItem;
      Storage.prototype.getItem = window.originalAirportGetItem;
    });
    await page.reload();
    await expect(page.locator('#global-registration')).toBeEnabled();
    await expect(page.locator('#dispatch-update')).toBeEnabled();
  });
}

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

test('#48 recovers from malformed saved airport data without deleting it', catalog(
  'Malformed custom-airport data enabled during app startup.',
  'The user can confirm disabling the source and reload while the original data remains unchanged.',
  'Permit recovery from corrupt saved data without silently discarding it.'), async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    localStorage.setItem('custom_airports', '{invalid');
    localStorage.setItem('custom_airport_enabled', 'true');
  });
  await page.reload();
  await expect(page.locator('main')).toBeHidden();
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  const confirmation = page.locator('#custom-airport-confirm-dialog');
  await expect(confirmation).toContainText('saved data will be kept');
  await Promise.all([
    page.waitForEvent('load'),
    confirmation.getByRole('button', { name: 'Yes, disable' }).click(),
  ]);
  await expect(page.locator('#global-registration')).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('custom_airports'))).toBe('{invalid');
  expect(await page.evaluate(() => localStorage.getItem('custom_airport_enabled'))).toBe('false');
});

test('#48 refuses to overwrite a malformed saved row', catalog(
  'A saved airport list containing a malformed entry and a new valid runway.',
  'Saving is rejected and the original list and entered runway are preserved.',
  'Avoid silently discarding malformed saved entries.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  const raw = '[{"ICAO":"ZZZZ","RWY":"09"},{"ICAO":"bad","RWY":"10"}]';
  await page.evaluate((value) => localStorage.setItem('custom_airports', value), raw);
  await fillRunway(page, '11');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-error')).toContainText('Could not read');
  await expect(page.locator('#ca-rwy')).toHaveValue('11');
  expect(await page.evaluate(() => localStorage.getItem('custom_airports'))).toBe(raw);
});

test('#48 completes a source change when saving airport selection fails', catalog(
  'Enabling custom airports when saving a flight-page selection fails.',
  'The source remains enabled, Dispatch controls recover, and the user sees the persistence error.',
  'Avoid a partially applied source transition after a storage failure.'), async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    window.originalAirportSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'selected_to_airport_icao') throw new DOMException('Full', 'QuotaExceededError');
      return window.originalAirportSetItem.call(this, key, value);
    };
  });
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await expect(page.locator('#airport-selection-error')).toContainText('selections could not be saved');
  await expect(page.locator('#dispatch-update')).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('custom_airport_enabled'))).toBe('true');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalAirportSetItem; });
});

test('#37 warns before deleting an airport in saved Landing choices', catalog(
  'A previously verified custom alternate no longer present in the editable Dispatch inputs.',
  'Deleting the airport warns that saved verified Landing choices will be cleared.',
  'Explain the effect of deleting an airport used by a saved verified Landing choice.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: `TAF ${icao} 020900Z 0209/0318 09005KT 9999 SCT030` });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ body: `${icao} 021000Z 09005KT 15/10 Q1013` });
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
    await cards.nth(index).locator('[data-field="icao"]').fill(index === 2 ? 'ZZZZ' : 'ESSA');
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
  }
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await page.locator('#dispatch-verify').click();
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  await page.locator('#dispatch-verify').click();
  await cards.nth(2).locator('[data-field="icao"]').fill('ESSA');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('.custom-airport-item').getByText('Edit').click();
  await page.locator('#ca-tora').fill('2900');
  await page.locator('#custom-airport-form button[type=submit]').click();
  const confirmation = page.locator('#custom-airport-confirm-dialog');
  await expect(confirmation).toContainText('Saved verified Landing choices will be cleared');
  await confirmation.getByRole('button', { name: 'No' }).click();
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await expect(confirmation).toContainText('Saved verified Landing choices will be cleared');
  await confirmation.getByRole('button', { name: 'No' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
});

test('#35 deletes only the matching airport when runway identifiers coincide', catalog(
  'Two custom airports with runway 09 and a second browser tab.',
  'Deleting one runway preserves the other airport and runway.',
  'Ensure runway deletion uses the airport as well as runway identifier.'), async ({ page, context }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await fillRunway(page);
  await page.locator('#ca-icao').fill('ZZZY');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZY RWY 09');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#global-registration')).toBeEnabled();
  await other.locator('#settings-toggle').click();
  await other.locator('#edit-custom-airports-button').click();
  await other.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Delete').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).map(row => row.ICAO))).toEqual(['ZZZY']);
});

test('#46 treats legacy runway markup as text in Dispatch options', catalog(
  'A legacy custom runway containing HTML markup characters.',
  'The runway appears as literal option text and creates no injected element.',
  'Safely display legacy runway names while accepting existing saved data.'), async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => localStorage.setItem('custom_airports', JSON.stringify([{ ICAO: 'ZZZZ', RWY: '09"><img src=x>' }])));
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  const card = page.locator('.dispatch-card').first();
  await card.locator('[data-field="icao"]').fill('ZZZZ');
  await expect(card.locator('[data-field="runway"]')).toContainText('09"><img src=x>');
  await expect(card.locator('img')).toHaveCount(0);
});

test('#48 preserves a runway when deleting it fails in storage', catalog(
  'A saved custom runway and a storage quota failure while deleting it.',
  'The error is shown and the original runway remains in storage and the editor.',
  'Prevent data loss or false success when deletion cannot be saved.'), async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.evaluate(() => {
    window.originalAirportSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'custom_airports') throw new DOMException('Full', 'QuotaExceededError');
      return window.originalAirportSetItem.call(this, key, value);
    };
  });
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await expect(page.locator('#custom-airport-error')).toContainText('Could not delete');
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).length)).toBe(1);
  await page.evaluate(() => { Storage.prototype.setItem = window.originalAirportSetItem; });
});

test('#48 restores the source setting when its storage write fails', catalog(
  'An attempt to enable custom airports while the setting cannot be written.',
  'The checkbox remains disabled and an actionable error is displayed.',
  'Prevent the interface from claiming that an unsaved source setting was applied.'), async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    window.originalAirportSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'custom_airport_enabled') throw new DOMException('Full', 'QuotaExceededError');
      return window.originalAirportSetItem.call(this, key, value);
    };
  });
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).not.toBeChecked();
  await expect(page.locator('#airport-selection-error')).toContainText('Could not change custom airport setting');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalAirportSetItem; });
});

test('#37 ignores delayed weather from a superseded airport source', catalog(
  'A custom airport source is disabled while its Dispatch weather request is pending.',
  'A late weather response cannot restore verification for the removed source.',
  'Prevent obsolete asynchronous weather from validating a changed runway source.'), async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00Z'));
  let release;
  let requested;
  let delivered;
  const pending = new Promise((resolve) => { release = resolve; });
  const started = new Promise((resolve) => { requested = resolve; });
  const finished = new Promise((resolve) => { delivered = resolve; });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao') || url.searchParams.get('ids');
    if (icao === 'ZZZZ' && /metar/i.test(`${url.hostname}${url.pathname}`)) {
      requested();
      await pending;
      await route.fulfill({ body: 'ZZZZ 021000Z 09005KT 15/10 Q1013' }).catch(() => {});
      delivered();
      return;
    }
    if (url.pathname.endsWith('/taf.txt')) return route.fulfill({ body: `TAF ${icao} 020900Z 0209/0318 09005KT 9999 SCT030` });
    if (icao && /metar/i.test(`${url.hostname}${url.pathname}`)) return route.fulfill({ body: `${icao} 021000Z 09005KT 15/10 Q1013` });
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
    await cards.nth(index).locator('[data-field="icao"]').fill(index ? 'ESSA' : 'ZZZZ');
    await cards.nth(index).locator('[data-field="rwcc"]').selectOption('6');
  }
  await started;
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').click();
  await page.locator('#custom-airport-confirm-dialog').getByRole('button', { name: 'Yes, disable' }).click();
  release();
  await finished;
  await expect(page.locator('#custom-airport-checkbox')).not.toBeChecked();
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.dispatch-result').first()).not.toContainText('Departure passes');
});
