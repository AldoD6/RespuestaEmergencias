import "dotenv/config";
import { consultarDniReniec } from "./src/services/consultaDni.js";

console.log("🧪 Testing consultarDniReniec()");
console.log("API URL:", process.env.DNI_API_URL);
console.log("API Key present:", !!process.env.DNI_API_KEY);
console.log("");

const resultado = await consultarDniReniec("76287987");
console.log("Resultado:", resultado);
