const fs = require('fs');

const API = 'https://bimmerbase-api.onrender.com/api';
const TOKEN = process.env.STRAPI_API_TOKEN;
if (!TOKEN) throw new Error('Set STRAPI_API_TOKEN before running this script'); // Full access

const collections = ['bodies', 'markets'];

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
    const checkUrl = `${API}/${collection}/${entry.documentId}?locale=ru`;
    const checkRes = await fetch(checkUrl, { headers: { Authorization: `Bearer ${TOKEN}` } });
    if (checkRes.ok) {
      console.log(`  ⏭️  ${collection} ${entry.slug || entry.title || entry.code} already has Russian locale`);
      continue;
    }

    // Готовим данные для русской версии (копируем все поля, кроме системных и связей)
    const payload = { ...entry };
    delete payload.id;
    delete payload.documentId;
    delete payload.createdAt;
    delete payload.updatedAt;
    delete payload.publishedAt;
    delete payload.locale;
    delete payload.localizations;

    // PUT-запрос с указанием locale=ru
    const updateUrl = `${API}/${collection}/${entry.documentId}?locale=ru`;
    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({ data: payload }),
    });

    if (updateRes.ok) {
      console.log(`  ✅ ${collection} ${entry.slug || entry.title || entry.code} → Russian locale created`);
    } else {
      const err = await updateRes.json();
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