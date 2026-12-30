'use strict';

const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { importPilot, auditCollections } = require('./import-engine-pilot');
const { auditCatalogue } = require('./catalogue-audit');
const manifest = require('./vehicle-manifest')('e46');

function total(report, action) {
  return Object.values(report.counts).reduce((sum, group) => sum + group[action], 0);
}

async function run() {
  const env = process.env;
  assert.ok(env.GITHUB_ACTIONS === 'true' && env.NODE_ENV === 'catalogue-import'
    && !env.DATABASE_URL && env.DATABASE_HOST === '127.0.0.1' && env.DATABASE_NAME === 'catalogue_ci');
  const { compileStrapi, createStrapi } = require('@strapi/strapi');
  const context = await compileStrapi();
  const cms = createStrapi({ ...context, serveAdminPanel: false });
  try {
    await cms.load();
    const applications = cms.documents(auditCollections.applications);
    const engines = cms.documents(auditCollections.engines);
    const families = cms.documents(auditCollections.families);
    const find = (service, catalogue_key, populate = []) => service.findFirst({ filters: { catalogue_key }, populate });
    const apply = () => importPilot(cms, manifest, true);
    const generations = cms.documents('api::generation.generation');
    const codes = cms.documents('api::model-code.model-code');
    const e39 = await generations.create({ data: { title: 'E39' } });
    const e38 = await generations.create({ data: { title: 'E38' } });
    const legacy = await codes.create({ data: { code: 'DT65', generation: e38.documentId } });
    const first = await importPilot(cms, manifest, false);
    assert.equal(total(first, 'create'), 1095);
    assert.ok(first.conflicts.some(x => x.includes('incompatible legacy generation')));
    await assert.rejects(apply(), /incompatible legacy generation/);
    await codes.update({ documentId: legacy.documentId, data: { generation: e39.documentId } });
    assert.equal(await families.count({}), 0);

    // Force a real PostgreSQL error after earlier groups have been written.
    const sql = query => cms.db.connection.raw(query);
    await sql("ALTER TABLE engine_applications ADD CONSTRAINT ci_abort CHECK (catalogue_key <> 'e38-ge01-archive')");
    await assert.rejects(apply(), /ci_abort/);
    await sql('ALTER TABLE engine_applications DROP CONSTRAINT ci_abort');
    assert.equal(await families.count({}), 0);
    assert.equal(await applications.count({}), 0);

    const runs = await Promise.all([apply(), apply()]);
    assert.deepEqual(runs.map(r => total(r, 'create')).sort((a,b) => a-b), [0, 1095]);
    assert.equal(runs.reduce((sum, r) => sum + total(r, 'unchanged'), 0), 1095);
    const result = await auditCatalogue(cms, auditCollections, manifest);
    assert.deepEqual(result.issues, []);
    assert.equal(result.report.types.total, 527);
    assert.equal(result.report.applications.total, 529);
    assert.equal(result.report.factoryLinks.total + result.report.transmissionLinks.total, 0);

    const { snapshot, server } = require('./preview');
    const data = await snapshot(cms);
    assert.equal(data.length, 527);
    const api = server(data);
    await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
    try {
      const url = 'http://127.0.0.1:' + api.address().port + '/api/v1/vehicles';
      const body = await (await fetch(url + '?generation=E39&code=DT65')).json();
      assert.equal(body.meta.total, 1);
      const car = body.data[0];
      assert.deepEqual([car.key, car.family, car.engine, car.powerKw], ['bmw-e39-dt65', 'M54', 'M54B30', 170]);
      assert.equal((await fetch(url + '?page=0')).status, 400);
      assert.equal((await fetch(url, { method: 'POST' })).status, 405);
      assert.equal((await (await fetch(url + '?generation=E38&code=DT65')).json()).meta.total, 0);
    } finally {
      api.close();
    }

    const dt = await find(applications, 'e39-dt66-archive');
    const m54 = await find(engines, 'm54b30');
    const s62 = await find(engines, 's62b50');
    const setEngine = engine => applications.update({ documentId: dt.documentId, data: { engine: engine.documentId } });
    await setEngine(m54);
    const decimal = structuredClone(manifest);
    decimal.engines.find(e => e.catalogue_key === 'm54b30').bore_mm = 84.125;
    assert.equal(total(await importPilot(cms, decimal, true), 'update'), 1);
    assert.equal(total(await importPilot(cms, decimal, true), 'unchanged'), 1095);
    assert.equal((await find(applications, dt.catalogue_key, ['engine'])).engine.documentId, m54.documentId);
    await setEngine(s62);
    await assert.rejects(apply(), /incompatible engine family/);
    const audit = await auditCatalogue(cms, auditCollections, manifest);
    assert.ok(audit.issues.some(issue => issue.includes('e39-dt66-archive')));
    await assert.rejects(snapshot(cms), /incompatible engine family/);
    await setEngine(m54);
    const final = await importPilot(cms, manifest, false);
    assert.equal(total(final, 'unchanged'), 1095);
    assert.deepEqual(final.conflicts, []);
    assert.equal(final.missingModelCodes.length, 526);
    const linked = await find(applications, 'e39-dt65-archive', ['model_code']);
    assert.equal(linked.model_code.documentId, legacy.documentId);
    assert.equal(await codes.count({}), 1);
    await new Promise(resolve => cms.server.listen(0, '127.0.0.1', resolve));
    const endpoint = 'http://127.0.0.1:' + cms.server.httpServer.address().port + '/api/catalogue/v1/engines/';
    delete env.CATALOGUE_READ_V1;
    assert.equal((await fetch(endpoint + 'E39')).status, 404);
    env.CATALOGUE_READ_V1 = '1';
    assert.deepEqual((await (await fetch(endpoint + 'E39')).json()).data, []);
    await generations.publish({ documentId: e39.documentId });
    await codes.publish({ documentId: legacy.documentId });
    assert.deepEqual(await (await fetch(endpoint + 'E39')).json(),
      { version: 1, data: [{ generation: 'E39', code: 'DT65', engine: 'M54B30' }] });
    assert.equal((await fetch(endpoint + 'E90')).status, 404);
    console.log('PostgreSQL catalogue checks passed');
  } finally {
    const pool = cms.db.connection?.client.pool;
    while (pool && (pool.numUsed() || pool.numPendingAcquires() || pool.numPendingCreates())) await wait(25);
    await cms.destroy();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
