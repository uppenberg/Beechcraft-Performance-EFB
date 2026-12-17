const { test, expect } = require('./support/coverage-test');
const { openApp, waitForAppInitialization, blockExternalRequests, chooseAirport, fillWeather, setServerMode } = require('./support/app-helpers');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
});

for (const phase of ['to', 'ldg']) {
  test(`workbook ${phase} results recover after missing temperature`, catalog(
    'A runway and valid weather followed by a cleared and restored temperature.',
    'Performance values and status become not calculated, then recover.',
    'Prevent stale performance results when input validity changes.'
  ), async ({ page }) => {
    await openApp(page, 'SE-LTL');
    if (phase === 'ldg') await page.locator('#landing-tab-button').click();
    await chooseAirport(page, phase, 'ESSA', '01L');
    await fillWeather(page, phase, { direction: '020', speed: '8', oat: '0', qnh: '1013' });
    const value = page.locator(phase === 'to' ? '#res-to-v1' : '#res-ldg-vref');
    const status = page.locator(phase === 'to' ? '#takeoff-exceedance-status' : '#landing-exceedance-status');
    await expect(value).not.toHaveText('—');
    await expect(value).not.toHaveText('-');
    const original = await value.innerText();
    await page.locator(`#${phase}-oat`).fill('');
    await expect(value).toHaveText('—');
    await expect(status).toContainText('Not calculated');
    await page.locator(`#${phase}-oat`).fill('0');
    await expect(value).toHaveText(original);
    await expect(status).not.toContainText('Not calculated');
  });
}

test('performance stays hidden until the workbook and visible inputs are synchronized', async ({ page }) => {
  let release;
  let started;
  const gate = new Promise((resolve) => { release = resolve; });
  const requested = new Promise((resolve) => { started = resolve; });
  await page.route('**/data/se-ltl.xlsx', async (route) => {
    started();
    await gate;
    await route.continue();
  });
  const opening = openApp(page, 'SE-LTL');
  await requested;
  await expect(page.locator('main')).toBeHidden();
  await expect(page.locator('#initialization-status')).toBeVisible();
  await expect(page.locator('#global-registration')).toBeDisabled();
  release();
  await opening;
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('#global-registration')).toBeEnabled();
  await expect(page.locator('#initialization-status')).toHaveCount(0);
});

test('startup identifies missing inputs without suggesting offline repair', catalog(
  'Take-off and landing RCC are cleared while the workbook loads.',
  'Both fields are identified, diagnostic context is shown, and performance remains hidden.',
  'Distinguish missing inputs from offline file failures.'
), async ({ page }) => {
  let release;
  let started;
  const gate = new Promise((resolve) => { release = resolve; });
  const requested = new Promise((resolve) => { started = resolve; });
  await page.route('**/data/se-ltl.xlsx', async (route) => {
    started();
    await gate;
    await route.continue();
  });
  await page.route('**/version.js', route => route.fulfill({ status: 200, contentType: 'text/javascript', body: "self.APP_VERSION = 'diagnostic-test';" }));
  await page.addInitScript(() => localStorage.setItem('selected_reg', 'SE-LTL'));
  const opening = page.goto('/');
  await requested;
  await page.evaluate(() => {
    document.getElementById('to-rwcc').value = '';
    document.getElementById('ldg-rwcc').value = '';
  });
  release();
  await opening;
  const error = page.locator('#airport-selection-error');
  await expect(error).toContainText('Take-off RCC, Landing RCC');
  await expect(error).toContainText('Version: vdiagnostic-test');
  await expect(error).toContainText('start type: navigate');
  await expect(error).not.toContainText('Offline use');
  await expect(page.locator('main')).toBeHidden();
  await page.locator('#recovery-to-rwcc').selectOption('3');
  await page.locator('#recovery-ldg-rwcc').selectOption('2');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('main')).toBeVisible();
  expect(await page.evaluate(() => {
    const app = BeechcraftApp;
    return ['takeoff', 'landing'].map((phase) => {
      const config = app.state.CELL_MAPPING[phase];
      return app.workbookEngine.getOutputVal(config.sheetName, config.inputs.rwcc, false);
    });
  })).toEqual([3, 2]);
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
  await expect(page.locator('#ldg-rwcc')).toHaveValue('2');
});

for (const tab of ['takeoff', 'landing']) {
  test(`startup restores the ${tab} tab after reload`, catalog(
    `Select ${tab} and reload the app.`,
    `The ${tab} page remains active and the choice stays saved.`,
    'Preserve the last-used page across startup.'
  ), async ({ page }) => {
    await openApp(page, 'SE-LTL');
    await page.getByRole('button', { name: tab === 'takeoff' ? 'Take-off' : 'Landing', exact: true }).click();
    await page.reload();
    await waitForAppInitialization(page);
    await expect(page.locator(`#page-${tab}`)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('selected_tab'))).toBe(tab);
  });
}

for (const savedTab of [null, 'invalid']) {
  test(`startup uses Dispatch for ${savedTab === null ? 'missing' : 'invalid'} saved tab`, catalog(
    'Start with no valid saved page selection.',
    'Dispatch is active after startup.',
    'Handle missing and invalid saved tabs consistently.'
  ), async ({ page }) => {
    await page.addInitScript((tab) => {
      localStorage.setItem('selected_reg', 'SE-LTL');
      if (tab === null) localStorage.removeItem('selected_tab');
      else localStorage.setItem('selected_tab', tab);
    }, savedTab);
    await page.goto('/');
    await waitForAppInitialization(page);
    await expect(page.locator('#page-dispatch')).toBeVisible();
  });
}

test('Dispatch remains the default if the saved tab disappears during startup', catalog(
  'Remove the saved tab while the workbook loads.',
  'Dispatch is shown when initialization finishes.',
  'Apply the same default at both startup and final tab restoration.'
), async ({ page }) => {
  let release;
  let started;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**/data/se-ltl.xlsx', async route => { started(); await gate; await route.continue(); });
  const loading = page.goto('/');
  await requested;
  await page.evaluate(() => localStorage.removeItem('selected_tab'));
  release();
  await loading;
  await waitForAppInitialization(page);
  await expect(page.locator('#page-dispatch')).toBeVisible();
});

test('startup restores a saved RCC when the control loses its selection', catalog(
  'Save RCC 3, then clear the take-off control during the next workbook load.',
  'Startup completes without user input and both form and workbook retain RCC 3.',
  'Recover a known user selection without substituting a default.'
), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.locator('#to-rwcc').selectOption('3');
  let release;
  let started;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**/data/se-ltl.xlsx', async route => { started(); await gate; await route.continue(); });
  const reload = page.reload();
  await requested;
  await page.evaluate(() => { document.getElementById('to-rwcc').value = ''; });
  release();
  await reload;
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
  expect(await page.evaluate(() => {
    const config = BeechcraftApp.state.CELL_MAPPING.takeoff;
    return BeechcraftApp.workbookEngine.getOutputVal(config.sheetName, config.inputs.rwcc, false);
  })).toBe(3);
  await expect(page.locator('#startup-input-recovery')).toHaveCount(0);
});

test('invalid saved RCC is not replaced by a default', catalog(
  'A saved take-off RCC no longer matches an available option.',
  'Startup requests a correction instead of displaying a default as the selected RCC.',
  'Prevent an unknown saved runway condition from becoming dry runway by assumption.'
), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    const key = BeechcraftApp.state.getPersistedFormStateKey();
    localStorage.setItem(key, JSON.stringify({ 'to-rwcc': 'invalid' }));
  });
  await page.reload();
  await expect(page.locator('#recovery-to-rwcc')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('main')).toBeHidden();
});

test('a corrected RCC survives a later airport data failure', catalog(
  'An invalid saved RCC is corrected before airport database loading fails.',
  'The correction is preserved through the failure and the following reload.',
  'Do not lose a validated user correction during a later startup failure.'
), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.evaluate(() => {
    localStorage.setItem(BeechcraftApp.state.getPersistedFormStateKey(), JSON.stringify({ 'to-rwcc': 'invalid', 'ldg-rwcc': '2' }));
  });
  await page.route('**/data/airports.json', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.reload();
  await page.locator('#recovery-to-rwcc').selectOption('3');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#airport-selection-error')).toContainText('airport data');
  await expect(page.locator('main')).toBeHidden();
  await page.unroute('**/data/airports.json');
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
  await expect(page.locator('#ldg-rwcc')).toHaveValue('2');
});

test('an input lost during airport loading is recovered before results are shown', catalog(
  'Clear a required input while the airport database request is delayed.',
  'The known saved input is restored and synchronized before performance is shown.',
  'Protect the later asynchronous startup boundary from stale workbook results.'
), async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await page.locator('#to-rwcc').selectOption('3');
  let release;
  let started;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**/data/airports.json', async route => { started(); await gate; await route.continue(); });
  const loading = page.reload();
  await requested;
  await page.evaluate(() => { document.getElementById('to-rwcc').value = ''; });
  await expect(page.locator('main')).toBeHidden();
  release();
  await loading;
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
  expect(await page.evaluate(() => {
    const config = BeechcraftApp.state.CELL_MAPPING.takeoff;
    return BeechcraftApp.workbookEngine.getOutputVal(config.sheetName, config.inputs.rwcc, false);
  })).toBe(3);
});

test('an unknown input lost during airport loading can be corrected', catalog(
  'Clear an unsaved RCC while airport data is loading.',
  'Performance stays hidden until the user corrects the missing RCC.',
  'Recover a late missing input without guessing an operational value.'
), async ({ page }) => {
  let release;
  let started;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**/data/airports.json', async route => { started(); await gate; await route.continue(); });
  const loading = page.goto('/');
  await requested;
  await page.evaluate(() => { document.getElementById('to-rwcc').value = ''; });
  release();
  await loading;
  await expect(page.locator('#recovery-to-rwcc')).toBeVisible();
  await expect(page.locator('main')).toBeHidden();
  await page.locator('#recovery-to-rwcc').selectOption('3');
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
});

test('workbook synchronization failure never displays performance results', catalog(
  'The workbook rejects an input update during initialization.',
  'The app reports startup failure and keeps the performance interface hidden.',
  'Prevent stale workbook values from being presented as valid results.'
), async ({ page }) => {
  let release;
  let started;
  const gate = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**/data/airports.json', async route => { started(); await gate; await route.continue(); });
  const loading = page.goto('/');
  await requested;
  await page.evaluate(() => {
    BeechcraftApp.state.AppState.hfInstance.setCellContents = () => { throw new Error('injected sync failure'); };
  });
  release();
  await loading;
  await expect(page.locator('#airport-selection-error')).toContainText('Could not initialize');
  await expect(page.locator('main')).toBeHidden();
});

test('C56X does not replace an invalid saved RCC with 6', catalog(
  'A C56X has an invalid saved take-off RCC.',
  'Startup requires a new RCC selection; the selected value remains after reload.',
  'Avoid silently replacing an unknown runway condition with a dry runway.'
), async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await page.evaluate(() => {
    localStorage.setItem(BeechcraftApp.state.getPersistedFormStateKey(), JSON.stringify({ 'to-rwcc': 'invalid' }));
  });
  await page.reload();
  await expect(page.locator('#recovery-to-rwcc')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(BeechcraftApp.state.getPersistedFormStateKey()))['to-rwcc'])).toBe('invalid');
  await page.locator('#recovery-to-rwcc').selectOption('3');
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitForAppInitialization(page);
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#to-rwcc')).toHaveValue('3');
});

for (const [registration, id, value, phase, field] of [
  ['SE-LTL', 'to-mass', '12000', 'takeoff', 'mass'],
  ['SE-LTL', 'ldg-mass', '11500', 'landing', 'mass'],
  ['SE-LTL', 'to-flaps', 'APP', 'takeoff', 'flaps'],
  ['SE-LTL', 'to-anti-ice', 'ON', 'takeoff', 'antiIce'],
  ['SE-MHU', 'to-technique', 'Static T/O power', 'takeoff', 'technique'],
]) {
  test(`invalid saved ${id} can be corrected and synchronized`, catalog(
    `An invalid saved ${id} for ${registration}.`,
    'The user corrects it, and the form and corresponding workbook cell agree after reload.',
    'Avoid silently substituting workbook or form defaults for invalid saved inputs.'
  ), async ({ page }) => {
    await openApp(page, registration);
    await page.evaluate((id) => {
      const key = BeechcraftApp.state.getPersistedFormStateKey();
      localStorage.setItem(key, JSON.stringify({ [id]: 'invalid' }));
    }, id);
    await page.reload();
    const recovery = page.locator(`#recovery-${id}`);
    await expect(recovery).toBeVisible();
    if (id.endsWith('-mass')) await recovery.fill(value);
    else await recovery.selectOption(value);
    await page.getByRole('button', { name: 'Continue' }).click();
    await waitForAppInitialization(page);
    await page.reload();
    await waitForAppInitialization(page);
    await expect(page.locator(`#${id}`)).toHaveValue(value);
    const workbookValue = await page.evaluate(({ phase, field }) => {
      const config = BeechcraftApp.state.CELL_MAPPING[phase];
      return BeechcraftApp.workbookEngine.getOutputVal(config.sheetName, config.inputs[field], false);
    }, { phase, field });
    expect(String(workbookValue)).toBe(value);
  });
}

test('startup identifies airport data errors without claiming a download failure', catalog(
  'The airport database loads with an invalid format.',
  'Startup reports the airport data stage without suggesting offline repair.',
  'Avoid diagnosing malformed data as missing offline files.'
), async ({ page }) => {
  await page.route('**/data/airports.json', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: '{}',
  }));
  await page.goto('/');
  const error = page.locator('#airport-selection-error');
  await expect(error).toContainText('airport data');
  await expect(error).not.toContainText('Offline use');
  await expect(page.locator('main')).toBeHidden();
});

test('workbook download and processing failures produce distinct diagnostics', catalog(
  'The workbook request first fails, then returns malformed content.',
  'Only the download failure suggests checking offline files; neither exposes the response body.',
  'Provide useful diagnostics without misclassifying corrupt data or disclosing arbitrary data.'
), async ({ page }) => {
  await page.route('**/data/se-ltl.xlsx', route => route.fulfill({ status: 503, body: 'private-test-sentinel' }));
  await page.goto('/');
  const error = page.locator('#airport-selection-error');
  await expect(error).toContainText('could not be downloaded');
  await expect(error).toContainText('Offline use');
  await expect(error).toContainText('start type: navigate');
  await expect(error).not.toContainText('private-test-sentinel');
  await page.unroute('**/data/se-ltl.xlsx');
  await page.route('**/data/se-ltl.xlsx', route => route.fulfill({ status: 200, body: 'private-test-sentinel' }));
  await page.reload();
  await expect(error).toContainText('could not be processed');
  await expect(error).toContainText('start type: reload');
  await expect(error).not.toContainText('Offline use');
  await expect(error).not.toContainText('private-test-sentinel');
  await expect(page.locator('main')).toBeHidden();
});

test('version.js is the single release marker and does not block calculator startup', async ({ page }) => {
  await page.route('**/version.js', (route) => route.fulfill({
    status: 200, contentType: 'text/javascript', body: "self.APP_VERSION = 'test-release';",
  }));
  await page.goto('/');
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('#app-version')).toContainText('test-release');
  await expect(page.locator('#initialization-status')).toHaveCount(0);
});

test('B190 defaults to rolling takeoff and restores a saved technique', catalog(
  'B190 startup without saved inputs, followed by selecting static takeoff and reloading.',
  'Rolling is selected in the UI and engine initially; the saved static selection is restored to both.',
  'Keep the default independent of the workbook while preserving the user selection.'
), async ({ page }) => {
  await openApp(page, 'SE-MHU');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  const technique = page.locator('#to-technique');
  const engineTechnique = () => page.evaluate(() => {
    const config = BeechcraftApp.state.CELL_MAPPING.takeoff;
    return BeechcraftApp.workbookEngine.getOutputVal(config.sheetName, config.inputs.technique, false);
  });
  await expect(technique).toHaveValue('Rolling take off');
  expect(await engineTechnique()).toBe('Rolling take off');

  await technique.selectOption('Static T/O power');
  await page.reload();
  await waitForAppInitialization(page);
  await expect(technique).toHaveValue('Static T/O power');
  expect(await engineTechnique()).toBe('Static T/O power');
});

for (const registration of ['SE-LTL', 'SE-KVL', 'SE-MJU', 'SE-MHU', 'SE-MJV', 'SE-RIJ']) {
  test(`${registration}: untouched startup has a consistent engine and visible inputs`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openApp(page, registration);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('#airport-selection-error')).not.toContainText('Could not initialize');
    const state = await page.evaluate(() => {
      const app = BeechcraftApp;
      const registration = document.getElementById('global-registration').value;
      const aircraft = app.state.AIRCRAFT_REGISTRATIONS[registration];
      const controls = {
        takeoff: { mass: 'to-mass', rwcc: 'to-rwcc', flaps: 'to-flaps', antiIce: 'to-anti-ice', windDir: 'to-wind-dir', windSpeed: 'to-wind-spd', oat: 'to-oat', qnh: 'to-qnh' },
        landing: { mass: 'ldg-mass', rwcc: 'ldg-rwcc', windDir: 'ldg-wind-dir', windSpeed: 'ldg-wind-spd', oat: 'ldg-oat', qnh: 'ldg-qnh' },
      };
      if (aircraft.type === 'B190') controls.takeoff.technique = 'to-technique';
      const entries = [];
      if (aircraft.performanceEngine === 'workbook') {
        for (const [type, fields] of Object.entries(controls)) {
          const config = app.state.CELL_MAPPING[type];
          for (const [field, id] of Object.entries(fields)) {
            entries.push({ field: `${type}.${field}`, ui: document.getElementById(id).value,
              engine: app.workbookEngine.getOutputVal(config.sheetName, config.inputs[field], false) });
          }
        }
      }
      return { engine: aircraft.performanceEngine, hasWorkbook: Boolean(app.state.AppState.hfInstance), entries };
    });
    if (registration === 'SE-RIJ') {
      expect(state.engine).toBe('c56x');
      expect(state.hasWorkbook).toBe(false);
      await expect(page.locator('#to-mass')).toHaveValue('20000');
      await expect(page.locator('#ldg-mass')).toHaveValue('18700');
      await expect(page.locator('#to-anti-ice')).toHaveValue('ON');
    } else {
      expect(state.engine).toBe('workbook');
      expect(state.hasWorkbook).toBe(true);
      for (const { field, ui, engine } of state.entries) {
        if (ui === '') {
          expect(typeof engine === 'object' || engine === '-', field).toBeTruthy();
        } else {
          expect(String(engine), field).toBe(ui);
        }
      }
    }
    expect(errors).toEqual([]);
  });
}

for (const [registration, mass] of [['SE-LTL', '11500'], ['SE-MHU', '15000'], ['SE-RIJ', '17000']]) {
  test(`${registration}: saved inputs restore to the selected engine`, async ({ page }) => {
    await openApp(page, registration);
    await page.getByRole('button', { name: 'Take-off', exact: true }).click();
    await page.locator('#to-mass').evaluate((element, next) => {
      element.value = next;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, mass);
    await page.locator('#to-rwcc').selectOption('4');
    await page.reload();
    await waitForAppInitialization(page);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('#to-mass')).toHaveValue(mass);
    await expect(page.locator('#to-rwcc')).toHaveValue('4');
    if (registration !== 'SE-RIJ') {
      const values = await page.evaluate(() => ({
        mass: BeechcraftApp.workbookEngine.getOutputVal('Take-off', 'C14', false),
        rwcc: BeechcraftApp.workbookEngine.getOutputVal('Take-off', 'C10', false),
      }));
      expect(String(values.mass)).toBe(mass);
      expect(String(values.rwcc)).toBe('4');
    }
  });
}

test('precision decisions and displayed rounding agree at runway limits', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '0', qnh: '1013' });
  const result = await page.evaluate(() => {
    const app = BeechcraftApp;
    const hf = app.state.AppState.hfInstance;
    const sheet = hf.getSheetId('Take-off');
    for (const [ref, value] of Object.entries({ C35: 1000.4, C20: 1000, C24: -10.4, C25: 25.4, F25: 25 })) {
      const position = app.workbookEngine.parseCellRef(ref);
      hf.setCellContents({ sheet, ...position }, [[value]]);
    }
    app.workbookEngine.refreshOutputs();
    return {
      badge: document.getElementById('badge-tor').textContent,
      status: document.getElementById('takeoff-exceedance-status').textContent,
      distance: document.getElementById('check-tor-val').textContent,
      limit: document.getElementById('check-tora-val').textContent,
      wind: document.getElementById('card-wind-check').textContent.replace(/\s+/g, ' ').trim(),
      windBorder: document.getElementById('card-wind-check').style.borderColor,
    };
  });
  expect(result.badge).toBe('FAIL');
  expect(result.status).toContain('TOR Exceeded');
  expect(result.distance).toBe('1000');
  expect(result.limit).toBe('1000');
  expect(result.wind).toContain('-10 | 25 (25)');
  expect(result.windBorder).toBe('rgb(248, 81, 73)');
});

test('C56X shows V1 limited to VR with a verification notice', async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await chooseAirport(page, 'to', 'ESNG', '12');
  await fillWeather(page, 'to', { direction: '108', speed: '0', oat: '-5', qnh: '994' });
  await page.locator('#to-anti-ice').selectOption('OFF');
  await page.locator('#to-flaps').selectOption('7');
  await page.locator('#to-rwcc').selectOption('6');
  await page.locator('#to-mass').evaluate((element) => {
    element.value = '19600';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#res-to-v1')).toHaveText('107');
  await expect(page.locator('#res-to-vr')).toHaveText('107');
  await expect(page.locator('#c56x-v1-correction')).toContainText('V1 limited to VR');
  await expect(page.locator('#c56x-badge-v1')).toHaveText('OK');
});

for (const registration of ['SE-LTL', 'SE-MHU', 'SE-RIJ']) {
  test(`${registration}: wind cards compare exact values and show rounded values`, async ({ page }) => {
    await openApp(page, registration);
    const result = await page.evaluate(() => {
      const results = BeechcraftApp.results;
      results.updateWindCheckCard(0, 25.4, 25);
      results.updateWindCheckCardLdg(-10.4, 0, 25);
      return ['to', 'ldg'].map((prefix) => ({
        wind: document.getElementById(`res-${prefix}-hwtw${prefix === 'ldg' ? '-kpi' : ''}`).textContent,
        crosswind: document.getElementById(`res-${prefix}-xw${prefix === 'ldg' ? '-kpi' : ''}`).textContent,
        color: document.getElementById(`card-wind-check${prefix === 'ldg' ? '-ldg' : ''}`).style.borderColor,
      }));
    });
    expect(result).toEqual([
      { wind: '0', crosswind: '25', color: 'rgb(248, 81, 73)' },
      { wind: '-10', crosswind: '0', color: 'rgb(248, 81, 73)' },
    ]);
  });
}

for (const registration of ['SE-LTL', 'SE-RIJ']) {
  for (const phase of ['to', 'ldg']) {
    test(`${registration} ${phase}: missing temperature does not hide a crosswind warning`, catalog('A runway with excessive crosswind; temperature and then wind speed are cleared.', 'The warning remains without temperature, and wind components clear without wind speed.', 'Keep wind warnings independent of other performance inputs.'), async ({ page }) => {
      await openApp(page, registration);
      await chooseAirport(page, phase, 'ESSA', '01L');
      await fillWeather(page, phase, { direction: '110', speed: '40', oat: '0', qnh: '1013' });
      const card = page.locator(`#card-wind-check${phase === 'ldg' ? '-ldg' : ''}`);
      await expect(card).toHaveCSS('border-top-color', 'rgb(248, 81, 73)');
      await page.locator(`#${phase}-oat`).fill('');
      await expect(card).toHaveCSS('border-top-color', 'rgb(248, 81, 73)');
      await expect(page.locator(`#res-${phase}-xw${phase === 'ldg' ? '-kpi' : ''}`)).not.toHaveText('-');
      await page.locator(`#${phase}-wind-spd`).fill('');
      await expect(page.locator(`#res-${phase}-xw${phase === 'ldg' ? '-kpi' : ''}`)).toHaveText('-');
    });
  }
}

test('C56X compares actual takeoff and landing distances before rounding their display', async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { direction: '020', speed: '8', oat: '0', qnh: '1013' });
  await page.locator('#to-flaps').selectOption('15');
  await page.locator('#to-mass').evaluate((control) => {
    control.value = '17500';
    control.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const takeoff = await page.evaluate(() => {
    const airport = BeechcraftApp.airports.getSelectedAirportRecord('to');
    const raw = getC56xTakeoffFieldLengths({
      qnhHpa: 1013, fieldElevationFt: Number(airport['RWY Elev [ft] (B6)']),
      oatC: 0, weightLb: 17500, windDirectionDeg: 20, windSpeedKnots: 8,
      runwayHeadingDeg: Number(airport['RWYHDG [°](H6)']),
      runwaySlopePercent: Number(airport['Slope [%](G6)']), runwayConditionCode: '6',
      reverserStatus: 'AVAILABLE', antiIce: 'ON', flaps: 15, deiceFluidApplied: false,
    }).selectedDistanceFt * 0.3048;
    const read = () => ({
      badge: document.getElementById('c56x-badge-tora').textContent,
      marker: document.getElementById('tor-marker').dataset.val,
    });
    airport['TORA [m] (C6)'] = String(raw + 0.01);
    BeechcraftApp.c56x.updateC56xTakeoffFieldLength();
    const within = read();
    airport['TORA [m] (C6)'] = String(raw - 0.01);
    BeechcraftApp.c56x.updateC56xTakeoffFieldLength();
    return { raw, within, exceeded: read() };
  });
  expect(takeoff.within.badge).toBe('OK');
  expect(takeoff.exceeded.badge).toBe('FAIL');
  expect(takeoff.within.marker).toBe(String(Math.ceil(takeoff.raw)));

  await page.locator('#landing-tab-button').click();
  await chooseAirport(page, 'ldg', 'ESSA', '01L');
  await fillWeather(page, 'ldg', { direction: '020', speed: '8', oat: '15', qnh: '1013' });
  await page.locator('#ldg-mass').evaluate((control) => {
    control.value = '17000';
    control.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const landing = await page.evaluate(() => {
    const airport = BeechcraftApp.airports.getSelectedAirportRecord('ldg');
    const direction = Number(airport['RWYHDG [°](H6)']);
    const headwind = 8 * Math.cos((((20 - direction + 540) % 360) - 180) * Math.PI / 180);
    const raw = getC56xLandingPerformance({
      qnhHpa: 1013, fieldElevationFt: Number(airport['RWY Elev [ft] (B6)']),
      oatC: 15, weightLb: 17000, headwindKnots: headwind,
      runwaySlopePercent: Number(airport['Slope [%](G6)']), runwayConditionCode: '6',
      antiIce: 'OFF', reverserStatus: 'AVAILABLE',
    }).requiredDistanceFt * 0.3048;
    const read = () => ({
      status: document.getElementById('landing-exceedance-status').textContent,
      marker: document.getElementById('ldg-dist-down-marker').dataset.val,
    });
    airport['LDA [m](F6)'] = String(raw + 0.01);
    BeechcraftApp.workbookEngine.updateC56xLanding();
    const within = read();
    airport['LDA [m](F6)'] = String(raw - 0.01);
    BeechcraftApp.workbookEngine.updateC56xLanding();
    return { raw, within, exceeded: read() };
  });
  expect(landing.within.status).toContain('Within limits');
  expect(landing.exceeded.status).toContain('Exceeds LDA');
  expect(landing.within.marker).toBe(String(Math.ceil(landing.raw)));
});

test('C56X maximum takeoff mass recovers after clearing and restoring QNH', async ({ page }) => {
  await openApp(page, 'SE-RIJ');
  await chooseAirport(page, 'to', 'ESSA', '01L');
  await fillWeather(page, 'to', { speed: '0', oat: '0', qnh: '1013.25' });
  const mass = page.locator('#max-to-mass-val');
  const margin = page.locator('#max-to-mass-margin');
  const card = page.locator('#max-to-mass-card');
  await expect(mass).toHaveText(/[\d,]+ lbs$/);
  const originalMass = await mass.textContent();
  const originalMargin = await margin.textContent();
  await page.locator('#to-qnh').fill('');
  await expect(card).toHaveClass(/is-missing-data/);
  await expect(mass).toContainText('Required data missing');
  await expect(margin).toBeEmpty();
  await page.locator('#to-qnh').fill('1013.25');
  await expect(mass).toHaveText(originalMass);
  await expect(margin).toHaveText(originalMargin);
  await expect(card).not.toHaveClass(/is-missing-data/);
});
