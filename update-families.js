const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените на реальный токен

const updates = require('./update-families.json');

async function updateFamilies() {
  for (const item of updates) {
    // Находим семейство по slug (или code)
    const slug = item.data.slug || item.code.toLowerCase();
    const res = await fetch(`${API_URL}/engine-families?filters[slug][$eq]=${slug}`);
    const famData = await res.json();
    const family = famData.data?.[0];
    if (!family) {
      console.log(`Семейство ${item.code} (slug: ${slug}) не найдено`);
      continue;
    }
    // PUT-запрос с обновлёнными полями
    const putRes = await fetch(`${API_URL}/engine-families/${family.documentId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JWT}`,
      },
      body: JSON.stringify({ data: item.data }),
    });
    if (putRes.ok) {
      console.log(`✅ ${item.code} обновлён`);
    } else {
      const err = await putRes.json();
      console.log(`❌ ${item.code}: ${err.error?.message}`);
    }
  }
}

updateFamilies();