import express from "express";
import { tasksRouter } from "./routes/tasks.js";

export function createApp(pool) {
  const app = express();
  app.use(express.json());

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ error: "db unavailable" });
    }
  });

  // MOUNT ROUTERS HERE
  app.use("/api/tasks", tasksRouter(pool));

  app.use((_req, res) => res.status(404).json({ error: "not found" }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({
        error: err.type === "entity.parse.failed" ? "invalid json" : "request error",
      });
    }
    console.error(err);
    res.status(500).json({ error: "internal" });
  });
  return app;
}
