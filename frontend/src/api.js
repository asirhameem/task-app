async function request(url, options) {
  let res
  try {
    res = await fetch(url, options)
  } catch {
    throw new Error('Network error')
  }
  if (res.ok) return res.status === 204 ? undefined : res.json()
  const body = await res.json().catch(() => null)
  throw new Error(body?.error ?? `Request failed (${res.status})`)
}

const withBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const listTasks = () => request('/api/tasks')
export const createTask = (title) => request('/api/tasks', withBody('POST', { title }))
export const updateTask = (id, patch) => request(`/api/tasks/${id}`, withBody('PUT', patch))
export const deleteTask = (id) => request(`/api/tasks/${id}`, { method: 'DELETE' })
