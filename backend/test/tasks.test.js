import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { makePool, makeRow } from "./helpers.js";

const setup = () => {
  const pool = makePool();
  return { pool, app: createApp(pool) };
};
const ISO = "2026-01-01T00:00:00.000Z";

describe("reads", () => {
  it("lists", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [makeRow({ id: 2, title: "b" }), makeRow({ id: 1, title: "a", done: true })] });
    const r = await request(app).get("/api/tasks");
    expect(r.status).toBe(200);
    expect(r.body).toEqual([
      { id: 2, title: "b", done: false, createdAt: ISO },
      { id: 1, title: "a", done: true, createdAt: ISO },
    ]);
  });
  it("lists empty", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [] });
    expect((await request(app).get("/api/tasks")).body).toEqual([]);
  });
  it("gets one", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [makeRow({ id: 5 })] });
    const r = await request(app).get("/api/tasks/5");
    expect(pool.query.mock.calls[0][1]).toEqual([5]);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ id: 5, title: "t", done: false, createdAt: ISO });
  });
  it("get missing -> 404", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [] });
    const r = await request(app).get("/api/tasks/5");
    expect(r.status).toBe(404);
    expect(typeof r.body.error).toBe("string");
  });
  it.each(["0", "-1", "1.5", "abc", "99999999999"])("bad id %s -> 400", async (id) => {
    const { pool, app } = setup();
    const r = await request(app).get(`/api/tasks/${id}`);
    expect(r.status).toBe(400);
    expect(typeof r.body.error).toBe("string");
    expect(pool.query).not.toHaveBeenCalled();
  });
  it.each(["/api/tasks", "/api/tasks/1"])("db failure on %s -> 500 no leak", async (url) => {
    const { pool, app } = setup();
    pool.query.mockRejectedValue(new Error("secret boom"));
    const r = await request(app).get(url);
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: "internal" });
    expect(r.text).not.toMatch(/secret|boom/);
  });
});
