'use strict';

const { setTimeout: wait } = require('node:timers/promises');
const { compileStrapi, createStrapi } = require('@strapi/strapi');

const config = require('./archive-sources.json');
const { validateManifest, auditCatalogue } = require('./catalogue-audit');

const collections = {
  families: 'api::catalogue-engine-family.catalogue-engine-family',
  engines: 'api::catalogue-engine.catalogue-engine',
  designations: 'api::engine-designation.engine-designation',
  bodies: 'api::catalogue-body.catalogue-body',
  markets: 'api::destination-market.destination-market',
  types: 'api::catalogue-vehicle-type.catalogue-vehicle-type',
  applications: 'api::engine-application.engine-application',
};

async function importPilot(strapi, manifest, apply) {
  return strapi.db.transaction(async ({ trx }) => {
    await trx.raw('select pg_advisory_xact_lock(?)', [139284001]);
    const ids = {};
    const counts = {};
    const missingModelCodes = [];

    for (const [group, uid] of Object.entries(collections)) {
      const documents = strapi.documents(uid);
      ids[group] = new Map();
      counts[group] = { create: 0, update: 0, unchanged: 0 };

      for (const row of manifest[group] ?? []) {
        const { family, engine, vehicle_type, body, destination_market, ...data } = row;
        const relations = {};
        if (family) relations.family = ids.families.get(family);
        if (engine !== undefined) relations.engine = engine ? ids.engines.get(engine) : null;
        if (vehicle_type) relations.vehicle_type = ids.types.get(vehicle_type);
        if (body) relations.body = ids.bodies.get(body);
        if (destination_market) relations.destination_market = ids.markets.get(destination_market);
        if (row.source_type_code) {
          const modelCode = await strapi.documents('api::model-code.model-code').findFirst({
            filters: { code: row.source_type_code },
          });
          relations.model_code = modelCode?.documentId ?? null;
          if (!modelCode && !vehicle_type) missingModelCodes.push(row.source_type_code);
        }

        const relationFields = Object.keys(relations);
        const existing = await documents.findFirst({
          filters: { catalogue_key: row.catalogue_key },
          ...(relationFields.length && { populate: relationFields }),
        });
        const changed = !existing
          || Object.entries(data).some(([key, value]) => (
            value && typeof value === 'object'
              ? Object.entries(value).some(([field, raw]) => existing[key]?.[field] !== raw)
              : String(existing[key]) !== String(value)
          ))
          || Object.entries(relations).some(([key, id]) => (
            (existing[key]?.documentId ?? null) !== id
          ));
        const action = !existing ? 'create' : changed ? 'update' : 'unchanged';
        counts[group][action] += 1;

        let documentId = existing?.documentId;
        if (apply && changed) {
          const payload = { ...data, ...relations };
          const saved = existing
            ? await documents.update({ documentId, data: payload })
            : await documents.create({ data: payload });
          documentId = saved.documentId;
        }

        // A dry run also shows downstream updates when the parent is pending.
        ids[group].set(row.catalogue_key, documentId ?? row.catalogue_key);
      }
    }
    return {
      mode: apply ? 'apply' : 'dry-run',
      counts,
      missingModelCodes,
      unresolvedTypes: manifest.unresolvedTypes ?? [],
      unresolvedEngineTypes: manifest.unresolvedEngineTypes ?? [],
    };
  });
}

async function main() {
  const [mode = '--dry-run', scope = '--pilot', ...extra] = process.argv.slice(2);
  const generation = Object.keys(config.generations).find(key => scope === `--${key}`);
  if (extra.length || !['--apply', '--dry-run', '--audit'].includes(mode) || (scope !== '--pilot' && !generation)) {
    const scopes = ['--pilot', ...Object.keys(config.generations).map(key => `--${key}`)];
    throw new Error(`Usage: npm run catalogue:engine-pilot -- [--dry-run|--apply|--audit] [${scopes.join('|')}]`);
  }

  const manifest = scope === '--pilot'
    ? require('./engine-pilot.json')
    : require('./vehicle-manifest')(generation);
  validateManifest(manifest);

  const context = await compileStrapi();
  const strapi = createStrapi({ ...context, serveAdminPanel: false });
  try {
    await strapi.load();
    if (mode === '--audit') {
      const report = await auditCatalogue(strapi, {
        ...collections,
        factoryLinks: 'api::vehicle-type-factory.vehicle-type-factory',
        transmissionLinks: 'api::engine-application-transmission.engine-application-transmission',
      });
      const drift = await importPilot(strapi, manifest, false);
      console.log(JSON.stringify({ ...report, drift }, null, 2));
      if (report.issues.length || Object.values(drift.counts).some(row => row.create || row.update)) process.exitCode = 1;
      return;
    }
    const result = await importPilot(strapi, manifest, mode === '--apply');
    // Strapi populates document events asynchronously after commit.
    const pool = strapi.db.connection.client.pool;
    while (pool.numUsed() || pool.numPendingAcquires() || pool.numPendingCreates()) {
      await wait(25);
    }
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await strapi.destroy();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
