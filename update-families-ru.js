const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените на реальный токен

const updates = require('./update-families-ru.json');

async function updateRu() {
  for (const item of updates) {
    const res = await fetch(`${API_URL}/engine-families/${item.documentId}?locale=ru`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JWT}`,
      },
      body: JSON.stringify({ data: item.data }),
    });
    if (res.ok) {
      console.log(`✅ Русская версия добавлена для ${item.documentId}`);
    } else {
      const err = await res.json();
      console.log(`❌ ${item.documentId}: ${err.error?.message}`);
    }
  }
}

updateRu();