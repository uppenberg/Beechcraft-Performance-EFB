import { parseCellRef, setWorkbookCellValues, withWorkbookCellValues, getOutputVal, getTakeoffOutput } from './workbook-adapter.js';
export { colLetterToIndex, parseCellRef, setWorkbookCellValues, getOutputVal, getTakeoffOutput } from './workbook-adapter.js';
import { updateLandingOverweightWarning } from './aircraft-ui.js';
import { airportCellValue, getEmergencyReturnRunway, getSelectedAirportRecord, scheduleTakeoffSuggestionRefresh, updateClimbPathLabel } from './airport-ui.js';
import { AIRCRAFT_TYPE_BY_REGISTRATION, AIRPORT_LOOKUP_CELLS_BY_PAGE, AppState, CELL_MAPPING, isC56xSelected } from './app-state.js';
import { renderEngineOutCard, scheduleMaxTakeoffMassUpdate, updateC56xAntiIceOatWarning, updateC56xEngineOutCard, updateC56xTakeoffFieldLength, updateMaxTakeoffMass } from './c56x-ui.js';
import { checkContaminationLogic, exceedsDistanceLimit, renderLandingChart, renderNotCalculatedPhase, renderTakeoffChart, safeSetText, safeSetValue, updateBadgeStatus, updateClimbCheckCard, updateEmergencyReturnCard, updateLandingVrefCard, updateRunwayExceedanceCard, updateTakeoffSpeedCard, updateWindCheckCard, updateWindCheckCardLdg } from './results-ui.js';
import { getPerformanceInputIssue, getRunwayWindComponents, hasRequiredTakeoffInputs, isValidWindDirection, readPerformanceInputs } from './performance-inputs.js';
import { setWindMetadata, setLandingTafSource } from './metar-weather.js';


// Workbook cell access and shared calculation outputs

export function updateEngineCellVal(sheetType, fieldKey, value) {
  if (!AppState.hfInstance) return;
  const config = CELL_MAPPING[sheetType];
  if (!config) return;
  const cellRef = config.inputs[fieldKey];
  if (!cellRef) return;

  try {
    const sheetId = AppState.hfInstance.getSheetId(config.sheetName);
    const pos = parseCellRef(cellRef);
    if (!pos) return;

    AppState.hfInstance.setCellContents({ sheet: sheetId, col: pos.col, row: pos.row }, [[value]]);
    refreshOutputs();
  } catch (e) {
    console.error(`Fel vid uppdatering av cell ${fieldKey} på ${sheetType}:`, e);
  }
}

export function updateEngineCellValues(sheetType, values) {
  if (!AppState.hfInstance) return;
  const config = CELL_MAPPING[sheetType];
  if (!config) throw new Error(`Unknown workbook sheet type: ${sheetType}`);

  const sheetId = AppState.hfInstance.getSheetId(config.sheetName);
  const updates = Object.entries(values).map(([fieldKey, value]) => {
    const cellRef = config.inputs[fieldKey];
    const position = cellRef ? parseCellRef(cellRef) : null;
    if (!position) throw new Error(`Invalid workbook input mapping: ${sheetType}.${fieldKey}`);
    return { position, value };
  });
  setWorkbookCellValues(sheetId, updates);
}

export function updateMissedClimbCard(value) {
  const card = document.getElementById('kpi-missed-climb-card');
  const valueElement = document.getElementById('ldg-missed-climb');
  if (!card || !valueElement) return;

  const climbGradient = Number(value);
  if (value === '-' || !Number.isFinite(climbGradient)) {
    valueElement.textContent = '-- %';
    card.style.background = '#0d1117';
    card.style.borderColor = '#30363d';
    return;
  }

  valueElement.textContent = `${climbGradient.toFixed(1)} %`;
  const isBelowMinimum = climbGradient < 2.5;
  card.style.background = isBelowMinimum ? '#3d1414' : 'rgba(46, 160, 67, 0.12)';
  card.style.borderColor = isBelowMinimum ? '#f85149' : 'rgba(46, 160, 67, 0.5)';
}

export function updateC56xLandingClimbCard(approachGradient, landingGradient) {
  const card = document.getElementById('kpi-missed-climb-card');
  if (!card) return;

  const rows = [
    { id: 'ldg-approach-climb', resultId: 'res-ldg-approach-climb', value: approachGradient, minimum: C56X_MIN_APPROACH_CLIMB_GRADIENT_PERCENT },
    { id: 'ldg-landing-climb', resultId: 'res-ldg-landing-climb', value: landingGradient, minimum: C56X_MIN_LANDING_CLIMB_GRADIENT_PERCENT },
  ];
  let isBelowMinimum = false;
  let allAvailable = true;
  rows.forEach(({ id, resultId, value, minimum }) => {
    const available = Number.isFinite(value);
    const below = available && value < minimum;
    isBelowMinimum = isBelowMinimum || below;
    allAvailable = allAvailable && available;
    const text = available ? `${value.toFixed(1)} %` : '-- %';
    [id, resultId].forEach((elementId) => {
      const element = document.getElementById(elementId);
      if (!element) return;
      element.textContent = text;
      element.style.color = below ? '#ff7b72' : '#fff';
    });
  });
  card.style.background = isBelowMinimum ? '#3d1414'
    : allAvailable ? 'rgba(46, 160, 67, 0.12)' : '#0d1117';
  card.style.borderColor = isBelowMinimum ? '#f85149'
    : allAvailable ? 'rgba(46, 160, 67, 0.5)' : '#30363d';
}

export function updateC56xLanding() {
  updateC56xAntiIceOatWarning('ldg');
  if (!isC56xSelected() || typeof getC56xLandingPerformance !== 'function') return;

  const inputs = readPerformanceInputs(document).landing;
  const readNumber = (raw) => raw.trim() === '' ? NaN : Number(raw);
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  const formatDistance = (distanceFt) => {
    const feet = Math.ceil(distanceFt);
    const metres = Math.ceil(distanceFt * 0.3048);
    return `${feet.toLocaleString('en-US')} ft (${metres.toLocaleString('en-US')} m)`;
  };
  const weightLb = readNumber(inputs.mass);
  const antiIce = inputs.antiIce || 'OFF';
  const reverserStatus = inputs.reversers || 'AVAILABLE';
  const runwayConditionCode = inputs.rwcc;

  updateLandingOverweightWarning();

  const airport = getSelectedAirportRecord('ldg');
  const fieldElevationFt = airportCellValue(airport?.['RWY Elev [ft] (B6)']);
  const runwayHeadingDeg = airportCellValue(airport?.['RWYHDG [°](H6)']);
  const runwaySlopePercent = airportCellValue(airport?.['Slope [%](G6)']);
  const ldaM = airportCellValue(airport?.['LDA [m](F6)']);
  const qnhHpa = readNumber(inputs.qnh);
  const oatC = readNumber(inputs.oat);
  const { headwindKnots, crosswindKnots } = getRunwayWindComponents(inputs, runwayHeadingDeg);
  const crosswindLimitKnots = maxXwindByRCC.find(
    (entry) => entry.code === runwayConditionCode
  )?.max_XW ?? null;
  const formatKnots = (value) => Number.isFinite(value) ? String(Math.round(value)) : '-';
  updateWindCheckCardLdg(
    headwindKnots,
    crosswindKnots,
    crosswindLimitKnots
  );
  if (document.getElementById('ldg-wind-spd')?.dataset.variableWind !== 'true') {
    setText('res-ldg-hwtw-kpi', formatKnots(headwindKnots));
    setText('res-ldg-xw-kpi', formatKnots(crosswindKnots));
    setText('res-ldg-xwlimit-kpi', formatKnots(crosswindLimitKnots));
  }
  setText('res-ldg-lda', Number.isFinite(ldaM) ? String(Math.round(ldaM)) : '-');

  const status = document.getElementById('landing-exceedance-status');
  const distanceCard = document.getElementById('landing-exceedance-card');
  const maxWeightWarning = document.getElementById('ldg-max-weight-warning');
  const setUnavailable = (reason, unavailable = false) => {
    if (status) status.textContent = `${unavailable ? 'Unavailable' : 'Not calculated'}: ${reason}`;
    if (distanceCard) {
      distanceCard.classList.remove('is-exceeded', 'is-within-limits');
      distanceCard.classList.add('is-not-calculated');
    }
    ['res-ldg-afm-distance', 'res-ldg-required-distance', 'res-ldg-max-weight',
      'res-ldg-vref', 'res-ldg-c56x-vref', 'res-ldg-c56x-vapp', 'res-ldg-vref-vapp'].forEach((id) => setText(id, '-'));
    updateLandingVrefCard(null, null);
    setText('res-ldg-factor', '-');
    if (maxWeightWarning) maxWeightWarning.hidden = true;
    updateC56xLandingClimbCard(null, null);
    renderLandingChart(null, null, ldaM);
  };

  if (!airport) {
    setUnavailable('Select an airport and runway');
    return;
  }
  if (![fieldElevationFt, runwaySlopePercent, qnhHpa, oatC, weightLb].every(Number.isFinite) ||
      qnhHpa <= 0 || weightLb <= 0 || headwindKnots === null || getPerformanceInputIssue(inputs)) {
    setUnavailable('Enter QNH, OAT, wind and mass; runway needs elevation, heading and slope');
    return;
  }

  let performance = null;
  try {
    performance = getC56xLandingPerformance({
      qnhHpa,
      fieldElevationFt,
      oatC,
      weightLb,
      headwindKnots,
      runwaySlopePercent,
      runwayConditionCode,
      antiIce,
      reverserStatus,
    });
  } catch (error) {
    console.error('C56X landing calculation failed:', error);
    setUnavailable('Could not calculate landing performance', true);
    return;
  }

  distanceCard?.classList.remove('is-not-calculated');
  const maxLandingWeight = performance.maxLandingWeight;
  const limitingWeightLb = maxLandingWeight.limitingLb;
  setText('res-ldg-max-weight-label', antiIce === 'ON'
    ? 'Max landing weight (lesser of Fig 4-42/4-43):'
    : 'Max landing weight (Fig 4-43):');
  setText('res-ldg-max-weight', Number.isFinite(limitingWeightLb)
    ? `${Math.round(limitingWeightLb).toLocaleString('en-US')} lb` +
      (antiIce === 'ON'
        ? ` (4-42: ${Number.isFinite(maxLandingWeight.figure442Lb) ? Math.round(maxLandingWeight.figure442Lb).toLocaleString('en-US') : 'N/A'} / 4-43: ${Number.isFinite(maxLandingWeight.figure443Lb) ? Math.round(maxLandingWeight.figure443Lb).toLocaleString('en-US') : 'N/A'} lb)`
        : '')
    : '-');
  if (maxWeightWarning) {
    const exceedsLimit = Number.isFinite(limitingWeightLb) &&
      weightLb > limitingWeightLb && limitingWeightLb < C56X_MAX_DESIGN_LANDING_WEIGHT_LB;
    maxWeightWarning.hidden = !exceedsLimit;
    if (exceedsLimit) {
      maxWeightWarning.textContent = `Landing mass exceeds the maximum landing weight of ${Math.round(limitingWeightLb).toLocaleString('en-US')} lb allowed by climb or brake energy limits. Burn off fuel prior to landing.`;
    }
    if (antiIce === 'ON' && oatC <= 10 && maxLandingWeight.figure442Missing) {
      maxWeightWarning.hidden = false;
      maxWeightWarning.textContent = 'Figure 4-42 landing weight is unavailable for these altitude/temperature conditions. Do not use the Figure 4-43 limit alone.';
    } else if (!Number.isFinite(maxLandingWeight.figure443Lb)) {
      maxWeightWarning.hidden = false;
      maxWeightWarning.textContent = 'Figure 4-43 brake-energy landing weight is unavailable for these conditions. A maximum landing weight cannot be confirmed.';
    }
  }

  updateC56xLandingClimbCard(performance.approachClimbGradient, performance.landingClimbGradient);
  const formatLandingSpeed = (value) => Number.isFinite(value)
    ? `${Math.round(value)}`
    : '-';
  const vref = formatLandingSpeed(performance.vref);
  const vapp = formatLandingSpeed(performance.vapp);
  setText('res-ldg-vref', vref === '-' ? '-' : `${vref} KIAS`);
  setText('res-ldg-c56x-vref', vref === '-' ? '-' : `${vref} KIAS`);
  setText('res-ldg-c56x-vapp', vapp === '-' ? '-' : `${vapp} KIAS`);
  setText('res-ldg-vref-vapp', vref === '-' || vapp === '-'
    ? 'Outside AFM speed data'
    : `${vref} / ${vapp} KIAS`);
  updateLandingVrefCard(performance.vref, performance.vapp);
  setText('res-ldg-factor', Number.isFinite(performance.factor) ? `x${Number(performance.factor.toFixed(2))}` : '-');

  if (performance.distanceFt === null || performance.requiredDistanceFt === null) {
    const reason = runwaySlopePercent < -2
      ? 'Runway slope below -2% is outside the AFM data'
      : headwindKnots < -10
        ? 'Tailwind above 10 kt is outside the AFM data'
        : 'Conditions are outside the AFM landing data';
    setText('res-ldg-afm-distance', '-');
    setText('res-ldg-required-distance', '-');
    if (status) status.textContent = `Unavailable: ${reason}`;
    if (distanceCard) {
      distanceCard.classList.remove('is-exceeded', 'is-within-limits');
      distanceCard.classList.add('is-not-calculated');
    }
    renderLandingChart(null, null, ldaM);
    return;
  }

  const requiredDistanceM = performance.requiredDistanceFt * 0.3048;
  setText('res-ldg-afm-distance', formatDistance(performance.distanceFt));
  setText('res-ldg-required-distance', formatDistance(performance.requiredDistanceFt));
  const exceeded = exceedsDistanceLimit(requiredDistanceM, ldaM);
  if (status) {
    status.textContent = `LD ${Math.ceil(requiredDistanceM).toLocaleString('en-US')} m · ` +
      (exceeded === null ? 'LDA unavailable' : exceeded ? 'Exceeds LDA' : 'Within limits');
  }
  if (distanceCard) {
    distanceCard.classList.toggle('is-exceeded', exceeded === true);
    distanceCard.classList.toggle('is-within-limits', exceeded === false);
  }
  renderLandingChart(requiredDistanceM, requiredDistanceM, ldaM);
}

function updateTakeoffInput(field, value) {
  if (isC56xSelected()) {
    updateMaxTakeoffMass();
    updateC56xTakeoffFieldLength();
    return;
  }
  updateEngineCellVal('takeoff', field, value);
}

export function handleTakeoffMass(val) {
  const span = document.getElementById('to-mass-val');
  if (span) span.innerText = val;
  updateTakeoffInput('mass', Number(val));
}

export function handleLandingMass(val) {
  const span = document.getElementById('ldg-mass-val');
  if (span) span.innerText = val;
  updateEngineCellVal('landing', 'mass', Number(val));
  updateLandingOverweightWarning();
  if (isC56xSelected()) updateC56xLanding();
}

export function handleTakeoffFlaps(val) {
  updateTakeoffInput('flaps', val);
}

export function handleTakeoffAntiIce(val) {
  updateTakeoffInput('antiIce', val);
}

export function handleTakeoffReversers(val) {
  if (isC56xSelected()) {
    updateMaxTakeoffMass();
    updateC56xTakeoffFieldLength();
  }
}

export function isC56xDeiceFluidApplied() {
  return document.getElementById('to-deice')?.value === 'YES';
}

export function handleTakeoffDeice() {
  if (isC56xSelected()) {
    updateMaxTakeoffMass();
    updateC56xTakeoffFieldLength();
  }
}

export function handleTakeoffRwcc(val) {
  updateTakeoffInput('rwcc', val);
}

export function handleLandingFlaps() { refreshOutputs(); }

export function handleLandingAntiIce() {
  if (isC56xSelected()) updateC56xLanding();
}

export function handleLandingReversers() {
  if (isC56xSelected()) updateC56xLanding();
}

export function handleLandingRwcc(val) {
  updateEngineCellVal('landing', 'rwcc', val);
  if (isC56xSelected()) updateC56xLanding();
}

export function handleWeather(sheetType, param, val) {
  updateEngineCellVal(sheetType, param, val === "" ? "" : Number(val));
}

export function handleWeatherOverride(sheetType, paramOverrideKey, val) {
  updateEngineCellVal(sheetType, paramOverrideKey, val === "" ? "" : Number(val));
}

// Ny funktion för manuell väderinmatning med amber-styling
export function handleManualWeatherInput(sheetType, paramKey, inputElement) {
    if (paramKey === 'windDir' && inputElement.validity.badInput) {
      renderNotCalculatedPhase(sheetType, 'Enter a valid wind direction.');
      return;
    }
    if (paramKey === 'windDir' && inputElement.value && !isValidWindDirection(inputElement.value)) {
      if (document.activeElement === inputElement) inputElement.reportValidity();
      inputElement.value = inputElement.dataset.lastValidValue ?? '';
      refreshOutputs();
      return;
    }
    const val = inputElement.value;
    if (paramKey === 'windDir') inputElement.dataset.lastValidValue = val;

    if (paramKey === 'windSpeed') {
      // Number inputs can temporarily report an empty value while the user types
      // a minus sign. Keep the previous calculation until the entry is complete.
      if (inputElement.validity.badInput) {
        if (isC56xSelected()) {
          (sheetType === 'takeoff' ? updateC56xTakeoffFieldLength : updateC56xLanding)();
        } else renderNotCalculatedPhase(sheetType, 'Enter a valid wind speed.');
        return;
      }

      if (val.trim() !== '' && Number(val) < 0) {
        inputElement.value = inputElement.dataset.lastValidValue ?? '';
        inputElement.setAttribute('aria-invalid', 'true');
        inputElement.title = 'Wind speed must be zero or greater.';
        inputElement.style.borderColor = '#f85149';
        inputElement.style.background = '#2a1010';
        refreshOutputs();
        return;
      }

      inputElement.dataset.lastValidValue = val;
      inputElement.removeAttribute('aria-invalid');
      if (inputElement.title === 'Wind speed must be zero or greater.') {
        inputElement.removeAttribute('title');
      }
    }

    if (paramKey === 'windDir' || paramKey === 'windSpeed') {
      if (sheetType === 'landing') setLandingTafSource();
      setWindMetadata(sheetType === 'takeoff' ? 'to' : 'ldg');
      const status = document.getElementById(`${sheetType === 'takeoff' ? 'to' : 'ldg'}-metar-weather-status`);
      if (status?.dataset.kind === 'variable-wind') { status.textContent = ''; status.hidden = true; delete status.dataset.kind; }
    }

    if (val.trim() !== "") {
        inputElement.style.color = "#d29922";
        inputElement.style.borderColor = "#d29922";
        inputElement.style.background = "#221a05";
    } else {
        inputElement.style.color = "#fff";
        inputElement.style.borderColor = "#30363d";
        inputElement.style.background = "#0d1117";
    }

    updateEngineCellVal(sheetType, paramKey, val === "" ? "" : Number(val));
    if (sheetType === 'takeoff' &&
        isC56xSelected()) {
      updateMaxTakeoffMass();
      updateC56xTakeoffFieldLength();
    }
    if (sheetType === 'landing' && isC56xSelected()) updateC56xLanding();
}

function updateWorkbookEmergencyReturn() {
  const runway = getEmergencyReturnRunway();
  const { takeoff, registration } = readPerformanceInputs(document);
  if (!runway || !hasRequiredTakeoffInputs(takeoff) ||
      (AIRCRAFT_TYPE_BY_REGISTRATION[registration] === 'B190' && !takeoff.technique)) {
    updateEmergencyReturnCard([], null);
    return;
  }

  const { sheetName, outputs } = CELL_MAPPING.takeoff;
  const { to } = AIRPORT_LOOKUP_CELLS_BY_PAGE;
  const runwayInputs = new Map();
  for (const field of ['RWY Elev [ft] (B6)', 'RWYHDG [°](H6)', 'Slope [%](G6)']) {
    const value = airportCellValue(runway[field]);
    if (!Number.isFinite(value)) {
      updateEmergencyReturnCard([], null);
      return;
    }
    if (value !== getOutputVal(sheetName, to[field], false)) runwayInputs.set(to[field], value);
  }

  // The emergency-return formulas reference the takeoff sheet's runway cells.
  // Read them at the landing threshold, then restore the selected departure intersection.
  const readOptions = () => [
    { label: 'UP', vref: getOutputVal(sheetName, outputs.emUpVref, false), distance: getOutputVal(sheetName, outputs.emUpDist, false) },
    { label: 'DN', vref: getOutputVal(sheetName, outputs.emDownVref, false), distance: getOutputVal(sheetName, outputs.emDownDist, false) },
  ];
  try {
    const options = withWorkbookCellValues(AppState.hfInstance.getSheetId(sheetName), runwayInputs, readOptions);
    updateEmergencyReturnCard(options, airportCellValue(runway['LDA [m](F6)']));
  } catch (error) {
    console.error('Could not calculate emergency return on the departure runway:', error);
    updateEmergencyReturnCard([], null);
  }
}

export function refreshOutputs() {
  if (!AppState.hfInstance) {
    if (isC56xSelected()) {
      updateMaxTakeoffMass();
      updateC56xTakeoffFieldLength();
      updateC56xLanding();
    }
    return;
  }
  const to = CELL_MAPPING.takeoff;
  const ldg = CELL_MAPPING.landing;

  const v1Val = getTakeoffOutput('v1');
  safeSetText('check-v1-val', v1Val);

  updateBadgeStatus('badge-v1', v1Val, v1Val);

  const escapeVal = getOutputVal(to.sheetName, to.outputs.escapeRoute);
  if (isC56xSelected()) {
    updateC56xEngineOutCard(getSelectedAirportRecord('to'));
  } else {
    renderEngineOutCard(escapeVal);
  }

  const torVal = getTakeoffOutput('tor', false);
  const toraVal = getOutputVal(to.sheetName, to.outputs.tora, false);
  const distanceExceeded = exceedsDistanceLimit(torVal, toraVal);
  const contaminationOk = distanceExceeded === false ? checkContaminationLogic() : null;
  const massCheck = distanceExceeded === true || contaminationOk === false ? false
    : distanceExceeded === false && contaminationOk === true ? true : null;
  updateBadgeStatus('badge-mass-limit', massCheck === null ? null : (massCheck ? 0 : 1), 0);
const hwTwValue = getOutputVal(to.sheetName, to.outputs.hwTw, false);
const xwValue = getOutputVal(to.sheetName, to.outputs.xw, false);
const xwLimitValue = getOutputVal(to.sheetName, to.outputs.xwLimit, false);
// Hämta värden för landning (anpassa efter dina egna output-nycklar i ldg)
const ldgHwTw = getOutputVal(ldg.sheetName, ldg.outputs.hwTw, false);
const ldgXw = getOutputVal(ldg.sheetName, ldg.outputs.xw, false);
const ldgXwLimit = getOutputVal(ldg.sheetName, ldg.outputs.xwLimit, false);

  // Kör vindkontrollen för landning
  updateWindCheckCardLdg(ldgHwTw, ldgXw, ldgXwLimit);
if (document.getElementById('ldg-wind-spd')?.dataset.variableWind !== 'true') {
  safeSetText('res-ldg-hwtw-kpi', getOutputVal(ldg.sheetName, ldg.outputs.hwTw));
  safeSetText('res-ldg-xw-kpi', getOutputVal(ldg.sheetName, ldg.outputs.xw));
  safeSetText('res-ldg-xwlimit-kpi', getOutputVal(ldg.sheetName, ldg.outputs.xwLimit));
}

updateWindCheckCard(hwTwValue, xwValue, xwLimitValue);
  if (document.activeElement?.id !== 'to-wind-dir') safeSetValue('to-wind-dir', getOutputVal(to.sheetName, to.inputs.windDir, false));
  if (document.activeElement?.id !== 'to-wind-spd') safeSetValue('to-wind-spd', getOutputVal(to.sheetName, to.inputs.windSpeed, false));
  if (document.activeElement?.id !== 'to-oat') {
    safeSetValue('to-oat', getOutputVal(to.sheetName, to.inputs.oat, false));
  }
  if (document.activeElement?.id !== 'to-qnh') safeSetValue('to-qnh', getOutputVal(to.sheetName, to.inputs.qnh, false));

  safeSetText('res-to-v1', getTakeoffOutput('v1'));
  safeSetText('res-to-vr', getTakeoffOutput('vr'));
  safeSetText('res-to-v2', getTakeoffOutput('v2'));
  updateTakeoffSpeedCard(
    getTakeoffOutput('v1', false),
    getTakeoffOutput('vr', false),
    getTakeoffOutput('v2', false)
  );
  safeSetText('res-to-tod', getTakeoffOutput('tod'));
  safeSetText('res-to-asd', getTakeoffOutput('asd'));
  safeSetText('res-to-tora', getOutputVal(to.sheetName, to.outputs.tora));
  safeSetText('res-to-asda', getOutputVal(to.sheetName, to.outputs.asda));
  safeSetText('res-to-tor', getTakeoffOutput('tor'));
  safeSetText('res-to-g19', getOutputVal(to.sheetName, to.outputs.req_climb_grad_to));
  updateWorkbookEmergencyReturn();
  safeSetText('res-to-escape', getOutputVal(to.sheetName, to.outputs.escapeRoute));

  // Climb OEI vs Req med 1 decimal och röd varning om req > oei
  const reqVal = getTakeoffOutput('climbGrad', false);
  const oeiVal = getOutputVal(to.sheetName, to.outputs.req_climb_grad_to, false);
  updateClimbCheckCard(reqVal, oeiVal);
  updateClimbPathLabel(null);

  safeSetText('check-tor-val', getTakeoffOutput('tor'));
  safeSetText('check-tora-val', getOutputVal(to.sheetName, to.outputs.tora));
  safeSetText('check-asd-val', getTakeoffOutput('asd'));
  safeSetText('check-asda-val', getOutputVal(to.sheetName, to.outputs.asda));
  safeSetText('check-tod-val', getTakeoffOutput('tod'));
  safeSetText('check-toda-val-alt', getOutputVal(to.sheetName, to.outputs.toda)); // Hämtar cell C21 (toda)
  safeSetText('check-v1-val', getTakeoffOutput('v1'));

  updateBadgeStatus('badge-tor', getTakeoffOutput('tor', false), getOutputVal(to.sheetName, to.outputs.tora, false));
  updateBadgeStatus('badge-asd', getTakeoffOutput('asd', false), getOutputVal(to.sheetName, to.outputs.asda, false));
  updateBadgeStatus('badge-tod', getTakeoffOutput('tod', false), getOutputVal(to.sheetName, to.outputs.toda, false));

  updateRunwayExceedanceCard('takeoff-exceedance-card', 'takeoff-exceedance-status', [
    { label: 'TOR', distance: getTakeoffOutput('tor', false), limit: getOutputVal(to.sheetName, to.outputs.tora, false) },
    { label: 'TOD', distance: getTakeoffOutput('tod', false), limit: getOutputVal(to.sheetName, to.outputs.toda, false) },
    { label: 'ASD', distance: getTakeoffOutput('asd', false), limit: getOutputVal(to.sheetName, to.outputs.asda, false) },
  ]);

  safeSetText('res-ldg-lda', getOutputVal(ldg.sheetName, ldg.outputs.lda));
  safeSetText('res-ldg-missed', getOutputVal(ldg.sheetName, ldg.outputs.missedClimb));
  const missedClimbValue = getOutputVal(ldg.sheetName, ldg.outputs.missedClimb, false);
  updateMissedClimbCard(missedClimbValue);
  const landingFlaps = document.getElementById('ldg-flaps')?.value || 'DOWN';
  const landingVref = landingFlaps === 'UP'
    ? getOutputVal(ldg.sheetName, ldg.outputs.vrefUp)
    : getOutputVal(ldg.sheetName, ldg.outputs.vrefDown);
  safeSetText('res-ldg-vref', landingVref);
  updateLandingVrefCard(landingVref);
  safeSetText('res-ldg-vref-label', `VREF / FLAPS ${landingFlaps}`);
  safeSetText('res-ldg-vrefup', getOutputVal(ldg.sheetName, ldg.outputs.vrefUp));
  safeSetText('res-ldg-distup', getOutputVal(ldg.sheetName, ldg.outputs.ldgDistUp));
  safeSetText('res-ldg-vrefdown', getOutputVal(ldg.sheetName, ldg.outputs.vrefDown));
  safeSetText('res-ldg-distdown', getOutputVal(ldg.sheetName, ldg.outputs.ldgDistDown));
  const activeLandingDistance = landingFlaps === 'UP'
    ? getOutputVal(ldg.sheetName, ldg.outputs.ldgDistUp, false)
    : getOutputVal(ldg.sheetName, ldg.outputs.ldgDistDown, false);
  updateRunwayExceedanceCard('landing-exceedance-card', 'landing-exceedance-status', [
    { label: 'LD', distance: activeLandingDistance, limit: getOutputVal(ldg.sheetName, ldg.outputs.lda, false) },
  ]);

  renderTakeoffChart(
    getTakeoffOutput('tor', false),
    getTakeoffOutput('tod', false),
    getTakeoffOutput('asd', false),
    getOutputVal(to.sheetName, to.outputs.tora, false),
    getOutputVal(to.sheetName, to.outputs.toda, false),
    getOutputVal(to.sheetName, to.outputs.asda, false)
  );

  renderLandingChart(
    getOutputVal(ldg.sheetName, ldg.outputs.ldgDistUp, false),
    getOutputVal(ldg.sheetName, ldg.outputs.ldgDistDown, false),
    getOutputVal(ldg.sheetName, ldg.outputs.lda, false)
  );
  const inputs = readPerformanceInputs(document);
  const getReadinessIssue = (prefix, phaseInputs) => {
    const airport = getSelectedAirportRecord(prefix);
    if (!airport) {
      return AppState.airportSelection[prefix]?.icao
        ? 'Select a usable runway.'
        : 'Select an airport and runway.';
    }
    if (![airportCellValue(airport['RWY Elev [ft] (B6)']),
      airportCellValue(airport['RWYHDG [°](H6)']),
      airportCellValue(airport['Slope [%](G6)'])].every(Number.isFinite)) {
      return 'Runway performance data is unavailable.';
    }
    return getPerformanceInputIssue(phaseInputs);
  };
  const takeoffIssue = getReadinessIssue('to', inputs.takeoff);
  const landingIssue = getReadinessIssue('ldg', inputs.landing);
  const windForPhase = (prefix, phaseInputs, limit) => {
    const airport = getSelectedAirportRecord(prefix);
    const heading = airportCellValue(airport?.['RWYHDG [°](H6)']);
    const { headwindKnots, crosswindKnots } = getRunwayWindComponents(phaseInputs, heading);
    return { headwind: headwindKnots, crosswind: crosswindKnots, limit: phaseInputs.rwcc ? limit : null };
  };
  if (takeoffIssue) renderNotCalculatedPhase('takeoff', takeoffIssue, windForPhase('to', inputs.takeoff, xwLimitValue));
  else document.getElementById('takeoff-performance-checklist')?.removeAttribute('aria-label');
  if (landingIssue) renderNotCalculatedPhase('landing', landingIssue, windForPhase('ldg', inputs.landing, ldgXwLimit));
  scheduleTakeoffSuggestionRefresh();
  scheduleMaxTakeoffMassUpdate();
}
