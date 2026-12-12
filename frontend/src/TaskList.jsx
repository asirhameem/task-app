import { useState } from 'react'

// App shows the banner for toggle/delete failures; swallow here to avoid unhandled rejections.
const noop = () => {}

function TaskItem({ task, onToggle, onRename, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(task.title)
  const [error, setError] = useState('')

  function startEdit() {
    setDraft(task.title)
    setError('')
    setEditing(true)
  }

  async function save() {
    const t = draft.trim()
    if (!t) return setError('Title is required')
    if (t.length > 200) return setError('Title must be 200 characters or fewer')
    if (t === task.title) return setEditing(false)
    try {
      await onRename(task.id, t)
      setEditing(false)
    } catch (err) {
      setError(err.message)
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter') save()
    else if (e.key === 'Escape') setEditing(false)
  }

  if (editing) {
    return (
      <li>
        <input aria-label="Edit title" value={draft} maxLength={200} autoFocus
          onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} />
        <button onClick={save}>Save</button>
        <button onClick={() => setEditing(false)}>Cancel</button>
        {error && <p role="alert">{error}</p>}
      </li>
    )
  }

  return (
    <li>
      <label>
        <input type="checkbox" checked={task.done} onChange={() => onToggle(task.id, !task.done).catch(noop)} />
        <span className={task.done ? 'done' : undefined}>{task.title}</span>
      </label>
      <button onClick={startEdit}>Edit</button>
      <button onClick={() => onDelete(task.id).catch(noop)}>Delete</button>
    </li>
  )
}

export default function TaskList({ tasks, onToggle, onRename, onDelete }) {
  if (tasks.length === 0) return <p>No tasks yet.</p>
  return (
    <ul>
      {tasks.map((t) => (
        <TaskItem key={t.id} task={t} onToggle={onToggle} onRename={onRename} onDelete={onDelete} />
      ))}
    </ul>
  )
}
