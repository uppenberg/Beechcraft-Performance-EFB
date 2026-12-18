const { test, expect } = require('./support/coverage-test');
test.use({ serviceWorkers: 'block' });
const dispatchCatalog = (input, pass, purpose, id) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
  ...(id ? [{ type: 'catalog-id', description: id }] : []),
] });
const regressionBaseline = require('./references/app-update-regression.json');
const startupSyncChanges = require('./references/startup-sync-changes.json');
const regressionReferences = Object.fromEntries(
  regressionBaseline.references.map((reference) => [reference.model, reference])
);
const {
  blockExternalRequests,
  chooseAirport,
  fillWeather,
  openApp,
  waitForAppInitialization,
  setServerMode,
} = require('./support/app-helpers');

const aircraftCases = [
  { model: 'BE20', registration: 'SE-LTL', takeoffValue: 'res-to-v1', landingValue: 'res-ldg-distdown' },
  { model: 'B190', registration: 'SE-MHU', takeoffValue: 'res-to-v1', landingValue: 'res-ldg-distdown' },
  { model: 'C56X', registration: 'SE-RIJ', takeoffValue: 'c56x-tora-status', landingValue: 'res-ldg-afm-distance' },
];

async function setSlider(page, id, value) {
  await page.locator(`#${id}`).evaluate((element, nextValue) => {
    element.value = String(nextValue);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function readFiniteOutput(page, id) {
  const text = (await page.locator(`#${id}`).textContent()).trim();
  expect(text, `${id} should contain a value`).not.toBe('');
  const value = Number(text.replaceAll(',', '').replace(/\s/g, ''));
  expect(Number.isFinite(value), `${id} should be numeric, got "${text}"`).toBeTruthy();
  return value;
}

test.beforeEach(async ({ context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
});

test('UI actions are externalized and delegated without inline event handlers', async ({ page }) => {
  await openApp(page, 'SE-LTL');

  await expect(page.locator('[onclick], [onchange], [oninput], [onkeydown], [onfocus]'))
    .toHaveCount(0);
  await page.locator('#landing-tab-button').click();
  await expect(page.locator('#page-landing')).toBeVisible();
});

test('takeoff runway availability checks restore serialized workbook input cells', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '15', qnh: '1013' });

  const result = await page.evaluate(() => {
    const candidate = BeechcraftApp.airports.getSelectedAirportRecord('to');

    const config = BeechcraftApp.state.CELL_MAPPING.takeoff;
    const sheet = BeechcraftApp.state.AppState.hfInstance.getSheetId(config.sheetName);
    const cellRefs = [
      config.inputs.airportAndRwy,
      ...Object.values(BeechcraftApp.state.AIRPORT_LOOKUP_CELLS_BY_PAGE.to),
    ];
    const addresses = cellRefs.map((cellRef) => {
      const position = BeechcraftApp.workbookEngine.parseCellRef(cellRef);
      return { sheet, col: position.col, row: position.row };
    });
    const before = addresses.map((address) =>
      BeechcraftApp.state.AppState.hfInstance.getCellSerialized(address) ?? null
    );
    const evaluate = BeechcraftApp.airports.evaluateTakeoffRunwayAvailability;
    const full = evaluate(candidate);
    const short = evaluate({ ...candidate, 'TORA [m] (C6)': 1 });
    const after = addresses.map((address) =>
      BeechcraftApp.state.AppState.hfInstance.getCellSerialized(address) ?? null
    );

    return { full, short, before, after };
  });

  expect(result.full).toEqual({ available: true, reasons: [] });
  expect(result.short.available).toBe(false);
  expect(result.short.reasons).toContain('TOR exceeds TORA');
  expect(result.after).toEqual(result.before);
});

test('independent workbook calculations leave the live workbook unchanged', dispatchCatalog('An active BE20 workbook and a copied workbook with a changed mass.', 'The copy initially matches while changes leave the live workbook unchanged.', 'Verify workbook isolation.'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '15', qnh: '1013' });
  const result = await page.evaluate(async () => {
    const { createIndependentWorkbook } = await import('/js/dispatch-ui.js');
    const source = BeechcraftApp.state.AppState.hfInstance;
    const sheet = source.getSheetId('Take-off');
    const address = { sheet, col: 2, row: 13 };
    const before = source.getCellSerialized(address);
    const copy = createIndependentWorkbook(source, HyperFormula);
    try {
      const originalValue = copy.getValue('Take-off', 'C14');
      const originalOutput = copy.getValue('Take-off', 'C35');
      copy.setValues('Take-off', { C14: 10000 });
      return {
        before, originalValue, originalOutput,
        changed: copy.getValue('Take-off', 'C14'),
        after: source.getCellSerialized(address),
        liveOutput: source.getCellValue({ sheet, col: 2, row: 34 }),
      };
    } finally { copy.destroy(); }
  });
  expect(result.originalValue).toBe(result.before);
  expect(result.originalOutput).toBe(result.liveOutput);
  expect(result.changed).toBe(10000);
  expect(result.after).toBe(result.before);
});

test('Dispatch displays takeoff runway-distance checks from entered inputs', dispatchCatalog('BE20 Dispatch departure at ESSA with manual runway, weather and take-off setup.', 'The expanded departure result shows takeoff distance checks and does not change Take-off inputs.', 'Verify the pilot-visible Dispatch runway assessment.', 'T-F05B75F4'), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '15', qnh: '1013' });
  const liveTor = await readFiniteOutput(page, 'check-tor-val');
  await page.getByRole('button', { name: 'Dispatch', exact: true }).click();
  const departure = page.locator('.dispatch-card').nth(0);
  await departure.locator('[data-field="icao"]').fill('ESSA');
  await departure.locator('[data-field="rwcc"]').selectOption('6');
  await departure.locator('[data-field="mass"]').fill('12500');
  await departure.locator('[data-field="useManual"]').check();
  for (const [field, value] of Object.entries({ windDir: '020', windSpeed: '8', oat: '15', qnh: '1013' })) {
    await departure.locator(`[data-field="${field}"]`).fill(value);
  }
  await page.locator('#dispatch-update').click();
  const summary = page.locator('.dispatch-result-summary').first();
  await expect(summary).toContainText('Pass');
  await summary.click();
  const result = page.locator('.dispatch-result').first();
  const takeoffDistance = result.locator('.runway-exceedance-card').filter({ hasText: 'Takeoff distance' });
  await expect(takeoffDistance).toHaveCount(1);
  await expect(takeoffDistance).toHaveAttribute('data-status', 'green');
  await expect(takeoffDistance.locator('strong')).toContainText('TOR');
  await expect(takeoffDistance.locator('strong')).toContainText('TOD');
  await expect(takeoffDistance.locator('strong')).toContainText('ASD');
  const dispatchTor = Number((await takeoffDistance.locator('strong').textContent()).match(/TOR ([\d,]+)/)[1].replaceAll(',', ''));
  expect(dispatchTor).toBeCloseTo(liveTor, 0);
  await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
});

test('C56X runway evaluation accepts separate inputs without changing the live page', dispatchCatalog('C56X runway and explicit valid and invalid input snapshots.', 'The valid snapshot agrees with the live check and the invalid one fails without page changes.', 'Verify explicit C56X runway inputs.'), async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await chooseAirport(page, 'to', 'EFHK', '22R');
  await fillWeather(page, 'to', { direction: '220', speed: '8', oat: '10', qnh: '1013' });
  const result = await page.evaluate(() => {
    const app = BeechcraftApp;
    const airport = app.airports.getSelectedAirportRecord('to');
    const read = (field) => document.getElementById(`to-${field}`).value;
    const inputs = {
      windDir: read('wind-dir'), windSpeed: read('wind-spd'), oat: read('oat'), qnh: read('qnh'),
      mass: read('mass'), flaps: read('flaps'), antiIce: read('anti-ice'), rwcc: read('rwcc'),
      reversers: read('reversers'), deice: read('deice'),
    };
    const live = app.airports.evaluateTakeoffRunwayAvailability(airport);
    const separate = app.airports.evaluateC56xTakeoffRunwayAvailability(airport, inputs);
    const invalid = app.airports.evaluateC56xTakeoffRunwayAvailability(airport, { ...inputs, qnh: '' });
    return { live, separate, invalid, qnhAfter: read('qnh'), selection: app.state.AppState.airportSelection.to.icao };
  });
  expect(result.separate).toEqual(result.live);
  expect(result.invalid.available).toBe(false);
  expect(result.qnhAfter).toBe('1013');
  expect(result.selection).toBe('EFHK');
});

for (const aircraft of aircraftCases) {
  test(`${aircraft.model}: rejected typed wind speed restores calculations`, dispatchCatalog(
    'Valid weather, then select wind speed and type minus followed by 5.',
    'The prior wind speed returns, the field is flagged and results recover without another edit.',
    'Keep weather and calculated results coherent after a rejected speed.'), async ({ page }) => {
    await openApp(page, aircraft.registration);
    for (const prefix of ['to', 'ldg']) {
      await page.getByRole('button', { name: prefix === 'to' ? 'Take-off' : 'Landing', exact: true }).click();
      await chooseAirport(page, prefix, 'EFHK', '22R');
      await fillWeather(page, prefix, { direction: '220', speed: '8', oat: '10', qnh: '1013' });
      const card = page.locator(prefix === 'to' ? '#takeoff-exceedance-card' : '#landing-exceedance-card');
      const wind = page.locator(`#${prefix}-wind-spd`);
      await expect(card).toHaveClass(/is-within-limits/);
      await wind.focus();
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.press('-');
      expect(await wind.evaluate((input) => input.validity.badInput)).toBe(true);
      await expect(card).not.toHaveClass(/is-within-limits/);
      await page.keyboard.press('5');
      await expect(wind).toHaveValue('8');
      await expect(wind).toHaveAttribute('aria-invalid', 'true');
      await expect(card).toHaveClass(/is-within-limits/);
    }
  });
  test(`${aircraft.model}: rejected typed wind direction restores calculations`, dispatchCatalog(
    'Valid weather, then select wind direction and type minus followed by 1.',
    'Results become unavailable during the incomplete entry and recover with the restored direction.',
    'Keep weather and calculated results coherent after a rejected entry.'), async ({ page }) => {
    await openApp(page, aircraft.registration);
    for (const prefix of ['to', 'ldg']) {
      await page.getByRole('button', { name: prefix === 'to' ? 'Take-off' : 'Landing', exact: true }).click();
      await chooseAirport(page, prefix, 'EFHK', '22R');
      await fillWeather(page, prefix, { direction: '220', speed: '8', oat: '10', qnh: '1013' });
      const card = page.locator(prefix === 'to' ? '#takeoff-exceedance-card' : '#landing-exceedance-card');
      const wind = page.locator(`#${prefix}-wind-dir`);
      await expect(card).toHaveClass(/is-within-limits/);
      await wind.focus();
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.press('-');
      expect(await wind.evaluate((input) => input.validity.badInput)).toBe(true);
      await expect(card).not.toHaveClass(/is-within-limits/);
      await page.keyboard.press('1');
      await expect(wind).toHaveValue('220');
      await expect(card).toHaveClass(/is-within-limits/);
    }
  });
  test(`${aircraft.model}: QNH outside 900–1100 is unavailable`, dispatchCatalog(
    'Take-off weather with QNH 899 and 1101 hPa, followed by 1013 hPa.',
    'Invalid pressure makes dependent results unavailable and valid pressure restores them.',
    'Prevent an out-of-range QNH from producing a passing take-off result.'), async ({ page }) => {
    await openApp(page, aircraft.registration);
    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await chooseAirport(page, 'to', 'EFHK', '22R');
    await fillWeather(page, 'to', { direction: '220', speed: '8', oat: '10', qnh: '1013' });
    const qnh = page.locator('#to-qnh');
    const status = page.locator('#emergency-return-status');
    await expect(status).toContainText('Within LDA');
    for (const boundary of ['900', '1100']) {
      await qnh.fill(boundary);
      expect(await qnh.evaluate((input) => input.validity.valid)).toBe(true);
    }
    for (const invalid of ['899', '1101']) {
      await qnh.fill(invalid);
      await expect(status).not.toContainText('Within LDA');
      await expect(page.locator('#max-to-mass-card')).not.toHaveClass(/is-within-limits/);
    }
    await qnh.fill('1013');
    await expect(status).toContainText('Within LDA');
    await page.getByRole('button', { name: 'Landing', exact: true }).click();
    await chooseAirport(page, 'ldg', 'EFHK', '22R');
    await fillWeather(page, 'ldg', { direction: '220', speed: '8', oat: '10', qnh: '1013' });
    const landingQnh = page.locator('#ldg-qnh');
    await expect(page.locator('#landing-exceedance-card')).toHaveClass(/is-within-limits/);
    for (const invalid of ['899', '1101']) {
      await landingQnh.fill(invalid);
      await expect(page.locator('#landing-exceedance-card')).not.toHaveClass(/is-within-limits/);
    }
    await landingQnh.fill('1013');
    await expect(page.locator('#landing-exceedance-card')).toHaveClass(/is-within-limits/);
  });
  test(`${aircraft.model}: maximum take-off mass is unavailable without required weather`, dispatchCatalog(
    'A valid take-off setup with one required weather field cleared at a time.',
    'The maximum-mass card shows required data missing and never reports Selected mass OK until all required weather is restored.',
    'Do not show a passing maximum take-off mass when workbook weather inputs are missing.'), async ({ page }) => {
    await openApp(page, aircraft.registration);
    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await chooseAirport(page, 'to', 'EFHK', '22R');
    await fillWeather(page, 'to', { direction: '220', speed: '8', oat: '10', qnh: '1013' });
    const card = page.locator('#max-to-mass-card');
    const mass = page.locator('#max-to-mass-val');
    const margin = page.locator('#max-to-mass-margin');
    await expect(card).toHaveClass(/is-within-limits/);
    await page.locator('#to-wind-spd').fill('0');
    await page.locator('#to-wind-dir').fill('0');
    await expect(card).toHaveClass(/is-within-limits/);
    await page.locator('#to-wind-dir').fill('');
    await expect(card).toHaveClass(/is-missing-data/);
    await expect(mass).toContainText('Required data missing');
    await expect(margin).toBeEmpty();
    await page.locator('#to-wind-dir').fill('220');
    await page.locator('#to-wind-spd').fill('8');
    for (const [selector, value] of [
      ['#to-wind-dir', '220'],
      ['#to-wind-spd', '8'],
      ['#to-oat', '10'],
      ['#to-qnh', '1013'],
    ]) {
      const input = page.locator(selector);
      await input.fill('');
      await expect(card).toHaveClass(/is-missing-data/);
      await expect(card).not.toHaveClass(/is-within-limits/);
      await expect(mass).toContainText('Required data missing');
      await expect(margin).toBeEmpty();
      await input.fill(value);
      await expect(card).toHaveClass(/is-within-limits/);
    }
  });
  test(`${aircraft.model}: emergency return uses full-runway LDA and validates wind direction`, async ({ page }) => {
    await openApp(page, aircraft.registration);
    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await chooseAirport(page, 'to', 'EFHK', '22R');
    await fillWeather(page, 'to', { direction: '220', speed: '8', oat: '10', qnh: '1013' });
    const status = page.locator('#emergency-return-status');
    const returnCard = page.locator('#card-emergency-return');
    await expect(status).toContainText('Within LDA');
    await expect(returnCard).toHaveClass(/is-within-limits/);
    if (aircraft.model !== 'C56X') {
      await expect(page.locator('#emergency-return-down-label')).toHaveText('DN');
    }
    const fullRunwayResult = await returnCard.innerText();
    // WH has a different departure slope and no LDA. Landing uses the 22R threshold.
    await page.locator('#to-airport-intersection').selectOption('WH');
    await expect(returnCard).toHaveText(fullRunwayResult, { useInnerText: true });
    if (aircraft.model !== 'C56X') {
      const slope = await page.evaluate(() => BeechcraftApp.workbookEngine.getOutputVal('Take-off', 'C17', false));
      expect(slope).toBe(-0.45);
    }

    for (const [id, value, reason] of [
      ['wind-spd', '8', 'Enter wind speed in knots.'],
      ['oat', '0', 'Enter a valid OAT.'],
      ['qnh', '1013', 'Enter a valid QNH (900–1100 hPa).'],
    ]) {
      const field = page.locator(`#to-${id}`);
      await field.fill('');
      await expect(status).toHaveText(aircraft.model === 'C56X' ? 'Return check unavailable' : `Not calculated — ${reason}`);
      await field.fill(value);
      await expect(status).toContainText('Within LDA');
    }

    const direction = page.locator('#to-wind-dir');
    for (const invalid of ['-1', '361']) {
      await direction.fill(invalid);
      await expect(direction).toHaveValue('220');
      await expect(status).toContainText('Within LDA');
    }
    await page.locator('#to-wind-spd').fill('0');
    await expect(status).toContainText('Within LDA');
    for (const boundary of ['0', '360']) {
      await direction.fill(boundary);
      await expect(status).toContainText('Within LDA');
    }
    await page.locator('#landing-tab-button').click();
    await chooseAirport(page, 'ldg', 'ESSA', '01L');
    await fillWeather(page, 'ldg', { direction: '0', speed: '0', oat: '0', qnh: '1013' });
    await page.locator('#ldg-wind-dir').fill('361');
    await expect(page.locator('#ldg-wind-dir')).toHaveValue('0');
    await page.locator('#ldg-wind-dir').fill('360');
    await expect(page.locator('#ldg-wind-dir')).toHaveValue('360');
  });
}

test('emergency return shows alternate and partial-configuration warnings against LDA', {
  annotation: [
    { type: 'catalog-input', description: 'BE20 nödreturkort med två beräknade klaffdistanser och en given tillgänglig landningsdistans.' },
    { type: 'catalog-pass', description: 'När ingen distans ryms är kortet amber och visar Use takeoff alternate. När en av två ryms är kortet amber och visar Only 1/2 settings within LDA.' },
    { type: 'catalog-purpose', description: 'Verifierar tydliga varningar för ingen eller partiell nödreturskapacitet mot LDA.' },
  ],
}, async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const status = page.locator('#emergency-return-status');
  const card = page.locator('#card-emergency-return');

  await page.evaluate(() => {
    BeechcraftApp.results.updateEmergencyReturnCard([
      { label: 'UP', vref: 90, distance: 1200 },
      { label: 'DOWN', vref: 90, distance: 1400 },
    ], 1000);
  });
  await expect(status).toHaveText('Use takeoff alternate');
  await expect(card).toHaveClass(/is-warning/);

  await page.evaluate(() => {
    BeechcraftApp.results.updateEmergencyReturnCard([
      { label: 'UP', vref: 90, distance: 900 },
      { label: 'DOWN', vref: 90, distance: 1400 },
    ], 1000);
  });
  await expect(status).toHaveText('Only 1/2 settings within LDA');
  await expect(card).toHaveClass(/is-warning/);
});

for (const aircraft of aircraftCases) {
  test(`${aircraft.model}: startup, takeoff/landing calculation and runway limits`, async ({ page }) => {
    const reference = regressionReferences[aircraft.model];
    const inputs = reference.inputs;
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await openApp(page, aircraft.registration);
    await expect(page.locator('#airport-selection-error')).not.toContainText('Could not initialize');

    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await chooseAirport(page, 'to', inputs.airport, inputs.runway);
    await fillWeather(page, 'to', {
      direction: String(inputs.windDirectionDeg).padStart(3, '0'),
      speed: String(inputs.windSpeedKnots),
      oat: String(inputs.takeoffOatC),
      qnh: String(inputs.qnhHpa),
    });

    await page.locator('#to-mass').evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, String(inputs.takeoffMassLb));
    await page.locator('#ldg-mass').evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, String(inputs.landingMassLb));

    await page.locator('#to-flaps').selectOption(inputs.takeoffFlaps);
    if (aircraft.model === 'C56X') {
      await page.locator('#to-anti-ice').selectOption(inputs.takeoffAntiIce);
      await page.locator('#to-rwcc').selectOption(inputs.takeoffRwcc);
      await page.locator('#to-reversers').selectOption(inputs.takeoffReversers);
      await page.locator('#to-deice').selectOption(inputs.takeoffDeiceFluid);
    } else {
      if (aircraft.model === 'B190') {
        await page.locator('#to-technique').selectOption(inputs.takeoffTechnique);
      }
      await expect(page.locator('#to-anti-ice')).toHaveValue(inputs.takeoffAntiIce);
      await expect(page.locator('#to-rwcc')).toHaveValue(inputs.takeoffRwcc);
      await expect(page.locator('#takeoff-exceedance-status')).toHaveText('Within limits');
      await expect(page.locator('#res-to-v1')).not.toHaveText('-');
      await expect(page.locator('#res-to-vr')).not.toHaveText('-');
      await expect(page.locator('#res-to-v2')).not.toHaveText('-');
      await expect(page.locator('#check-tor-val')).toHaveText(/^\d+(?:\.\d+)?$/);
      await expect(page.locator('#check-tod-val')).toHaveText(/^\d+(?:\.\d+)?$/);
      await expect(page.locator('#check-asd-val')).toHaveText(/^\d+(?:\.\d+)?$/);
    }

    await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
    await chooseAirport(page, 'ldg', inputs.airport, inputs.runway);
    await fillWeather(page, 'ldg', {
      direction: String(inputs.windDirectionDeg).padStart(3, '0'),
      speed: String(inputs.windSpeedKnots),
      oat: String(inputs.landingOatC),
      qnh: String(inputs.qnhHpa),
    });
    if (aircraft.model === 'C56X') {
      await page.locator('#ldg-anti-ice').selectOption(inputs.landingAntiIce);
      await page.locator('#ldg-rwcc').selectOption(inputs.landingRwcc);
      await page.locator('#ldg-reversers').selectOption(inputs.landingReversers);
      await expect(page.locator('#res-ldg-afm-distance')).toContainText('ft');
      await expect(page.locator('#res-ldg-required-distance')).toContainText('ft');
    } else {
      await page.locator('#ldg-flaps').selectOption(inputs.landingFlaps);
      await expect(page.locator('#ldg-rwcc')).toHaveValue(inputs.landingRwcc);
      await expect(page.locator('#landing-exceedance-status')).toContainText('Within limits');
      await expect(page.locator('#res-ldg-vrefdown')).not.toHaveText('-');
      await expect(page.locator('#res-ldg-distdown')).not.toHaveText('-');
    }
    await page.evaluate(() => BeechcraftApp.airports.switchTab('takeoff'));
    if (aircraft.model === 'C56X') {
      await expect(page.locator('#c56x-tora-status')).not.toHaveText('-');
      await expect(page.locator('#c56x-toda-status')).not.toHaveText('-');
      await expect(page.locator('#c56x-asda-status')).not.toHaveText('-');
    }
    await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
    await expect(page.locator('#page-landing')).toBeVisible();
    await expect(page.locator(`#${aircraft.landingValue}`)).not.toHaveText('-');
    const actualOutputs = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [
      id,
      document.getElementById(id)?.textContent?.trim() ?? null,
    ])), Object.keys(reference.outputs));
    const expectedOutputs = { ...reference.outputs };
    for (const [field, change] of Object.entries(startupSyncChanges.changes[aircraft.model] || {})) {
      expect(reference.outputs[field], `${field} must remain traceable to the approved baseline`).toBe(change.before);
      expectedOutputs[field] = change.after;
    }
    expect(actualOutputs).toEqual(expectedOutputs);
    expect(pageErrors).toEqual([]);
  });
}

for (const aircraft of [
  { model: 'BE20', registration: 'SE-LTL', minMass: 9200, maxMass: 12500, flaps: ['UP', 'APP'] },
  { model: 'B190', registration: 'SE-MHU', minMass: 10000, maxMass: 16600, flaps: ['UP', 'TAKE', 'APP'] },
]) {
  test(`${aircraft.model}: workbook calculations cover mass, wind, flaps, anti-ice and all RCC values`, async ({ page }) => {
    await openApp(page, aircraft.registration);
    await chooseAirport(page, 'to', 'ESSA', '01L');
    await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '15', qnh: '1013' });
    if (aircraft.model === 'B190') await page.locator('#to-technique').selectOption('Static T/O power');
    await page.locator('#to-flaps').selectOption(aircraft.flaps[0]);
    await page.locator('#to-anti-ice').selectOption('OFF');
    await page.locator('#to-rwcc').selectOption('6');

    await setSlider(page, 'to-mass', aircraft.minMass);
    const lowMassDistance = await readFiniteOutput(page, 'check-tor-val');
    await setSlider(page, 'to-mass', aircraft.maxMass);
    const highMassDistance = await readFiniteOutput(page, 'check-tor-val');
    expect(highMassDistance).toBeGreaterThan(lowMassDistance);

    await page.locator('#to-wind-dir').fill('020');
    await page.locator('#to-wind-spd').fill('8');
    const headwindDistance = await readFiniteOutput(page, 'check-tor-val');
    await page.locator('#to-wind-dir').fill('200');
    const tailwindDistance = await readFiniteOutput(page, 'check-tor-val');
    expect(tailwindDistance).toBeGreaterThan(headwindDistance);

    for (let index = 0; index < 6; index += 1) {
      await page.locator('#to-rwcc').selectOption(String(6 - index));
      await page.locator('#to-flaps').selectOption(aircraft.flaps[index % aircraft.flaps.length]);
      await page.locator('#to-anti-ice').selectOption(index % 2 ? 'ON' : 'OFF');
      await setSlider(page, 'to-mass', index % 2 ? aircraft.minMass : aircraft.maxMass);
      await page.locator('#to-wind-dir').fill(index % 2 ? '020' : '200');
      await page.locator('#to-wind-spd').fill(String(5 + index));
      for (const id of ['check-tor-val', 'check-tod-val', 'check-asd-val', 'res-to-v1', 'res-to-vr', 'res-to-v2']) {
        await readFiniteOutput(page, id);
      }
    }

    await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
    await chooseAirport(page, 'ldg', 'ESSA', '01L');
    await fillWeather(page, 'ldg', { direction: '020', speed: '8', oat: '15', qnh: '1013' });
    await page.locator('#ldg-flaps').selectOption('DOWN');
    await page.locator('#ldg-rwcc').selectOption('6');
    await setSlider(page, 'ldg-mass', aircraft.minMass);
    const lightLandingDistance = await readFiniteOutput(page, 'res-ldg-distdown');
    await setSlider(page, 'ldg-mass', aircraft.maxMass);
    const heavyLandingDistance = await readFiniteOutput(page, 'res-ldg-distdown');
    expect(heavyLandingDistance).toBeGreaterThan(lightLandingDistance);

    await page.locator('#ldg-wind-dir').fill('020');
    await page.locator('#ldg-wind-spd').fill('8');
    const landingHeadwindDistance = await readFiniteOutput(page, 'res-ldg-distdown');
    await page.locator('#ldg-wind-dir').fill('200');
    const landingTailwindDistance = await readFiniteOutput(page, 'res-ldg-distdown');
    expect(landingTailwindDistance).toBeGreaterThan(landingHeadwindDistance);

    for (let index = 0; index < 6; index += 1) {
      await page.locator('#ldg-rwcc').selectOption(String(6 - index));
      await page.locator('#ldg-flaps').selectOption(index % 2 ? 'UP' : 'DOWN');
      for (const id of ['res-ldg-distup', 'res-ldg-distdown', 'res-ldg-vrefup', 'res-ldg-vrefdown']) {
        await readFiniteOutput(page, id);
      }
    }
  });
}

for (const aircraft of [
  { model: 'BE20', registration: 'SE-LTL', mass: '12000', takeoffFlaps: 'APP' },
  { model: 'B190', registration: 'SE-MHU', mass: '15000', takeoffFlaps: 'TAKE' },
]) {
  test(`${aircraft.model}: short custom runway flags takeoff and landing exceedances`, async ({ page }) => {
    await openApp(page, aircraft.registration);
    await page.locator('#settings-toggle').click();
    await page.locator('#custom-airport-checkbox').check();
    await page.locator('#edit-custom-airports-button').click();

    const values = {
      'ca-icao': 'ZZZA', 'ca-rwy': '09', 'ca-elev': '500',
      'ca-tora': '200', 'ca-toda': '200', 'ca-asda': '200', 'ca-lda': '200',
      'ca-slope': '0', 'ca-hdg': '90', 'ca-grad': '3.3',
    };
    for (const [id, value] of Object.entries(values)) await page.locator(`#${id}`).fill(value);
    await page.locator('#custom-airport-form button[type="submit"]').click();
    await page.locator('#custom-airport-close').click();

    await chooseAirport(page, 'to', 'ZZZA', '09');
    await fillWeather(page, 'to', { direction: '090', speed: '5', oat: '15', qnh: '1013' });
    await page.locator('#to-mass').evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, aircraft.mass);
    await page.locator('#to-flaps').selectOption(aircraft.takeoffFlaps);
    if (aircraft.model === 'B190') await page.locator('#to-technique').selectOption('Static T/O power');
    await expect(page.locator('#takeoff-exceedance-status')).toContainText('Exceeded');

    await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
    await chooseAirport(page, 'ldg', 'ZZZA', '09');
    await fillWeather(page, 'ldg', { direction: '090', speed: '5', oat: '15', qnh: '1013' });
    await page.locator('#ldg-mass').evaluate((element, value) => {
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, aircraft.mass);
    await page.locator('#ldg-flaps').selectOption('DOWN');
    await expect(page.locator('#landing-exceedance-status')).toContainText('Exceeded');
  });
}

test('BE20 takeoff and landing inputs and selected airport persist through reload', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '17', qnh: '1008' });
  await setSlider(page, 'to-mass', 11000);
  await page.locator('#to-flaps').selectOption('APP');
  await page.locator('#to-rwcc').selectOption('5');

  await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  await fillWeather(page, 'ldg', { direction: '030', speed: '6', oat: '12', qnh: '1009' });
  await setSlider(page, 'ldg-mass', 10500);
  await page.locator('#ldg-flaps').selectOption('UP');
  await page.locator('#ldg-rwcc').selectOption('4');

  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#page-landing')).toBeVisible();
  await expect(page.locator('#to-airport-icao')).toHaveValue('ESSA');
  await expect(page.locator('#to-airport-rwy')).toHaveValue('01L');
  await expect(page.locator('#to-wind-dir')).toHaveValue('20');
  await expect(page.locator('#to-wind-spd')).toHaveValue('8');
  await expect(page.locator('#to-oat')).toHaveValue('17');
  await expect(page.locator('#to-qnh')).toHaveValue('1008');
  await expect(page.locator('#to-mass')).toHaveValue('11000');
  await expect(page.locator('#to-flaps')).toHaveValue('APP');
  await expect(page.locator('#to-rwcc')).toHaveValue('5');
  await expect(page.locator('#ldg-airport-icao')).toHaveValue('ESSA');
  await expect(page.locator('#ldg-airport-rwy')).toHaveValue('01L');
  await expect.poll(async () => Number(await page.locator('#ldg-wind-dir').inputValue())).toBe(30);
  await expect(page.locator('#ldg-wind-spd')).toHaveValue('6');
  await expect(page.locator('#ldg-oat')).toHaveValue('12');
  await expect(page.locator('#ldg-qnh')).toHaveValue('1009');
  await expect(page.locator('#ldg-mass')).toHaveValue('10500');
  await expect(page.locator('#ldg-flaps')).toHaveValue('UP');
  await expect(page.locator('#ldg-rwcc')).toHaveValue('4');
});

test('BE20 to B190 and C56X model changes require confirmation and load the selected model', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  const registration = page.locator('#global-registration');

  await registration.selectOption('SE-KVL');
  await expect(page.locator('#aircraft-change-dialog')).not.toBeVisible();
  await expect(registration).toHaveValue('SE-KVL');

  await registration.selectOption('SE-MHU');
  await expect(page.locator('#aircraft-change-dialog')).toBeVisible();
  await page.locator('.aircraft-change-confirm').click();
  await expect(registration).toHaveValue('SE-MHU');
  await expect(page.locator('#to-mass')).toHaveAttribute('max', '16600');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#to-technique-row')).toBeVisible();

  await registration.selectOption('SE-RIJ');
  await expect(page.locator('#aircraft-change-dialog')).toBeVisible();
  await page.locator('.aircraft-change-cancel').click();
  await expect(registration).toHaveValue('SE-MHU');

  await registration.selectOption('SE-RIJ');
  await page.locator('.aircraft-change-confirm').click();
  await expect(registration).toHaveValue('SE-RIJ');
  await expect(page.locator('#to-mass')).toHaveAttribute('max', '20000');
  await expect(page.locator('#page-takeoff')).toBeVisible();
  await expect(page.locator('#to-flaps option')).toHaveText(['Flaps 15°', 'Flaps 7°']);
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#c56x-takeoff-performance')).toBeVisible();
});

test('custom airports can be created, selected, reused after reload, edited and deleted', async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  const settings = page.locator('#settings-toggle');
  await settings.click();
  await page.locator('#custom-airport-checkbox').check();
  await expect(page.locator('#edit-custom-airports-button')).toBeVisible();
  await page.locator('#edit-custom-airports-button').click();
  await page.locator('#custom-airport-form button[type="submit"]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways saved yet');

  const values = {
    'ca-icao': 'ZZZZ', 'ca-rwy': '09', 'ca-elev': '500',
    'ca-tora': '200', 'ca-toda': '200', 'ca-asda': '200', 'ca-lda': '200',
    'ca-slope': '0', 'ca-hdg': '90', 'ca-grad': '3.3',
  };
  for (const [id, value] of Object.entries(values)) await page.locator(`#${id}`).fill(value);
  await page.locator('#custom-airport-form button[type="submit"]').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.locator('#custom-airport-close').click();

  await chooseAirport(page, 'to', 'ZZZZ', '09');
  await fillWeather(page, 'to', { direction: '090', speed: '5', oat: '0', qnh: '1013' });
  await page.locator('#to-mass').evaluate((element) => {
    element.value = '17500';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
  await chooseAirport(page, 'ldg', 'ZZZZ', '09');
  await fillWeather(page, 'ldg', { direction: '090', speed: '5', oat: '15', qnh: '1013' });
  await expect(page.locator('#c56x-tora-status')).toContainText('/ 200 m');
  await expect(page.locator('#c56x-badge-tora')).toHaveText('FAIL');
  await expect(page.locator('#c56x-badge-toda')).toHaveText('FAIL');
  await expect(page.locator('#c56x-badge-asda')).toHaveText('FAIL');
  await expect(page.locator('#landing-exceedance-status')).toContainText('Exceeds LDA');

  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#global-registration')).toHaveValue('SE-RIJ');
  await page.locator('#settings-toggle').click();
  await expect(page.locator('#custom-airport-checkbox')).toBeChecked();
  await page.locator('#edit-custom-airports-button').click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.locator('#ca-tora').fill('600');
  await page.locator('#custom-airport-form button[type="submit"]').click();
  await page.locator('#custom-airport-confirm-dialog').getByRole('button', { name: 'Yes, save' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('ZZZZ RWY 09');
  await expect.poll(async () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('custom_airports') || '[]')[0]?.['TORA [m] (C6)']
  )).toBe('600');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('#custom-airport-confirm-dialog').getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.locator('#custom-airport-list')).toContainText('No custom runways saved yet');
});

test('missing and invalid fields stay recoverable without unhandled browser errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openApp(page, 'SE-RIJ');

  await expect(page.locator('#c56x-tora-status')).toContainText('Not available');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await page.locator('#to-oat').fill('0');
  await page.locator('#to-qnh').fill('1013');
  await page.locator('#to-wind-dir').fill('020');
  await page.locator('#to-wind-spd').fill('-5');
  await expect(page.locator('#c56x-tora-status')).toContainText('Not available');
  await page.locator('#to-wind-spd').fill('5');
  await expect(page.locator('#c56x-tora-status')).not.toHaveText('Not available');
  await page.locator('#to-qnh').fill('');
  await expect(page.locator('#c56x-tora-status')).toContainText('Not available');

  await page.evaluate(() => BeechcraftApp.airports.switchTab('landing'));
  await page.locator('#ldg-oat').fill('80');
  await page.locator('#ldg-qnh').fill('1013');
  await page.locator('#ldg-wind-dir').fill('020');
  await page.locator('#ldg-wind-spd').fill('10');
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  await expect(page.locator('#landing-exceedance-status')).toContainText('outside the AFM landing data');
  expect(pageErrors).toEqual([]);
});
