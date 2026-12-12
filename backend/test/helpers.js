import { vi } from "vitest";
export const makePool = () => ({ query: vi.fn() });
export const makeRow = (over = {}) => ({
  id: 1, title: "t", done: false, created_at: new Date("2026-01-01T00:00:00.000Z"), ...over,
});
