'use strict';

const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const { setTimeout: wait } = require('node:timers/promises');
const { writeFile } = require('node:fs/promises');
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const { data, sources } = require('./dt65-fixture');

const groups = {
  series: ['serie', 'slug'],
  generations: ['generation', 'slug', { series: 'series' }],
  bodies: ['catalogue-body'],
  markets: ['destination-market'],
  constructions: ['vehicle-construction', null, { generation: 'generations', body: 'bodies' }],
  designations: ['trade-designation', null, { generation: 'generations' }],
  executions: ['vehicle-execution', null, { construction: 'constructions', trade_designation: 'designations' }],
  families: ['catalogue-engine-family'],
  engines: ['catalogue-engine', null, { family: 'families' }],
  aliases: ['engine-designation', null, { engine: 'engines' }],
  types: ['catalogue-vehicle-type', null, { execution: 'executions', body: 'bodies', destination_market: 'markets' }],
  applications: ['engine-application', null, { vehicle_type: 'types', family: 'families', engine: 'engines' }],
  transmissions: ['transmission'],
  transmissionLinks: ['engine-application-transmission', null, { engine_application: 'applications', transmission: 'transmissions' }],
  factories: ['factory'],
  factoryLinks: ['vehicle-type-factory', null, { vehicle_type: 'types', execution: 'executions', factory: 'factories' }],
  options: ['option', 'slug'],
  packages: ['package', 'code'],
  offers: ['market-offer', null, { execution: 'executions', destination_market: 'markets', vehicle_type: 'types' }],
  equipment: ['offer-equipment', null, { offer: 'offers', option: 'options', package: 'packages' }],
};

const uid = name => `api::${name}.${name}`;

function validate(fixture) {
  const records = {};
  for (const [group, [, keyField, relations = {}]] of Object.entries(groups)) {
    records[group] = new Map();
    for (const row of fixture[group]) {
      const key = row[keyField || 'catalogue_key'];
      assert(key && !records[group].has(key), `Duplicate or empty key in ${group}: ${key}`);
      for (const [field, target] of Object.entries(relations)) {
        if (row[field]) assert(records[target].has(row[field]), `Unknown ${target} key ${row[field]}`);
      }
      records[group].set(key, row);
    }
  }

  for (const row of fixture.executions) {
    assert.equal(records.constructions.get(row.construction).generation,
      records.designations.get(row.trade_designation).generation, 'Execution generation mismatch');
  }
  for (const row of fixture.types) {
    const execution = records.executions.get(row.execution);
    const construction = records.constructions.get(execution.construction);
    assert.equal(row.body, construction.body, 'Type body mismatch');
    assert.equal(row.model_designation, records.designations.get(execution.trade_designation).designation);
    assert(row.production_start_month <= row.production_end_month, 'Inverted production interval');
  }
  for (const row of fixture.applications) {
    const type = records.types.get(row.vehicle_type);
    assert.equal(row.source_type_code, type.type_code);
    assert.equal(row.market_label, type.market_label);
    assert(row.production_start_month >= type.production_start_month
      && row.production_end_month <= type.production_end_month, 'Application outside type interval');
    if (row.engine) assert.equal(records.engines.get(row.engine).family, row.family, 'Engine family mismatch');
    if (row.power_ps) assert(row.power_ps_attribution, 'Power attribution required');
  }
  for (const row of fixture.transmissionLinks) {
    if (!row.observed_month) continue;
    const application = records.applications.get(row.engine_application);
    assert(row.observed_month >= application.production_start_month
      && row.observed_month <= application.production_end_month, 'Gearbox observation outside application interval');
  }
  for (const row of fixture.offers) {
    if (!row.vehicle_type) continue;
    const type = records.types.get(row.vehicle_type);
    assert.equal(row.execution, type.execution, 'Offer execution mismatch');
    assert.equal(row.destination_market, type.destination_market, 'Offer market mismatch');
  }
  for (const row of fixture.factoryLinks) {
    assert(Boolean(row.vehicle_type) !== Boolean(row.execution), 'Factory evidence must have one scope');
    assert.equal(row.evidence_scope, row.vehicle_type ? 'type' : 'execution_launch');
  }
  for (const row of fixture.equipment) {
    assert(row.option || row.package, 'Equipment target required');
    if (row.availability === 'package_included') assert(row.option && row.package, 'Package membership needs both links');
  }
}

async function importFixture(strapi, fixture) {
  validate(fixture);
  return strapi.db.transaction(async ({ trx }) => {
    await trx.raw('select pg_advisory_xact_lock(?)', [139284065]);
    const ids = {};
    const counts = { created: 0, updated: 0, unchanged: 0 };
    for (const [group, [name, keyField, relations = {}]] of Object.entries(groups)) {
      const key = keyField || 'catalogue_key';
      const documents = strapi.documents(uid(name));
      const schema = strapi.contentType(uid(name));
      const publish = schema.options.draftAndPublish ? { status: 'published' } : {};
      ids[group] = new Map();

      for (const row of fixture[group]) {
        const payload = { ...row };
        for (const [field, target] of Object.entries(relations)) {
          if (row[field]) payload[field] = ids[target].get(row[field]);
          else payload[field] = null;
        }
        const existing = await documents.findFirst({
          filters: { [key]: row[key] }, populate: Object.keys(relations), ...publish,
        });
        const matches = existing && Object.entries(payload).every(([field, value]) => {
          if (Object.hasOwn(relations, field)) return (existing[field]?.documentId ?? null) === value;
          return isDeepStrictEqual(existing[field], value);
        });
        let document = existing;
        if (!existing) {
          document = await documents.create({ data: payload, ...publish });
          counts.created++;
        } else if (!matches) {
          document = await documents.update({ documentId: existing.documentId, data: payload, ...publish });
          counts.updated++;
        } else {
          counts.unchanged++;
        }
        ids[group].set(row[key], document.documentId);
      }
    }
    return { ids, counts };
  });
}

async function verifyGraph(strapi, fixture) {
  const docs = group => strapi.documents(uid(groups[group][0]));
  const saved = {};
  for (const [group, [name, keyField, relations = {}]] of Object.entries(groups)) {
    const key = keyField || 'catalogue_key';
    const status = strapi.contentType(uid(name)).options.draftAndPublish ? { status: 'published' } : {};
    const rows = await docs(group).findMany({
      filters: { [key]: { $in: fixture[group].map(row => row[key]) } },
      populate: Object.keys(relations), ...status,
    });
    assert.equal(rows.length, fixture[group].length, group);
    saved[group] = Object.fromEntries(rows.map(row => [row[key], row]));
    for (const row of fixture[group]) {
      const stored = saved[group][row[key]];
      for (const [field, target] of Object.entries(relations)) {
        const targetKey = groups[target][1] || 'catalogue_key';
        assert.equal(stored[field]?.[targetKey] ?? null, row[field] ?? null, `${group}.${field}`);
      }
    }
  }

  assert.equal(await docs('types').count(), 3, 'Only three type codes in this database');
  const type = saved.types['bmw-e39-dt65'];
  const app = saved.applications.dt65;
  const exact = saved.engines.m54b30;
  const transmission = saved.transmissionLinks['dt65-etk-2002-05'];
  const execution = saved.executions[type.execution.catalogue_key];
  const generation = saved.generations.e39;
  assert.equal(type.destination_market.catalogue_key, 'ru');
  assert.equal(type.steering, 'LHD');
  assert.equal(type.drivetrain, 'RWD');
  assert.equal(app.power_ps, 231);
  assert.equal(Number(app.power_kw), 170);
  assert.equal(exact.displacement_cc, 2979);
  assert.equal(Number(exact.bore_mm), 84);
  assert.equal(Number(exact.stroke_mm), 89.6);
  assert.equal(Number(exact.compression_ratio), 10.2);
  assert.equal(transmission.transmission.title, 'A5S 325Z');
  assert.equal(transmission.observed_month, '2002-05');
  assert.equal(saved.equipment['fr-530ia-459'].availability, 'standard');
  assert.equal(saved.equipment['fr-530ia-337-481'].availability, 'package_included');
  assert.equal(saved.equipment['fr-530ia-481'].availability, 'optional');
  assert.equal(saved.executions['e39-530i-touring'].trade_designation.documentId, execution.trade_designation.documentId);
  assert.notEqual(saved.executions['e39-530i-touring'].construction.documentId, execution.construction.documentId);
  assert.equal(saved.factoryLinks['e39-m5-launch'].execution.catalogue_key, 'e39-m5-sedan');
  assert.equal(saved.factoryLinks['e39-m5-launch'].vehicle_type, null);
  const offersForDt65 = await docs('offers').count({
    filters: { execution: { documentId: execution.documentId }, destination_market: { documentId: type.destination_market.documentId } },
  });
  assert.equal(offersForDt65, 0);
  const factoriesForDt65 = await docs('factoryLinks').count({
    filters: { $or: [{ vehicle_type: { documentId: type.documentId } }, { execution: { documentId: execution.documentId } }] },
  });
  assert.equal(factoriesForDt65, 0);
  return {
    series: generation.series.title, generation: generation.title, designation: execution.trade_designation.designation,
    type: type.type_code, body: type.body.display_name, market: type.destination_market.display_name,
    months: [type.production_start_month, type.production_end_month], steering: type.steering, drivetrain: type.drivetrain,
    family: app.family.designation, engine: exact.designation, engineEvidence: app.execution_evidence,
    alias: saved.aliases['m54b30-306s3'].designation, powerPs: app.power_ps, sourcePowerKw: Number(app.power_kw),
    powerAttribution: app.power_ps_attribution, displacementCc: exact.displacement_cc,
    boreMm: Number(exact.bore_mm), strokeMm: Number(exact.stroke_mm), compressionRatio: Number(exact.compression_ratio),
    transmission: transmission.transmission.title, gearboxModel: transmission.transmission.model, transmissionObservedMonth: transmission.observed_month,
    factory: null, offer: null,
    comparison: {
      touring: { type: saved.types['bmw-e39-ds51'].type_code, body: saved.types['bmw-e39-ds51'].body.display_name },
      m5: { type: saved.types['bmw-e39-de91'].type_code, factory: saved.factoryLinks['e39-m5-launch'].factory.title, month: saved.factoryLinks['e39-m5-launch'].start_month },
      france: { offer: Object.values(saved.offers)[0].title, date: Object.values(saved.offers)[0].reference_date, options: Object.values(saved.equipment).map(row => ({ option: row.option?.sa_code, package: row.package?.code, status: row.availability })) },
    },
    sources: { ...sources, typeArchive: type.source_url },
  };
}

function verifyRejections() {
  const wrongMarket = structuredClone(data);
  wrongMarket.offers[0].vehicle_type = 'bmw-e39-dt65';
  assert.throws(() => validate(wrongMarket), /Offer market mismatch/);
  const brokenEngine = structuredClone(data);
  brokenEngine.applications[0].family = 's62';
  assert.throws(() => validate(brokenEngine), /Engine family mismatch/);
  const brokenBody = structuredClone(data);
  brokenBody.types[0].body = 'touring';
  assert.throws(() => validate(brokenBody), /Type body mismatch/);
  const duplicate = structuredClone(data);
  duplicate.types.push(duplicate.types[0]);
  assert.throws(() => validate(duplicate), /Duplicate/);
  const gearbox = structuredClone(data);
  gearbox.transmissionLinks[0].observed_month = '2003-01';
  assert.throws(() => validate(gearbox), /outside application interval/);
  const scope = structuredClone(data);
  scope.factoryLinks[0].vehicle_type = 'bmw-e39-dt65';
  assert.throws(() => validate(scope), /one scope/);
}

async function main() {
  const db = process.env;
  if (db.NODE_ENV !== 'catalogue-import' || db.DATABASE_URL || db.DATABASE_HOST !== '127.0.0.1'
    || !/^dt65_pilot_[a-f0-9]{12}$/.test(db.DATABASE_NAME || '') || !db.DT65_TEST_OUTPUT) {
    throw new Error('Use the isolated DT65 PostgreSQL runner');
  }
  const context = await compileStrapi();
  const strapi = createStrapi({ ...context, serveAdminPanel: false });
  try {
    await strapi.load();
    verifyRejections();
    const first = await importFixture(strapi, data);
    const result = await verifyGraph(strapi, data);
    const repeated = await importFixture(strapi, data);
    assert.equal(first.counts.created, Object.values(data).flat().length);
    assert.equal(repeated.counts.unchanged, first.counts.created);
    assert.deepEqual(first.ids, repeated.ids);
    const modified = structuredClone(data);
    modified.applications[0].power_ps = 230;
    const revised = await importFixture(strapi, modified);
    assert.equal(revised.counts.updated, 1);
    await importFixture(strapi, data);
    assert.deepEqual(await verifyGraph(strapi, data), result);
    const invalid = structuredClone(data);
    invalid.series[0].title += ' transaction test';
    invalid.options[0].option_type = 'Not a real option type';
    await assert.rejects(importFixture(strapi, invalid));
    assert.deepEqual(await verifyGraph(strapi, data), result);
    const report = { first: first.counts, repeated: repeated.counts, updatedInTest: revised.counts.updated, databaseRollback: true, invalidFixturesRejected: 6, result };
    await writeFile(db.DT65_TEST_OUTPUT, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ first: report.first, repeated: report.repeated, databaseRollback: true }));
  } finally {
    const pool = strapi.db.connection.client.pool;
    for (let attempt = 0; attempt < 100 && (pool.numUsed() || pool.numPendingAcquires() || pool.numPendingCreates()); attempt++) await wait(25);
    await strapi.destroy();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
