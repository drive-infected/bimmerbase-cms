'use strict';

const typeRows = require('./e39-types.json');
const classic = 'https://www.bmwgroup-classic.com/en/models/bmw-classics/';
const saloon = classic + 'product-description-page.ad-926-1.bmw-530i-e39.html';
const touring = classic + 'product-description-page.ad-649-1.bmw-530i-touring-e39.html';
const m5 = classic + 'product-description-page.ad-1569-1.bmw-m5-e39.html';
const training = 'https://bmwtuning.co/wp-content/uploads/2023/08/BMW-M54-Training-Doc.pdf#page=3';
const france = 'https://www.press.bmwgroup.com/france/article/attachment/T0029423FR/49892';
const parts = 'https://www.realoem.com/bmw/pl/partgrp?id=DT65-RUS-05-2002-E39-BMW-530i';
const gearbox = parts + '&mg=24';
const engine = 'https://www.realoem.com/bmw/pl/showparts?diagId=11_7543&id=DT65-RUS-05-2002-E39-BMW-530i';
const zf = 'https://www.zfservis.sk/subory/5-speed.pdf#page=43';

const cases = [
  { code: 'DT65', execution: 'e39-530i-sedan', body: 'sedan', market: 'ru', label: '530i', family: 'm54', exact: 'm54b30', evidence: 'corroborated' },
  { code: 'DS51', execution: 'e39-530i-touring', body: 'touring', market: 'europe', label: '530i', family: 'm54', exact: 'm54b30', evidence: 'corroborated' },
  { code: 'DE91', execution: 'e39-m5-sedan', body: 'sedan', market: 'europe', label: 'M5', family: 's62', exact: 's62b50', evidence: 'corroborated' },
];

const withKey = (catalogue_key, data) => ({ catalogue_key, ...data });
const typeFixtures = cases.map(testCase => {
  const { power_kw, ...raw } = typeRows.find(row => row.type_code === testCase.code);
  return {
    type: { ...raw, model_designation: testCase.label, execution: testCase.execution, body: testCase.body, destination_market: testCase.market },
    application: withKey(testCase.code.toLowerCase(), {
      vehicle_type: raw.catalogue_key, family: testCase.family, engine: testCase.exact,
      source_type_code: raw.type_code, development_code: raw.development_code,
      model_designation: testCase.label, market_label: raw.market_label,
      production_start_month: raw.production_start_month, production_end_month: raw.production_end_month,
      power_kw, source_url: raw.source_url, execution_evidence: testCase.evidence,
      ...(testCase.code === 'DT65' && {
        execution_source_url: engine, power_ps: 231, power_ps_attribution: 'Russian 530i power confirmed by catalogue owner',
      }),
    }),
  };
});

module.exports = {
  sources: { saloon, touring, m5, training, france, parts, gearbox, engine, zf },
  data: {
    series: [{ slug: '5-series', title: '5 Series' }],
    generations: [{ slug: 'e39', title: 'E39', series: '5-series' }],
    bodies: [
      withKey('sedan', { display_name: 'Sedan' }),
      withKey('touring', { display_name: 'Touring' }),
    ],
    markets: [
      withKey('ru', { display_name: 'Russia', territory_kind: 'country' }),
      withKey('fr', { display_name: 'France', territory_kind: 'country' }),
      withKey('europe', { display_name: 'Europe', territory_kind: 'region' }),
    ],
    constructions: [
      withKey('e39-sedan', { generation: 'e39', body: 'sedan' }),
      withKey('e39-touring', { generation: 'e39', body: 'touring' }),
    ],
    designations: [
      withKey('e39-530i', { generation: 'e39', designation: '530i' }),
      withKey('e39-m5', { generation: 'e39', designation: 'M5' }),
    ],
    executions: [
      withKey('e39-530i-sedan', { construction: 'e39-sedan', trade_designation: 'e39-530i' }),
      withKey('e39-530i-touring', { construction: 'e39-touring', trade_designation: 'e39-530i' }),
      withKey('e39-m5-sedan', { construction: 'e39-sedan', trade_designation: 'e39-m5' }),
    ],
    families: [
      withKey('m54', { designation: 'M54', source_url: training }),
      withKey('s62', { designation: 'S62', source_url: m5 }),
    ],
    engines: [
      withKey('m54b30', { designation: 'M54B30', family: 'm54', displacement_cc: 2979, bore_mm: 84, stroke_mm: 89.6, compression_ratio: 10.2, source_url: training }),
      withKey('s62b50', { designation: 'S62B50', family: 's62', source_url: m5 }),
    ],
    aliases: [
      withKey('m54b30-306s3', { designation: '306S3', notation: 'parts_catalogue', engine: 'm54b30', source_url: zf }),
    ],
    types: typeFixtures.map(row => row.type),
    applications: typeFixtures.map(row => row.application),
    transmissions: [
      withKey('zf-5hp19', { title: 'A5S 325Z', manufacturer: 'ZF', model: '5HP19', type: 'Automatic', gearbox_design: 'torque_converter_automatic', gears: 5 }),
    ],
    transmissionLinks: [
      withKey('dt65-etk-2002-05', { engine_application: 'dt65', transmission: 'zf-5hp19', source_url: gearbox, observed_month: '2002-05', source_reference: 'ETK configuration 05/2002' }),
    ],
    factories: [
      withKey('dingolfing', { title: 'Dingolfing', location: 'Dingolfing', country_code: 'DE' }),
    ],
    factoryLinks: [
      withKey('e39-m5-launch', { execution: 'e39-m5-sedan', factory: 'dingolfing', evidence_scope: 'execution_launch', start_month: '1998-10', source_url: m5 }),
    ],
    options: [
      { slug: '459', sa_code: '459', title: 'Electric front seats with driver memory', option_type: 'Factory' },
      { slug: '481', sa_code: '481', title: 'Sport seats', option_type: 'Factory' },
    ],
    packages: [
      { code: '337', title: 'Pack Sport M' },
    ],
    offers: [
      withKey('fr-e39-530ia-preference-pack-2001-11-27', { title: '530iA Préférence Pack', execution: 'e39-530i-sedan', destination_market: 'fr', reference_date: '2001-11-27', source_url: france }),
    ],
    equipment: [
      withKey('fr-530ia-459', { offer: 'fr-e39-530ia-preference-pack-2001-11-27', option: '459', availability: 'standard', source_url: france }),
      withKey('fr-530ia-337-481', { offer: 'fr-e39-530ia-preference-pack-2001-11-27', option: '481', package: '337', availability: 'package_included', source_url: france }),
      withKey('fr-530ia-481', { offer: 'fr-e39-530ia-preference-pack-2001-11-27', option: '481', availability: 'optional', source_url: france }),
    ],
  },
};
