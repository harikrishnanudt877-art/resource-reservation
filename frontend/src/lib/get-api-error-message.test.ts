import { describe, expect, it } from 'vitest'
import { getApiErrorMessage } from './get-api-error-message'

describe('getApiErrorMessage', () => {
  it('shows validation field paths and messages without request values', () => {
    const error = {
      isAxiosError: true,
      response: {
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [
              { path: ['email'], message: 'Invalid email address' },
              { path: ['password'], message: 'Too long' },
            ],
          },
        },
      },
    }

    expect(getApiErrorMessage(error)).toBe('Please check email: Invalid email address; password: Too long.')
  })

  it('uses the server message for non-validation errors', () => {
    const error = {
      isAxiosError: true,
      response: { data: { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' } } },
    }

    expect(getApiErrorMessage(error)).toBe('Email or password is incorrect')
  })
})
