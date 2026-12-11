// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

describe('NoteFlow landing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    window.history.pushState({}, '', '/')
  })

  it('shows the product promise and primary actions', () => {
    render(<App />)
    expect(screen.getByText(/Thoughts have/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Create a free account' })).toBeTruthy()
  })

  it('shows authentication errors instead of creating a local fake session', async () => {
    window.history.pushState({}, '', '/login')
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ success: false, message: 'Email or password is incorrect' }),
    }))
    render(<App />)

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'alex@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }))

    expect(await screen.findByText('Email or password is incorrect')).toBeTruthy()
    expect(localStorage.getItem('noteflow-user')).toBeNull()
  })
})
