import { isValidQnh } from './performance-inputs.js';

const METAR_WEATHER = (() => {
  'use strict';

  const WIND_REGEX = /\b(?<direction>VRB|\d{3})(?<speed>\d{2,3})(?:G(?<gust>\d{2,3}))?(?<unit>KT|MPS)\b/i;
  const METERS_PER_SECOND_TO_KNOTS = 1.94384;
  const TEMPERATURE_REGEX = /(?:^|\s)(M?\d{2})\/(?:M?\d{2})?(?=\s|$)/;
  const QNH_REGEX = /\bQ(\d{4})\b/i;
  const ALTIMETER_REGEX = /\bA(\d{4})\b/i;

  function parseWeather(metarText) {
    if (typeof metarText !== 'string') {
      return { windUnit: null, wind: null, values: {} };
    }

    const observation = metarText.split(/\b(?:BECMG|TEMPO|NOSIG|RMK)\b/i)[0];
    const values = {};
    const windMatch = observation.match(WIND_REGEX);
    const windUnit = windMatch?.groups.unit.toUpperCase() || null;
    const wind = windMatch ? parseWind(windMatch.groups) : null;

    // The app's calculator inputs use knots. Keep every field untouched for MPS reports.
    if (windUnit === 'MPS') return { windUnit, wind, values };

    if (wind) {
      values.windDir = wind.directionDegrees ?? 0;
      values.windSpeed = wind.speed;
    }

    const temperatureMatch = observation.match(TEMPERATURE_REGEX);
    if (temperatureMatch) {
      values.oat = parseTemperature(temperatureMatch[1]);
    }

    const qnhMatch = observation.match(QNH_REGEX);
    if (qnhMatch) {
      values.qnh = Number(qnhMatch[1]);
    } else {
      const altimeterMatch = observation.match(ALTIMETER_REGEX);
      if (altimeterMatch) {
        values.qnh = Math.round(Number(altimeterMatch[1]) * 0.338639);
      }
    }

    return { windUnit, wind, values };
  }

  function parseWind(groups) {
    const unit = groups.unit.toUpperCase();
    const speed = Number(groups.speed);
    const direction = groups.direction.toUpperCase();
    const speedKnots = unit === 'MPS'
      ? speed * METERS_PER_SECOND_TO_KNOTS
      : speed;

    return {
      directionDegrees: direction === 'VRB' ? null : Number(direction),
      speed,
      gust: groups.gust ? Number(groups.gust) : null,
      unit,
      speedKnots,
      gustKnots: groups.gust
        ? Number(groups.gust) * (unit === 'MPS' ? METERS_PER_SECOND_TO_KNOTS : 1)
        : null,
    };
  }

  function parseTemperature(value) {
    return value.startsWith('M') ? -Number(value.slice(1)) : Number(value);
  }

  return Object.freeze({ parse: parseWeather });
})();

export const MetarWeather = METAR_WEATHER;

// Application assumption for variable wind limits, not a measured direction.
export function variableWindDirection(heading) {
  if (heading === null || heading === undefined || String(heading).trim() === '') return null;
  const value = Number(heading);
  return Number.isFinite(value) && value >= 0 && value <= 360 ? (value + 135) % 360 : null;
}

export function hasCompleteMetarWeather(parsed) {
  const values = parsed?.values || {};
  return parsed?.windUnit === 'KT' &&
    ['windDir', 'windSpeed', 'oat', 'qnh'].every((key) => Number.isFinite(values[key])) &&
    values.windDir >= 0 && values.windDir <= 360 && values.windSpeed >= 0 && isValidQnh(values.qnh);
}

// Wind metadata accompanies the displayed speed but is not itself a form input.
export function setWindMetadata(prefix, { variable = false, gust = null } = {}) {
  const speed = document.getElementById(`${prefix}-wind-spd`);
  if (!speed) return;
  if (variable) speed.dataset.variableWind = 'true';
  else delete speed.dataset.variableWind;
  if (gust !== null && Number.isFinite(Number(gust))) speed.dataset.metarGust = String(gust);
  else delete speed.dataset.metarGust;
}

export function getWindMetadata(prefix) {
  const speed = document.getElementById(`${prefix}-wind-spd`);
  return { variable: speed?.dataset.variableWind === 'true', gust: speed?.dataset.metarGust ?? null };
}

export function setLandingTafSource(icao = '') {
  const control = document.getElementById('ldg-wind-dir');
  if (!control) return;
  if (icao) control.dataset.tafIcao = icao;
  else delete control.dataset.tafIcao;
  for (const id of ['ldg-wind-dir', 'ldg-wind-spd']) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (!label) continue;
    let badge = label.querySelector('[data-taf-source]');
    if (icao && !badge) {
      badge = document.createElement('small');
      badge.dataset.tafSource = '';
      badge.className = 'dispatch-calculated-badge';
      badge.textContent = 'TAF';
      label.append(' ', badge);
    } else if (!icao && badge) badge.remove();
  }
}
