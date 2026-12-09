const { test, expect } = require('./support/coverage-test');
const { openApp, stubMetarRequests, waitForAppInitialization } = require('./support/app-helpers');

test.use({ serviceWorkers: 'block' });
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

for (const [registration, takeoffMass, landingMass] of [
  ['SE-LTL', '11800', '11100'],
  ['SE-MHU', '15800', '15000'],
  ['SE-RIJ', '19000', '17800'],
]) {
  test(`start next leg clears Dispatch without changing flight pages for ${registration}`, catalog(
    `${registration}: Take-off ESSA 01L, mass ${takeoffMass}, RWCC 5; Landing ESNU 14, mass ${landingMass}, RWCC 4. Cancel once, then confirm next leg and reload.`,
    'Cancel preserves current data. Confirm clears Dispatch and unlocks it while preserving Take-off/Landing airports, runways, masses and RWCC values across reload.',
    'Verify next-leg reset is isolated to Dispatch and safely preserves the active flight-page data.'), async ({ page, context }) => {
    const requests = [];
    await stubMetarRequests(context, (icao) => requests.push(icao));
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await page.locator('#to-airport-icao').fill('ESSA');
    await page.locator('#to-airport-rwy').selectOption('01L');
    await page.locator('#to-mass').fill(takeoffMass);
    await page.locator('#to-rwcc').selectOption('5');
    await expect(page.locator('#start-next-leg')).toBeHidden();
    await page.locator('#landing-tab-button').click();
    await page.locator('#ldg-airport-icao').fill('ESNU');
    await page.locator('#ldg-airport-rwy').selectOption('14');
    await page.locator('#ldg-mass').fill(landingMass);
    await page.locator('#ldg-rwcc').selectOption('4');
    await expect(page.locator('#ldg-metar-display')).toContainText('ESNU');
    await page.locator('#start-next-leg').click();
    const dialog = page.locator('#next-leg-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'No', exact: true }).click();
    await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
    await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESNU');
    await expect(page.locator('#ldg-mass')).toHaveValue(landingMass);
    await expect(page.locator('#to-rwcc')).toHaveValue('5');
    await expect(page.locator('#ldg-rwcc')).toHaveValue('4');
    await page.locator('#start-next-leg').click();
    requests.length = 0;
    await page.locator('#next-leg-confirm').click();
    await expect(page.locator('#page-dispatch')).toBeVisible();
    await expect(page.locator('#dispatch-verify')).toHaveAttribute('aria-pressed', 'false');
    for (const card of await page.locator('.dispatch-card').all()) {
      await expect(card.locator('[data-field="runway"]')).toHaveValue('');
    }
    await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
    await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESNU');
    await expect(page.locator('#to-airport-rwy')).toHaveValue('01L');
    await expect(page.locator('#ldg-airport-rwy')).toHaveValue('14');
    await expect(page.locator('#to-mass')).toHaveValue(takeoffMass);
    await expect(page.locator('#ldg-mass')).toHaveValue(landingMass);
    await expect(page.locator('#to-rwcc')).toHaveValue('5');
    await expect(page.locator('#ldg-rwcc')).toHaveValue('4');
    await page.reload();
    await waitForAppInitialization(page);
    await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
    await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESNU');
    await expect(page.locator('#to-mass')).toHaveValue(takeoffMass);
    await expect(page.locator('#ldg-mass')).toHaveValue(landingMass);
    await expect(page.locator('#to-rwcc')).toHaveValue('5');
    await expect(page.locator('#ldg-rwcc')).toHaveValue('4');
  });
}

test('confirmation remains available when flight details are incomplete', catalog(
  'Open the next-leg confirmation from Landing while Take-off and Landing details are incomplete.',
  'No validation error blocks the confirmation action; the confirm button remains enabled.',
  'Verify the next-leg reset can recover from incomplete flight details.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.locator('#landing-tab-button').click();
  await page.locator('#start-next-leg').click();
  await expect(page.locator('#next-leg-error')).toBeHidden();
  await expect(page.locator('#next-leg-confirm')).toBeEnabled();
});

test('starting next leg leaves same-airport runway selections unchanged', catalog(
  'Take-off and Landing both use ESSA, with selected runways 01L and 19R.',
  'After confirming next leg, Take-off remains on 01L and Landing remains on 19R.',
  'Verify next-leg reset does not replace distinct runway selections when both legs use the same airport.'), async ({ page, context }) => {
  const requests = [];
  await stubMetarRequests(context, (icao) => requests.push(icao));
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.locator('#to-airport-icao').fill('ESSA');
  await page.locator('#to-airport-rwy').selectOption('01L');
  await page.locator('#landing-tab-button').click();
  await page.locator('#ldg-airport-icao').fill('ESSA');
  await page.locator('#ldg-airport-rwy').selectOption('19R');
  await expect(page.locator('#ldg-metar-display')).toContainText('ESSA');
  await page.locator('#start-next-leg').click();
  await page.locator('#next-leg-confirm').click();
  await expect(page.locator('#to-airport-rwy')).toHaveValue('01L');
  await expect(page.locator('#ldg-airport-rwy')).toHaveValue('19R');
});
