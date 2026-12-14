# frontend

The web UI: a React single-page app built with Vite. Users add, tick off, rename and delete tasks. It holds no data itself and talks to the API under `/api`.

## Run it

You need Node 22+. The API must be running on `localhost:4000` (see the [backend README](../backend/README.md)).

```bash
npm install
npm run dev      # http://localhost:5173, hot reload
npm run build    # production files in dist/
npm test         # Vitest + Testing Library
```

In dev, Vite forwards every `/api` request to `http://localhost:4000` (`vite.config.js`), so the app uses relative URLs like `/api/tasks` and never needs CORS.

## How it's organised

```
src/
├── main.jsx        entry point, mounts <App />
├── App.jsx         loads the tasks and owns the state; shows error banners
├── TaskForm.jsx    the "add a task" input
├── TaskList.jsx    the list; each item can be ticked, edited inline (Enter saves, Esc cancels) or deleted
├── api.js          the only file that calls fetch: listTasks, createTask, updateTask, deleteTask
├── styles.css
└── *.test.jsx/js   a test next to each file
```

- **Errors:** `api.js` turns failed requests into `Error`s with the API's message, or `Network error` if the server is unreachable. A failed first load shows a Retry button.
- **Validation:** titles must be 1 to 200 characters. The form checks this before sending, and the API enforces it again.

## In production

`npm run build` produces static files. They are not served by Node: the `deploy/web.Dockerfile` copies `dist/` into an nginx image, and nginx also forwards `/api/` to the backend. See the [deploy README](../deploy/README.md) for why.
