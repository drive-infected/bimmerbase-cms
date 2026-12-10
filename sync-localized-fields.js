const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script'); // замените

async function main() {
  const res = await fetch(`${API_URL}/engine-families?pagination[pageSize]=100`);
  const data = await res.json();
  const families = data.data || [];

  for (const family of families) {
    const docId = family.documentId;
    const ruRes = await fetch(`${API_URL}/engine-families/${docId}?locale=ru`);
    const ruData = await ruRes.json();
    const ruExists = !!ruData.data;

    const body = {
      data: {
        slug: family.slug,
        title: family.title,
        layout: family.layout,
        fuel_type: family.fuel_type,
        configuration: family.configuration,
        cylinder_count: family.cylinder_count,
        aspiration: family.aspiration,
        valvetrain: family.valvetrain,
        timing_system: family.timing_system,
        block_material: family.block_material,
        head_material: family.head_material,
        valves_per_cylinder: family.valves_per_cylinder,
        production_start: family.production_start,
        production_end: family.production_end,
        v_angle_deg: family.v_angle_deg,
      },
    };

    if (ruExists) {
      await fetch(`${API_URL}/engine-families/${docId}?locale=ru`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify(body),
      });
      console.log(`✅ Обновлена русская локаль: ${family.slug}`);
    } else {
      await fetch(`${API_URL}/engine-families/${docId}/localizations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ locale: 'ru', ...body }),
      });
      console.log(`✅ Создана русская локаль: ${family.slug}`);
    }
  }
}

main().catch(console.error);