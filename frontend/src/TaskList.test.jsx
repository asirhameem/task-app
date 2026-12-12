import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TaskList from './TaskList.jsx'

const task = (o = {}) => ({ id: 1, title: 'Milk', done: false, createdAt: '2026-01-01T00:00:00Z', ...o })
const setup = (tasks, over = {}) => {
  const h = {
    onToggle: vi.fn().mockResolvedValue(),
    onRename: vi.fn().mockResolvedValue(),
    onDelete: vi.fn().mockResolvedValue(),
    ...over,
  }
  render(<TaskList tasks={tasks} {...h} />)
  return h
}
const edit = async (text) => {
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
  const input = screen.getByLabelText('Edit title')
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
  return input
}

describe('TaskList', () => {
  it('shows "No tasks yet." for an empty list', () => {
    setup([])
    expect(screen.getByText('No tasks yet.')).toBeInTheDocument()
  })
  it('renders titles as literal text, including "<b>x</b>"', () => {
    const { container } = render(<TaskList tasks={[task({ title: '<b>x</b>' })]} />)
    expect(screen.getByText('<b>x</b>')).toBeInTheDocument()
    expect(container.querySelector('b')).toBeNull()
  })
  it('checkbox reflects done and calls onToggle(id, !done)', async () => {
    const h = setup([task({ done: true })])
    const cb = screen.getByRole('checkbox', { name: 'Milk' })
    expect(cb).toBeChecked()
    await userEvent.click(cb)
    expect(h.onToggle).toHaveBeenCalledWith(1, false)
  })
  it('Delete calls onDelete(id)', async () => {
    const h = setup([task()])
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(h.onDelete).toHaveBeenCalledWith(1)
  })
  it('Edit -> change -> Save calls onRename(id, trimmedTitle) and leaves edit mode', async () => {
    const h = setup([task()])
    await edit('  Bread ')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(h.onRename).toHaveBeenCalledWith(1, 'Bread')
    await vi.waitFor(() => expect(screen.queryByLabelText('Edit title')).toBeNull())
  })
  it('Save with blank or unchanged title makes no call and exits/stays sensibly', async () => {
    const h = setup([task()])
    await edit('   ')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(h.onRename).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required')
    await userEvent.clear(screen.getByLabelText('Edit title'))
    await userEvent.type(screen.getByLabelText('Edit title'), 'Milk')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(h.onRename).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Edit title')).toBeNull()
  })
  it('Escape cancels editing without calling onRename', async () => {
    const h = setup([task()])
    const input = await edit('Other')
    await userEvent.type(input, '{Escape}')
    expect(h.onRename).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Edit title')).toBeNull()
  })
  it('when onRename rejects, stays in edit mode and shows the error with role=alert', async () => {
    setup([task()], { onRename: vi.fn().mockRejectedValue(new Error('boom')) })
    await edit('Other')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('boom')
    expect(screen.getByLabelText('Edit title')).toBeInTheDocument()
  })
  it('done tasks have class "done" on the title span', () => {
    setup([task({ done: true })])
    expect(screen.getByText('Milk')).toHaveClass('done')
  })
})
