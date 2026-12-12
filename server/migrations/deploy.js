import "dotenv/config";
import pg from "pg";
import fs from "fs";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);

const { Pool } = pg;

async function deploySchema() {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error("DATABASE_URL no está configurada");
    process.exit(1);
  }

  const pool = new Pool({ connectionString });

  try {
    const schema = fs.readFileSync("migrations/001_initial_schema.sql", "utf8");
    
    await pool.query(schema);
    
    console.log("Database schema deployed successfully to Neon Cloud!");
    
  } catch (error) {
    console.error("Error deploying schema:", error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

deploySchema();
