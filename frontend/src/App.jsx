import { useCallback, useEffect, useState } from 'react'
import { listTasks, createTask, updateTask, deleteTask } from './api.js'
import TaskForm from './TaskForm.jsx'
import TaskList from './TaskList.jsx'

export default function App() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [banner, setBanner] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      setTasks(await listTasks())
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Runs a mutation: clears the banner on success; on failure sets it and re-throws for inline errors.
  async function mutate(fn, apply) {
    try {
      const result = await fn()
      apply(result)
      setBanner('')
    } catch (err) {
      setBanner(err.message)
      throw err
    }
  }

  const replace = (task) => setTasks((ts) => ts.map((x) => (x.id === task.id ? task : x)))
  const onAdd = (title) => mutate(() => createTask(title), (task) => setTasks((ts) => [task, ...ts]))
  const onToggle = (id, done) => mutate(() => updateTask(id, { done }), replace)
  const onRename = (id, title) => mutate(() => updateTask(id, { title }), replace)
  const onDelete = (id) => mutate(() => deleteTask(id), () => setTasks((ts) => ts.filter((x) => x.id !== id)))

  if (loading) return <main><p role="status">Loading…</p></main>
  if (loadError) {
    return (
      <main>
        <div role="alert">{loadError}</div>
        <button onClick={load}>Retry</button>
      </main>
    )
  }

  return (
    <main>
      <h1>Tasks</h1>
      {banner && <div role="alert">{banner}</div>}
      <TaskForm onAdd={onAdd} />
      <TaskList tasks={tasks} onToggle={onToggle} onRename={onRename} onDelete={onDelete} />
    </main>
  )
}
