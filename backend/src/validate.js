const isObj = (b) => typeof b === "object" && b !== null && !Array.isArray(b);

export function parseId(raw) {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 2147483647 ? n : null;
}

export function validateTitle(v) {
  if (typeof v !== "string") return { error: "title must be a string" };
  const value = v.trim();
  if (!value) return { error: "title must not be blank" };
  if ([...value].length > 200) return { error: "title must be at most 200 characters" };
  if (value.includes("\u0000")) return { error: "title contains invalid characters" };
  return { value };
}

export function validateCreate(body) {
  if (!isObj(body)) return { error: "body must be an object" };
  return validateTitle(body.title);
}

export function validateUpdate(body) {
  if (!isObj(body)) return { error: "body must be an object" };
  const hasTitle = body.title !== undefined;
  const hasDone = body.done !== undefined;
  if (!hasTitle && !hasDone) return { error: "title or done required" };
  let title = null;
  if (hasTitle) {
    const t = validateTitle(body.title);
    if (t.error) return t;
    title = t.value;
  }
  if (hasDone && typeof body.done !== "boolean") return { error: "done must be a boolean" };
  return { value: { title, done: hasDone ? body.done : null } };
}
