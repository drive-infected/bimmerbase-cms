const row = (catalogue_key, values) => ({ catalogue_key, ...values });
const src = (key, title, url, scope) => row(key, { title, url, scope });
module.exports = {
  source: [
    src(
      'bmw-it',
      'BMW Italia · MY 2001',
      'https://www.press.bmwgroup.com/italy/article/attachment/T0020000IT/38639#page=9',
      '530i Sedan AG5 · IT',
    ),
    src(
      'classic',
      'BMW Group Classic',
      'https://www.bmwgroup-classic.com/en/models/bmw-classics/product-description-page.ad-926-1.bmw-530i-e39.html',
      'E39 530i, 2979 см³, 231 л.с.',
    ),
    src(
      'archive',
      'BimmerArchiv',
      'https://www.bimmerarchive.org/e-code/e39.html',
      'DT65, рынок, привод, руль, период, 170 кВт',
    ),
    src(
      'training',
      'BMW Technical Training',
      'https://bmwtuning.co/wp-content/uploads/2023/08/BMW-M54-Training-Doc.pdf#page=3',
      'M54B30, геометрия и архитектура',
    ),
    src(
      'etk',
      'ETK · DT65',
      'https://en.etk.club/etk/DT65/35/24/24_1888/',
      'Коробка A5S 325Z',
    ),
    src(
      'observation',
      'RealOEM · 05.2002',
      'https://www.realoem.com/bmw/pl/partgrp?id=DT65-RUS-05-2002-E39-BMW-530i&mg=24',
      'Контрольный срез каталога АКПП',
    ),
    src(
      'zf',
      'ZF · каталог',
      'https://www.zfservis.sk/subory/5-speed.pdf#page=43',
      'Сопоставление двигателя и коробки',
    ),
    src(
      'vin',
      'RealOEM · VIN',
      'https://www.realoem.com/bmw/cs/production?model=530i&series=E39&type=DT65',
      'Выделенные VIN за 2000–2002 годы',
    ),
    src(
      'press',
      'BMW Group Россия',
      'https://www.press.bmwgroup.com/russia/article/detail/T0066257RU/в-калининграде-произведен-5000-ый-автомобиль-bmw?language=ru',
      'Калининград, 530i с АКПП. Код в релизе не указан',
    ),
  ],
  'car-series': [row('5-series', { title: '5 Series', source: 'classic' })],
  generation: [
    row('5-4', { series: '5-series', ordinal: 4, source: 'classic' }),
  ],
  development: [
    row('e39', { generation: '5-4', designation: 'E39', source: 'classic' }),
  ],
  'model-index': [row('530i', { designation: '530i', source: 'classic' })],
  'vehicle-model': [
    row('e39-530i', {
      development: 'e39',
      model_index: '530i',
      source: 'classic',
    }),
  ],
  'body-name': [
    row('sedan', { title: 'Sedan', body_type: 'sedan', source: 'classic' }),
  ],
  market: [row('ru', { title: 'Russia', source: 'archive' })],
  plant: [
    row('avtotor', { title: 'Автотор', city: 'Калининград', source: 'press' }),
  ],
  'model-code': [
    row('dt65', {
      code: 'DT65',
      model: 'e39-530i',
      body_name: 'sedan',
      body_type: 'sedan',
      market: 'ru',
      drive_type: 'RWD',
      steering: 'LHD',
      start_month: '2000-09',
      end_month: '2002-09',
      allocated_vins: 684,
      allocation_source: 'vin',
      source: 'archive',
    }),
  ],
  assembly: [
    row('dt65-ru', {
      model_code: 'dt65',
      plant: 'avtotor',
      evidence: 'corroborated',
      source: 'press',
    }),
  ],
  'engine-family': [
    row('m54', {
      designation: 'M54',
      architecture: {
        cylinders: 6,
        layout: 'inline',
        fuel: 'petrol',
        valves_per_cylinder: 4,
        vanos: 'double',
      },
      source: 'training',
    }),
  ],
  engine: [
    row('m54b30', {
      designation: 'M54B30',
      family: 'm54',
      geometry: {
        displacement_cc: 2979,
        bore_mm: 84,
        stroke_mm: 89.6,
        compression_ratio: 10.2,
      },
      source: 'training',
    }),
  ],
  'engine-alias': [
    row('306s3', { designation: '306S3', engine: 'm54b30', source: 'zf' }),
  ],
  gearbox: [
    row('a5s-325z', {
      designation: 'A5S 325Z',
      manufacturer: 'ZF',
      manufacturer_designation: '5HP19',
      gear_count: 5,
      transmission_type: 'automatic',
      source: 'etk',
    }),
  ],
  'powertrain-application': [
    row('dt65-m54b30-zf', {
      model_code: 'dt65',
      engine: 'm54b30',
      gearbox: 'a5s-325z',
      observed_month: '2002-05',
      reference_scope: 'IT • 530i Sedan AG5 • MY 2001',
      reference_source: 'bmw-it',
      reference_vehicle: {
        length_mm: 4775,
        width_mm: 1800,
        height_mm: 1435,
        wheelbase_mm: 2830,
        mass_kg: 1635,
        mass_standard: 'EU',
        acceleration_s: 7.6,
        top_speed_kmh: 244,
        consumption_l_100km: 10.5,
        cycle: 'EU',
      },
      engine_position: 'front',
      orientation: 'longitudinal',
      performance: {
        power_ps: 231,
        power_kw: 170,
        power_rpm: 5900,
        torque_nm: 300,
        torque_rpm: 3500,
      },
      engine_source: 'training',
      gearbox_source: 'observation',
      source: 'archive',
    }),
  ],
};

const data = module.exports;
data.source.push(
  src(
    'decode',
    'BMW5erclub · DT65',
    'https://bmw5erclub.ru/forum/archive/index.php/t-5504-p-129.html',
    'Разбор российского 530i, префикс X4X, без хранения VIN',
  ),
  src(
    'wmi',
    'Таблица WMI',
    'https://www.centrinvest.ru/files/services/fiz/pdf/avto_gos_prog_list.pdf#page=1',
    'Идентификатор производителя, без привязки к периоду выпуска E39',
  ),
);
for (const s of data.source) {
  s.origin = {
    'bmw-it': 'bmw',
    classic: 'bmw',
    press: 'bmw',
    training: 'bmw',
    archive: 'bimmerarchiv',
    etk: 'etk',
    observation: 'etk',
    vin: 'etk',
    zf: 'zf',
    decode: 'vehicle-observation',
    wmi: 'wmi-register',
  }[s.catalogue_key];
  s.primary_document = [
    'training',
    'classic',
    'press',
    'bmw-it',
    'zf',
  ].includes(s.catalogue_key);
}
function fact(
  key,
  subject_type,
  subject_key,
  field_path,
  scope,
  grade,
  review_note,
) {
  return row(key, {
    subject_type,
    subject_key,
    field_path,
    scope,
    grade,
    review_note,
  });
}
data.fact = [
  fact(
    'stroke',
    'engine',
    'm54b30',
    'geometry.stroke_mm',
    'M54 3.0, мм',
    'A',
    'Технический документ BMW на стороннем хосте',
  ),
  fact(
    'site',
    'assembly',
    'dt65-ru',
    'plant',
    'Факт сборки DT65 в РФ',
    'B',
    'Сопоставлены запись о машине с X4X, таблица WMI и сообщение BMW о заводе. Это не доказательство единственности площадки или периода.',
  ),
  fact(
    'dt65-start',
    'model-code',
    'dt65',
    'start_month',
    'Начало выпуска DT65',
    'C',
    'Две языковые версии одного архива',
  ),
  fact(
    'dt65-count',
    'model-code',
    'dt65',
    'production_count',
    'Фактический выпуск DT65',
    'E',
    'Выделенные номера не доказывают тираж',
  ),
];
function cite(key, fact, source, locator, kind, observation, normalized) {
  return row(key, {
    fact,
    source,
    locator,
    kind,
    observation,
    ...(normalized != null ? { normalized } : {}),
  });
}
data.citation = [
  cite(
    'stroke-document',
    'stroke',
    'training',
    'PDF p. 3, STROKE',
    'direct',
    'M54 3.0, ход поршня в мм',
    '89.6',
  ),
  cite(
    'plant-release',
    'site',
    'press',
    'T0066257RU, 06/2002',
    'support',
    'BMW описывает калининградское производство на Автоторе без кода DT65',
    'avtotor',
  ),
  cite(
    'decode-plant',
    'site',
    'decode',
    '20.07.2011 • DT65',
    'support',
    'У одного 530i RUS указан X4X. Сопоставление с таблицей WMI',
    'avtotor',
  ),
  cite(
    'plant-wmi',
    'site',
    'wmi',
    'PDF p. 1 • X4X',
    'context',
    'X4X связан с Автотором',
  ),
  cite(
    'period',
    'dt65-start',
    'archive',
    'E39 / DT65',
    'support',
    'Первый месяц диапазона',
    '2000-09',
  ),
  cite(
    'allocation',
    'dt65-count',
    'vin',
    'DT65 • 2000–2002',
    'context',
    'Расчёт по диапазонам VIN относится к другому показателю',
  ),
];

// The publicly mirrored type list describes transmission type, not the exact gearbox.
data.source.push({
  ...src(
    'ista-list',
    'ISTA OSS 3.61.1.001 · public copy',
    'https://f80.bimmerpost.com/forums/attachment.php?attachmentid=1581421&d=1488312117#page=126',
    'DT65 RUS, тип автоматической трансмиссии и задний привод',
  ),
  origin: 'bmw',
  primary_document: false,
});
data.fact.push(
  fact(
    'dt65-drive',
    'model-code',
    'dt65',
    'drive_type',
    'DT65 RUS',
    'B',
    'Строка типа сопоставлена с данными конкретного автомобиля. Языковые копии одного каталога не дают дополнительных подтверждений.',
  ),
);
data.citation.push(
  cite(
    'drive-archive',
    'dt65-drive',
    'archive',
    'E39 / DT65',
    'support',
    'Архив моделей',
    'RWD',
  ),
  cite(
    'drive-list',
    'dt65-drive',
    'ista-list',
    'PDF p. 126 • DT65',
    'support',
    'Копия перечня типов RUS',
    'RWD',
  ),
  cite(
    'drive-sample',
    'dt65-drive',
    'decode',
    '20.07.2011 • DT65',
    'support',
    'Привод отдельного российского 530i',
    'RWD',
  ),
);
