import pg from "pg";

export function createPool(connectionString) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 2000 });
  pool.on("error", (err) => console.error("idle pg client error", err));
  return pool;
}
