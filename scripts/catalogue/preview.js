'use strict';

const http = require('node:http');
const { auditCollections } = require('./import-engine-pilot');
const { auditCatalogue, validateManifest } = require('./catalogue-audit');
const manifest = require('./vehicle-manifest')('e46');

// One audited snapshot. No public Strapi route, admin API or arbitrary populate.
async function snapshot(cms) {
  validateManifest(manifest);
  return cms.db.transaction(async ({ trx }) => {
    await trx.raw('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const { issues } = await auditCatalogue(cms, auditCollections, manifest);
    if (issues.length) throw new Error(issues.slice(0, 10).join('\n'));
    const apps = await cms.documents(auditCollections.applications).findMany({
      populate: ['vehicle_type', 'family', 'engine'], sort: ['catalogue_key:asc'],
    });
    const data = apps.filter(a => a.vehicle_type).map(a => {
      const t = a.vehicle_type;
      return {
        key: t.catalogue_key, generation: t.development_code, code: t.type_code,
        model: t.model_designation, body: t.body_style, market: t.market_label,
        drive: t.drivetrain, steering: t.steering,
        start: t.production_start_month ?? null, end: t.production_end_month ?? null,
        family: a.family?.designation ?? null, engine: a.engine?.designation ?? null,
        powerKw: a.power_kw == null ? null : Number(a.power_kw),
        source: a.source_url,
      };
    });
    if (data.length !== manifest.types.length || new Set(data.map(t => t.key)).size !== data.length) {
      throw new Error('Expected exactly one application per pilot vehicle type');
    }
    return data;
  });
}

function server(data) {
  return http.createServer((req, res) => {
    function send(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    }
    if (req.method !== 'GET') return send(405, { error: 'read_only' });
    if (!req.url.startsWith('/api/v1/vehicles')) return send(404, { error: 'not_found' });
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
    if (pathname !== '/api/v1/vehicles') return send(404, { error: 'not_found' });
    const filters = { generation: /^E(38|39|46)$/, code: /^[A-Z0-9]{4}$/, page: /^[1-9]\d{0,3}$/ };
    for (const [k,v] of q) {
      if (!Object.hasOwn(filters,k) || !filters[k].test(v) || q.getAll(k).length !== 1) {
        return send(400, { error: 'invalid_filter' });
      }
    }
    const page = Number(q.get('page') || 1);
    const rows = data.filter(t => ['generation','code'].every(k => !q.has(k) || q.get(k) === t[k]));
    send(200, { data: rows.slice((page-1)*25,page*25),
      meta: { version: 1, preview: true, page, pageSize: 25, total: rows.length } });
  });
}

async function start() {
  const env = process.env;
  if (env.NODE_ENV !== 'catalogue-import' || env.DATABASE_URL || env.DATABASE_HOST !== '127.0.0.1'
    || !['catalogue_preview','catalogue_ci'].includes(env.DATABASE_NAME)) {
    throw new Error('Use an isolated local catalogue_preview database');
  }
  const { compileStrapi, createStrapi } = require('@strapi/strapi');
  const cms = createStrapi({ ...await compileStrapi(), serveAdminPanel: false });
  let data;
  try {
    await cms.load();
    data = await snapshot(cms);
  } finally {
    await cms.destroy();
  }
  server(data).listen(4317, '127.0.0.1', () => console.log('Catalogue preview ready', data.length));
}

module.exports = { snapshot, server };
if (require.main === module) start().catch(error => { console.error(error); process.exitCode = 1; });
