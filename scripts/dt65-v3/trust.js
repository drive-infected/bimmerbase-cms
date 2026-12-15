'use strict';
const assert = require('node:assert/strict');
const { types, components } = require('./schema');

// Context can explain a decision but cannot cast a vote. A domain is not a root.
function evaluate(items, sources, reviewNote) {
  const roots = new Set(),
    values = new Set();
  let primary = false;
  for (const c of items) {
    const s = sources.get(c.source);
    assert(s && c.observation?.trim() && c.locator?.trim(), 'citation');
    if (c.kind === 'context') continue;
    assert(
      ['direct', 'support'].includes(c.kind) && c.normalized?.trim(),
      'value',
    );
    values.add(c.normalized);
    const root = s.origin?.trim().toLowerCase();
    if (root && !['unknown', 'unreviewed'].includes(root)) roots.add(root);
    if (c.kind === 'direct' && s.primary_document === true) primary = true;
  }
  if (values.size > 1) return 'D';
  if (!values.size) return 'E';
  if (primary) return 'A';
  return roots.size >= 2 && reviewNote?.trim() ? 'B' : 'C';
}
function checkFacts(data, index) {
  const seen = new Set(),
    citations = new Map();
  for (const c of data.citation) {
    if (!citations.has(c.fact)) citations.set(c.fact, []);
    citations.get(c.fact).push(c);
  }
  for (const f of data.fact) {
    const row = index[f.subject_type]?.get(f.subject_key);
    assert(row && f.scope?.trim() && f.field_path, 'subject');
    const key = JSON.stringify([
      f.subject_type,
      f.subject_key,
      f.field_path,
      f.scope,
    ]);
    assert(!seen.has(key), 'duplicate fact');
    seen.add(key);
    let fields = types[f.subject_type],
      value = row;
    for (const part of f.field_path.split('.')) {
      assert(fields && Object.hasOwn(fields, part), 'field path');
      const attr = fields[part];
      fields = components[attr.component?.split('.')[1]];
      value = value?.[part];
    }
    const items = citations.get(f.catalogue_key) || [];
    const grade = evaluate(items, index.source, f.review_note);
    assert.equal(f.grade, grade, 'grade');
    if (['D', 'E'].includes(grade)) assert(value == null, 'fact value');
    else
      assert(
        value != null &&
          String(value) === items.find((c) => c.kind !== 'context').normalized,
        'fact value',
      );
  }
}
module.exports = { checkFacts, evaluate };
