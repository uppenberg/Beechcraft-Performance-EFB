const { test, expect } = require('@playwright/test');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('selects only passing runways and ignores informational EM Return', catalog('Runway candidates with green, amber, red, unavailable and informational checks.', 'Only passing candidates are ranked; informational failure is ignored.', 'Verify Dispatch runway gating.'), async () => {
  const { selectDispatchDeparture, selectDispatchLanding } = await import('../../js/dispatch-core.js');
  const candidates = [
    { runway: '01', headwind: 10, distance: 1200, lda: 1500, checks: [{ status: 'green' }, { status: 'red', informational: true }] },
    { runway: '02', headwind: 20, distance: 800, lda: 900, checks: [{ status: 'red' }] },
    { runway: '03', headwind: 5, distance: 1000, lda: 2000, checks: [{ status: 'amber' }] },
    { runway: '04', headwind: 30, distance: 500, lda: 800, checks: [{ status: 'unavailable' }] },
  ];
  expect(selectDispatchDeparture(candidates).runway).toBe('01');
  expect(selectDispatchLanding(candidates).runway).toBe('03');
  expect(selectDispatchDeparture([{ runway: '05', headwind: 0, checks: [] }])).toBeNull();
});

test('runway selection handles zero and rejects invalid performance metrics', catalog(
  'Passing runway candidates include zero, negative, and non-finite performance values, ties, and an empty collection.',
  'Zero is accepted as a valid metric, negative or non-finite landing distances are excluded, ties resolve consistently, and empty inputs return no selection.',
  'Verify runway selection boundaries and deterministic tie handling.'), async () => {
  const { selectDispatchDeparture, selectDispatchLanding } = await import('../../js/dispatch-core.js');
  const checks = [{ status: 'green' }];
  const departure = selectDispatchDeparture([
    { runway: '02', intersection: 'B', headwind: 0, checks },
    { runway: '01', intersection: 'A', headwind: 0, checks },
    { runway: '03', headwind: -5, checks },
    { runway: '04', headwind: Number.NaN, checks },
  ]);
  const landing = selectDispatchLanding([
    { runway: '02', distance: 0, lda: 1000, checks },
    { runway: '01', distance: 0, lda: 1000, checks },
    { runway: '03', distance: -1, lda: 500, checks },
    { runway: '04', distance: Number.POSITIVE_INFINITY, lda: 500, checks },
  ]);

  expect(departure).toMatchObject({ runway: '01', intersection: 'A', headwind: 0 });
  expect(landing).toMatchObject({ runway: '01', distance: 0 });
  expect(selectDispatchDeparture([])).toBeNull();
  expect(selectDispatchLanding([])).toBeNull();
  expect(selectDispatchLanding([{ runway: '05', distance: -1, checks }])).toBeNull();
});

test('landing requires both wind cases and leaves original weather unchanged', catalog('Two runway candidates under probable and zero-wind conditions.', 'Each case selects its shortest passing runway and both must pass.', 'Verify independent landing cases.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'landing', weather: { windDir: '270', windSpeed: '20' } };
  const runways = ['A', 'B'];
  const evaluate = async (input, runway) => ({
    runway,
    distance: input.weather.windSpeed === '0' ? (runway === 'A' ? 1000 : 900) : (runway === 'A' ? 800 : 1100),
    lda: runway === 'A' ? 1000 : 1200,
    checks: [{ status: input.weather.windSpeed === '0' && runway === 'A' ? 'red' : 'green' }],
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

test('manual runway selections restrict Dispatch evaluation while auto mode ranks all runways', catalog(
  'Departure candidates with multiple runway and intersection options, followed by a selected runway/intersection.',
  'Auto mode evaluates every candidate; a manual selection evaluates only the requested runway/intersection.',
  'Verify Dispatch runway controls feed the calculation engine.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const runways = [
    { RWY: '01', Intersection: '' },
    { RWY: '01', Intersection: 'B' },
    { RWY: '19', Intersection: '' },
  ];
  const seen = [];
  const evaluate = async (_input, runway) => {
    seen.push(`${runway.RWY}/${runway.Intersection || 'full'}`);
    return { runway: runway.RWY, intersection: runway.Intersection || '', headwind: runway.RWY === '19' ? 20 : 10,
      checks: [{ status: 'green' }] };
  };
  const location = { kind: 'departure', weather: { windDir: '180', windSpeed: '10' } };
  const automatic = await calculateDispatchLocation(location, runways, evaluate);
  expect(automatic.probable.runway).toBe('19');
  expect(seen).toHaveLength(3);
  seen.length = 0;
  const manual = await calculateDispatchLocation({ ...location, runway: '01', intersection: 'B' }, runways, evaluate);
  expect(manual.probable).toMatchObject({ runway: '01', intersection: 'B' });
  expect(seen).toEqual(['01/B']);
});

test('a forecast runway must pass every applicable wind and gust', catalog('Two runways with prevailing and temporary wind including gust.', 'A runway failing any forecast scenario is rejected and the worst landing distance is ranked.', 'Prevent selection of a runway that fails a forecast change.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'landing', weather: { windDir: '90', windSpeed: '5', winds: [
    { source: 'BASE', direction: 90, speed: 5, gust: 5 },
    { source: 'TEMPO', direction: 180, speed: 10, gust: 20 },
  ] } };
  const result = await calculateDispatchLocation(location, ['A', 'B'], async (input, runway) => ({
    runway, lda: runway === 'A' ? 1200 : 1500, distance: runway === 'A' ? 800 : 1000 + Number(input.weather.windSpeed),
    checks: [{ label: 'Wind', status: runway === 'A' && input.weather.windGust === '20' ? 'red' : 'green' }],
  }));
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('B');
  expect(result.probable.distance).toBe(1010);
  expect(result.probable.transferWeather).toMatchObject({ windDir: '180', windSpeed: '10', windGust: '20' });
  expect(result.probable.selectedWind.source).toBe('TEMPO');
  expect(result.probable.displayChecks).toEqual([{ label: 'Wind', status: 'green' }]);
  expect(result.probable.checks.map((check) => check.label)).toContain('TEMPO Wind');
  expect(result.noWind.runway).toBe('A');
});

test('active BECMG retains wind checks even when its distance is no worse', catalog(
  'BASE and BECMG winds with equal or shorter BECMG distances and independently failing winds or gusts.',
  'Every forecast check remains binding, and only the shortest required landing distance among passing runways is selected.',
  'Prevent a shorter-distance forecast from hiding a wind limit failure.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'landing', weather: { winds: [
    { source: 'BASE', direction: 90, speed: 10, gust: 20 },
    { source: 'BECMG', direction: 180, speed: 10, gust: 25 },
  ] } };
  const evaluate = async (input, runway) => ({
    runway, lda: { A: 1000, B: 1100, C: 1200 }[runway],
    distance: input.weather.windDir === '180' && runway === 'B' ? 700 : 800,
    checks: [{ label: 'Wind', status: (runway === 'A' && input.weather.windDir === '180') ||
      (runway === 'B' && input.weather.windGust === '25') ? 'red' : 'green' }],
  });
  const result = await calculateDispatchLocation(location, ['A', 'B', 'C'], evaluate);
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('C');
  expect(result.noWind.runway).toBe('A');
  expect(result.probableCandidates[0].checks).toContainEqual({ label: 'BECMG Wind', status: 'red' });
  expect(result.probableCandidates[1].checks).toContainEqual({ label: 'BECMG Wind', status: 'red' });
  const failed = await calculateDispatchLocation(location, ['A'], evaluate);
  expect(failed.passed).toBe(false);
});

test('one unavailable runway does not hide another passing runway', catalog('One evaluator throws and another returns a passing runway.', 'The passing runway is selected and no-wind clears wind and gust.', 'Verify candidate failure isolation.'), async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const seen = [];
  const result = await calculateDispatchLocation({ kind: 'landing', weather: { windSpeed: '20', windGust: '30' } },
    ['broken', 'valid'], async (input, runway) => {
      if (runway === 'broken') throw new Error('Data unavailable');
      seen.push(input.weather);
      return { runway, distance: 1000, lda: 1200, checks: [{ status: 'green' }] };
    });
  expect(result.passed).toBe(true);
  expect(result.probable.runway).toBe('valid');
  expect(seen).toEqual([{ windSpeed: '20', windGust: '30' }, { windSpeed: '0', windGust: '0', windBaseSpeed: '0' }]);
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
    evaluate: async (_location, runway) => ({ runway, headwind: 2, distance: 1000, lda: 1200, checks: [{ status: 'green' }] }),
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
  expect(alternateResult.results[3].error).toBe('Airport or runway data unavailable.');
  expect(alternateResult.passed).toBe(false);
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const pending = updateDispatchCalculations(state, locations, { ...services, fetchWeather: () => waiting });
  state.invalidate();
  release({ windDir: '20', windSpeed: '8' });
  expect(await pending).toBeNull();
  expect(state.getResult()).toBeNull();
});

test('update normalizes ICAO values and rejects malformed or unavailable locations independently', catalog(
  'Locations include whitespace and lowercase ICAO, malformed Unicode input, invalid mass, missing runways, and a weather service failure.',
  'Valid ICAOs are normalized; each failed location reports an error without blocking other locations or publishing a passing overall result.',
  'Verify Dispatch input boundaries and per-location failure isolation.'), async () => {
  const { createDispatchCalculationState, updateDispatchCalculations } = await import('../../js/dispatch-core.js');
  const state = createDispatchCalculationState();
  const locations = [
    { icao: ' essa ', kind: 'departure', weather: {}, setup: {} },
    { icao: 'ÅSSA', kind: 'landing', weather: {}, setup: {} },
    { icao: 'ESGG', kind: 'landing', invalidMass: true, weather: {}, setup: {} },
    { icao: 'ESMS', kind: 'landing', useMetar: true, weather: {}, setup: {} },
  ];
  const requested = [];
  const result = await updateDispatchCalculations(state, locations, {
    getRunways: (icao) => ['ESSA', 'ESMS'].includes(icao) ? ['09'] : [],
    fetchWeather: async (icao) => { requested.push(icao); throw new Error('weather timeout'); },
    evaluate: async (_location, runway) => ({ runway, headwind: 0, distance: 0, lda: 1200, checks: [{ status: 'green' }] }),
  });

  expect(result.locations[0].icao).toBe('ESSA');
  expect(result.results[0].passed).toBe(true);
  expect(result.results[1].error).toBe('Enter a valid ICAO.');
  expect(result.results[2].error).toBe('Enter a mass within the aircraft range.');
  expect(result.results[3].error).toBe('weather timeout');
  expect(requested).toEqual(['ESMS']);
  expect(result.passed).toBe(false);
  expect(state.getResult()).toBe(result);
  expect(locations[0].icao).toBe(' essa ');
});

test('empty required locations fail while an empty second alternate remains optional', catalog(
  'Only departure and destination are entered; both alternate locations are empty.',
  'The unentered Alternate 2 passes as optional while the missing required Alternate 1 prevents overall success.',
  'Verify required and optional Dispatch location rules.'), async () => {
  const { createDispatchCalculationState, updateDispatchCalculations } = await import('../../js/dispatch-core.js');
  const state = createDispatchCalculationState();
  const locations = ['ESSA', 'ESGG', '', ''].map((icao, index) => ({
    icao, kind: index ? 'landing' : 'departure', weather: {}, setup: {},
  }));
  const result = await updateDispatchCalculations(state, locations, {
    getRunways: () => ['09'],
    fetchWeather: async () => { throw new Error('Manual weather should not be fetched'); },
    evaluate: async (_location, runway) => ({ runway, headwind: 0, distance: 0, checks: [{ status: 'green' }] }),
  });

  expect(result.results.map((entry) => entry.entered)).toEqual([true, true, false, false]);
  expect(result.results[2].passed).toBe(false);
  expect(result.results[3].passed).toBe(true);
  expect(result.passed).toBe(false);
});
