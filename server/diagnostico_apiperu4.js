import "dotenv/config";

const DNI_API_KEY = process.env.DNI_API_KEY;
const testDni = "76287987";

console.log("🔍 PROBANDO api.apiperu.pe\n");

const endpoints = [
  {
    name: "GET /api/dni/:dni",
    url: `https://api.apiperu.pe/api/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  },
  {
    name: "POST /api/dni",
    url: `https://api.apiperu.pe/api/dni`,
    method: "POST",
    body: { dni: testDni },
    headers: { Authorization: `Bearer ${DNI_API_KEY}`, "Content-Type": "application/json" }
  },
  {
    name: "GET con ?token=",
    url: `https://api.apiperu.pe/api/dni/${testDni}?token=${DNI_API_KEY}`,
    headers: { Accept: "application/json" }
  },
  {
    name: "GET /api/reniec/dni/:dni",
    url: `https://api.apiperu.pe/api/reniec/dni/${testDni}`,
    headers: { Authorization: `Bearer ${DNI_API_KEY}` }
  }
];

for (const test of endpoints) {
  try {
    console.log(`\n📍 ${test.name}`);
    console.log(`   ${test.method || "GET"} ${test.url.replace(DNI_API_KEY, "***")}`);
    
    const res = await fetch(test.url, {
      method: test.method || "GET",
      headers: test.headers,
      body: test.body ? JSON.stringify(test.body) : undefined,
      timeout: 10000
    });
    
    console.log(`   Status: ${res.status}`);
    
    if (res.ok) {
      const json = await res.json();
      console.log(`   ✅ ÉXITO! Claves top-level: ${Object.keys(json).join(", ")}`);
      
      // Buscar datos
      let datos = json.data || json.payload || json.result || json.resultado || json.datos || json;
      if (typeof datos === "object") {
        console.log(`   Claves en datos: ${Object.keys(datos).join(", ")}`);
        
        // Buscar nombre
        if (datos.nombres) console.log(`   nombres: ${datos.nombres}`);
        if (datos.apellido_paterno) console.log(`   apellido_paterno: ${datos.apellido_paterno}`);
        if (datos.apellido_materno) console.log(`   apellido_materno: ${datos.apellido_materno}`);
        if (datos.nombre_completo) console.log(`   nombre_completo: ${datos.nombre_completo}`);
        if (datos.full_name) console.log(`   full_name: ${datos.full_name}`);
      }
      
      console.log(`\n   📄 Respuesta completa:`);
      console.log(`   ${JSON.stringify(json, null, 2).slice(0, 800)}`);
    } else {
      const text = await res.text();
      if (text.startsWith("{")) {
        try {
          const json = JSON.parse(text);
          console.log(`   Error JSON: ${JSON.stringify(json).slice(0, 200)}`);
        } catch {
          console.log(`   Error: ${text.slice(0, 200)}`);
        }
      } else {
        console.log(`   Error: ${text.slice(0, 200)}`);
      }
    }
  } catch (err) {
    console.log(`   ❌ ${err.message}`);
  }
}
