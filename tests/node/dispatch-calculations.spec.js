const { test, expect } = require('@playwright/test');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('selects only passing runways and ignores informational EM Return', catalog('Runway candidates with green, amber, red, unavailable and informational checks.', 'Only passing candidates are ranked; informational failure is ignored.', 'Verify Dispatch runway gating.'), async () => {
  const { selectDispatchDeparture, selectDispatchLanding } = await import('../../js/dispatch-core.js');
  const candidates = [
    { runway: '01', headwind: 10, distance: 1200, checks: [{ status: 'green' }, { status: 'red', informational: true }] },
    { runway: '02', headwind: 20, distance: 800, checks: [{ status: 'red' }] },
    { runway: '03', headwind: 5, distance: 1000, checks: [{ status: 'amber' }] },
    { runway: '04', headwind: 30, distance: 500, checks: [{ status: 'unavailable' }] },
  ];
  expect(selectDispatchDeparture(candidates).runway).toBe('01');
  expect(selectDispatchLanding(candidates).runway).toBe('03');
  expect(selectDispatchDeparture([{ runway: '05', headwind: 0, checks: [] }])).toBeNull();
});

test('landing requires both wind cases and leaves original weather unchanged', catalog('Two runway candidates under probable and zero-wind conditions.', 'Each case selects its shortest passing runway and both must pass.', 'Verify independent landing cases.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'landing', weather: { windDir: '270', windSpeed: '20' } };
  const runways = ['A', 'B'];
  const evaluate = async (input, runway) => ({
    runway,
    distance: input.weather.windSpeed === '0' ? (runway === 'A' ? 1000 : 900) : (runway === 'A' ? 800 : 1100),
    checks: [{ status: 'green' }],
  });
  const result = await calculateDispatchLocation(location, runways, evaluate);
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('A');
  expect(result.noWind.runway).toBe('B');
  expect(location.weather.windSpeed).toBe('20');
  const failed = await calculateDispatchLocation(location, runways, async (input, runway) => ({
    ...(await evaluate(input, runway)), checks: [{ status: input.weather.windSpeed === '0' ? 'red' : 'green' }],
  }));
  expect(failed.passed).toBe(false);
});

test('a forecast runway must pass every applicable wind and gust', catalog('Two runways with prevailing and temporary wind including gust.', 'A runway failing any forecast scenario is rejected and the worst landing distance is ranked.', 'Prevent selection of a runway that fails a forecast change.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'landing', weather: { windDir: '90', windSpeed: '5', winds: [
    { source: 'BASE', direction: 90, speed: 5, gust: 5 },
    { source: 'TEMPO', direction: 180, speed: 10, gust: 20 },
  ] } };
  const result = await calculateDispatchLocation(location, ['A', 'B'], async (input, runway) => ({
    runway, distance: runway === 'A' ? 800 : 1000 + Number(input.weather.windSpeed),
    checks: [{ label: 'Wind', status: runway === 'A' && input.weather.windSpeed === '20' ? 'red' : 'green' }],
  }));
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('B');
  expect(result.probable.distance).toBe(1020);
  expect(result.probable.checks.map((check) => check.label)).toContain('TEMPO gust Wind');
  expect(result.noWind.runway).toBe('A');
});

test('one unavailable runway does not hide another passing runway', catalog('One evaluator throws and another returns a passing runway.', 'The passing runway is selected and no-wind clears wind and gust.', 'Verify candidate failure isolation.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const seen = [];
  const result = await calculateDispatchLocation({ kind: 'landing', weather: { windSpeed: '20', windGust: '30' } },
    ['broken', 'valid'], async (input, runway) => {
      if (runway === 'broken') throw new Error('Data unavailable');
      seen.push(input.weather);
      return { runway, distance: 1000, checks: [{ status: 'green' }] };
    });
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('valid');
  expect(seen).toEqual([{ windSpeed: '20', windGust: '30' }, { windSpeed: '0', windGust: '0' }]);
  expect(result.probableCandidates[0].checks[0].status).toBe('unavailable');
});

test('invalidated and superseded updates cannot publish results', catalog('Invalidated and overlapping update revision tokens.', 'Only the current token can publish and invalidation clears results.', 'Prevent stale Dispatch publication.'), async () => {
  const { createDispatchCalculationState } = await import('../../js/dispatch-core.js');
  const state = createDispatchCalculationState();
  const first = state.beginUpdate();
  state.invalidate();
  expect(state.publish(first, { passed: true })).toBe(false);
  const second = state.beginUpdate();
  const third = state.beginUpdate();
  expect(state.publish(second, { passed: true })).toBe(false);
  expect(state.publish(third, { passed: true })).toBe(true);
  expect(state.getResult()).toEqual({ passed: true });
  state.invalidate();
  expect(state.getResult()).toBeNull();
});

test('update fetches selected locations, allows an empty second alternate and rejects stale work', catalog('Mixed METAR and manual weather with empty Alternate 2 and a delayed fetch.', 'Only selected locations fetch; stale work is discarded.', 'Verify Dispatch update orchestration.'), async () => {
  const { createDispatchCalculationState, updateDispatchCalculations } = await import('../../js/dispatch-core.js');
  const state = createDispatchCalculationState();
  const locations = ['ESSA', 'ESGG', 'ESMS', ''].map((icao, index) => ({
    icao, kind: index ? 'landing' : 'departure', useMetar: index !== 1,
    weather: { windDir: '90', windSpeed: '5' }, setup: {},
  }));
  const requested = [];
  const services = {
    getRunways: () => ['01'],
    fetchWeather: async (icao) => { requested.push(icao); return { windDir: '20', windSpeed: '8' }; },
    evaluate: async (_location, runway) => ({ runway, headwind: 2, distance: 1000, checks: [{ status: 'green' }] }),
  };
  const result = await updateDispatchCalculations(state, locations, services);
  expect(result.passed).toBe(true);
  expect(requested).toEqual(['ESSA', 'ESMS']);
  expect(result.results[1].weather.windSpeed).toBe('5');
  expect(result.results[3].entered).toBe(false);
  const withAlternate = locations.map((location, index) => index === 3 ? { ...location, icao: 'FAIL' } : location);
  const alternateResult = await updateDispatchCalculations(state, withAlternate, {
    ...services, getRunways: (icao) => icao === 'FAIL' ? [] : ['01'],
  });
  expect(alternateResult.results[3].entered).toBe(true);
  expect(alternateResult.results[3].passed).toBe(false);
  expect(alternateResult.passed).toBe(false);
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const pending = updateDispatchCalculations(state, locations, { ...services, fetchWeather: () => waiting });
  state.invalidate();
  release({ windDir: '20', windSpeed: '8' });
  expect(await pending).toBeNull();
  expect(state.getResult()).toBeNull();
});
