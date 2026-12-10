const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените

async function main() {
  const res = await fetch(`${API_URL}/engine-families?pagination[pageSize]=100&populate=*`);
  const data = await res.json();
  const families = data.data || [];

  for (const family of families) {
    const ruRes = await fetch(`${API_URL}/engine-families/${family.documentId}?locale=ru`);
    const ruData = await ruRes.json();
    if (!ruData.data) {
      console.log(`Русская локаль отсутствует для ${family.slug}, создайте её сначала (скриптом sync-localized-fields)`);
      continue;
    }

    const engines = family.engines?.map(e => e.documentId) || [];
    const predecessor = family.predecessor?.documentId || null;
    const successor = family.successor?.documentId || null;

    const updateBody = { data: {} };
    if (engines.length > 0) updateBody.data.engines = engines;
    if (predecessor) updateBody.data.predecessor = predecessor;
    if (successor) updateBody.data.successor = successor;

    if (Object.keys(updateBody.data).length > 0) {
      const putRes = await fetch(`${API_URL}/engine-families/${family.documentId}?locale=ru`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(updateBody),
      });
      console.log(putRes.ok ? `✅ Связи скопированы для ${family.slug}` : `❌ ${family.slug}: ${(await putRes.json()).error?.message}`);
    }
  }
}

main().catch(console.error);