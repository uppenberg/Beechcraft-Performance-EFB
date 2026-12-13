const { test, expect } = require('@playwright/test');

test('variable forecast wind uses 135 degrees relative to each runway', { annotation: [
  { type: 'catalog-input', description: 'Variable wind on two runway headings.' },
  { type: 'catalog-pass', description: 'Each runway receives wind 135 degrees right of its heading.' },
  { type: 'catalog-purpose', description: 'Keep variable-wind calculation relative to each runway.' },
] }, async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const seen = [];
  const location = { kind: 'departure', weather: { winds: [{ source: 'BASE', variable: true, direction: null, speed: 10, gust: 10 }] } };
  await calculateDispatchLocation(location, [{ RWY: '09', 'RWYHDG [°](H6)': 90 }, { RWY: '27', 'RWYHDG [°](H6)': 270 }], async (input, runway) => {
    seen.push([runway.RWY, Number(input.weather.windDir)]);
    return { runway: runway.RWY, headwind: 0, checks: [{ status: 'green' }] };
  });
  expect(seen).toEqual([['09', 225], ['27', 45]]);
  const missingHeading = await calculateDispatchLocation(location, [{ RWY: '09' }], async () => {
    throw new Error('A runway without heading must not be evaluated');
  });
  expect(missingHeading.passed).toBe(false);
  expect(missingHeading.probableCandidates[0].checks[0].status).toBe('unavailable');
});

test('a manually selected full departure runway does not select an intersection', { annotation: [
  { type: 'catalog-input', description: 'Manual runway 01, Full runway selected, with full-length and intersection candidates.' },
  { type: 'catalog-pass', description: 'Only the full runway is considered and reported; the intersection is not selected.' },
  { type: 'catalog-purpose', description: 'Prevent a manual full-runway selection from silently using an intersection.' },
] }, async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const location = { kind: 'departure', runway: '01', intersection: '', weather: {} };
  const runways = [{ RWY: '01', Intersection: '' }, { RWY: '01', Intersection: 'B' }];
  const evaluated = [];

  const result = await calculateDispatchLocation(location, runways, async (_input, runway) => {
    evaluated.push(runway.Intersection);
    return { runway: runway.RWY, intersection: runway.Intersection,
      headwind: runway.Intersection ? 20 : 10, checks: [{ status: 'green' }] };
  });

  expect(result.probable).toMatchObject({ runway: '01', intersection: '' });
  expect(evaluated).toEqual(['']);
});

test('a missing manually selected full runway cannot fall back to an intersection', { annotation: [
  { type: 'catalog-input', description: 'Manual runway 01, Full runway selected, but only intersection B exists.' },
  { type: 'catalog-pass', description: 'No runway passes and the intersection is not evaluated.' },
  { type: 'catalog-purpose', description: 'Prevent fallback to an intersection when full-runway data is unavailable.' },
] }, async () => {
  const { calculateDispatchLocation } = await import('../../js/dispatch-core.js');
  const result = await calculateDispatchLocation(
    { kind: 'departure', runway: '01', intersection: '', weather: {} },
    [{ RWY: '01', Intersection: 'B' }],
    async () => { throw new Error('Unexpected intersection evaluation'); }
  );
  expect(result.passed).toBe(false);
  expect(result.probable).toBeNull();
  expect(result.probableCandidates).toEqual([]);
});
