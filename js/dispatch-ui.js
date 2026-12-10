import { AIRCRAFT_MODELS, AIRCRAFT_TYPE_BY_REGISTRATION, AIRPORT_LOOKUP_CELLS_BY_PAGE, AppState, CELL_MAPPING, TAKEOFF_RESULT_COLUMN_BY_FLAPS } from './app-state.js';
import { airportCellValue, evaluateC56xTakeoffRunwayAvailability, getAirportLookupCellValue, getAirportRows, getC56xEngineOutClimbPath, getLandingAirportRecord, getRunwayHeading, getRunwayRows, getSelectedAirportRecord, handleAirportIcaoKeydown, persistAirportSelection, refreshRunwaySuggestionSelection, showAirportIcaoSuggestions, switchTab, syncAirportControls, updateCustomAirportData } from './airport-ui.js';
import { addDispatchDateTime, addDispatchTriptime, createDispatchCalculationState, deleteDispatchPreset, latestTafReport, normalizeDispatchPreset, parseTafAtTime, readDispatchPresets, resolveDispatchForecastTime, resolveDispatchPresetTimes, saveDispatchPreset, updateDispatchCalculations, validateDispatchPreset } from './dispatch-core.js';
import { getRunwayWindComponents, hasRequiredTakeoffInputs } from './performance-inputs.js';
import { finiteNumber, windLimitStatus } from './performance-limits.js';
import { MetarWeather } from './metar-weather.js';
import { fetchMetarForIcao, setTransferredMetar } from './results-ui.js';
import { parseCellRef } from './workbook-adapter.js';
import { isCustomAirportEnabled, loadCustomAirports, persistFormState } from './workbook-data.js';

const state = createDispatchCalculationState();
let metarExpiryTimer = null;
let autoUpdateTimer = null;
let updateSequence = 0;
const automaticMetarCache = new Map();
const automaticTafCache = new Map();
let verifiedLanding = [];
let verifiedLandingSelection = 0;
let dispatchRegistration = '';
let dispatchWorkbookTemplate;
let dispatchLocked = false;
let clearDispatchPlanAction = null;
let takeoffNavigationTimer = null;
const names = ['Departure', 'Destination', 'Alternate 1', 'Alternate 2'];
const presetFields = ['departure', 'destination', 'alternate1', 'alternate2'];
const presetTimes = ['etd', 'etaDestination', 'etaAlternate1', 'etaAlternate2'];
const presetTriptimes = ['destinationTriptime', 'alternate1Triptime', 'alternate2Triptime'];

// Capture the original aircraft workbook before the live forms modify it.
export function setDispatchWorkbookTemplate(workbook) {
  dispatchWorkbookTemplate = structuredClone(workbook.getAllSheetsSerialized());
}

// Every Dispatch update gets its own workbook and must supply all inputs.
export function createIndependentWorkbook(source, hyperFormula) {
  if (!source || !hyperFormula) throw new Error('Workbook calculator unavailable');
  const sheets = typeof source.getAllSheetsSerialized === 'function' ? source.getAllSheetsSerialized() : source;
  const instance = hyperFormula.buildFromSheets(structuredClone(sheets), { licenseKey: 'gpl-v3' });
  return {
    setValues(sheetName, valuesByRef) {
      const sheet = instance.getSheetId(sheetName);
      if (sheet === undefined) throw new Error(`Unknown workbook sheet: ${sheetName}`);
      const updates = Object.entries(valuesByRef).map(([ref, value]) => {
        const position = parseCellRef(ref);
        if (!position) throw new Error(`Invalid workbook cell: ${ref}`);
        return { position, value };
      });
      instance.batch(() => updates.forEach(({ position, value }) => {
        instance.setCellContents({ sheet, ...position }, [[value]]);
      }));
    },
    getValue(sheetName, ref) {
      const sheet = instance.getSheetId(sheetName);
      const position = parseCellRef(ref);
      if (sheet === undefined || !position) throw new Error(`Invalid workbook cell: ${sheetName}!${ref}`);
      return instance.getCellValue({ sheet, ...position });
    },
    destroy() { instance.destroy(); },
  };
}

function addHour(time) {
  return addDispatchTriptime(time);
}

function initialTimes(now = new Date()) {
  const etd = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  const destination = addHour(etd);
  return [etd, destination, addHour(destination), addHour(destination)];
}

function renderCard(name, index, model, time, date) {
  const departure = index === 0;
  const c56x = model === AIRCRAFT_MODELS.C56X;
  const range = model.massRanges[departure ? 'takeoff' : 'landing'];
  const flaps = departure ? model.takeoffFlaps.map((option) => `<option value="${option.value}">${option.label}</option>`).join('')
    : c56x ? '<option value="35">35°</option>' : '<option value="DOWN">DOWN</option><option value="UP">UP</option>';
  return `<article class="card dispatch-card" data-index="${index}">
    <h3>${name}${index === 3 ? ' (optional)' : ''}</h3>
    <label>ICAO <span class="icao-autocomplete"><input id="dispatch-${index}-icao" data-field="icao" type="text" maxlength="4" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dispatch-${index}-suggestions"><span id="dispatch-${index}-suggestions" class="icao-suggestions" role="listbox" hidden></span></span><small data-airport-source class="dispatch-airport-source" hidden>Custom airport</small></label>
    <label>Runway <select data-field="runway"><option value="">Auto-select</option></select></label>
    ${departure ? '<label data-intersection-control>Intersection <select data-field="intersection"><option value="">Full runway</option></select></label>' : ''}
    <small data-runway-selection-status role="status" aria-live="polite"></small>
    <label>${departure ? 'Departure' : 'Arrival'} date (UTC) <input data-field="date" type="date" value="${date}"></label>
    <small data-schedule-note></small>
    <label><span class="dispatch-label-stack"><span>${departure ? 'ETD' : 'ETA'} (UTC)</span>${!departure ? '<small data-eta-status class="dispatch-calculated-badge" role="status" aria-live="polite" title="ETA calculated from the preceding leg." hidden>Calculated</small>' : ''}</span><span class="dispatch-field-control">${departure
      ? `<span class="dispatch-now-row"><input data-field="time" type="time" value="${time}"><button type="button" data-use-now>Now</button></span>`
      : `<input data-field="time" type="time" value="${time}">`}</span></label>
    <div class="dispatch-weather-heading"><span>Weather</span>${index >= 2 ? '<strong>TAF only</strong><input data-field="useMetar" type="hidden"><input data-field="useTaf" type="hidden" value="true"><input data-field="useManual" type="hidden">' : `<label class="dispatch-metar-toggle"><input data-field="useMetar" name="dispatch-${index}-weather" type="radio" ${departure ? 'checked' : ''}> METAR</label><label class="dispatch-metar-toggle"><input data-field="useTaf" name="dispatch-${index}-weather" type="radio" ${departure ? '' : 'checked'}> TAF</label><label class="dispatch-metar-toggle"><input data-field="useManual" name="dispatch-${index}-weather" type="radio"> Manual</label>`}</div>
    <div class="dispatch-metar-row">
      <div class="dispatch-metar-title"><span>METAR:</span><button type="button" data-update-metar>Update</button></div>
      <span id="dispatch-${index}-metar-display" class="metar-display-line">-</span>
    </div>
    <div class="dispatch-taf-row" ${departure ? 'hidden' : ''}>
      <div class="dispatch-metar-title"><span>TAF:</span><button type="button" data-update-taf>Update</button></div>
      <span class="dispatch-taf-display">-</span>
      <small class="dispatch-taf-error" role="alert" hidden></small>
      <small class="dispatch-taf-source">TAF wind; temperature and QNH from the latest METAR.</small>
    </div>
    <details class="dispatch-weather-panel">
      <summary>Weather inputs</summary>
      <div class="dispatch-weather">
      <label>Wind Direction <input data-field="windDir" type="number" min="0" max="360" readonly></label>
      <label>Wind Spd <input data-field="windSpeed" type="number" min="0" readonly></label>
      <label>OAT °C <input data-field="oat" type="number" readonly></label>
      <label>QNH <input data-field="qnh" type="number" min="1" readonly></label>
      </div>
    </details>
    <label><span class="dispatch-label-stack"><span class="dispatch-field-label">${departure ? 'Take-off' : 'Landing'} mass (lb)<span data-mass-error class="dispatch-input-warning" role="img" hidden>!</span></span>${!departure ? '<small data-mass-status class="dispatch-calculated-badge" role="status" aria-live="polite" title="Calculated from take-off mass and ETD/ETA." hidden>Calculated</small>' : ''}</span><span class="dispatch-field-control"><input data-field="mass" type="number" min="${range.min}" max="${range.max}" step="1" value="${range.default}"></span></label>
    <label><span class="dispatch-field-label">Runway Condition Code<span data-rcc-error class="dispatch-input-warning" role="img" hidden>!</span></span><span class="dispatch-field-control"><select data-field="rwcc"><option value="">Select RCC</option>${[6, 5, 4, 3, 2, 1].map((n) => `<option>${n}</option>`).join('')}</select></span></label>
    <label>Flaps <select data-field="flaps">${flaps}</select></label>
    ${departure || c56x ? '<label>Anti-ice <select data-field="antiIce"><option>OFF</option><option>ON</option></select></label>' : ''}
    ${c56x ? '<label>Reversers <select data-field="reversers"><option value="AVAILABLE">Available</option><option>INOP</option></select></label>' : ''}
    ${departure && c56x ? '<label>Type II/III/IV deice fluid <select data-field="deice"><option>NO</option><option>YES</option></select></label>' : ''}
    ${departure && model === AIRCRAFT_MODELS.B190 ? '<label>Take-off technique <select data-field="technique"><option>Static T/O power</option><option>Rolling take off</option></select></label>' : ''}
  </article>`;
}

function syncRunwayControls(card) {
  const icao = card.querySelector('[data-field="icao"]').value.trim().toUpperCase();
  const customSource = card.querySelector('[data-airport-source]');
  if (customSource) {
    customSource.hidden = !isCustomAirportEnabled() ||
      !loadCustomAirports().some((airport) => airport.ICAO === icao);
  }
  const runwaySelect = card.querySelector('[data-field="runway"]');
  const intersectionSelect = card.querySelector('[data-field="intersection"]');
  const selectedRunway = card.dataset.pendingRunway ?? runwaySelect.value;
  const selectedIntersection = card.dataset.pendingIntersection ?? intersectionSelect?.value ?? '';
  const rows = icao ? getAirportRows(icao) : [];
  const runwayValues = [...new Set(rows.map((row) => String(row.RWY || '')).filter(Boolean))];
  runwaySelect.innerHTML = '<option value="">Auto-select</option>' + runwayValues
    .map((runway) => `<option value="${runway}">RWY ${runway}</option>`).join('');
  runwaySelect.value = runwayValues.includes(selectedRunway) ? selectedRunway : '';
  delete card.dataset.pendingRunway;
  if (!intersectionSelect) return;
  const intersections = runwaySelect.value
    ? [...new Set(rows.filter((row) => String(row.RWY) === runwaySelect.value).map((row) => String(row.Intersection || '')).filter(Boolean))]
    : [];
  intersectionSelect.innerHTML = '<option value="">Full runway</option>' + intersections
    .map((intersection) => `<option value="${intersection}">${intersection}</option>`).join('');
  intersectionSelect.value = intersections.includes(selectedIntersection) ? selectedIntersection : '';
  delete card.dataset.pendingIntersection;
}

function syncLandingMasses(root) {
  const aircraftType = AIRCRAFT_TYPE_BY_REGISTRATION[dispatchRegistration];
  const fuelBurn = {
    BE20: { fixed: 90, perHour: 500 },
    B190: { fixed: 110, perHour: 700 },
    C56X: { fixed: 100, perHour: 1150 },
  }[aircraftType];
  const cards = [...root.querySelectorAll('.dispatch-card')];
  const departureMass = Number(cards[0]?.querySelector('[data-field="mass"]').value);
  const etd = resolveDispatchForecastTime(cards[0]?.querySelector('[data-field="time"]').value,
    cards[0]?.querySelector('[data-field="date"]').value);
  for (const card of cards.slice(1)) {
    const eta = resolveDispatchForecastTime(card.querySelector('[data-field="time"]').value,
      card.querySelector('[data-field="date"]').value);
    const massInput = card.querySelector('[data-field="mass"]');
    const status = card.querySelector('[data-mass-status]');
    if (!fuelBurn || !Number.isFinite(departureMass) || departureMass <= 0 || !etd || !eta || eta < etd) {
      massInput.value = '';
      massInput.classList.remove('is-calculated');
      status.hidden = true;
      status.title = eta && etd && eta < etd
        ? 'Landing mass needs an ETA after departure.'
        : 'Enter a take-off mass and valid ETD/ETA to calculate landing mass.';
      status.setAttribute('aria-label', status.title);
      continue;
    }
    const elapsedHours = (eta.getTime() - etd.getTime()) / 3600000;
    const landingMass = Math.round(departureMass - fuelBurn.fixed - fuelBurn.perHour * elapsedHours);
    massInput.value = String(landingMass);
    massInput.classList.add('is-calculated');
    status.title = `Calculated from take-off mass and ${elapsedHours.toFixed(1)} h from ETD to ETA. Editable.`;
    status.setAttribute('aria-label', status.title);
    status.hidden = false;
  }
}

function getWeatherMode(card) {
  if (Number(card.dataset.index) >= 2) return 'useTaf';
  return ['useMetar', 'useTaf', 'useManual'].find((field) =>
    card.querySelector(`[data-field="${field}"]`).checked) || 'useManual';
}

function setWeatherMode(card) {
  const index = Number(card.dataset.index);
  if (index >= 2) {
    card.querySelector('[data-field="useTaf"]').checked = true;
    card.querySelector('[data-field="useMetar"]').checked = false;
    card.querySelector('[data-field="useManual"]').checked = false;
  }
  const useMetar = getWeatherMode(card) === 'useMetar';
  const useTaf = getWeatherMode(card) === 'useTaf';
  card.querySelectorAll('.dispatch-weather input').forEach((input) => { input.readOnly = useMetar || useTaf; });
  card.querySelector('[data-update-metar]').disabled = !useMetar && !useTaf;
  card.querySelector('.dispatch-taf-row').hidden = !useTaf;
  card.querySelector('.dispatch-weather-panel').open = !useMetar && !useTaf;
}

function showScheduleNotes(root) {
  const cards = [...root.querySelectorAll('.dispatch-card')];
  const instant = (card) => resolveDispatchForecastTime(card.querySelector('[data-field="time"]').value,
    card.querySelector('[data-field="date"]').value);
  cards.forEach((card, index) => {
    const target = instant(card);
    const parent = index ? instant(cards[index === 1 ? 0 : 1]) : null;
    const today = new Date().toISOString().slice(0, 10);
    card.querySelector('[data-schedule-note]').textContent = !target ? 'Enter a UTC date and time.'
      : parent && target < parent ? 'ETA precedes the preceding leg. Review the date and time.'
        : target.toISOString().slice(0, 10) < today ? 'Saved flight date is in the past. Review before use.' : '';
  });
}

function syncAutomaticSchedule(root) {
  const cards = [...root.querySelectorAll('.dispatch-card')];
  cards.slice(1).forEach((card, offset) => {
    if (card.dataset.etaAutomatic === 'false') return;
    const parent = cards[offset === 0 ? 0 : 1];
    const arrival = addDispatchDateTime(parent.querySelector('[data-field="date"]').value,
      parent.querySelector('[data-field="time"]').value, card.dataset.etaTriptime || '01:00');
    card.querySelector('[data-field="date"]').value = arrival?.date || '';
    if (arrival) card.querySelector('[data-field="time"]').value = arrival.time;
    const etaStatus = card.querySelector('[data-eta-status]');
    if (etaStatus) {
      const etaInput = card.querySelector('[data-field="time"]');
      const calculated = Boolean(arrival);
      etaInput.classList.toggle('is-calculated', calculated);
      etaStatus.hidden = !calculated;
    }
  });
  showScheduleNotes(root);
  syncLandingMasses(root);
}

// Old drafts contain clock times only. Restore dates using the same sequential
// schedule used for new inputs so they remain usable after the date fields were added.
function assignLegacyDates(root, saved) {
  const cards = [...root.querySelectorAll('.dispatch-card')];
  cards.slice(1).forEach((card, offset) => {
    if (saved[offset + 1]?.date) return;
    const parent = cards[offset === 0 ? 0 : 1];
    const parentDate = parent.querySelector('[data-field="date"]').value;
    const parentTime = parent.querySelector('[data-field="time"]').value;
    const time = card.querySelector('[data-field="time"]').value;
    const candidate = resolveDispatchForecastTime(time, parentDate);
    const preceding = resolveDispatchForecastTime(parentTime, parentDate);
    if (candidate && preceding && candidate < preceding) candidate.setUTCDate(candidate.getUTCDate() + 1);
    card.querySelector('[data-field="date"]').value = candidate?.toISOString().slice(0, 10) || '';
  });
}

function setManualEtaStyle(input, manual) {
  input.dataset.manualEta = manual ? 'true' : 'false';
  const highlighted = manual && input.value !== '';
  input.classList.toggle('is-manual-eta', highlighted);
  input.style.color = highlighted ? '#d29922' : '#fff';
  input.style.borderColor = highlighted ? '#d29922' : '#30363d';
  input.style.background = highlighted ? '#221a05' : '#0d1117';
}

function dispatchInputsKey() {
  return `dispatch_inputs_v1_${dispatchRegistration}`;
}

function saveDispatchInputs() {
  const status = document.getElementById('dispatch-storage-status');
  try {
    const cards = [...document.querySelectorAll('.dispatch-card')].map((card) =>
      ({ ...Object.fromEntries([...card.querySelectorAll('[data-field]')].map((control) => [
        control.dataset.field, ['useMetar', 'useTaf', 'useManual'].includes(control.dataset.field) ? getWeatherMode(card) === control.dataset.field : control.value,
      ])), etaAutomatic: card.dataset.etaAutomatic !== 'false', etaTriptime: card.dataset.etaTriptime || '01:00',
      manualEtaFields: [...card.querySelectorAll('[data-manual-eta="true"]')].map((control) => control.dataset.field) }));
    localStorage.setItem(dispatchInputsKey(), JSON.stringify(cards));
    status.hidden = true;
    status.textContent = '';
    return true;
  } catch (error) {
    console.warn('Could not save Dispatch inputs:', error);
    status.textContent = 'Dispatch inputs could not be saved on this device. Keep this page open while you resolve the storage issue.';
    status.hidden = false;
    return false;
  }
}

function restoreDispatchInputs(root) {
  try {
    const saved = JSON.parse(localStorage.getItem(dispatchInputsKey()) || 'null');
    if (!Array.isArray(saved) || saved.length !== names.length) return false;
    root.querySelectorAll('.dispatch-card').forEach((card, index) => {
      const values = saved[index];
      if (!values || typeof values !== 'object') return;
      card.dataset.pendingRunway = String(values.runway || '');
      card.dataset.pendingIntersection = String(values.intersection || '');
      card.dataset.etaAutomatic = values.etaAutomatic === false ? 'false' : 'true';
      card.dataset.etaTriptime = /^([01]\d|2[0-3]):[0-5]\d$/.test(values.etaTriptime || '') ? values.etaTriptime : '01:00';
      card.querySelectorAll('[data-field]').forEach((control) => {
        const value = values[control.dataset.field];
        if (control.type === 'radio') {
          if (value === true) control.checked = true;
        } else if (typeof value === 'string' && (!(control instanceof HTMLSelectElement) ||
            [...control.options].some((option) => option.value === value))) {
          control.value = value;
        }
      });
      if (values.useManual || (values.useMetar === false && !values.useTaf)) card.querySelector('[data-field="useManual"]').checked = true;
      else if (values.useMetar === true) card.querySelector('[data-field="useMetar"]').checked = true;
      else if (values.useTaf === true) card.querySelector('[data-field="useTaf"]').checked = true;
      // Old drafts predate TAF and stored METAR as the default on every card.
      // Keep weather choices for entered airports, but use the new default on empty arrivals.
      if (index > 0 && !values.icao && values.useTaf === undefined && values.useMetar === true) {
        card.querySelector('[data-field="useTaf"]').checked = true;
      }
      if (index > 0) {
        const time = card.querySelector('[data-field="time"]');
        setManualEtaStyle(time, Array.isArray(values.manualEtaFields)
          ? values.manualEtaFields.includes('time') : values.etaAutomatic === false);
        if (card.dataset.etaAutomatic === 'false') {
          time.classList.remove('is-calculated');
          card.querySelector('[data-eta-status]').hidden = true;
        }
      }
      setWeatherMode(card);
    });
    if (saved.some((values) => !values?.date || values.dateReviewRequired)) assignLegacyDates(root, saved);
    root.querySelectorAll('.dispatch-card').forEach(syncRunwayControls);
    if (!root.querySelector('.dispatch-card[data-index="0"] [data-field="mass"]').value) {
      root.querySelector('.dispatch-card[data-index="0"] [data-field="mass"]').value = String(
        AIRCRAFT_MODELS[AIRCRAFT_TYPE_BY_REGISTRATION[dispatchRegistration]].massRanges.takeoff.default);
    }
    showScheduleNotes(root);
    syncLandingMasses(root);
    return true;
  } catch (error) {
    console.warn('Could not restore Dispatch inputs:', error);
    const status = document.getElementById('dispatch-storage-status');
    status.textContent = 'Saved Dispatch inputs could not be read on this device.';
    status.hidden = false;
    return false;
  }
}

function getLocations() {
  const model = AIRCRAFT_MODELS[AIRCRAFT_TYPE_BY_REGISTRATION[dispatchRegistration]];
  return [...document.querySelectorAll('.dispatch-card')].map((card, index) => {
    const read = (field) => card.querySelector(`[data-field="${field}"]`)?.value || '';
    return {
      icao: read('icao'), kind: index === 0 ? 'departure' : 'landing',
      runway: read('runway'), intersection: index === 0 ? read('intersection') : '',
      time: read('time'), date: read('date'),
      forecastTarget: resolveDispatchForecastTime(read('time'), read('date'))?.toISOString(),
      scheduleError: !resolveDispatchForecastTime(read('time'), read('date')) ? 'Enter a valid UTC date and time.' : '',
      maxDesignLandingWeight: model.maxDesignLandingWeightLb,
      useMetar: getWeatherMode(card) === 'useMetar',
      useTaf: getWeatherMode(card) === 'useTaf',
      invalidMass: !card.querySelector('[data-field="mass"]').validity.valid || !read('mass'),
      invalidRcc: !read('rwcc'),
      weather: Object.fromEntries(['windDir', 'windSpeed', 'oat', 'qnh'].map((key) => [key, read(key)])),
      setup: Object.fromEntries(['mass', 'rwcc', 'flaps', 'antiIce', 'reversers', 'deice', 'technique'].map((key) => [key, read(key)])),
    };
  });
}

function clearResults() {
  window.clearTimeout(metarExpiryTimer);
  metarExpiryTimer = null;
  state.invalidate();
  document.getElementById('dispatch-verify').disabled = !dispatchLocked;
  document.querySelectorAll('.dispatch-result').forEach((item, index) => {
    item.textContent = `${names[index]}: Not calculated`;
    item.className = 'dispatch-result';
    const summary = document.querySelectorAll('.dispatch-result-summary')[index];
    summary.removeAttribute('data-missing-input');
    summary.classList.remove('is-passing', 'is-failing');
    summary.querySelector('.dispatch-summary-status').textContent = 'Not calculated';
  });
  document.getElementById('dispatch-status').textContent = 'Inputs changed. Update Dispatch calculations.';
  document.querySelectorAll('[data-runway-selection-status]').forEach((item) => { item.textContent = ''; });
  document.querySelectorAll('[data-mass-error], [data-rcc-error]').forEach((item) => {
    item.hidden = true;
  });
}

function initPresets(root, model) {
  const search = document.getElementById('dispatch-preset-search');
  const searchResults = document.getElementById('dispatch-preset-search-results');
  const error = document.getElementById('dispatch-preset-error');
  const dialog = document.getElementById('dispatch-preset-editor');
  const form = document.getElementById('dispatch-preset-form');
  const editorError = document.getElementById('dispatch-preset-editor-error');
  const airports = document.getElementById('dispatch-preset-airports');
  let editingName = null;
  let editingTriptimes = {};
  let centralPresets = [];
  let centralError = '';
  let centralLoaded = false;
  let allPresets = [];
  let matches = [];
  let highlighted = -1;

  airports.innerHTML = names.map((name, index) => `<section class="dispatch-preset-location"><label>${name} ICAO <span class="icao-autocomplete">
    <input id="dispatch-preset-${index}-icao" name="${presetFields[index]}" type="text" maxlength="4" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dispatch-preset-${index}-suggestions">
    <span id="dispatch-preset-${index}-suggestions" class="icao-suggestions" role="listbox" hidden></span></span></label>
    ${index === 0 ? '<label>ETD (UTC) <input name="etd" type="time"></label>' : `<fieldset class="dispatch-preset-time-choice">
      <legend>${name} time</legend>
      <div class="dispatch-preset-time-modes">
        <label><input type="radio" name="timeMode${index}" value="eta"> ETA</label>
        <label><input type="radio" name="timeMode${index}" value="trip"> Trip time</label>
      </div>
      <label data-time-mode="eta">${name} ETA (UTC) <input name="${presetTimes[index]}" type="time"></label>
      <label data-time-mode="trip">${name} trip time (HH:MM) <input name="${presetTriptimes[index - 1]}" type="time"></label>
    </fieldset>`}</section>`).join('');

  function showError(element, message) {
    element.textContent = message;
    element.hidden = !message;
  }
  function currentAirports() {
    return Object.fromEntries(getLocations().flatMap((location, index) => [[presetFields[index], location.icao], [presetTimes[index], location.time]]));
  }
  function load(preset) {
    try { validateDispatchPreset(preset, (icao) => getAirportRows(icao).length > 0); }
    catch (failure) { showError(error, failure.message || 'Preset airport data is unavailable.'); return false; }
    const selectedDate = root.querySelector('[data-field="date"]').value;
    const defaults = initialTimes();
    const { times: loadedTimes, triptimes, automatic } = resolveDispatchPresetTimes(preset, defaults[0]);
    root.innerHTML = names.map((name, index) => renderCard(name, index, model, loadedTimes[index], selectedDate)).join('');
    root.querySelectorAll('.dispatch-card').forEach(setWeatherMode);
    presetFields.forEach((field, index) => { root.querySelector(`#dispatch-${index}-icao`).value = preset[field]; });
    root.querySelectorAll('.dispatch-card').forEach(syncRunwayControls);
    root.querySelectorAll('.dispatch-card').forEach((card, index) => {
      if (index) {
        card.dataset.etaAutomatic = String(automatic[index]);
        card.dataset.etaTriptime = triptimes[index - 1];
      }
    });
    syncAutomaticSchedule(root);
    saveDispatchInputs();
    clearResults();
    scheduleAutomaticUpdate();
    return true;
  }
  function closeSearch() {
    searchResults.hidden = true;
    search.setAttribute('aria-expanded', 'false');
    search.removeAttribute('aria-activedescendant');
    highlighted = -1;
  }
  function chooseMatch(entry) {
    if (load(entry.preset)) {
      search.value = entry.preset.name;
      closeSearch();
      updateActions();
    }
  }
  function clearPreset() {
    const now = new Date();
    const times = initialTimes(now);
    const today = now.toISOString().slice(0, 10);
    updateSequence += 1;
    document.getElementById('dispatch-update').disabled = false;
    root.innerHTML = names.map((name, index) => renderCard(name, index, model, times[index], today)).join('');
    root.querySelectorAll('.dispatch-card').forEach(setWeatherMode);
    verifiedLanding = [];
    verifiedLandingSelection = 0;
    saveVerifiedLanding();
    renderVerifiedLanding();
    search.value = '';
    showError(error, '');
    closeSearch();
    syncAutomaticSchedule(root);
    saveDispatchInputs();
    clearResults();
    scheduleAutomaticUpdate();
  }
  function selectedLocal() {
    const name = search.value.trim().toUpperCase();
    return allPresets.find((entry) => !entry.central && entry.preset.name === name)?.preset;
  }
  function updateActions() {
    const enabled = centralLoaded && !!selectedLocal();
    document.getElementById('dispatch-preset-delete').disabled = !enabled;
  }
  function renderMatches() {
    updateActions();
    const query = search.value.trim().toUpperCase();
    matches = allPresets.filter(({ preset }) => preset.name.includes(query));
    searchResults.replaceChildren();
    highlighted = -1;
    search.removeAttribute('aria-activedescendant');
    for (const [index, entry] of matches.entries()) {
      const row = document.createElement('div');
      row.id = `dispatch-preset-match-${index}`;
      row.className = 'dispatch-preset-search-row';
      row.setAttribute('role', 'row');
      row.setAttribute('aria-selected', 'false');
      const option = document.createElement('button');
      option.type = 'button';
      option.id = `dispatch-preset-option-${index}`;
      option.className = 'dispatch-preset-search-option';
      option.setAttribute('role', 'option');
      option.textContent = `${entry.preset.name}${entry.central ? ' · CENTRAL' : ' · LOCAL'}`;
      option.addEventListener('mousedown', (event) => event.preventDefault());
      option.addEventListener('click', () => chooseMatch(entry));
      row.append(option);
      if (!entry.central) {
        const cell = document.createElement('div');
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.disabled = !centralLoaded;
        edit.className = 'dispatch-preset-search-edit';
        edit.textContent = '✎';
        edit.setAttribute('aria-label', `Edit ${entry.preset.name}`);
        edit.addEventListener('mousedown', (event) => event.preventDefault());
        edit.addEventListener('click', () => {
          search.value = entry.preset.name;
          closeSearch();
          updateActions();
          openEditor(entry.preset, entry.preset.name);
        });
        cell.append(edit);
        row.append(cell);
      }
      searchResults.append(row);
    }
    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'dispatch-preset-search-empty';
      empty.textContent = 'No matching presets';
      searchResults.append(empty);
    }
    searchResults.hidden = false;
    search.setAttribute('aria-expanded', 'true');
  }
  search.addEventListener('focus', renderMatches);
  search.addEventListener('input', renderMatches);
  search.addEventListener('blur', (event) => { if (!searchResults.contains(event.relatedTarget)) closeSearch(); });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { closeSearch(); return; }
    if (event.key === 'Enter' && !searchResults.hidden && matches.length) {
      event.preventDefault();
      chooseMatch(matches[highlighted < 0 ? 0 : highlighted]);
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (searchResults.hidden) renderMatches();
    if (!matches.length) return;
    highlighted = event.key === 'ArrowDown' ? (highlighted + 1) % matches.length
      : (highlighted <= 0 ? matches.length - 1 : highlighted - 1);
    searchResults.querySelectorAll('.dispatch-preset-search-option').forEach((option, index) => option.setAttribute('aria-selected', String(index === highlighted)));
    search.setAttribute('aria-activedescendant', `dispatch-preset-option-${highlighted}`);
    searchResults.children[highlighted].scrollIntoView({ block: 'nearest' });
  });
  function render() {
    let presets;
    try { presets = readDispatchPresets(localStorage); } catch {
      showError(error, 'Saved presets could not be read from this device.');
      return;
    }
    showError(error, centralError);
    allPresets = [
      ...centralPresets.map((preset) => ({ preset, central: true })),
      ...presets.map((preset) => ({ preset, central: false })),
    ];
    updateActions();
    document.getElementById('dispatch-preset-new').disabled = !centralLoaded;
    if (!searchResults.hidden) renderMatches();
  }
  function assertUniqueCentralName(name) {
    if (centralPresets.some((preset) => preset.name === String(name || '').trim().toUpperCase())) {
      throw new Error('A central preset with that name already exists.');
    }
  }
  function openEditor(values, originalName) {
    editingName = originalName;
    editingTriptimes = Object.fromEntries(presetTriptimes
      .filter((field) => values[field]).map((field) => [field, values[field]]));
    form.elements.name.value = values.name || '';
    for (const field of presetFields) form.elements[field].value = values[field] || '';
    for (const field of presetTimes) form.elements[field].value = values[field] || '';
    const defaults = resolveDispatchPresetTimes(values, values.etd || initialTimes()[0]).triptimes;
    presetTriptimes.forEach((field, index) => {
      form.elements[field].value = values[field] || defaults[index] || '01:00';
      form.elements[`timeMode${index + 1}`].value = !values[presetTimes[index + 1]] && values[field] ? 'trip' : 'eta';
    });
    syncPresetTimeModes();
    showError(editorError, '');
    dialog.showModal();
  }
  function syncPresetTimeModes() {
    airports.querySelectorAll('.dispatch-preset-time-choice').forEach((section, index) => {
      const mode = form.elements[`timeMode${index + 1}`].value;
      section.querySelectorAll('[data-time-mode]').forEach((label) => {
        const active = label.dataset.timeMode === mode;
        label.hidden = !active;
        const input = label.querySelector('input');
        input.disabled = !active;
        input.required = active && mode === 'trip';
      });
    });
  }
  form.addEventListener('input', (event) => {
    const input = event.target;
    if (input.type === 'text') input.value = input.value.toUpperCase();
    if (presetFields.includes(input.name)) showAirportIcaoSuggestions(input.value, input.id);
  });
  form.addEventListener('change', (event) => {
    if (event.target.name.startsWith('timeMode')) syncPresetTimeModes();
  });
  form.addEventListener('keydown', (event) => {
    if (presetFields.includes(event.target.name)) handleAirportIcaoKeydown(event, event.target.id);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = { ...editingTriptimes, name: form.elements.name.value };
    for (const field of presetFields) values[field] = form.elements[field].value;
    for (const field of presetTimes) values[field] = form.elements[field].value;
    presetTriptimes.forEach((field, index) => {
      if (form.elements[`timeMode${index + 1}`].value === 'trip') {
        values[presetTimes[index + 1]] = '';
        values[field] = form.elements[field].value;
      }
    });
    try {
      assertUniqueCentralName(values.name);
      saveDispatchPreset(localStorage, values, (icao) => getAirportRows(icao).length > 0, editingName);
      search.value = values.name.trim().toUpperCase();
      dialog.close();
      render();
    } catch (failure) { showError(editorError, failure.message || 'Preset could not be saved.'); }
  });
  document.getElementById('dispatch-preset-cancel').addEventListener('click', () => dialog.close());
  document.getElementById('dispatch-preset-new').addEventListener('click', () => openEditor(currentAirports(), null));
  document.getElementById('dispatch-preset-clear').addEventListener('click', clearPreset);
  document.getElementById('dispatch-preset-delete').addEventListener('click', () => {
    const preset = selectedLocal();
    if (!preset || !window.confirm(`Delete preset ${preset.name}?`)) return;
    try { deleteDispatchPreset(localStorage, preset.name); search.value = ''; render(); }
    catch { showError(error, 'Could not delete the preset from this device.'); }
  });
  render();
  fetch('data/dispatch-presets.json').then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).then((data) => {
    if (!Array.isArray(data.presets)) throw new Error('Invalid preset list');
    centralPresets = data.presets.map(normalizeDispatchPreset);
  }).catch((failure) => {
    console.warn('Could not load central Dispatch presets:', failure);
    centralError = 'Central Dispatch presets could not be loaded. Local presets remain available.';
  }).finally(() => { centralLoaded = true; render(); });
  return clearPreset;
}

function assessDispatchAlternate(raw, arrivalTime) {
  const parsed = new Date(arrivalTime);
  const eta = Number.isFinite(parsed.getTime()) ? parsed : null;
  const start = eta && new Date(eta.getTime() - 60 * 60 * 1000);
  const end = eta && new Date(eta.getTime() + 60 * 60 * 1000);
  const reasons = [];
  const unavailable = 'TAF does not cover the full ETA ±1h window';
  if (!raw || !start || !end) return { possible: false, reasons: [unavailable] };
  const validity = raw.match(/\b(\d{2})(\d{2})\/(\d{2})(\d{2})\b/);
  let validStart = null;
  let validEnd = null;
  if (validity) {
    const [, sd, sh, ed, eh] = validity.map(Number);
    for (let offset = -1; offset <= 1; offset += 1) {
      const candidateStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, sd, sh));
      let candidateEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, ed, eh));
      if (candidateEnd <= candidateStart) candidateEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset + 1, ed, eh));
      if (candidateStart <= start && candidateEnd >= end) { validStart = candidateStart; validEnd = candidateEnd; break; }
    }
  }
  if (!validStart) reasons.push(unavailable);
  let assessmentText = '';
  if (validStart && validEnd) {
    const markers = [...raw.matchAll(/(?:^|\s)(FM\d{6}|BECMG\s+\d{4}\/\d{4}|TEMPO\s+\d{4}\/\d{4}|PROB\d{2}(?:\s+TEMPO)?\s+\d{4}\/\d{4})/g)]
      .map((match) => ({ start: match.index + match[0].length - match[1].length, marker: match[1] }));
    const groups = [{ start: 0, end: markers[0]?.start ?? raw.length, interval: { start: validStart, end: validEnd }, kind: 'BASE' }];
    markers.forEach((block, index) => {
      const fm = block.marker.match(/^FM(\d{2})(\d{2})(\d{2})$/);
      const range = block.marker.match(/(\d{2})(\d{2})\/(\d{2})(\d{2})/);
      let interval = null;
      if (fm) {
        const [day, hour, minute] = fm.slice(1).map(Number);
        const candidates = [-1, 0, 1].map((offset) => new Date(Date.UTC(validStart.getUTCFullYear(), validStart.getUTCMonth() + offset, day, hour, minute)));
        const from = candidates.find((candidate) => candidate >= validStart && candidate < validEnd);
        const nextFm = markers.slice(index + 1).map((next) => next.marker.match(/^FM(\d{2})(\d{2})(\d{2})$/)).find(Boolean);
        let to = validEnd;
        if (nextFm) {
          const [nextDay, nextHour, nextMinute] = nextFm.slice(1).map(Number);
          to = [-1, 0, 1].map((offset) => new Date(Date.UTC(validStart.getUTCFullYear(), validStart.getUTCMonth() + offset, nextDay, nextHour, nextMinute)))
            .find((candidate) => candidate > (from || validStart) && candidate <= validEnd) || validEnd;
        }
        if (from) interval = { start: from, end: to };
      } else if (range) {
        const [, fromDay, fromHour, toDay, toHour] = range.map(Number);
        for (let offset = -1; offset <= 1; offset += 1) {
          const from = new Date(Date.UTC(validStart.getUTCFullYear(), validStart.getUTCMonth() + offset, fromDay, fromHour));
          let to = new Date(Date.UTC(validStart.getUTCFullYear(), validStart.getUTCMonth() + offset, toDay, toHour));
          if (to <= from) to = new Date(Date.UTC(validStart.getUTCFullYear(), validStart.getUTCMonth() + offset + 1, toDay, toHour));
          if (from >= validStart && to <= validEnd) { interval = { start: from, end: to }; break; }
        }
      }
      if (interval) groups.push({ start: block.start + block.marker.length, end: markers[index + 1]?.start ?? raw.length, interval, kind: fm ? 'FM' : /^BECMG/.test(block.marker) ? 'BECMG' : 'TEMPORARY' });
    });
    groups.forEach((group, index) => {
      if (group.kind === 'BASE' || group.kind === 'FM') {
        const next = groups.slice(index + 1).filter((item) => item.kind === 'FM' || item.kind === 'BECMG').sort((a, b) => a.interval.start - b.interval.start)[0];
        if (next) group.interval.end = next.kind === 'BECMG' ? next.interval.end : next.interval.start;
      } else if (group.kind === 'BECMG') {
        const next = groups.slice(index + 1).filter((item) => item.kind === 'FM' || item.kind === 'BECMG').sort((a, b) => a.interval.start - b.interval.start)[0];
        group.interval.end = next ? new Date(Math.min(next.interval.start.getTime(), validEnd.getTime())) : validEnd;
      }
    });
    assessmentText = groups.filter((group) => group.start < raw.length && group.interval.start < end && start < group.interval.end)
      .map((group) => raw.slice(group.start, group.end)).join(' ');
  }
  const rvr = [...assessmentText.matchAll(/R\d{2}[LCR]?\/([PM]?)(\d{3,4})/g)];
  if (rvr.some((match) => Number(match[2]) <= 550 || match[1] === 'M')) reasons.push('RVR ≤ 550 m');
  if ([...assessmentText.matchAll(/(?:^|\s)(\d{4})(?=\s|$)/g)].some((match) => Number(match[1]) < 1400)) reasons.push('visibility below 1,400 m');
  if ([...assessmentText.matchAll(/\b(?:BKN|OVC|VV)(\d{3})/g)].some((match) => Number(match[1]) <= 3)) reasons.push('BKN/OVC/VV ceiling ≤ 300 ft');
  if (/\bTS\b/.test(assessmentText)) reasons.push('thunderstorm (TS)');
  return { possible: reasons.length === 0, reasons: [...new Set(reasons)] };
}

function showCase(container, label, selected, candidates = [], winds = []) {
  const caseElement = document.createElement('div');
  caseElement.className = 'dispatch-case';
  container.append(caseElement);
  const title = document.createElement('strong');
  title.textContent = `${label}: ${selected ? `RWY ${selected.runway}${selected.intersection ? ` / ${selected.intersection}` : ''}` : 'No passing runway'}`;
  caseElement.append(title);
  const content = document.createElement('div');
  caseElement.append(content);
  function appendChecks(checks) {
    const list = document.createElement('div');
    list.className = 'dispatch-kpi-grid';
    let displayChecks = [...checks];
    const takeoffDistanceLabels = new Set(['TOR / TORA', 'TOD / TODA', 'ASD / ASDA']);
    const takeoffDistanceChecks = checks.filter((check) => takeoffDistanceLabels.has(check.label));
    if (takeoffDistanceChecks.length === takeoffDistanceLabels.size) {
      const firstDistanceIndex = checks.findIndex((check) => takeoffDistanceLabels.has(check.label));
      const insertionIndex = checks.slice(0, firstDistanceIndex).filter((check) => !takeoffDistanceLabels.has(check.label)).length;
      const distanceStatus = takeoffDistanceChecks.some((check) => check.status === 'red') ? 'red'
        : takeoffDistanceChecks.some((check) => check.status === 'unavailable') ? 'unavailable' : 'green';
      const distanceDetail = takeoffDistanceChecks
        .map((check) => `${check.label.slice(0, 3)} ${check.detail.replace(/ m$/, '')}`).join(' · ');
      displayChecks = checks.filter((check) => !takeoffDistanceLabels.has(check.label));
      displayChecks.splice(insertionIndex, 0, { label: 'Takeoff distance', status: distanceStatus, detail: distanceDetail });
    }
    for (const check of displayChecks) {
      const row = document.createElement('div');
      row.className = 'runway-exceedance-card';
      if (check.label === 'EM Return') row.classList.add('dispatch-em-return-card');
      const labelElement = document.createElement('span');
      labelElement.textContent = check.label;
      const valueElement = document.createElement('strong');
      valueElement.textContent = check.detail || (check.status === 'unavailable' ? 'Missing' : check.status === 'red' ? 'Fail' : check.status);
      row.append(labelElement, valueElement);
      row.dataset.status = check.status;
      if (check.status === 'unavailable') {
        valueElement.classList.add('dispatch-kpi-missing');
        valueElement.textContent = `${check.detail || 'required input unavailable'}`;
      } else if (check.status === 'red' && !check.detail) {
        valueElement.textContent = 'Fail — exceeds limit';
      }
      list.append(row);
    }
    content.append(list);
  }
  if (selected) {
    const windSources = [...new Set(selected.checks.map((check) => check.label.match(/^(.*?) (?:Take-off|Landing|Runway|Crosswind|Headwind|Wind)/)?.[1]).filter(Boolean))];
    const windCodes = windSources.map((source) => winds.find((wind) => wind.source === source)?.raw).filter(Boolean);
    if (windCodes.length) {
      const wind = document.createElement('p');
      wind.className = 'dispatch-wind-used';
      wind.textContent = `Wind used: ${[...new Set(windCodes)].join(', ')}`;
      content.append(wind);
    }
    appendChecks(selected.checks);
  } else {
    for (const candidate of candidates) {
      const failed = candidate.checks.filter((entry) => entry.status !== 'green' && entry.status !== 'amber' && !entry.informational);
      const heading = document.createElement('p');
      heading.className = 'dispatch-failed-runway';
      heading.textContent = `RWY ${candidate.runway || '-'}${candidate.intersection ? ` / ${candidate.intersection}` : ''}`;
      content.append(heading);
      appendChecks(failed.length ? failed : [{ label: 'Runway selection', status: 'unavailable', detail: 'Required ranking data unavailable' }]);
    }
  }
}

function scheduleAutomaticUpdate() {
  window.clearTimeout(autoUpdateTimer);
  autoUpdateTimer = null;
  if (dispatchLocked) return;
  if (!getLocations().some((location) => /^[A-Z0-9]{4}$/.test(location.icao.trim()))) return;
  document.getElementById('dispatch-status').textContent = 'Inputs changed. Updating Dispatch calculations…';
  autoUpdateTimer = window.setTimeout(() => {
    autoUpdateTimer = null;
    update(true);
  }, 500);
}

async function fetchDispatchTaf(icao, automatic, forceRefreshIcao, sequence) {
  let cached = automaticTafCache.get(icao);
  if (automatic && icao !== forceRefreshIcao && cached && Date.now() - cached.fetchedAt < 60000) return cached.text;
  try {
    const response = await fetch(`https://api.met.no/weatherapi/tafmetar/1.0/taf.txt?icao=${encodeURIComponent(icao)}&extended=true`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    cached = { text: latestTafReport(await response.text(), icao), fetchedAt: Date.now(), sequence };
    if (!automaticTafCache.has(icao) || automaticTafCache.get(icao).sequence <= sequence) automaticTafCache.set(icao, cached);
    return cached.text;
  } catch {
    const latest = automaticTafCache.get(icao);
    if (!latest || latest.sequence <= sequence) automaticTafCache.delete(icao);
    throw new Error('TAF unavailable. Select Manual and enter weather manually.');
  }
}

async function update(automatic = false, forceRefreshIcao = '') {
  if (dispatchLocked) return;
  window.clearTimeout(autoUpdateTimer);
  autoUpdateTimer = null;
  const sequence = ++updateSequence;
  document.querySelectorAll('.dispatch-card').forEach(syncRunwayControls);
  const isC56x = AIRCRAFT_TYPE_BY_REGISTRATION[dispatchRegistration] === 'C56X';
  let workbook;
  const status = document.getElementById('dispatch-status');
  const button = document.getElementById('dispatch-update');
  clearResults();
  button.disabled = true;
  status.textContent = 'Updating Dispatch calculations…';
  try {
    if (!isC56x) workbook = createIndependentWorkbook(dispatchWorkbookTemplate, HyperFormula);
    const result = await updateDispatchCalculations(state, getLocations(), {
      getRunways(icao, kind) {
        const rows = getAirportRows(icao);
        return kind === 'departure' ? rows : [...new Set(rows.map((row) => row.RWY))]
          .map((runway) => getLandingAirportRecord(icao, runway)).filter(Boolean);
      },
      async fetchWeather(icao, previousWeather, location) {
        let report;
        try {
          const cached = automaticMetarCache.get(icao);
          if (automatic && icao !== forceRefreshIcao && cached && Date.now() - cached.fetchedAt < 60000 && Date.now() - cached.report.observedAt < 60 * 60000) {
            report = cached.report;
          } else {
            report = await fetchMetarForIcao(icao);
            const latest = automaticMetarCache.get(icao);
            if (!latest || report.observedAt > latest.report.observedAt ||
                (report.observedAt === latest.report.observedAt && sequence >= latest.sequence)) {
              automaticMetarCache.set(icao, { report, fetchedAt: Date.now(), sequence });
            }
          }
        } catch {
          const cached = automaticMetarCache.get(icao);
          if (!cached || cached.sequence <= sequence) automaticMetarCache.delete(icao);
          throw new Error('METAR unavailable. Select Manual and enter weather manually.');
        }
        const parsed = MetarWeather.parse(report.text);
        if (report.ageMinutes >= 60 || parsed.windUnit === 'MPS' || parsed.wind?.directionDegrees > 360) {
          throw new Error('METAR weather unavailable. Select Manual and enter weather manually.');
        }
        if (location.useTaf) {
          const target = new Date(location.forecastTarget);
          if (!Number.isFinite(target.getTime())) throw new Error('Enter a valid UTC date and time for this location.');
          const tafText = await fetchDispatchTaf(icao, automatic, forceRefreshIcao, sequence);
          let forecast;
          try { forecast = parseTafAtTime(tafText, icao, target); } catch (error) {
            error.weather = { taf: tafText, metar: report.text, observedAt: report.observedAt, forecastTarget: target.toISOString(),
              ...(Number.isFinite(parsed.values.oat) ? { oat: String(parsed.values.oat) } : {}),
              ...(Number.isFinite(parsed.values.qnh) ? { qnh: String(parsed.values.qnh) } : {}) };
            throw error;
          }
          if (!Number.isFinite(parsed.values.oat) || !Number.isFinite(parsed.values.qnh) || parsed.values.qnh <= 0) {
            throw new Error('METAR temperature or QNH unavailable. Enter weather manually.');
          }
          const gusts = forecast.winds.filter((wind) => /G\d{2,3}KT/i.test(wind.raw));
          const wind = gusts.length ? gusts.reduce((highest, current) => current.gust > highest.gust ? current : highest) : forecast.winds[0];
          return { windDir: String(wind.direction ?? 0), windSpeed: String(wind.gust), windGust: String(wind.gust),
            oat: String(parsed.values.oat), qnh: String(parsed.values.qnh), metar: report.text, observedAt: report.observedAt,
            taf: forecast.raw, tafValidUntil: forecast.validUntil, forecastTarget: target.toISOString(), winds: forecast.winds };
        }
        const fieldsPresent = ['windDir', 'windSpeed', 'oat', 'qnh'].every((key) =>
          Number.isFinite(parsed.values[key]));
        if (!fieldsPresent || parsed.values.windDir < 0 || parsed.values.windDir > 360 ||
            parsed.values.windSpeed < 0 || parsed.values.qnh <= 0) {
          throw new Error('METAR weather incomplete. Select Manual and enter weather manually.');
        }
        const weather = { ...previousWeather,
          ...Object.fromEntries(Object.entries(parsed.values).map(([key, value]) => [key, String(value)])) };
        if (Number.isFinite(parsed.wind?.gustKnots)) weather.windSpeed = String(parsed.wind.gustKnots);
        return { ...weather, windGust: String(parsed.wind?.gustKnots ?? parsed.wind?.speedKnots ?? weather.windSpeed),
          metar: report.text, observedAt: report.observedAt };
      },
      evaluate(location, runway) {
        const result = isC56x ? evaluateDispatchC56x(location, runway) : evaluateDispatchWorkbook(workbook, location, runway);
        if (location.kind === 'departure') {
          try {
            const fullRunway = getRunwayRows(location.icao, runway.RWY).find((row) => !row.Intersection);
            const emergency = isC56x ? dispatchC56xEmergencyReturn(location, fullRunway) : dispatchWorkbookEmergencyReturn(workbook, fullRunway);
            result.checks.push(emergency);
          } catch {
            result.checks.push({ label: 'EM Return', informational: true, status: 'unavailable', detail: 'Not available' });
          }
        }
        return result;
      },
    });
    if (!result) return;
    result.results.forEach((location, index) => {
      const card = document.querySelectorAll('.dispatch-card')[index];
      const massError = location.error?.toLowerCase().includes('mass') ? location.error : '';
      const rccError = location.error?.toLowerCase().includes('rcc') ? location.error : '';
      const metarDisplay = card.querySelector('.metar-display-line');
      if ((result.locations[index].useMetar || result.locations[index].useTaf) && location.weather) {
        for (const field of ['windDir', 'windSpeed', 'oat', 'qnh']) {
          if (location.weather[field] !== undefined) card.querySelector(`[data-field="${field}"]`).value = location.weather[field];
        }
        if (location.weather.metar) {
          const age = (Date.now() - location.weather.observedAt) / 60000;
          metarDisplay.textContent = location.weather.metar;
          metarDisplay.dataset.metarObservedAt = String(location.weather.observedAt);
          metarDisplay.style.color = age >= 60 ? '#f85149' : age >= 35 ? '#d29922' : '#3fb950';
        }
        if (location.weather.taf) {
          card.querySelector('.dispatch-taf-display').textContent = location.weather.taf;
          card.querySelector('.dispatch-taf-display').style.color = '#3fb950';
          card.querySelector('.dispatch-taf-source').textContent = `${location.error ? 'Selected time' : 'Forecast for'} ${location.weather.forecastTarget.replace('T', ' ').slice(0, 16)} UTC. TAF wind; temperature and QNH from METAR.`;
        }
      } else if ((result.locations[index].useMetar || result.locations[index].useTaf) && location.error?.includes('METAR')) {
        metarDisplay.textContent = location.error;
        metarDisplay.style.color = '#f85149';
        delete metarDisplay.dataset.metarObservedAt;
      }
      if (result.locations[index].useTaf && location.error && !massError && !rccError) {
        const errorDisplay = card.querySelector('.dispatch-taf-error');
        errorDisplay.textContent = location.error;
        errorDisplay.hidden = false;
        if (!location.weather?.taf) {
          card.querySelector('.dispatch-taf-display').textContent = '-';
          card.querySelector('.dispatch-taf-display').style.color = '#8b949e';
        }
      } else {
        card.querySelector('.dispatch-taf-error').hidden = true;
      }
      const selectionStatus = card.querySelector('[data-runway-selection-status]');
      if (selectionStatus) {
        const selected = location.probable;
        const manual = result.locations[index].runway;
        selectionStatus.textContent = selected
          ? `${manual ? 'Selected' : 'Auto-selected'} RWY ${selected.runway}${selected.intersection ? ` / ${selected.intersection}` : ''}`
          : '';
      }
      const element = document.querySelectorAll('.dispatch-result')[index];
      const massErrorElement = card.querySelector('[data-mass-error]');
      const rccErrorElement = card.querySelector('[data-rcc-error]');
      massErrorElement.title = massError;
      massErrorElement.setAttribute('aria-label', massError || '');
      massErrorElement.hidden = !massError;
      rccErrorElement.title = rccError;
      rccErrorElement.setAttribute('aria-label', rccError || '');
      rccErrorElement.hidden = !rccError;
      element.replaceChildren();
      element.className = `dispatch-result ${location.entered ? (location.passed ? 'is-passing' : 'is-failing') : ''}`;
      const cardSummary = document.querySelectorAll('.dispatch-result-summary')[index];
      cardSummary.toggleAttribute('data-missing-input', Boolean(location.error));
      cardSummary.setAttribute('aria-expanded', 'false');
      document.getElementById(cardSummary.getAttribute('aria-controls')).hidden = true;
      cardSummary.classList.toggle('is-passing', location.entered && location.passed);
      cardSummary.classList.toggle('is-failing', location.entered && !location.passed);
      cardSummary.querySelector('.dispatch-summary-status').textContent = location.entered
        ? (location.passed ? '✓ Pass' : '✕ Fail') : 'Not entered';
      if (location.error) cardSummary.querySelector('.dispatch-summary-status').textContent = location.error;
      const summary = document.createElement('p');
      summary.textContent = location.entered ? `${location.passed ? '✓' : '✕'} ${names[index]} ${location.passed ? 'passes' : 'does not pass'}` : `${names[index]}: Not entered`;
      element.append(summary);
      if (location.error) {
        const missingGrid = document.createElement('div');
        missingGrid.className = 'dispatch-kpi-grid';
        const missingCard = document.createElement('div');
        missingCard.className = 'runway-exceedance-card dispatch-kpi-missing';
        missingCard.dataset.status = 'unavailable';
        const missingLabel = document.createElement('span');
        missingLabel.textContent = 'Missing input';
        const missingReason = document.createElement('strong');
        missingReason.textContent = location.error;
        missingCard.append(missingLabel, missingReason);
        missingGrid.append(missingCard);
        element.append(missingGrid);
      }
      if (location.entered && !location.error) {
        const source = result.locations[index].useTaf ? 'TAF' : result.locations[index].useMetar ? 'METAR' : 'Manual';
        const weatherDetails = document.createElement('p');
        weatherDetails.className = 'dispatch-metar-expanded';
        if (source === 'TAF') {
          weatherDetails.textContent = `Weather source: TAF${location.weather?.taf ? ` · ${location.weather.taf}` : ' · unavailable'}`;
        } else if (source === 'METAR') {
          weatherDetails.textContent = `Weather source: METAR${location.weather?.metar ? ` · ${location.weather.metar}` : ' · unavailable'}`;
        } else {
          const weather = location.weather || result.locations[index].weather;
          const direction = String(weather.windDir || '').trim() && Number.isFinite(Number(weather.windDir))
            ? String(Math.round(Number(weather.windDir))).padStart(3, '0') : '---';
          const speed = String(weather.windSpeed || '').trim() && Number.isFinite(Number(weather.windSpeed))
            ? String(Math.round(Number(weather.windSpeed))).padStart(2, '0') : '--';
          weatherDetails.textContent = `Weather source: Manual · Wind ${direction}${speed}KT · OAT ${weather.oat || '—'} °C · QNH ${weather.qnh || '—'} hPa`;
        }
        element.append(weatherDetails);
        if (index >= 2 && location.weather?.taf) {
          const assessment = assessDispatchAlternate(location.weather.taf, result.locations[index].forecastTarget);
          const tag = document.createElement('p');
          tag.className = `dispatch-alternate-assessment ${assessment.possible ? 'is-possible' : 'is-not-possible'}`;
          tag.textContent = assessment.possible ? 'Possible alternate' : `Possible alternate: Planning minima not met · ${assessment.reasons.join(', ')}`;
          element.append(tag);
        }
        showCase(element, index ? 'Probable wind' : 'Take-off', location.probable, location.probableCandidates, location.weather?.winds);
        if (index) showCase(element, 'No wind', location.noWind, location.noWindCandidates, location.weather?.winds);
      }
    });
    saveDispatchInputs();
    status.textContent = result.passed ? 'All required locations pass.'
      : result.results.slice(0, 3).some((location) => !location.entered)
        ? 'Enter Departure, Destination and Alternate 1.' : '';
    document.getElementById('dispatch-verify').disabled = !result.passed;
    const expiries = result.results.flatMap((item) => [item.weather?.observedAt ? item.weather.observedAt + 60 * 60 * 1000 : null, item.weather?.tafValidUntil]).filter(Number.isFinite);
    if (expiries.length) {
      const expiresAt = Math.min(...expiries);
      metarExpiryTimer = window.setTimeout(() => {
        if (state.getResult() !== result) return;
        clearResults();
        status.textContent = dispatchLocked ? 'A METAR has expired. Unlock Dispatch to update calculations or enter weather manually.'
          : 'A METAR has expired. Update Dispatch or enter weather manually.';
      }, Math.max(0, expiresAt - Date.now()));
    }
  } catch (error) {
    if (sequence === updateSequence) {
      state.invalidate();
      status.textContent = `Dispatch calculation unavailable: ${error.message}`;
    }
  } finally {
    workbook?.destroy();
    if (sequence === updateSequence) button.disabled = dispatchLocked;
  }
}

function setTransferredAirport(prefix, icao, runway, intersection = '') {
  Object.assign(AppState.airportSelection[prefix], { icao, runway, intersection });
  syncAirportControls();
  persistAirportSelection(prefix);
  const airport = prefix === 'ldg' ? getLandingAirportRecord(icao, runway) : getSelectedAirportRecord(prefix);
  updateCustomAirportData(airport, prefix);
  refreshRunwaySuggestionSelection(prefix);
}

function applyVerifiedLocation(prefix, location) {
  setTransferredMetar(prefix, location.weather, location.icao);
  setTransferredAirport(prefix, location.icao, location.runway, location.intersection);
  const fields = {
    'wind-dir': location.weather.windDir, 'wind-spd': location.weather.windSpeed,
    oat: location.weather.oat, qnh: location.weather.qnh, mass: location.setup.mass,
    rwcc: location.setup.rwcc, flaps: location.setup.flaps, 'anti-ice': location.setup.antiIce,
    reversers: location.setup.reversers, deice: location.setup.deice, technique: location.setup.technique,
  };
  for (const [field, value] of Object.entries(fields)) {
    const control = document.getElementById(`${prefix}-${field}`);
    if (!control || value === undefined || value === '') continue;
    control.value = value;
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (location.weather.metar && ['wind-dir', 'wind-spd', 'oat', 'qnh'].includes(field)) {
      control.style.color = '#fff';
      control.style.borderColor = '#30363d';
      control.style.background = '#0d1117';
    }
  }
  persistFormState();
}

function saveVerifiedLanding() {
  try {
    localStorage.setItem(`dispatch_verified_landing_${dispatchRegistration}`, JSON.stringify({
      locations: verifiedLanding, selection: verifiedLandingSelection,
    }));
  } catch (error) {
    console.warn('Could not retain verified landing locations across reloads:', error);
  }
}

function renderVerifiedLanding() {
  const options = document.getElementById('landing-dispatch-options');
  options.replaceChildren();
  verifiedLanding.forEach((location, index) => {
    if (!location) return;
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'landing-dispatch-location';
    radio.value = String(index);
    radio.checked = index === verifiedLandingSelection;
    radio.addEventListener('change', () => {
      verifiedLandingSelection = index;
      saveVerifiedLanding();
      applyVerifiedLocation('ldg', verifiedLanding[index]);
    });
    label.append(radio, ` ${names[index + 1]} (${location.icao})`);
    options.append(label);
  });
  document.getElementById('landing-dispatch-selection').hidden = !verifiedLanding[0];
}

function setDispatchLocked(locked, persist = true) {
  dispatchLocked = locked;
  const button = document.getElementById('dispatch-verify');
  button.setAttribute('aria-pressed', String(locked));
  button.disabled = !locked && !state.getResult()?.passed;
  document.getElementById('dispatch-lock-message').hidden = !locked;
  document.getElementById('dispatch-location-fields').disabled = locked;
  document.getElementById('dispatch-preset-controls').disabled = locked;
  document.getElementById('dispatch-update').disabled = locked;
  if (persist) {
    try { localStorage.setItem(`dispatch_locked_v1_${dispatchRegistration}`, String(locked)); }
    catch (error) {
      console.warn('Could not retain Dispatch lock across reloads:', error);
      const status = document.getElementById('dispatch-storage-status');
      status.textContent = 'Dispatch lock could not be saved on this device.';
      status.hidden = false;
    }
  }
}

function verifyDispatch() {
  if (dispatchLocked) {
    window.clearTimeout(takeoffNavigationTimer);
    takeoffNavigationTimer = null;
    setDispatchLocked(false);
    document.getElementById('dispatch-status').textContent = 'Dispatch inputs unlocked.';
    if (!state.getResult()) scheduleAutomaticUpdate();
    return;
  }
  const result = state.getResult();
  if (!result?.passed) return;
  window.clearTimeout(autoUpdateTimer);
  autoUpdateTimer = null;
  const transfers = result.results.map((entry, index) => entry.entered ? {
    icao: result.locations[index].icao,
    runway: entry.probable.runway,
    intersection: entry.probable.intersection || '',
    weather: { ...entry.weather },
    setup: { ...result.locations[index].setup },
  } : null);
  verifiedLanding = transfers.slice(1);
  verifiedLandingSelection = 0;
  saveVerifiedLanding();
  renderVerifiedLanding();
  applyVerifiedLocation('to', transfers[0]);
  applyVerifiedLocation('ldg', verifiedLanding[0]);
  setDispatchLocked(true, saveDispatchInputs());
  document.getElementById('dispatch-status').textContent = 'Verified values transferred to Take-off and Landing.';
  takeoffNavigationTimer = window.setTimeout(() => {
    takeoffNavigationTimer = null;
    if (dispatchLocked && document.getElementById('page-dispatch').classList.contains('active')) switchTab('takeoff');
  }, 1000);
}

export function startNextLegInDispatch() {
  switchTab('dispatch');
  if (dispatchLocked) verifyDispatch();
  clearDispatchPlanAction?.();
}

export function initDispatch() {
  const registration = document.getElementById('global-registration').value;
  const model = AIRCRAFT_MODELS[AIRCRAFT_TYPE_BY_REGISTRATION[registration]];
  if (!model) return;
  dispatchRegistration = registration;
  const root = document.getElementById('dispatch-locations');
  const now = new Date();
  const defaults = initialTimes(now);
  root.innerHTML = names.map((name, index) => renderCard(name, index, model, defaults[index], now.toISOString().slice(0, 10))).join('');
  root.querySelectorAll('.dispatch-card').forEach(setWeatherMode);
  syncAutomaticSchedule(root);
  const restored = restoreDispatchInputs(root);
  document.getElementById('dispatch-results').innerHTML = `<div class="dispatch-summary-row">${names.map((name, index) =>
    `<button type="button" class="dispatch-result-summary" data-result-index="${index}" aria-expanded="false" aria-controls="dispatch-result-${index}"><span>${name}</span><strong class="dispatch-summary-status">Not calculated</strong></button>`).join('')}</div>${names.map((name, index) =>
    `<section id="dispatch-result-${index}" class="dispatch-result" aria-live="polite" aria-label="${name} result" hidden>${name}: Not calculated</section>`).join('')}`;
  document.getElementById('dispatch-results').addEventListener('click', (event) => {
    const button = event.target.closest('.dispatch-result-summary');
    if (!button || button.hasAttribute('data-missing-input')) return;
    const shouldOpen = button.getAttribute('aria-expanded') !== 'true';
    document.querySelectorAll('.dispatch-result-summary').forEach((item) => item.setAttribute('aria-expanded', 'false'));
    document.querySelectorAll('.dispatch-result').forEach((item) => { item.hidden = true; });
    if (shouldOpen) {
      button.setAttribute('aria-expanded', 'true');
      document.getElementById(button.getAttribute('aria-controls')).hidden = false;
    }
  });
  try {
    const saved = JSON.parse(localStorage.getItem(`dispatch_verified_landing_${registration}`) || 'null');
    if (Array.isArray(saved?.locations) && saved.locations.length === 3 && saved.locations[0] &&
        saved.locations.every((location) => !location || (typeof location.icao === 'string' &&
          typeof location.runway === 'string' && location.weather && location.setup))) {
      verifiedLanding = saved.locations;
      verifiedLandingSelection = verifiedLanding[saved.selection] ? saved.selection : 0;
      renderVerifiedLanding();
    }
  } catch (error) {
    console.warn('Could not restore verified landing locations:', error);
  }
  clearDispatchPlanAction = initPresets(root, model);
  try {
    if (restored && localStorage.getItem(`dispatch_locked_v1_${registration}`) === 'true') {
      setDispatchLocked(true, false);
      document.getElementById('dispatch-status').textContent = 'Verified inputs restored. Unlock and update calculations to see current results.';
    }
  } catch (error) { console.warn('Could not restore Dispatch lock:', error); }
  document.querySelectorAll('.tab-btn').forEach((tab) => tab.addEventListener('click', () => {
    window.clearTimeout(takeoffNavigationTimer);
    takeoffNavigationTimer = null;
  }));
  root.addEventListener('input', (event) => {
    if (['date', 'time'].includes(event.target.dataset.field)) {
      const card = event.target.closest('.dispatch-card');
      if (card.dataset.index !== '0') {
        card.dataset.etaAutomatic = 'false';
        setManualEtaStyle(card.querySelector('[data-field="time"]'), true);
        card.querySelector('[data-field="time"]').classList.remove('is-calculated');
        const etaStatus = card.querySelector('[data-eta-status]');
        if (etaStatus) etaStatus.hidden = true;
      }
      syncAutomaticSchedule(root);
    }
    if (event.target.dataset.field === 'mass' && event.target.closest('.dispatch-card').dataset.index !== '0') {
      const status = event.target.closest('.dispatch-card').querySelector('[data-mass-status]');
      event.target.classList.remove('is-calculated');
      status.hidden = true;
    }
    if (event.target.dataset.field === 'icao') {
      event.target.value = event.target.value.toUpperCase();
      syncRunwayControls(event.target.closest('.dispatch-card'));
      showAirportIcaoSuggestions(event.target.value, event.target.id);
      const display = event.target.closest('.dispatch-card').querySelector('.metar-display-line');
      display.textContent = '-';
      display.style.color = '#8b949e';
      delete display.dataset.metarObservedAt;
      event.target.closest('.dispatch-card').querySelector('.dispatch-taf-display').textContent = '-';
      event.target.closest('.dispatch-card').querySelector('.dispatch-taf-display').style.color = '#8b949e';
    }
    if (event.target.dataset.field === 'mass' && event.target.closest('.dispatch-card').dataset.index === '0') {
      syncLandingMasses(root);
    }
    clearResults();
    saveDispatchInputs();
    scheduleAutomaticUpdate();
  });
  root.addEventListener('change', (event) => {
    // Text, number and schedule edits are already handled by input. Reprocessing
    // them on blur can move controls between pointer-down and pointer-up.
    if (event.target instanceof HTMLInputElement &&
        ['text', 'number', 'date', 'time'].includes(event.target.type)) return;
    if (['runway', 'intersection'].includes(event.target.dataset.field)) {
      const card = event.target.closest('.dispatch-card');
      if (event.target.dataset.field === 'runway') syncRunwayControls(card);
      card.querySelector('[data-runway-selection-status]').textContent = '';
    }
    if (['useMetar', 'useTaf', 'useManual'].includes(event.target.dataset.field)) {
      const card = event.target.closest('.dispatch-card');
      setWeatherMode(card);
    }
    clearResults();
    saveDispatchInputs();
    scheduleAutomaticUpdate();
  });
  root.addEventListener('keydown', (event) => {
    if (event.target.dataset.field === 'icao') handleAirportIcaoKeydown(event, event.target.id);
  });
  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-use-now]')) {
      const time = root.querySelector('.dispatch-card[data-index="0"] [data-field="time"]');
      const now = new Date();
      root.querySelector('.dispatch-card[data-index="0"] [data-field="date"]').value = now.toISOString().slice(0, 10);
      time.value = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
      time.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const button = event.target.closest('[data-update-metar], [data-update-taf]');
    if (!button) return;
    const icao = button.closest('.dispatch-card').querySelector('[data-field="icao"]').value.trim().toUpperCase();
    update(true, icao);
  });
  document.getElementById('dispatch-update').addEventListener('click', () => update());
  document.getElementById('dispatch-verify').addEventListener('click', verifyDispatch);
  return () => { if (restored && !dispatchLocked) scheduleAutomaticUpdate(); };
}


const check = (label, ok, detail) => ({ label, status: ok === null ? 'unavailable' : ok ? 'green' : 'red', detail });
const number = (value) => finiteNumber(value);
const display = (value, decimals = 0) => value === null ? '-' : String(Math.round(value * (10 ** decimals)) / (10 ** decimals));

// The supplied workbook is a private instance created for a Dispatch update.
export function evaluateDispatchWorkbook(workbook, location, airport) {
  const departure = location.kind === 'departure';
  const prefix = departure ? 'to' : 'ldg';
  const config = CELL_MAPPING[departure ? 'takeoff' : 'landing'];
  const inputs = { ...location.setup, ...location.weather };
  const runway = airport.RWY;
  const intersection = airport.Intersection || '';
  const missing = (message) => ({ runway, intersection, checks: [check('Inputs', null, message)] });
  const missingInputs = [];
  if (!inputs.rwcc) missingInputs.push('Select RCC');
  if (!inputs.flaps) missingInputs.push('Select flaps');
  if (!inputs.mass?.trim() || !(Number(inputs.mass) > 0)) missingInputs.push('Enter a valid mass');
  for (const [field, label] of [['oat', 'OAT'], ['qnh', 'QNH'], ['windDir', 'wind direction'], ['windSpeed', 'wind speed']]) {
    if (!inputs[field]?.trim() || !Number.isFinite(Number(inputs[field]))) missingInputs.push(`Enter ${label}`);
  }
  if (departure && !hasRequiredTakeoffInputs(inputs)) missingInputs.push('Complete required take-off setup');
  if (missingInputs.length) return missing([...new Set(missingInputs)].join('; '));
  const { headwindKnots, crosswindKnots } = getRunwayWindComponents(inputs, getRunwayHeading(airport));
  if (!Number.isFinite(headwindKnots) || !Number.isFinite(crosswindKnots)) return missing('Wind or runway heading unavailable');

  const lookup = {};
  for (const [field, ref] of Object.entries(AIRPORT_LOOKUP_CELLS_BY_PAGE[prefix])) {
    lookup[ref] = getAirportLookupCellValue(airport, prefix, field, ref);
  }
  const required = departure
    ? ['RWY Elev [ft] (B6)', 'Slope [%](G6)', 'TORA [m] (C6)', 'TODA [m](D6)', 'ASDA [m](E6)', 'min climb gradient OEI(I6)']
    : ['RWY Elev [ft] (B6)', 'Slope [%](G6)', 'LDA [m](F6)'];
  if (required.some((field) => typeof airportCellValue(airport[field]) !== 'number')) return missing('Runway data incomplete');
  const distanceFields = departure ? required.slice(2, 5) : [required[2]];
  if (distanceFields.some((field) => airportCellValue(airport[field]) <= (departure ? 10 : 0))) return missing('Runway distance unavailable');

  const values = { [config.inputs.airportAndRwy]: 'Custom airport', ...lookup };
  for (const field of ['windDir', 'windSpeed', 'oat', 'qnh', 'mass']) values[config.inputs[field]] = Number(inputs[field]);
  values[config.inputs.rwcc] = inputs.rwcc;
  if (departure) {
    values[config.inputs.flaps] = inputs.flaps;
    values[config.inputs.antiIce] = inputs.antiIce;
    if (inputs.technique) values[config.inputs.technique] = inputs.technique;
  }
  workbook.setValues(config.sheetName, values);
  const output = (key) => number(workbook.getValue(config.sheetName, config.outputs[key]));
  const getTakeoff = (key) => {
    const ref = config.outputs[key];
    const column = TAKEOFF_RESULT_COLUMN_BY_FLAPS[inputs.flaps];
    return column ? number(workbook.getValue(config.sheetName, `${column}${ref.match(/\d+$/)[0]}`)) : null;
  };
  const xwLimit = output('xwLimit');
  const wind = xwLimit === null ? 'unavailable' : Math.max(Number(inputs.windSpeed), Number(inputs.windGust || 0)) > 45
    ? 'red' : windLimitStatus(headwindKnots, crosswindKnots, xwLimit);
  const windDetail = `HW ${Math.round(headwindKnots)} kt, XW ${Math.round(crosswindKnots)} / ${xwLimit ?? '-'} kt`;
  const checks = [{ label: 'Wind', status: wind === 'normal' ? 'green' : wind,
    detail: Math.max(Number(inputs.windSpeed), Number(inputs.windGust || 0)) > 45 ? `${windDetail}; wind or gust exceeds 45 kt` : windDetail }];
  if (departure) {
    const speeds = ['v1', 'vr', 'v2'].map(getTakeoff);
    checks.push(check('V1 / VR / V2', speeds.every((value) => value !== null) && speeds[0] <= speeds[1] && speeds[1] <= speeds[2], speeds.map(display).join(' / ')));
    for (const [field, limit] of [['tor', 'tora'], ['tod', 'toda'], ['asd', 'asda']]) {
      const distance = getTakeoff(field); const available = output(limit);
      checks.push(check(`${field.toUpperCase()} / ${limit.toUpperCase()}`, distance === null || available === null ? null : distance <= available, `${display(distance)} / ${display(available)} m`));
    }
    if (inputs.rwcc !== '6') {
      const currentTor = getTakeoff('tor');
      workbook.setValues(config.sheetName, { [config.inputs.rwcc]: '6' });
      const dryTor = getTakeoff('tor');
      workbook.setValues(config.sheetName, { [config.inputs.rwcc]: inputs.rwcc });
      checks.push(check('RWCC distance', currentTor === null || dryTor === null || dryTor <= 0 ? null : currentTor >= dryTor,
        `RWCC ${display(currentTor)} / dry ${display(dryTor)} m`));
    }
    const climb = getTakeoff('climbGrad'); const requiredClimb = output('req_climb_grad_to');
    checks.push(check('OEI climb', climb === null || requiredClimb === null ? null : climb >= requiredClimb, `${display(climb, 1)} / ${display(requiredClimb, 1)} %`));
    return { runway, intersection, headwind: headwindKnots, checks };
  }
  const distance = output(inputs.flaps === 'UP' ? 'ldgDistUp' : 'ldgDistDown');
  const vref = output(inputs.flaps === 'UP' ? 'vrefUp' : 'vrefDown');
  const lda = output('lda'); const climb = output('missedClimb');
  checks.push(check('VREF', vref !== null, `${display(vref)} kt`));
  checks.push(check('Landing distance / LDA', distance === null || lda === null ? null : distance <= lda, `${display(distance)} / ${display(lda)} m`));
  checks.push(check('Missed approach climb', climb === null ? null : climb >= 2.5, `${display(climb, 1)} %`));
  if (Number.isFinite(location.maxDesignLandingWeight)) {
    checks.push(check('Landing mass', Number(inputs.mass) <= location.maxDesignLandingWeight,
      `${inputs.mass} / ${location.maxDesignLandingWeight} lb`));
  }
  return { runway, intersection, headwind: headwindKnots, distance, checks };
}

export function dispatchWorkbookEmergencyReturn(workbook, airport) {
  const config = CELL_MAPPING.takeoff;
  const fields = ['RWY Elev [ft] (B6)', 'Slope [%](G6)', 'RWYHDG [°](H6)'];
  const refs = fields.map((field) => AIRPORT_LOOKUP_CELLS_BY_PAGE.to[field]);
  const values = fields.map((field) => airportCellValue(airport?.[field]));
  const lda = number(airport?.['LDA [m](F6)']);
  if (!values.every(Number.isFinite) || lda === null) return { label: 'EM Return', informational: true, status: 'unavailable', detail: 'Full runway LDA or data unavailable' };
  const original = Object.fromEntries(refs.map((ref) => [ref, workbook.getValue(config.sheetName, ref)]));
  try {
    workbook.setValues(config.sheetName, Object.fromEntries(refs.map((ref, index) => [ref, values[index]])));
    const options = [['UP', 'emUpVref', 'emUpDist'], ['DOWN', 'emDownVref', 'emDownDist']].map(([label, speed, distance]) => ({
      label, speed: number(workbook.getValue(config.sheetName, config.outputs[speed])),
      distance: number(workbook.getValue(config.sheetName, config.outputs[distance])),
    }));
    const fits = options.filter((option) => option.speed !== null && option.distance !== null && option.distance <= lda).length;
    return { label: 'EM Return', informational: true, status: fits === options.length ? 'green' : 'amber',
      detail: `${options.map((option) => `${option.label} ${display(option.speed)} kt / ${display(option.distance)} m`).join('; ')} · LDA ${display(lda)} m` };
  } finally { workbook.setValues(config.sheetName, original); }
}


const c56xCheck = (label, status, detail) => ({ label, status, detail });
const status = (condition) => condition ? 'green' : 'red';

export function evaluateDispatchC56x(location, airport) {
  const inputs = { ...location.setup, ...location.weather };
  const runway = airport.RWY;
  const intersection = airport.Intersection || '';
  const fail = (reason) => ({ runway, intersection, checks: [c56xCheck('Inputs', 'unavailable', reason)] });
  const missingInputs = [];
  if (!inputs.rwcc) missingInputs.push('Select RCC');
  if (!inputs.mass?.trim() || !(Number(inputs.mass) > 0)) missingInputs.push('Enter a valid mass');
  for (const [field, label] of [['oat', 'OAT'], ['qnh', 'QNH'], ['windDir', 'wind direction'], ['windSpeed', 'wind speed']]) {
    if (!inputs[field]?.trim() || !Number.isFinite(Number(inputs[field]))) missingInputs.push(`Enter ${label}`);
  }
  if (location.kind === 'departure' && !hasRequiredTakeoffInputs(inputs)) missingInputs.push('Complete required take-off setup');
  if (missingInputs.length) return fail([...new Set(missingInputs)].join('; '));
  const heading = getRunwayHeading(airport);
  const elevation = airportCellValue(airport['RWY Elev [ft] (B6)']);
  const slope = airportCellValue(airport['Slope [%](G6)']);
  const { headwindKnots, crosswindKnots } = getRunwayWindComponents(inputs, heading);
  const xwLimit = maxXwindByRCC.find((item) => item.code === inputs.rwcc)?.max_XW;
  if (![heading, elevation, slope, headwindKnots, crosswindKnots, xwLimit].every(Number.isFinite)) {
    return fail('Runway data, RCC limit, or wind unavailable');
  }
  const wind = Math.max(Number(inputs.windSpeed), Number(inputs.windGust || 0)) > 45
    ? 'red' : windLimitStatus(headwindKnots, crosswindKnots, xwLimit);
  const windDetail = `HW ${Math.round(headwindKnots)} kt, XW ${Math.round(crosswindKnots)} / ${xwLimit} kt`;
  const checks = [c56xCheck('Wind', wind === 'normal' ? 'green' : wind,
    Math.max(Number(inputs.windSpeed), Number(inputs.windGust || 0)) > 45 ? `${windDetail}; wind or gust exceeds 45 kt` : windDetail)];
  if (location.kind === 'departure') {
    const result = evaluateC56xTakeoffRunwayAvailability(airport, inputs);
    checks.push(c56xCheck('Take-off performance', status(result.available), result.reasons.join('; ') || 'Within limits'));
    if (result.available) {
      const base = {
        qnhHpa: Number(inputs.qnh), fieldElevationFt: elevation, oatC: Number(inputs.oat), weightLb: Number(inputs.mass),
        windDirectionDeg: Number(inputs.windDir), windSpeedKnots: Number(inputs.windSpeed), runwayHeadingDeg: heading,
        runwaySlopePercent: slope, runwayConditionCode: inputs.rwcc, reverserStatus: inputs.reversers,
        antiIce: inputs.antiIce, flaps: Number(inputs.flaps), deiceFluidApplied: inputs.deice === 'YES',
      };
      const field = getC56xTakeoffFieldLengths(base);
      const pressureAltitudeFt = calculateC56xPressureAltitude(base.qnhHpa, elevation);
      const speeds = getC56xTakeoffSpeeds({ ...base, pressureAltitudeFt, headwindKnots });
      const climb = getC56xSecondSegmentClimbGradient({ ...base, pressureAltitudeFt, headwindKnots,
        turningClimb: getC56xEngineOutClimbPath(airport).turning });
      checks.push(c56xCheck('V1 / VR / V2', 'green', `${speeds.v1} / ${speeds.vr} / ${speeds.v2} kt`));
      checks.push(c56xCheck('Take-off distance', 'green', `${(field.selectedDistanceFt * 0.3048).toFixed(0)} m`));
      checks.push(c56xCheck('OEI climb', 'green', `${climb.toFixed(1)} / ${airportCellValue(airport['min climb gradient OEI(I6)'])} %`));
    }
    return { runway, intersection, headwind: headwindKnots, checks };
  }
  const lda = airportCellValue(airport['LDA [m](F6)']);
  if (!Number.isFinite(lda) || lda <= 0) return fail('Landing distance available is missing.');
  const result = getC56xLandingPerformance({
    qnhHpa: Number(inputs.qnh), fieldElevationFt: elevation, oatC: Number(inputs.oat),
    weightLb: Number(inputs.mass), headwindKnots, runwaySlopePercent: slope,
    runwayConditionCode: inputs.rwcc, antiIce: inputs.antiIce, reverserStatus: inputs.reversers,
  });
  const distance = Number.isFinite(result.requiredDistanceFt) ? result.requiredDistanceFt * 0.3048 : null;
  checks.push(c56xCheck('VREF / VAPP', status(Number.isFinite(result.vref) && Number.isFinite(result.vapp)), `${result.vref ?? '-'} / ${result.vapp ?? '-'} kt`));
  checks.push(c56xCheck('Landing distance / LDA', distance === null ? 'unavailable' : status(distance <= lda), `${distance === null ? '-' : distance.toFixed(0)} / ${Math.round(lda)} m`));
  checks.push(c56xCheck('Approach / landing climb', [result.approachClimbGradient, result.landingClimbGradient].every(Number.isFinite)
    ? status(result.approachClimbGradient >= 2.5 && result.landingClimbGradient >= 3.2) : 'unavailable',
  `${Number.isFinite(result.approachClimbGradient) ? result.approachClimbGradient.toFixed(1) : '-'} / ${Number.isFinite(result.landingClimbGradient) ? result.landingClimbGradient.toFixed(1) : '-'} %`));
  const limit = result.maxLandingWeight?.limitingLb;
  checks.push(c56xCheck('Landing weight', Number.isFinite(limit) ? status(Number(inputs.mass) <= limit && !result.isAboveMaxDesignLandingWeight) : 'unavailable',
    `${inputs.mass} / ${limit ?? '-'} lb`));
  return { runway, intersection, headwind: headwindKnots, distance, checks };
}

export function dispatchC56xEmergencyReturn(location, airport) {
  const inputs = { ...location.setup, ...location.weather };
  const elevation = airportCellValue(airport?.['RWY Elev [ft] (B6)']);
  const slope = airportCellValue(airport?.['Slope [%](G6)']);
  const lda = airportCellValue(airport?.['LDA [m](F6)']);
  const { headwindKnots } = getRunwayWindComponents(inputs, getRunwayHeading(airport));
  if (![elevation, slope, lda, headwindKnots].every(Number.isFinite)) {
    return { label: 'EM Return', informational: true, status: 'unavailable', detail: 'Full runway LDA or data unavailable' };
  }
  const result = getC56xLandingPerformance({
    qnhHpa: Number(inputs.qnh), fieldElevationFt: elevation, oatC: Number(inputs.oat), weightLb: Number(inputs.mass),
    headwindKnots, runwaySlopePercent: slope, runwayConditionCode: inputs.rwcc,
    antiIce: inputs.antiIce, reverserStatus: inputs.reversers,
  });
  const distance = Number.isFinite(result.requiredDistanceFt) ? result.requiredDistanceFt * 0.3048 : null;
  return { label: 'EM Return', informational: true,
    status: Number.isFinite(result.vref) && distance !== null && distance <= lda ? 'green' : 'amber',
    detail: `35° ${result.vref ?? '-'} kt / ${distance === null ? '-' : distance.toFixed(0)} m · LDA ${Math.round(lda)} m` };
}
