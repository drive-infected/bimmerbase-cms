'use strict';
const { types, components } = require('../dt65-v3/schema');
const fs = require('node:fs');
const path = require('node:path');
const describe = (a) => {
  if (a.type === 'component') return a.component + (a.repeatable ? '[]' : '');
  if (a.type === 'relation')
    return (
      a.relation +
      ' → ' +
      a.target.split('.')[1] +
      (a.mappedBy ? '.' + a.mappedBy : '')
    );
  if (a.enum) return a.enum.join(' / ');
  return a.regex ? 'YYYY-MM' : a.type;
};
let text = '# Снимок схемы пилота DT65\n\n';
text +=
  'Генерируется командой `node inventory.js`. Во всех коллекциях дополнительно есть обязательный уникальный `catalogue_key`. Звёздочка отмечает обязательную связь. Стрелки соответствуют Strapi. Обратная связь указывает на имя исходного поля. Временный локализованный brief принадлежит только тесту REST.\n';
for (const [group, entries] of [
  ['Коллекции', types],
  ['Компоненты tech', components],
]) {
  text += '\n## ' + group + '\n';
  for (const [name, fields] of Object.entries(entries)) {
    text += '\n### ' + name + '\n\n| Поле | Тип или связь |\n|---|---|\n';
    for (const [key, a] of Object.entries(fields)) {
      text +=
        '| `' +
        key +
        '`' +
        (a.required ? ' ∗' : '') +
        ' | ' +
        describe(a) +
        (a.unique ? ' · unique' : '') +
        ' |\n';
    }
  }
}
const file = path.join(__dirname, 'inventory.md');
if (process.argv.includes('--check'))
  require('node:assert/strict').equal(fs.readFileSync(file, 'utf8'), text);
else fs.writeFileSync(file, text);
