// server/src/index.js

import "dotenv/config";
import { createApp } from "./app.js";
import { prisma } from "./prisma.js";

const app = createApp();
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`✅ InfraAlerta SysInfo escuchando en puerto ${PORT}`);
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM recibido, cerrando...");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});

process.on("SIGINT", async () => {
  console.log("SIGINT recibido, cerrando...");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});

export { app };
