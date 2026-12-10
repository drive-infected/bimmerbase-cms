const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script');

async function main() {
  const slugs = [
    '1-series',
    '3-series',
    '5-series',
    '6-series',
    '7-series',
    '8-series',
    'x3',
    'x5',
    'z3',
    'z4',
  ];

  const result = {};

  for (const slug of slugs) {
    const res = await fetch(`${API_URL}/series?filters[slug][$eq]=${slug}`);
    const data = await res.json();
    const doc = data.data?.[0];
    if (doc) {
      result[slug] = doc.documentId;
      console.log(`${slug}: ${doc.documentId}`);
    } else {
      console.log(`${slug}: не найдена`);
    }
  }

  // Сохраняем в файл для дальнейшего использования
  require('fs').writeFileSync('series-docids.json', JSON.stringify(result, null, 2));
  console.log('Сохранено в series-docids.json');
}

main().catch(console.error);