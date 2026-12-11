'use strict';

const pilot = require('./engine-pilot.json');
const e38 = require('./e38-types.json');

const familyByIndex = {
  M51D25TÜ: 'm51', M52: 'm52', 'M52/TU': 'm52', M57D30O0: 'm57',
  'M60/1': 'm60', 'M60/2': 'm60', M62: 'm62', 'M62/TU': 'm62',
  M67D40O0: 'm67', M73: 'm73', 'M73/TU': 'm73',
  M73B54: 'm73', M73B54TÜ: 'm73',
  M47D20O0: 'm47', M51: 'm51', 'M51D25 UL': 'm51', M54: 'm54',
  M57D25O0: 'm57', S62: 's62',
};
const exactByCode = {
  GE01: { index: 'M51D25TÜ', engine: 'm51d25tu' },
  GE91: { index: 'M51D25TÜ', engine: 'm51d25tu' },
  DE91: { index: 'S62', engine: 's62b50' },
  DE92: { index: 'S62', engine: 's62b50' },
  DE93: { index: 'S62', engine: 's62b50' },
};

module.exports = function vehicleManifest(includeE39) {
  const rows = includeE39 ? [...e38, ...require('./e39-types.json')] : e38;
  const engines = new Map(pilot.engines.map(engine => [engine.catalogue_key, engine]));

  const families = new Map(pilot.families.map(family => [family.catalogue_key, family]));
  const applications = pilot.applications.filter(row => row.source_type_code !== 'GE01');
  const types = [];

  for (const { power_kw, ...type } of rows) {
    const family = familyByIndex[type.engine_index_raw];
    if (!family) throw new Error(`Unknown archive engine index: ${type.engine_index_raw}`);
    if (!families.has(family)) {
      families.set(family, {
        catalogue_key: family,
        designation: family.toUpperCase(),
        source_url: type.source_url,
      });
    }
    types.push(type);

    const exact = exactByCode[type.type_code];
    const engine = exact?.engine;
    if (exact && (type.engine_index_raw !== exact.index || engines.get(engine)?.family !== family)) {
      throw new Error(`Unexpected index for ${type.type_code}: ${type.engine_index_raw}`);
    }
    applications.push({
      catalogue_key: `${type.development_code.toLowerCase()}-${type.type_code.toLowerCase()}-archive`,
      vehicle_type: type.catalogue_key,
      family,
      ...(engine && { engine }),
      source_type_code: type.type_code,
      development_code: type.development_code,
      model_designation: type.model_designation,
      market_label: type.market_label,
      production_start_month: type.production_start_month,
      production_end_month: type.production_end_month,
      power_kw,
      source_url: type.source_url,
    });
  }

  return { ...pilot, families: [...families.values()], types, applications };
};
