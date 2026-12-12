import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { makePool } from "./helpers.js";

describe("app", () => {
  it("health ok", async () => {
    const pool = makePool();
    pool.query.mockResolvedValue({ rows: [{}] });
    const r = await request(createApp(pool)).get("/api/health");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: "ok" });
    expect(pool.query).toHaveBeenCalledWith("SELECT 1");
  });
  it("health db down", async () => {
    const pool = makePool();
    pool.query.mockRejectedValue(new Error("x"));
    const r = await request(createApp(pool)).get("/api/health");
    expect(r.status).toBe(503);
    expect(typeof r.body.error).toBe("string");
  });
  it("unknown route", async () => {
    const app = createApp(makePool());
    const r = await request(app).get("/nope");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "not found" });
    expect((await request(app).patch("/api/health")).status).toBe(404);
  });
  it("malformed json", async () => {
    const r = await request(createApp(makePool())).post("/api/anything")
      .set("content-type", "application/json").send("{bad");
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ error: "invalid json" });
  });
  it("oversized body", async () => {
    const r = await request(createApp(makePool())).post("/api/anything")
      .set("content-type", "application/json").send(JSON.stringify("x".repeat(200 * 1024)));
    expect(r.status).toBe(413);
    expect(r.headers["content-type"]).toMatch(/json/);
    expect(typeof r.body.error).toBe("string");
  });
});
