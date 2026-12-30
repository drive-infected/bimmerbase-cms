'use strict';

const isMissing = value => value == null || (typeof value === 'string' && !value.trim());
const decimalFields = new Set(['bore_mm', 'stroke_mm', 'compression_ratio', 'power_kw', 'torque_nm']);
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function validateManifest(manifest, scope = manifest.scope ?? 'pilot') {
  const issues = [];
  const index = {};
  for (const group of ['families', 'engines', 'designations', 'bodies', 'markets', 'types', 'applications']) {
    index[group] = new Map();
    for (const row of manifest[group] ?? []) {
      const key = row.catalogue_key;
      if (typeof key !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) || index[group].has(key)) {
        issues.push(`${group}: invalid or duplicate key ${key}`);
      }
      index[group].set(key, row);
      if (group !== 'bodies' && group !== 'markets') {
        if (!URL.canParse(row.source_url) || new URL(row.source_url).protocol !== 'https:') {
          issues.push(`${key}: missing or invalid source URL`);
        }
      }
      const start = row.production_start_month;
      const end = row.production_end_month;
      if ((!isMissing(start) && !monthPattern.test(start))
        || (!isMissing(end) && !monthPattern.test(end))
        || (start && end && start > end)) {
        issues.push(`${key}: invalid production period`);
      }
      for (const field of ['power_kw', 'power_rpm', 'torque_nm', 'torque_rpm', 'displacement_cc', 'bore_mm', 'stroke_mm', 'compression_ratio']) {
        if (!isMissing(row[field]) && (typeof row[field] !== 'number' || !Number.isFinite(row[field]) || row[field] <= 0)) {
          issues.push(`${key}: invalid ${field}`);
        } else if (!isMissing(row[field]) && decimalFields.has(field)
          && (row[field] >= 1e7 || Number(row[field].toFixed(3)) !== row[field])) {
          issues.push(`${key}: ${field} exceeds decimal(10,3)`);
        }
      }
    }
  }

  for (const type of index.types.values()) {
    if (typeof type.type_code !== 'string' || !/^[A-Z0-9]{4}$/.test(type.type_code)
      || !['RWD', 'AWD', 'FWD'].includes(type.drivetrain) || !['LHD', 'RHD'].includes(type.steering)
      || !type.model_designation || !type.development_code
      || index.bodies.get(type.body)?.display_name !== type.body_style
      || index.markets.get(type.destination_market)?.display_name !== type.market_label) {
      issues.push(`${type.catalogue_key}: invalid vehicle dimensions or missing lookup`);
    }
  }
  for (const engine of index.engines.values()) {
    if (!index.families.has(engine.family)) issues.push(`${engine.catalogue_key}: unknown family`);
  }
  for (const alias of index.designations.values()) {
    if (!index.engines.has(alias.engine)) issues.push(`${alias.catalogue_key}: unknown engine designation target`);
  }
  for (const application of index.applications.values()) {
    const type = index.types.get(application.vehicle_type);
    const engine = index.engines.get(application.engine);
    if ((application.vehicle_type && !type)
      || (type && (type.type_code !== application.source_type_code
        || type.development_code !== application.development_code
        || type.market_label !== application.market_label))
      || (application.family && !index.families.has(application.family))
      || (application.engine && (!engine || engine.family !== application.family))) {
      issues.push(`${application.catalogue_key}: inconsistent vehicle or engine relations`);
    }
  }
  require('./archive-integrity')(manifest, index, scope, issues);
  if (issues.length) throw new Error(`Invalid catalogue manifest:\n${issues.join('\n')}`);
}

function legacyMatches(model, expected) {
  return Boolean(expected.source_type_code && expected.development_code
    && model.code === expected.source_type_code
    && model.generation?.title === expected.development_code);
}

function editorConflict(app, expected) {
  const family = app.family?.catalogue_key;
  const engineFamily = app.engine?.family?.catalogue_key;
  if (app.engine && (!engineFamily || engineFamily !== family || engineFamily !== expected.family)) {
    return 'incompatible engine family';
  }
  if (app.engine && expected.engine && app.engine.catalogue_key !== expected.engine) return 'incompatible exact engine';
  if (app.family && expected.family && family !== expected.family) return 'incompatible family';
  if (app.vehicle_type && expected.vehicle_type && app.vehicle_type.catalogue_key !== expected.vehicle_type) return 'incompatible vehicle_type';
  if (!expected.family && app.family) return 'unverified family';
  if (app.model_code && !legacyMatches(app.model_code, expected)) {
    return 'incompatible model_code';
  }
  if (!expected.vehicle_type && app.vehicle_type) return 'unexpected vehicle_type';
}

async function auditCatalogue(strapi, collections, manifest) {
  const report = {};
  const issues = [];

  for (const [group, uid] of Object.entries(collections)) {
    const attributes = strapi.getModel(uid).attributes;
    const fields = Object.keys(attributes);
    const populate = {};
    for (const field of fields) {
      if (attributes[field].type === 'relation' && !attributes[field].private) populate[field] = true;
    }
    if (group === 'applications') {
      populate.engine = { populate: ['family'] };
      populate.model_code = { populate: ['generation'] };
    }
    const rows = await strapi.documents(uid).findMany({ populate });
    if (Array.isArray(manifest[group])) {
      const expected = new Map((manifest[group] ?? []).map(row => [row.catalogue_key, row]));
      for (const row of rows) {
        const key = row.catalogue_key;
        const target = expected.get(key);
        if (!target) issues.push(`${group}: unexpected or duplicate ${key}`);
        else {
          for (const [field, value] of Object.entries(target)) {
            const actual = attributes[field]?.type === 'relation' ? row[field]?.catalogue_key : row[field];
            const match = typeof value === 'number' && typeof actual === 'string'
              ? actual.trim() !== '' && Number(actual) === value
              : require('node:util').isDeepStrictEqual(actual ?? null, value ?? null);
            if (!match) issues.push(key + ': mismatch ' + field);
          }
        }
        if (target && group === 'applications') {
          const conflict = editorConflict(row, target);
          if (conflict) issues.push(`${key}: ${conflict}`);
        }
        expected.delete(key);
      }
      for (const key of expected.keys()) issues.push(`${group}: missing ${key}`);
    }
    if (group === 'factoryLinks' || group === 'transmissionLinks') {
      for (const row of rows) {
        const { start_month: start, end_month: end, source_url: url } = row;
        if (!URL.canParse(url) || new URL(url).protocol !== 'https:'
          || (start && !monthPattern.test(start)) || (end && !monthPattern.test(end))
          || (start && end && start > end)) issues.push(`${row.catalogue_key}: invalid link source or period`);
      }
    }
    const missing = {};
    for (const field of fields) {
      if (['createdAt', 'updatedAt', 'publishedAt', 'createdBy', 'updatedBy', 'locale', 'localizations'].includes(field)) continue;
      const blanks = rows.filter(row => isMissing(row[field]) || (Array.isArray(row[field]) && !row[field].length));
      missing[field] = blanks.length;
      if (attributes[field].required && blanks.length) issues.push(`${group}.${field}: ${blanks.length} required values missing`);
    }
    report[group] = { total: rows.length, missing };
  }
  return { report, issues };
}

module.exports = { legacyMatches, validateManifest, auditCatalogue, editorConflict };
