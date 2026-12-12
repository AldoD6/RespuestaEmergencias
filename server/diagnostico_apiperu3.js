import "dotenv/config";

const DNI_API_KEY = process.env.DNI_API_KEY;
const testDni = "76287987";

console.log("🔍 PROBANDO RAÍZ Y DOCUMENTACIÓN\n");

// Probar si existe documentación o endpoint raíz
const roots = [
  "https://apiperu.pe/",
  "https://apiperu.pe/api/",
  "https://api.apiperu.pe/",
  "https://apiperu.dev/",
  "https://apiperu.pe/api/reniec",
  "https://apiperu.pe/docs",
  "https://apiperu.pe/api-docs"
];

for (const url of roots) {
  try {
    console.log(`\n📍 ${url}`);
    const res = await fetch(url, { 
      timeout: 5000,
      redirect: "follow"
    });
    console.log(`   Status: ${res.status}`);
    
    const text = await res.text();
    if (text.includes("API") || text.includes("dni") || text.includes("RENIEC")) {
      console.log(`   ✅ Contiene palabras clave`);
      console.log(`   Preview: ${text.slice(0, 200)}`);
    }
  } catch (err) {
    console.log(`   ❌ ${err.message}`);
  }
}

console.log("\n\n🔍 INTENTANDO CON LA KEY DIRECTA EN URL\n");

// Probar si la API acepta la key en la URL
const urlWithKey = `https://apiperu.pe/api/reniec/dni?dni=${testDni}&key=${DNI_API_KEY}`;
try {
  console.log("GET con key en URL:");
  const res = await fetch(urlWithKey, { timeout: 8000 });
  console.log(`Status: ${res.status}`);
  
  if (res.ok) {
    const json = await res.json();
    console.log("✅ Respuesta JSON:", JSON.stringify(json).slice(0, 300));
  } else {
    const text = await res.text();
    console.log("Response:", text.slice(0, 200));
  }
} catch (err) {
  console.log(`Error: ${err.message}`);
}
