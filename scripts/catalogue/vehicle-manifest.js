'use strict';

const pilot = require('./engine-pilot.json');
const config = require('./archive-sources.json');

module.exports = function vehicleManifest(scope) {
  const engines = new Map(pilot.engines.map(engine => [engine.catalogue_key, engine]));
  const families = new Map(pilot.families.map(family => [family.catalogue_key, family]));
  const applications = pilot.applications.filter(row => row.source_type_code !== 'GE01');
  const bodies = new Map();
  const markets = new Map();
  const types = [];
  const unresolvedEngineTypes = [];
  const unresolvedTypes = [];

  // A later wave includes the preceding generations in the configuration.
  const generations = Object.keys(config.generations);
  for (const generation of generations.slice(0, generations.indexOf(scope) + 1)) {
    const rules = config.generations[generation];
    for (const [code, details] of Object.entries(rules.unresolved_codes ?? {})) {
      unresolvedTypes.push({ generation, code, ...details });
    }

    for (const { power_kw, ...type } of require(`./${generation}-types.json`)) {
      const body = config.body_keys[type.body_style];
      const market = config.market_keys[type.market_label];
      if (!body || !market) throw new Error(`Unknown body or market for ${type.type_code}`);
      bodies.set(body, { catalogue_key: body, display_name: type.body_style });
      markets.set(market, {
        catalogue_key: market,
        display_name: type.market_label,
        territory_kind: config.market_regions.includes(type.market_label) ? 'region' : 'country',
      });
      types.push({ ...type, body, destination_market: market });

      const family = config.engine_families[type.engine_index_raw];
      if (!family) {
        if (!rules.unresolved_engine_indices?.includes(type.engine_index_raw)) {
          throw new Error(`Unknown archive engine index: ${type.engine_index_raw}`);
        }
        unresolvedEngineTypes.push({ code: type.type_code, index: type.engine_index_raw });
      }

      if (family && !families.has(family)) {
        families.set(family, {
          catalogue_key: family,
          designation: family.toUpperCase(),
          source_url: type.source_url,
        });
      }

      const exact = rules.exact_engines?.[type.type_code];
      const engine = exact?.engine;
      if (engine === 'm54b30' && (generation !== 'e39' || type.model_designation !== '530I'
        || power_kw !== 170 || !['Sedan', 'Touring'].includes(type.body_style))) {
        throw new Error('Unverified M54B30 application: ' + type.catalogue_key);
      }
      if (exact && (type.engine_index_raw !== exact.index || engines.get(engine)?.family !== family)) {
        throw new Error(`Unexpected index for ${type.type_code}: ${type.engine_index_raw}`);
      }

      applications.push({
        catalogue_key: `${generation}-${type.type_code.toLowerCase()}-archive`,
        vehicle_type: type.catalogue_key,
        ...(family && { family }),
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
  }

  return structuredClone({
    ...pilot,
    scope,
    families: [...families.values()],
    bodies: [...bodies.values()],
    markets: [...markets.values()],
    types,
    applications,
    unresolvedEngineTypes,
    unresolvedTypes,
  });
};
