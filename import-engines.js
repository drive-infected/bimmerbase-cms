const API_URL = 'https://bimmerbase-api.onrender.com/api';
const JWT = process.env.STRAPI_API_TOKEN;
if (!JWT) throw new Error('Set STRAPI_API_TOKEN before running this script');  // <-- замените на реальный токен из Strapi (Settings → API Tokens)

const engines = require('./new-engines.json');

async function importEngines() {
  for (const engine of engines) {
    // Находим семейство по slug (engine_family)
    const familySlug = engine.engine_family;
    const famRes = await fetch(`${API_URL}/engine-families?filters[slug][$eq]=${familySlug}`);
    const famData = await famRes.json();
    const family = famData.data?.[0];
    if (!family) {
      console.log(`❌ Семейство ${familySlug} не найдено, пропускаем ${engine.index}`);
      continue;
    }

    // Формируем тело запроса
    const body = {
      data: {
        index: engine.index,
        engine_family: family.documentId,
        fuel_type: engine.fuel_type,
        displacement: engine.displacement,
        bore_stroke: engine.bore_stroke || null,
        compression_ratio: engine.compression_ratio || null,
        power_hp: engine.power_hp,
        torque_nm: engine.torque_nm,
        max_rpm: engine.max_rpm || null,
        ecu: engine.ecu || null,
        injection: engine.injection || null,
        aspiration: engine.aspiration || null,
        valves_per_cylinder: engine.valves_per_cylinder || null,
        timing_drive: engine.timing_drive || null,
        vvt: engine.vvt || null,
        oil_type: engine.oil_type || null,
        oil_capacity: engine.oil_capacity || null,
        coolant_type: engine.coolant_type || null,
        coolant_capacity: engine.coolant_capacity || null,
      },
    };

    const res = await fetch(`${API_URL}/engines`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JWT}`,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      console.log(`✅ ${engine.index} добавлен`);
    } else {
      const err = await res.json();
      console.log(`❌ ${engine.index}: ${err.error?.message}`);
    }
  }
}

importEngines();