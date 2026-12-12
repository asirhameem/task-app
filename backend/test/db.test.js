import { it, expect } from "vitest";
import { createPool } from "../src/db.js";

it("createPool returns pool with error listener", async () => {
  const pool = createPool("postgres://u:p@127.0.0.1:1/x");
  expect(typeof pool.query).toBe("function");
  expect(pool.listenerCount("error")).toBeGreaterThanOrEqual(1);
  await pool.end();
});
