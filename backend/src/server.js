import { createApp } from "./app.js";
import { createPool } from "./db.js";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const PORT = Number(process.env.PORT) || 4000;
const pool = createPool(process.env.DATABASE_URL);
const server = createApp(pool).listen(PORT, () => console.log(`api listening on ${PORT}`));

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
