import { Router } from "express";
import { parseId } from "../validate.js";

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

  // WRITE ROUTES HERE
  return r;
}
