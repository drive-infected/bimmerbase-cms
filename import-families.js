const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените на реальный токен

const families = require('./new-families.json');

async function importFamilies() {
  for (const fam of families) {
    const res = await fetch(`${API_URL}/engine-families`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JWT}`,
      },
      body: JSON.stringify({ data: fam }),
    });
    const data = await res.json();
    if (res.ok) {
      console.log(`✅ ${fam.code} создан`);
    } else {
      console.log(`❌ ${fam.code}: ${data.error?.message}`);
    }
  }
}

importFamilies();