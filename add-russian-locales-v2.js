const fs = require('fs');

const API = 'https://bimmerbase-api.onrender.com/api';
const TOKEN = process.env.STRAPI_API_TOKEN;
if (!TOKEN) throw new Error('Set STRAPI_API_TOKEN before running this script'); // Full access

// Локализованные коллекции
const collections = [
  'series', 'generations', 'engine-families', 'articles', 'article-categories',
  'special-versions', 'trim-groups', 'options', 'option-categories'
];

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function addRussianLocale(collection) {
  // Получаем английские записи
  const url = `${API}/${collection}?locale=en&pagination[pageSize]=100`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const data = await res.json();
  const entries = data.data || [];
  console.log(`Found ${entries.length} English entries in ${collection}`);

  for (const entry of entries) {
    // Проверяем, есть ли уже русская локаль
    const checkUrl = `${API}/${collection}/${entry.documentId}/localizations`;
    const checkRes = await fetch(checkUrl, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const checkData = await checkRes.json();
    const hasRussian = (checkData.localizations || []).some(loc => loc.locale === 'ru');
    if (hasRussian) {
      console.log(`  ⏭️  ${collection} ${entry.slug || entry.title || entry.code} already has Russian`);
      continue;
    }

    // Копируем поля для русской версии (без системных)
    const payload = { ...entry };
    delete payload.id;
    delete payload.documentId;
    delete payload.createdAt;
    delete payload.updatedAt;
    delete payload.publishedAt;
    delete payload.locale;
    delete payload.localizations;

    // Создаём русскую локализацию через специальный эндпоинт
    const localizeUrl = `${API}/${collection}/${entry.documentId}/localizations`;
    const localizeRes = await fetch(localizeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({ locale: 'ru', data: payload }),
    });

    if (localizeRes.ok) {
      console.log(`  ✅ ${collection} ${entry.slug || entry.title || entry.code} → Russian locale created`);
    } else {
      const err = await localizeRes.json();
      console.error(`  ❌ ${collection} ${entry.slug || entry.title || entry.code}: ${JSON.stringify(err)}`);
    }

    await delay(100);
  }
}

(async () => {
  for (const col of collections) {
    console.log(`\n--- Processing ${col} ---`);
    await addRussianLocale(col);
  }
  console.log('\n✅ All Russian locales added!');
})();