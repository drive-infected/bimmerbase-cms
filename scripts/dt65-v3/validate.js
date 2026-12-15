const assert = require('node:assert/strict');
const { types, links } = require('./schema');
function inherit(...rows) {
  const result = {};
  for (const row of rows)
    for (const [field, value] of Object.entries(row || {})) {
      if (value == null || field === 'id') continue;
      assert(
        result[field] == null || result[field] === value,
        'conflict: ' + field,
      );
      result[field] = value;
    }
  return result;
}
function validate(data) {
  const index = {};
  for (const name of Object.keys(types)) {
    index[name] = new Map();
    for (const row of data[name]) {
      assert(
        row.catalogue_key && !index[name].has(row.catalogue_key),
        'duplicate key',
      );
      index[name].set(row.catalogue_key, row);
    }
  }
  for (const [name, rows] of Object.entries(data))
    for (const row of rows) {
      for (const [field, target] of Object.entries(links[name])) {
        if (row[field] != null || types[name][field].required)
          assert(index[target].has(row[field]), 'broken link: ' + field);
      }
      for (const field of ['start_month', 'end_month', 'observed_month'])
        if (row[field] != null)
          assert(/^\d{4}-(0[1-9]|1[0-2])$/.test(row[field]), 'month');
      if (row.start_month && row.end_month)
        assert(row.start_month <= row.end_month, 'period');
    }
  const codes = new Set();
  for (const c of data['model-code']) {
    assert(c.code && !codes.has(c.code), 'duplicate code');
    codes.add(c.code);
    if (c.body_name)
      assert.equal(
        index['body-name'].get(c.body_name).body_type,
        c.body_type,
        'body',
      );
    for (const n of [c.production_count, c.allocated_vins])
      if (n != null) assert(Number.isInteger(n) && n >= 0, 'count');
  }
  for (const e of data.engine) {
    const f = index['engine-family'].get(e.family),
      b = index.engine.get(e.base_engine);
    assert(f && (!b || (!b.base_engine && b.family === e.family)), 'hierarchy');
    const a = inherit(f.architecture, b?.architecture, e.architecture);
    const g = inherit(f.geometry, b?.geometry, e.geometry);
    const volume =
      (Math.PI / 4000) * g.bore_mm ** 2 * g.stroke_mm * a.cylinders;
    if (Number.isFinite(volume) && g.displacement_cc != null)
      assert(Math.abs(volume - g.displacement_cc) <= 1, 'geometry');
  }
  const combinations = new Set();
  for (const a of data['powertrain-application']) {
    const c = index['model-code'].get(a.model_code);
    const e = index.engine.get(a.engine);
    const f = index['engine-family'].get(e.family);
    const p = inherit(
      f.performance,
      index.engine.get(e.base_engine)?.performance,
      e.performance,
      a.performance,
    );
    const key = JSON.stringify([
      a.model_code,
      a.engine,
      a.gearbox,
      a.condition_key,
      a.start_month,
      a.end_month,
    ]);
    assert(!combinations.has(key), 'duplicate application');
    combinations.add(key);
    for (const m of [a.start_month, a.end_month, a.observed_month].filter(
      Boolean,
    ))
      assert(
        (!c.start_month || m >= c.start_month) &&
          (!c.end_month || m <= c.end_month),
        'outside model',
      );
    if (a.observed_month)
      assert(
        (!a.start_month || a.observed_month >= a.start_month) &&
          (!a.end_month || a.observed_month <= a.end_month),
        'outside application',
      );
    if (p.power_kw && p.power_ps)
      assert(Math.abs(p.power_kw / 0.73549875 - p.power_ps) < 1, 'units');
    if (p.power_kw && p.torque_nm && p.torque_rpm)
      assert((p.torque_nm * p.torque_rpm) / 9549.3 <= p.power_kw + 1, 'torque');
    if (p.power_kw && p.power_rpm && p.torque_nm)
      assert((p.power_kw * 9549.3) / p.power_rpm <= p.torque_nm + 2, 'power');
  }
  require('./trust').checkFacts(data, index);
}
module.exports = { validate, inherit };
