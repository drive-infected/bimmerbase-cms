'use strict';
const fs = require('node:fs');
const path = require('node:path');
const str = { type: 'string' },
  int = { type: 'integer' },
  dec = { type: 'decimal' };
const month = { ...str, regex: '^[0-9]{4}-(0[1-9]|1[0-2])$' };
const choices = (...values) => ({ type: 'enumeration', enum: values });
const relation = (name, inversedBy, required = false) => ({
  type: 'relation',
  relation: 'manyToOne',
  target: uid(name),
  inversedBy,
  required,
});
const uid = (name) => 'api::' + name + '.' + name;
const component = (key, repeatable = false) => ({
  type: 'component',
  component: 'tech.' + key,
  repeatable,
});
const specs = {
  architecture: component('architecture'),
  geometry: component('geometry'),
  performance: component('performance'),
};
const components = {
  architecture: {
    cylinders: int,
    layout: choices('inline', 'v', 'flat'),
    fuel: str,
    valves_per_cylinder: int,
    vanos: choices('none', 'single', 'double'),
  },
  geometry: {
    displacement_cc: int,
    bore_mm: dec,
    stroke_mm: dec,
    compression_ratio: dec,
  },
  performance: {
    power_ps: int,
    power_kw: dec,
    power_rpm: int,
    torque_nm: dec,
    torque_rpm: int,
  },
  update: {
    designation: str,
    description: { type: 'text' },
    engines: {
      type: 'relation',
      relation: 'manyToMany',
      target: uid('engine'),
    },
  },
  vehicle: {
    length_mm: int,
    width_mm: int,
    height_mm: int,
    wheelbase_mm: int,
    mass_kg: dec,
    mass_standard: str,
    acceleration_s: dec,
    top_speed_kmh: int,
    consumption_l_100km: dec,
    cycle: str,
  },
};
const body = choices(
  'sedan',
  'touring',
  'coupe',
  'convertible',
  'hatchback',
  'roadster',
  'suv',
);
const range = { start_month: month, end_month: month };

const types = {
  source: {
    title: str,
    url: str,
    scope: str,
    origin: str,
    primary_document: { type: 'boolean' },
  },
  fact: {
    subject_type: str,
    subject_key: str,
    field_path: str,
    scope: str,
    grade: choices('A', 'B', 'C', 'D', 'E'),
    review_note: { type: 'text' },
  },
  citation: {
    fact: relation('fact', 'citations', true),
    source: relation('source', 'citations', true),
    locator: str,
    observation: { type: 'text' },
    normalized: str,
    kind: choices('direct', 'support', 'context'),
  },
  'car-series': { title: str },
  generation: { series: relation('car-series', 'generations'), ordinal: int },
  development: {
    generation: relation('generation', 'developments'),
    designation: str,
  },
  'model-index': { designation: str },
  'vehicle-model': {
    development: relation('development', 'models'),
    model_index: relation('model-index', 'models'),
  },
  'body-name': { title: str, body_type: body },
  market: { title: str },
  plant: { title: str, city: str },
  'model-code': {
    code: { ...str, unique: true },
    model: relation('vehicle-model', 'codes'),
    body_type: body,
    body_name: relation('body-name', 'codes'),
    market: relation('market', 'codes'),
    drive_type: choices('RWD', 'FWD', 'AWD'),
    steering: choices('LHD', 'RHD'),
    ...range,
    production_count: int,
    allocated_vins: int,
    allocation_source: relation('source'),
    lci: { type: 'boolean' },
  },
  assembly: {
    model_code: relation('model-code', 'assembly_sites'),
    plant: relation('plant', 'assignments'),
    ...range,
    evidence: choices('direct', 'corroborated'),
  },
  'engine-family': {
    designation: str,
    ...specs,
    technical_updates: component('update', true),
  },
  engine: {
    designation: str,
    family: relation('engine-family', 'engines'),
    base_engine: relation('engine', 'variants'),
    revision_number: int,
    performance_class: str,
    ...specs,
  },
  'engine-alias': { designation: str, engine: relation('engine', 'aliases') },
  gearbox: {
    designation: str,
    manufacturer: str,
    manufacturer_designation: str,
    gear_count: int,
    transmission_type: choices(
      'manual',
      'automatic',
      'automated_manual',
      'dual_clutch',
      'cvt',
    ),
  },
  'powertrain-application': {
    model_code: relation('model-code', 'applications', true),
    engine: relation('engine', 'applications', true),
    gearbox: relation('gearbox', 'applications'),
    ...range,
    observed_month: month,
    engine_position: str,
    orientation: str,
    transmission_designation: str,
    condition_key: str,
    performance: component('performance'),
    vehicle: component('vehicle'),
    reference_vehicle: component('vehicle'),
    reference_scope: str,
    reference_source: relation('source'),
    engine_source: relation('source'),
    gearbox_source: relation('source'),
  },
};
const links = {};
for (const [name, fields] of Object.entries(types)) {
  if (!['source', 'fact', 'citation'].includes(name))
    fields.source = relation('source');
  links[name] = {};
  for (const [field, a] of Object.entries(fields)) {
    if (a.relation !== 'manyToOne') continue;
    const target = a.target.split('.')[1];
    links[name][field] = target;
    if (a.inversedBy)
      types[target][a.inversedBy] = {
        type: 'relation',
        relation: 'oneToMany',
        target: uid(name),
        mappedBy: field,
      };
  }
}
function emit() {
  fs.writeFileSync(
    'config/plugins.js',
    'module.exports = {meilisearch:{enabled:false}}',
    { flag: 'wx' },
  );
  const save = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), { flag: 'wx' });
  };
  for (const [name, attributes] of Object.entries(components))
    save('src/components/tech/' + name + '.json', {
      collectionName: 'tech_' + name,
      info: { displayName: name },
      attributes,
    });
  for (const [name, attributes] of Object.entries(types)) {
    const pluralName =
      name === 'car-series'
        ? 'car-lines'
        : name === 'model-index'
          ? 'model-indices'
          : name === 'engine-family'
            ? 'engine-families'
            : name === 'gearbox'
              ? 'gearboxes'
              : name === 'assembly'
                ? 'assemblies'
                : name === 'engine-alias'
                  ? 'engine-aliases'
                  : name + 's';
    save('src/api/' + name + '/content-types/' + name + '/schema.json', {
      kind: 'collectionType',
      collectionName: 'bb_' + name.replaceAll('-', '_'),
      info: { singularName: name, pluralName, displayName: name },
      options: { draftAndPublish: false },
      attributes: {
        catalogue_key: { ...str, unique: true, required: true },
        ...attributes,
      },
    });
  }
}
module.exports = { emit, uid, types, links, components };
