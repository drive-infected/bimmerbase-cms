import { readFile, writeFile } from 'node:fs/promises';

const [, , input = 'dt65-result.json', output = 'dt65-preview.html'] = process.argv;
const report = JSON.parse(await readFile(input, 'utf8'));
const car = report.result;
const escape = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const month = value => value.split('-').reverse().join('.');
const row = (label, value) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`;
const link = (name, href) => `<a href="${escape(href)}" rel="noreferrer">${escape(name)}</a>`;

function render(language) {
  const ru = language === 'ru';
  const t = (russian, english) => ru ? russian : english;
  const number = value => new Intl.NumberFormat(ru ? 'ru-RU' : 'en-GB').format(value);
  const manufacturer = car.comparison.m5;
  const french = car.comparison.france;
  const equipment = {
    standard: t('штатно', 'standard'),
    optional: t('отдельная опция', 'standalone option'),
    package_included: t('в пакете', 'included in package'),
  };
  const unanswered = t('Не подтверждено', 'Unverified');
  const date = new Intl.DateTimeFormat(ru ? 'ru-RU' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(french.date));
  return `
    <article id="${language}" lang="${language}">
      <header><p>${t('Пилот каталога', 'Catalogue pilot')} · ${escape(car.generation)}</p>
      <h1>BMW ${escape(car.designation)}</h1><p>${escape(car.type)} · ${t('Седан', 'Sedan')} · ${t('Россия', car.market)}</p></header>
      <div class="cards">
        <section><h2>${t('Исполнение', 'Vehicle configuration')}</h2><dl>
          ${row(t('Серия · поколение', 'Series · generation'), `${t('5-я серия', car.series)} · ${car.generation}`)}
          ${row(t('Период выпуска кода', 'Type-code production period'), car.months.map(month).join(' — '))}
          ${row(t('Привод', 'Drive'), t('Задний', 'Rear-wheel drive') + ` (${car.drivetrain})`)}
          ${row(t('Руль', 'Steering'), t('Слева', 'Left-hand drive') + ` (${car.steering})`)}
          ${row(t('Коробка', 'Transmission'), `${car.transmission} · ZF ${car.gearboxModel}`)}
          ${row(t('Подтверждение в каталоге деталей', 'Parts catalogue observation'), month(car.transmissionObservedMonth))}
          ${row(t('Завод DT65', 'DT65 plant'), car.factory ?? unanswered)}
          ${row(t('Предложение и оснащение в России', 'Russian offer and equipment'), car.offer ?? unanswered)}
        </dl></section>
        <section><h2>${t('Двигатель', 'Engine')}</h2><dl>
          ${row(t('Семейство', 'Family'), car.family)}
          ${row(t('Исполнение · код в каталоге деталей', 'Engine variant · parts catalogue code'), `${car.engine} · ${car.alias}`)}
          ${row(t('Мощность', 'Output'), `${car.powerPs} ${t('л. с.', 'PS')}`)}
          ${row(t('Рабочий объём', 'Displacement'), `${number(car.displacementCc)} ${t('см³', 'cc')}`)}
          ${row(t('Диаметр цилиндра × ход поршня', 'Bore × stroke'), `${number(car.boreMm)} × ${number(car.strokeMm)} ${t('мм', 'mm')}`)}
          ${row(t('Степень сжатия', 'Compression ratio'), `${number(car.compressionRatio)}:1`)}
        </dl><p class="note">${t('Мощность в метрических лошадиных силах подтверждена владельцем каталога. Архивная величина сохранена с исходной единицей.', 'Metric horsepower was confirmed by the catalogue owner. The archival value retains its original unit.')}</p></section>
      </div>
      <section><h2>${t('Проверенные связи', 'Verified relationships')}</h2><dl>
        ${row(`530i · ${car.comparison.touring.type}`, t('То же торговое обозначение, отдельное исполнение Touring.', 'The same trade designation covers a separate Touring execution.'))}
        ${row(t('Завод E39 M5', 'E39 M5 plant'), `${manufacturer.factory} · ${t('начало серийного выпуска', 'series-production launch')} ${month(manufacturer.month)}`)}
        ${row(t('Французское предложение', 'French market offer'), `${french.offer} · ${date}`)}
      </dl>
      <ul>${french.options.map(item => `<li>${escape(item.option)} · ${escape(equipment[item.status])}${item.package ? ' ' + escape(item.package) : ''}</li>`).join('')}</ul>
      </section>
      <section><h2>${t('Проверка импорта', 'Import verification')}</h2>
      <p>${t('Создано записей', 'Rows created')} <strong>${report.first.created}</strong> · ${t('без изменений при повторе', 'unchanged on rerun')} <strong>${report.repeated.unchanged}</strong> · ${t('отклонено некорректных наборов', 'invalid fixtures rejected')} <strong>${report.invalidFixturesRejected}</strong>.</p>
      <p>${t('Страница собрана из записей, прочитанных через Strapi Document Service после импорта в PostgreSQL.', 'This page was rendered from records read through Strapi Document Service after import into PostgreSQL.')}</p>
      <p class="sources">${link('BimmerArchiv', car.sources.typeArchive)} · ${link('BMW Group Classic — 530i', car.sources.saloon)} · ${link('BMW Group Classic — M5', car.sources.m5)} · ${link('ETK — 306S3', car.sources.engine)} · ${link('ETK — A5S 325Z', car.sources.gearbox)} · ${link('ZF', car.sources.zf)} · ${link('BMW France', car.sources.france)}</p>
      </section>
    </article>`;
}

await writeFile(output, `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BimmerBase · BMW 530i (E39) · DT65</title>
<style>
* { box-sizing: border-box; }
body { margin: 0; background: #eef2f6; color: #142539; font: 1rem/1.55 system-ui, sans-serif; }
main { max-width: 72rem; margin: 0 auto; padding: clamp(1rem, 4vw, 3rem); }
nav { display: flex; gap: 1.5rem; padding-bottom: 1rem; }
a { color: #064e93; text-underline-offset: .24em; }
article { margin-bottom: 3rem; }
header { background: #152e49; color: #fff; border-radius: 1rem; padding: clamp(1.25rem, 4vw, 2.5rem); }
header p { margin: .25rem 0; color: #cfdeed; }
h1 { font-size: clamp(2rem, 5vw, 3.5rem); margin: .125rem 0; line-height: 1.2; }
h2 { font-size: 1.2rem; margin: 0 0 .7rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; }
section { min-width: 0; margin-top: 1rem; background: #fff; border: 1px solid #d5dfe9; border-radius: 1rem; padding: 1.2rem; }
dl { margin: 0; }
dl > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: .65rem; padding: .55rem 0; border-bottom: 1px solid #e9edf3; }
dt { color: #3c5167; }
dd { margin: 0; font-weight: 600; }
.note { margin-bottom: 0; color: #3c5167; font-size: .9rem; }
.sources { margin-bottom: 0; }
html:has(#en:target) #ru, html:not(:has(#en:target)) #en { display: none; }
</style>
</head>
<body><main><nav aria-label="Язык / Language"><a href="#ru" lang="ru">Русский</a><a href="#en" lang="en">English</a></nav>${render('ru')}${render('en')}</main></body>
</html>
`);
