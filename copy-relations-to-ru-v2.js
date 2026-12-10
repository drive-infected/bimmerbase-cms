const API = 'https://bimmerbase-api.onrender.com/api';
const TOKEN = process.env.STRAPI_API_TOKEN;
if (!TOKEN) throw new Error('Set STRAPI_API_TOKEN before running this script'); // Full access

const collections = [
  'series', 'generations', 'engine-families', 'articles', 'article-categories',
  'special-versions', 'trim-groups'
];

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Получить документ по documentId в нужной локали с populate
async function getDocument(collection, documentId, locale) {
  const url = `${API}/${collection}/${documentId}?locale=${locale}&populate=*`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!res.ok) return null;
  const json = await res.json();
  return json.data;
}

// Извлечь связи из данных записи и преобразовать в формат connect
function extractRelations(data) {
  const relations = {};
  for (const [key, value] of Object.entries(data)) {
    if (['id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'locale', 'localizations'].includes(key)) continue;
    if (Array.isArray(value) && value.length > 0 && value[0].documentId) {
      // many-to-many: engines, modifications, bodies, articles, etc.
      relations[key] = {
        connect: value.map(item => ({ documentId: item.documentId }))
      };
    } else if (value && typeof value === 'object' && value.documentId) {
      // many-to-one: series, engine_family, etc.
      relations[key] = {
        connect: [{ documentId: value.documentId }]
      };
    }
  }
  return relations;
}

async function copyRelations(collection) {
  const url = `${API}/${collection}?locale=en&pagination[pageSize]=100`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const data = await res.json();
  const enEntries = data.data || [];
  console.log(`Processing ${enEntries.length} entries in ${collection}`);

  for (const enEntry of enEntries) {
    // Получаем английскую версию с populate, чтобы видеть связи
    const enFull = await getDocument(collection, enEntry.documentId, 'en');
    if (!enFull) {
      console.log(`  ⚠️  Could not load English document for ${enEntry.documentId}`);
      continue;
    }

    // Проверяем наличие русской версии
    const ruEntry = await getDocument(collection, enEntry.documentId, 'ru');
    if (!ruEntry) {
      console.log(`  ⏭️  ${collection} ${enEntry.slug || enEntry.title || enEntry.code}: no Russian locale`);
      continue;
    }

    const relations = extractRelations(enFull);
    if (Object.keys(relations).length === 0) {
      console.log(`  ⏭️  ${collection} ${enEntry.slug || enEntry.title || enEntry.code}: no relations to copy`);
      continue;
    }

    // Обновляем русскую версию
    const updateUrl = `${API}/${collection}/${ruEntry.documentId}?locale=ru`;
    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({ data: relations }),
    });

    if (updateRes.ok) {
      console.log(`  ✅ ${collection} ${enEntry.slug || enEntry.title || enEntry.code}: relations copied`);
    } else {
      const err = await updateRes.json();
      console.error(`  ❌ ${collection} ${enEntry.slug || enEntry.title || enEntry.code}: ${JSON.stringify(err)}`);
    }

    await delay(100);
  }
}

(async () => {
  for (const col of collections) {
    console.log(`\n--- Copying relations for ${col} ---`);
    await copyRelations(col);
  }
  console.log('\n✅ Relations copied to Russian locales!');
})();