'use strict';

const { setTimeout: wait } = require('node:timers/promises');
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const manifest = require('./engine-pilot.json');

const collections = {
  families: 'api::catalogue-engine-family.catalogue-engine-family',
  engines: 'api::catalogue-engine.catalogue-engine',
  designations: 'api::engine-designation.engine-designation',
  applications: 'api::engine-application.engine-application',
};

async function importPilot(strapi, apply) {
  return strapi.db.transaction(async ({ trx }) => {
    await trx.raw('select pg_advisory_xact_lock(?)', [139284001]);
    const ids = {};
    const counts = {};
    const missingModelCodes = [];

    for (const [group, uid] of Object.entries(collections)) {
      const documents = strapi.documents(uid);
      ids[group] = new Map();
      counts[group] = { create: 0, update: 0, unchanged: 0 };

      for (const row of manifest[group]) {
        const { family, engine, ...data } = row;
        const relations = {};
        if (family) relations.family = ids.families.get(family);
        if (engine) relations.engine = ids.engines.get(engine);
        if (row.source_type_code) {
          const modelCode = await strapi.documents('api::model-code.model-code').findFirst({
            filters: { code: row.source_type_code },
          });
          relations.model_code = modelCode?.documentId ?? null;
          if (!modelCode) missingModelCodes.push(row.source_type_code);
        }

        const relationFields = Object.keys(relations);
        const existing = await documents.findFirst({
          filters: { catalogue_key: row.catalogue_key },
          ...(relationFields.length && { populate: relationFields }),
        });
        const changed = !existing
          || Object.entries(data).some(([key, value]) => (
            String(existing[key]) !== String(value)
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
    return { mode: apply ? 'apply' : 'dry-run', counts, missingModelCodes };
  });
}

async function main() {
  const [mode = '--dry-run', ...extra] = process.argv.slice(2);
  if (extra.length || !['--apply', '--dry-run'].includes(mode)) {
    throw new Error('Usage: npm run catalogue:engine-pilot -- [--dry-run|--apply]');
  }

  const context = await compileStrapi();
  const strapi = createStrapi({ ...context, serveAdminPanel: false });
  try {
    await strapi.load();
    const result = await importPilot(strapi, mode === '--apply');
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
