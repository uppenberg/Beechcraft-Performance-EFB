import { variableWindDirection } from './metar-weather.js';

// Dispatch runway selection operates on evaluator results rather than UI colours.
// Every required check must explicitly report a passing status.
export function dispatchChecksPass(checks) {
  return Array.isArray(checks) && checks.length > 0 && checks.every((check) =>
    check.informational || check.status === 'green' || check.status === 'amber'
  ) && checks.some((check) => !check.informational);
}

function runwayOrder(a, b) {
  return String(a.runway ?? '').localeCompare(String(b.runway ?? '')) ||
    String(a.intersection ?? '').localeCompare(String(b.intersection ?? ''));
}

export function selectDispatchDeparture(candidates) {
  return candidates.filter((candidate) => dispatchChecksPass(candidate.checks) &&
    Number.isFinite(candidate.headwind))
    .sort((a, b) => b.headwind - a.headwind || runwayOrder(a, b))[0] ?? null;
}

export function selectDispatchLanding(candidates) {
  return candidates.filter((candidate) => dispatchChecksPass(candidate.checks) &&
    Number.isFinite(candidate.distance) && candidate.distance >= 0)
    .sort((a, b) => a.distance - b.distance || runwayOrder(a, b))[0] ?? null;
}

// Revision guards prevent a slow update from publishing results for inputs that
// the crew has changed, including when multiple updates overlap.
export function createDispatchCalculationState() {
  let revision = 0;
  let result = null;
  return {
    invalidate() { revision += 1; result = null; },
    beginUpdate() { revision += 1; result = null; return revision; },
    publish(token, value) {
      if (token !== revision) return false;
      result = value;
      return true;
    },
    getResult() { return result; },
  };
}

// The evaluator receives a separate input snapshot for each case. It must not
// read or modify the live Take-off or Landing form.
export async function calculateDispatchLocation(location, runways, evaluate) {
  const selectedRunways = location.runway
    ? runways.filter((runway) => String(runway?.RWY ?? runway) === String(location.runway) &&
      (location.kind !== 'departure' || String(runway?.Intersection || '') === String(location.intersection || '')))
    : runways;
  const evaluateCandidate = async (input, runway) => {
    try { return await evaluate(input, runway); } catch (error) {
      return {
        runway: runway?.RWY ?? runway,
        intersection: runway?.Intersection || '',
        checks: [{ label: 'Calculation', status: 'unavailable', detail: error instanceof Error ? error.message : 'Calculation unavailable' }],
      };
    }
  };
  const evaluateProbable = async (runway) => {
    const winds = location.weather.winds;
    if (!Array.isArray(winds) || !winds.length) return evaluateCandidate({ ...location }, runway);
    const headingValue = runway && typeof runway === 'object'
      ? Object.entries(runway).find(([key]) => key.startsWith('RWYHDG'))?.[1] : null;
    const heading = headingValue === null || headingValue === undefined || String(headingValue).trim() === ''
      ? NaN : Number(headingValue);
    const cases = await Promise.all(winds.map(async (wind) => {
      const weather = { ...location.weather,
        windDir: String((wind.variable ? variableWindDirection(heading) : wind.direction) ?? 0),
        windSpeed: String(wind.speed), windBaseSpeed: String(wind.speed), windGust: String(wind.gust) };
      const result = wind.variable && (!Number.isFinite(heading) || heading < 0 || heading > 360) ? {
        runway: runway?.RWY ?? runway, intersection: runway?.Intersection || '',
        checks: [{ label: 'Wind', status: 'unavailable', detail: 'Runway heading required for variable wind' }],
      } : await evaluateCandidate({ ...location, weather }, runway);
      return { wind, weather, result };
    }));
    const limiting = cases.reduce((worst, current) => {
      const metric = location.kind === 'departure' ? 'headwind' : 'distance';
      if (!Number.isFinite(current.result[metric])) return worst;
      if (!Number.isFinite(worst.result[metric])) return current;
      return (location.kind === 'departure' ? current.result[metric] < worst.result[metric]
        : current.result[metric] > worst.result[metric]) ? current : worst;
    });
    const applicable = cases.map(({ result }) => result);
    return { ...applicable[0], transferWeather: limiting.weather,
      displayChecks: limiting.result.checks,
      selectedWind: limiting.wind,
      transferVariableWind: Boolean(limiting.wind.variable),
      variableWindDirection: winds.some((wind) => wind.variable) ? variableWindDirection(heading) : null,
      headwind: applicable.every((item) => Number.isFinite(item.headwind)) ? Math.min(...applicable.map((item) => item.headwind)) : null,
      distance: applicable.every((item) => Number.isFinite(item.distance)) ? Math.max(...applicable.map((item) => item.distance)) : null,
      checks: cases.flatMap(({ wind, result }) => result.checks.map((entry) => ({ ...entry, label: `${wind.source} ${entry.label}` }))),
    };
  };
  if (location.kind === 'departure') {
    const candidates = await Promise.all(selectedRunways.map(evaluateProbable));
    const selected = selectDispatchDeparture(candidates);
    return { passed: Boolean(selected), probable: selected, probableCandidates: candidates };
  }
  const probable = await Promise.all(selectedRunways.map(evaluateProbable));
  const noWind = await Promise.all(selectedRunways.map((runway) => evaluateCandidate({
    ...location, weather: { ...location.weather, windSpeed: '0', windGust: '0', windBaseSpeed: '0' },
  }, runway)));
  const selectedProbable = selectDispatchLanding(probable);
  const selectedNoWind = selectDispatchLanding(noWind);
  return { passed: Boolean(selectedProbable && selectedNoWind), probable: selectedProbable, noWind: selectedNoWind,
    probableCandidates: probable, noWindCandidates: noWind };
}

// Services are injected to keep this orchestration independent of both live
// forms and to make an entire update discardable when its inputs change.
export async function updateDispatchCalculations(state, locations, services) {
  const token = state.beginUpdate();
  const snapshot = locations.map((location) => ({
    ...location,
    weather: { ...location.weather },
    setup: { ...location.setup },
    icao: String(location.icao ?? '').trim().toUpperCase(),
  }));
  const results = await Promise.all(snapshot.map(async (location, index) => {
    if (!location.icao) return { entered: false, passed: index === 3 };
    try {
      if (!/^[A-Z0-9]{4}$/.test(location.icao)) throw new Error('Enter a valid ICAO.');
      if (location.invalidMass) throw new Error('Enter a mass within the aircraft range.');
      if (location.invalidRcc) throw new Error('Select an RCC runway condition code.');
      if (location.scheduleError) throw new Error(location.scheduleError);
      const runways = services.getRunways(location.icao, location.kind);
      if (!runways.length) throw new Error('Airport or runway data unavailable.');
      const weather = location.useMetar || location.useTaf
        ? await services.fetchWeather(location.icao, location.weather, location, snapshot)
        : location.weather;
      const evaluated = await calculateDispatchLocation({ ...location, weather }, runways, services.evaluate);
      return { entered: true, weather: { ...weather }, ...evaluated };
    } catch (error) {
      return { entered: true, passed: false, error: error instanceof Error ? error.message : 'Calculation unavailable.',
        ...(error?.weather ? { weather: error.weather } : {}) };
    }
  }));
  const value = { locations: snapshot, results, passed: results.length === 4 && results.every((result) => result.passed) };
  return state.publish(token, value) ? value : null;
}

// Presets contain airport codes and UTC times, never weather or results.
export const DISPATCH_PRESETS_KEY = 'dispatch_presets_v1';

const airportFields = ['departure', 'destination', 'alternate1', 'alternate2'];
const timeFields = ['etd', 'etaDestination', 'etaAlternate1', 'etaAlternate2'];
const triptimeFields = ['destinationTriptime', 'alternate1Triptime', 'alternate2Triptime'];

export function normalizeDispatchPreset(value) {
  const preset = { name: String(value.name ?? '').trim().toUpperCase() };
  for (const field of airportFields) {
    preset[field] = String(value[field] ?? '').trim().toUpperCase();
  }
  for (const field of timeFields) preset[field] = String(value[field] ?? '').trim();
  for (const field of triptimeFields) {
    const triptime = String(value[field] ?? '').trim();
    if (triptime) preset[field] = triptime;
  }
  return preset;
}

export function validateDispatchPreset(value, airportExists) {
  const preset = normalizeDispatchPreset(value);
  if (!preset.name) throw new Error('Enter a preset name.');
  for (const field of airportFields) {
    const icao = preset[field];
    if (!icao && field === 'alternate2') continue;
    if (!/^[A-Z0-9]{4}$/.test(icao) || !airportExists(icao)) {
      throw new Error(`Airport data is required for ${field === 'alternate1' ? 'Alternate 1' : field === 'alternate2' ? 'Alternate 2' : field}.`);
    }
  }
  for (const field of timeFields) {
    if (preset[field] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preset[field])) {
      throw new Error('Enter valid UTC times.');
    }
  }
  for (const field of triptimeFields) {
    if (preset[field] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preset[field])) {
      throw new Error('Enter valid trip times in HH:MM format.');
    }
  }
  return preset;
}

export function addDispatchTriptime(time, triptime = '01:00') {
  const pattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const start = String(time || '').match(pattern);
  const duration = String(triptime || '').match(pattern);
  if (!start || !duration) return '';
  const minutes = (Number(start[1]) * 60 + Number(start[2]) + Number(duration[1]) * 60 + Number(duration[2])) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function dispatchTimeDifference(start, end) {
  const toMinutes = (time) => {
    const match = String(time || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const from = toMinutes(start);
  const to = toMinutes(end);
  if (from === null || to === null) return '';
  const minutes = (to - from + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function resolveDispatchPresetTimes(value, defaultEtd) {
  const preset = normalizeDispatchPreset(value);
  const etd = preset.etd || defaultEtd;
  const triptimes = triptimeFields.map((field) => preset[field] || '01:00');
  const destination = preset.etaDestination || addDispatchTriptime(etd, triptimes[0]);
  const times = [etd, destination, preset.etaAlternate1 || addDispatchTriptime(destination, triptimes[1]),
    preset.etaAlternate2 || addDispatchTriptime(destination, triptimes[2])];
  // An explicit ETA wins on load; retain its interval when the starting time changes.
  for (let index = 1; index < times.length; index += 1) {
    if (preset[timeFields[index]]) triptimes[index - 1] = dispatchTimeDifference(times[index === 1 ? 0 : 1], times[index]);
  }
  return { times, triptimes, automatic: [false, true, true, true] };
}

export function readDispatchPresets(storage) {
  const value = storage.getItem(DISPATCH_PRESETS_KEY);
  if (value === null) return [];
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error('Saved Dispatch presets could not be read.');
  return parsed.map(normalizeDispatchPreset);
}

// originalName identifies an edit or explicit overwrite; omitting it creates a
// new preset. Failed storage writes throw without modifying the caller's data.
export function saveDispatchPreset(storage, value, airportExists, originalName = null) {
  const preset = validateDispatchPreset(value, airportExists);
  const presets = readDispatchPresets(storage);
  const original = originalName === null ? null : String(originalName).trim().toUpperCase();
  const index = original === null ? -1 : presets.findIndex((item) => item.name === original);
  if (original !== null && index < 0) throw new Error('The preset no longer exists.');
  if (presets.some((item, i) => item.name === preset.name && i !== index)) {
    throw new Error('A preset with that name already exists.');
  }
  if (index < 0) presets.push(preset);
  else presets[index] = preset;
  storage.setItem(DISPATCH_PRESETS_KEY, JSON.stringify(presets));
  return presets;
}

export function deleteDispatchPreset(storage, name) {
  const key = String(name).trim().toUpperCase();
  const presets = readDispatchPresets(storage).filter((preset) => preset.name !== key);
  storage.setItem(DISPATCH_PRESETS_KEY, JSON.stringify(presets));
  return presets;
}

// TAF periods and change groups follow the same model as Aviation-briefing:
// FM and completed BECMG groups replace the prevailing wind; an active
// BECMG, TEMPO or PROB group adds another possible wind at the selected time.
function utcCandidates(reference, day, hour, minute = 0) {
  if (day < 1 || day > 31 || hour < 0 || hour > 24 || minute < 0 || minute > 59 || (hour === 24 && minute)) return [];
  return [-1, 0, 1, 2].map((offset) => {
    const base = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() + offset, day));
    if (base.getUTCDate() !== day) return null;
    return new Date(base.getTime() + (hour * 60 + minute) * 60000);
  }).filter(Boolean);
}

function tafInterval(reference, parts, target = null) {
  const [startDay, startHour, endDay, endHour] = parts;
  const candidates = [];
  for (const start of utcCandidates(reference, startDay, startHour)) {
    const end = utcCandidates(start, endDay, endHour).filter((value) => value > start && value - start <= 48 * 3600000)
      .sort((a, b) => a - b)[0];
    if (end && (!target || (target >= start && target < end))) candidates.push({ start, end });
  }
  return candidates.sort((a, b) => Math.abs(a.start - reference) - Math.abs(b.start - reference))[0] || null;
}

export function resolveDispatchForecastTime(time, flightDate) {
  const parse = (value) => {
    const match = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const selectedMinutes = parse(time);
  const day = flightDate instanceof Date && Number.isFinite(flightDate.getTime())
    ? flightDate.toISOString().slice(0, 10) : flightDate;
  if (selectedMinutes === null || !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  date.setUTCMinutes(selectedMinutes);
  return date;
}

export function addDispatchDateTime(flightDate, time, triptime) {
  const start = resolveDispatchForecastTime(time, flightDate);
  const duration = String(triptime || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!start || !duration) return null;
  start.setUTCMinutes(start.getUTCMinutes() + Number(duration[1]) * 60 + Number(duration[2]));
  const iso = start.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

function tafWind(text, source) {
  const match = text.match(/(?:^|\s)(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)(?=\s|$)/i);
  if (!match) return null;
  if (match[4].toUpperCase() !== 'KT') throw new Error('TAF wind is not in knots; enter weather manually.');
  const variable = match[1].toUpperCase() === 'VRB';
  const direction = variable ? null : Number(match[1]);
  if (direction !== null && direction > 360) throw new Error('TAF wind direction is invalid.');
  const speed = Number(match[2]);
  return { direction, speed, gust: match[3] ? Number(match[3]) : speed, variable, source, raw: match[0].trim() };
}

export function latestTafReport(text, icao, now = new Date()) {
  const lines = String(text || '').replace(/=\s*(?=\S)/g, '=\n').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const bulletins = [];
  const requestedIcao = String(icao).trim().toUpperCase();
  for (const line of lines) {
    const station = line.match(/^(?:(?:AMD|COR|RTD)\s+)?([A-Z]{4})(?:\s|$)/i);
    const weatherGroup = /^(?:VCSH|VCTS|(?:VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS){1,3})$/i;
    const header = Boolean(station && (station[1].toUpperCase() === requestedIcao || !weatherGroup.test(station[1]))) ||
      /^(?:TAF\s+(?:(?:AMD|COR|RTD)\s+)?[A-Z0-9]{4}\b|(?:(?:AMD|COR|RTD)\s+)?[A-Z0-9]{4}\s+\d{6}Z\b)/i.test(line);
    if (header || !bulletins.length || /=\s*$/.test(bulletins[bulletins.length - 1])) bulletins.push(line);
    else bulletins[bulletins.length - 1] += ` ${line}`;
  }
  const reports = bulletins.map((line, index) => {
    const header = line.match(/^(?:TAF\s+)?(?:(?:AMD|COR|RTD)\s+)?([A-Z0-9]{4})\s+(\d{2})(\d{2})(\d{2})Z\b/i);
    if (!header || header[1].toUpperCase() !== String(icao).toUpperCase()) return null;
    const issued = utcCandidates(now, Number(header[2]), Number(header[3]), Number(header[4]))
      .filter((date) => date <= now).sort((a, b) => b - a)[0];
    return issued ? { line, issued: issued.getTime(), index } : null;
  }).filter(Boolean).sort((a, b) => b.issued - a.issued || b.index - a.index);
  const malformedIndex = bulletins.findLastIndex((line) => {
    const station = line.match(/^(?:TAF\s+)?(?:(?:AMD|COR|RTD)\s+)?([A-Z0-9]{4})\b/i);
    return station && station[1].toUpperCase() === String(icao).toUpperCase() &&
      !/^(?:TAF\s+)?(?:(?:AMD|COR|RTD)\s+)?[A-Z0-9]{4}\s+\d{6}Z\b/i.test(line);
  });
  if (malformedIndex >= 0 && (!reports.length || malformedIndex > reports[0].index)) {
    throw new Error('Latest TAF header is invalid. Enter weather manually.');
  }
  if (!reports.length) throw new Error('TAF unavailable for this airport. Enter weather manually.');
  return reports[0].line;
}

export function parseTafAtTime(raw, icao, target, now = new Date()) {
  const text = String(raw || '').trim().replace(/=+$/, '').replace(/\s+/g, ' ');
  const header = text.match(/^(?:TAF\s+)?(?:(?:AMD|COR|RTD)\s+)?([A-Z0-9]{4})\s+(\d{2})(\d{2})(\d{2})Z\s+(\d{2})(\d{2})\/(\d{2})(\d{2})\b/i);
  if (!header || header[1].toUpperCase() !== String(icao).toUpperCase()) throw new Error('TAF station or header is invalid.');
  if (!(target instanceof Date) || !Number.isFinite(target.getTime())) throw new Error('Enter a valid ETD and ETA in UTC.');
  const issued = utcCandidates(now, Number(header[2]), Number(header[3]), Number(header[4]))
    .filter((date) => date <= now).sort((a, b) => b - a)[0];
  if (!issued || now - issued > 48 * 3600000) throw new Error('TAF issue time is invalid or too old.');
  const validity = tafInterval(issued, header.slice(5, 9).map(Number));
  if (!validity || issued > validity.end) throw new Error('TAF validity period is invalid.');
  if (target < validity.start || target >= validity.end || validity.end <= now) {
    const format = (date) => `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    throw new Error(`TAF does not cover ${format(target)}. Valid ${format(validity.start)} to ${format(validity.end)}.`);
  }
  if (/\b(?:CNL|NIL|INTER)\b/i.test(text)) throw new Error('TAF is cancelled, unavailable or contains an unsupported change group.');
  const marker = /\b(FM\d{6}|BECMG\s+\d{4}\/\d{4}|TEMPO\s+\d{4}\/\d{4}|PROB(?:30|40)(?:\s+TEMPO)?\s+\d{4}\/\d{4})\b/g;
  const blocks = [...text.matchAll(marker)].map((match) => ({ index: match.index, marker: match[1] }));
  if (/\b(?:FM\d+|BECMG|TEMPO|PROB\d+)\b/i.test(text.replace(marker, ' '))) {
    throw new Error('TAF contains an unsupported or malformed change group. Enter weather manually.');
  }
  const base = tafWind(text.slice(header[0].length, blocks[0]?.index ?? text.length), 'BASE');
  const baseline = [{ wind: base, effective: validity.start.getTime() }];
  const changes = [];
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    const body = text.slice(block.index + block.marker.length, blocks[index + 1]?.index ?? text.length);
    const fm = block.marker.match(/^FM(\d{2})(\d{2})(\d{2})$/);
    const source = fm ? 'FM' : block.marker.startsWith('BECMG') ? 'BECMG' : block.marker.startsWith('PROB') ? 'PROB' : 'TEMPO';
    const wind = tafWind(body, source);
    if (fm) {
      const start = utcCandidates(validity.start, Number(fm[1]), Number(fm[2]), Number(fm[3]))
        .find((date) => date >= validity.start && date < validity.end);
      if (!start) throw new Error('TAF change time is invalid.');
      if (target >= start) baseline.push({ wind, effective: start.getTime() });
      continue;
    }
    const range = block.marker.match(/(\d{2})(\d{2})\/(\d{2})(\d{2})/);
    const interval = tafInterval(validity.start, range.slice(1).map(Number));
    if (!interval || interval.start < validity.start || interval.end > validity.end) throw new Error('TAF change period is invalid.');
    if (source === 'BECMG' && wind && target >= interval.end) baseline.push({ wind, effective: interval.end.getTime() });
    if (wind && target >= interval.start && target < interval.end) changes.push(wind);
  }
  baseline.sort((a, b) => b.effective - a.effective);
  if (!baseline[0]?.wind) throw new Error('TAF prevailing wind is unavailable for the selected time.');
  return { raw: text, issuedAt: issued.getTime(), validFrom: validity.start.getTime(), validUntil: validity.end.getTime(),
    winds: [baseline[0].wind, ...changes] };
}
