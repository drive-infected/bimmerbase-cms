'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const build = require('./vehicle-manifest');
const { validateManifest, auditCatalogue, editorConflict } = require('./catalogue-audit');
const { sameValue, importPilot } = require('./import-engine-pilot');

const app = (m, code) => m.applications.find(row => row.source_type_code === code);

test('pilot and cumulative archive scopes', () => {
  validateManifest(require('./engine-pilot.json'));
  for (const [scope, count] of [['e38', 70], ['e39', 243], ['e46', 527]]) {
    const m = build(scope);
    validateManifest(m, scope);
    assert.equal(new Set(m.types.map(t => t.type_code)).size, count);
    assert.equal(m.applications.length, count + 2);
  }
  const m = build('e46');
  assert.equal(new Set(m.types.map(t => t.source_url)).size, 16);
  assert.equal(m.types.filter(t => t.production_start_month == null).length, 7);
  assert.deepEqual(m.unresolvedTypes.map(t => t.code), ['9252']);
  assert.deepEqual(m.unresolvedEngineTypes.map(t => t.code).sort(), ['EL51', 'EU51']);
  for (const [code, body] of [['DT51', 'sedan'], ['DS51', 'touring']]) {
    const row = app(m, code);
    const type = m.types.find(t => t.catalogue_key === row.vehicle_type);
    assert.deepEqual([type.body, type.destination_market, type.steering, type.drivetrain,
      row.family, row.power_kw], [body, 'europe', 'LHD', 'RWD', 'm54', 170]);
  }
});

for (const [name, mutate] of Object.entries({
  'missing type and application': m => {
    const type = m.types.pop();
    m.applications = m.applications.filter(a => a.vehicle_type !== type.catalogue_key);
  },
  'orphan type': m => m.applications.pop(),
  'extra application': m => m.applications.push({ ...m.applications[0], catalogue_key: 'extra' }),
  'extra type': m => m.types.push({ ...m.types[0], catalogue_key: 'extra' }),
  'duplicate code': m => { m.types[1].type_code = m.types[0].type_code; },
  'excess decimal precision': m => { m.engines[0].bore_mm = 84.1251; },
  'changed power': m => { app(m, 'DT51').power_kw++; },
  'incorrect family': m => { app(m, 'DS51').family = 's62'; },
  'invented exact engine': m => { app(m, 'DT66').engine = 'm54b30'; },
  'EL51 guessed family': m => { app(m, 'EL51').family = 'm54'; },
  'EU51 missing rating': m => { delete app(m, 'EU51').power_kw; },
  'missing 9252 report': m => { m.unresolvedTypes = []; },
  'invented period': m => { app(m, 'GF25').production_start_month = '1999-01'; },
  'changed evidence': m => { m.types[0].source_values.Motor = 'M54'; },
  'misclassified Europe': m => { m.markets.find(x => x.catalogue_key === 'europe').territory_kind = 'country'; },
})) {
  test('reject ' + name, () => {
    const m = build('e46');
    mutate(m);
    assert.throws(() => validateManifest(m), /Invalid catalogue manifest/);
  });
}

test('editor relations and decimal comparison', () => {
  const family = { catalogue_key: 'm54' };
  const existing = { family, engine: { family } };
  assert.equal(editorConflict(existing, { family: 'm54' }), undefined);
  assert.ok(editorConflict(existing, { family: 's62' }));
  assert.ok(editorConflict({ family }, {}));
  assert.ok(editorConflict({ model_code: { code: 'DS51' } }, { source_type_code: 'DT51' }));
  assert.ok(sameValue('84.000', 84));
  assert.ok(!sameValue(null, 0));
  assert.ok(!sameValue({ a: 1, b: 2 }, { a: 1 }));
});

test('missing model_code stays visible with vehicle_type', async () => {
  const db = { transaction: fn => fn({ trx: { raw: async () => {} } }) };
  const documents = () => ({ findFirst: async () => null });
  const result = await importPilot({ db, documents }, build('e46'), false);
  assert.equal(result.missingModelCodes.length, 527);
  assert.ok(result.missingModelCodes.includes('DT51'));
});

test('audit rejects extra, missing and duplicate records and invalid link evidence', async () => {
  const rows = { types: [{ catalogue_key: 'x' }, { catalogue_key: 'x' }, { catalogue_key: 'z' }],
    factoryLinks: [{ catalogue_key: 'plant', source_url: 'invalid' }],
    transmissionLinks: [{ catalogue_key: 'gear', source_url: 'https://example.org', start_month: '2000-13' }] };
  const strapi = { getModel: () => ({ attributes: {} }), documents: uid => ({ findMany: async () => rows[uid] }) };
  const result = await auditCatalogue(strapi, { types: 'types', factoryLinks: 'factoryLinks',
    transmissionLinks: 'transmissionLinks' }, { types: [{ catalogue_key: 'x' }, { catalogue_key: 'y' }] });
  assert.equal(result.issues.length, 5);
});

test('reject silent reassignment even inside the same engine family', () => {
  const family = { catalogue_key: 'm54' };
  const expected = { family: 'm54', engine: 'm54b30', vehicle_type: 'bmw-e39-dt65' };
  assert.match(editorConflict({ family, engine: { family, catalogue_key: 'm54b25' } }, expected), /exact engine/);
  assert.match(editorConflict({ family: { catalogue_key: 'm52' } }, expected), /family/);
  assert.match(editorConflict({ vehicle_type: { catalogue_key: 'bmw-e39-dt51' } }, expected), /vehicle_type/);
});

test('legacy codes need the correct generation', () => {
  const expected = { source_type_code: 'EA81', development_code: 'E63' };
  for (const title of [undefined, 'E24', 'E63']) {
    const model_code = { code: 'EA81', generation: { title } };
    assert.equal(Boolean(editorConflict({ model_code }, expected)), title !== 'E63');
  }
});

test('E39 530i: only reviewed 170 kW applications receive M54B30', () => {
  const m = build('e46');
  assert.equal(app(m,'DT65').engine,'m54b30');
  assert.equal(app(m,'DT66').engine,undefined);
  assert.equal(m.applications.filter(a=>a.development_code==='E39' && a.engine==='m54b30').length,12);
  delete app(m,'DT65').engine;
  assert.throws(()=>validateManifest(m),/unexpected engine/);
});
