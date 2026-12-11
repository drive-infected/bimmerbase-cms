'use strict';

const pilot = require('./engine-pilot.json');
const rows = require('./e38-types.json');

const familyByIndex = {
  M51D25TÜ: 'm51', M52: 'm52', 'M52/TU': 'm52', M57D30O0: 'm57',
  'M60/1': 'm60', 'M60/2': 'm60', M62: 'm62', 'M62/TU': 'm62',
  M67D40O0: 'm67', M73: 'm73', 'M73/TU': 'm73',
  M73B54: 'm73', M73B54TÜ: 'm73',
};
const exactByCode = { GE01: 'm51d25tu', GE91: 'm51d25tu' };

const families = new Map(pilot.families.map(family => [family.catalogue_key, family]));
const applications = pilot.applications.filter(row => row.source_type_code !== 'GE01');
const types = [];

for (const { power_kw, ...type } of rows) {
  const family = familyByIndex[type.engine_index_raw];
  if (!family) throw new Error(`Unknown E38 engine index: ${type.engine_index_raw}`);
  if (!families.has(family)) {
    families.set(family, {
      catalogue_key: family,
      designation: family.toUpperCase(),
      source_url: type.source_url,
    });
  }
  types.push(type);

  const engine = exactByCode[type.type_code] ?? null;
  if (engine && type.engine_index_raw !== 'M51D25TÜ') {
    throw new Error(`Unexpected index for ${type.type_code}: ${type.engine_index_raw}`);
  }
  applications.push({
    catalogue_key: `e38-${type.type_code.toLowerCase()}-archive`,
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

module.exports = { ...pilot, families: [...families.values()], types, applications };
