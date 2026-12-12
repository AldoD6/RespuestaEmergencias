import "dotenv/config";

const DNI_API_KEY = process.env.DNI_API_KEY;
const testDni = "76287987";

console.log("🔍 PROBANDO VARIANTES DE ENDPOINTS APIPERU.PE\n");

const endpoints = [
  {
    name: "GET /api/reniec/dni",
    url: `https://apiperu.pe/api/reniec/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  },
  {
    name: "GET /api/dni (sin /api al inicio)",
    url: `https://apiperu.pe/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  },
  {
    name: "GET /v1/dni",
    url: `https://apiperu.pe/v1/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  },
  {
    name: "GET /reniec/dni",
    url: `https://apiperu.pe/reniec/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  },
  {
    name: "GET /api/reniec/dni con ?token=",
    url: `https://apiperu.pe/api/reniec/dni/${testDni}?token=${DNI_API_KEY}`,
    headers: { Accept: "application/json" }
  },
  {
    name: "GET /api/dni con Authorization y api_token param",
    url: `https://apiperu.pe/api/dni/${testDni}?api_token=${DNI_API_KEY}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  }
];

for (const test of endpoints) {
  try {
    console.log(`\n📍 ${test.name}`);
    console.log(`   URL: ${test.url.replace(DNI_API_KEY, "***")}`);
    
    const res = await fetch(test.url, {
      method: "GET",
      headers: test.headers,
      timeout: 8000
    });
    
    console.log(`   Status: ${res.status}`);
    
    if (res.status === 200) {
      const json = await res.json();
      console.log(`   ✅ FUNCIONA! Claves: ${Object.keys(json).join(", ")}`);
      console.log(`   Data preview:`, JSON.stringify(json).slice(0, 300));
      break;
    } else if (res.status === 401) {
      console.log(`   ❌ 401 Unauthorized (API key inválida o no soportada)`);
    } else if (res.status === 404) {
      const text = await res.text();
      console.log(`   ❌ 404 Not Found`);
    } else {
      console.log(`   ❌ Error HTTP ${res.status}`);
    }
  } catch (err) {
    console.log(`   ❌ Error: ${err.message}`);
  }
}
