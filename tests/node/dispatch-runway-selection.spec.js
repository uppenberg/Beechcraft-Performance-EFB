const { test, expect } = require('@playwright/test');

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
