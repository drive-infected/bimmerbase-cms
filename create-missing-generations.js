'use strict';

const { readFile } = require('node:fs/promises');

// Slugs already used in the catalogue. For other generations supply a reviewed
// JSON object mapping generation slug to series slug as the second argument.
const seriesByGeneration = {
  e61: '5-series', e64: '6-series', e66: '7-series', e67: '7-series',
  e68: '7-series', e81: '1-series', e82: '1-series', e86: 'z4',
  e88: '1-series', e91: '3-series', e92: '3-series', e93: '3-series',
};

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const files = args.filter(arg => arg !== '--apply');
  if (files.length > 2 || files.some(arg => arg.startsWith('--'))) {
    throw new Error('Usage: node create-missing-generations.js [source.json] [series-map.json] [--apply]');
  }
  const input = JSON.parse(await readFile(files[0] || 'all-model-codes-v2.json', 'utf8'));
  if (!input || Array.isArray(input) || typeof input !== 'object' || !Object.keys(input).length) {
    throw new Error('Expected an object keyed by generation slug');
  }
  const rows = new Map();
  const values = { body_raw: new Set(), market_raw: new Set(), steering: new Set(), engine_index: new Set() };
  const duplicateCodes = new Set();
  for (const [slug, entries] of Object.entries(input)) {
    if (!/^[a-z0-9-]+$/.test(slug) || !Array.isArray(entries)) throw new Error('Invalid generation group: ' + slug);
    for (const [index, row] of entries.entries()) {
      if (!row || typeof row.code !== 'string' || !row.code.trim()) throw new Error('Missing code at ' + slug + '[' + index + ']');
      const code = row.code.trim().toUpperCase();
      if (rows.has(code)) duplicateCodes.add(code);
      rows.set(code, slug);
      for (const [key, set] of Object.entries(values)) set.add(row[key] ?? null);
    }
  }
  console.log(JSON.stringify({ generations: Object.keys(input).length, uniqueCodes: rows.size,
    duplicateCodes: [...duplicateCodes], ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [...v].sort()])) }, null, 2));
  if (args.includes('--apply') && [...values.steering].some(s => !['LHD', 'RHD'].includes(s))) throw new Error('Review steering values');
  const base = process.env.STRAPI_URL;
  const token = process.env.STRAPI_API_TOKEN;
  if (!base) throw new Error('Set STRAPI_URL to read the catalogue');
  if (apply && !token) throw new Error('Set STRAPI_API_TOKEN for writes and draft inspection');
  async function request(path, data) {
    const url = new URL('/api/' + path, base);
    if (token && url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('HTTPS required for a remote token');
    const res = await fetch(url, { method: data ? 'POST' : 'GET', redirect: 'error',
      headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(data && { 'Content-Type': 'application/json' }) },
      body: data ? JSON.stringify({ data }) : undefined, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(res.status + ' ' + url.pathname + ': ' + (await res.text()).slice(0, 400));
    return res.json();
  }
  async function documents(collection, filters) {
    const bySlug = new Map();
    const params = new URLSearchParams({ ...filters, 'fields[0]': 'slug', 'pagination[pageSize]': '100', sort: 'id' });
    let page = 1;
    while (true) {
      params.set('pagination[page]', String(page));
      const result = await request(collection + '?' + params);
      for (const doc of result.data) {
        if (!doc.documentId || bySlug.has(doc.slug)) throw new Error('Invalid or ambiguous slug: ' + doc.slug);
        bySlug.set(doc.slug, doc.documentId);
      }
      if (page >= result.meta.pagination.pageCount) return bySlug;
      page++;
    }
  }
  const mapping = { ...seriesByGeneration, ...(files[1] && JSON.parse(await readFile(files[1], 'utf8'))) };
  const published = await documents('generations', { locale: 'en', status: 'published' });
  const drafts = token ? await documents('generations', { locale: 'en', status: 'draft' }) : new Map();
  const series = await documents('series', {});
  const missing = Object.keys(input).filter(slug => !published.has(slug));
  const blocked = missing.filter(slug => drafts.has(slug) || !series.has(mapping[slug]));
  console.log(JSON.stringify({ missing, reviewDraftOrSeries: blocked, existing: Object.fromEntries(published) }, null, 2));
  if (!apply) return;
  if (blocked.length) throw new Error('Resolve draft-only generations or missing series mappings before applying');
  for (const slug of missing) {
    const { data } = await request('generations?locale=en&status=published', {
      slug, title: slug.toUpperCase(), description: [], series: series.get(mapping[slug]),
    });
    if (data?.slug !== slug || !data.documentId || !data.publishedAt) throw new Error('Verify creation of ' + slug);
    console.log(slug, data.documentId);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
