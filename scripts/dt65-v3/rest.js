const fs = require('node:fs');
const assert = require('node:assert/strict');
const { uid } = require('./schema');
function setup() {
  const write = (dir, name, body) => {
    fs.mkdirSync('src/api/brief/' + dir, { recursive: true });
    fs.writeFileSync('src/api/brief/' + dir + '/' + name, body);
  };
  const localized = { i18n: { localized: true } };
  write(
    'content-types/brief',
    'schema.json',
    JSON.stringify({
      kind: 'collectionType',
      collectionName: 'bb_briefs',
      info: {
        singularName: 'brief',
        pluralName: 'briefs',
        displayName: 'Brief',
      },
      options: { draftAndPublish: false },
      pluginOptions: localized,
      attributes: {
        code: { type: 'string', pluginOptions: localized },
        summary: { type: 'text', pluginOptions: localized },
      },
    }),
  );
  write(
    'routes',
    'review.js',
    `module.exports={routes:[{method:'GET',path:'/review/:code',handler:'review.read',config:{auth:false}}]}`,
  );
  write(
    'controllers',
    'review.js',
    'module.exports={read:' + read.toString() + '}',
  );
}
async function read(ctx) {
  const { locale } = ctx.query;
  if (!['ru', 'en'].includes(locale))
    return ctx.badRequest('Unsupported locale');
  const docs = (n) => strapi.documents('api::' + n + '.' + n);
  const code = ctx.params.code;
  const vehicle = await docs('model-code').findFirst({
    filters: { code },
    populate: {
      model: {
        populate: {
          model_index: true,
          development: { populate: { generation: { populate: ['series'] } } },
        },
      },
      assembly_sites: { populate: ['plant', 'source'] },
      market: true,
      body_name: true,
      source: true,
      allocation_source: true,
      applications: {
        populate: {
          performance: true,
          vehicle: true,
          reference_vehicle: true,
          reference_source: true,
          engine: {
            populate: {
              aliases: true,
              family: { populate: ['architecture'] },
              geometry: true,
              source: true,
            },
          },
          gearbox: { populate: ['source'] },
          engine_source: true,
          gearbox_source: true,
        },
      },
    },
  });
  if (!vehicle) return ctx.notFound();
  const brief = await docs('brief').findFirst({ locale, filters: { code } });
  if (!brief) return ctx.notFound();
  ctx.body = {
    data: { locale: brief.locale, summary: brief.summary, vehicle },
  };
}
async function verify(app) {
  const locales = app.plugin('i18n').service('locales');
  if (!(await locales.findByCode('ru')))
    await locales.create({ code: 'ru', name: 'Russian (ru)' });
  const briefs = app.documents(uid('brief'));
  const en = await briefs.create({
    locale: 'en',
    data: {
      code: 'DT65',
      summary:
        'Fourth-generation 5 Series sedan for Russia with a three-litre straight-six and a five-speed automatic.',
    },
  });
  await briefs.update({
    documentId: en.documentId,
    locale: 'ru',
    data: {
      code: 'DT65',
      summary:
        'Седан пятой серии четвёртого поколения для России. Трёхлитровая рядная шестёрка и пятиступенчатая АКПП.',
    },
  });
  await app.server.mount();
  const server = app.server.httpServer;
  await new Promise((ok, fail) =>
    server.once('error', fail).listen(0, '127.0.0.1', ok),
  );
  const url = 'http://127.0.0.1:' + server.address().port + '/api/review/';
  const result = {};
  for (const lang of ['ru', 'en']) {
    const res = await fetch(url + 'DT65?locale=' + lang);
    if (res.status !== 200) throw Error(res.status + ' ' + (await res.text()));
    const { data } = await res.json();
    assert.equal(data.locale, lang);
    const v = data.vehicle,
      a = v.applications[0];
    assert.equal(v.applications.length, 1);
    assert.deepEqual(
      [
        v.code,
        v.model.development.generation.series.title,
        v.model.model_index.designation,
        a.engine.designation,
        a.gearbox.designation,
        a.reference_vehicle.length_mm,
      ],
      ['DT65', '5 Series', '530i', 'M54B30', 'A5S 325Z', 4775],
    );
    assert(!a.vehicle);
    assert.equal(a.engine.family.architecture.cylinders, 6);
    result[lang] = data;
  }
  assert.notEqual(result.ru.summary, result.en.summary);
  assert.deepEqual(result.ru.vehicle, result.en.vehicle);
  for (const [route, status] of [
    ['DT65?locale=fr', 400],
    ['ZZ99?locale=ru', 404],
  ]) {
    assert.equal((await fetch(url + route)).status, status);
  }
  if (process.env.DT65_BUILD)
    await require('node:util').promisify(
      require('node:child_process').execFile,
    )(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'build', '--webpack'],
      {
        cwd: process.env.DT65_BUILD,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: 'production',
          NEXT_TELEMETRY_DISABLED: '1',
          TMPDIR: process.env.TMPDIR,
          DT65_API: url,
        },
      },
    );
  return result;
}
module.exports = { setup, verify };
