// Check the generated JS itself against the extraction profile, not just its syntax.
const fs = require('fs');
const vm = require('vm');
const [file, name, profileFile, maxArg] = process.argv.slice(2);
if (!file || !/^\w+$/.test(name || '') || !profileFile || !/^\d+$/.test(maxArg || '')) throw new Error('Usage: check-gradient-complete.js FILE CONST PROFILE MAX_ALTITUDE');
const max = Number(maxArg);
const profile = JSON.parse(fs.readFileSync(profileFile, 'utf8'));
const table = vm.runInNewContext(`${fs.readFileSync(file, 'utf8')}\n${name}`);
const expected = new Map();
profile.pageAltitudes.forEach((base, i) => {
  const count = profile.pageAltitudeCounts?.[i] ?? profile.altitudesPerPage;
  for (let j = 0; j < count; j++) {
    const altitude = base + j * profile.altitudeStepFt;
    if (altitude > max) continue;
    if (!expected.has(altitude)) expected.set(altitude, new Set());
    for (const weight of profile.pageWeights[i % profile.pageWeights.length]) expected.get(altitude).add(weight);
  }
});
function uniqueMap(items, key, label) {
  if (!Array.isArray(items)) throw new Error(`Missing ${label}`);
  const map = new Map();
  for (const item of items) {
    if (!item || map.has(item[key])) throw new Error(`Duplicate or invalid ${label}`);
    map.set(item[key], item);
  }
  return map;
}
const altitudes = uniqueMap(table, 'altitudeFt', 'altitudes');
if (!expected.size || altitudes.size !== expected.size) throw new Error('Incomplete altitude grid');
for (const [altitude, weightSet] of expected) {
  const weights = uniqueMap(altitudes.get(altitude)?.weights, 'weight', `weights at ${altitude}`);
  if (weights.size !== weightSet.size) throw new Error(`Incomplete weights at ${altitude}`);
  for (const weight of weightSet) {
    const rows = uniqueMap(weights.get(weight)?.data, 'temp', `temperatures at ${altitude}/${weight}`);
    const temps = profile.temperaturesByAltitude?.[String(altitude)] || profile.temperatures;
    if (!Array.isArray(temps) || rows.size !== temps.length) throw new Error(`Incomplete temperatures at ${altitude}/${weight}`);
    for (const temp of temps) {
      const winds = rows.get(temp)?.windKnots;
      for (const wind of [-10, 0, 10, 20, 30]) {
        const value = winds?.[wind];
        if (typeof value !== 'number' || !Number.isFinite(value) || value < profile.valueRange[0] || value > profile.valueRange[1]) throw new Error(`Missing or invalid cell ${altitude}/${weight}/${temp}/${wind}`);
      }
    }
  }
}
console.log('Gradient grid complete');
