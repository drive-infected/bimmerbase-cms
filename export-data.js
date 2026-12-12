// export-data.js
// Сохраняет все коллекции в файл backup.json
const fs = require('fs');
const { execSync } = require('child_process');

const API = 'https://bimmerbase-api.onrender.com/api';
const TOKEN = process.env.STRAPI_API_TOKEN;
if (!TOKEN) throw new Error('Set STRAPI_API_TOKEN before running this script'); // Full access token

const collections = [
  'series', 'generations', 'engines', 'engine-families', 'modifications',
  'articles', 'article-categories', 'options', 'option-categories',
  'special-versions', 'trim-groups', 'bodies', 'transmissions',
  'steerings', 'markets', 'model-codes', 'user-cars', 'service-logs',
  'packages', 'individuals', 'equipment-codes', 'standard-equipments',
  'engine-versions', 'technical-specs'
];

async function fetchAll(collection) {
  let all = [];
  let page = 1;
  while (true) {
    const url = `${API}/${collection}?pagination[pageSize]=100&pagination[page]=${page}&populate=*`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const json = await res.json();
    const data = json.data;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < 100) break;
    page++;
  }
  return all;
}

(async () => {
  const backup = {};
  for (const col of collections) {
    console.log(`Exporting ${col}...`);
    backup[col] = await fetchAll(col);
  }
  fs.writeFileSync('backup.json', JSON.stringify(backup, null, 2));
  console.log('backup.json saved.');
})();