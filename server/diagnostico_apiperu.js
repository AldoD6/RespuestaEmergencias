import "dotenv/config";

const DNI_API_URL = process.env.DNI_API_URL;
const DNI_API_KEY = process.env.DNI_API_KEY;

console.log("🔍 DIAGNÓSTICO APIPERU.PE");
console.log("URL:", DNI_API_URL);
console.log("API Key presente:", !!DNI_API_KEY);
console.log("");

// Test DNI
const testDni = "76287987";

// Test 1: POST a /api/dni con JSON
console.log("TEST 1: POST /api/dni con JSON");
try {
  const res1 = await fetch(DNI_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${DNI_API_KEY}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({ dni: testDni }),
    timeout: 10000
  });
  
  console.log("Status:", res1.status);
  const text1 = await res1.text();
  console.log("Response:", text1.slice(0, 500));
  
  if (res1.ok) {
    const json1 = JSON.parse(text1);
    console.log("✅ POST funciona. Claves en respuesta:", Object.keys(json1));
  }
} catch (err) {
  console.log("❌ POST error:", err.message);
}

console.log("\n---\n");

// Test 2: GET a /api/dni/:dni con Authorization header
console.log("TEST 2: GET /api/dni/:dni con Authorization header");
try {
  const res2 = await fetch(`${DNI_API_URL}/${testDni}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${DNI_API_KEY}`,
      "Accept": "application/json"
    },
    timeout: 10000
  });
  
  console.log("Status:", res2.status);
  const text2 = await res2.text();
  console.log("Response:", text2.slice(0, 500));
  
  if (res2.ok) {
    const json2 = JSON.parse(text2);
    console.log("✅ GET funciona. Claves en respuesta:", Object.keys(json2));
    if (json2.datos) console.log("  - tiene 'datos'. Claves:", Object.keys(json2.datos));
    if (json2.payload) console.log("  - tiene 'payload'. Claves:", Object.keys(json2.payload));
    if (json2.data) console.log("  - tiene 'data'. Claves:", Object.keys(json2.data));
  }
} catch (err) {
  console.log("❌ GET error:", err.message);
}

console.log("\n---\n");

// Test 3: GET a /api/dni/:dni con query param api_token
console.log("TEST 3: GET /api/dni/:dni?api_token=... ");
try {
  const res3 = await fetch(`${DNI_API_URL}/${testDni}?api_token=${DNI_API_KEY}`, {
    method: "GET",
    headers: {
      "Accept": "application/json"
    },
    timeout: 10000
  });
  
  console.log("Status:", res3.status);
  const text3 = await res3.text();
  console.log("Response:", text3.slice(0, 500));
  
  if (res3.ok) {
    const json3 = JSON.parse(text3);
    console.log("✅ Query param funciona. Claves en respuesta:", Object.keys(json3));
  }
} catch (err) {
  console.log("❌ Query param error:", err.message);
}
