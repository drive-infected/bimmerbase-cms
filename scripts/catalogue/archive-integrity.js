'use strict';

const { isDeepStrictEqual } = require('node:util');
const config = require('./archive-sources.json');
const pilot = require('./engine-pilot.json');

function checkArchive(manifest, index, scope, issues) {
  const generations = Object.keys(config.generations);
  if (scope !== 'pilot' && !generations.includes(scope)) throw new Error('Invalid catalogue scope');
  const expectedTypes = new Set();
  const expectedApps = new Set();
  const codes = new Set();
  const unresolved = [];
  const skipped = [];

  function check(group, expected) {
    const key = expected.catalogue_key;
    const actual = index[group].get(key);
    if (!actual) return issues.push(`${group}: missing ${key}`);
    for (const [field, value] of Object.entries(expected)) {
      if (!isDeepStrictEqual(actual[field], value)) issues.push(`${key}: unexpected ${field}`);
    }
  }

  for (const app of pilot.applications) {
    if (scope !== 'pilot' && app.source_type_code === 'GE01') continue;
    expectedApps.add(app.catalogue_key);
    check('applications', { vehicle_type: undefined, source_type_code: undefined, ...app });
  }

  for (const generation of generations.slice(0, generations.indexOf(scope) + 1)) {
    const rules = config.generations[generation];
    const rows = require(`./${generation}-types.json`);
    const pages = new Set();
    if (rows.length !== rules.expected_count) issues.push(`${generation}: unexpected type count`);
    for (const [code, details] of Object.entries(rules.unresolved_codes ?? {})) {
      skipped.push({ generation, code, ...details });
    }
    for (const { power_kw, ...row } of rows) {
      const code = row.type_code;
      const raw = row.source_values;
      const page = Object.keys(rules.pages).find(slug =>
        row.source_url === `https://www.bimmerarchiv.de/e-code/${slug}.html`);
      const period = ['','- - -'].includes(raw.Baujahr) ? [null, null] : raw.Baujahr.split(' - ');
      const rating = /^(\d+)\s*kW$/.exec(raw.Leistung);
      if (!page || rules.pages[page] !== row.archive_execution || codes.has(code)
        || code === '9252' || code !== raw.Typschlüssel || row.model_designation !== raw.Modell
        || row.development_code !== generation.toUpperCase()
        || row.catalogue_key !== `bmw-${generation}-${code.toLowerCase()}`
        || config.body_styles[raw.Karosserie] !== row.body_style
        || config.markets[raw.Region] !== row.market_label
        || config.steering[raw.Lenkung] !== row.steering
        || config.drivetrain[raw.Antrieb] !== row.drivetrain
        || !raw.Motor || raw.Motor !== row.engine_index_raw || !rating || Number(rating[1]) !== power_kw
        || period.length !== 2 || period[0] !== row.production_start_month || period[1] !== row.production_end_month) {
        issues.push(`${code}: inconsistent archive data`);
      }
      pages.add(page);
      codes.add(code);
      expectedTypes.add(row.catalogue_key);
      const body = config.body_keys[row.body_style];
      const destination_market = config.market_keys[row.market_label];
      check('types', { ...row, body, destination_market });
      check('markets', { catalogue_key: destination_market,
        territory_kind: config.market_regions.includes(row.market_label) ? 'region' : 'country' });
      const family = config.engine_families[raw.Motor];
      if (!family) unresolved.push({ code, index: raw.Motor });
      const exception = ['EL51', 'EU51'].includes(code);
      if (exception ? (family || raw.Motor !== 'M74D20U0' || power_kw !== 85) : !family) {
        issues.push(`${code}: invalid engine resolution`);
      }
      const key = `${generation}-${code.toLowerCase()}-archive`;
      expectedApps.add(key);
      check('applications', {
        catalogue_key: key, vehicle_type: row.catalogue_key, source_type_code: code,
        development_code: row.development_code, model_designation: row.model_designation,
        market_label: row.market_label, source_url: row.source_url, power_kw,
        production_start_month: period[0], production_end_month: period[1],
        family, engine: rules.exact_engines?.[code]?.engine,
      });
    }
    if (pages.size !== Object.keys(rules.pages).length) issues.push(`${generation}: incomplete page coverage`);
  }
  for (const [group, keys] of [['types', expectedTypes], ['applications', expectedApps]]) {
    for (const key of index[group].keys()) if (!keys.has(key)) issues.push(`${group}: unexpected ${key}`);
  }
  if (!isDeepStrictEqual(manifest.unresolvedTypes ?? [], skipped)
    || !isDeepStrictEqual(manifest.unresolvedEngineTypes ?? [], unresolved)) issues.push('Invalid exception report');
}

module.exports = checkArchive;
