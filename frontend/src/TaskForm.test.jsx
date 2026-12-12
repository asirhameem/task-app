import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TaskForm from './TaskForm.jsx'

const setup = (onAdd = vi.fn().mockResolvedValue()) => {
  render(<TaskForm onAdd={onAdd} />)
  return { onAdd, input: screen.getByLabelText('New task'), btn: screen.getByRole('button', { name: 'Add' }) }
}

describe('TaskForm', () => {
  it('calls onAdd with trimmed title and clears the input', async () => {
    const { onAdd, input, btn } = setup()
    await userEvent.type(input, '  buy milk ')
    await userEvent.click(btn)
    expect(onAdd).toHaveBeenCalledWith('buy milk')
    await vi.waitFor(() => expect(input).toHaveValue(''))
  })
  it('does not call onAdd for whitespace-only title and shows "Title is required"', async () => {
    const { onAdd, input, btn } = setup()
    await userEvent.type(input, '   ')
    await userEvent.click(btn)
    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required')
  })
  it('rejects >200 chars: shows "Title must be 200 characters or fewer", no call', async () => {
    const { onAdd, input, btn } = setup()
    fireEvent.change(input, { target: { value: 'a'.repeat(201) } })
    await userEvent.click(btn)
    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Title must be 200 characters or fewer')
  })
  it('disables the button while onAdd is pending (no double submit)', async () => {
    const { onAdd, input, btn } = setup(vi.fn(() => new Promise(() => {})))
    await userEvent.type(input, 'x')
    await userEvent.click(btn)
    await userEvent.click(btn)
    expect(btn).toBeDisabled()
    expect(onAdd).toHaveBeenCalledTimes(1)
  })
  it('keeps the text and shows the error when onAdd rejects', async () => {
    const { input, btn } = setup(vi.fn().mockRejectedValue(new Error('boom')))
    await userEvent.type(input, 'keep me')
    await userEvent.click(btn)
    expect(await screen.findByRole('alert')).toHaveTextContent('boom')
    expect(input).toHaveValue('keep me')
  })
})
