// All synthetic records live only inside this transaction.
const assert = require('node:assert/strict');
const { uid } = require('./schema');
module.exports = async function verifyVariants(app) {
  const docs = (name) => app.documents(uid(name));
  const finish = new Error('discard synthetic combinations');
  await assert.rejects(
    app.db.transaction(async () => {
      const add = async (name, key, data = {}) =>
        (await docs(name).create({ data: { catalogue_key: key, ...data } }))
          .documentId;
      const code = await add('model-code', 'test-code', { code: 'TEST' });
      const family = await add('engine-family', 'test-family');
      const base = await add('engine', 'test-base', { family });
      const variant = await add('engine', 'test-variant', {
        family,
        base_engine: base,
      });
      const first = await add('gearbox', 'test-A');
      const second = await add('gearbox', 'test-B');
      const application = 'powertrain-application';
      for (const [key, engine, gearbox] of [
        ['A', base, first],
        ['B', variant, second],
        ['C', variant, null],
      ]) {
        await add(application, 'test-' + key, {
          model_code: code,
          engine,
          gearbox,
          condition_key: key,
        });
      }
      const stored = await docs('model-code').findOne({
        documentId: code,
        populate: { applications: { populate: ['engine', 'gearbox'] } },
      });
      const pairs = stored.applications
        .map((x) => [x.engine.catalogue_key, x.gearbox?.catalogue_key ?? null])
        .sort();
      assert.deepEqual(pairs, [
        ['test-base', 'test-A'],
        ['test-variant', null],
        ['test-variant', 'test-B'],
      ]);
      await docs('engine-family').update({
        documentId: family,
        data: {
          technical_updates: [{ designation: 'TEST-TU', engines: [variant] }],
        },
      });
      const loaded = await docs('engine-family').findOne({
        documentId: family,
        populate: { technical_updates: { populate: ['engines'] } },
      });
      assert.deepEqual(
        loaded.technical_updates[0].engines.map((x) => x.documentId),
        [variant],
      );
      const engine = await docs('engine').findOne({
        documentId: base,
        populate: ['variants'],
      });
      assert.deepEqual(
        engine.variants.map((x) => x.documentId),
        [variant],
      );
      throw finish;
    }),
    (err) => err === finish,
  );
};
