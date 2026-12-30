'use strict';

const build = require('../../../../scripts/catalogue/vehicle-manifest');
const { validateManifest } = require('../../../../scripts/catalogue/catalogue-audit');

// Only release reviewed labels. Editorial additions require separate review.
let approved;
function labels() {
  if (!approved) {
    const m = build('e46');
    validateManifest(m);
    const engines = new Map(m.engines.map(e => [e.catalogue_key, e.designation]));
    approved = m.applications.filter(a => a.vehicle_type && a.engine)
      .map(a => ({ ...a, label: engines.get(a.engine) }));
  }
  return approved;
}

module.exports = ({ strapi }) => ({
  async engines(ctx) {
    const { generation } = ctx.params;
    if (process.env.CATALOGUE_READ_V1 !== '1' || !['E38','E39','E46'].includes(generation)) {
      return ctx.notFound();
    }
    const reviewed = labels().filter(a => a.development_code === generation);
    if (!reviewed.length) return { data: [], version: 1 };
    const records = await strapi.documents('api::engine-application.engine-application').findMany({
      filters: { catalogue_key: { $in: reviewed.map(a => a.catalogue_key) } },
      populate: { engine: { populate: ['family'] }, family: true, model_code: true, vehicle_type: true },
    });
    const ids = records.map(r => r.model_code?.documentId).filter(Boolean);
    if (!ids.length) return { data: [], version: 1 };
    const publishedCodes = await strapi.documents('api::model-code.model-code').findMany({
      filters: { documentId: { $in: ids } }, status: 'published', populate: ['generation'],
    });
    const data = [];
    for (const a of reviewed) {
      const row = records.find(r => r.catalogue_key === a.catalogue_key);
      if (!row?.model_code?.documentId || row.model_code.code !== a.source_type_code
        || row.development_code !== generation || row.source_type_code !== a.source_type_code
        || row.vehicle_type?.catalogue_key !== a.vehicle_type || row.vehicle_type.type_code !== a.source_type_code
        || row.vehicle_type.development_code !== generation || row.engine?.catalogue_key !== a.engine
        || row.engine.designation !== a.label || row.engine.family?.catalogue_key !== a.family
        || row.family?.catalogue_key !== a.family || Number(row.power_kw) !== a.power_kw) continue;
      const published = publishedCodes.find(m => m.documentId === row.model_code.documentId);
      if (published?.generation?.title === generation && published.code === a.source_type_code) {
        data.push({ generation, code: a.source_type_code, engine: a.label });
      }
    }
    ctx.set('Cache-Control', 'public, max-age=60');
    return { data, version: 1 };
  },
});
