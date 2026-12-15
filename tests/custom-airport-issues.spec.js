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

test('#35 deletes the intended runway from a stale editor', async ({ page, context }) => {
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

test('#46 rejects malformed runway identifiers', async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page, 'A" B');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-error')).toContainText('valid runway identifier');
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways');
});

test('#37 warns before removing a runway selected on Take-off and Landing', async ({ page }) => {
  await openApp(page);
  await openEditor(page);
  await fillRunway(page);
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.locator('#custom-airport-close').click();
  await chooseAirport(page, 'to', 'ZZZZ', '09');
  await chooseAirport(page, 'ldg', 'ZZZZ', '09');
  await page.locator('#settings-toggle').click();
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Take-off and Landing');
    expect(dialog.message()).toContain('Saved custom airports will be kept');
    await dialog.dismiss();
  });
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await page.locator('#edit-custom-airports-button').click();
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Take-off and Landing');
    await dialog.dismiss();
  });
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await expect(page.locator('#to-airport-icao')).toHaveValue('ZZZZ');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('.custom-airport-item').getByText('Delete').click();
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways');
  await expect(page.locator('#to-airport-icao')).toHaveValue('');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('');
});

test('#37 invalidates Dispatch when a selected custom source is disabled', async ({ page }) => {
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
    const card = cards.nth(index);
    await card.locator('[data-field="icao"]').fill(index ? 'ESSA' : 'ZZZZ');
    await card.locator('[data-field="rwcc"]').selectOption('6');
  }
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  await fillRunway(page);
  await page.locator('#ca-icao').fill('ZZZY');
  await page.locator('#custom-airport-form button[type=submit]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZY RWY 09');
  await page.locator('#custom-airport-close').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Saved custom airports will be kept');
    await dialog.dismiss();
  });
  await page.locator('#custom-airport-checkbox').click();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#custom-airport-checkbox').uncheck();
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#dispatch-status')).not.toHaveText('All required locations pass.');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('custom_airports')).length)).toBe(2);
  await page.reload();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#settings-toggle').click();
  await page.locator('#custom-airport-checkbox').check();
  await expect(page.locator('#dispatch-verify')).toBeEnabled({ timeout: 30000 });
  await page.locator('#dispatch-verify').click();
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#settings-toggle').click();
  await page.locator('#edit-custom-airports-button').click();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Delete').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Dispatch uses this airport');
    await dialog.accept();
  });
  await page.locator('.custom-airport-item').filter({ hasText: 'ZZZZ' }).getByText('Delete').click();
  await expect(page.locator('#custom-airport-list')).not.toContainText('ZZZZ RWY 09');
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZY RWY 09');
  await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#dispatch-verify')).toBeDisabled();
});

test('#48 retains form data after storage rejects a save and permits retry', async ({ page }) => {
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

test('#48 does not overwrite stored runways when reading storage fails', async ({ page }) => {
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
