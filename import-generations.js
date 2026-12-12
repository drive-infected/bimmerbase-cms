const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените

const generations = require('./generations.json');

async function importGenerations() {
  for (const gen of generations) {
    // Проверяем существование
    const res = await fetch(`${API_URL}/generations?filters[slug][$eq]=${gen.slug}&locale=en`);
    const data = await res.json();
    const existing = data.data?.[0];
    let docId = existing?.documentId;

    // Английская локаль
    const enBody = {
      data: {
        title: gen.title,
        slug: gen.slug,
        series: gen.series,
        production_start: gen.production_start || null,
        production_end: gen.production_end || null,
        description: gen.description?.en || null,
        lci_info: gen.lci_info?.en || null,
        general_info: gen.general_info?.en || null,
      },
    };

    if (docId) {
      const putRes = await fetch(`${API_URL}/generations/${docId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(enBody),
      });
      if (putRes.ok) {
        console.log(`✅ Обновлено поколение ${gen.title}`);
      } else {
        const err = await putRes.json();
        console.log(`❌ Ошибка обновления ${gen.title}: ${err.error?.message}`);
        continue;
      }
    } else {
      const createRes = await fetch(`${API_URL}/generations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(enBody),
      });
      if (!createRes.ok) {
        const err = await createRes.json();
        console.log(`❌ Ошибка создания ${gen.title}: ${err.error?.message}`);
        continue;
      }
      const createData = await createRes.json();
      docId = createData.data?.documentId;
      if (!docId) {
        console.log(`❌ Не удалось получить documentId для ${gen.title}`);
        continue;
      }
      console.log(`✅ Создано поколение ${gen.title} (docId: ${docId})`);
    }

    // Русская локаль
    const ruBody = {
      data: {
        title: gen.title,
        slug: gen.slug,
        series: gen.series,
        production_start: gen.production_start || null,
        production_end: gen.production_end || null,
        description: gen.description?.ru || null,
        lci_info: gen.lci_info?.ru || null,
        general_info: gen.general_info?.ru || null,
      },
    };
    const ruRes = await fetch(`${API_URL}/generations/${docId}?locale=ru`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
      body: JSON.stringify(ruBody),
    });
    if (!ruRes.ok) {
      const errText = await ruRes.text();
      console.log(`   ⚠️ Русская локаль: ${errText}`);
    } else {
      console.log(`   Русская локаль обновлена`);
    }
  }
}

importGenerations().catch(console.error);