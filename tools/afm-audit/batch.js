// Strict parser shared by the batch inspection and replacement commands.
function parseBatch(text, resolve = token => token) {
  const blocks = [];
  const seen = new Set();
  let current = null;
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (line.includes('|')) {
      const match = line.match(/^([^|]+)\|\s*(\d+)\s*$/);
      if (!match || !match[1].trim()) throw new Error(`Rad ${index + 1}: ogiltig blockrubrik: ${line}`);
      if (current && !current.rows.length) throw new Error(`Tomt block: ${current.token}|${current.weight}`);
      const token = match[1].trim();
      const name = resolve(token);
      const weight = Number(match[2]);
      if (!Number.isSafeInteger(weight) || weight <= 0) throw new Error(`Rad ${index + 1}: ogiltig vikt`);
      const key = `${name}|${weight}`;
      if (seen.has(key)) throw new Error(`Dubbelt block: ${key}`);
      seen.add(key);
      current = { token, name, weight, rows: [], temperatures: new Set() };
      blocks.push(current);
    } else {
      if (!current) throw new Error(`Rad ${index + 1}: rad utan blockrubrik`);
      const values = line.split(/\s+/);
      if (values.length !== 13 || values.some(value => !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) {
        throw new Error(`Rad ${index + 1}: 13 heltal krävs: ${line}`);
      }
      const row = values.map(Number);
      if (current.temperatures.has(row[0])) throw new Error(`Dubblerad temperatur ${row[0]} i ${current.token}|${current.weight}`);
      current.temperatures.add(row[0]);
      current.rows.push(row);
    }
  }
  if (!blocks.length) throw new Error('Batchfilen innehåller inga block');
  if (!current.rows.length) throw new Error(`Tomt block: ${current.token}|${current.weight}`);
  return blocks;
}

module.exports = { parseBatch };
