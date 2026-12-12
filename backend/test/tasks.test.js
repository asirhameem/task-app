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

const json = (req, body) => req.set("content-type", "application/json").send(body);

describe("writes", () => {
  it("POST creates trimmed", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [makeRow({ title: "buy milk" })] });
    const r = await request(app).post("/api/tasks").send({ title: "  buy milk  " });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ id: 1, title: "buy milk", done: false, createdAt: ISO });
    expect(pool.query.mock.calls[0][1]).toEqual(["buy milk"]);
  });
  const badBodies = [
    ["{}", "{}"], ['{"title":""}'], ['{"title":"   "}'], ['{"title":"\\t\\n"}'], ['{"title":123}'],
    ['{"title":"a\\u0000b"}'], [JSON.stringify({ title: "x".repeat(201) })], ["[]"], ["null"], ["{bad"],
  ];
  it.each(badBodies)("POST bad body %s -> 400", async (b) => {
    const { pool, app } = setup();
    const r = await json(request(app).post("/api/tasks"), b);
    expect(r.status).toBe(400);
    expect(typeof r.body.error).toBe("string");
    expect(pool.query).not.toHaveBeenCalled();
  });
  it("POST no body -> 400", async () => {
    const { pool, app } = setup();
    const r = await request(app).post("/api/tasks");
    expect(r.status).toBe(400);
    expect(typeof r.body.error).toBe("string");
    expect(pool.query).not.toHaveBeenCalled();
  });
  it("POST 200 emoji ok", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [makeRow()] });
    expect((await request(app).post("/api/tasks").send({ title: "😀".repeat(200) })).status).toBe(201);
  });

  it.each([
    [{ done: true }, [3, null, true]],
    [{ title: " a " }, [3, "a", null]],
    [{ title: "b", done: false }, [3, "b", false]],
  ])("PUT %j -> params %j", async (body, params) => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [makeRow({ id: 3 })] });
    const r = await request(app).put("/api/tasks/3").send(body);
    expect(r.status).toBe(200);
    expect(r.body.id).toBe(3);
    expect(pool.query.mock.calls[0][1]).toEqual(params);
  });
  it("PUT missing -> 404", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rows: [] });
    expect((await request(app).put("/api/tasks/3").send({ done: true })).status).toBe(404);
  });
  const badPut = ["{}", "null", "[]", '{"done":"true"}', '{"done":null}', '{"title":""}', '{"title":"   "}',
    '{"title":"\\t\\n"}', JSON.stringify({ title: "x".repeat(201) })];
  it.each(badPut)("PUT bad body %s -> 400", async (b) => {
    const { pool, app } = setup();
    const r = await json(request(app).put("/api/tasks/3"), b);
    expect(r.status).toBe(400);
    expect(typeof r.body.error).toBe("string");
    expect(pool.query).not.toHaveBeenCalled();
  });
  it("PUT no body -> 400", async () => {
    const { pool, app } = setup();
    expect((await request(app).put("/api/tasks/3")).status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
  it.each(["abc", "0"])("PUT bad id %s -> 400", async (id) => {
    const { pool, app } = setup();
    expect((await request(app).put(`/api/tasks/${id}`).send({ done: true })).status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("DELETE -> 204", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rowCount: 1, rows: [] });
    const r = await request(app).delete("/api/tasks/4");
    expect(r.status).toBe(204);
    expect(r.text).toBe("");
    expect(pool.query.mock.calls[0][1]).toEqual([4]);
  });
  it("DELETE missing -> 404", async () => {
    const { pool, app } = setup();
    pool.query.mockResolvedValue({ rowCount: 0, rows: [] });
    expect((await request(app).delete("/api/tasks/4")).status).toBe(404);
  });
  it("DELETE bad id -> 400", async () => {
    const { pool, app } = setup();
    expect((await request(app).delete("/api/tasks/abc")).status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
  it.each([
    ["post", "/api/tasks", { title: "a" }],
    ["put", "/api/tasks/1", { done: true }],
    ["delete", "/api/tasks/1", undefined],
  ])("%s db failure -> 500 no leak", async (m, url, body) => {
    const { pool, app } = setup();
    pool.query.mockRejectedValue(new Error("secret boom"));
    const r = await request(app)[m](url).send(body);
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: "internal" });
    expect(r.text).not.toMatch(/secret|boom/);
  });
});
