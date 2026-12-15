const pages = ['dt65', 'm54b30', 'a5s-325z'];
export function generateStaticParams() {
  return ['ru', 'en'].flatMap((lang) => pages.map((page) => ({ lang, page })));
}
function Drawing({ page }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 510 165"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    >
      <path d="M14 142H496 M20 21V146M490 21V146" opacity=".25" />
      {page === 'dt65' ? (
        <g>
          <path d="M30 124L22 121V101L27 96L30 78Q31 73 41 72L100 67L169 34Q178 29 198 28Q257 25 291 30Q301 31 311 37L369 70Q451 75 476 87L480 99L487 105L484 130L428 134Q427 96 395 96Q363 96 363 135H150Q148 96 117 96Q85 96 84 134L31 132Z" />
          <path d="M127 69L175 39Q184 34 203 34L234 33L232 68Z M242 33L286 35Q300 36 311 44L350 69L241 68Z M132 66L144 66L150 57M162 70Q145 92 166 128H351Q350 105 356 75M236 69V129M174 128H344M27 91L477 94M29 104L93 105M142 105H368M421 105H482M26 77H71L66 90H29M480 97H435L429 87L475 88M445 117L481 115M35 116H64M174 82H191V85H174ZM257 82H274V85H257Z" />
          <path fill="#123355" d="M327 70V63Q330 58 346 61L352 68V72Z" />
          {[117, 395].map((x) => (
            <g key={x} transform={'translate(' + x + ' 121)'}>
              <circle r="27" />
              <circle r="19" />
              <circle r="5" />
              {Array.from({ length: 10 }, (_, i) => (
                <path
                  key={i}
                  transform={'rotate(' + i * 36 + ')'}
                  d="M-2 5L-3 18H3L2 5"
                  strokeWidth=".85"
                />
              ))}
            </g>
          ))}
        </g>
      ) : page === 'm54b30' ? (
        <g>
          <rect x="40" y="42" width="430" height="81" rx="18" />
          {Array.from({ length: 6 }, (_, i) => (
            <g transform={'translate(' + (80 + i * 70) + ' 82)'} key={i}>
              <circle r="30" />
              <circle r="26" />
              {[-1, 1].map((j) => (
                <g key={j}>
                  <circle cx={10 * j} cy="-10" r="9" />
                  <circle cx={10 * j} cy="10" r="8" />
                </g>
              ))}
            </g>
          ))}
        </g>
      ) : (
        <g>
          <path d="M40 19H66L128 37L182 43V121L128 127L66 145H40ZM182 43H308L363 61H412L459 73V91L412 103H363L308 121H182ZM182 118L212 138H299L326 116M42 82H472" />
          {[56, 121, 138, 198, 225, 253, 301, 359, 372, 411].map((x, i) => (
            <path
              key={i}
              d={
                'M' +
                x +
                ' ' +
                [20, 37, 40, 44, 44, 44, 44, 60, 62, 62][i] +
                'V' +
                [144, 127, 124, 120, 120, 120, 120, 104, 102, 102][i]
              }
            />
          ))}
        </g>
      )}
    </svg>
  );
}
export default async function Page({ params }) {
  const { lang, page } = await params;
  const ru = lang === 'ru',
    t = (r, en) => (ru ? r : en),
    url = (x) => '/' + lang + '/' + x + '/';
  const res = await fetch(process.env.DT65_API + 'DT65?locale=' + lang, {
    cache: 'force-cache',
  });
  if (!res.ok) throw Error('DT65 HTTP ' + res.status);
  const { data } = await res.json();
  if (data.locale !== lang) throw Error('Locale mismatch');
  const v = data.vehicle,
    a = v.applications[0],
    e = a.engine,
    g = a.gearbox,
    p = a.performance,
    f = e.family,
    geo = e.geometry,
    s = a.reference_vehicle,
    b = v.assembly_sites[0],
    m = v.model;
  const titles = [
      'BMW ' + m.model_index.designation,
      e.designation,
      g.designation,
    ],
    i = pages.indexOf(page);
  const labels = [
    t('Автомобиль', 'Vehicle'),
    t('Двигатель', 'Engine'),
    t('Коробка передач', 'Gearbox'),
  ];
  const fmt = (x) => Number(x).toLocaleString(ru ? 'ru-RU' : 'en-GB'),
    ps = t(' л.с.', ' PS'),
    rpm = t(' об/мин', ' rpm');
  const month = (x) => x.split('-').reverse().join('.');
  const table = (title, rows) => (
    <section>
      <h2>{title}</h2>
      <dl>
        {rows.map(([k, val]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{val ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
  const links = [
    v.source,
    v.allocation_source,
    b.source,
    a.engine_source,
    g.source,
    a.gearbox_source,
    a.reference_source,
  ];
  const stats = [
    [p.power_ps + ps, fmt(p.torque_nm) + t(' Н·м', ' Nm'), v.drive_type],
    [
      fmt(geo.displacement_cc) + t(' см³', ' cc'),
      p.power_ps + ps,
      'R' + f.architecture.cylinders,
    ],
    [g.manufacturer, g.manufacturer_designation, g.gear_count],
  ][i];
  return (
    <div lang={lang}>
      <header>
        <div>
          <a className="word" href={url('dt65')}>
            Bimmer<span>Base</span>
          </a>
          <div className="langs">
            {['ru', 'en'].map((l) => (
              <a
                key={l}
                aria-current={l === lang ? 'page' : undefined}
                href={'/' + l + '/' + page + '/'}
              >
                {l.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      </header>
      <main>
        <div className="crumb">
          {t('ПИЛОТ', 'PILOT')}　 /　{m.development.generation.series.title}　
          /　{m.development.designation}　 /　{v.code}
        </div>
        <div className="hero">
          <div>
            <small>
              {labels[i]}　 /　0{i + 1}
            </small>
            <h1>{titles[i]}</h1>
            <p>
              {
                [
                  data.summary,
                  t(
                    'Бензиновая рядная шестёрка семейства M54 с Double VANOS. Показатели приведены для 530i.',
                    'M54 straight-six petrol engine with Double VANOS. Outputs shown for the 530i.',
                  ),
                  t(
                    'Пятиступенчатая автоматическая коробка ZF. В каталоге BMW указана под индексом A5S 325Z.',
                    'Five-speed ZF automatic transmission. Listed by BMW as A5S 325Z.',
                  ),
                ][i]
              }
            </p>
          </div>
          <Drawing page={page} />
          <div className="stats">
            {stats.map((x, j) => (
              <div key={j}>
                <strong>{x}</strong>
                <small>
                  {
                    [
                      [
                        t('Мощность', 'Power'),
                        t('Момент', 'Torque'),
                        t('Привод', 'Drive'),
                      ],
                      [
                        t('Объём', 'Displacement'),
                        t('Мощность', 'Power'),
                        t('Компоновка', 'Layout'),
                      ],
                      [
                        t('Производитель', 'Manufacturer'),
                        t('Модель ZF', 'ZF model'),
                        t('Передачи', 'Gears'),
                      ],
                    ][i][j]
                  }
                </small>
              </div>
            ))}
          </div>
        </div>
        <nav>
          {pages.map((x, j) => (
            <a
              key={x}
              aria-current={i === j ? 'page' : undefined}
              href={url(x)}
            >
              <small>{labels[j]}</small>
              {titles[j]} {i !== j ? '↗' : ''}
            </a>
          ))}
        </nav>
        <div className="grid">
          {!i &&
            table(t('Код модели', 'Model code'), [
              [t('Индекс', 'Code'), v.code],
              [
                t('Поколение', 'Generation'),
                m.development.generation.ordinal +
                  ' · ' +
                  m.development.designation,
              ],
              [t('Кузов', 'Body'), t('Седан', v.body_name.title)],
              [t('Рынок', 'Market'), t('Россия', v.market.title)],
              [t('Руль', 'Steering'), v.steering],
              [
                t('Выпуск', 'Production'),
                month(v.start_month) + ' – ' + month(v.end_month),
              ],
            ])}
          {!i &&
            table(t('Производство', 'Production'), [
              [t('Сборка¹', 'Assembly¹'), t(b.plant.title, 'Avtotor')],
              [t('Город', 'City'), t(b.plant.city, 'Kaliningrad')],
              [t('Выделено VIN', 'Allocated VINs'), v.allocated_vins],
              [
                t('Официальный тираж', 'Official total'),
                v.production_count ?? t('Нет данных', 'Unverified'),
              ],
              [
                t('Срез каталога КПП', 'Gearbox snapshot'),
                month(a.observed_month),
              ],
            ])}
          {i === 1 &&
            table(t('Геометрия', 'Geometry'), [
              [t('Семейство', 'Family'), f.designation],
              [t('Обозначение', 'Designation'), e.aliases[0].designation],
              [t('Диаметр цилиндра', 'Bore'), geo.bore_mm + ' mm'],
              [t('Ход поршня', 'Stroke'), fmt(geo.stroke_mm) + ' mm'],
              [
                t('Степень сжатия', 'Compression ratio'),
                fmt(geo.compression_ratio) + ' : 1',
              ],
            ])}
          {i === 1 &&
            table(t('Параметры 530i', '530i specifications'), [
              [
                t('Мощность', 'Power'),
                p.power_ps + ps + ' · ' + fmt(p.power_rpm) + rpm,
              ],
              [
                t('Момент', 'Torque'),
                p.torque_nm + ' Nm · ' + fmt(p.torque_rpm) + rpm,
              ],
              [
                t('Клапанов', 'Valves'),
                f.architecture.valves_per_cylinder * f.architecture.cylinders,
              ],
              ['VANOS', f.architecture.vanos],
              [
                t('Установка', 'Position'),
                t('Спереди, продольно', 'Front, longitudinal'),
              ],
            ])}
          {i === 2 &&
            table(t('Идентификация', 'Identification'), [
              ['BMW', g.designation],
              [g.manufacturer, g.manufacturer_designation],
              [t('Тип', 'Type'), t('Автоматическая', 'Automatic')],
              [t('Передач вперёд', 'Forward gears'), g.gear_count],
            ])}
          {i === 2 &&
            table(t('Применяемость', 'Application'), [
              [t('Код модели', 'Model code'), v.code],
              [t('Двигатель', 'Engine'), e.designation],
              [t('Привод', 'Drive'), v.drive_type],
              [
                t('Срез каталога', 'Catalogue snapshot'),
                month(a.observed_month),
              ],
            ])}
        </div>
        <aside>
          {
            [
              t(
                '¹ BMW подтверждает сборку 530i с АКПП в Калининграде. Связь с DT65 установлена косвенно. Выделенные VIN не подтверждают фактический тираж.',
                '¹ BMW confirms local assembly of automatic 530i sedans. The link to DT65 is indirect. Allocated VINs do not establish production totals.',
              ),
              t(
                'Момент и обороты указаны по спецификации 530i. Отдельный российский документ для этих показателей пока не найден.',
                'Torque and rpm come from the 530i specification. A Russian specification for these figures has yet to be verified.',
              ),
              t(
                'Срез 05.2002 подтверждает сочетание агрегатов на эту дату. Период применения коробки в течение выпуска DT65 требует дополнительной проверки.',
                'The May 2002 snapshot supports this combination. Full coverage throughout DT65 production remains unverified.',
              ),
            ][i]
          }
        </aside>
        {!i && (
          <section className="ref">
            <small>
              {t('Для сравнения · Италия', 'Reference only · Italy')}
            </small>
            <h2>530i Sedan · AG5 · MY 2001</h2>
            <p>
              {t(
                'Данные BMW Italia для седана с АКПП. Для российского DT65 эти показатели отдельно не подтверждены.',
                'BMW Italia data for the automatic sedan. These figures have not been verified for the Russian DT65.',
              )}
            </p>
            <div className="grid">
              {table(t('Размеры и масса', 'Dimensions and mass'), [
                [
                  t('Д × Ш × В', 'L × W × H'),
                  [s.length_mm, s.width_mm, s.height_mm].join(' × ') + ' mm',
                ],
                [t('Колёсная база', 'Wheelbase'), s.wheelbase_mm + ' mm'],
                [
                  t('Масса по ЕС', 'EU unladen mass'),
                  fmt(s.mass_kg) + t(' кг', ' kg'),
                ],
              ])}
              {table(t('Динамика и расход', 'Performance and fuel'), [
                [
                  '0–100 ' + t('км/ч', 'km/h'),
                  fmt(s.acceleration_s) + t(' с', ' s'),
                ],
                [
                  t('Макс. скорость', 'Top speed'),
                  s.top_speed_kmh + t(' км/ч', ' km/h'),
                ],
                [
                  t('Смешанный цикл ЕС', 'EU combined'),
                  fmt(s.consumption_l_100km) + t(' л/100 км', ' L/100 km'),
                ],
              ])}
            </div>
          </section>
        )}
        <details>
          <summary>
            {t('Источники и проверка', 'Sources and verification')}
          </summary>
          {links.map((x) => (
            <a key={x.title} href={x.url}>
              {x.title} ↗
            </a>
          ))}
        </details>
        <footer>
          BimmerBase　/　DT65　 ·　{' '}
          <a href="/audit.html">
            {t('Проверки и состав базы', 'Database audit (RU)')} ↗
          </a>
        </footer>
      </main>
    </div>
  );
}
