import { Router } from "express";
import { parseId, validateCreate, validateUpdate } from "../validate.js";

const COLS = "id, title, done, created_at";

export const toTask = (row) => ({
  id: row.id,
  title: row.title,
  done: row.done,
  createdAt: row.created_at.toISOString(),
});

export function tasksRouter(pool) {
  const r = Router();

  r.get("/", async (_req, res) => {
    const { rows } = await pool.query(`SELECT ${COLS} FROM tasks ORDER BY id DESC`);
    res.json(rows.map(toTask));
  });

  r.get("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: "invalid id" });
    const { rows } = await pool.query(`SELECT ${COLS} FROM tasks WHERE id = $1`, [id]);
    if (!rows.length) return res.status(404).json({ error: "not found" });
    res.json(toTask(rows[0]));
  });

  r.post("/", async (req, res) => {
    const v = validateCreate(req.body ?? {});
    if (v.error) return res.status(400).json({ error: v.error });
    const { rows } = await pool.query(`INSERT INTO tasks (title) VALUES ($1) RETURNING ${COLS}`, [v.value]);
    res.status(201).json(toTask(rows[0]));
  });

  r.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: "invalid id" });
    const v = validateUpdate(req.body ?? {});
    if (v.error) return res.status(400).json({ error: v.error });
    const { rows } = await pool.query(
      `UPDATE tasks SET title = COALESCE($2, title), done = COALESCE($3, done) WHERE id = $1 RETURNING ${COLS}`,
      [id, v.value.title, v.value.done],
    );
    if (!rows.length) return res.status(404).json({ error: "not found" });
    res.json(toTask(rows[0]));
  });

  r.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ error: "invalid id" });
    const { rowCount } = await pool.query("DELETE FROM tasks WHERE id = $1", [id]);
    if (!rowCount) return res.status(404).json({ error: "not found" });
    res.status(204).end();
  });
  return r;
}
