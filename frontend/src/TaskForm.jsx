import { useState } from 'react'

export default function TaskForm({ onAdd }) {
  const [title, setTitle] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return setError('Title is required')
    if (t.length > 200) return setError('Title must be 200 characters or fewer')
    setError('')
    setPending(true)
    try {
      await onAdd(t)
      setTitle('')
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <input aria-label="New task" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      <button type="submit" disabled={pending}>Add</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
