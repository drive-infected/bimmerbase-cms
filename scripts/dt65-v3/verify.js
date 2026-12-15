const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const { emit, uid, types, links } = require('./schema');
const { validate, inherit } = require('./validate');
const data = require('./fixture');
const appType = 'powertrain-application';
function rejectionTests() {
  const tests = [
    [
      /grade/,
      (d) =>
        (d.source.find((s) => s.catalogue_key === 'training').primary_document =
          false),
    ],
    [
      /grade/,
      (d) =>
        (d.source.find((s) => s.catalogue_key === 'decode').origin = 'bmw'),
    ],
    [
      /grade/,
      (d) =>
        (d.citation.find((c) => c.catalogue_key === 'decode-plant').normalized =
          'other'),
    ],
    [
      /fact value/,
      (d) =>
        (d.citation.find((c) => c.catalogue_key === 'period').normalized =
          '2000-01'),
    ],
    [/field path/, (d) => (d.fact[0].field_path = 'geometry.unknown')],
    [/fact value/, (d) => (d['model-code'][0].production_count = 684)],
    [
      /grade/,
      (d) => (d.fact.find((f) => f.catalogue_key === 'dt65-start').grade = 'B'),
    ],
    [
      /duplicate fact/,
      (d) => d.fact.push({ ...d.fact[0], catalogue_key: 'same' }),
    ],
    [/geometry/, (d) => (d.engine[0].geometry.stroke_mm = 75)],
    [/units/, (d) => (d[appType][0].performance.power_ps = 170)],
    [/torque/, (d) => (d[appType][0].performance.torque_rpm = 6500)],
    [/power/, (d) => (d[appType][0].performance.power_rpm = 3000)],
    [/month/, (d) => (d['model-code'][0].start_month = '2000-13')],
    [/period/, (d) => (d['model-code'][0].end_month = '1999-01')],
    [/outside model/, (d) => (d[appType][0].observed_month = '2003-01')],
    [/body/, (d) => (d['model-code'][0].body_type = 'coupe')],
    [/count/, (d) => (d['model-code'][0].production_count = -1)],
    [
      /duplicate application/,
      (d) => d[appType].push({ ...d[appType][0], catalogue_key: 'copy' }),
    ],
    [/broken link/, (d) => (d[appType][0].gearbox = 'missing')],
    [/hierarchy/, (d) => (d.engine[0].base_engine = 'm54b30')],
    [/conflict/, (d) => (d.engine[0].architecture = { cylinders: 4 })],
    [
      /duplicate code/,
      (d) =>
        d['model-code'].push({ ...d['model-code'][0], catalogue_key: 'copy' }),
    ],
  ];
  return tests.map(([pattern, change]) => {
    const d = structuredClone(data);
    change(d);
    assert.throws(() => validate(d), pattern);
    return pattern.source;
  });
}
function matches(actual, expected) {
  if (expected && typeof expected === 'object')
    return Object.entries(expected).every(([k, v]) => matches(actual?.[k], v));
  return typeof expected === 'number'
    ? actual != null && Number(actual) === expected
    : actual === expected;
}
async function importData(app, fixture) {
  validate(fixture);
  return app.db.transaction(async () => {
    const ids = {},
      counts = { created: 0, updated: 0, unchanged: 0 };
    for (const [name, rows] of Object.entries(fixture)) {
      const docs = app.documents(uid(name));
      ids[name] = {};
      for (const row of rows) {
        const payload = { ...row };
        const existing = await docs.findFirst({
          filters: { catalogue_key: row.catalogue_key },
          populate: '*',
        });
        const current = { ...existing };
        for (const [k, target] of Object.entries(links[name]))
          if (row[k]) {
            payload[k] = ids[target][row[k]];
            assert(payload[k], 'dependencies must be imported first');
            current[k] = existing?.[k]?.documentId;
          }
        let result = existing;
        if (!existing) {
          result = await docs.create({ data: payload });
          counts.created++;
        } else if (!matches(current, payload)) {
          result = await docs.update({
            documentId: existing.documentId,
            data: payload,
          });
          counts.updated++;
        } else counts.unchanged++;
        ids[name][row.catalogue_key] = result.documentId;
      }
    }
    return { counts, ids };
  });
}
async function readGraph(app, ids) {
  const rows = {};
  let edges = 0,
    reverse = 0;
  for (const [name, items] of Object.entries(data)) {
    const stored = await app.documents(uid(name)).findMany({ populate: '*' });
    assert.equal(stored.length, items.length);
    rows[name] = [];
    for (const row of items) {
      const item = stored.find(
        (x) => x.documentId === ids[name][row.catalogue_key],
      );
      assert(item);
      const actual = {};
      for (const k of Object.keys(row)) {
        const attr = types[name][k];
        if (links[name][k]) {
          const target = links[name][k];
          assert.equal(item[k].documentId, ids[target][row[k]]);
          actual[k] = item[k].catalogue_key;
          edges++;
          if (attr.inversedBy) {
            const parent = await app.documents(uid(target)).findOne({
              documentId: item[k].documentId,
              populate: [attr.inversedBy],
            });
            assert(
              parent[attr.inversedBy].some(
                (x) => x.documentId === item.documentId,
              ),
            );
            reverse++;
          }
        } else actual[k] = item[k];
      }
      assert(matches(actual, row), name);
      rows[name].push(actual);
    }
  }
  require('./trust').checkFacts(
    rows,
    Object.fromEntries(
      Object.entries(rows).map(([k, v]) => [
        k,
        new Map(v.map((r) => [r.catalogue_key, r])),
      ]),
    ),
  );
  const [motor] = rows.engine;
  const architecture = inherit(
    rows['engine-family'][0].architecture,
    motor.architecture,
  );
  assert.equal(architecture.cylinders, 6);
  assert.equal(rows['model-code'][0].allocated_vins, 96 + 324 + 264);
  const appDoc = await app.documents(uid(appType)).findFirst({
    populate: {
      engine: { populate: ['family'] },
      model_code: true,
      gearbox: true,
    },
  });
  assert.deepEqual(
    [
      appDoc.model_code.code,
      appDoc.engine.family.designation,
      appDoc.engine.designation,
      appDoc.gearbox.designation,
    ],
    ['DT65', 'M54', 'M54B30', 'A5S 325Z'],
  );
  return { rows, edges, reverse };
}
async function main() {
  const env = process.env;
  assert(
    env.NODE_ENV === 'catalogue-import' &&
      !env.DATABASE_URL &&
      env.DATABASE_HOST === '127.0.0.1' &&
      /^dt65_pilot_[a-f0-9]{12}$/.test(env.DATABASE_NAME) &&
      env.DT65_TEST_OUTPUT,
  );
  emit();
  require('./rest').setup();
  validate(data);
  const rejected = rejectionTests();
  const app = createStrapi({
    ...(await compileStrapi()),
    serveAdminPanel: false,
  });
  try {
    await app.load();
    const first = await importData(app, data);
    const graph = await readGraph(app, first.ids);
    const repeated = await importData(app, data);
    assert.equal(first.counts.created, Object.values(data).flat().length);
    assert.equal(repeated.counts.unchanged, first.counts.created);
    assert.deepEqual(first.ids, repeated.ids);
    const changed = structuredClone(data);
    changed.gearbox[0].manufacturer = 'Test';
    assert.equal((await importData(app, changed)).counts.updated, 1);
    await importData(app, data);
    const bad = structuredClone(data);
    bad.market[0].title = 'Rollback';
    bad.gearbox[0].transmission_type = 'impossible';
    await assert.rejects(
      importData(app, bad),
      /transmission_type|enum|one of|valid value/i,
    );
    await require('./edge-tests')(app);
    assert.deepEqual(await readGraph(app, first.ids), graph);
    const result = {
      first: first.counts,
      repeated: repeated.counts,
      rollback: true,
      syntheticPairs: true,
      unknownGearbox: true,
      technicalUpdate: true,
      variant: true,
      update: true,
      rejected,
      edges: graph.edges,
      reverse: graph.reverse,
    };
    result.rest = await require('./rest').verify(app);
    writeFileSync(
      env.DT65_TEST_OUTPUT,
      JSON.stringify({ ...result, rows: graph.rows }, null, 2),
    );
    console.log(JSON.stringify({ ...result, rest: Object.keys(result.rest) }));
  } finally {
    await app.destroy();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
