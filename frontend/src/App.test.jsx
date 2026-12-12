import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as api from './api.js'
import App from './App.jsx'

vi.mock('./api.js')

const t = (id, title, done = false) => ({ id, title, done, createdAt: '2026-01-01T00:00:00Z' })

beforeEach(() => {
  vi.resetAllMocks()
  api.listTasks.mockResolvedValue([t(1, 'One'), t(2, 'Two')])
})

describe('App', () => {
  it('shows Loading… then the tasks', async () => {
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(await screen.findByText('One')).toBeInTheDocument()
    expect(screen.getByText('Two')).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })
  it('shows the error and Retry reloads successfully', async () => {
    api.listTasks.mockRejectedValueOnce(new Error('Network error'))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Network error')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('One')).toBeInTheDocument()
  })
  it('adding a task calls createTask and shows it at the top', async () => {
    api.createTask.mockResolvedValue(t(3, 'New'))
    render(<App />)
    await screen.findByText('One')
    await userEvent.type(screen.getByLabelText('New task'), 'New')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(api.createTask).toHaveBeenCalledWith('New')
    await screen.findByText('New')
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('New')
  })
  it('toggling calls updateTask(id, {done:true}) and updates the row', async () => {
    api.updateTask.mockResolvedValue(t(1, 'One', true))
    render(<App />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'One' }))
    expect(api.updateTask).toHaveBeenCalledWith(1, { done: true })
    await vi.waitFor(() => expect(screen.getByRole('checkbox', { name: 'One' })).toBeChecked())
  })
  it('renaming calls updateTask(id, {title}) and updates the row', async () => {
    api.updateTask.mockResolvedValue(t(1, 'Uno'))
    render(<App />)
    await screen.findByText('One')
    await userEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0])
    const input = screen.getByLabelText('Edit title')
    await userEvent.clear(input)
    await userEvent.type(input, 'Uno')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.updateTask).toHaveBeenCalledWith(1, { title: 'Uno' })
    expect(await screen.findByText('Uno')).toBeInTheDocument()
    expect(screen.queryByText('One')).toBeNull()
  })
  it('deleting calls deleteTask(id) and removes the row', async () => {
    api.deleteTask.mockResolvedValue()
    render(<App />)
    await screen.findByText('One')
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(api.deleteTask).toHaveBeenCalledWith(1)
    await vi.waitFor(() => expect(screen.queryByText('One')).toBeNull())
  })
  it('a failed delete shows the error banner and keeps the row', async () => {
    api.deleteTask.mockRejectedValue(new Error('Request failed (500)'))
    render(<App />)
    await screen.findByText('One')
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed (500)')
    expect(screen.getByText('One')).toBeInTheDocument()
  })
})
