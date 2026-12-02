const { test, expect } = require('@playwright/test');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test('presets keep airport codes and UTC times and enforce unique names', catalog('Mixed-case names, airport codes, times, extra fields and invalid airports.', 'Only normalized preset fields persist and duplicate or invalid entries are rejected.', 'Verify preset validation and data scope.'), async () => {
  const { saveDispatchPreset, readDispatchPresets } = await import('../../js/dispatch-core.js');
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const exists = (code) => ['ESSA', 'ESGG', 'ESMS'].includes(code);
  const input = { name: ' home ', departure: 'essa', destination: 'esgg', alternate1: 'esms', etd: '23:30', etaDestination: '00:30', weather: 'ignored' };
  saveDispatchPreset(storage, input, exists);
  expect(readDispatchPresets(storage)).toEqual([{ name: 'HOME', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESMS', alternate2: '', etd: '23:30', etaDestination: '00:30', etaAlternate1: '', etaAlternate2: '' }]);
  expect(() => saveDispatchPreset(storage, { ...input, name: 'home' }, exists)).toThrow('already exists');
  expect(() => saveDispatchPreset(storage, { ...input, alternate2: 'XXXX' }, exists, 'HOME')).toThrow('Airport data');
  expect(readDispatchPresets(storage)[0].name).toBe('HOME');
  saveDispatchPreset(storage, { ...input, name: 'new name' }, exists, 'home');
  expect(readDispatchPresets(storage)[0].name).toBe('NEW NAME');
});

test('storage failures propagate without changing entered details', catalog('Valid preset and a failing storage implementation.', 'The failure propagates without mutating entered values.', 'Verify preset write-error handling.'), async () => {
  const { saveDispatchPreset } = await import('../../js/dispatch-core.js');
  const input = { name: 'flight', departure: 'ESSA', destination: 'ESSA', alternate1: 'ESSA' };
  const storage = { getItem: () => null, setItem: () => { throw new Error('storage full'); } };
  expect(() => saveDispatchPreset(storage, input, () => true)).toThrow('storage full');
  expect(input.name).toBe('flight');
});

test('preset trip times provide ETA defaults while explicit ETAs take precedence', catalog('ETD, optional trip times and explicit ETAs, including midnight and invalid durations.', 'Trip times set defaults from ETD or destination; explicit ETAs override them and invalid durations are rejected.', 'Verify preset duration precedence.'), async () => {
  const { addDispatchTriptime, resolveDispatchPresetTimes, validateDispatchPreset } = await import('../../js/dispatch-core.js');
  const base = { name: 'TEST', departure: 'ESSA', destination: 'ESGG', alternate1: 'ESMS', etd: '23:50',
    destinationTriptime: '00:35', alternate1Triptime: '00:25', alternate2Triptime: '01:30' };
  expect(validateDispatchPreset(base, () => true).destinationTriptime).toBe('00:35');
  expect(resolveDispatchPresetTimes(base, '12:00')).toEqual({ times: ['23:50', '00:25', '00:50', '01:55'],
    triptimes: ['00:35', '00:25', '01:30'], automatic: [false, true, true, true] });
  const explicit = resolveDispatchPresetTimes({ ...base, etaDestination: '10:00', etaAlternate1: '12:00' }, '12:00');
  expect(explicit.times).toEqual(['23:50', '10:00', '12:00', '11:30']);
  expect(explicit.triptimes).toEqual(['10:10', '02:00', '01:30']);
  expect(explicit.automatic).toEqual([false, true, true, true]);
  const scheduled = resolveDispatchPresetTimes({ etd: '09:00', etaDestination: '10:30' }, '12:00');
  expect(scheduled.triptimes[0]).toBe('01:30');
  expect(scheduled.automatic).toEqual([false, true, true, true]);
  expect(resolveDispatchPresetTimes({ ...base, destinationTriptime: '', alternate2Triptime: '' }, '12:00').triptimes).toEqual(['01:00', '00:25', '01:00']);
  expect(addDispatchTriptime('bad', '01:00')).toBe('');
  expect(() => validateDispatchPreset({ ...base, alternate1Triptime: '00:75' }, () => true)).toThrow('trip times');
});
