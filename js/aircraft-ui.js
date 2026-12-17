import { getAirportRows, showAirportSelectionError, switchTab } from './airport-ui.js';
import { AIRCRAFT_REGISTRATIONS, AIRCRAFT_TYPE_BY_REGISTRATION, AppState, CELL_MAPPING, MASS_SLIDER_RANGES_BY_TYPE, MAX_DESIGN_LANDING_WEIGHT_LB_BY_TYPE, TAKEOFF_FLAPS_OPTIONS_BY_TYPE, configureAircraftRegistrationOptions, getPersistedFormStateKey } from './app-state.js';
import { updateC56xTakeoffFieldLength, updateMaxTakeoffMass } from './c56x-ui.js';
import { checkOfflineData, registerAppServiceWorker, setupSettingsMenu } from './offline-ui.js';
import { fetchMetarForAirport } from './results-ui.js';
import { getPersistedFormState, loadAirportDatabase, loadC56xPerformanceData, loadData, persistFormState, populateAirportSelects, restorePersistedFormState, setupEventListeners } from './workbook-data.js';
import { getOutputVal } from './workbook-adapter.js';
import { refreshOutputs, updateC56xLanding, updateEngineCellValues } from './workbook-engine.js';
import { readPerformanceInputs } from './performance-inputs.js';


// Aircraft selection and application startup

export function configureTakeoffFlaps(registration) {
  const select = document.getElementById('to-flaps');
  const options = TAKEOFF_FLAPS_OPTIONS_BY_TYPE[AIRCRAFT_TYPE_BY_REGISTRATION[registration]];
  if (!select || !options) return;

  const selectedValue = options.some((option) => option.value === select.value)
    ? select.value
    : options[0].value;
  select.replaceChildren(...options.map((option) => new Option(option.label, option.value)));
  select.value = selectedValue;
}

export function configureC56xRunwayInputs(registration) {
  if (AIRCRAFT_TYPE_BY_REGISTRATION[registration] !== 'C56X') return;

  const antiIceSelect = document.getElementById('to-anti-ice');
  if (antiIceSelect) antiIceSelect.value = 'ON';

  const rwccSelect = document.getElementById('to-rwcc');
  if (rwccSelect) {
    const selectedValue = ['1', '2', '3', '4', '5', '6'].includes(rwccSelect.value)
      ? rwccSelect.value
      : '';
    rwccSelect.replaceChildren(...['1', '2', '3', '4', '5', '6'].map(
      (code) => new Option(code, code)
    ));
    rwccSelect.value = selectedValue;
  }

  const reversersRow = document.getElementById('to-reversers-row');
  if (reversersRow) reversersRow.hidden = false;
  const deiceRow = document.getElementById('to-deice-row');
  if (deiceRow) deiceRow.hidden = false;
  const reversersSelect = document.getElementById('to-reversers');
  if (reversersSelect && !['AVAILABLE', 'INOP'].includes(reversersSelect.value)) {
    reversersSelect.value = 'AVAILABLE';
  }
}

export function configureC56xLandingPage(registration) {
  if (AIRCRAFT_TYPE_BY_REGISTRATION[registration] !== 'C56X') return;

  document.querySelectorAll('.ldg-excel-only').forEach((element) => { element.hidden = true; });
  document.querySelectorAll('.ldg-c56x-only').forEach((element) => { element.hidden = false; });
  const flapsRow = document.getElementById('ldg-flaps-row');
  if (flapsRow) flapsRow.hidden = false;
  const flapsSelect = document.getElementById('ldg-flaps');
  if (flapsSelect) {
    flapsSelect.replaceChildren(new Option('Flaps 35°', '35'));
    flapsSelect.value = '35';
  }
  const antiIceRow = document.getElementById('ldg-anti-ice-row');
  if (antiIceRow) antiIceRow.hidden = false;
  const reversersRow = document.getElementById('ldg-reversers-row');
  if (reversersRow) reversersRow.hidden = false;
  const reversersSelect = document.getElementById('ldg-reversers');
  if (reversersSelect && !['AVAILABLE', 'INOP'].includes(reversersSelect.value)) {
    reversersSelect.value = 'AVAILABLE';
  }
  const climbLabel = document.getElementById('ldg-missed-climb-label');
  if (climbLabel) climbLabel.textContent = 'Approach / Landing climb gradient';
  ['ldg-missed-climb', 'ldg-missed-climb-status'].forEach((id) => {
    const element = document.getElementById(id);
    if (element) element.hidden = true;
  });
  const climbLines = document.getElementById('ldg-c56x-climb');
  if (climbLines) climbLines.hidden = false;
  const distanceMarker = document.getElementById('ldg-dist-down-marker');
  if (distanceMarker) distanceMarker.dataset.label = 'LD';
  const vrefLabel = document.getElementById('res-ldg-vref-label');
  if (vrefLabel) vrefLabel.hidden = true;
  const vrefValue = document.getElementById('res-ldg-vref-value');
  if (vrefValue) vrefValue.hidden = true;
  const speeds = document.getElementById('ldg-c56x-speeds');
  if (speeds) speeds.hidden = false;
  const headerBadge = document.getElementById('ldg-header-badge');
  if (headerBadge) headerBadge.textContent = 'AFM revision:56XFM-13';
  const ldgTitle = document.getElementById('ldg-header-title');
  if (ldgTitle) ldgTitle.textContent = 'C56X Landing Performance';
}

export function updateLandingOverweightWarning() {
  const aircraftType = AIRCRAFT_TYPE_BY_REGISTRATION[
    document.getElementById('global-registration')?.value
  ];
  const limitLb = MAX_DESIGN_LANDING_WEIGHT_LB_BY_TYPE[aircraftType];
  const rawMass = document.getElementById('ldg-mass')?.value;
  const weightLb = rawMass === undefined || String(rawMass).trim() === '' ? NaN : Number(rawMass);
  const overweight = Boolean(limitLb) && weightLb > limitLb;
  const warning = document.getElementById('ldg-overweight-warning');
  if (warning) {
    warning.hidden = !overweight;
    if (limitLb) {
      const formattedLimit = limitLb.toLocaleString('en-US');
      warning.replaceChildren(
        Object.assign(document.createElement('strong'), { textContent: 'Emergency use only.' }),
        ` Landing mass is above the maximum design landing weight of ${formattedLimit} lb. ` +
        `These figures are provided only for an emergency that requires landing above ${formattedLimit} lb. ` +
        'Do not plan a normal landing at this weight; refer to the Abnormal/Emergency procedures.'
      );
    }
  }
  const massLabel = document.getElementById('ldg-mass-val');
  if (massLabel) massLabel.style.color = overweight ? '#f85149' : 'var(--accent, #00d2ff)';
  return overweight;
}

export function configureMassSliders(registration) {
  const ranges = MASS_SLIDER_RANGES_BY_TYPE[AIRCRAFT_TYPE_BY_REGISTRATION[registration]];
  if (!ranges) return;

  Object.entries(ranges).forEach(([sheetType, range]) => {
    const prefix = sheetType === 'takeoff' ? 'to' : 'ldg';
    const slider = document.getElementById(`${prefix}-mass`);
    if (!slider) return;

    slider.min = String(range.min);
    slider.max = String(range.max);
    slider.value = String(range.default);
    const valueLabel = document.getElementById(`${prefix}-mass-val`);
    if (valueLabel) valueLabel.textContent = slider.value;
  });
  updateLandingOverweightWarning();
}

export function configureTakeoffTechnique(registration) {
  const row = document.getElementById('to-technique-row');
  const isB190 = AIRCRAFT_TYPE_BY_REGISTRATION[registration] === 'B190';
  if (row) row.hidden = !isB190;
}

// Workbook defaults and visible controls must agree before any results are rendered.
// Weather comes from the workbook when it has a valid number; saved form inputs
// are restored afterwards. The C56X engine does not use workbook cells.
function requiredWorkbookFields(registration) {
  const fields = [
    ['Take-off mass', 'to-mass'], ['Landing mass', 'ldg-mass'],
    ['Take-off RCC', 'to-rwcc'], ['Landing RCC', 'ldg-rwcc'],
    ['Take-off flaps', 'to-flaps'], ['Take-off anti-ice', 'to-anti-ice'],
  ];
  if (AIRCRAFT_TYPE_BY_REGISTRATION[registration] === 'B190') fields.push(['Take-off technique', 'to-technique']);
  return fields;
}

export function initializeWorkbookInputs(registration, invalidSaved = new Set(), syncWeather = true) {
  if (AIRCRAFT_REGISTRATIONS[registration]?.performanceEngine !== 'workbook' || !AppState.hfInstance) {
    throw new Error('A workbook must be loaded before synchronizing its inputs.');
  }

  const weatherFields = { 'wind-dir': 'windDir', 'wind-spd': 'windSpeed', oat: 'oat', qnh: 'qnh' };
  for (const [prefix, sheetType] of syncWeather ? [['to', 'takeoff'], ['ldg', 'landing']] : []) {
    const config = CELL_MAPPING[sheetType];
    for (const [controlName, field] of Object.entries(weatherFields)) {
      const control = document.getElementById(`${prefix}-${controlName}`);
      if (!control) throw new Error(`Missing ${prefix} ${controlName} input.`);
      const value = getOutputVal(config.sheetName, config.inputs[field], false);
      control.value = typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
    }
  }

  const inputs = readPerformanceInputs(document);
  const missing = requiredWorkbookFields(registration).filter(([, id]) => {
    const control = document.getElementById(id);
    const value = control?.value;
    return invalidSaved.has(id) || !value || !control || !control.checkValidity() ||
      (id.endsWith('-mass') && (!Number.isFinite(Number(value)) || Number(value) <= 0));
  });
  if (missing.length) {
    const error = new Error(`Missing or invalid required performance inputs: ${missing.map(([label]) => label).join(', ')}.`);
    error.name = 'MissingPerformanceInputsError';
    error.fields = missing.map(([label, id]) => ({ label, id }));
    throw error;
  }
  const takeoff = {
    mass: Number(inputs.takeoff.mass),
    rwcc: inputs.takeoff.rwcc,
    flaps: inputs.takeoff.flaps,
    antiIce: inputs.takeoff.antiIce,
  };
  if (AIRCRAFT_TYPE_BY_REGISTRATION[registration] === 'B190') {
    takeoff.technique = inputs.takeoff.technique;
  }
  updateEngineCellValues('takeoff', takeoff);
  updateEngineCellValues('landing', { mass: Number(inputs.landing.mass), rwcc: inputs.landing.rwcc });
  for (const [phase, values] of [['takeoff', takeoff], ['landing', { mass: Number(inputs.landing.mass), rwcc: inputs.landing.rwcc }]]) {
    const config = CELL_MAPPING[phase];
    for (const [field, expected] of Object.entries(values)) {
      if (String(getOutputVal(config.sheetName, config.inputs[field], false)) !== String(expected)) {
        throw new Error(`Could not synchronize ${phase} ${field} to the workbook.`);
      }
    }
  }
  refreshOutputs();
}

async function recoverMissingFields(error, saved) {
      const fields = error.fields;
      let restored = false;
      for (const { id } of fields) {
        const control = document.getElementById(id);
        const value = saved[id];
        if (!control || typeof value !== 'string' || !value) continue;
        if (control instanceof HTMLSelectElement && ![...control.options].some(option => option.value === value)) continue;
        control.value = value;
        if (control.value === value && control.checkValidity()) restored = true;
      }
      if (restored) return false;
      const version = document.getElementById('app-version')?.textContent || 'unknown';
      const navigation = performance.getEntriesByType?.('navigation')?.[0]?.type || 'unknown';
      showAirportSelectionError(`${error.message} Performance results are unavailable. Version: ${version}; start type: ${navigation}.`);
      const form = document.createElement('form');
      form.id = 'startup-input-recovery';
      const explanation = document.createElement('p');
      explanation.textContent = 'Select the missing values to continue. Performance results are unavailable until the inputs are synchronized.';
      form.append(explanation);
      for (const { label, id } of fields) {
        const original = document.getElementById(id);
        if (!original) throw new Error(`Missing required control: ${id}`);
        const wrapper = document.createElement('label');
        wrapper.textContent = label;
        const control = original.cloneNode(true);
        if (control instanceof HTMLInputElement && control.type === 'range') control.type = 'number';
        control.id = `recovery-${id}`;
        control.removeAttribute('data-action-change');
        control.removeAttribute('data-action-input');
        control.required = true;
        control.value = '';
        wrapper.append(control);
        form.append(wrapper);
      }
      const button = document.createElement('button');
      button.type = 'submit';
      button.textContent = 'Continue';
      form.append(button);
      document.querySelector('main').before(form);
      await new Promise(resolve => form.addEventListener('submit', event => {
        event.preventDefault();
        for (const { id } of fields) document.getElementById(id).value = form.querySelector(`#recovery-${id}`).value;
        form.remove();
        resolve();
      }, { once: true }));
      return true;
}

async function recoverWorkbookInputs(registration, { syncWeather = true, restoreSaved = true } = {}) {
  let saved = getPersistedFormState();
  const invalidSaved = new Set();
  for (const [, id] of restoreSaved ? requiredWorkbookFields(registration) : []) {
    if (!Object.prototype.hasOwnProperty.call(saved, id)) continue;
    const control = document.getElementById(id);
    const value = saved[id];
    if (!control || typeof value !== 'string' || !value) { invalidSaved.add(id); continue; }
    control.value = value;
    if (control.value !== value || !control.checkValidity() || (id.endsWith('-mass') && Number(value) <= 0)) invalidSaved.add(id);
  }
  let recovered = false;
  const correctedFields = new Set();
  while (true) {
    try {
      initializeWorkbookInputs(registration, invalidSaved, syncWeather);
      showAirportSelectionError('');
      return recovered ? Object.fromEntries([...correctedFields].map(id => [id, document.getElementById(id).value])) : null;
    } catch (error) {
      if (error.name !== 'MissingPerformanceInputsError') throw error;
      const corrected = await recoverMissingFields(error, saved);
      if (corrected) error.fields.forEach(({ id }) => { invalidSaved.delete(id); correctedFields.add(id); });
      recovered = true;
      saved = {};
    }
  }
}

function persistRecoveredInputs(inputs) {
  if (!inputs || !Object.keys(inputs).length) return;
  localStorage.setItem(getPersistedFormStateKey(), JSON.stringify({ ...getPersistedFormState(), ...inputs }));
}

async function recoverC56xRunwayConditions(savedInputs) {
  for (const id of ['to-rwcc', 'ldg-rwcc']) {
    const control = document.getElementById(id);
    if (Object.prototype.hasOwnProperty.call(savedInputs, id) &&
        !['1', '2', '3', '4', '5', '6'].includes(savedInputs[id])) control.value = '';
  }
  const missing = ['to', 'ldg'].filter(prefix =>
    !['1', '2', '3', '4', '5', '6'].includes(document.getElementById(`${prefix}-rwcc`)?.value)
  ).map(prefix => ({ id: `${prefix}-rwcc`, label: `${prefix === 'to' ? 'Take-off' : 'Landing'} RCC` }));
  if (!missing.length) return;
  await recoverMissingFields({ message: `Missing or invalid required performance inputs: ${missing.map(field => field.label).join(', ')}.`, fields: missing }, {});
  persistFormState();
  showAirportSelectionError('');
}

export function showRegistrationError(message) {
  const errorElement = document.getElementById('registration-error');
  if (!errorElement) return;
  errorElement.textContent = message;
  errorElement.hidden = false;
}

export function clearRegistrationError() {
  const errorElement = document.getElementById('registration-error');
  if (!errorElement) return;
  errorElement.textContent = '';
  errorElement.hidden = true;
}

export function applyRegistrationChange(registration) {
  localStorage.setItem('selected_reg', registration);
  clearRegistrationError();
  window.location.reload();
}

export function handleRegistrationChange(registration) {
  const registrationSelect = document.getElementById('global-registration');
  if (!registrationSelect) return;

  // Ignore transient empty values while the registration options are being rebuilt.
  if (registration === '') {
    const fallback = localStorage.getItem('selected_reg');
    registrationSelect.value = AIRCRAFT_TYPE_BY_REGISTRATION[fallback] ? fallback : 'SE-LTL';
    return;
  }

  if (!AIRCRAFT_TYPE_BY_REGISTRATION[registration]) {
    registrationSelect.value = 'SE-LTL';
    showRegistrationError(`No performancedata is available for ${registration}. `);
    return;
  }

  const previousRegistration = localStorage.getItem('selected_reg') || 'SE-LTL';
  const previousType = AIRCRAFT_TYPE_BY_REGISTRATION[previousRegistration];
  const nextType = AIRCRAFT_TYPE_BY_REGISTRATION[registration];
  if (previousType && nextType && previousType !== nextType) {
    const message = document.getElementById('aircraft-change-message');
    if (message) {
      message.textContent = `You are switching from ${previousType} to ${nextType}. Performance data and calculations are aircraft-specific. Are you absolutely sure you want to continue?`;
    }
    const warningDialog = document.getElementById('aircraft-change-dialog');
    if (!warningDialog || typeof warningDialog.showModal !== 'function') {
      registrationSelect.value = previousRegistration;
      showRegistrationError('Cannot confirm the aircraft type change because the warning dialog is unavailable.');
      return;
    }
    AppState.pendingRegistrationChange = { previousRegistration, registration };
    if (!warningDialog.open) warningDialog.showModal();
    return;
  }

  applyRegistrationChange(registration);
}

export function cancelAircraftTypeChange() {
  if (AppState.pendingRegistrationChange) {
    const registrationSelect = document.getElementById('global-registration');
    if (registrationSelect) registrationSelect.value = AppState.pendingRegistrationChange.previousRegistration;
  }
  AppState.pendingRegistrationChange = null;
  const warningDialog = document.getElementById('aircraft-change-dialog');
  if (warningDialog?.open) warningDialog.close();
}

export function confirmAircraftTypeChange() {
  if (!AppState.pendingRegistrationChange) return;
  const { registration } = AppState.pendingRegistrationChange;
  AppState.pendingRegistrationChange = null;
  const warningDialog = document.getElementById('aircraft-change-dialog');
  if (warningDialog?.open) warningDialog.close();
  applyRegistrationChange(registration);
}

function finishInitialization() {
  const main = document.querySelector('main');
  if (!main) throw new Error('The performance interface is missing.');
  main.hidden = false;
  try {
    // Render once more when the layout has dimensions (runway charts depend on it).
    refreshOutputs();
  } catch (error) {
    main.hidden = true;
    throw error;
  }
  const registration = document.getElementById('global-registration');
  if (registration) registration.disabled = false;
  document.getElementById('initialization-status')?.remove();
}

// 1. Huvudfunktion som kör igång allt i rätt ordning
export async function init({ onWorkbookReady } = {}) {
  let stage = 'application setup';
  try {
    const warningDialog = document.getElementById('aircraft-change-dialog');
    warningDialog?.addEventListener('cancel', cancelAircraftTypeChange);

    const versionElement = document.getElementById('app-version');
    if (versionElement) {
      const activeWorkerUrl = navigator.serviceWorker?.controller?.scriptURL;
      const installedVersion = activeWorkerUrl
        ? new URL(activeWorkerUrl).searchParams.get('v')
        : null;
      versionElement.textContent = `v${installedVersion || window.APP_VERSION}`;
    }

    console.log("Startar PWA och laddar data...");

    const registrationSelect = document.getElementById('global-registration');
    configureAircraftRegistrationOptions(registrationSelect);
    const savedRegistration = localStorage.getItem('selected_reg');
    if (registrationSelect && savedRegistration && AIRCRAFT_TYPE_BY_REGISTRATION[savedRegistration]) {
      registrationSelect.value = savedRegistration;
    }
    if (registrationSelect && !AIRCRAFT_TYPE_BY_REGISTRATION[registrationSelect.value]) {
      const unsupportedRegistration = registrationSelect.value;
      registrationSelect.value = 'SE-LTL';
      localStorage.setItem('selected_reg', 'SE-LTL');
      showRegistrationError(`No performancedata is available for ${unsupportedRegistration}. `);
    }
    configureTakeoffFlaps(registrationSelect?.value || 'SE-LTL');
    const selectedRegistration = registrationSelect?.value || 'SE-LTL';
    configureMassSliders(selectedRegistration);
    configureTakeoffTechnique(selectedRegistration);

    const selectedAircraft = AIRCRAFT_REGISTRATIONS[selectedRegistration];
    if (!selectedAircraft) {
      throw new Error(`No aircraft configuration is available for ${selectedRegistration}.`);
    }

    if (selectedAircraft.performanceEngine === 'c56x') {
      configureC56xRunwayInputs(selectedRegistration);
      configureC56xLandingPage(selectedRegistration);
      stage = 'C56X performance data';
      await loadC56xPerformanceData();
      stage = 'application setup';
      const c56xPerformance = document.getElementById('c56x-takeoff-performance');
      if (c56xPerformance) c56xPerformance.hidden = false;
      [
        'takeoff-performance-heading',
        'takeoff-performance-checklist',
      ].forEach((id) => {
        const element = document.getElementById(id);
        if (element) {
          element.hidden = true;
          element.style.display = 'none';
        }
      });
      const maxMassTitle = document.getElementById('max-to-mass-title');
      if (maxMassTitle) maxMassTitle.textContent = 'Max take-off mass, current setup';

      stage = 'airport data';
      AppState.globalData.airports = await loadAirportDatabase();
      stage = 'application setup';
      populateAirportSelects();
      const savedC56xInputs = getPersistedFormState();
      restorePersistedFormState({}, { persist: false });
      await recoverC56xRunwayConditions(savedC56xInputs);
      if (Object.keys(savedC56xInputs).length) persistFormState();
      setupEventListeners();
      updateMaxTakeoffMass();
      updateC56xTakeoffFieldLength();
      updateC56xLanding();
      if (['dispatch', 'landing'].includes(localStorage.getItem('selected_tab'))) switchTab(localStorage.getItem('selected_tab'));
      ['to', 'ldg'].forEach((prefix) => {
        if (getAirportRows(AppState.airportSelection[prefix].icao).length) {
          fetchMetarForAirport(prefix);
        }
      });
      clearRegistrationError();
      AppState.appInitializationFailed = false;
      setupSettingsMenu();
      registerAppServiceWorker();
      finishInitialization();
      return;
    }

    if (selectedAircraft.performanceEngine !== 'workbook') {
      throw new Error(
        `Unsupported performance engine "${selectedAircraft.performanceEngine}" for ${selectedRegistration}.`
      );
    }
    if (!selectedAircraft.workbook) {
      throw new Error(`No workbook is configured for ${selectedRegistration}.`);
    }

    // Ladda in Excel och skapa HyperFormula-instansen
    stage = 'aircraft workbook';
    await loadData(selectedRegistration);
    stage = 'workbook initialization';
    onWorkbookReady?.(AppState.hfInstance);
    const recoveredInputs = await recoverWorkbookInputs(selectedRegistration);
    persistRecoveredInputs(recoveredInputs);
    stage = 'airport data';
    AppState.globalData.airports = await loadAirportDatabase();
    stage = 'application setup';

    // Fyll rullistor och koppla eventlyssnare
    populateAirportSelects();
    restorePersistedFormState(recoveredInputs || {}, { persist: false });
    const laterCorrections = await recoverWorkbookInputs(selectedRegistration, { syncWeather: false, restoreSaved: false });
    persistRecoveredInputs(laterCorrections);
    persistFormState();
    setupEventListeners();
    refreshOutputs();
    const savedTab = localStorage.getItem('selected_tab');
    switchTab(['dispatch', 'takeoff', 'landing'].includes(savedTab) ? savedTab : 'dispatch');
    ['to', 'ldg'].forEach((prefix) => {
      if (getAirportRows(AppState.airportSelection[prefix].icao).length) {
        fetchMetarForAirport(prefix);
      }
    });
    AppState.appInitializationFailed = false;
    setupSettingsMenu();
    registerAppServiceWorker();
    finishInitialization();

    console.log("Appen är helt initierad!");
  } catch (error) {
    console.error("Kunde inte slutföra init():", error);
    AppState.appInitializationFailed = true;
    const main = document.querySelector('main');
    if (main) main.hidden = true;
    const registration = document.getElementById('global-registration');
    if (registration) registration.disabled = false;
    const initStatus = document.getElementById('initialization-status');
    if (initStatus) initStatus.textContent = 'The performance calculator could not start.';
    try { setupSettingsMenu(); } catch (settingsError) { console.error('Could not initialize settings:', settingsError); }
    const message = error?.name === 'MissingPerformanceInputsError' ? error.message
      : error?.name === 'WorkbookDownloadError'
        ? 'The aircraft workbook could not be downloaded. Check your connection or Settings → Offline use.'
        : stage === 'aircraft workbook'
          ? 'The aircraft workbook could not be processed.'
          : `An error occurred during ${stage}.`;
    const version = document.getElementById('app-version')?.textContent || 'unknown';
    const navigation = performance.getEntriesByType?.('navigation')?.[0]?.type || 'unknown';
    showAirportSelectionError(
      `Could not initialize the performance calculator: ${message} ` +
      `Performance results are unavailable. Version: ${version}; start type: ${navigation}.`
    );
    checkOfflineData();
  }
}
