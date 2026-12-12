const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените на реальный

const seriesList = require('./series.json');

async function importSeries() {
  for (const series of seriesList) {
    const res = await fetch(`${API_URL}/series?filters[slug][$eq]=${series.slug}`);
    const data = await res.json();
    const existing = data.data?.[0];
    let docId = existing?.documentId;

    const body = {
      data: {
        title: series.title,
        slug: series.slug,
      },
    };

    if (docId) {
      const putRes = await fetch(`${API_URL}/series/${docId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(body),
      });
      if (putRes.ok) {
        console.log(`✅ Обновлена серия ${series.title}`);
      } else {
        const err = await putRes.json();
        console.log(`❌ Ошибка обновления ${series.title}: ${err.error?.message}`);
        continue;
      }
    } else {
      const createRes = await fetch(`${API_URL}/series`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(body),
      });
      if (!createRes.ok) {
        const err = await createRes.json();
        console.log(`❌ Ошибка создания ${series.title}: ${err.error?.message}`);
        continue;
      }
      const createData = await createRes.json();
      docId = createData.data?.documentId;
      if (!docId) {
        console.log(`❌ Не удалось получить documentId для ${series.title}`);
        continue;
      }
      console.log(`✅ Создана серия ${series.title} (docId: ${docId})`);
    }

    // Русская локаль (только title и slug)
    const ruBody = { data: { title: series.title, slug: series.slug } };
    await fetch(`${API_URL}/series/${docId}?locale=ru`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
      body: JSON.stringify(ruBody),
    });
    console.log(`   Русская локаль обновлена`);
  }
}

importSeries().catch(console.error);