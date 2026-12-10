const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script');

async function deleteRecent() {
  const res = await fetch(`${API_URL}/engines?sort=createdAt:desc&pagination[pageSize]=100`);
  const data = await res.json();
  const recent = data.data.slice(0, 47);
  for (const engine of recent) {
    const delRes = await fetch(`${API_URL}/engines/${engine.documentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${JWT}` },
    });
    console.log(delRes.ok ? `🗑️ ${engine.index}` : `❌ ${engine.index}`);
  }
}

deleteRecent();