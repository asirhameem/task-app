# Frontend Tier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Tasks SPA (`frontend/`): add form, list with done-checkbox, inline title edit, delete, loading and error states, talking to `/api/*`.

**Architecture:** Vite + React 18 (JS). `src/api.js` is the only module that calls `fetch`; components are presentational and receive async handlers as props; `App.jsx` owns state (tasks, loading, error) and wires API calls to handlers. Tests mock `fetch` (api tests) or mock `./api.js` (App tests) so no backend is needed.

**Tech Stack:** react 18, react-dom 18, vite, @vitejs/plugin-react, vitest, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event. Plain CSS in one file.

**Spec:** `/Users/hameem/pet/3tier-app/docs/superpowers/spec.md` (Frontend, API sections). Backend and deploy tiers are out of scope here.

## Global Constraints

- Vite + React 18, JS only (no TypeScript).
- Calls relative `/api/*` only (dev: Vite proxy to `http://localhost:4000`; prod: nginx proxy, not this plan).
- `frontend/src/api.js` exports exactly `listTasks, createTask, updateTask, deleteTask`.
- Task JSON shape: `{id:number, title:string, done:boolean, createdAt:string(ISO)}`.
- API errors are `{error:string}`; `DELETE` success is 204 with no body.
- Title: 1..200 chars after trim (server enforces; client mirrors).
- One page: add form, list with done-checkbox, inline edit title, delete button, loading + error states.
- Node 22, ESM. No deps beyond react, vite, vitest, @testing-library/* (jsdom and @vitejs/plugin-react are the required test/build companions of those; add nothing else).
- TDD, commit per task. Minimal plain CSS, no CSS framework.

## Review Focus

1. Whitespace-only or 201-char title in add form: no request is sent, inline message shown (Task 2).
2. Non-JSON error response (nginx 502 HTML, network failure `TypeError`): user sees a readable message, not a JSON parse crash (Task 1).
3. `DELETE` 204 with empty body must not be parsed as JSON (Task 1).
4. Inline edit: blank/unchanged title makes no request; Escape cancels; failed save keeps the editor open with the error (Task 3, 4).
5. Title containing HTML (`<b>x</b>`) renders as literal text; empty list shows "No tasks yet." rather than blank page (Task 3).

---

### Task 1: Scaffold, Vite config, API client

**Files:**
- Create: `frontend/package.json`, `frontend/index.html`, `frontend/vite.config.js`, `frontend/src/setupTests.js`, `frontend/src/api.js`, `frontend/.gitignore` (`node_modules`, `dist`)
- Test: `frontend/src/api.test.js`

**Interfaces:**
- Consumes: spec API (`GET/POST /api/tasks`, `PUT/DELETE /api/tasks/:id`).
- Produces (all in `frontend/src/api.js`):
  - `listTasks(): Promise<Task[]>`
  - `createTask(title: string): Promise<Task>`
  - `updateTask(id: number, patch: {title?: string, done?: boolean}): Promise<Task>`
  - `deleteTask(id: number): Promise<void>`
  - All reject with `Error` whose `message` is the server's `{error}` string, else `"Request failed (<status>)"`, else (fetch itself rejects) `"Network error"`.

- [ ] **Step 1: Scaffold by hand (no generator)**

`package.json`: `"type":"module"`, scripts `dev: vite`, `build: vite build`, `test: vitest run`. Install deps listed in Tech Stack. `vite.config.js` uses `@vitejs/plugin-react`, `server.proxy: {'/api': 'http://localhost:4000'}`, `test: {environment:'jsdom', setupFiles:'./src/setupTests.js'}`. `setupTests.js` imports `@testing-library/jest-dom/vitest`. `index.html` has `<div id="root">` and `<script type="module" src="/src/main.jsx">`.
Run: `cd frontend && npm install`. Expected: exits 0.

- [ ] **Step 2: Write failing tests in `api.test.js`** (stub with `vi.stubGlobal('fetch', vi.fn())`; helper builds `{ok, status, json, text}`-style responses via `new Response(body, {status})`)

```js
it('listTasks GETs /api/tasks and returns the array')            // fetch called with '/api/tasks'
it('createTask POSTs JSON {title} with content-type header')     // method 'POST', body '{"title":"a"}'
it('updateTask PUTs /api/tasks/5 with the patch body')           // method 'PUT'
it('deleteTask DELETEs /api/tasks/5 and resolves undefined on 204 with empty body')
it('rejects with server {error} message on 400')                 // message === 'title required'
it('rejects with "Request failed (502)" when body is HTML')
it('rejects with "Network error" when fetch rejects')
```

- [ ] **Step 3: Run to verify failure**

Run: `cd frontend && npx vitest run src/api.test.js`
Expected: FAIL (module/exports missing).

- [ ] **Step 4: Implement `api.js`**

One private `request(url, options)` helper: `try { fetch } catch -> Error('Network error')`; if `res.ok` return `res.status === 204 ? undefined : res.json()`; else `await res.json().catch(() => null)` and throw `Error(body?.error ?? \`Request failed (${res.status})\`)`. The four exports are thin wrappers (JSON header + `JSON.stringify` for bodies).

- [ ] **Step 5: Run tests**

Run: `cd frontend && npx vitest run src/api.test.js`
Expected: 7 PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend && git commit -m "feat(frontend): scaffold vite app and api client"
```

### Task 2: TaskForm component

**Files:**
- Create: `frontend/src/TaskForm.jsx`
- Test: `frontend/src/TaskForm.test.jsx`

**Interfaces:**
- Consumes: nothing.
- Produces: `export default function TaskForm({ onAdd }: { onAdd: (title: string) => Promise<void> })`. Renders `<form>` with a text input (accessible label "New task", `maxLength=200`) and a button "Add".

- [ ] **Step 1: Write failing tests** (user-event, `onAdd = vi.fn().mockResolvedValue()`)

```jsx
it('calls onAdd with trimmed title and clears the input')       // type '  buy milk ' + Add -> onAdd('buy milk'); input value ''
it('does not call onAdd for whitespace-only title and shows "Title is required"')
it('rejects >200 chars: shows "Title must be 200 characters or fewer", no call')  // use fireEvent.change to bypass maxLength
it('disables the button while onAdd is pending (no double submit)')   // onAdd returns an unresolved promise; second click -> still 1 call
it('keeps the text and shows the error when onAdd rejects')     // rejects Error('boom') -> text visible via role=alert, input value kept
```

- [ ] **Step 2: Run to verify failure**

Run: `cd frontend && npx vitest run src/TaskForm.test.jsx`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `TaskForm`**

Local state `title`, `pending`, `error`. Validate on submit using `title.trim()`; error shown in an element with `role="alert"`. Clear input only after `onAdd` resolves.

- [ ] **Step 4: Run tests**

Run: `cd frontend && npx vitest run src/TaskForm.test.jsx`
Expected: 5 PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/TaskForm.* && git commit -m "feat(frontend): TaskForm with validation"
```

### Task 3: TaskList component

**Files:**
- Create: `frontend/src/TaskList.jsx`
- Test: `frontend/src/TaskList.test.jsx`

**Interfaces:**
- Consumes: Task shape (see Global Constraints).
- Produces: `export default function TaskList({ tasks, onToggle, onRename, onDelete })` where `tasks: Task[]`, `onToggle(id: number, done: boolean): Promise<void>`, `onRename(id: number, title: string): Promise<void>`, `onDelete(id: number): Promise<void>`. Renders `<ul>`; each `<li>` has a checkbox (label = task title), title text, "Edit" button, "Delete" button. Edit mode: text input (`aria-label="Edit title"`, prefilled), "Save" and "Cancel" buttons; Enter saves, Escape cancels.

- [ ] **Step 1: Write failing tests** (handlers are `vi.fn().mockResolvedValue()`)

```jsx
it('shows "No tasks yet." for an empty list')
it('renders titles as literal text, including "<b>x</b>"')      // getByText('<b>x</b>'), no <b> element
it('checkbox reflects done and calls onToggle(id, !done)')
it('Delete calls onDelete(id)')
it('Edit -> change -> Save calls onRename(id, trimmedTitle) and leaves edit mode')
it('Save with blank or unchanged title makes no call and exits/stays sensibly') // blank: no call, shows "Title is required"; unchanged: no call, exits edit
it('Escape cancels editing without calling onRename')
it('when onRename rejects, stays in edit mode and shows the error with role=alert')
it('done tasks have class "done" on the title span')            // for line-through CSS
```

- [ ] **Step 2: Run to verify failure**

Run: `cd frontend && npx vitest run src/TaskList.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implement `TaskList`** with an internal (non-exported) `TaskItem` holding `editing`, `draft`, `error` state. Reject drafts over 200 chars with the same message as Task 2. Handler rejections from `onToggle`/`onDelete` are not caught here (App owns those errors).

- [ ] **Step 4: Run tests**

Run: `cd frontend && npx vitest run src/TaskList.test.jsx`
Expected: 9 PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/TaskList.* && git commit -m "feat(frontend): TaskList with inline edit"
```

### Task 4: App, entry point, styles

**Files:**
- Create: `frontend/src/App.jsx`, `frontend/src/main.jsx`, `frontend/src/styles.css`
- Test: `frontend/src/App.test.jsx`

**Interfaces:**
- Consumes: `listTasks, createTask, updateTask, deleteTask` from `./api.js` (mocked with `vi.mock('./api.js')`); `TaskForm`, `TaskList` props as defined in Tasks 2-3.
- Produces: `export default function App()`. `main.jsx` renders `<App/>` into `#root` and imports `styles.css`.

Behavior: on mount call `listTasks`; while pending render `<p role="status">Loading…</p>`; on rejection render `<div role="alert">` with the error message and a "Retry" button that reloads. After load, render `TaskForm` + `TaskList`. Handlers: add prepends the returned task; toggle/rename replace the task by id with the returned task; delete removes by id after resolve. Mutation failures set a dismissless banner `role="alert"` (cleared on next successful action) without touching the list; handlers still re-throw so TaskForm/TaskList can show inline errors.

- [ ] **Step 1: Write failing tests**

```jsx
it('shows Loading… then the tasks')                              // listTasks resolves 2 tasks
it('shows the error and Retry reloads successfully')             // first rejects Error('Network error'), second resolves
it('adding a task calls createTask and shows it at the top')
it('toggling calls updateTask(id, {done:true}) and updates the row')
it('renaming calls updateTask(id, {title}) and updates the row')
it('deleting calls deleteTask(id) and removes the row')
it('a failed delete shows the error banner and keeps the row')
```

- [ ] **Step 2: Run to verify failure**

Run: `cd frontend && npx vitest run src/App.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implement `App.jsx`, `main.jsx`, `styles.css`** per Behavior above. CSS: centered `max-width: 32rem` container, `li` flex row, `.done { text-decoration: line-through; color: #888 }`, `[role=alert] { color: #b00020 }`. Nothing more.

- [ ] **Step 4: Run full suite and build**

Run: `cd frontend && npm test && npm run build`
Expected: all tests PASS (about 28); build emits `frontend/dist/` with no errors.

- [ ] **Step 5: Manual smoke (only if backend tier is available)**

Run: `cd frontend && npm run dev`, open the printed URL with the API on :4000; add, toggle, edit, delete a task; stop the API and reload to see the error + Retry. Expected: behaves as described. Skip if backend not yet built; tests are the gate.

- [ ] **Step 6: Commit**

```bash
git add frontend && git commit -m "feat(frontend): App wiring, loading/error states, styles"
```

---

## Self-Review

- Spec coverage: api.js exports (T1), relative `/api` + dev proxy (T1), add form (T2), checkbox/inline edit/delete (T3), loading + error states (T4). Prod nginx proxy and Dockerfile belong to the deploy plan; `npm run build` output `dist/` is the hand-off.
- Type consistency: handler signatures in T3 match App wiring in T4; `onAdd(title)` matches T2; api names match T1.
- Proportion: four tasks, signatures and test names only, no implementation bodies.
