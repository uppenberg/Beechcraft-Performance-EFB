const { test, expect } = require('@playwright/test');

test('METAR weather comes from the observation, including temperature without dew point', { annotation: [
  { type: 'catalog-input', description: 'Observed temperatures with and without dew point, missing observed wind and trend weather.' },
  { type: 'catalog-pass', description: 'Observed temperature and wind are used; trends cannot fill missing observations.' },
  { type: 'catalog-purpose', description: 'Keep observations distinct from forecasts.' },
] }, async () => {
  const { MetarWeather, hasCompleteMetarWeather } = await import('../../js/metar-weather.js');
  for (const [group, temperature] of [['02/', 2], ['M02/', -2], ['02/01', 2]]) {
    const parsed = MetarWeather.parse(`KJFK 141200Z 18010KT 9999 ${group} Q1013 BECMG 27020KT`);
    expect(parsed.values.oat).toBe(temperature);
    expect(parsed.values.windDir).toBe(180);
    expect(hasCompleteMetarWeather(parsed)).toBe(true);
  }
  const missing = MetarWeather.parse('KJFK 141200Z /////KT 9999 Q1013 BECMG 27020KT 02/01');
  expect(hasCompleteMetarWeather(missing)).toBe(false);
  expect(missing.values.windDir).toBeUndefined();
  expect(missing.values.oat).toBeUndefined();
  expect(MetarWeather.parse('KJFK 141200Z 18010KT 9999 02/XX Q1013').values.oat).toBeUndefined();
  for (const [qnh, valid] of [['Q0899', false], ['Q0900', true], ['Q1100', true], ['Q1101', false]]) {
    expect(hasCompleteMetarWeather(MetarWeather.parse(`KJFK 141200Z 18010KT 02/01 ${qnh}`))).toBe(valid);
  }
});
