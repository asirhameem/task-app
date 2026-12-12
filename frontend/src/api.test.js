import { describe, it, expect, vi, beforeEach } from 'vitest'
import { listTasks, createTask, updateTask, deleteTask } from './api.js'

const json = (b, status = 200) => new Response(JSON.stringify(b), { status })

beforeEach(() => vi.stubGlobal('fetch', vi.fn()))

describe('api', () => {
  it('listTasks GETs /api/tasks and returns the array', async () => {
    fetch.mockResolvedValue(json([{ id: 1 }]))
    expect(await listTasks()).toEqual([{ id: 1 }])
    expect(fetch.mock.calls[0][0]).toBe('/api/tasks')
  })
  it('createTask POSTs JSON {title} with content-type header', async () => {
    fetch.mockResolvedValue(json({ id: 1 }, 201))
    await createTask('a')
    const [url, o] = fetch.mock.calls[0]
    expect(url).toBe('/api/tasks')
    expect(o.method).toBe('POST')
    expect(o.body).toBe('{"title":"a"}')
    expect(o.headers['Content-Type']).toBe('application/json')
  })
  it('updateTask PUTs /api/tasks/5 with the patch body', async () => {
    fetch.mockResolvedValue(json({ id: 5 }))
    await updateTask(5, { done: true })
    const [url, o] = fetch.mock.calls[0]
    expect(url).toBe('/api/tasks/5')
    expect(o.method).toBe('PUT')
    expect(o.body).toBe('{"done":true}')
  })
  it('deleteTask DELETEs /api/tasks/5 and resolves undefined on 204 with empty body', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }))
    expect(await deleteTask(5)).toBeUndefined()
    expect(fetch.mock.calls[0][1].method).toBe('DELETE')
  })
  it('rejects with server {error} message on 400', async () => {
    fetch.mockResolvedValue(json({ error: 'title required' }, 400))
    await expect(createTask('')).rejects.toThrow('title required')
  })
  it('rejects with "Request failed (502)" when body is HTML', async () => {
    fetch.mockResolvedValue(new Response('<html>bad</html>', { status: 502 }))
    await expect(listTasks()).rejects.toThrow('Request failed (502)')
  })
  it('rejects with "Network error" when fetch rejects', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(listTasks()).rejects.toThrow('Network error')
  })
})
