import { finiteNumber, exceedsDistanceLimit, windLimitStatus } from './performance-limits.js';
export { exceedsDistanceLimit } from './performance-limits.js';
import { getAirportRows, getRunwayHeading, getSelectedAirportRecord, suggestRunwayFromMetar, updateRunwaySuggestion } from './airport-ui.js';
import { getRunwayWindComponents } from './performance-inputs.js';
import { AppState, CELL_MAPPING, isC56xSelected } from './app-state.js';
import { MetarWeather, hasCompleteMetarWeather, setWindMetadata, setLandingTafSource, variableWindDirection } from './metar-weather.js';
import { metarStorageKey, persistFormState, saveMetar } from './workbook-data.js';
import { getTakeoffOutput, parseCellRef } from './workbook-adapter.js';
import { refreshOutputs, updateEngineCellValues } from './workbook-engine.js';


// Performance cards, charts, and METAR interaction

function metarAgeColor(ageMinutes) {
  return ageMinutes >= 60 ? '#f85149'
    : ageMinutes >= 35 ? '#d29922'
      : '#3fb950';
}

const metarRequestRevision = { to: 0, ldg: 0 };

// A verified transfer must not be overwritten by an earlier asynchronous fetch.
export function setTransferredMetar(prefix, weather, icao) {
  metarRequestRevision[prefix] += 1;
  clearAirportMetar(prefix);
  const display = document.getElementById(`${prefix}-metar-display`);
  if (!display) return;
  delete display.dataset.metarObservedAt;
  if (weather.metar && Number.isFinite(weather.observedAt)) {
    display.textContent = weather.metar;
    display.dataset.metarObservedAt = String(weather.observedAt);
    const ageMinutes = (Date.now() - weather.observedAt) / 60000;
    display.style.color = metarAgeColor(ageMinutes);
    saveMetar(prefix, icao, { text: weather.metar, ageMinutes });
  } else {
    localStorage.removeItem(metarStorageKey(prefix, icao));
  }
  updateRunwaySuggestion(prefix, '');
}

function updateMetarColors() {
  const now = Date.now();
  document.querySelectorAll('[data-metar-observed-at]').forEach(display => {
    const observedAt = Number(display.dataset.metarObservedAt);
    if (!Number.isFinite(observedAt)) return;
    const color = metarAgeColor((now - observedAt) / 60000);
    if (display.style.color !== color) display.style.color = color;
  });
}

function scheduleMetarColorUpdate() {
  window.clearTimeout(scheduleMetarColorUpdate.timer);
  const now = Date.now();
  const boundaries = [...document.querySelectorAll('[data-metar-observed-at]')]
    .flatMap((display) => [35, 60].map((minutes) => Number(display.dataset.metarObservedAt) + minutes * 60000))
    .filter((time) => Number.isFinite(time) && time > now);
  if (!boundaries.length) return;
  scheduleMetarColorUpdate.timer = window.setTimeout(() => {
    updateMetarColors();
    scheduleMetarColorUpdate();
  }, Math.max(0, Math.min(...boundaries) - now));
}

scheduleMetarColorUpdate();
new MutationObserver(scheduleMetarColorUpdate).observe(document.documentElement, {
  subtree: true, childList: true, attributes: true, attributeFilter: ['data-metar-observed-at'],
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { updateMetarColors(); scheduleMetarColorUpdate(); }
});

export function updateBadgeStatus(elementId, val1, val2) {
  const badge = document.getElementById(elementId);
  if (!badge) return;
  const exceeded = exceedsDistanceLimit(val1, val2);
  if (exceeded === null) {
    badge.innerText = 'N/C';
    badge.setAttribute('aria-label', 'Not calculated');
    badge.title = 'Not calculated';
    badge.style.background = 'rgba(139, 148, 158, 0.15)';
    badge.style.color = '#8b949e';
    return;
  }
  badge.removeAttribute('aria-label');
  badge.removeAttribute('title');

  if (!exceeded) {
    badge.innerText = "OK";
    badge.style.background = "rgba(46, 160, 67, 0.15)";
    badge.style.color = "#3fb950";
  } else {
    badge.innerText = "FAIL";
    badge.style.background = "rgba(248, 81, 73, 0.15)";
    badge.style.color = "#f85149";
  }
}

export function safeSetText(elementId, text) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const value = typeof text === 'string' && /^#(?:ERROR|VALUE|DIV\/0|N\/A|NAME|NUM|REF)/i.test(text.trim())
    ? '—' : text;
  el.innerText = value;
  if (value === '—' && typeof text === 'string' && text.trim().startsWith('#')) {
    el.title = 'Not calculated';
  } else {
    el.removeAttribute('title');
  }
}

export function renderNotCalculatedPhase(phase, reason, wind = {}) {
  const notCalculated = `Not calculated — ${reason}`;
  const set = (id, value = '—') => safeSetText(id, value);
  // Result fields declare their own reset behaviour alongside their markup.
  document.querySelectorAll(`[data-not-calculated-phase="${phase}"]`).forEach((element) => {
    safeSetText(element.id, '—');
  });
  const updateWind = phase === 'takeoff' ? updateWindCheckCard : updateWindCheckCardLdg;
  updateWind(wind.headwind, wind.crosswind, wind.limit);
  const setCard = (id, statusId) => {
    const card = document.getElementById(id);
    const status = document.getElementById(statusId);
    if (card) {
      card.classList.remove('is-exceeded', 'is-within-limits');
      card.classList.add('is-not-calculated');
    }
    if (status) status.textContent = notCalculated;
  };

  if (phase === 'takeoff') {
    ['badge-tor', 'badge-asd', 'badge-tod', 'badge-v1', 'badge-mass-limit']
      .forEach((id) => updateBadgeStatus(id, null, null));
    updateTakeoffSpeedCard(null, null, null);
    updateClimbCheckCard(null, null);
    updateEmergencyReturnCard([], null);
    set('emergency-return-status', notCalculated);
    setCard('takeoff-exceedance-card', 'takeoff-exceedance-status');
    const checklist = document.getElementById('takeoff-performance-checklist');
    if (checklist) checklist.setAttribute('aria-label', notCalculated);
    renderTakeoffChart(null, null, null, null, null, null);
    return;
  }

  set('ldg-missed-climb', '-- %');
  const climbCard = document.getElementById('kpi-missed-climb-card');
  if (climbCard) {
    climbCard.style.background = '#0d1117';
    climbCard.style.borderColor = '#30363d';
  }
  updateLandingVrefCard(null, null);
  setCard('landing-exceedance-card', 'landing-exceedance-status');
  renderLandingChart(null, null, null);
}

export function updateTakeoffSpeedCard(v1, vr, v2) {
  const card = document.getElementById('takeoff-speeds-card');
  if (!card) return;
  const speeds = [v1, vr, v2].map(finiteNumber);
  const [decision, rotation, safety] = speeds;
  const available = speeds.every((value) => value !== null);
  const ordered = available && decision <= rotation && rotation <= safety;
  card.classList.toggle('is-within-limits', ordered);
  card.classList.toggle('is-exceeded', available && !ordered);
  card.classList.toggle('is-not-calculated', !available);
}

export function updateLandingVrefCard(vref, vapp) {
  const card = document.getElementById('card-landing-vref');
  if (!card) return;
  const values = vapp === undefined ? [vref] : [vref, vapp];
  const available = values.every((value) => finiteNumber(value) !== null);
  card.classList.toggle('is-not-calculated', !available);
  card.style.background = available ? 'rgba(46, 160, 67, 0.12)' : '#0d1117';
  card.style.borderColor = available ? 'rgba(46, 160, 67, 0.5)' : '#30363d';
}

export function updateEmergencyReturnCard(options, landingDistanceAvailable) {
  const card = document.getElementById('card-emergency-return');
  const status = document.getElementById('emergency-return-status');
  if (!card || !status) return;

  const rows = [
    { row: 'emergency-return-up-row', label: 'emergency-return-up-label', vref: 'res-to-emup-vref', distance: 'res-to-emup-dist' },
    { row: 'emergency-return-down-row', label: 'emergency-return-down-label', vref: 'res-to-emdown-vref', distance: 'res-to-emdown-dist' },
  ];
  rows.forEach((elements, index) => {
    const option = options[index];
    const row = document.getElementById(elements.row);
    if (row) row.hidden = !option;
    if (!option) return;
    const label = document.getElementById(elements.label);
    const vref = document.getElementById(elements.vref);
    const distance = document.getElementById(elements.distance);
    const vrefValue = finiteNumber(option.vref);
    const distanceValue = finiteNumber(option.distance);
    if (label) label.textContent = option.label;
    if (vref) vref.textContent = vrefValue === null ? '-' : String(Math.round(vrefValue));
    if (distance) distance.textContent = distanceValue === null ? '--' : String(Math.ceil(distanceValue));
  });

  const lda = finiteNumber(landingDistanceAvailable);
  const results = options.map((option) => {
    const distance = finiteNumber(option?.distance);
    const vref = finiteNumber(option?.vref);
    return distance !== null && vref !== null && lda !== null && lda > 0
      ? distance <= lda
      : null;
  });
  const complete = results.length > 0 && results.every((result) => result !== null);
  const withinCount = results.filter((result) => result === true).length;
  let state = 'is-missing-data';
  let message = 'Return check unavailable';
  if (complete && withinCount === results.length) {
    state = 'is-within-limits';
    message = `Within LDA (${withinCount}/${results.length})`;
  } else if (complete && withinCount === 0) {
    state = 'is-warning';
    message = 'Use takeoff alternate';
  } else if (complete) {
    state = 'is-warning';
    message = `Only ${withinCount}/${results.length} settings within LDA`;
  }
  card.classList.remove('is-within-limits', 'is-exceeded', 'is-missing-data', 'is-warning');
  card.classList.add(state);
  status.textContent = message;
}

export function safeSetValue(elementId, value) {
  const el = document.getElementById(elementId);
  if (el) el.value = (value !== '-' && value !== null && value !== undefined) ? value : '';
}

// Uppdaterad METAR-hämtning med färglogik (<35 min grön, 35-60 min amber, >60 min eller icao-fel röd)
export async function fetchMetarText(targetUrl, sourceName, { fresh = false } = {}) {

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 sekunder

  try {
    const response = await fetch(targetUrl, { signal: controller.signal, ...(fresh ? { cache: 'no-store' } : {}) });
    if (!response.ok) {
      throw new Error(`${sourceName} returned HTTP ${response.status}`);
    }
    return (await response.text()).trim();
  } finally {
    clearTimeout(timeoutId);
  }
}

function matchesMetarStation(report, expectedIcao) {
  const stationMatch = report.match(/^(?:(?:METAR|SPECI)\s+)?([A-Z]{4})\b/i);
  return stationMatch?.[1].toUpperCase() === expectedIcao;
}

export function validateMetar(metarText, expectedIcao) {
  const report = metarText.split(/\r?\n/).map(line => line.trim()).find(Boolean) || '';
  if (!matchesMetarStation(report, expectedIcao)) {
    throw new Error(`METAR station does not match ${expectedIcao}`);
  }

  const timeMatch = report.match(/\b(\d{2})(\d{2})(\d{2})Z\b/);
  if (!timeMatch) {
    throw new Error('METAR report has no valid observation time');
  }

  const [, dayText, hourText, minuteText] = timeMatch;
  const reportDay = Number(dayText);
  const reportHour = Number(hourText);
  const reportMinute = Number(minuteText);
  if (reportDay < 1 || reportDay > 31 || reportHour > 23 || reportMinute > 59) {
    throw new Error('METAR report has an invalid observation time');
  }

  const now = new Date();
  const reportDates = [-1, 0, 1]
    .map(monthOffset => new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + monthOffset,
      reportDay,
      reportHour,
      reportMinute
    )))
    .filter(date => date.getUTCDate() === reportDay && date <= now);

  if (reportDates.length === 0) {
    throw new Error('METAR observation time is in the future or invalid');
  }

  const reportDate = reportDates.reduce((latest, date) => date > latest ? date : latest);
  const ageMinutes = (now - reportDate) / 60000;
  if (ageMinutes > 60) {
    throw new Error(`METAR is too old (${Math.floor(ageMinutes)} minutes)`);
  }

  return {
    text: report.replace(/^(?:METAR|SPECI)\s+/i, ''),
    observedAt: reportDate.getTime(),
    ageMinutes
  };
}

export function validateLatestMetar(metarText, expectedIcao) {
  const stationReports = metarText
    .split(/\r?\n/)
    .map(line => line.trim().replace(/=+$/, '').trim())
    .filter(Boolean)
    .filter(report => matchesMetarStation(report, expectedIcao));
  if (stationReports.length === 0) {
    throw new Error(`No METAR report found for ${expectedIcao}`);
  }

  let latestMetar;
  let lastError;
  for (const report of stationReports) {
    try {
      const validatedMetar = validateMetar(report, expectedIcao);
      if (!latestMetar || validatedMetar.observedAt >= latestMetar.observedAt) {
        latestMetar = validatedMetar;
      }
    } catch (error) {
      lastError = error;
    }
  }
  if (!latestMetar) throw lastError;
  return latestMetar;
}

// Fetching a report is separate from applying it to either live page.
export async function fetchMetarForIcao(icaoCode, { fresh = false } = {}) {
  if (!/^[A-Z0-9]{4}$/.test(icaoCode)) throw new Error('Invalid ICAO code');
  const encoded = encodeURIComponent(icaoCode);
  const sources = [
    { url: `https://api.met.no/weatherapi/tafmetar/1.0/metar.txt?icao=${encoded}`, name: 'MET Norway', multipleReports: true },
   // { url: `https://metar-proxy.uppenberg1.workers.dev/?icao=${encoded}`, name: 'Cloudflare Worker' }, Not in use anymore
    { url: `/api/reports/metar?ids=${encoded}&format=raw`, name: 'Netlify Proxy' },
  ];
  const fetchSource = async (source) => {
    const text = await fetchMetarText(source.url, source.name, { fresh });
    const metar = source.multipleReports
      ? validateLatestMetar(text, icaoCode)
      : validateMetar(text, icaoCode);
    return { ...metar, sourceName: source.name };
  };
  let lastError;
  for (const source of sources) {
    try {
      return await fetchSource(source);
    } catch (error) {
      lastError = error;
      console.warn(`${source.name} failed:`, error);
    }
  }
  throw lastError;
}

export function setMetarWeatherStatus(prefix, message, kind = '') {
  const status = document.getElementById(`${prefix}-metar-weather-status`);
  if (!status) return;
  status.textContent = message;
  status.hidden = !message;
  status.dataset.kind = kind;
}

export function clearAirportMetar(prefix) {
  setWindMetadata(prefix);
  const displaySpan = document.getElementById(`${prefix}-metar-display`);
  if (displaySpan) {
    displaySpan.textContent = '-';
    displaySpan.style.color = '#8b949e';
    delete displaySpan.dataset.metarObservedAt;
  }
  setMetarWeatherStatus(prefix, '');
}

export async function fetchMetarForAirport(prefix, populateWeather = true) {
  const revision = ++metarRequestRevision[prefix];
  const icaoCode = AppState.airportSelection[prefix].icao;
  const displaySpan = document.getElementById(`${prefix}-metar-display`);
  setMetarWeatherStatus(prefix, '');
  updateRunwaySuggestion(prefix, 'Checking METAR wind for a runway suggestion...');
  try {
    if (!/^[A-Z0-9]{4}$/.test(icaoCode) || !getAirportRows(icaoCode).length) {
      clearAirportMetar(prefix);
      updateRunwaySuggestion(prefix, '');
      return;
    }

    if (displaySpan && (!displaySpan.textContent || displaySpan.textContent === '-')) {
      displaySpan.textContent = "Downloading METAR...";
      displaySpan.style.color = "#8b949e";
    }

    const validatedMetar = await fetchMetarForIcao(icaoCode);
    const { sourceName } = validatedMetar;

    if (revision !== metarRequestRevision[prefix] || AppState.airportSelection[prefix].icao !== icaoCode) return;
    console.info(`METAR hämtad från ${sourceName}.`);

    if (displaySpan) {
      displaySpan.textContent = validatedMetar.text;
      displaySpan.dataset.metarObservedAt = String(Date.now() - validatedMetar.ageMinutes * 60000);
      displaySpan.style.color = metarAgeColor(validatedMetar.ageMinutes);
    }
    saveMetar(prefix, icaoCode, validatedMetar);
    const weatherApplied = populateWeather && populateWeatherFromMetar(validatedMetar.text, prefix);
    if (!weatherApplied) refreshOutputs();
    if (populateWeather) persistFormState();
    suggestRunwayFromMetar(validatedMetar.text, prefix);
  } catch (error) {
    console.error("Fel vid hämtning av METAR:", error);
    if (revision !== metarRequestRevision[prefix] || AppState.airportSelection[prefix].icao !== icaoCode) return;
    updateRunwaySuggestion(prefix, 'No runway suggestion: METAR could not be retrieved.');
    if (displaySpan) delete displaySpan.dataset.metarObservedAt;
    if (displaySpan && (!displaySpan.textContent || displaySpan.textContent === '-' ||
        displaySpan.textContent === 'Downloading METAR...')) {
      displaySpan.textContent = "METAR unavailable or invalid from all sources";
      displaySpan.style.color = "#f85149";
    } else if (displaySpan) {
      displaySpan.style.color = '#f85149';
    }
  }
}

export function fetchMetarForSelectedAirport(prefix) {
  fetchMetarForAirport(prefix);
}

export function parseAndPopulateMetarData(metarText) {
  return populateWeatherFromMetar(metarText, 'to');
}

export function populateWeatherFromMetar(metarText, prefix) {
  if (!metarText || metarText.includes('INGEN METAR') || metarText.includes('OFFLINE')) return false;

  const parsed = MetarWeather.parse(metarText);
  if (parsed.wind?.directionDegrees > 360) {
    setMetarWeatherStatus(prefix, 'Invalid METAR wind direction. Enter wind between 0° and 360°.');
    return false;
  }
  if (parsed.windUnit === 'MPS') {
    setMetarWeatherStatus(
      prefix,
      'METAR wind is in m/s; weather fields were left unchanged. Enter wind manually in kt.'
    );
    return false;
  }
  if (!hasCompleteMetarWeather(parsed)) {
    setMetarWeatherStatus(prefix, 'METAR weather incomplete; weather fields were left unchanged. Enter values manually.');
    return false;
  }

  const controlIds = {
    windDir: `${prefix}-wind-dir`,
    windSpeed: `${prefix}-wind-spd`,
    oat: `${prefix}-oat`,
    qnh: `${prefix}-qnh`,
  };
  Object.values(controlIds).forEach((id) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.style.color = '#fff';
    element.style.borderColor = '#30363d';
    element.style.background = '#0d1117';
  });

  const sheetType = prefix === 'to' ? 'takeoff' : 'landing';
  if (AppState.hfInstance) {
    try {
      updateEngineCellValues(sheetType, parsed.values);
    } catch (error) {
      console.error('Could not apply METAR weather values:', error);
      setMetarWeatherStatus(
        prefix,
        'Could not apply METAR values; weather fields were left unchanged. Enter values manually.'
      );
      return false;
    }
  }

  Object.entries(parsed.values).forEach(([field, value]) => {
    const control = document.getElementById(controlIds[field]);
    if (control) control.value = value;
  });
  if (prefix === 'ldg') setLandingTafSource();
  setWindMetadata(prefix, { variable: parsed.wind?.directionDegrees === null, gust: parsed.wind?.gustKnots });
  setMetarWeatherStatus(prefix, parsed.wind?.directionDegrees === null
    ? 'VRB: wind limits use runway heading + 135°; performance uses the displayed wind direction.' : '',
  parsed.wind?.directionDegrees === null ? 'variable-wind' : '');
  if (typeof refreshOutputs === 'function') refreshOutputs();
  return true;
}

window.addEventListener('DOMContentLoaded', () => {
  const savedReg = localStorage.getItem('selected_reg');
  if (savedReg) {
    const regSelect = document.getElementById('global-registration');
    if (regSelect) regSelect.value = savedReg;
  }
});

export function checkContaminationLogic() {
  if (!AppState.hfInstance) return true;

  const config = CELL_MAPPING.takeoff;
  const sheetId = AppState.hfInstance.getSheetId(config.sheetName);

  const rccPos = parseCellRef("C10");
  const currentRccVal = AppState.hfInstance.getCellValue({ sheet: sheetId, col: rccPos.col, row: rccPos.row });

  if (currentRccVal === 6 || currentRccVal === '6' || currentRccVal === '-' || currentRccVal === 'Dry' || currentRccVal === '') {
    return true;
  }

  const currentTor = finiteNumber(getTakeoffOutput('tor', false));
  let dryTor;
  try {
    AppState.hfInstance.setCellContents({ sheet: sheetId, col: rccPos.col, row: rccPos.row }, 6);
    dryTor = finiteNumber(getTakeoffOutput('tor', false));
  } finally {
    AppState.hfInstance.setCellContents({ sheet: sheetId, col: rccPos.col, row: rccPos.row }, currentRccVal);
  }
  if (currentTor === null || dryTor === null || dryTor <= 0) return null;
  return currentTor >= dryTor;
}

export const finiteDistance = finiteNumber;

export function updateRunwayExceedanceCard(cardId, statusId, checks) {
    const card = document.getElementById(cardId);
    const status = document.getElementById(statusId);
    if (!card || !status) return;

    const exceeded = checks.filter((check) =>
        exceedsDistanceLimit(check.distance, check.limit) === true
    );
    const hasMissingValues = checks.some((check) =>
        exceedsDistanceLimit(check.distance, check.limit) === null
    );

    card.classList.toggle('is-exceeded', exceeded.length > 0);
    card.classList.toggle('is-within-limits', exceeded.length === 0 && !hasMissingValues);
    card.classList.toggle('is-not-calculated', exceeded.length === 0 && hasMissingValues);
    status.textContent = exceeded.length
        ? exceeded.map((check) => `${check.label} Exceeded`).join(' · ')
        : hasMissingValues
            ? 'Not calculated'
            : 'Within limits';
}

// Largest distance/runway ratio that still fits inside the free space after the runway end
export function getRunwayMaxRatio(runwayStrip) {
    const container = runwayStrip?.parentElement;
    if (!runwayStrip || !container || runwayStrip.clientWidth <= 0) return 1;
    const margin = parseFloat(getComputedStyle(container).getPropertyValue('--runway-end-margin')) || 0;
    return 1 + Math.max(margin - 4, 0) / runwayStrip.clientWidth;
}

function chartDistance(value) {
    const distance = finiteNumber(value);
    return distance !== null && distance >= 0 ? distance : null;
}

function drawRunwayMarker(id, strip, distance, reference, maxRatio, round = Math.round) {
    const marker = document.getElementById(id);
    const drawable = strip && distance !== null && reference > 0;
    const ratio = drawable ? Math.min(distance / reference, maxRatio) : 0;
    if (marker) {
        marker.hidden = !drawable;
        marker.style.left = drawable ? `${strip.offsetLeft + ratio * strip.clientWidth}px` : '';
        if (drawable) marker.dataset.val = String(round(distance));
        else delete marker.dataset.val;
    }
    return ratio;
}

function drawUsedRunway(id, ratio, exceeded) {
    const bar = document.getElementById(id);
    if (!bar) return;
    bar.style.width = `${ratio * 100}%`;
    bar.classList.toggle('is-exceeded', exceeded);
}

export function renderC56xTakeoffChart(takeoffDistanceM, toraM, todaM, asdaM) {
    const strip = document.querySelector('#page-takeoff .runway-strip');
    const limits = [toraM, todaM, asdaM].filter((v) => Number.isFinite(v) && v > 0);
    const reference = Number.isFinite(toraM) && toraM > 0 ? toraM : Math.max(0, ...limits);
    const distance = chartDistance(takeoffDistanceM);
    const marker = document.getElementById('tor-marker');
    if (marker) marker.dataset.label = 'TKOF';
    const ratio = drawRunwayMarker('tor-marker', strip, distance, reference, getRunwayMaxRatio(strip), Math.ceil);
    for (const id of ['tod-marker', 'asd-marker']) drawRunwayMarker(id, strip, null, reference, 1);
    drawUsedRunway('takeoff-used-runway', ratio, distance !== null && limits.some((v) => distance > v));
}

export function renderTakeoffChart(tor, tod, asd, tora, toda, asda) {
    const strip = document.querySelector('#page-takeoff .runway-strip');
    const toraM = chartDistance(tora);
    const reference = toraM > 0 ? Math.max(toraM, chartDistance(toda), chartDistance(asda)) : 0;
    const checks = [['tor', tor, tora], ['tod', tod, toda], ['asd', asd, asda]];
    const marker = document.getElementById('tor-marker');
    if (marker) marker.dataset.label = 'TOR';
    let usedRatio = 0;
    let exceeded = false;
    for (const [id, actual, limit] of checks) {
        const distance = chartDistance(actual);
        const ratio = drawRunwayMarker(`${id}-marker`, strip, distance, reference, 1);
        usedRatio = Math.max(usedRatio, ratio);
        if (reference > 0 && distance !== null && exceedsDistanceLimit(distance, limit) === true) exceeded = true;
    }
    drawUsedRunway('takeoff-used-runway', usedRatio, exceeded);
    const label = document.getElementById('tora-label');
    if (label) label.textContent = `TORA: ${toraM > 0 ? Math.round(toraM) : '-'} m`;
}

export function renderLandingChart(ldgDistUp, ldgDistDown, lda) {
    const strip = document.querySelector('#page-landing .runway-strip');
    const up = document.getElementById('ldg-flaps')?.value === 'UP';
    const distance = chartDistance(up ? ldgDistUp : ldgDistDown);
    const reference = chartDistance(lda);
    const maxRatio = getRunwayMaxRatio(strip);
    const round = isC56xSelected() ? Math.ceil : Math.round;
    const upRatio = drawRunwayMarker('ldg-dist-marker', strip, up ? distance : null, reference, maxRatio, round);
    const downRatio = drawRunwayMarker('ldg-dist-down-marker', strip, up ? null : distance, reference, maxRatio, round);
    document.getElementById('ldg-dist-marker')?.classList.toggle('near-runway-end', upRatio >= 0.9);
    document.getElementById('ldg-dist-down-marker')?.classList.toggle('near-runway-end', downRatio >= 0.9);
    drawUsedRunway('landing-used-runway', Math.max(upRatio, downRatio),
        reference > 0 && distance !== null && distance > reference);
    const label = document.getElementById('lda-label');
    if (label) label.textContent = `LDA: ${reference > 0 ? Math.round(reference) : '-'} m`;
}

export function updateClimbCheckCard(actualValue, reqValue) {
    const actualNum = parseFloat(actualValue);
    const reqNum = parseFloat(reqValue);

    const actualSpan = document.getElementById('res-to-oei');
    const reqSpan = document.getElementById('res-to-req');
    const cardContainer = document.getElementById('card-climb-check');
    if (!actualSpan || !reqSpan || !cardContainer) return;
    actualSpan.textContent = Number.isFinite(actualNum) ? actualNum.toFixed(1) + "%" : "-";
    reqSpan.textContent = Number.isFinite(reqNum) ? reqNum.toFixed(1) + "%" : "-";
    if (!Number.isFinite(actualNum) || !Number.isFinite(reqNum)) {
        cardContainer.style.background = "#0d1117";
        cardContainer.style.borderColor = "#30363d";
        return;
    }

    if (reqNum > actualNum) {
        cardContainer.style.background = "#3d1414";
        cardContainer.style.borderColor = "#f85149";
    } else {
        cardContainer.style.background = "rgba(46, 160, 67, 0.12)";
        cardContainer.style.borderColor = "rgba(46, 160, 67, 0.5)";
    }
}

// Use raw numbers for the decision and round only the displayed components.
function renderWindCheckCard(prefix, headwind, crosswind, crosswindLimit) {
    const suffix = prefix === 'ldg' ? '-ldg' : '';
    const card = document.getElementById(`card-wind-check${suffix}`);
    if (!card) return;
    const speedInput = document.getElementById(`${prefix}-wind-spd`);
    const heading = getRunwayHeading(getSelectedAirportRecord(prefix));
    const variable = speedInput?.dataset.variableWind === 'true';
    const assumedDirection = variable ? variableWindDirection(heading) : null;
    if (variable) {
      const components = assumedDirection === null ? null : getRunwayWindComponents(
        { windDir: String(assumedDirection), windSpeed: speedInput.value }, heading);
      headwind = components?.headwindKnots ?? null;
      crosswind = components?.crosswindKnots ?? null;
    }
    const display = (value) => {
        const number = finiteNumber(value);
        if (number !== null) return String(Math.round(number));
        if (typeof value === 'string' && /TW/i.test(value)) {
            return value.replace(/([\d.]+)(?=\s*TW)/i, (_, amount) => String(Math.round(Number(amount))));
        }
        return '-';
    };
    const valueSuffix = prefix === 'ldg' ? '-kpi' : '';
    for (const [id, value] of [['hwtw', headwind], ['xw', crosswind], ['xwlimit', crosswindLimit]]) {
        const element = document.getElementById(`res-${prefix}-${id}${valueSuffix}`);
        if (element) {
            element.textContent = display(value);
            element.style.color = '#fff';
        }
    }
    let state = windLimitStatus(headwind, crosswind, crosswindLimit);
    const enteredWindKnots = finiteNumber(document.getElementById(`${prefix}-wind-spd`)?.value);
    if (enteredWindKnots !== null && enteredWindKnots > 45) {
        state = 'red';
    } else if (state === 'normal') {
        const hw = finiteNumber(headwind);
        const xw = finiteNumber(crosswind);
        const limit = finiteNumber(crosswindLimit);
        if (hw !== null && hw > 0 && xw !== null && limit !== null && xw <= limit) {
            state = 'green';
        }
    }
    const gust = speedInput?.validity.badInput ? null : finiteNumber(speedInput?.dataset.metarGust);
    const direction = variable ? assumedDirection : document.getElementById(`${prefix}-wind-dir`)?.value || '';
    const components = gust === null || direction === null ? null : getRunwayWindComponents({ windDir: String(direction), windSpeed: String(gust) }, heading);
    const gustFails = gust !== null && components && components.headwindKnots !== null && components.crosswindKnots !== null &&
      (gust > 45 || windLimitStatus(components.headwindKnots, components.crosswindKnots, crosswindLimit) === 'red');
    let gustStatus = card.querySelector('[data-gust-status]');
    if (!gustStatus) {
      gustStatus = document.createElement('div');
      gustStatus.dataset.gustStatus = '';
      card.append(gustStatus);
    }
    gustStatus.textContent = gustFails ? 'Gust exceeds limit' : '';
    gustStatus.hidden = !gustFails;
    if (gustFails && state !== 'red') state = 'amber';
    card.style.background = state === 'red' ? '#3d1414'
        : state === 'amber' ? '#3b2e0c'
            : state === 'green' ? 'rgba(46, 160, 67, 0.12)' : '#0d1117';
    card.style.borderColor = state === 'red' ? '#f85149'
        : state === 'amber' ? '#d29922'
            : state === 'green' ? 'rgba(46, 160, 67, 0.5)' : '#30363d';
}

export function updateWindCheckCard(headwind, crosswind, crosswindLimit) {
    renderWindCheckCard('to', headwind, crosswind, crosswindLimit);
}

export function onManualInputChange(inputElement) {
    if (inputElement.value.trim() !== "") {
        inputElement.style.color = "#d29922";
        inputElement.style.borderColor = "#d29922";
        inputElement.style.background = "#221a05";
    } else {
        inputElement.style.color = "#fff";
        inputElement.style.borderColor = "#30363d";
        inputElement.style.background = "#0d1117";
    }
}

export function updateWindCheckCardLdg(headwind, crosswind, crosswindLimit) {
    renderWindCheckCard('ldg', headwind, crosswind, crosswindLimit);
}

//--------------AUTOPOPULATEMETAR_LAND BELOW-----------------
export function parseAndPopulateLandingMetarData(metarText) {
  return populateWeatherFromMetar(metarText, 'ldg');
}
