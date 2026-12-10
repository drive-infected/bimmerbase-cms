const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script');

const relations = require('./relations.json');

async function updateRelations() {
  for (const rel of relations) {
    const body = { data: {} };
    if (rel.predecessor) body.data.predecessor = rel.predecessor;
    else body.data.predecessor = null;  // очистка поля
    if (rel.successor) body.data.successor = rel.successor;
    else body.data.successor = null;

    const res = await fetch(`${API_URL}/engine-families/${rel.documentId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JWT}`,
      },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      console.log(`✅ Связи обновлены для ${rel.documentId}`);
    } else {
      const err = await res.json();
      console.log(`❌ ${rel.documentId}: ${err.error?.message}`);
    }
  }
}

updateRelations();